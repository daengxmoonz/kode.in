// Service recognition: issuer name -> known service (logo, colour, login domains).
// The list lives in services.js (generated); everything is local, no favicon is ever fetched.
import { SERVICES, LOGOS } from './services.js';

const PALETTE = ['#4285F4', '#34A853', '#F9AB00', '#EA4335', '#A142F4', '#12B5CB', '#E8710A', '#F439A0'];

const BY_KEY = new Map();
for (const svc of SERVICES) for (const k of svc.keys) if (!BY_KEY.has(k)) BY_KEY.set(k, svc);
const KEYS_BY_LENGTH = [...BY_KEY.keys()].sort((a, b) => b.length - a.length);
const BY_ICON = new Map(SERVICES.filter((s) => s.icon).map((s) => [s.icon, s]));

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// A key must appear as a whole word: "Box" matches "Box Inc" but not "Dropbox" or "Sandbox".
const WORD_RES = new Map(KEYS_BY_LENGTH.map((k) => [k, new RegExp(`(^|[^a-z0-9])${escapeRe(k)}($|[^a-z0-9])`)]));

/** Known service for an issuer: exact name first, then the longest name that appears as a whole word. */
export function findService(issuer) {
  const s = String(issuer || '').trim().toLowerCase();
  if (!s) return null;
  if (BY_KEY.has(s)) return BY_KEY.get(s);
  for (const k of KEYS_BY_LENGTH) if (k.length >= 2 && WORD_RES.get(k).test(s)) return BY_KEY.get(k);
  return null;
}

/** All services with a bundled logo, for the icon picker. */
export function iconChoices() {
  return SERVICES.filter((s) => s.icon).map((s) => ({ name: s.name, icon: s.icon, color: s.color }));
}

/** Bundled logo for a slug: { viewBox, body, mono } or null. */
export function logoOf(slug) {
  const l = LOGOS[slug];
  return l ? { viewBox: l[0], body: l[1], mono: !!l[2] } : null;
}

export function serviceByIcon(slug) {
  return BY_ICON.get(slug) || null;
}

/** Logo slug for an issuer, or ''. */
export function brandSlug(issuer) {
  return findService(issuer)?.icon || '';
}

export function guessDomain(issuer) {
  return findService(issuer)?.domains.join(', ') || '';
}

export function brandColor(issuer) {
  const svc = findService(issuer);
  if (svc?.color) return svc.color;
  let h = 0;
  for (const c of String(issuer || '?')) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

export function monogram(issuer, account) {
  const s = String(issuer || account || '?').trim();
  return (s.match(/[\p{L}\p{N}]/u)?.[0] || '?').toUpperCase();
}

// Second-level suffixes where the registrable domain has three labels.
const SECOND_LEVEL = new Set(['co.id', 'ac.id', 'go.id', 'or.id', 'web.id', 'my.id', 'sch.id', 'net.id', 'biz.id',
  'co.uk', 'org.uk', 'ac.uk', 'com.au', 'net.au', 'co.jp', 'com.sg', 'com.my', 'com.br', 'co.in', 'co.kr']);

export function registrableDomain(host) {
  const h = String(host || '').toLowerCase().replace(/\.$/, '');
  if (!h || /^[\d.]+$/.test(h) || h.includes(':') || !h.includes('.')) return h;
  const parts = h.split('.');
  const last2 = parts.slice(-2).join('.');
  return SECOND_LEVEL.has(last2) && parts.length >= 3 ? parts.slice(-3).join('.') : last2;
}

export function parseDomains(value) {
  return String(value || '').split(/[,\s]+/).map((d) => d.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '')).filter(Boolean);
}

export function hostMatches(host, domainList) {
  const h = String(host || '').toLowerCase();
  if (!h) return false;
  return parseDomains(domainList).some((d) => h === d || h.endsWith(`.${d}`));
}

/** 'match' | 'mismatch' | 'unknown' (account has no domain, or page has no host). */
export function domainStatus(host, entry) {
  if (!host || !entry.domain) return 'unknown';
  return hostMatches(host, entry.domain) ? 'match' : 'mismatch';
}
