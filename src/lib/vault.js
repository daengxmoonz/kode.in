// Encrypted vault.
//
// A random 256-bit data key (DEK) encrypts the account list with AES-GCM.
// The DEK is stored only wrapped: once by a key derived from the master password (PBKDF2, 600k)
// and optionally once by a key derived from a passkey PRF output (Windows Hello / fingerprint).
// While unlocked, the raw DEK lives in chrome.storage.session: memory only, cleared when the
// browser closes, and not readable from content scripts.
import {
  PBKDF2_ITERATIONS, randomBytes, toB64, fromB64, passwordKey, hkdfKey, importAesKey, seal, open, sealJson, openJson,
} from './crypto.js';
import { getSettings } from './settings.js';

const AAD_DATA = 'kode.in/data/v1';
const AAD_WRAP_PW = 'kode.in/wrap/password/v1';
const AAD_WRAP_PRF = 'kode.in/wrap/prf/v1';
const MAX_FREE_ATTEMPTS = 5;
const TRASH_DAYS = 30;

export class VaultError extends Error {
  constructor(code, extra = {}) {
    super(code);
    this.code = code;
    Object.assign(this, extra);
  }
}

async function getVault() {
  const { vault } = await chrome.storage.local.get('vault');
  return vault || null;
}

export async function isSetup() {
  return !!(await getVault());
}

export async function hasPrf() {
  return !!(await getVault())?.wraps?.prf;
}

export async function prfInfo() {
  const prf = (await getVault())?.wraps?.prf;
  return prf ? { credId: prf.credId, salt: prf.salt } : null;
}

async function startSession(dekRaw) {
  await chrome.storage.session.set({ dek: toB64(dekRaw), lastActive: Date.now() });
}

async function sessionDek() {
  const { dek } = await chrome.storage.session.get('dek');
  if (!dek) throw new VaultError('locked');
  return fromB64(dek);
}

export async function setup(password) {
  if (await isSetup()) throw new VaultError('exists');
  if (!password || password.length < 8) throw new VaultError('weak-password');
  const salt = randomBytes(16);
  const dekRaw = randomBytes(32);
  const kek = await passwordKey(password, salt);
  const dek = await importAesKey(dekRaw);
  const vault = {
    v: 1,
    kdf: { name: 'PBKDF2-SHA256', iterations: PBKDF2_ITERATIONS, salt: toB64(salt) },
    wraps: { password: await seal(kek, dekRaw, AAD_WRAP_PW) },
    data: await sealJson(dek, { entries: [], trash: [] }, AAD_DATA),
  };
  await chrome.storage.local.set({ vault, lockout: { fails: 0, until: 0 } });
  await startSession(dekRaw);
}

export async function lockoutState() {
  const { lockout } = await chrome.storage.local.get('lockout');
  return lockout || { fails: 0, until: 0 };
}

async function registerFailure() {
  const l = await lockoutState();
  const fails = l.fails + 1;
  const extra = fails - MAX_FREE_ATTEMPTS;
  const until = extra >= 0 ? Date.now() + Math.min(30_000 * 2 ** extra, 15 * 60_000) : 0;
  await chrome.storage.local.set({ lockout: { fails, until } });
  return { fails, until };
}

export async function unlock(password) {
  const vault = await getVault();
  if (!vault) throw new VaultError('no-vault');
  const l = await lockoutState();
  if (l.until > Date.now()) throw new VaultError('locked-out', { until: l.until });
  let dekRaw;
  try {
    const kek = await passwordKey(password, fromB64(vault.kdf.salt), vault.kdf.iterations);
    dekRaw = await open(kek, vault.wraps.password, AAD_WRAP_PW);
  } catch {
    const f = await registerFailure();
    throw new VaultError(f.until ? 'locked-out' : 'bad-password', f);
  }
  await chrome.storage.local.set({ lockout: { fails: 0, until: 0 } });
  await startSession(dekRaw);
}

export async function unlockWithPrf(prfOutput) {
  const vault = await getVault();
  const prf = vault?.wraps?.prf;
  if (!prf) throw new VaultError('no-prf');
  let dekRaw;
  try {
    const kek = await hkdfKey(prfOutput, fromB64(prf.salt), AAD_WRAP_PRF);
    dekRaw = await open(kek, prf, AAD_WRAP_PRF);
  } catch {
    throw new VaultError('prf-failed');
  }
  await chrome.storage.local.set({ lockout: { fails: 0, until: 0 } });
  await startSession(dekRaw);
}

/** Store a passkey-derived wrap of the DEK. Vault must be unlocked. */
export async function enablePrf({ credId, salt, prfOutput }) {
  const dekRaw = await sessionDek();
  const kek = await hkdfKey(prfOutput, fromB64(salt), AAD_WRAP_PRF);
  const vault = await getVault();
  vault.wraps.prf = { credId, salt, ...(await seal(kek, dekRaw, AAD_WRAP_PRF)) };
  await chrome.storage.local.set({ vault });
}

export async function disablePrf() {
  const vault = await getVault();
  if (vault?.wraps?.prf) {
    delete vault.wraps.prf;
    await chrome.storage.local.set({ vault });
  }
}

export async function changePassword(oldPassword, newPassword) {
  if (!newPassword || newPassword.length < 8) throw new VaultError('weak-password');
  const vault = await getVault();
  let dekRaw;
  try {
    const oldKek = await passwordKey(oldPassword, fromB64(vault.kdf.salt), vault.kdf.iterations);
    dekRaw = await open(oldKek, vault.wraps.password, AAD_WRAP_PW);
  } catch {
    throw new VaultError('bad-password');
  }
  const salt = randomBytes(16);
  const kek = await passwordKey(newPassword, salt);
  vault.kdf = { name: 'PBKDF2-SHA256', iterations: PBKDF2_ITERATIONS, salt: toB64(salt) };
  vault.wraps.password = await seal(kek, dekRaw, AAD_WRAP_PW);
  await chrome.storage.local.set({ vault });
}

export async function verifyPassword(password) {
  const vault = await getVault();
  try {
    const kek = await passwordKey(password, fromB64(vault.kdf.salt), vault.kdf.iterations);
    await open(kek, vault.wraps.password, AAD_WRAP_PW);
    return true;
  } catch {
    return false;
  }
}

export async function lock() {
  await chrome.storage.session.remove(['dek', 'lastActive']);
}

/** True when unlocked; locks (and returns false) if the auto-lock time has passed. */
export async function isUnlocked() {
  const { dek, lastActive } = await chrome.storage.session.get(['dek', 'lastActive']);
  if (!dek) return false;
  const { autoLockMin } = await getSettings();
  if (autoLockMin > 0 && Date.now() - (lastActive || 0) > autoLockMin * 60_000) {
    await lock();
    return false;
  }
  return true;
}

export async function touch() {
  const { dek } = await chrome.storage.session.get('dek');
  if (dek) await chrome.storage.session.set({ lastActive: Date.now() });
}

async function readData() {
  const vault = await getVault();
  if (!vault) throw new VaultError('no-vault');
  const dek = await importAesKey(await sessionDek());
  const data = await openJson(dek, vault.data, AAD_DATA);
  return { vault, dek, data: { entries: data.entries || [], trash: data.trash || [] } };
}

export async function loadData() {
  return (await readData()).data;
}

export async function loadEntries() {
  return (await readData()).data.entries;
}

// Serialise writes within one context so concurrent updates don't clobber each other.
let queue = Promise.resolve();

/** fn(data) mutates or returns new data ({ entries, trash }). Returns fn's result. */
export function updateData(fn) {
  const run = queue.then(async () => {
    const { vault, dek, data } = await readData();
    const cutoff = Date.now() - TRASH_DAYS * 86_400_000;
    const result = await fn(data);
    data.trash = data.trash.filter((t) => t.deletedAt > cutoff);
    vault.data = await sealJson(dek, data, AAD_DATA);
    await chrome.storage.local.set({ vault });
    return result;
  });
  queue = run.catch(() => {});
  return run;
}

/** Wipe everything. Irreversible. */
export async function resetVault() {
  await chrome.storage.session.clear();
  await chrome.storage.local.remove(['vault', 'lockout']);
}
