// Sanity checks on the extension package: referenced files exist, permissions stay minimal,
// every i18n key used in the code exists in both locales.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const manifest = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'));

test('manifest references existing files', () => {
  const files = [
    manifest.action.default_popup,
    manifest.background.service_worker,
    manifest.options_ui.page,
    ...Object.values(manifest.icons),
    'src/content/crop.js',
    'src/offscreen/offscreen.html',
  ];
  for (const f of files) assert.ok(existsSync(join(root, f)), `missing ${f}`);
});

test('permissions stay minimal', () => {
  assert.deepEqual([...manifest.permissions].sort(), ['activeTab', 'alarms', 'offscreen', 'scripting', 'storage']);
  assert.equal(manifest.host_permissions, undefined);
  assert.equal(manifest.content_scripts, undefined);
  assert.match(manifest.content_security_policy.extension_pages, /script-src 'self'/);
});

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (p.endsWith('.js')) out.push(p);
  }
  return out;
}

test('every t("key") used in src exists in en and id', () => {
  const en = JSON.parse(readFileSync(join(root, '_locales/en/messages.json'), 'utf8'));
  const id = JSON.parse(readFileSync(join(root, '_locales/id/messages.json'), 'utf8'));
  const used = new Set();
  for (const file of walk(join(root, 'src'))) {
    const src = readFileSync(file, 'utf8');
    for (const m of src.matchAll(/\bt\('([A-Za-z0-9_]+)'/g)) used.add(m[1]);
  }
  for (const m of JSON.stringify(manifest).matchAll(/__MSG_(\w+)__/g)) used.add(m[1]);
  const missing = [...used].filter((k) => !(k in en) || !(k in id));
  assert.deepEqual(missing, []);
});
