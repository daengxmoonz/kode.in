// RFC 4648 base32 (no padding on output, tolerant on input).
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function normalizeBase32(input) {
  return String(input || '').toUpperCase().replace(/[\s\-_]/g, '').replace(/=+$/, '');
}

export function isValidBase32(input) {
  const s = normalizeBase32(input);
  return s.length >= 8 && /^[A-Z2-7]+$/.test(s);
}

export function base32Decode(input) {
  const s = normalizeBase32(input);
  if (!s) throw new Error('empty-secret');
  const out = [];
  let bits = 0;
  let value = 0;
  for (const ch of s) {
    const idx = ALPHABET.indexOf(ch);
    if (idx < 0) throw new Error('invalid-secret');
    value = ((value << 5) | idx) & 0xfff;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

export function base32Encode(bytes) {
  let out = '';
  let bits = 0;
  let value = 0;
  for (const b of bytes) {
    value = ((value << 8) | b) & 0xffff;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}
