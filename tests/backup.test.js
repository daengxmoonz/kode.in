import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBackup, openBackup, parseImport } from '../src/lib/backup.js';
import { normalizeEntry } from '../src/lib/otpauth.js';

const SECRET = 'JBSWY3DPEHPK3PXP';

test('encrypted backup round trip', async () => {
  const entries = [normalizeEntry({ issuer: 'Google', account: 'me', secret: SECRET, group: 'Kantor' })];
  const file = await createBackup(entries, 'backup-pass-123');
  const text = JSON.stringify(file);
  assert.ok(!text.includes(SECRET));
  assert.ok(!text.includes('Google'));
  const parsed = parseImport(text);
  assert.ok(parsed.encrypted);
  await assert.rejects(openBackup(parsed.encrypted, 'wrong-pass-123'), { code: 'bad-password' });
  const back = await openBackup(parsed.encrypted, 'backup-pass-123');
  assert.equal(back[0].secret, SECRET);
  assert.equal(back[0].group, 'Kantor');
});

test('Aegis plain export', () => {
  const aegis = { version: 1, header: { slots: null, params: null }, db: { version: 2, entries: [
    { type: 'totp', name: 'me@x.com', issuer: 'GitHub', info: { secret: SECRET, algo: 'SHA1', digits: 6, period: 30 } },
    { type: 'hotp', name: 'bank', issuer: 'Bank', info: { secret: SECRET, algo: 'SHA256', digits: 8, counter: 3 } },
    { type: 'yandex', name: 'skip', issuer: 'Y', info: { secret: '!!' } },
  ] } };
  const { entries } = parseImport(JSON.stringify(aegis));
  assert.equal(entries.length, 2);
  assert.equal(entries[0].domain, 'github.com');
  assert.equal(entries[1].type, 'hotp');
  assert.equal(entries[1].counter, 3);
  assert.throws(() => parseImport(JSON.stringify({ header: { slots: [] }, db: 'base64...' })), { code: 'encrypted-aegis' });
});

test('2FAS export', () => {
  const twofas = { schemaVersion: 4, services: [
    { name: 'Steam', secret: SECRET, otp: { account: 'daeng', digits: 5, period: 30, algorithm: 'SHA1', tokenType: 'STEAM' } },
    { name: 'LinkedIn', secret: SECRET, otp: { label: 'LinkedIn:me', account: 'me', issuer: 'LinkedIn', digits: 6, period: 30, algorithm: 'SHA1', tokenType: 'TOTP' } },
  ] };
  const { entries } = parseImport(JSON.stringify(twofas));
  assert.equal(entries[0].type, 'steam');
  assert.equal(entries[1].issuer, 'LinkedIn');
  assert.throws(() => parseImport(JSON.stringify({ services: [], servicesEncrypted: 'xx' })), { code: 'encrypted-2fas' });
});

test('plain otpauth list and garbage', () => {
  assert.equal(parseImport(`otpauth://totp/A:a?secret=${SECRET}\notpauth://totp/B:b?secret=${SECRET}`).entries.length, 2);
  assert.throws(() => parseImport('{"hello":1}'), { code: 'bad-backup' });
  assert.throws(() => parseImport('just text'), { code: 'bad-backup' });
});
