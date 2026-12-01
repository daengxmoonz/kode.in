// Shared UI pieces for the popup and the options page.
import { t } from './i18n.js';
import { h, icon, iconButton, svgEl } from './dom.js';
import { brandColor, brandSlug, logoOf, serviceByIcon, monogram, iconChoices } from './domains.js';

let uid = 0;
// Logo markup comes only from the bundled, generated services.js. Gradient ids are made unique per copy
// so the same logo can appear many times on one page.
function brandMark(logo, size = 24) {
  const svg = svgEl('svg', { viewBox: logo.viewBox, width: size, height: size, 'aria-hidden': 'true', preserveAspectRatio: 'xMidYMid meet' });
  const n = ++uid;
  svg.innerHTML = logo.body
    .replace(/id="([^"]+)"/g, `id="$1-${n}"`)
    .replace(/url\(#([^)]+)\)/g, `url(#$1-${n})`)
    .replace(/href="#([^"]+)"/g, `href="#$1-${n}"`);
  if (logo.mono) svg.setAttribute('fill', 'currentColor');
  return svg;
}

/**
 * Account icon: the user's own choice if set (a bundled logo or an uploaded picture),
 * otherwise the logo of the recognised service, otherwise a coloured initial.
 */
export function avatar(entry) {
  const name = entry.issuer || entry.account;
  const custom = entry.icon || '';
  if (custom.startsWith('img:')) {
    return h('div', { class: 'avatar img' }, h('img', { src: custom.slice(4), alt: '', draggable: false }));
  }
  const chosen = custom.startsWith('brand:') ? custom.slice(6) : '';
  const slug = chosen || brandSlug(entry.issuer);
  const logo = logoOf(slug);
  const color = logo ? (logo.mono ? serviceByIcon(slug)?.color || 'var(--text)' : 'var(--text)') : brandColor(name);
  return h('div', { class: `avatar ${logo ? 'logo' : ''}`, style: { '--c': color } }, logo ? brandMark(logo) : monogram(entry.issuer, entry.account));
}

// Uploaded pictures are cropped to a 64px square and stored as a small PNG inside the vault.
async function imageToIcon(blob) {
  const bmp = await createImageBitmap(blob);
  const side = Math.min(bmp.width, bmp.height);
  const canvas = new OffscreenCanvas(64, 64);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 64, 64);
  bmp.close();
  const out = await canvas.convertToBlob({ type: 'image/png' });
  const bytes = new Uint8Array(await out.arrayBuffer());
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return `img:data:image/png;base64,${btoa(bin)}`;
}

/**
 * Icon picker. Resolves to '' (automatic), 'brand:<slug>', 'img:data:…', or null when cancelled.
 * Pasting an image (Ctrl+V) also works while it is open.
 */
export function pickIcon(entry) {
  return new Promise((resolve) => {
    const close = (v) => {
      overlay.remove();
      resolve(v);
    };
    const all = iconChoices();
    const grid = h('div', { class: 'icon-grid', role: 'listbox' });
    const fromFile = async (file) => {
      if (!file?.type.startsWith('image/')) return;
      try {
        close(await imageToIcon(file));
      } catch {
        toast(t('err_generic'), { kind: 'error' });
      }
    };
    const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onChange: (e) => fromFile(e.target.files[0]) });
    const tile = (label, content, value, extra = '') => h('button', {
      type: 'button', class: `icon-tile ${extra}`, title: label, 'aria-label': label, onClick: () => (value === null ? file.click() : close(value)),
    }, content);
    const paint = (q) => {
      const query = q.trim().toLowerCase();
      const list = query ? all.filter((c) => c.name.toLowerCase().includes(query)) : all;
      grid.replaceChildren(
        tile(t('iconAuto'), avatar({ ...entry, icon: '' }), '', 'auto'),
        tile(t('iconUpload'), icon('upload', 20), null, 'upload'),
        ...list.map((c) => tile(c.name, avatar({ issuer: c.name, icon: `brand:${c.icon}` }), `brand:${c.icon}`)),
      );
    };
    const search = h('input', { class: 'input', type: 'search', placeholder: t('iconSearchPh'), onInput: (e) => paint(e.target.value) });
    const overlay = h('div', { class: 'modal-backdrop', onClick: (e) => e.target === overlay && close(null) },
      h('div', { class: 'modal icon-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('iconPickTitle') },
        h('div', { class: 'row between' }, h('h2', {}, t('iconPickTitle')), iconButton('x', t('cancel'), () => close(null), { size: 16 })),
        search, grid, file,
        h('p', { class: 'muted small' }, t('iconUploadHint'))));
    overlay.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close(null);
      }
    });
    overlay.addEventListener('paste', (e) => {
      const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith('image/'));
      if (item) {
        e.preventDefault();
        e.stopPropagation();
        fromFile(item.getAsFile());
      }
    });
    paint('');
    document.body.append(overlay);
    search.focus();
  });
}

/** Theme: 'system' | 'light' | 'dark'. Cached in localStorage so pages paint in the right theme at once. */
export function applyTheme(theme) {
  const root = document.documentElement;
  if (theme === 'light' || theme === 'dark') root.dataset.theme = theme;
  else delete root.dataset.theme;
  try {
    localStorage.setItem('kodein-theme', theme || 'system');
  } catch {
    // storage unavailable; the setting still applies for this page
  }
}

let toastTimer = 0;
export function toast(message, { kind = '', action, onAction, duration = 2600 } = {}) {
  document.querySelector('.toast')?.remove();
  clearTimeout(toastTimer);
  const el = h('div', { class: `toast ${kind}`, role: 'status' },
    kind === 'error' ? icon('alert', 16) : kind === 'ok' ? icon('check', 16) : null,
    h('span', {}, message),
    action && h('button', { type: 'button', class: 'toast-action', onClick: () => { el.remove(); onAction(); } }, action));
  document.body.append(el);
  toastTimer = setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 200);
  }, duration);
}

/** Resolves true/false. With `typeToConfirm`, the confirm button stays disabled until that word is typed. */
export function confirmDialog({ title, body, confirm, cancel = t('cancel'), danger = false, typeToConfirm = '' }) {
  return new Promise((resolve) => {
    const close = (v) => {
      overlay.remove();
      resolve(v);
    };
    const ok = h('button', { type: 'button', class: `btn ${danger ? 'danger' : 'primary'}`, disabled: !!typeToConfirm, onClick: () => close(true) }, confirm);
    const guard = typeToConfirm && h('input', {
      class: 'input', placeholder: typeToConfirm, spellcheck: 'false', autocomplete: 'off',
      onInput: (e) => { ok.disabled = e.target.value.trim().toUpperCase() !== typeToConfirm; },
    });
    const overlay = h('div', { class: 'modal-backdrop', onClick: (e) => e.target === overlay && close(false) },
      h('div', { class: 'modal', role: 'alertdialog', 'aria-modal': 'true' },
        h('div', { class: `modal-icon ${danger ? 'danger' : ''}` }, icon('alert', 20)),
        h('h2', {}, title),
        h('p', { class: 'muted' }, body),
        guard,
        h('div', { class: 'modal-actions' }, h('button', { type: 'button', class: 'btn ghost', onClick: () => close(false) }, cancel), ok)));
    overlay.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close(false);
      }
    });
    document.body.append(overlay);
    (guard || ok).focus();
  });
}

export function passwordField(placeholder, autocomplete = 'current-password') {
  const input = h('input', { type: 'password', class: 'input', placeholder, autocomplete, spellcheck: 'false', required: true });
  const toggle = iconButton('eye', t('showPassword'), () => {
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    toggle.replaceChildren(icon(show ? 'eyeOff' : 'eye', 16));
  }, { size: 16, class: 'in-field' });
  return { input, el: h('div', { class: 'field-wrap' }, input, toggle) };
}
