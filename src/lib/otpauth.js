// otpauth:// URIs, Google Authenticator export (otpauth-migration://) and entry normalisation.
import { base32Decode, base32Encode, isValidBase32, normalizeBase32 } from './base32.js';
import { ALGORITHMS, TYPES } from './otp.js';
import { guessDomain } from './domains.js';

function newId() {
  return crypto.randomUUID();
}

function clampInt(v, min, max, fallback) {
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) && n >= min && n <= max ? n : fallback;
}

/**
 * Custom icon: '' (automatic from the service name), 'brand:<slug>' (a bundled logo)
 * or 'img:data:image/...' (a small picture the user uploaded, kept inside the encrypted vault).
 */
export function normalizeIcon(value) {
  const v = String(value || '');
  if (/^brand:[a-z0-9]+$/.test(v)) return v;
  if (v.length < 60_000 && /^img:data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/]+=*$/.test(v)) return v;
  return '';
}

/** Fill in defaults and validate. Throws on an unusable secret. */
export function normalizeEntry(raw) {
  const secret = normalizeBase32(raw.secret);
  if (!isValidBase32(secret)) throw new Error('invalid-secret');
  let type = String(raw.type || 'totp').toLowerCase();
  if (!TYPES.includes(type)) type = 'totp';
  let algorithm = String(raw.algorithm || 'SHA1').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!ALGORITHMS.includes(algorithm)) algorithm = 'SHA1';
  const issuer = String(raw.issuer || '').trim().slice(0, 80);
  const account = String(raw.account || '').trim().slice(0, 120);
  return {
    id: raw.id || newId(),
    type,
    issuer,
    account,
    secret,
    algorithm: type === 'steam' ? 'SHA1' : algorithm,
    digits: type === 'steam' ? 5 : clampInt(raw.digits, 4, 10, 6),
    period: clampInt(raw.period, 5, 300, 30),
    counter: clampInt(raw.counter, 0, Number.MAX_SAFE_INTEGER, 0),
    domain: raw.domain != null ? String(raw.domain).trim().toLowerCase() : guessDomain(issuer),
    group: String(raw.group || '').trim().slice(0, 40),
    icon: normalizeIcon(raw.icon),
    pinned: !!raw.pinned,
    createdAt: raw.createdAt || Date.now(),
  };
}

export function parseOtpauth(uri) {
  let url;
  try {
    url = new URL(String(uri).trim());
  } catch {
    throw new Error('not-otpauth');
  }
  if (url.protocol !== 'otpauth:') throw new Error('not-otpauth');
  let type = url.hostname.toLowerCase();
  if (!TYPES.includes(type)) throw new Error('unsupported-type');
  const p = url.searchParams;
  const label = decodeURIComponent(url.pathname.replace(/^\//, ''));
  const colon = label.indexOf(':');
  let issuer = colon >= 0 ? label.slice(0, colon).trim() : '';
  const account = (colon >= 0 ? label.slice(colon + 1) : label).trim();
  if (p.get('issuer')) issuer = p.get('issuer').trim();
  if (p.get('encoder') === 'steam' || (issuer.toLowerCase() === 'steam' && p.get('digits') === '5')) type = 'steam';
  return normalizeEntry({
    type,
    issuer,
    account,
    secret: p.get('secret'),
    algorithm: p.get('algorithm') || 'SHA1',
    digits: p.get('digits') || 6,
    period: p.get('period') || 30,
    counter: p.get('counter') || 0,
  });
}

export function buildOtpauth(entry) {
  const type = entry.type === 'steam' ? 'totp' : entry.type;
  const label = entry.issuer ? `${entry.issuer}:${entry.account}` : entry.account;
  const p = new URLSearchParams({ secret: entry.secret });
  if (entry.issuer) p.set('issuer', entry.issuer);
  if (entry.algorithm !== 'SHA1') p.set('algorithm', entry.algorithm);
  if (entry.digits !== 6) p.set('digits', String(entry.digits));
  if (type === 'totp' && entry.period !== 30) p.set('period', String(entry.period));
  if (type === 'hotp') p.set('counter', String(entry.counter));
  if (entry.type === 'steam') p.set('encoder', 'steam');
  return `otpauth://${type}/${encodeURIComponent(label)}?${p}`;
}

// ---- Google Authenticator export: otpauth-migration://offline?data=<base64 protobuf> ----

function readVarint(buf, pos) {
  let result = 0;
  let mul = 1;
  for (;;) {
    if (pos >= buf.length) throw new Error('bad-migration');
    const b = buf[pos++];
    result += (b & 0x7f) * mul;
    if (!(b & 0x80)) return [result, pos];
    mul *= 128;
  }
}

function readMessage(buf) {
  const fields = [];
  let pos = 0;
  while (pos < buf.length) {
    let tag;
    [tag, pos] = readVarint(buf, pos);
    const field = Math.floor(tag / 8);
    const wire = tag & 7;
    if (wire === 0) {
      let v;
      [v, pos] = readVarint(buf, pos);
      fields.push([field, v]);
    } else if (wire === 2) {
      let len;
      [len, pos] = readVarint(buf, pos);
      if (pos + len > buf.length) throw new Error('bad-migration');
      fields.push([field, buf.subarray(pos, pos + len)]);
      pos += len;
    } else if (wire === 5) {
      pos += 4;
    } else if (wire === 1) {
      pos += 8;
    } else {
      throw new Error('bad-migration');
    }
  }
  return fields;
}

const MIG_ALGO = { 1: 'SHA1', 2: 'SHA256', 3: 'SHA512' };
const MIG_DIGITS = { 1: 6, 2: 8 };

export function parseMigration(uri) {
  // Not URLSearchParams: it would turn '+' in the base64 into spaces.
  const m = String(uri).trim().match(/^otpauth-migration:\/\/offline\?(?:.*&)?data=([^&]+)/i);
  if (!m) throw new Error('bad-migration');
  const b64 = decodeURIComponent(m[1]).replace(/ /g, '+').replace(/-/g, '+').replace(/_/g, '/');
  const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const dec = new TextDecoder();
  const entries = [];
  for (const [field, value] of readMessage(bin)) {
    if (field !== 1 || !(value instanceof Uint8Array)) continue;
    const o = {};
    for (const [f, v] of readMessage(value)) {
      if (f === 1) o.secret = base32Encode(v);
      else if (f === 2) o.name = dec.decode(v);
      else if (f === 3) o.issuer = dec.decode(v);
      else if (f === 4) o.algorithm = MIG_ALGO[v] || 'SHA1';
      else if (f === 5) o.digits = MIG_DIGITS[v] || 6;
      else if (f === 6) o.type = v === 1 ? 'hotp' : 'totp';
      else if (f === 7) o.counter = v;
    }
    let account = o.name || '';
    let issuer = o.issuer || '';
    const colon = account.indexOf(':');
    if (colon >= 0) {
      if (!issuer) issuer = account.slice(0, colon);
      account = account.slice(colon + 1);
    }
    entries.push(normalizeEntry({ ...o, issuer, account: account.trim() }));
  }
  if (!entries.length) throw new Error('bad-migration');
  return entries;
}

/** Batch info of a Google Authenticator export QR: { index, size, id } (size 1 when it is a single QR). */
export function migrationInfo(uri) {
  const m = String(uri).trim().match(/^otpauth-migration:\/\/offline\?(?:.*&)?data=([^&]+)/i);
  if (!m) return null;
  try {
    const b64 = decodeURIComponent(m[1]).replace(/ /g, '+').replace(/-/g, '+').replace(/_/g, '/');
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const info = { index: 0, size: 1, id: 0 };
    for (const [f, v] of readMessage(bin)) {
      if (f === 3) info.size = Math.max(1, v);
      else if (f === 4) info.index = v;
      else if (f === 5) info.id = v;
    }
    return info;
  } catch {
    return null;
  }
}

function writeVarint(out, n) {
  while (n >= 128) {
    out.push((n % 128) | 0x80);
    n = Math.floor(n / 128);
  }
  out.push(n);
}

function writeField(out, field, value) {
  if (typeof value === 'number') {
    writeVarint(out, field * 8);
    writeVarint(out, value);
  } else {
    writeVarint(out, field * 8 + 2);
    writeVarint(out, value.length);
    for (const b of value) out.push(b);
  }
}

/** Can this entry travel inside a Google Authenticator export? (It has no period, and only 6 or 8 digits.) */
export function fitsMigration(e) {
  return e.type !== 'steam' && (e.digits === 6 || e.digits === 8) && (e.type === 'hotp' || e.period === 30);
}

function encodeParams(e) {
  const enc = new TextEncoder();
  const out = [];
  writeField(out, 1, base32Decode(e.secret));
  // Google Authenticator itself writes the name as 'Issuer:account'; match it so every app reads it the same way.
  writeField(out, 2, enc.encode(e.issuer && e.account ? `${e.issuer}:${e.account}` : e.account || e.issuer || ''));
  if (e.issuer) writeField(out, 3, enc.encode(e.issuer));
  writeField(out, 4, { SHA1: 1, SHA256: 2, SHA512: 3 }[e.algorithm] || 1);
  writeField(out, 5, e.digits === 8 ? 2 : 1);
  writeField(out, 6, e.type === 'hotp' ? 1 : 2);
  if (e.type === 'hotp') writeField(out, 7, e.counter || 0);
  return out;
}

/**
 * Entries -> Google Authenticator export QR texts (otpauth-migration://), split so each QR stays
 * easy to scan from a screen. Entries the format cannot carry come back in `skipped`.
 */
export function buildMigration(entries, maxBytes = 450) {
  const fit = entries.filter(fitsMigration);
  const skipped = entries.filter((e) => !fitsMigration(e));
  const chunks = [];
  let cur = [];
  let size = 0;
  for (const e of fit) {
    const p = encodeParams(e);
    if (cur.length && size + p.length > maxBytes) {
      chunks.push(cur);
      cur = [];
      size = 0;
    }
    cur.push(p);
    size += p.length + 3;
  }
  if (cur.length) chunks.push(cur);
  const id = crypto.getRandomValues(new Uint32Array(1))[0] & 0x7fffffff;
  const uris = chunks.map((params, i) => {
    const out = [];
    for (const p of params) writeField(out, 1, p);
    writeField(out, 2, 1);
    writeField(out, 3, chunks.length);
    writeField(out, 4, i);
    writeField(out, 5, id);
    let bin = '';
    for (const b of out) bin += String.fromCharCode(b);
    return `otpauth-migration://offline?data=${encodeURIComponent(btoa(bin))}`;
  });
  return { uris, skipped };
}

/** Any QR / pasted text -> entries. Throws 'not-otp' when it is not an authenticator code. */
export function entriesFromText(text) {
  const lines = String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const out = [];
  for (const line of lines) {
    if (/^otpauth-migration:/i.test(line)) out.push(...parseMigration(line));
    else if (/^otpauth:/i.test(line)) out.push(parseOtpauth(line));
  }
  if (!out.length) throw new Error('not-otp');
  return out;
}

/** Merge new entries into a list, skipping ones whose secret already exists. */
export function mergeEntries(existing, incoming) {
  const seen = new Set(existing.map((e) => `${e.type}:${e.secret}`));
  const added = [];
  const duplicates = [];
  for (const e of incoming) {
    const key = `${e.type}:${e.secret}`;
    if (seen.has(key)) duplicates.push(e);
    else {
      seen.add(key);
      added.push(e);
    }
  }
  return { list: [...existing, ...added], added, duplicates };
}
