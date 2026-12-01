// Encrypted backup files and importers for other authenticator apps.
import { normalizeEntry, entriesFromText } from './otpauth.js';
import { PBKDF2_ITERATIONS, randomBytes, toB64, fromB64, passwordKey, sealJson, openJson } from './crypto.js';

const AAD = 'kode.in/backup/v1';
const FORMAT = 'kode.in-backup';

function fail(code) {
  return Object.assign(new Error(code), { code });
}

export async function createBackup(entries, password) {
  if (!password || password.length < 8) throw fail('weak-password');
  const salt = randomBytes(16);
  const key = await passwordKey(password, salt);
  const clean = entries.map(({ id, type, issuer, account, secret, algorithm, digits, period, counter, domain, group, pinned, icon }) => (
    { id, type, issuer, account, secret, algorithm, digits, period, counter, domain, group, pinned, icon }));
  return {
    format: FORMAT,
    v: 1,
    createdAt: new Date().toISOString(),
    count: clean.length,
    kdf: { name: 'PBKDF2-SHA256', iterations: PBKDF2_ITERATIONS, salt: toB64(salt) },
    ...(await sealJson(key, { entries: clean }, AAD)),
  };
}

export async function openBackup(obj, password) {
  try {
    const key = await passwordKey(password, fromB64(obj.kdf.salt), obj.kdf.iterations);
    const data = await openJson(key, obj, AAD);
    return toEntries(data.entries || []);
  } catch {
    throw fail('bad-password');
  }
}

function toEntries(list) {
  const out = [];
  for (const raw of list) {
    try {
      out.push(normalizeEntry(raw));
    } catch {
      // skip unusable items, keep the rest
    }
  }
  return out;
}

function fromAegis(obj) {
  if (typeof obj.db === 'string') throw fail('encrypted-aegis');
  return toEntries((obj.db?.entries || []).map((e) => ({
    type: e.type,
    issuer: e.issuer,
    account: e.name,
    secret: e.info?.secret,
    algorithm: e.info?.algo,
    digits: e.info?.digits,
    period: e.info?.period,
    counter: e.info?.counter,
    group: Array.isArray(e.groups) ? '' : e.group || '',
  })));
}

function from2fas(obj) {
  const services = obj.services || [];
  if (!services.length && obj.servicesEncrypted) throw fail('encrypted-2fas');
  return toEntries(services.map((s) => ({
    type: String(s.otp?.tokenType || 'TOTP').toLowerCase(),
    issuer: s.otp?.issuer || s.name,
    account: s.otp?.account || s.otp?.label || '',
    secret: s.secret,
    algorithm: s.otp?.algorithm,
    digits: s.otp?.digits,
    period: s.otp?.period,
    counter: s.otp?.counter,
  })));
}

/**
 * Inspect imported file text.
 * Returns { encrypted: obj } for a kode.in backup (needs a password) or { entries }.
 */
export function parseImport(text) {
  let obj = null;
  try {
    obj = JSON.parse(text);
  } catch {
    // not JSON, maybe a list of otpauth links
  }
  if (obj && typeof obj === 'object') {
    if (obj.format === FORMAT) return { encrypted: obj };
    let entries = null;
    if ('db' in obj && obj.header) entries = fromAegis(obj);
    else if (Array.isArray(obj.services) || obj.servicesEncrypted) entries = from2fas(obj);
    if (!entries?.length) throw fail('bad-backup');
    return { entries };
  }
  try {
    return { entries: entriesFromText(text) };
  } catch {
    throw fail('bad-backup');
  }
}
