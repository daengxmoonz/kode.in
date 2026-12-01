import { t, errorText } from '../lib/i18n.js';
import { h, icon, clear, logo, svgEl } from '../lib/dom.js';
import { toast, confirmDialog, passwordField, avatar, applyTheme } from '../lib/ui.js';
import * as vault from '../lib/vault.js';
import { getSettings, updateSettings } from '../lib/settings.js';
import { buildOtpauth, mergeEntries, entriesFromText } from '../lib/otpauth.js';
import { createBackup, openBackup, parseImport } from '../lib/backup.js';
import { decodeBlob, loadJsQR } from '../lib/qr.js';
import { helloAvailable, enableHello } from '../lib/hello.js';
import { passwordScore } from '../lib/crypto.js';

const root = document.getElementById('app');
const lang = chrome.i18n?.getUILanguage?.().startsWith('id') ? 'id' : 'en';
document.documentElement.lang = lang;
document.title = t('optTitle');

let settings = null;

async function boot() {
  settings = await getSettings();
  applyTheme(settings.theme);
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
      h('div', { class: 'panel-head' }, h('div', { class: 'panel-icon' }, icon('lock', 18)), h('div', {}, h('h2', {}, t('optLockedTitle')))),
      h('form', { class: 'stack', onSubmit: async (e) => {
        e.preventDefault();
        btn.disabled = true;
        err.textContent = '';
        try {
          await vault.unlock(pw.input.value);
          await render();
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
    ['appearance', 'eye', t('navAppearance')],
    ['security', 'shield', t('navSecurity')],
    ['backup', 'download', t('navBackup')],
    ['trash', 'trash', `${t('navTrash')}${data.trash.length ? ` · ${data.trash.length}` : ''}`],
    ['about', 'key', t('navAbout')],
  ];
  shell(h('div', { class: 'opt-layout' },
    h('nav', { class: 'opt-nav' }, nav.map(([id, ic, label]) => h('a', { href: `#${id}` }, icon(ic, 16), label))),
    h('main', { class: 'opt-main' },
      appearanceSection(),
      await securitySection(),
      backupSection(data),
      trashSection(data),
      dangerSection(),
      aboutSection())));
}

// ---------------------------------------------------------------- helpers

function panel(id, ic, title, hint, ...body) {
  return h('section', { class: 'panel', id },
    h('div', { class: 'panel-head' }, h('div', { class: 'panel-icon' }, icon(ic, 18)), h('div', {}, h('h2', {}, title), hint && h('p', { class: 'muted' }, hint))),
    ...body);
}

function settingRow(title, hint, control) {
  return h('div', { class: 'setting' }, h('div', {}, h('div', { class: 'setting-title' }, title), hint && h('div', { class: 'muted small' }, hint)), control);
}

function select(options, value, onChange) {
  return h('select', { class: 'input compact', onChange: (e) => onChange(Number(e.target.value)) },
    options.map(([v, label]) => h('option', { value: v, selected: v === value }, label)));
}

function toggle(value, onChange) {
  const input = h('input', { type: 'checkbox', checked: value, onChange: (e) => onChange(e.target.checked) });
  return h('label', { class: 'switch' }, input, h('span'));
}

async function save(patch) {
  settings = await updateSettings(patch);
  toast(t('saved'), { kind: 'ok', duration: 1400 });
}

function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function ago(ts) {
  const rtf = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });
  const days = Math.round((ts - Date.now()) / 86_400_000);
  if (days === 0) {
    const hours = Math.round((ts - Date.now()) / 3_600_000);
    return rtf.format(hours, 'hour');
  }
  return rtf.format(days, 'day');
}


// ---------------------------------------------------------------- appearance

function appearanceSection() {
  const choices = [['system', t('themeSystem')], ['light', t('themeLight')], ['dark', t('themeDark')]];
  const seg = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': t('theme') },
    choices.map(([value, label]) => h('button', {
      type: 'button', role: 'radio', class: settings.theme === value ? 'on' : '', 'aria-checked': String(settings.theme === value),
      onClick: async (e) => {
        seg.querySelectorAll('button').forEach((b) => { b.classList.remove('on'); b.setAttribute('aria-checked', 'false'); });
        e.currentTarget.classList.add('on');
        e.currentTarget.setAttribute('aria-checked', 'true');
        applyTheme(value);
        await save({ theme: value });
      },
    }, label)));
  return panel('appearance', 'eye', t('navAppearance'), null,
    settingRow(t('theme'), t('themeHint'), seg),
    settingRow(t('blurLabels'), t('blurLabelsHint'), toggle(settings.blurLabels, (v) => save({ blurLabels: v }))),
    settingRow(t('showNext'), t('showNextHint'), toggle(settings.showNext, (v) => save({ showNext: v }))));
}

// ---------------------------------------------------------------- security

async function securitySection() {
  const lockOpts = [[1, t('oneMinute')], [5, t('minutes', 5)], [15, t('minutes', 15)], [30, t('minutes', 30)], [60, t('oneHour')], [0, t('onlyOnClose')]];
  const clipOpts = [[15, t('seconds', 15)], [30, t('seconds', 30)], [60, t('seconds', 60)], [0, t('never')]];

  const helloBox = h('div', { class: 'setting' });
  const paintHello = async () => {
    const on = await vault.hasPrf();
    const available = await helloAvailable();
    const control = on
      ? h('div', { class: 'row' }, h('span', { class: 'badge ok' }, icon('check', 14), t('helloOn')),
        h('button', { class: 'btn ghost small', type: 'button', onClick: async () => { await vault.disablePrf(); paintHello(); } }, t('helloDisable')))
      : available
        ? h('button', { class: 'btn primary small', type: 'button', onClick: async (e) => {
          e.currentTarget.disabled = true;
          try {
            await enableHello();
            toast(t('helloOn'), { kind: 'ok' });
          } catch (ex) {
            toast(ex?.name === 'NotAllowedError' ? t('helloCancelled') : errorText(ex), { kind: 'error', duration: 4000 });
          }
          paintHello();
        } }, icon('fingerprint', 16), t('helloEnable'))
        : h('span', { class: 'muted small' }, t('helloUnavailable'));
    helloBox.replaceChildren(h('div', {}, h('div', { class: 'setting-title' }, t('helloTitle')), h('div', { class: 'muted small' }, t('helloHint'))), control);
  };
  await paintHello();

  const cur = passwordField(t('currentPw'));
  const next = passwordField(t('newPw'), 'new-password');
  const next2 = passwordField(t('setupConfirmPh'), 'new-password');
  const pwErr = h('p', { class: 'form-error' });
  const pwForm = h('form', { class: 'stack', onSubmit: async (e) => {
    e.preventDefault();
    pwErr.textContent = '';
    if (next.input.value !== next2.input.value) return (pwErr.textContent = t('setupMismatch'));
    if (passwordScore(next.input.value) < 2 || next.input.value.length < 8) return (pwErr.textContent = t('err_weak_password'));
    try {
      await vault.changePassword(cur.input.value, next.input.value);
      pwForm.reset();
      toast(t('pwChanged'), { kind: 'ok' });
    } catch (ex) {
      pwErr.textContent = errorText(ex);
    }
  } }, h('div', { class: 'grid3' }, cur.el, next.el, next2.el), pwErr, h('div', {}, h('button', { class: 'btn ghost small', type: 'submit' }, t('changePw'))));

  return panel('security', 'shield', t('navSecurity'), t('lockoutInfo'),
    settingRow(t('autoLock'), t('autoLockHint'), select(lockOpts, settings.autoLockMin, (v) => save({ autoLockMin: v }))),
    settingRow(t('clipClear'), t('clipClearHint'), select(clipOpts, settings.clipboardClearSec, (v) => save({ clipboardClearSec: v }))),
    helloBox,
    h('div', { class: 'setting column' }, h('div', { class: 'setting-title' }, t('changePw')), pwForm));
}

// ---------------------------------------------------------------- backup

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
      settings = await updateSettings({ lastBackupAt: Date.now() });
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

  return panel('backup', 'download', t('navBackup'), null,
    h('div', { class: 'block' }, h('h3', {}, t('exportTitle')), h('p', { class: 'muted small' }, t('exportHint')), exportForm, expErr,
      settings.lastBackupAt ? h('p', { class: 'muted small' }, `${t('backupNow')}: ${new Date(settings.lastBackupAt).toLocaleString(lang)}`) : null),
    h('div', { class: 'block' }, h('h3', {}, t('importTitle')), h('p', { class: 'muted small' }, t('importHint')),
      h('div', {}, h('button', { class: 'btn ghost', type: 'button', onClick: () => fileInput.click() }, icon('upload', 16), t('importFile'))), fileInput, importArea),
    h('div', { class: 'block' }, h('h3', {}, t('qrTitle')), h('p', { class: 'muted small' }, t('qrHint')), qrList(data.entries)));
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
    await mergeIntoVault(entries);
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

async function mergeIntoVault(entries) {
  const r = await vault.updateData((d) => {
    const m = mergeEntries(d.entries, entries);
    d.entries = m.list;
    return m;
  });
  toast(t('importResult', r.added.length, r.duplicates.length), { kind: 'ok', duration: 4000 });
  await render();
  document.getElementById('backup')?.scrollIntoView();
}

function qrSvg(text) {
  return loadQrLib().then((qrcode) => {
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

let qrLib;
function loadQrLib() {
  qrLib ||= import('../../vendor/qrcode.mjs').then((m) => m.default);
  return qrLib;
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

// ---------------------------------------------------------------- trash

function trashSection(data) {
  const list = data.trash.length
    ? h('ul', { class: 'acct-list' }, data.trash.map(({ entry, deletedAt }) => h('li', {}, h('div', { class: 'acct' },
      avatar(entry),
      h('div', { class: 'grow' }, h('div', { class: 'setting-title' }, entry.issuer || entry.account), h('div', { class: 'muted small' }, `${entry.account ? `${entry.account} · ` : ''}${t('deletedAgo', ago(deletedAt))}`)),
      h('button', { class: 'btn ghost small', type: 'button', onClick: async () => {
        await vault.updateData((d) => {
          const i = d.trash.findIndex((x) => x.entry.id === entry.id);
          if (i >= 0) d.entries.push(d.trash.splice(i, 1)[0].entry);
        });
        toast(t('restored', entry.issuer || entry.account), { kind: 'ok' });
        await render();
        document.getElementById('trash')?.scrollIntoView();
      } }, icon('restore', 15), t('restore')),
      h('button', { class: 'btn danger-ghost small', type: 'button', title: t('deleteForever'), onClick: async () => {
        const ok = await confirmDialog({ title: t('deleteForever'), body: t('deleteForeverBody', entry.issuer || entry.account), confirm: t('deleteForever'), danger: true });
        if (!ok) return;
        await vault.updateData((d) => { d.trash = d.trash.filter((x) => x.entry.id !== entry.id); });
        await render();
        document.getElementById('trash')?.scrollIntoView();
      } }, icon('trash', 15))))))
    : h('p', { class: 'muted small' }, t('trashEmpty'));
  return panel('trash', 'trash', t('navTrash'), t('trashHint'), list);
}

// ---------------------------------------------------------------- danger + about

function dangerSection() {
  return h('section', { class: 'panel danger-panel' },
    settingRow(t('resetTitle'), t('resetHint'), h('button', { class: 'btn danger small', type: 'button', onClick: async () => {
      const word = t('resetWord');
      const ok = await confirmDialog({ title: t('resetTitle'), body: t('resetConfirmBody'), confirm: t('resetTitle'), danger: true, typeToConfirm: word });
      if (!ok) return;
      await vault.resetVault();
      await chrome.storage.local.remove('settings');
      renderMessage(t('err_no_vault'));
    } }, t('resetTitle'))));
}

function aboutSection() {
  const version = chrome.runtime.getManifest?.().version || 'dev';
  const shortcut = h('kbd', {}, 'Alt+Shift+K');
  chrome.commands?.getAll?.().then((cmds) => {
    const c = cmds.find((x) => x.name === '_execute_action');
    if (c?.shortcut) shortcut.textContent = c.shortcut;
  });
  return panel('about', 'key', t('navAbout'), null,
    h('p', { class: 'about' }, t('aboutBody')),
    h('dl', { class: 'facts' },
      h('dt', {}, t('version')), h('dd', {}, version),
      h('dt', {}, t('shortcut')), h('dd', {}, shortcut, h('span', { class: 'muted small' }, ` · ${t('shortcutHint')}`))),
    h('div', { class: 'row' },
      h('a', { class: 'link', href: 'https://github.com/daengxmoonz/kode.in', target: '_blank', rel: 'noopener' }, t('sourceCode'), icon('external', 13)),
      h('a', { class: 'link', href: 'https://github.com/daengxmoonz/kode.in/blob/main/PRIVACY.md', target: '_blank', rel: 'noopener' }, t('privacyPolicy'), icon('external', 13))));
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
