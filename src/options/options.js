// Full-page settings. The popup has the same sections (see lib/settings-ui.js); this page adds
// backup / import (file pickers and downloads behave better in a tab) and Windows Hello setup.
import { t, errorText } from '../lib/i18n.js';
import { h, icon, solidIcon, clear, logo, svgEl } from '../lib/dom.js';
import { toast, passwordField, avatar, applyTheme } from '../lib/ui.js';
import * as vault from '../lib/vault.js';
import { getSettings, updateSettings } from '../lib/settings.js';
import { buildOtpauth, mergeEntries, entriesFromText } from '../lib/otpauth.js';
import { createBackup, openBackup, parseImport } from '../lib/backup.js';
import { decodeBlob, loadJsQR } from '../lib/qr.js';
import { settingsUI } from '../lib/settings-ui.js';

const root = document.getElementById('app');
const lang = chrome.i18n?.getUILanguage?.().startsWith('id') ? 'id' : 'en';
document.documentElement.lang = lang;
document.title = t('optTitle');

let ui = null;

async function boot() {
  const settings = await getSettings();
  applyTheme(settings.theme);
  ui = settingsUI({
    settings,
    refresh: async (id) => {
      await render();
      document.getElementById(id)?.scrollIntoView();
    },
    onReset: () => renderMessage(t('err_no_vault')),
  });
  if (!(await vault.isSetup())) return renderMessage(t('err_no_vault'));
  if (!(await vault.isUnlocked())) return renderUnlock();
  await render();
  if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
}

function shell(...content) {
  clear(root).append(
    h('header', { class: 'opt-header' }, h('div', { class: 'brand' }, logo(26), h('span', {}, 'kode.in')), h('span', { class: 'muted' }, t('settingsTitle'))),
    ...content.filter(Boolean));
}

function renderMessage(text) {
  shell(h('main', { class: 'opt-narrow' }, h('section', { class: 'panel center' }, h('p', {}, text))));
}

function renderUnlock() {
  const pw = passwordField(t('lockPasswordPh'));
  const err = h('p', { class: 'form-error' });
  const btn = h('button', { class: 'btn primary', type: 'submit' }, t('unlock'));
  shell(h('main', { class: 'opt-narrow' },
    h('section', { class: 'panel' },
      h('div', { class: 'panel-head' }, h('div', { class: 'panel-icon' }, solidIcon('lock', 22)), h('div', {}, h('h2', {}, t('optLockedTitle')))),
      h('form', { class: 'stack', onSubmit: async (e) => {
        e.preventDefault();
        btn.disabled = true;
        err.textContent = '';
        try {
          await vault.unlock(pw.input.value);
          await render();
          if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
        } catch (ex) {
          btn.disabled = false;
          err.textContent = ex.code === 'locked-out' ? t('lockedOutFor', Math.ceil((ex.until - Date.now()) / 1000)) : errorText(ex);
        }
      } }, pw.el, err, h('div', {}, btn)))));
  pw.input.focus();
}

async function render() {
  await vault.touch();
  const data = await vault.loadData();
  const nav = [
    ['appearance', 'palette', t('navAppearance')],
    ['security', 'shield', t('navSecurity')],
    ['backup', 'backup', t('navBackup')],
    ['trash', 'trash', `${t('navTrash')}${data.trash.length ? ` · ${data.trash.length}` : ''}`],
    ['about', 'info', t('navAbout')],
  ];
  shell(h('div', { class: 'opt-layout' },
    h('nav', { class: 'opt-nav' }, nav.map(([id, ic, label]) => h('a', { href: `#${id}` }, solidIcon(ic, 18), label))),
    h('main', { class: 'opt-main' },
      ui.appearance(),
      await ui.security(),
      backupSection(data),
      ui.trash(data),
      ui.danger(),
      ui.about())));
}

// ---------------------------------------------------------------- backup

function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function backupSection(data) {
  const pw = passwordField(t('exportPwPh'), 'new-password');
  const expErr = h('p', { class: 'form-error' });
  const exportForm = h('form', { class: 'row wrap', onSubmit: async (e) => {
    e.preventDefault();
    expErr.textContent = '';
    try {
      const entries = await vault.loadEntries();
      const file = await createBackup(entries, pw.input.value);
      const stamp = new Date().toISOString().slice(0, 10).replaceAll('-', '');
      download(`kodein-backup-${stamp}.json`, JSON.stringify(file, null, 2));
      ui.settings = await updateSettings({ lastBackupAt: Date.now() });
      pw.input.value = '';
      toast(t('exported'), { kind: 'ok' });
    } catch (ex) {
      expErr.textContent = errorText(ex);
    }
  } }, h('div', { class: 'grow' }, pw.el), h('button', { class: 'btn primary', type: 'submit' }, icon('download', 16), t('exportBtn')));

  const importArea = h('div', { class: 'stack' });
  const fileInput = h('input', { type: 'file', accept: '.json,.2fas,.txt,image/*', hidden: true, onChange: (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (f) importFile(f, importArea);
  } });

  const last = ui.settings.lastBackupAt;
  return ui.panel('backup', 'backup', t('navBackup'), null,
    h('div', { class: 'opt-block' }, h('h3', {}, t('exportTitle')), h('p', { class: 'muted small' }, t('exportHint')), exportForm, expErr,
      last ? h('p', { class: 'muted small' }, `${t('backupNow')}: ${new Date(last).toLocaleString(lang)}`) : null),
    h('div', { class: 'opt-block' }, h('h3', {}, t('importTitle')), h('p', { class: 'muted small' }, t('importHint')),
      h('div', {}, h('button', { class: 'btn ghost', type: 'button', onClick: () => fileInput.click() }, icon('upload', 16), t('importFile'))), fileInput, importArea),
    h('div', { class: 'opt-block' }, h('h3', {}, t('qrTitle')), h('p', { class: 'muted small' }, t('qrHint')), qrList(data.entries)));
}

async function importFile(file, area) {
  area.replaceChildren();
  try {
    let entries;
    if (file.type.startsWith('image/')) {
      const text = await decodeBlob(await loadJsQR(), file);
      if (!text) throw Object.assign(new Error('no-qr'), { code: 'no-qr' });
      entries = entriesFromText(text);
    } else {
      const parsed = parseImport(await file.text());
      if (parsed.encrypted) {
        entries = await askBackupPassword(parsed.encrypted, area);
        if (!entries) return;
      } else entries = parsed.entries;
    }
    const r = await vault.updateData((d) => {
      const m = mergeEntries(d.entries, entries);
      d.entries = m.list;
      return m;
    });
    toast(t('importResult', r.added.length, r.duplicates.length), { kind: 'ok', duration: 4000 });
    await render();
    document.getElementById('backup')?.scrollIntoView();
  } catch (ex) {
    toast(errorText(ex), { kind: 'error', duration: 4000 });
  }
}

function askBackupPassword(obj, area) {
  return new Promise((resolve) => {
    const pw = passwordField(t('lockPasswordPh'));
    const err = h('p', { class: 'form-error' });
    const form = h('form', { class: 'inline-ask', onSubmit: async (e) => {
      e.preventDefault();
      try {
        const entries = await openBackup(obj, pw.input.value);
        area.replaceChildren();
        resolve(entries);
      } catch (ex) {
        err.textContent = errorText(ex);
      }
    } }, h('p', { class: 'small' }, icon('lock', 14), ` ${t('importPw')}`), h('div', { class: 'row' }, h('div', { class: 'grow' }, pw.el), h('button', { class: 'btn primary', type: 'submit' }, t('import')),
      h('button', { class: 'btn ghost', type: 'button', onClick: () => { area.replaceChildren(); resolve(null); } }, t('cancel'))), err);
    area.replaceChildren(form);
    pw.input.focus();
  });
}

let qrLib;
function qrSvg(text) {
  qrLib ||= import('../../vendor/qrcode.mjs').then((m) => m.default);
  return qrLib.then((qrcode) => {
    const q = qrcode(0, 'M');
    q.addData(text);
    q.make();
    const n = q.getModuleCount();
    const m = 3; // quiet zone
    let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`;
    const svg = svgEl('svg', { viewBox: `0 0 ${n + 2 * m} ${n + 2 * m}`, class: 'qr', 'shape-rendering': 'crispEdges' });
    svg.append(svgEl('rect', { width: n + 2 * m, height: n + 2 * m, fill: '#fff' }), svgEl('path', { d, fill: '#000' }));
    return svg;
  });
}

function qrList(entries) {
  if (!entries.length) return h('p', { class: 'muted small' }, t('emptyTitle'));
  return h('ul', { class: 'acct-list' }, entries.map((e) => {
    const slot = h('div', { class: 'qr-slot' });
    let timer = 0;
    const btn = h('button', { class: 'btn ghost small', type: 'button', onClick: async () => {
      if (slot.firstChild) {
        slot.replaceChildren();
        btn.textContent = t('qrShow');
        clearTimeout(timer);
        return;
      }
      slot.replaceChildren(await qrSvg(buildOtpauth(e)));
      btn.textContent = t('qrHide');
      timer = setTimeout(() => { slot.replaceChildren(); btn.textContent = t('qrShow'); }, 60_000);
    } }, t('qrShow'));
    return h('li', {}, h('div', { class: 'acct' }, avatar(e), h('div', { class: 'grow' }, h('div', { class: 'setting-title' }, e.issuer || e.account), h('div', { class: 'muted small' }, e.account)), btn), slot);
  }));
}

chrome.storage.onChanged?.addListener((changes, area) => {
  if (area === 'session' && changes.dek && !changes.dek.newValue && document.querySelector('.opt-layout')) renderUnlock();
});

// Count activity on this page so auto-lock does not fire while the user is working here.
let touched = 0;
document.addEventListener('pointerdown', () => {
  if (Date.now() - touched > 10_000) {
    touched = Date.now();
    vault.touch();
  }
}, true);

boot().catch((ex) => {
  console.error(ex);
  renderMessage(errorText(ex));
});
