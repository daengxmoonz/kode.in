// Writes dev/demo-40-akun.txt: 40 fake accounts (random secrets) for services that have a logo.
// Import it in kode.in: Settings > Backup & import > Choose file.
import { writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { base32Encode } from '../src/lib/base32.js';
import { normalizeEntry, buildOtpauth } from '../src/lib/otpauth.js';
import { SERVICES } from '../src/lib/services.js';

const PICK = ['Google', 'GitHub', 'Discord', 'Instagram', 'Facebook', 'X', 'TikTok', 'Reddit', 'Twitch', 'Telegram',
  'Cloudflare', 'DigitalOcean', 'Hetzner', 'Vercel', 'Netlify', 'Docker', 'npm', 'GitLab', 'Bitbucket', 'Proxmox',
  'Bitwarden', '1Password', 'Proton', 'Dropbox', 'Notion', 'Figma', 'Zoom', 'Atlassian', 'Tailscale', 'Anthropic',
  'PayPal', 'Stripe', 'Wise', 'Coinbase', 'Binance', 'Shopee', 'Gojek', 'Steam', 'Epic Games', 'Spotify'];

const known = new Map(SERVICES.map((s) => [s.name, s]));
const lines = PICK.map((name, i) => {
  const svc = known.get(name);
  if (!svc?.icon) throw new Error(`${name} has no logo`);
  const entry = normalizeEntry({
    issuer: name,
    account: `demo${i + 1}@kode.in`,
    secret: base32Encode(randomBytes(20)),
    type: name === 'Steam' ? 'steam' : 'totp',
    digits: name === 'Binance' ? 8 : 6,
  });
  return buildOtpauth(entry);
});

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'dev', 'demo-40-akun.txt');
writeFileSync(out, `${lines.join('\n')}\n`);
console.log(`${lines.length} demo accounts -> dev/demo-40-akun.txt`);
