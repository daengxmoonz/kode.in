import { t, errorText } from '../lib/i18n.js';
import { h, icon, solidIcon, iconButton, clear, logo, svgEl } from '../lib/dom.js';
import * as vault from '../lib/vault.js';
import { getSettings, updateSettings } from '../lib/settings.js';
import { generate, codeAt, prettyCode, clearKeyCache } from '../lib/otp.js';
import { normalizeEntry, entriesFromText, mergeEntries } from '../lib/otpauth.js';
import { isValidBase32 } from '../lib/base32.js';
import { domainStatus, registrableDomain, serviceByIcon } from '../lib/domains.js';
import { passwordScore } from '../lib/crypto.js';
import { decodeBlob, loadJsQR } from '../lib/qr.js';
import { fillOtpInPage } from '../lib/fill.js';
import { unlockWithHello } from '../lib/hello.js';
import { toast, confirmDialog, passwordField, avatar, applyTheme, pickIcon } from '../lib/ui.js';
import { settingsUI, openFullSettings } from '../lib/settings-ui.js';
import { cameraScan, stopCamera } from '../lib/camera.js';

const params = new URLSearchParams(location.search);
const IS_WINDOW = params.get('mode') === 'window';
const RING_R = 8.5;
const RING_C = 2 * Math.PI * RING_R; // keep in sync with @keyframes ring-run in popup.css
const DAY = 86_400_000;

const app = document.getElementById('app');
const state = {
  entries: [],
  settings: null,
  tab: null, // { id, windowId, host }
  query: '',
  group: '',
  cards: [], // [{ entry, el, counter }]
  timer: 0,
  selected: null, // Set of entry ids while in select mode, else null
};

document.documentElement.lang = chrome.i18n?.getUILanguage?.().startsWith('id') ? 'id' : 'en';
if (IS_WINDOW) document.body.classList.add('is-window');

// ---------------------------------------------------------------- boot

async function boot() {
  state.settings = await getSettings();
  applyTheme(state.settings.theme);
  if (!(await vault.isSetup())) return renderSetup();
  if (!(await vault.isUnlocked())) return renderLock();
  await openList();
}

async function openList() {
  await vault.touch();
  state.entries = await vault.loadEntries();
  state.tab = await activeTab();
  state.selected = null;
  // Opened as the camera window: go straight to the camera (once, also after unlocking).
  if (IS_WINDOW && params.get('view') === 'camera' && !state.cameraShown) {
    state.cameraShown = true;
    return renderCamera();
  }
  renderList();
}

async function activeTab() {
  if (IS_WINDOW) return null;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) return null;
    let host = '';
    try {
      const u = new URL(tab.url || '');
      if (u.protocol === 'http:' || u.protocol === 'https:') host = u.hostname;
    } catch {
      // no url access
    }
    return { id: tab.id, windowId: tab.windowId, host };
  } catch {
    return null;
  }
}

let touchAt = 0;
function activity() {
  if (Date.now() - touchAt > 10_000) {
    touchAt = Date.now();
    vault.touch();
  }
}
document.addEventListener('pointerdown', activity, true);
document.addEventListener('keydown', activity, true);

function stopTicker() {
  clearTimeout(state.timer);
  state.timer = 0;
}

// ---------------------------------------------------------------- shared UI

function screen(...children) {
  stopTicker();
  stopCamera();
  clear(app).append(...children.filter((c) => c instanceof Node));
}

function authShell(title, subtitle, ...body) {
  return h('main', { class: 'auth' },
    h('div', { class: 'auth-head' }, logo(40), h('h1', {}, title), subtitle && h('p', { class: 'muted' }, subtitle)),
    ...body);
}

// ---------------------------------------------------------------- setup

function renderSetup() {
  const pw = passwordField(t('setupPasswordPh'), 'new-password');
  const pw2 = passwordField(t('setupConfirmPh'), 'new-password');
  const meter = h('div', { class: 'meter', 'data-score': '0' }, h('span'), h('span'), h('span'), h('span'));
  const meterText = h('span', { class: 'meter-text muted' }, '');
  const err = h('p', { class: 'form-error', role: 'alert' });
  const btn = h('button', { type: 'submit', class: 'btn primary block' }, t('setupCreate'));
  pw.input.addEventListener('input', () => {
    const s = pw.input.value ? passwordScore(pw.input.value) : 0;
    meter.dataset.score = s;
    meterText.textContent = pw.input.value ? t(`strength${s}`) : '';
  });
  const form = h('form', { class: 'stack', onSubmit: async (e) => {
    e.preventDefault();
    err.textContent = '';
    if (pw.input.value.length < 8) return (err.textContent = t('err_weak_password'));
    if (pw.input.value !== pw2.input.value) return (err.textContent = t('setupMismatch'));
    btn.disabled = true;
    btn.textContent = t('encrypting');
    try {
      await vault.setup(pw.input.value);
      await openList();
    } catch (ex) {
      err.textContent = errorText(ex);
      btn.disabled = false;
      btn.textContent = t('setupCreate');
    }
  } },
  pw.el, h('div', { class: 'meter-row' }, meter, meterText), pw2.el,
  h('p', { class: 'note' }, icon('alert', 14), h('span', {}, t('setupWarning'))),
  err, btn);
  screen(authShell(t('setupTitle'), t('setupSubtitle'), form,
    h('ul', { class: 'features' },
      h('li', {}, icon('shield', 14), t('featEncrypted')),
      h('li', {}, icon('globe', 14), t('featOffline')),
      h('li', {}, icon('lock', 14), t('featAutoLock')))));
  pw.input.focus();
}

// ---------------------------------------------------------------- lock

async function renderLock() {
  const pw = passwordField(t('lockPasswordPh'));
  const err = h('p', { class: 'form-error', role: 'alert' });
  const btn = h('button', { type: 'submit', class: 'btn primary block' }, t('unlock'));
  const hasPrf = await vault.hasPrf();
  let countdown = 0;

  const showLockout = (until) => {
    clearInterval(countdown);
    const tickLock = () => {
      const s = Math.ceil((until - Date.now()) / 1000);
      if (s <= 0) {
        clearInterval(countdown);
        err.textContent = '';
        pw.input.disabled = false;
        btn.disabled = false;
        pw.input.focus();
        return;
      }
      pw.input.disabled = true;
      btn.disabled = true;
      err.textContent = t('lockedOutFor', s);
    };
    tickLock();
    countdown = setInterval(tickLock, 500);
  };

  const form = h('form', { class: 'stack', onSubmit: async (e) => {
    e.preventDefault();
    if (!pw.input.value) return;
    btn.disabled = true;
    btn.textContent = t('unlocking');
    err.textContent = '';
    try {
      await vault.unlock(pw.input.value);
      clearInterval(countdown);
      await openList();
    } catch (ex) {
      btn.disabled = false;
      btn.textContent = t('unlock');
      pw.input.select();
      if (ex.code === 'locked-out') showLockout(ex.until);
      else {
        err.textContent = errorText(ex);
        form.classList.remove('shake');
        void form.offsetWidth;
        form.classList.add('shake');
      }
    }
  } }, pw.el, err, btn);

  const helloBtn = hasPrf && h('button', { type: 'button', class: 'btn ghost block', onClick: () => helloUnlock(helloBtn, err) },
    icon('fingerprint', 18), t('unlockHello'));

  screen(authShell(t('lockTitle'), t('lockSubtitle'), form, helloBtn && h('div', { class: 'or' }, h('span', {}, t('or'))), helloBtn));

  const l = await vault.lockoutState();
  if (l.until > Date.now()) showLockout(l.until);
  else pw.input.focus();
  if (hasPrf && IS_WINDOW && params.get('hello') === '1') helloUnlock(helloBtn, err);
}

async function helloUnlock(btn, err) {
  // The Windows Hello prompt takes focus, which would close the popup; run it in a small window instead.
  if (!IS_WINDOW) {
    await chrome.windows.create({ url: chrome.runtime.getURL('src/popup/popup.html?mode=window&hello=1'), type: 'popup', width: 380, height: 600, focused: true });
    window.close();
    return;
  }
  btn.disabled = true;
  try {
    await unlockWithHello();
    await openList();
  } catch (ex) {
    btn.disabled = false;
    err.textContent = ex?.name === 'NotAllowedError' ? t('helloCancelled') : errorText(ex);
  }
}

// ---------------------------------------------------------------- list

function groups() {
  return [...new Set(state.entries.map((e) => e.group).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

function visibleEntries() {
  const tokens = state.query.toLowerCase().split(/\s+/).filter(Boolean);
  let list = state.entries;
  if (state.group) list = list.filter((e) => e.group === state.group);
  if (tokens.length) {
    list = list.filter((e) => {
      const hay = `${e.issuer} ${e.account} ${e.group} ${e.domain}`.toLowerCase();
      return tokens.every((tk) => hay.includes(tk));
    });
  }
  const host = state.tab?.host;
  const here = host ? list.filter((e) => domainStatus(host, e) === 'match') : [];
  const rest = list.filter((e) => !here.includes(e));
  rest.sort((a, b) => Number(b.pinned) - Number(a.pinned));
  return { here, rest };
}

function renderList() {
  const search = h('input', {
    type: 'search', class: 'search-input', placeholder: t('searchPh'), value: state.query, spellcheck: 'false', 'aria-label': t('searchPh'),
    onInput: (e) => {
      state.query = e.target.value;
      renderCards();
    },
    onKeydown: (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const first = state.cards[0];
        if (first && state.selected) toggleSelected(first.entry.id);
        else if (first) (e.shiftKey ? fill : copy)(first.entry);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        state.cards[0]?.el.focus();
      } else if (e.key === 'Escape' && search.value) {
        e.preventDefault();
        e.stopPropagation();
        search.value = state.query = '';
        renderCards();
      }
    },
  });

  const header = state.selected ? selectHeader() : h('header', { class: 'topbar' },
    h('div', { class: 'brand' }, logo(22), h('span', {}, 'kode.in')),
    h('div', { class: 'top-actions' },
      !IS_WINDOW && iconButton('scan', t('scanTitle'), scan, { class: 'accent' }),
      iconButton('camera', t('camStart'), openCamera),
      iconButton('plus', t('addTitle'), () => renderForm(null)),
      state.entries.length > 0 && iconButton('select', t('selectTitle'), () => enterSelect()),
      iconButton('settings', t('settingsTitle'), () => renderSettingsMenu()),
      iconButton('lock', t('lockNow'), async () => {
        await vault.lock();
        clearKeyCache();
        if (IS_WINDOW) window.close();
        else renderLock();
      })));

  const searchBar = h('div', { class: 'search' }, icon('search', 16), search, h('kbd', {}, '/'));

  const g = groups();
  const chips = g.length > 0 && h('div', { class: 'chips', role: 'tablist' },
    ['', ...g].map((name) => h('button', {
      type: 'button', role: 'tab', class: `chip ${state.group === name ? 'on' : ''}`, 'aria-selected': String(state.group === name),
      onClick: () => {
        state.group = name;
        renderList();
      },
    }, name || t('all'))));

  const foot = state.selected && h('footer', { class: 'select-foot' },
    h('button', { type: 'button', class: 'btn danger block', id: 'sel-del', onClick: deleteSelected }, icon('trash', 16), h('span', {}, t('delete'))));
  screen(header, searchBar, chips, !state.selected && backupBanner(), h('ul', { class: `list ${state.selected ? 'selecting' : ''}`, id: 'list' }), foot, dropZone());
  renderCards();
  search.focus();
}

function backupBanner() {
  const s = state.settings;
  const now = Date.now();
  if (!state.entries.length || now - s.lastBackupAt < 30 * DAY || now < s.backupSnoozeUntil) return null;
  const el = h('div', { class: 'banner' },
    icon('download', 16),
    h('span', {}, s.lastBackupAt ? t('backupOld') : t('backupNever')),
    h('button', { type: 'button', class: 'link', onClick: () => chrome.tabs.create({ url: chrome.runtime.getURL('src/options/options.html#backup') }) }, t('backupNow')),
    iconButton('x', t('later'), async () => {
      state.settings = await updateSettings({ backupSnoozeUntil: now + 7 * DAY });
      el.remove();
    }, { size: 14 }));
  return el;
}

function renderCards() {
  const list = document.getElementById('list');
  if (!list) return;
  clear(list);
  state.cards = [];
  const { here, rest } = visibleEntries();

  if (!state.entries.length) {
    list.append(h('li', { class: 'empty' },
      h('div', { class: 'empty-art' }, icon('qr', 40)),
      h('h2', {}, t('emptyTitle')),
      h('p', { class: 'muted' }, IS_WINDOW ? t('emptyBodyWindow') : t('emptyBody')),
      h('div', { class: 'row' },
        !IS_WINDOW && h('button', { type: 'button', class: 'btn primary', onClick: scan }, icon('scan', 16), t('scanTitle')),
        h('button', { type: 'button', class: 'btn ghost', onClick: openCamera }, icon('camera', 16), t('camShort')),
        h('button', { type: 'button', class: 'btn ghost', onClick: () => renderForm(null) }, icon('plus', 16), t('addManual')))));
    return;
  }
  if (!here.length && !rest.length) {
    list.append(h('li', { class: 'empty small' }, h('p', { class: 'muted' }, t('noResults', state.query))));
    return;
  }
  if (here.length) {
    list.append(h('li', { class: 'section' }, icon('globe', 12), t('forThisSite', registrableDomain(state.tab.host))));
    here.forEach((e) => list.append(card(e, true)));
    if (rest.length) list.append(h('li', { class: 'section' }, t('allAccounts')));
  }
  rest.forEach((e) => list.append(card(e, false)));
  if (state.selected) {
    const ids = new Set(state.entries.map((e) => e.id));
    for (const id of state.selected) if (!ids.has(id)) state.selected.delete(id);
    syncSelect();
  }
  if (state.highlight) {
    const c = state.cards.find((x) => x.entry.id === state.highlight);
    state.highlight = null;
    if (c) {
      c.el.scrollIntoView({ block: 'nearest' });
      c.el.classList.add('fresh');
    }
  }
  tick();
}

function card(entry, isHere) {
  const blur = state.settings.blurLabels;
  // Thick arc that shrinks as time runs out (no number inside).
  const ring = svgEl('svg', { viewBox: '0 0 24 24', class: 'ring', 'aria-hidden': 'true' });
  const prog = svgEl('circle', { cx: 12, cy: 12, r: RING_R, class: 'ring-fg', 'stroke-dasharray': RING_C.toFixed(2) });
  ring.append(prog);

  const codeEl = h('div', { class: `code ${entry.type === 'steam' ? 'steam' : ''}` }, ' ');
  const nextEl = h('div', { class: 'next' });
  const timer = entry.type === 'hotp'
    ? iconButton('refresh', t('hotpNext'), async (ev) => {
      ev.stopPropagation();
      await vault.updateData((d) => {
        const e = d.entries.find((x) => x.id === entry.id);
        if (e) e.counter += 1;
      });
      entry.counter += 1;
      tick();
    }, { class: 'hotp-btn', size: 16 })
    : h('div', { class: 'timer' }, ring);

  const actions = h('div', { class: 'actions' },
    !IS_WINDOW && iconButton('fill', t('fillTitle'), (ev) => { ev.stopPropagation(); fill(entry); }, { size: 16 }),
    iconButton('pin', entry.pinned ? t('unpin') : t('pin'), (ev) => { ev.stopPropagation(); togglePin(entry); }, { size: 16, class: entry.pinned ? 'on' : '' }),
    iconButton('edit', t('edit'), (ev) => { ev.stopPropagation(); renderForm(entry); }, { size: 16 }));

  const selecting = !!state.selected;
  let pressTimer = 0;
  const el = h('li', {
    class: `card ${isHere ? 'here' : ''}`, tabIndex: 0, dataset: { id: entry.id },
    draggable: !state.query && !isHere && !selecting,
    role: selecting ? 'checkbox' : null,
    'aria-label': selecting ? entry.issuer || entry.account : `${entry.issuer || entry.account}. ${t('clickToCopy')}`,
    onClick: () => {
      if (state.selected) toggleSelected(entry.id);
      else copy(entry);
    },
    onKeydown: (e) => cardKey(e, entry, el),
    // Long press (or right click) a card to start selecting several accounts.
    onPointerdown: (e) => {
      if (state.selected || e.button !== 0) return;
      clearTimeout(pressTimer);
      pressTimer = setTimeout(() => {
        swallowNextClick();
        enterSelect(entry.id);
      }, 550);
    },
    onPointerup: () => clearTimeout(pressTimer),
    onPointerleave: () => clearTimeout(pressTimer),
    onContextmenu: (e) => {
      if (state.selected) return;
      e.preventDefault();
      enterSelect(entry.id);
    },
  },
  // Layout: small, quiet label line on top; the code is the hero.
  selecting ? h('span', { class: 'check', 'aria-hidden': 'true' }, h('span', {}, icon('check', 14))) : avatar(entry),
  h('div', { class: 'meta' },
    h('span', { class: 'issuer' }, entry.issuer || entry.account || t('noName')),
    entry.pinned && h('span', { class: 'pin-dot', title: t('pinned') }),
    entry.issuer && entry.account && h('span', { class: `account ${blur ? 'blur' : ''}` }, entry.account),
    nextEl),
  h('div', { class: 'code-row' }, codeEl),
  timer,
  actions); // floats over the label line on hover, never over the code

  el.addEventListener('dragstart', (e) => {
    clearTimeout(pressTimer);
    e.dataTransfer.setData('text/kodein-id', entry.id);
    e.dataTransfer.effectAllowed = 'move';
    el.classList.add('dragging');
  });
  el.addEventListener('dragend', () => el.classList.remove('dragging'));
  el.addEventListener('dragover', (e) => {
    if (e.dataTransfer.types.includes('text/kodein-id')) {
      e.preventDefault();
      el.classList.add('drop-target');
    }
  });
  el.addEventListener('dragleave', () => el.classList.remove('drop-target'));
  el.addEventListener('drop', (e) => {
    const id = e.dataTransfer.getData('text/kodein-id');
    el.classList.remove('drop-target');
    if (id && id !== entry.id) {
      e.preventDefault();
      e.stopPropagation();
      reorder(id, entry.id);
    }
  });

  state.cards.push({ entry, el, codeEl, nextEl, prog, counter: -1, code: '' });
  return el;
}

function cardKey(e, entry, el) {
  const idx = state.cards.findIndex((c) => c.el === el);
  if (state.selected && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    toggleSelected(entry.id);
  } else if (state.selected && /^[ep]$/i.test(e.key)) {
    // no edit or pin while selecting
  } else if (e.key === 'Enter') {
    e.preventDefault();
    (e.shiftKey ? fill : copy)(entry);
  } else if (e.key === 'ArrowDown') {
    e.preventDefault();
    state.cards[idx + 1]?.el.focus();
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    if (idx === 0) document.querySelector('.search-input')?.focus();
    else state.cards[idx - 1]?.el.focus();
  } else if (e.key.toLowerCase() === 'e' && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    renderForm(entry);
  } else if (e.key.toLowerCase() === 'p' && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    togglePin(entry);
  }
}

// ---------------------------------------------------------------- select mode

function selectHeader() {
  return h('header', { class: 'topbar' },
    iconButton('x', t('cancel'), exitSelect),
    h('h1', { class: 'title', id: 'sel-count', 'aria-live': 'polite' }, t('selectTitle')),
    h('span', { class: 'spacer' }),
    h('button', { type: 'button', class: 'btn ghost small', id: 'sel-all', onClick: toggleAllSelected }, t('selectAll')));
}

// Releasing a long press would also click the card (and unselect it again); drop that one click.
function swallowNextClick() {
  const stop = (e) => {
    e.stopPropagation();
    e.preventDefault();
  };
  window.addEventListener('click', stop, { capture: true, once: true });
  window.addEventListener('pointerup', () => setTimeout(() => window.removeEventListener('click', stop, { capture: true })), { capture: true, once: true });
}

function enterSelect(firstId) {
  state.selected = new Set(firstId ? [firstId] : []);
  renderList();
  if (firstId) state.cards.find((c) => c.entry.id === firstId)?.el.focus();
}

function exitSelect() {
  state.selected = null;
  renderList();
}

function toggleSelected(id) {
  if (state.selected.has(id)) state.selected.delete(id);
  else state.selected.add(id);
  syncSelect();
}

// Selects every account in view (search and group filter apply), or clears them if all are already selected.
function toggleAllSelected() {
  const ids = state.cards.map((c) => c.entry.id);
  const all = ids.length > 0 && ids.every((id) => state.selected.has(id));
  ids.forEach((id) => (all ? state.selected.delete(id) : state.selected.add(id)));
  syncSelect();
}

function syncSelect() {
  if (!state.selected) return;
  const n = state.selected.size;
  const ids = state.cards.map((c) => c.entry.id);
  const all = ids.length > 0 && ids.every((id) => state.selected.has(id));
  const count = document.getElementById('sel-count');
  if (count) count.textContent = n ? t('selectedN', n) : t('selectTitle');
  const allBtn = document.getElementById('sel-all');
  if (allBtn) allBtn.textContent = all ? t('selectNone') : t('selectAll');
  const del = document.getElementById('sel-del');
  if (del) {
    del.disabled = !n;
    del.lastChild.textContent = n ? t('deleteN', n) : t('delete');
  }
  for (const c of state.cards) {
    const on = state.selected.has(c.entry.id);
    c.el.classList.toggle('selected', on);
    c.el.setAttribute('aria-checked', String(on));
  }
}

// Moves the selected accounts to the trash in one go; Undo puts them back where they were.
async function deleteSelected() {
  const ids = new Set(state.selected);
  if (!ids.size) return;
  let moved = [];
  await vault.updateData((d) => {
    moved = [];
    const keep = [];
    d.entries.forEach((e, index) => (ids.has(e.id) ? moved.push({ entry: e, index }) : keep.push(e)));
    d.entries = keep;
    const now = Date.now();
    d.trash.unshift(...moved.map((m) => ({ entry: m.entry, deletedAt: now })));
  });
  state.selected = null;
  state.entries = await vault.loadEntries();
  renderList();
  const only = moved.length === 1 && moved[0].entry;
  toast(only ? t('deleted', only.issuer || only.account) : t('deletedN', moved.length), {
    duration: 7000,
    action: t('undo'),
    onAction: async () => {
      await vault.updateData((d) => {
        const back = new Map();
        d.trash = d.trash.filter((x) => {
          if (!ids.has(x.entry.id)) return true;
          back.set(x.entry.id, x.entry);
          return false;
        });
        for (const m of moved) if (back.has(m.entry.id)) d.entries.splice(Math.min(m.index, d.entries.length), 0, back.get(m.entry.id));
      });
      state.entries = await vault.loadEntries();
      renderList();
    },
  });
}

// Digit groups as separate spans so the gap between them is a small, deliberate one
// (a space character is as wide as a whole digit in some fonts).
function setCode(el, code) {
  if (el.dataset.code === code) return;
  el.dataset.code = code;
  el.replaceChildren(...prettyCode(code).split(' ').map((g) => h('span', { class: 'g' }, g)));
}

async function tick() {
  clearTimeout(state.timer);
  const now = Date.now();
  await Promise.all(state.cards.map(async (c) => {
    const r = await generate(c.entry, now);
    c.code = r.code;
    if (c.entry.type === 'hotp') {
      setCode(c.codeEl, r.code);
      return;
    }
    const counter = Math.floor(now / 1000 / r.period);
    const low = r.remaining <= 5;
    setCode(c.codeEl, r.code);
    c.el.classList.toggle('expiring', low);
    c.nextEl.textContent = low && state.settings.showNext ? `→ ${prettyCode(r.next)}` : '';
    if (counter !== c.counter) {
      // Restart the smooth ring animation at the right offset for this period.
      c.counter = counter;
      c.prog.style.animation = 'none';
      void c.prog.getBoundingClientRect();
      c.prog.style.animation = `ring-run ${r.period}s linear ${-(r.period - r.remaining).toFixed(3)}s forwards`;
    }
  }));
  state.timer = setTimeout(tick, 1000 - (Date.now() % 1000) + 5);
}

async function freshCode(entry) {
  const r = await generate(entry);
  // If the code is about to expire, hand out the next one when the site will see it too late.
  return r.remaining != null && r.remaining < 1.2 ? r.next : r.code;
}

async function copy(entry) {
  const code = await freshCode(entry);
  if (!(await writeClipboard(code))) return toast(t('copyFailed'), { kind: 'error' });
  const c = state.cards.find((x) => x.entry.id === entry.id);
  if (c) {
    c.el.classList.remove('copied');
    void c.el.offsetWidth;
    c.el.classList.add('copied');
  }
  const sec = state.settings.clipboardClearSec;
  toast(sec ? t('copiedClears', sec) : t('copied'), { kind: 'ok' });
  if (sec) chrome.runtime.sendMessage({ type: 'clipboard-clear', delaySec: sec, code }).catch(() => {});
}

async function writeClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback for contexts where the async clipboard API is refused.
    const ta = h('textarea', { style: { position: 'fixed', opacity: '0' } });
    ta.value = text;
    document.body.append(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

async function fill(entry) {
  const tab = state.tab;
  if (!tab?.id || !tab.host) return toast(t('fillNoPage'), { kind: 'error' });
  const status = domainStatus(tab.host, entry);
  if (status === 'mismatch') {
    const go = await confirmDialog({
      title: t('phishTitle'),
      body: t('phishBody', tab.host, entry.domain),
      confirm: t('phishConfirm'),
      danger: true,
    });
    if (!go) return;
  }
  const code = await freshCode(entry);
  let result = 'none';
  try {
    const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: fillOtpInPage, args: [code] });
    result = res?.result || 'none';
  } catch {
    return toast(t('fillBlocked'), { kind: 'error' });
  }
  if (result === 'none') {
    await writeClipboard(code);
    return toast(t('fillNotFound'), { duration: 3200 });
  }
  if (status === 'unknown') {
    const dom = registrableDomain(tab.host);
    return toast(t('filledLink', dom), {
      kind: 'ok',
      duration: 5000,
      action: t('linkDomain'),
      onAction: async () => {
        await patchEntry(entry.id, { domain: dom });
        toast(t('linkedDomain', dom), { kind: 'ok' });
      },
    });
  }
  toast(t('filled'), { kind: 'ok' });
  setTimeout(() => window.close(), 700);
}

async function patchEntry(id, patch) {
  await vault.updateData((d) => {
    const e = d.entries.find((x) => x.id === id);
    if (e) Object.assign(e, patch);
  });
  state.entries = await vault.loadEntries();
}

async function togglePin(entry) {
  await patchEntry(entry.id, { pinned: !entry.pinned });
  renderCards();
}

async function reorder(fromId, beforeId) {
  await vault.updateData((d) => {
    const from = d.entries.findIndex((e) => e.id === fromId);
    if (from < 0) return;
    const [moved] = d.entries.splice(from, 1);
    const to = d.entries.findIndex((e) => e.id === beforeId);
    d.entries.splice(to < 0 ? d.entries.length : to, 0, moved);
  });
  state.entries = await vault.loadEntries();
  renderCards();
}

// ---------------------------------------------------------------- adding

async function addEntries(incoming, source) {
  const res = await vault.updateData((d) => {
    const m = mergeEntries(d.entries, incoming);
    d.entries = m.list;
    return m;
  });
  state.entries = await vault.loadEntries();
  state.highlight = res.added[0]?.id || null;
  reportAdded(res, source);
  return res;
}

function reportAdded({ added, duplicates }) {
  if (added.length === 1) toast(t('addedOne', added[0].issuer || added[0].account), { kind: 'ok' });
  else if (added.length > 1) toast(t('addedMany', added.length), { kind: 'ok' });
  else if (duplicates.length) toast(t('duplicate', duplicates[0].issuer || duplicates[0].account), { kind: 'error' });
}

// ---------------------------------------------------------------- webcam

// Chrome cannot ask for the camera inside the action popup, so the camera runs in a small window.
async function openCamera() {
  if (IS_WINDOW) return renderCamera();
  await chrome.windows.create({ url: chrome.runtime.getURL('src/popup/popup.html?mode=window&view=camera'), type: 'popup', width: 460, height: 720, focused: true });
  window.close();
}

function renderCamera() {
  const area = h('div', { class: 'stack' });
  const retry = () => area.replaceChildren(h('div', {}, h('button', { type: 'button', class: 'btn primary', onClick: start }, icon('camera', 16), t('camStart'))));
  async function start() {
    const ok = await cameraScan(area, {
      onAdd: async (entries) => {
        await addEntries(entries, 'camera');
        renderList();
      },
      onClose: () => renderList(),
    });
    if (!ok) retry();
  }
  screen(subHeader(t('camStart'), () => renderList()), h('main', { class: 'cam-screen' }, h('p', { class: 'muted small' }, t('camHintAny')), area));
  start();
}

async function scan() {
  if (!state.tab?.id) return toast(t('err_cannot_capture'), { kind: 'error' });
  const btn = document.querySelector('.icon-btn.accent');
  btn?.classList.add('busy');
  let res;
  try {
    res = await chrome.runtime.sendMessage({ type: 'scan', tabId: state.tab.id, windowId: state.tab.windowId });
  } catch (ex) {
    res = { status: 'error', error: ex?.message };
  }
  btn?.classList.remove('busy');
  if (res?.status === 'cropping') return window.close();
  if (res?.status === 'done') {
    state.entries = await vault.loadEntries();
    renderList();
    reportAdded(res);
    return;
  }
  toast(errorText({ code: res?.error || 'generic' }), { kind: 'error', duration: 3500 });
}

async function importText(text) {
  try {
    const res = await addEntries(entriesFromText(text));
    renderList();
    return res;
  } catch (ex) {
    toast(errorText(ex), { kind: 'error' });
    return null;
  }
}

async function importImage(blob) {
  try {
    const jsQR = await loadJsQR();
    const text = await decodeBlob(jsQR, blob);
    if (!text) throw Object.assign(new Error('no-qr'), { code: 'no-qr' });
    return importText(text);
  } catch (ex) {
    toast(errorText(ex), { kind: 'error' });
    return null;
  }
}

function dropZone() {
  const zone = h('div', { class: 'dropzone', 'aria-hidden': 'true' }, icon('image', 28), h('span', {}, t('dropHere')));
  return zone;
}

// Paste an image or an otpauth link anywhere.
document.addEventListener('paste', (e) => {
  if (!document.getElementById('list') && !document.querySelector('.add-drop')) return;
  const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith('image/'));
  if (item) {
    e.preventDefault();
    importImage(item.getAsFile());
    return;
  }
  const text = e.clipboardData?.getData('text') || '';
  if (/^otpauth(-migration)?:/i.test(text.trim()) && e.target.tagName !== 'TEXTAREA') {
    e.preventDefault();
    importText(text);
  }
});

let dragDepth = 0;
document.addEventListener('dragenter', (e) => {
  if (!e.dataTransfer?.types.includes('Files')) return;
  dragDepth++;
  document.body.classList.add('dragging-file');
});
document.addEventListener('dragleave', (e) => {
  if (!e.dataTransfer?.types.includes('Files')) return;
  if (--dragDepth <= 0) {
    dragDepth = 0;
    document.body.classList.remove('dragging-file');
  }
});
document.addEventListener('dragover', (e) => {
  if (e.dataTransfer?.types.includes('Files')) e.preventDefault();
});
document.addEventListener('drop', (e) => {
  if (!e.dataTransfer?.types.includes('Files')) return;
  e.preventDefault();
  dragDepth = 0;
  document.body.classList.remove('dragging-file');
  const file = [...e.dataTransfer.files].find((f) => f.type.startsWith('image/'));
  if (file && vaultReady()) importImage(file);
});

function vaultReady() {
  return !!(document.getElementById('list') || document.querySelector('.add-drop'));
}

// ---------------------------------------------------------------- add / edit form

const PRESETS = {
  totp: { type: 'totp' },
  hotp: { type: 'hotp' },
  steam: { type: 'steam', issuer: 'Steam' },
  battlenet: { type: 'totp', digits: 8, issuer: 'Battle.net' },
};

function renderForm(entry) {
  const isEdit = !!entry;
  const v = entry || { type: 'totp', algorithm: 'SHA1', digits: 6, period: 30, counter: 0, issuer: '', account: '', domain: '', group: '' };
  const err = h('p', { class: 'form-error', role: 'alert' });

  const field = (label, input, hint) => h('label', { class: 'field' }, h('span', { class: 'label' }, label), input, hint && h('span', { class: 'hint' }, hint));
  const issuer = h('input', { class: 'input', value: v.issuer, placeholder: 'Google', maxlength: 80 });
  const account = h('input', { class: 'input', value: v.account, placeholder: t('accountPh'), maxlength: 120 });
  const secret = h('input', { class: 'input mono', placeholder: t('secretPh'), spellcheck: 'false', autocomplete: 'off' });
  const domain = h('input', { class: 'input', value: v.domain, placeholder: 'google.com', spellcheck: 'false' });
  const group = h('input', { class: 'input', value: v.group, placeholder: t('groupPh'), list: 'groups', maxlength: 40 });
  const groupList = h('datalist', { id: 'groups' }, groups().map((g) => h('option', { value: g })));

  // Icon: automatic from the service name unless the user picks a logo or uploads a picture.
  let iconChoice = v.icon || '';
  const iconBtn = h('button', { type: 'button', class: 'icon-pick', title: t('iconChange'), 'aria-label': t('iconChange') });
  const paintIcon = () => iconBtn.replaceChildren(avatar({ issuer: issuer.value, account: account.value, icon: iconChoice }), h('span', { class: 'icon-pick-badge' }, icon('edit', 10)));
  iconBtn.addEventListener('click', async () => {
    const picked = await pickIcon({ issuer: issuer.value, account: account.value });
    if (picked === null) return;
    iconChoice = picked;
    const svc = picked.startsWith('brand:') ? serviceByIcon(picked.slice(6)) : null;
    if (svc && !issuer.value) issuer.value = svc.name;
    if (svc && !domain.value && svc.domains.length) domain.value = svc.domains.join(', ');
    paintIcon();
  });
  issuer.addEventListener('input', paintIcon);
  paintIcon();

  const type = h('select', { class: 'input' },
    h('option', { value: 'totp', selected: v.type === 'totp' }, t('typeTotp')),
    h('option', { value: 'hotp', selected: v.type === 'hotp' }, t('typeHotp')),
    h('option', { value: 'steam', selected: v.type === 'steam' }, 'Steam Guard'));
  const algorithm = h('select', { class: 'input' }, ['SHA1', 'SHA256', 'SHA512'].map((a) => h('option', { value: a, selected: v.algorithm === a }, a.replace('SHA', 'SHA-'))));
  const digits = h('select', { class: 'input' }, [6, 7, 8].map((d) => h('option', { value: d, selected: v.digits === d }, String(d))));
  const period = h('input', { class: 'input', type: 'number', min: 5, max: 300, value: v.period });
  const counter = h('input', { class: 'input', type: 'number', min: 0, value: v.counter });
  const periodField = field(t('period'), period);
  const counterField = field(t('counter'), counter);

  const syncAdvanced = () => {
    const ty = type.value;
    periodField.hidden = ty !== 'totp';
    counterField.hidden = ty !== 'hotp';
    algorithm.disabled = digits.disabled = ty === 'steam';
  };
  type.addEventListener('change', syncAdvanced);

  // Adding: website + folder are auto-filled, so they live under "Advanced" to keep the form short.
  const advanced = h('details', { class: 'advanced', open: isEdit && (v.type !== 'totp' || v.algorithm !== 'SHA1' || v.digits !== 6 || v.period !== 30) },
    h('summary', {}, t('advanced')),
    h('div', { class: 'stack adv-body' },
      !isEdit && field(t('domain'), domain, t('domainHint')),
      !isEdit && field(t('group'), group),
      h('div', { class: 'grid2' }, field(t('type'), type), field(t('algorithm'), algorithm), field(t('digits'), digits), periodField, counterField)));
  syncAdvanced();

  const presets = !isEdit && h('div', { class: 'segmented', role: 'radiogroup' },
    Object.entries({ totp: 'TOTP', hotp: 'HOTP', steam: 'Steam', battlenet: 'Battle.net' }).map(([k, label], i) => h('button', {
      type: 'button', role: 'radio', class: i === 0 ? 'on' : '', 'aria-checked': String(i === 0),
      onClick: (e) => {
        const p = PRESETS[k];
        presets.querySelectorAll('button').forEach((b) => { b.classList.remove('on'); b.setAttribute('aria-checked', 'false'); });
        e.currentTarget.classList.add('on');
        e.currentTarget.setAttribute('aria-checked', 'true');
        type.value = p.type;
        digits.value = String(p.digits || 6);
        if (p.issuer && !issuer.value) issuer.value = p.issuer;
        syncAdvanced();
      },
    }, label)));

  const save = async (e) => {
    e.preventDefault();
    err.textContent = '';
    const data = {
      issuer: issuer.value, account: account.value, domain: domain.value, group: group.value,
      type: type.value, algorithm: algorithm.value, digits: digits.value, period: period.value, counter: counter.value, icon: iconChoice,
    };
    if (!data.issuer && !data.account) return (err.textContent = t('needName'));
    try {
      if (isEdit) {
        await vault.updateData((d) => {
          const i = d.entries.findIndex((x) => x.id === entry.id);
          if (i >= 0) d.entries[i] = normalizeEntry({ ...d.entries[i], ...data });
        });
        state.entries = await vault.loadEntries();
        renderList();
        toast(t('saved'), { kind: 'ok' });
      } else {
        // The secret box also takes a whole otpauth:// link.
        if (/^otpauth(-migration)?:/i.test(secret.value.trim())) return importText(secret.value);
        if (!isValidBase32(secret.value)) return (err.textContent = t('err_invalid_secret'));
        const res = await addEntries([normalizeEntry({ ...data, secret: secret.value })]);
        if (res.added.length) renderList();
      }
    } catch (ex) {
      err.textContent = errorText(ex);
    }
  };

  const remove = isEdit && h('button', { type: 'button', class: 'btn danger-ghost', onClick: async () => {
    let index = -1;
    await vault.updateData((d) => {
      index = d.entries.findIndex((x) => x.id === entry.id);
      if (index >= 0) {
        const [gone] = d.entries.splice(index, 1);
        d.trash.unshift({ entry: gone, deletedAt: Date.now() });
      }
    });
    state.entries = await vault.loadEntries();
    renderList();
    toast(t('deleted', entry.issuer || entry.account), {
      duration: 6000,
      action: t('undo'),
      onAction: async () => {
        await vault.updateData((d) => {
          const ti = d.trash.findIndex((x) => x.entry.id === entry.id);
          if (ti >= 0) {
            const [back] = d.trash.splice(ti, 1);
            d.entries.splice(Math.min(index, d.entries.length), 0, back.entry);
          }
        });
        state.entries = await vault.loadEntries();
        renderList();
      },
    });
  } }, icon('trash', 16), t('delete'));

  // Quick import (add mode only): paste / drop / pick a QR image.
  const fileInput = !isEdit && h('input', { type: 'file', accept: 'image/*', hidden: true, onChange: (e) => e.target.files[0] && importImage(e.target.files[0]) });
  const quick = !isEdit && h('section', { class: 'add-drop' },
    h('button', { type: 'button', class: 'drop-target-box', onClick: () => fileInput.click() },
      h('span', { class: 'drop-icon' }, icon('image', 18)),
      h('span', { class: 'drop-text' }, h('strong', {}, t('dropTitle')), h('span', { class: 'muted' }, t('dropSub')))),
    fileInput,
    h('div', { class: 'or' }, h('span', {}, t('orManual'))));

  screen(
    h('header', { class: 'topbar' },
      iconButton('back', t('back'), () => renderList()),
      h('h1', { class: 'title' }, isEdit ? t('editTitle') : t('addTitle')),
      h('span', { class: 'spacer' })),
    h('main', { class: 'form-page' },
      quick,
      h('form', { class: 'stack', onSubmit: save },
        presets,
        h('div', { class: 'service-row' },
          h('div', { class: 'field' }, h('span', { class: 'label' }, t('iconLabel')), iconBtn),
          field(t('issuer'), issuer), field(t('account'), account)),
        !isEdit && field(t('secret'), secret, t('secretHint')),
        isEdit && field(t('domain'), domain, t('domainHint')),
        isEdit && field(t('group'), group), groupList,
        advanced,
        err,
        h('div', { class: 'row between' }, remove || h('span'), h('button', { type: 'submit', class: 'btn primary' }, isEdit ? t('save') : t('add'))))));
  issuer.focus();
}

// ---------------------------------------------------------------- settings (inside the popup)

function subHeader(title, onBack) {
  return h('header', { class: 'topbar' },
    iconButton('back', t('back'), onBack),
    h('h1', { class: 'title' }, title),
    h('span', { class: 'spacer' }));
}

async function renderSettingsMenu() {
  const data = await vault.loadData();
  const item = (ic, label, onClick, { external = false, badge = 0 } = {}) => h('button', { type: 'button', class: 'menu-item', onClick },
    h('span', { class: 'menu-icon' }, solidIcon(ic, 20)),
    h('span', { class: 'menu-label' }, label),
    badge ? h('span', { class: 'menu-badge' }, String(badge)) : null,
    icon(external ? 'external' : 'chevron', 15));
  screen(
    subHeader(t('settingsMenu'), () => renderList()),
    h('main', { class: 'menu-page' },
      h('div', { class: 'menu-group' },
        item('palette', t('navAppearance'), () => renderSettingsSection('appearance')),
        item('shield', t('navSecurity'), () => renderSettingsSection('security')),
        item('backup', t('navBackup'), () => openFullSettings('backup'), { external: true }),
        item('trash', t('navTrash'), () => renderSettingsSection('trash'), { badge: data.trash.length })),
      h('div', { class: 'menu-group' },
        item('info', t('navAbout'), () => renderSettingsSection('about')),
        item('tune', t('openFullSettings'), () => openFullSettings(), { external: true }))));
  document.querySelector('.menu-item')?.focus();
}

async function renderSettingsSection(id) {
  const ui = settingsUI({
    settings: state.settings,
    popup: true,
    refresh: (section) => renderSettingsSection(section),
    onReset: () => {
      clearKeyCache();
      renderSetup();
    },
  });
  const titles = { appearance: t('navAppearance'), security: t('navSecurity'), trash: t('navTrash'), about: t('navAbout') };
  let body;
  if (id === 'appearance') body = [ui.appearance()];
  else if (id === 'security') body = [await ui.security()];
  else if (id === 'trash') body = [ui.trash(await vault.loadData())];
  else body = [ui.about(), ui.danger()];
  screen(subHeader(titles[id], () => renderSettingsMenu()), h('main', { class: 'settings-page' }, body));
}

// ---------------------------------------------------------------- global keys

document.addEventListener('keydown', (e) => {
  const tag = e.target.tagName;
  const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  const search = document.querySelector('.search-input');
  if (!search) return;
  if (e.key === '/' && !typing) {
    e.preventDefault();
    search.focus();
    search.select();
  } else if (!typing && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey
    && !(e.target.classList?.contains('card') && /^[ep]$/i.test(e.key))) {
    search.focus();
  } else if (e.key === 'Escape' && !document.querySelector('.modal-backdrop')) {
    if (state.selected && document.getElementById('list')) exitSelect();
    else window.close();
  }
});

window.addEventListener('beforeunload', () => clearKeyCache());

// Keep the popup in sync if another view (options page, scanner) changes the vault or locks it.
chrome.storage.onChanged?.addListener(async (changes, area) => {
  if (area === 'session' && changes.dek && !changes.dek.newValue && document.getElementById('list')) {
    renderLock();
  } else if (area === 'local' && changes.vault && document.getElementById('list')) {
    try {
      state.entries = await vault.loadEntries();
      renderCards();
    } catch {
      // locked meanwhile
    }
  } else if (area === 'local' && changes.settings) {
    state.settings = await getSettings();
    applyTheme(state.settings.theme);
  }
});

boot().catch((ex) => {
  console.error(ex);
  screen(authShell(t('err_generic'), String(ex?.message || ex)));
});
