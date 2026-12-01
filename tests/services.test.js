import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findService, brandSlug, logoOf, guessDomain, iconChoices, serviceByIcon } from '../src/lib/domains.js';
import { SERVICES, LOGOS } from '../src/lib/services.js';
import { normalizeEntry, normalizeIcon } from '../src/lib/otpauth.js';
import { createBackup, openBackup } from '../src/lib/backup.js';

test('service list is consistent', () => {
  assert.ok(SERVICES.length >= 300);
  for (const s of SERVICES) {
    assert.ok(s.name && s.keys.length, s.name);
    if (s.icon) assert.ok(LOGOS[s.icon], `logo for ${s.name}`);
  }
  assert.ok(iconChoices().length >= 250);
});

test('names match whole words, longest first', () => {
  assert.equal(findService('Google')?.name, 'Google');
  assert.equal(findService('google workspace')?.name, 'Google');
  assert.equal(findService('Dropbox')?.name, 'Dropbox');
  assert.equal(findService('Box')?.name, 'Box');
  assert.equal(findService('Sandbox Corp'), null);
  assert.equal(findService('Twitter')?.name, 'X');
  assert.equal(findService('Blizzard Entertainment')?.name, 'Battle.net');
  assert.equal(findService('GitHub Enterprise')?.name, 'GitHub');
  assert.equal(findService('BSRE'), null);
  assert.equal(brandSlug('Proton Mail'), 'proton');
  assert.equal(brandSlug('Tokopedia'), ''); // recognised, but no logo available
  assert.equal(brandSlug('Crypto.com'), 'cryptodotcom'); // slug saved by older versions
  assert.equal(guessDomain('Microsoft'), 'microsoft.com, live.com, microsoftonline.com');
  assert.ok(logoOf('github').body.includes('<path'));
  assert.equal(logoOf('google').mono, false); // full colour
  for (const [slug, [, body]] of Object.entries(LOGOS)) assert.ok(!/<script|on[a-z]+=|javascript:|<foreignObject/i.test(body), slug);
  assert.equal(serviceByIcon('steam')?.name, 'Steam');
});

test('custom icons are validated', () => {
  assert.equal(normalizeIcon('brand:github'), 'brand:github');
  assert.equal(normalizeIcon('brand:../x'), '');
  assert.equal(normalizeIcon('img:data:image/png;base64,iVBORw0KGgo='), 'img:data:image/png;base64,iVBORw0KGgo=');
  assert.equal(normalizeIcon('img:data:text/html;base64,PHNjcmlwdD4='), '');
  assert.equal(normalizeIcon('img:javascript:alert(1)'), '');
  assert.equal(normalizeIcon(`img:data:image/png;base64,${'A'.repeat(70_000)}`), '');
  assert.equal(normalizeEntry({ issuer: 'BSRE', secret: 'JBSWY3DPEHPK3PXP', icon: 'brand:google' }).icon, 'brand:google');
});

test('backups keep custom icons', async () => {
  const e = normalizeEntry({ issuer: 'BSRE', secret: 'JBSWY3DPEHPK3PXP', icon: 'img:data:image/png;base64,iVBORw0KGgo=' });
  const back = await openBackup(await createBackup([e], 'backup-pass-123'), 'backup-pass-123');
  assert.equal(back[0].icon, e.icon);
});
