// Full-page settings. The popup has the same sections (see lib/settings-ui.js); this page adds
// backup / import (file pickers and downloads behave better in a tab) and Windows Hello setup.
import { t, errorText } from '../lib/i18n.js';
import { h, icon, solidIcon, clear, logo, svgEl } from '../lib/dom.js';
import { toast, passwordField, avatar, applyTheme } from '../lib/ui.js';
import * as vault from '../lib/vault.js';
import { getSettings, updateSettings } from '../lib/settings.js';
import { buildOtpauth, buildMigration, migrationInfo, mergeEntries, entriesFromText } from '../lib/otpauth.js';
import { createBackup, openBackup, parseImport } from '../lib/backup.js';
import { decodeBitmap, decodeBlob, loadJsQR } from '../lib/qr.js';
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
  stopCamera();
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

  const transferArea = h('div', { class: 'stack' });
  const transferIdle = () => transferArea.replaceChildren(h('div', {}, h('button', { class: 'btn primary', type: 'button', disabled: !data.entries.length,
    onClick: () => transferPick(data.entries, transferArea, transferIdle) }, icon('qr', 16), t('xferStart'))));
  transferIdle();
  const cameraArea = h('div', { class: 'stack' });
  const cameraIdle = () => cameraArea.replaceChildren(h('div', {}, h('button', { class: 'btn ghost', type: 'button',
    onClick: () => cameraScan(cameraArea, cameraIdle) }, icon('camera', 16), t('camStart'))));
  cameraIdle();

  const last = ui.settings.lastBackupAt;
  return ui.panel('backup', 'backup', t('navBackup'), null,
    h('div', { class: 'opt-block' }, h('h3', {}, t('exportTitle')), h('p', { class: 'muted small' }, t('exportHint')), exportForm, expErr,
      last ? h('p', { class: 'muted small' }, `${t('backupNow')}: ${new Date(last).toLocaleString(lang)}`) : null),
    h('div', { class: 'opt-block' }, h('h3', {}, t('importTitle')), h('p', { class: 'muted small' }, t('importHint')),
      h('div', {}, h('button', { class: 'btn ghost', type: 'button', onClick: () => fileInput.click() }, icon('upload', 16), t('importFile'))), fileInput, importArea),
    h('div', { class: 'opt-block' }, h('h3', {}, t('camTitle')), h('p', { class: 'muted small' }, t('camHint')), cameraArea),
    h('div', { class: 'opt-block' }, h('h3', {}, t('qrTitle')), h('p', { class: 'muted small' }, t('qrHint')), transferArea,
      data.entries.length ? h('details', { class: 'qr-details' }, h('summary', {}, t('qrPerAccount')), qrList(data.entries)) : null));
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

// ---------------------------------------------------------------- move to phone (Google Authenticator export QR)

function transferPick(entries, area, onClose) {
  const boxes = entries.map(() => h('input', { type: 'checkbox', checked: true, onChange: update }));
  const all = h('input', { type: 'checkbox', checked: true, onChange: () => { boxes.forEach((b) => { b.checked = all.checked; }); update(); } });
  const pw = passwordField(t('lockPasswordPh'));
  const err = h('p', { class: 'form-error' });
  const submit = h('button', { class: 'btn primary', type: 'submit' });
  function update() {
    const n = boxes.filter((b) => b.checked).length;
    all.checked = n === boxes.length;
    all.indeterminate = n > 0 && n < boxes.length;
    submit.textContent = t('xferShow', n);
    submit.disabled = !n;
  }
  update();
  const form = h('form', { class: 'stack', onSubmit: async (e) => {
    e.preventDefault();
    err.textContent = '';
    const picked = entries.filter((_, i) => boxes[i].checked);
    if (!picked.length) return (err.textContent = t('xferNone'));
    if (!(await vault.verifyPassword(pw.input.value))) return (err.textContent = errorText({ code: 'bad-password' }));
    await vault.touch();
    transferShow(picked, area, onClose);
  } },
  h('p', { class: 'small' }, t('xferPick')),
  h('label', { class: 'pick-row pick-all' }, all, h('span', {}, t('selectAll'))),
  h('ul', { class: 'pick-list' }, entries.map((e, i) => h('li', {}, h('label', { class: 'pick-row' }, boxes[i], avatar(e),
    h('span', { class: 'grow' }, h('span', { class: 'setting-title' }, e.issuer || e.account), e.issuer ? h('span', { class: 'muted small' }, ` ${e.account}`) : null))))),
  h('p', { class: 'small' }, icon('lock', 14), ` ${t('xferPw')}`),
  h('div', { class: 'row' }, h('div', { class: 'grow' }, pw.el), submit, h('button', { class: 'btn ghost', type: 'button', onClick: onClose }, t('cancel'))),
  err);
  area.replaceChildren(form);
  pw.input.focus();
}

async function transferShow(entries, area, onClose) {
  const { uris, skipped } = buildMigration(entries);
  const counts = uris.map((u) => entriesFromText(u).length);
  let page = 0;
  let timer = 0;
  const close = () => { clearTimeout(timer); onClose(); };
  const svgs = await Promise.all(uris.map((u) => qrSvg(u)));
  const slot = h('div', { class: 'xfer-qr' });
  const label = h('div', { class: 'xfer-label' });
  const prev = h('button', { class: 'btn ghost', type: 'button', onClick: () => go(page - 1) }, t('prev'));
  const next = h('button', { class: 'btn primary', type: 'button', onClick: () => (page < uris.length - 1 ? go(page + 1) : close()) });
  function go(i) {
    page = i;
    clearTimeout(timer);
    timer = setTimeout(close, 180_000); // never leave the QR on screen unattended
    vault.touch();
    slot.replaceChildren(svgs[i]);
    label.replaceChildren(h('strong', {}, t('xferPage', i + 1, uris.length)), h('span', { class: 'muted small' }, t('xferPageAccounts', counts[i])));
    prev.disabled = i === 0;
    next.textContent = i < uris.length - 1 ? t('next') : t('done');
  }
  const skippedNote = skipped.length ? h('p', { class: 'muted small' }, t('xferSkipped', skipped.map((e) => (e.issuer && e.account ? `${e.issuer} (${e.account})` : e.issuer || e.account)).join(', '))) : null;
  if (!uris.length) {
    area.replaceChildren(skippedNote, h('div', {}, h('button', { class: 'btn ghost', type: 'button', onClick: close }, t('cancel'))));
    return;
  }
  area.replaceChildren(h('div', { class: 'xfer' }, slot, h('div', { class: 'stack' }, label, h('p', { class: 'muted small' }, t('xferHowto')),
    h('div', { class: 'row' }, prev, next, h('button', { class: 'btn ghost', type: 'button', onClick: close }, t('cancel'))))), skippedNote);
  go(0);
}

// ---------------------------------------------------------------- scan from phone (webcam)

let stopCamera = () => {};

async function cameraScan(area, onClose) {
  stopCamera();
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
  } catch (ex) {
    console.warn(ex);
    toast(errorText({ code: 'no-camera' }), { kind: 'error', duration: 4000 });
    return;
  }
  const jsQR = await loadJsQR();
  const video = h('video', { class: 'cam-video', autoplay: true, muted: true, playsinline: true });
  video.srcObject = stream;
  const found = new Map(); // type:secret -> entry
  const seen = new Set(); // QR texts already read
  const batches = new Map(); // export id -> { size, got: Set }
  const status = h('p', { class: 'small cam-status' }, t('camWaiting'));
  const names = h('ul', { class: 'cam-found' });
  const add = h('button', { class: 'btn primary', type: 'button', disabled: true, onClick: async () => {
    const entries = [...found.values()];
    stopCamera();
    const r = await vault.updateData((d) => {
      const m = mergeEntries(d.entries, entries);
      d.entries = m.list;
      return m;
    });
    toast(t('importResult', r.added.length, r.duplicates.length), { kind: 'ok', duration: 4000 });
    await render();
    document.getElementById('backup')?.scrollIntoView();
  } }, t('camAdd', 0));
  let running = true;
  let timer = 0;
  stopCamera = () => {
    running = false;
    clearTimeout(timer);
    stream.getTracks().forEach((tr) => tr.stop());
    stopCamera = () => {};
  };
  area.replaceChildren(h('div', { class: 'cam' }, h('div', { class: 'cam-frame' }, video, h('div', { class: 'cam-guide' })), h('div', { class: 'stack' }, status, names,
    h('div', { class: 'row' }, add, h('button', { class: 'btn ghost', type: 'button', onClick: () => { stopCamera(); onClose(); } }, t('cancel'))))));

  function onText(text) {
    if (seen.has(text)) return;
    let entries;
    try {
      entries = entriesFromText(text);
    } catch {
      return; // some other QR
    }
    seen.add(text);
    const info = migrationInfo(text);
    if (info && info.size > 1) {
      const b = batches.get(info.id) || { size: info.size, got: new Set() };
      b.got.add(info.index);
      batches.set(info.id, b);
    }
    for (const e of entries) {
      const key = `${e.type}:${e.secret}`;
      if (!found.has(key)) {
        found.set(key, e);
        names.append(h('li', {}, avatar(e), h('span', {}, e.issuer || e.account)));
      }
    }
    const open = [...batches.values()].find((b) => b.got.size < b.size);
    status.textContent = open ? t('camBatch', open.got.size, open.size) : t('camFound', found.size);
    status.classList.add('ok');
    add.textContent = t('camAdd', found.size);
    add.disabled = false;
    vault.touch();
  }

  // Chrome's own detector (macOS, ChromeOS) reads dense phone-screen QRs far better than jsQR.
  let detector = null;
  try {
    if ('BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('qr_code')) detector = new BarcodeDetector({ formats: ['qr_code'] });
  } catch { /* fall back to jsQR */ }

  // jsQR: whole frame, then the middle (where the guide box is) at two sizes, one per tick.
  let pass = 0;
  async function readFrame() {
    if (detector) {
      const codes = await detector.detect(video);
      return codes.map((c) => c.rawValue);
    }
    const bmp = await createImageBitmap(video);
    try {
      const side = Math.min(bmp.width, bmp.height) * 0.8;
      const mid = { x: (bmp.width - side) / 2, y: (bmp.height - side) / 2, w: side, h: side };
      const text = [() => decodeBitmap(jsQR, bmp), () => decodeBitmap(jsQR, bmp, mid, [1]), () => decodeBitmap(jsQR, bmp, mid, [1.5])][pass++ % 3]();
      return text ? [text] : [];
    } finally {
      bmp.close();
    }
  }

  async function tick() {
    if (!running) return;
    if (video.readyState >= 2 && video.videoWidth) {
      try {
        for (const text of await readFrame()) onText(text);
      } catch (ex) {
        console.warn(ex); // keep scanning
      }
    }
    if (running) timer = setTimeout(tick, 120);
  }
  tick();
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
