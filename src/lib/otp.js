// HOTP (RFC 4226), TOTP (RFC 6238) and Steam Guard codes, using WebCrypto only.
import { base32Decode, normalizeBase32 } from './base32.js';

export const ALGORITHMS = ['SHA1', 'SHA256', 'SHA512'];
export const TYPES = ['totp', 'hotp', 'steam'];
const HASH = { SHA1: 'SHA-1', SHA256: 'SHA-256', SHA512: 'SHA-512' };
const STEAM_CHARS = '23456789BCDFGHJKMNPQRTVWXY';

// Imported keys are non-extractable and cached per page lifetime.
const keyCache = new Map();

async function hmacKey(secret, algorithm) {
  const id = `${algorithm}:${normalizeBase32(secret)}`;
  let key = keyCache.get(id);
  if (!key) {
    key = crypto.subtle.importKey('raw', base32Decode(secret), { name: 'HMAC', hash: HASH[algorithm] || 'SHA-1' }, false, ['sign']);
    keyCache.set(id, key);
  }
  return key;
}

export function clearKeyCache() {
  keyCache.clear();
}

function counterBytes(counter) {
  const buf = new ArrayBuffer(8);
  const view = new DataView(buf);
  view.setUint32(0, Math.floor(counter / 2 ** 32));
  view.setUint32(4, counter >>> 0);
  return buf;
}

// Dynamic truncation: a 31-bit integer.
export async function hotpValue(secret, counter, algorithm = 'SHA1') {
  const key = await hmacKey(secret, algorithm);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, counterBytes(counter)));
  const offset = mac[mac.length - 1] & 0x0f;
  return ((mac[offset] & 0x7f) << 24) | (mac[offset + 1] << 16) | (mac[offset + 2] << 8) | mac[offset + 3];
}

function format(value, type, digits) {
  if (type === 'steam') {
    let out = '';
    for (let i = 0; i < 5; i++) {
      out += STEAM_CHARS[value % STEAM_CHARS.length];
      value = Math.floor(value / STEAM_CHARS.length);
    }
    return out;
  }
  return String(value % 10 ** digits).padStart(digits, '0');
}

export async function codeAt(entry, counter) {
  const value = await hotpValue(entry.secret, counter, entry.type === 'steam' ? 'SHA1' : entry.algorithm);
  return format(value, entry.type, entry.digits);
}

/**
 * Current code for an entry.
 * TOTP/Steam: { code, next, remaining, period }. HOTP: { code, counter }.
 */
export async function generate(entry, now = Date.now()) {
  if (entry.type === 'hotp') {
    return { code: await codeAt(entry, entry.counter || 0), counter: entry.counter || 0 };
  }
  const period = entry.type === 'steam' ? 30 : entry.period || 30;
  const seconds = now / 1000;
  const counter = Math.floor(seconds / period);
  const remaining = period - (seconds % period);
  const [code, next] = await Promise.all([codeAt(entry, counter), codeAt(entry, counter + 1)]);
  return { code, next, remaining, period };
}

// "281831" -> "281 831", "12345678" -> "1234 5678", Steam stays as-is.
export function prettyCode(code) {
  if (!/^\d+$/.test(code) || code.length < 6) return code;
  const half = Math.ceil(code.length / 2);
  return `${code.slice(0, half)} ${code.slice(half)}`;
}
