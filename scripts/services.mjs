// Builds src/lib/services.js: the services kode.in recognises (name, match keys, login domains,
// brand colour) plus their logo paths from Simple Icons (CC0-1.0). Everything is bundled, nothing is fetched.
// Usage: node scripts/services.mjs <path-to-extracted-simple-icons-package>
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// [display name, simple-icons slug ('' = no logo available), login domains, extra match keys]
const LIST = [
  // Google & big accounts
  ['Google', 'google', ['google.com']], ['Gmail', 'gmail', ['google.com']], ['YouTube', 'youtube', ['google.com', 'youtube.com']],
  ['Microsoft', '', ['microsoft.com', 'live.com', 'microsoftonline.com'], ['outlook', 'azure', 'office 365', 'xbox']],
  ['Apple', 'apple', ['apple.com', 'icloud.com'], ['icloud']], ['Yahoo', 'yahoo', ['yahoo.com']],
  ['Amazon', '', ['amazon.com'], ['aws', 'amazon web services']], ['Zoho', 'zoho', ['zoho.com']],
  // Social & chat
  ['Facebook', 'facebook', ['facebook.com']], ['Instagram', 'instagram', ['instagram.com']], ['Meta', 'meta', ['facebook.com', 'meta.com']],
  ['WhatsApp', 'whatsapp', ['whatsapp.com']], ['Threads', 'threads', ['threads.net', 'threads.com']], ['X', 'x', ['x.com', 'twitter.com'], ['twitter']],
  ['TikTok', 'tiktok', ['tiktok.com']], ['Snapchat', 'snapchat', ['snapchat.com']], ['Pinterest', 'pinterest', ['pinterest.com']],
  ['Reddit', 'reddit', ['reddit.com']], ['Tumblr', 'tumblr', ['tumblr.com']], ['Discord', 'discord', ['discord.com']],
  ['Telegram', 'telegram', ['telegram.org']], ['Signal', 'signal', ['signal.org']], ['Mastodon', 'mastodon', ['joinmastodon.org']],
  ['Bluesky', 'bluesky', ['bsky.app']], ['Twitch', 'twitch', ['twitch.tv']], ['Kick', 'kick', ['kick.com']],
  ['LinkedIn', '', ['linkedin.com']], ['Slack', '', ['slack.com']], ['LINE', 'line', ['line.me']], ['VK', 'vk', ['vk.com']],
  // Developer & cloud
  ['GitHub', 'github', ['github.com']], ['GitLab', 'gitlab', ['gitlab.com']], ['Bitbucket', 'bitbucket', ['bitbucket.org']],
  ['Gitea', 'gitea', ['gitea.com']], ['Codeberg', 'codeberg', ['codeberg.org']],
  ['Cloudflare', 'cloudflare', ['cloudflare.com']], ['DigitalOcean', 'digitalocean', ['digitalocean.com']], ['Hetzner', 'hetzner', ['hetzner.com']],
  ['Vultr', 'vultr', ['vultr.com']], ['Linode', 'linode', ['linode.com']], ['OVHcloud', 'ovh', ['ovh.com', 'ovhcloud.com'], ['ovh']],
  ['Heroku', 'heroku', ['heroku.com']], ['Vercel', 'vercel', ['vercel.com']], ['Netlify', 'netlify', ['netlify.com']],
  ['Render', 'render', ['render.com']], ['Railway', 'railway', ['railway.app', 'railway.com']], ['Fly.io', 'flydotio', ['fly.io']],
  ['Supabase', 'supabase', ['supabase.com']], ['Firebase', 'firebase', ['firebase.google.com', 'google.com']], ['MongoDB', 'mongodb', ['mongodb.com']],
  ['npm', 'npm', ['npmjs.com']], ['PyPI', 'pypi', ['pypi.org']], ['Docker', 'docker', ['docker.com']], ['JetBrains', 'jetbrains', ['jetbrains.com']],
  ['Atlassian', 'atlassian', ['atlassian.com', 'atlassian.net']], ['Jira', 'jira', ['atlassian.net', 'atlassian.com']],
  ['Confluence', 'confluence', ['atlassian.net', 'atlassian.com']], ['Trello', 'trello', ['trello.com']],
  ['Okta', 'okta', ['okta.com']], ['Auth0', 'auth0', ['auth0.com']], ['Sentry', 'sentry', ['sentry.io']], ['Datadog', 'datadog', ['datadoghq.com']],
  ['Grafana', 'grafana', ['grafana.com', 'grafana.net']], ['New Relic', 'newrelic', ['newrelic.com']], ['HashiCorp', 'hashicorp', ['hashicorp.com']],
  ['CircleCI', 'circleci', ['circleci.com']], ['Tailscale', 'tailscale', ['tailscale.com']], ['ZeroTier', 'zerotier', ['zerotier.com']],
  ['ngrok', 'ngrok', ['ngrok.com']], ['OpenAI', 'openai', ['openai.com', 'chatgpt.com'], ['chatgpt']], ['Anthropic', 'anthropic', ['anthropic.com', 'claude.ai'], ['claude']],
  ['Hugging Face', 'huggingface', ['huggingface.co']], ['Kaggle', 'kaggle', ['kaggle.com']], ['Replit', 'replit', ['replit.com']],
  ['WordPress', 'wordpress', ['wordpress.com']], ['Wix', 'wix', ['wix.com']], ['Squarespace', 'squarespace', ['squarespace.com']],
  ['Shopify', 'shopify', ['shopify.com']], ['Webflow', 'webflow', ['webflow.com']], ['Ghost', 'ghost', ['ghost.org']],
  ['cPanel', 'cpanel', []], ['Namecheap', 'namecheap', ['namecheap.com']], ['GoDaddy', 'godaddy', ['godaddy.com']],
  ['Porkbun', 'porkbun', ['porkbun.com']], ['Gandi', 'gandi', ['gandi.net']], ['Hostinger', 'hostinger', ['hostinger.com', 'hostinger.co.id']],
  // Self-hosted & network gear (no fixed domain)
  ['Proxmox', 'proxmox', []], ['TrueNAS', 'truenas', []], ['Synology', 'synology', ['synology.com']], ['Nextcloud', 'nextcloud', []],
  ['Home Assistant', 'homeassistant', []], ['OPNsense', 'opnsense', []], ['pfSense', 'pfsense', []], ['Ubiquiti', 'ubiquiti', ['ui.com']],
  ['MikroTik', 'mikrotik', ['mikrotik.com']], ['Fortinet', 'fortinet', ['fortinet.com']], ['Wazuh', 'wazuh', []], ['Portainer', 'portainer', []],
  // Password managers & security
  ['Bitwarden', 'bitwarden', ['bitwarden.com']], ['1Password', '1password', ['1password.com']], ['LastPass', 'lastpass', ['lastpass.com']],
  ['Dashlane', 'dashlane', ['dashlane.com']], ['Proton', 'proton', ['proton.me'], ['protonmail', 'proton mail']], ['Tuta', 'tuta', ['tuta.com'], ['tutanota']],
  ['Fastmail', 'fastmail', ['fastmail.com']],
  // Productivity
  ['Dropbox', 'dropbox', ['dropbox.com']], ['Box', 'box', ['box.com']], ['Notion', 'notion', ['notion.so']], ['Obsidian', 'obsidian', ['obsidian.md']],
  ['Evernote', 'evernote', ['evernote.com']], ['Todoist', 'todoist', ['todoist.com']], ['Asana', 'asana', ['asana.com']], ['ClickUp', 'clickup', ['clickup.com']],
  ['Linear', 'linear', ['linear.app']], ['Figma', 'figma', ['figma.com']], ['Canva', 'canva', ['canva.com']], ['Adobe', 'adobe', ['adobe.com']],
  ['Miro', 'miro', ['miro.com']], ['Zoom', 'zoom', ['zoom.us']], ['Webex', 'webex', ['webex.com']], ['Mailchimp', 'mailchimp', ['mailchimp.com']],
  ['Medium', 'medium', ['medium.com']], ['Substack', 'substack', ['substack.com']], ['Upwork', 'upwork', ['upwork.com']], ['Fiverr', 'fiverr', ['fiverr.com']],
  ['Indeed', 'indeed', ['indeed.com']],
  // Money & crypto
  ['PayPal', 'paypal', ['paypal.com']], ['Stripe', 'stripe', ['stripe.com']], ['Wise', 'wise', ['wise.com']], ['Revolut', 'revolut', ['revolut.com']],
  ['Payoneer', 'payoneer', ['payoneer.com']], ['Coinbase', 'coinbase', ['coinbase.com']], ['Binance', 'binance', ['binance.com']],
  ['Kraken', 'kraken', ['kraken.com']], ['KuCoin', 'kucoin', ['kucoin.com']], ['OKX', 'okx', ['okx.com']], ['Bybit', 'bybit', ['bybit.com']],
  ['Crypto.com', 'cryptodotcom', ['crypto.com']], ['Ledger', 'ledger', ['ledger.com']], ['Robinhood', 'robinhood', ['robinhood.com']],
  ['eToro', 'etoro', ['etoro.com']], ['Indodax', '', ['indodax.com']],
  // Shopping, travel & local services
  ['eBay', 'ebay', ['ebay.com']], ['AliExpress', 'aliexpress', ['aliexpress.com']], ['Etsy', 'etsy', ['etsy.com']],
  ['Shopee', 'shopee', ['shopee.co.id', 'shopee.com']], ['Lazada', 'lazada', ['lazada.co.id']], ['Tokopedia', '', ['tokopedia.com']],
  ['Gojek', 'gojek', ['gojek.com']], ['Grab', 'grab', ['grab.com']], ['Traveloka', '', ['traveloka.com']], ['Airbnb', 'airbnb', ['airbnb.com']],
  ['Booking.com', 'bookingdotcom', ['booking.com']], ['Uber', 'uber', ['uber.com']], ['Spotify', 'spotify', ['spotify.com']], ['Netflix', 'netflix', ['netflix.com']],
  // Games
  ['Steam', 'steam', ['steampowered.com', 'steamcommunity.com']], ['Battle.net', 'battledotnet', ['battle.net', 'blizzard.com'], ['blizzard']],
  ['Epic Games', 'epicgames', ['epicgames.com']], ['Ubisoft', 'ubisoft', ['ubisoft.com']], ['EA', 'ea', ['ea.com'], ['electronic arts']],
  ['Riot Games', 'riotgames', ['riotgames.com']], ['Nintendo', 'nintendo', ['nintendo.com']], ['PlayStation', 'playstation', ['playstation.com', 'sony.com']],
  ['Roblox', 'roblox', ['roblox.com']], ['GOG', 'gogdotcom', ['gog.com']], ['itch.io', 'itchdotio', ['itch.io']],
];

// Our own tuned colours where the official one is too dark/light for a dark UI.
const NEUTRAL = 'var(--text)';
function luminance(hex) {
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const pkg = process.argv[2];
if (!pkg) throw new Error('pass the simple-icons package folder');
const version = JSON.parse(readFileSync(join(pkg, 'package.json'), 'utf8')).version;
const meta = JSON.parse(readFileSync(join(pkg, 'data', 'simple-icons.json'), 'utf8'));
const hexBySlug = Object.fromEntries((Array.isArray(meta) ? meta : meta.icons).map((i) => [i.slug, i.hex]));

const services = [];
const brands = {};
const missing = [];
for (const [name, slug, domains, keys = []] of LIST) {
  let icon = '';
  let color = '';
  if (slug) {
    const file = join(pkg, 'icons', `${slug}.svg`);
    const d = existsSync(file) && readFileSync(file, 'utf8').match(/<path d="([^"]+)"/)?.[1];
    if (d) {
      brands[slug] = d;
      icon = slug;
      const hex = hexBySlug[slug] || '888888';
      const lum = luminance(hex);
      color = lum < 0.03 || lum > 0.85 ? NEUTRAL : `#${hex}`;
    } else missing.push(slug);
  }
  services.push({ name, keys: [name.toLowerCase(), ...keys], domains, icon, color });
}

const target = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'lib', 'services.js');
const lines = services.map((s) => `  ${JSON.stringify(s)},`).join('\n');
const brandLines = Object.entries(brands).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`).join('\n');
writeFileSync(target, `// Generated by scripts/services.mjs. Do not edit by hand.
// Logos: simple-icons ${version} (CC0-1.0, https://simpleicons.org). Brand names and logos belong to their owners.
// { name, keys (lower-case match words), domains (login sites, for the phishing check), icon (slug or ''), color }
export const SERVICES = [
${lines}
];

// 24x24 single-path brand marks, keyed by slug.
export const BRANDS = {
${brandLines}
};
`);
const size = Math.round(readFileSync(target).length / 1024);
console.log(`${services.length} services, ${Object.keys(brands).length} logos, ${size} KB`);
if (missing.length) console.log(`no logo in simple-icons ${version}: ${missing.join(', ')}`);
