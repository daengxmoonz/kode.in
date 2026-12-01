// Known services: issuer keyword -> login domains + brand colour (for the monogram avatar).
// Everything is local; no favicon is ever fetched.
const SERVICES = [
  ['google', ['google.com'], '#4285F4'],
  ['gmail', ['google.com'], '#EA4335'],
  ['youtube', ['google.com', 'youtube.com'], '#FF0000'],
  ['github', ['github.com'], 'var(--text)'],
  ['gitlab', ['gitlab.com'], '#FC6D26'],
  ['microsoft', ['microsoft.com', 'live.com', 'microsoftonline.com'], '#00A4EF'],
  ['outlook', ['live.com', 'microsoft.com'], '#0078D4'],
  ['azure', ['microsoftonline.com', 'azure.com'], '#0078D4'],
  ['instagram', ['instagram.com'], '#E4405F'],
  ['facebook', ['facebook.com'], '#1877F2'],
  ['meta', ['facebook.com', 'meta.com'], '#0866FF'],
  ['whatsapp', ['whatsapp.com'], '#25D366'],
  ['linkedin', ['linkedin.com'], '#0A66C2'],
  ['twitter', ['x.com', 'twitter.com'], '#1D9BF0'],
  ['x', ['x.com', 'twitter.com'], 'var(--text)'],
  ['tiktok', ['tiktok.com'], '#FE2C55'],
  ['discord', ['discord.com'], '#5865F2'],
  ['slack', ['slack.com'], '#4A154B'],
  ['reddit', ['reddit.com'], '#FF4500'],
  ['twitch', ['twitch.tv'], '#9146FF'],
  ['amazon web services', ['aws.amazon.com', 'amazon.com'], '#FF9900'],
  ['aws', ['aws.amazon.com', 'amazon.com'], '#FF9900'],
  ['amazon', ['amazon.com'], '#FF9900'],
  ['cloudflare', ['cloudflare.com'], '#F38020'],
  ['digitalocean', ['digitalocean.com'], '#0080FF'],
  ['hetzner', ['hetzner.com'], '#D50C2D'],
  ['vercel', ['vercel.com'], 'var(--text)'],
  ['netlify', ['netlify.com'], '#00C7B7'],
  ['npm', ['npmjs.com'], '#CB3837'],
  ['docker', ['docker.com'], '#2496ED'],
  ['atlassian', ['atlassian.com', 'atlassian.net'], '#0052CC'],
  ['notion', ['notion.so'], 'var(--text)'],
  ['figma', ['figma.com'], '#F24E1E'],
  ['dropbox', ['dropbox.com'], '#0061FF'],
  ['apple', ['apple.com', 'icloud.com'], 'var(--text)'],
  ['paypal', ['paypal.com'], '#0070E0'],
  ['proton', ['proton.me'], '#6D4AFF'],
  ['bitwarden', ['bitwarden.com'], '#175DDC'],
  ['namecheap', ['namecheap.com'], '#DE3723'],
  ['coinbase', ['coinbase.com'], '#0052FF'],
  ['binance', ['binance.com'], '#F0B90B'],
  ['tokopedia', ['tokopedia.com'], '#42B549'],
  ['shopee', ['shopee.co.id'], '#EE4D2D'],
  ['steam', ['steampowered.com', 'steamcommunity.com'], '#66C0F4'],
  ['battle.net', ['battle.net', 'blizzard.com'], '#148EFF'],
  ['blizzard', ['battle.net', 'blizzard.com'], '#148EFF'],
  ['epic games', ['epicgames.com'], 'var(--text)'],
  ['zoom', ['zoom.us'], '#2D8CFF'],
];

const PALETTE = ['#4285F4', '#34A853', '#F9AB00', '#EA4335', '#A142F4', '#12B5CB', '#E8710A', '#F439A0'];

// Issuer keyword -> Simple Icons slug, when it differs from the keyword itself.
const ICON_SLUG = { twitter: 'x', 'battle.net': 'battledotnet', blizzard: 'battledotnet', 'epic games': 'epicgames' };

/** Simple Icons slug for an issuer, or '' (the caller checks whether that icon is bundled). */
export function brandSlug(issuer) {
  const svc = findService(issuer);
  return svc ? ICON_SLUG[svc[0]] || svc[0] : '';
}

function findService(issuer) {
  const s = String(issuer || '').trim().toLowerCase();
  if (!s) return null;
  return SERVICES.find(([k]) => s === k) || SERVICES.find(([k]) => k.length > 2 && s.includes(k)) || null;
}

export function guessDomain(issuer) {
  const svc = findService(issuer);
  return svc ? svc[1].join(', ') : '';
}

export function brandColor(issuer) {
  const svc = findService(issuer);
  if (svc) return svc[2];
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
