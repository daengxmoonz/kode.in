// Shared UI pieces for the popup and the options page.
import { t } from './i18n.js';
import { h, icon, iconButton, svgEl } from './dom.js';
import { BRANDS } from './brands.js';
import { brandColor, brandSlug, monogram } from './domains.js';

/** Brand logo for known services (bundled Simple Icons), otherwise a coloured initial. */
export function avatar(entry) {
  const name = entry.issuer || entry.account;
  const path = BRANDS[brandSlug(entry.issuer)];
  let mark;
  if (path) {
    mark = svgEl('svg', { viewBox: '0 0 24 24', width: 24, height: 24, 'aria-hidden': 'true' });
    mark.append(svgEl('path', { d: path, fill: 'currentColor' }));
  }
  return h('div', { class: `avatar ${path ? 'logo' : ''}`, style: { '--c': brandColor(name) } }, mark || monogram(entry.issuer, entry.account));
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
