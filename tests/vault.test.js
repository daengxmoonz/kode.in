import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { installFakeChrome } from './fake-chrome.js';
import * as vault from '../src/lib/vault.js';
import { updateSettings } from '../src/lib/settings.js';
import { randomBytes, toB64, passwordScore } from '../src/lib/crypto.js';
import { normalizeEntry } from '../src/lib/otpauth.js';

const PW = 'correct horse battery';
const entry = () => normalizeEntry({ issuer: 'Google', account: 'me@gmail.com', secret: 'JBSWY3DPEHPK3PXP' });

beforeEach(() => installFakeChrome());

test('setup, save, lock, unlock', async () => {
  await vault.setup(PW);
  assert.ok(await vault.isUnlocked());
  await vault.updateData((d) => { d.entries.push(entry()); });
  await vault.lock();
  assert.equal(await vault.isUnlocked(), false);
  await assert.rejects(vault.loadEntries(), { code: 'locked' });
  await vault.unlock(PW);
  const list = await vault.loadEntries();
  assert.equal(list.length, 1);
  assert.equal(list[0].issuer, 'Google');
});

test('nothing secret is stored in plain text', async () => {
  await vault.setup(PW);
  await vault.updateData((d) => { d.entries.push(entry()); });
  const dump = JSON.stringify(await chrome.storage.local.get(null));
  assert.ok(!dump.includes('JBSWY3DPEHPK3PXP'));
  assert.ok(!dump.includes('me@gmail.com'));
  assert.ok(!dump.includes(PW));
});

test('wrong password and lockout backoff', async () => {
  await vault.setup(PW);
  await vault.lock();
  for (let i = 0; i < 4; i++) await assert.rejects(vault.unlock('nope-nope'), { code: 'bad-password' });
  const err = await vault.unlock('nope-nope').catch((e) => e);
  assert.equal(err.code, 'locked-out');
  assert.ok(err.until > Date.now());
  // Even the right password is refused while locked out.
  await assert.rejects(vault.unlock(PW), { code: 'locked-out' });
  await chrome.storage.local.set({ lockout: { fails: 5, until: 0 } });
  await vault.unlock(PW);
  assert.deepEqual(await vault.lockoutState(), { fails: 0, until: 0 });
});

test('auto-lock after inactivity', async () => {
  await vault.setup(PW);
  await updateSettings({ autoLockMin: 1 });
  await chrome.storage.session.set({ lastActive: Date.now() - 61_000 });
  assert.equal(await vault.isUnlocked(), false);
  const { dek } = await chrome.storage.session.get('dek');
  assert.equal(dek, undefined);
});

test('change password keeps data', async () => {
  await vault.setup(PW);
  await vault.updateData((d) => { d.entries.push(entry()); });
  await assert.rejects(vault.changePassword('wrong-one', 'new password 123'), { code: 'bad-password' });
  await vault.changePassword(PW, 'new password 123');
  await vault.lock();
  await assert.rejects(vault.unlock(PW), { code: 'bad-password' });
  await vault.unlock('new password 123');
  assert.equal((await vault.loadEntries()).length, 1);
});

test('passkey PRF wrap unlocks the same vault', async () => {
  await vault.setup(PW);
  await vault.updateData((d) => { d.entries.push(entry()); });
  const prfOutput = randomBytes(32);
  await vault.enablePrf({ credId: 'abc', salt: toB64(randomBytes(32)), prfOutput });
  await vault.lock();
  await assert.rejects(vault.unlockWithPrf(randomBytes(32)), { code: 'prf-failed' });
  await vault.unlockWithPrf(prfOutput);
  assert.equal((await vault.loadEntries()).length, 1);
});

test('concurrent updates are serialised', async () => {
  await vault.setup(PW);
  await Promise.all(Array.from({ length: 5 }, (_, i) => vault.updateData((d) => {
    d.entries.push(normalizeEntry({ issuer: `S${i}`, secret: 'JBSWY3DPEHPK3PXP' }));
  })));
  assert.equal((await vault.loadEntries()).length, 5);
});

test('old trash is purged', async () => {
  await vault.setup(PW);
  await vault.updateData((d) => {
    d.trash.push({ entry: entry(), deletedAt: Date.now() - 31 * 86_400_000 });
    d.trash.push({ entry: entry(), deletedAt: Date.now() });
  });
  assert.equal((await vault.loadData()).trash.length, 1);
});

test('password score', () => {
  assert.equal(passwordScore(''), 0);
  assert.ok(passwordScore('aaaaaaaa') <= 1);
  assert.ok(passwordScore('Tr4ck-Pelangi-Senja!92') >= 3);
});
