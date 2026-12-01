import { test } from 'node:test';
import assert from 'node:assert/strict';
import { base32Decode, base32Encode } from '../src/lib/base32.js';
import { generate, codeAt, prettyCode } from '../src/lib/otp.js';
import { parseOtpauth, buildOtpauth, parseMigration, buildMigration, migrationInfo, entriesFromText, mergeEntries, normalizeEntry } from '../src/lib/otpauth.js';
import { registrableDomain, hostMatches, domainStatus, guessDomain } from '../src/lib/domains.js';

const enc = (s) => base32Encode(new TextEncoder().encode(s));
// RFC 6238 test secrets.
const S1 = enc('12345678901234567890');
const S256 = enc('12345678901234567890123456789012');
const S512 = enc('1234567890123456789012345678901234567890123456789012345678901234');

test('base32 round trip', () => {
  const bytes = crypto.getRandomValues(new Uint8Array(37));
  assert.deepEqual(base32Decode(base32Encode(bytes)), bytes);
  assert.deepEqual(base32Decode('jbsw y3dp-ehpk 3pxp'), base32Decode('JBSWY3DPEHPK3PXP'));
});

test('RFC 4226 HOTP vectors', async () => {
  const expected = ['755224', '287082', '359152', '969429', '338314', '254676', '287922', '162583', '399871', '520489'];
  const e = normalizeEntry({ type: 'hotp', secret: S1 });
  for (let i = 0; i < expected.length; i++) assert.equal(await codeAt(e, i), expected[i]);
});

test('RFC 6238 TOTP vectors (8 digits)', async () => {
  const cases = [
    [59, '94287082', '46119246', '90693936'],
    [1111111109, '07081804', '68084774', '25091201'],
    [1234567890, '89005924', '91819424', '93441116'],
    [20000000000, '65353130', '77737706', '47863826'],
  ];
  for (const [t, c1, c256, c512] of cases) {
    const now = t * 1000;
    assert.equal((await generate(normalizeEntry({ secret: S1, digits: 8 }), now)).code, c1);
    assert.equal((await generate(normalizeEntry({ secret: S256, digits: 8, algorithm: 'SHA256' }), now)).code, c256);
    assert.equal((await generate(normalizeEntry({ secret: S512, digits: 8, algorithm: 'SHA-512' }), now)).code, c512);
  }
});

test('TOTP remaining time and next code', async () => {
  const r = await generate(normalizeEntry({ secret: S1 }), 59_000);
  assert.equal(Math.round(r.remaining), 1);
  const after = await generate(normalizeEntry({ secret: S1 }), 60_000);
  assert.equal(r.next, after.code);
});

test('Steam codes are 5 chars from the Steam alphabet', async () => {
  const r = await generate(normalizeEntry({ type: 'steam', secret: S1 }), 59_000);
  assert.match(r.code, /^[23456789BCDFGHJKMNPQRTVWXY]{5}$/);
});

test('prettyCode', () => {
  assert.equal(prettyCode('281831'), '281 831');
  assert.equal(prettyCode('12345678'), '1234 5678');
  assert.equal(prettyCode('2BCDF'), '2BCDF');
});

test('parse otpauth URI', () => {
  const e = parseOtpauth('otpauth://totp/ACME%20Co:john@example.com?secret=JBSWY3DPEHPK3PXP&issuer=ACME%20Co&algorithm=SHA256&digits=8&period=60');
  assert.equal(e.issuer, 'ACME Co');
  assert.equal(e.account, 'john@example.com');
  assert.equal(e.algorithm, 'SHA256');
  assert.equal(e.digits, 8);
  assert.equal(e.period, 60);
  const g = parseOtpauth('otpauth://totp/Google:me@gmail.com?secret=JBSWY3DPEHPK3PXP');
  assert.equal(g.domain, 'google.com');
  const h = parseOtpauth('otpauth://hotp/x?secret=JBSWY3DPEHPK3PXP&counter=7');
  assert.equal(h.type, 'hotp');
  assert.equal(h.counter, 7);
  const s = parseOtpauth('otpauth://totp/Steam:me?secret=JBSWY3DPEHPK3PXP&encoder=steam');
  assert.equal(s.type, 'steam');
  assert.throws(() => parseOtpauth('https://example.com'), /not-otpauth/);
  assert.throws(() => parseOtpauth('otpauth://totp/x?secret=!!'), /invalid-secret/);
});

test('build -> parse round trip', () => {
  const e = normalizeEntry({ issuer: 'A:B', account: 'c d', secret: S1, digits: 8, period: 60, algorithm: 'SHA512' });
  const back = parseOtpauth(buildOtpauth(e));
  for (const k of ['issuer', 'secret', 'digits', 'period', 'algorithm']) assert.equal(back[k], e[k]);
});

test('Google Authenticator migration payload', () => {
  // Payload with two accounts, built by hand to match the official proto.
  const enc8 = new TextEncoder();
  const field = (n, bytes) => [n * 8 + 2, bytes.length, ...bytes];
  const varint = (n, v) => [n * 8, v];
  const p1 = [...field(1, [0x48, 0x65, 0x6c, 0x6c, 0x6f, 0x21, 0xde, 0xad, 0xbe, 0xef]), ...field(2, enc8.encode('Google:me@gmail.com')), ...field(3, enc8.encode('Google')), ...varint(4, 1), ...varint(5, 1), ...varint(6, 2)];
  const p2 = [...field(1, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]), ...field(2, enc8.encode('bob')), ...varint(4, 2), ...varint(5, 2), ...varint(6, 1), ...varint(7, 5)];
  const payload = new Uint8Array([...field(1, p1), ...field(1, p2), ...varint(2, 1)]);
  const b64 = btoa(String.fromCharCode(...payload));
  const list = parseMigration(`otpauth-migration://offline?data=${encodeURIComponent(b64)}`);
  assert.equal(list.length, 2);
  assert.equal(list[0].issuer, 'Google');
  assert.equal(list[0].account, 'me@gmail.com');
  assert.equal(list[0].secret, 'JBSWY3DPEHPK3PXP');
  assert.equal(list[1].type, 'hotp');
  assert.equal(list[1].algorithm, 'SHA256');
  assert.equal(list[1].digits, 8);
  assert.equal(list[1].counter, 5);
  // Raw '+' must survive (URLSearchParams would break it).
  assert.equal(parseMigration(`otpauth-migration://offline?data=${b64}`).length, 2);
});

test('entriesFromText + duplicate detection', () => {
  const text = 'otpauth://totp/A:a?secret=JBSWY3DPEHPK3PXP\nhello\notpauth://totp/B:b?secret=KRSXG5CTMVRXEZLU';
  const list = entriesFromText(text);
  assert.equal(list.length, 2);
  assert.throws(() => entriesFromText('https://hahah.id'), /not-otp/);
  const r = mergeEntries([list[0]], list);
  assert.equal(r.added.length, 1);
  assert.equal(r.duplicates.length, 1);
  assert.equal(r.list.length, 2);
});

test('domains and anti-phishing', () => {
  assert.equal(registrableDomain('accounts.google.com'), 'google.com');
  assert.equal(registrableDomain('sso.kemkes.go.id'), 'kemkes.go.id');
  assert.equal(registrableDomain('192.168.1.30'), '192.168.1.30');
  assert.ok(hostMatches('accounts.google.com', 'google.com'));
  assert.ok(!hostMatches('google.com.evil.io', 'google.com'));
  assert.ok(!hostMatches('notgoogle.com', 'google.com'));
  assert.equal(domainStatus('login.microsoftonline.com', { domain: guessDomain('Microsoft') }), 'match');
  assert.equal(domainStatus('g00gle-login.xyz', { domain: 'google.com' }), 'mismatch');
  assert.equal(domainStatus('x.com', { domain: '' }), 'unknown');
});

test('Google Authenticator export: build, split and read back', () => {
  const list = [];
  for (let i = 0; i < 40; i++) list.push(normalizeEntry({ issuer: `Service ${i}`, account: `user${i}@example.com`, secret: enc(`secret-number-${i}-xx`) }));
  list.push(normalizeEntry({ type: 'hotp', issuer: 'Bank', account: 'me', secret: S256, algorithm: 'SHA256', digits: 8, counter: 7 }));
  list.push(normalizeEntry({ type: 'steam', issuer: 'Steam', account: 'daeng', secret: S1 }));
  list.push(normalizeEntry({ issuer: 'Odd', account: 'x', secret: S1, period: 60 }));
  const { uris, skipped } = buildMigration(list);
  assert.deepEqual(skipped.map((e) => e.issuer), ['Steam', 'Odd']);
  assert.ok(uris.length > 1);
  const back = uris.flatMap((u) => parseMigration(u));
  assert.equal(back.length, 41);
  for (const [i, e] of back.entries()) {
    for (const k of ['type', 'issuer', 'account', 'secret', 'algorithm', 'digits', 'counter']) assert.equal(e[k], list[i][k], `${i} ${k}`);
  }
  const infos = uris.map(migrationInfo);
  assert.deepEqual(infos.map((x) => x.index), uris.map((_, i) => i));
  assert.ok(infos.every((x) => x.size === uris.length && x.id === infos[0].id));
  assert.equal(migrationInfo('otpauth://totp/A?secret=JBSWY3DPEHPK3PXP'), null);
});

test('export bytes match a real Google Authenticator export', () => {
  // Real export of Example:alice@google.com; only the random batch id (last field) differs.
  const ga = 'CjEKCkhlbGxvId6tvu8SGEV4YW1wbGU6YWxpY2VAZ29vZ2xlLmNvbRoHRXhhbXBsZSABKAEwAhABGAEgACjr4JKK%2Bf%2F%2F%2F%2F8B';
  const bytes = (b64) => [...atob(decodeURIComponent(b64))].map((c) => c.charCodeAt(0));
  const e = normalizeEntry({ issuer: 'Example', account: 'alice@google.com', secret: base32Encode(new Uint8Array([0x48, 0x65, 0x6c, 0x6c, 0x6f, 0x21, 0xde, 0xad, 0xbe, 0xef])) });
  const ours = bytes(buildMigration([e]).uris[0].split('data=')[1]);
  const theirs = bytes(ga);
  // Compare the account block (secret, 'Issuer:account', issuer, algorithm, digits, type) and version/batch fields.
  assert.equal(ours[1], 53);
  assert.deepEqual(ours.slice(2, 55), theirs.slice(2, 55));
  assert.deepEqual(ours.slice(55, 61), theirs.slice(55, 61));
});
