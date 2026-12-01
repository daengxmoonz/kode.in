// Tiny DOM helpers. User data only ever goes through text nodes / attributes, never innerHTML.
import { ICONS, SOLID } from './icons.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const PROPS = new Set(['value', 'checked', 'disabled', 'selected', 'readOnly', 'hidden', 'autofocus', 'draggable', 'tabIndex']);

export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') for (const [sk, sv] of Object.entries(v)) el.style.setProperty(sk, sv);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (PROPS.has(k)) el[k] = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

// ICONS are static strings defined in this codebase, so innerHTML is safe here.
export function icon(name, size = 18) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.8');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = ICONS[name] || '';
  return svg;
}

// Solid icon from SOLID (filled, no stroke).
export function solidIcon(name, size = 20) {
  const svg = svgEl('svg', { viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor', 'aria-hidden': 'true', class: 'solid' });
  svg.append(svgEl('path', { d: SOLID[name] || '', 'fill-rule': 'evenodd' }));
  return svg;
}

export function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}

export function clear(el) {
  el.replaceChildren();
  return el;
}

export function iconButton(name, label, onClick, extra = {}) {
  return h('button', { type: 'button', class: `icon-btn ${extra.class || ''}`, title: label, 'aria-label': label, onClick, ...extra.attrs }, icon(name, extra.size || 18));
}

// Logo: the countdown arc itself (no box) with a dot in the middle.
export function logo(size = 22) {
  const svg = svgEl('svg', { viewBox: '0 0 32 32', width: size, height: size, 'aria-hidden': 'true', class: 'logo-mark' });
  svg.append(
    svgEl('circle', { cx: 16, cy: 16, r: 11, fill: 'none', stroke: 'var(--accent)', 'stroke-width': 6, 'stroke-linecap': 'round', 'stroke-dasharray': '52 69.1', transform: 'rotate(-90 16 16)' }),
    svgEl('circle', { cx: 16, cy: 16, r: 3.4, fill: 'var(--accent)' }),
  );
  return svg;
}
