// Builds src/lib/services.js: the services kode.in recognises (name, match keys, login domains,
// brand colour) and their logos. Everything is bundled; nothing is fetched at run time.
//
// Logo sources, tried in this order (Iconify JSON packages from npm, plus simple-icons for brand colours):
//   logos    @iconify-json/logos          CC0-1.0  full-colour logos by gilbarbara (svgporn.com)
//   devicon  @iconify-json/devicon        MIT      full-colour developer logos
//   token    @iconify-json/token-branded  MIT      crypto exchanges and wallets
//   si       @iconify-json/simple-icons   CC0-1.0  single-colour marks, drawn in the brand colour
//
// Usage: node scripts/services.mjs <folder>
//   <folder> holds the extracted npm packs: iconify-json-logos-*/package, iconify-json-devicon-*/package,
//   iconify-json-token-branded-*/package, iconify-json-simple-icons-*/package and si/package (simple-icons).
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// [display name, logo hint, login domains, extra match keys]
// Hint: a name tried in every source (gilbarbara first), 'src:name' for one exact icon,
// or 'none' (a coloured initial is shown; the user can still pick or upload a logo).
const LIST = [
  // Google, Microsoft, Apple & other big accounts
  ['Google', 'logos:google-icon', ['google.com']],
  ['Gmail', 'logos:google-gmail', ['google.com']],
  ['YouTube', 'logos:youtube-icon', ['google.com', 'youtube.com']],
  ['Google Cloud', 'logos:google-cloud', ['cloud.google.com', 'google.com'], ['gcp', 'google cloud platform']],
  ['Google Play Console', 'logos:google-play-console-icon', ['play.google.com', 'google.com']],
  ['Microsoft', 'logos:microsoft-icon', ['microsoft.com', 'live.com', 'microsoftonline.com'], ['office 365', 'microsoft 365', 'outlook', 'hotmail']],
  ['Azure', 'logos:microsoft-azure', ['azure.com', 'microsoftonline.com', 'microsoft.com'], ['microsoft azure']],
  ['Xbox', 'xbox', ['xbox.com', 'live.com']],
  ['Apple', 'si:apple', ['apple.com', 'icloud.com'], ['icloud', 'apple id']],
  ['Amazon', 'logos:amazon-icon', ['amazon.com']],
  ['AWS', 'logos:aws', ['aws.amazon.com', 'amazon.com'], ['amazon web services']],
  ['Yahoo', 'logos:yahoo', ['yahoo.com']],
  ['Zoho', 'zoho', ['zoho.com'], ['zoho mail']],
  ['Yandex', 'yandex', ['yandex.com', 'yandex.ru']],
  ['Mail.ru', 'maildotru', ['mail.ru']],
  ['AOL', 'aol', ['aol.com']],
  ['GMX', 'gmx', ['gmx.com', 'gmx.net']],
  ['Samsung', 'samsung', ['samsung.com']],
  ['Huawei', 'huawei', ['huawei.com']],
  ['Xiaomi', 'xiaomi', ['mi.com', 'xiaomi.com']],
  ['IBM Cloud', 'ibm', ['ibm.com', 'cloud.ibm.com'], ['ibm']],
  ['Oracle Cloud', 'oracle', ['oracle.com', 'oraclecloud.com'], ['oracle']],
  ['Alibaba Cloud', 'alibabacloud', ['alibabacloud.com', 'aliyun.com'], ['aliyun']],
  ['Salesforce', 'salesforce', ['salesforce.com', 'force.com']],

  // Social & chat
  ['Facebook', 'logos:facebook', ['facebook.com']],
  ['Instagram', 'si:instagram', ['instagram.com']],
  ['Meta', 'meta', ['facebook.com', 'meta.com']],
  ['Messenger', 'logos:messenger', ['messenger.com', 'facebook.com']],
  ['WhatsApp', 'logos:whatsapp-icon', ['whatsapp.com']],
  ['Threads', 'threads', ['threads.net', 'threads.com']],
  ['X', 'si:x', ['x.com', 'twitter.com'], ['twitter']],
  ['TikTok', 'logos:tiktok-icon', ['tiktok.com']],
  ['Snapchat', 'snapchat', ['snapchat.com']],
  ['Pinterest', 'pinterest', ['pinterest.com']],
  ['Reddit', 'reddit', ['reddit.com']],
  ['Tumblr', 'tumblr', ['tumblr.com']],
  ['Discord', 'logos:discord-icon', ['discord.com']],
  ['Telegram', 'logos:telegram', ['telegram.org']],
  ['Signal', 'signal', ['signal.org']],
  ['Mastodon', 'mastodon-icon', ['joinmastodon.org']],
  ['Bluesky', 'bluesky', ['bsky.app']],
  ['Twitch', 'twitch', ['twitch.tv']],
  ['Kick', 'kick', ['kick.com']],
  ['LinkedIn', 'logos:linkedin-icon', ['linkedin.com']],
  ['Slack', 'logos:slack-icon', ['slack.com']],
  ['Microsoft Teams', 'logos:microsoft-teams', ['teams.microsoft.com', 'microsoft.com'], ['teams']],
  ['Skype', 'skype', ['skype.com']],
  ['LINE', 'line', ['line.me']],
  ['WeChat', 'wechat', ['wechat.com']],
  ['Viber', 'viber', ['viber.com']],
  ['VK', 'vk', ['vk.com']],
  ['Quora', 'quora', ['quora.com']],
  ['Weibo', 'sinaweibo', ['weibo.com']],
  ['KakaoTalk', 'kakaotalk', ['kakao.com'], ['kakao']],
  ['Patreon', 'patreon', ['patreon.com']],
  ['Ko-fi', 'kofi', ['ko-fi.com']],
  ['Dribbble', 'dribbble-icon', ['dribbble.com']],
  ['Behance', 'behance', ['behance.net']],
  ['Flickr', 'flickr', ['flickr.com']],
  ['Vimeo', 'vimeo-icon', ['vimeo.com']],
  ['SoundCloud', 'soundcloud', ['soundcloud.com']],
  ['Strava', 'strava', ['strava.com']],

  // Developer, cloud & hosting
  ['GitHub', 'logos:github-icon', ['github.com']],
  ['GitLab', 'gitlab', ['gitlab.com']],
  ['Bitbucket', 'bitbucket', ['bitbucket.org']],
  ['Gitea', 'gitea', ['gitea.com'], ['forgejo']],
  ['Codeberg', 'codeberg', ['codeberg.org']],
  ['Azure DevOps', 'devicon:azuredevops', ['dev.azure.com', 'visualstudio.com']],
  ['Cloudflare', 'logos:cloudflare-icon', ['cloudflare.com']],
  ['DigitalOcean', 'logos:digital-ocean-icon', ['digitalocean.com']],
  ['Hetzner', 'hetzner', ['hetzner.com']],
  ['Vultr', 'logos:vultr-icon', ['vultr.com']],
  ['Linode', 'linode', ['linode.com'], ['akamai cloud']],
  ['OVHcloud', 'ovh', ['ovh.com', 'ovhcloud.com'], ['ovh']],
  ['Scaleway', 'scaleway', ['scaleway.com']],
  ['Contabo', 'contabo', ['contabo.com']],
  ['Heroku', 'logos:heroku-icon', ['heroku.com']],
  ['Vercel', 'vercel', ['vercel.com']],
  ['Netlify', 'netlify', ['netlify.com']],
  ['Render', 'render', ['render.com']],
  ['Railway', 'railway', ['railway.app', 'railway.com']],
  ['Fly.io', 'flydotio', ['fly.io']],
  ['Supabase', 'supabase', ['supabase.com']],
  ['Firebase', 'firebase', ['firebase.google.com', 'google.com']],
  ['MongoDB', 'mongodb', ['mongodb.com']],
  ['PlanetScale', 'planetscale', ['planetscale.com']],
  ['Neon', 'neon', ['neon.tech']],
  ['Upstash', 'upstash', ['upstash.com']],
  ['Redis', 'redis', ['redis.io', 'redis.com']],
  ['Elastic', 'elastic', ['elastic.co'], ['elasticsearch']],
  ['npm', 'npm', ['npmjs.com']],
  ['PyPI', 'pypi', ['pypi.org']],
  ['RubyGems', 'rubygems', ['rubygems.org']],
  ['Packagist', 'packagist', ['packagist.org']],
  ['Docker', 'docker', ['docker.com']],
  ['JetBrains', 'si:jetbrains', ['jetbrains.com']],
  ['Postman', 'postman', ['postman.com']],
  ['Atlassian', 'atlassian', ['atlassian.com', 'atlassian.net']],
  ['Jira', 'jira', ['atlassian.net', 'atlassian.com']],
  ['Confluence', 'confluence', ['atlassian.net', 'atlassian.com']],
  ['Trello', 'trello', ['trello.com']],
  ['Okta', 'okta', ['okta.com']],
  ['Auth0', 'auth0', ['auth0.com']],
  ['Duo', 'duo', ['duo.com', 'duosecurity.com'], ['duo security']],
  ['Sentry', 'sentry', ['sentry.io']],
  ['Datadog', 'datadog', ['datadoghq.com']],
  ['Grafana', 'grafana', ['grafana.com', 'grafana.net']],
  ['New Relic', 'si:newrelic', ['newrelic.com']],
  ['PagerDuty', 'pagerduty', ['pagerduty.com']],
  ['HashiCorp', 'hashicorp', ['hashicorp.com', 'hashicorp.cloud'], ['terraform cloud']],
  ['CircleCI', 'circleci', ['circleci.com']],
  ['Travis CI', 'travisci', ['travis-ci.com']],
  ['Bitrise', 'bitrise', ['bitrise.io']],
  ['Snyk', 'snyk', ['snyk.io']],
  ['SonarCloud', 'sonarcloud', ['sonarcloud.io'], ['sonarqube']],
  ['Codecov', 'codecov', ['codecov.io']],
  ['Tailscale', 'tailscale', ['tailscale.com']],
  ['ZeroTier', 'zerotier', ['zerotier.com']],
  ['ngrok', 'ngrok', ['ngrok.com']],
  ['Twilio', 'twilio', ['twilio.com']],
  ['SendGrid', 'sendgrid', ['sendgrid.com']],
  ['Mailgun', 'mailgun', ['mailgun.com']],
  ['Postmark', 'postmark', ['postmarkapp.com']],
  ['Brevo', 'brevo', ['brevo.com'], ['sendinblue']],
  ['Algolia', 'algolia', ['algolia.com']],
  ['Contentful', 'contentful', ['contentful.com']],
  ['Sanity', 'sanity', ['sanity.io']],
  ['Expo', 'expo', ['expo.dev']],
  ['Unity', 'unity', ['unity.com']],
  ['Epic Games', 'si:epicgames', ['epicgames.com'], ['unreal engine']],
  ['OpenAI', 'logos:openai-icon', ['openai.com', 'chatgpt.com'], ['chatgpt']],
  ['Anthropic', 'anthropic', ['anthropic.com', 'claude.ai'], ['claude']],
  ['Hugging Face', 'huggingface', ['huggingface.co']],
  ['Kaggle', 'kaggle', ['kaggle.com']],
  ['Replit', 'replit', ['replit.com']],
  ['CodeSandbox', 'codesandbox', ['codesandbox.io']],
  ['StackBlitz', 'stackblitz', ['stackblitz.com']],
  ['Gitpod', 'gitpod', ['gitpod.io']],
  ['Stack Overflow', 'stackoverflow', ['stackoverflow.com']],
  ['WordPress', 'wordpress', ['wordpress.com']],
  ['Wix', 'wix', ['wix.com']],
  ['Squarespace', 'squarespace', ['squarespace.com']],
  ['Shopify', 'shopify', ['shopify.com']],
  ['Webflow', 'webflow', ['webflow.com']],
  ['Ghost', 'ghost', ['ghost.org']],
  ['cPanel', 'cpanel', []],
  ['Plesk', 'plesk', []],
  ['Namecheap', 'namecheap', ['namecheap.com']],
  ['GoDaddy', 'godaddy', ['godaddy.com']],
  ['Porkbun', 'porkbun', ['porkbun.com']],
  ['Gandi', 'gandi', ['gandi.net']],
  ['Dynadot', 'dynadot', ['dynadot.com']],
  ['Name.com', 'namedotcom', ['name.com']],
  ['Hostinger', 'hostinger', ['hostinger.com', 'hostinger.co.id']],
  ['Bluehost', 'bluehost', ['bluehost.com']],
  ['SiteGround', 'siteground', ['siteground.com']],
  ['Kinsta', 'kinsta', ['kinsta.com']],
  ['Backblaze', 'backblaze', ['backblaze.com']],
  ['Wasabi', 'wasabi', ['wasabi.com']],
  ['Niagahoster', 'none', ['niagahoster.co.id']],
  ['IDCloudHost', 'none', ['idcloudhost.com']],
  ['Rumahweb', 'none', ['rumahweb.com']],
  ['Biznet Gio', 'none', ['biznetgio.com']],

  // Self-hosted & network gear (no fixed domain)
  ['Proxmox', 'si:proxmox', []],
  ['TrueNAS', 'truenas', []],
  ['Synology', 'synology', ['synology.com']],
  ['QNAP', 'qnap', ['qnap.com']],
  ['Nextcloud', 'nextcloud', []],
  ['ownCloud', 'owncloud', []],
  ['Home Assistant', 'homeassistant', []],
  ['OPNsense', 'opnsense', []],
  ['pfSense', 'pfsense', []],
  ['Ubiquiti', 'ubiquiti', ['ui.com'], ['unifi']],
  ['MikroTik', 'mikrotik', ['mikrotik.com']],
  ['Fortinet', 'fortinet', ['fortinet.com'], ['fortigate']],
  ['Cisco', 'cisco', ['cisco.com']],
  ['Palo Alto Networks', 'paloaltonetworks', ['paloaltonetworks.com']],
  ['Wazuh', 'wazuh', []],
  ['Portainer', 'portainer', []],
  ['Rancher', 'rancher', []],
  ['Keycloak', 'keycloak', []],
  ['Authentik', 'authentik', []],
  ['Vaultwarden', 'vaultwarden', []],
  ['Jellyfin', 'jellyfin', []],
  ['Plex', 'plex', ['plex.tv']],
  ['Mattermost', 'mattermost', []],
  ['Rocket.Chat', 'rocketdotchat', [], ['rocketchat']],
  ['Zabbix', 'zabbix', []],
  ['Uptime Kuma', 'uptimekuma', []],
  ['Pi-hole', 'pihole', [], ['pihole']],
  ['WireGuard', 'wireguard', []],
  ['OpenVPN', 'openvpn', ['openvpn.net']],

  // Password managers, VPN & security
  ['Bitwarden', 'bitwarden', ['bitwarden.com']],
  ['1Password', '1password', ['1password.com']],
  ['LastPass', 'lastpass', ['lastpass.com']],
  ['Dashlane', 'dashlane', ['dashlane.com']],
  ['Keeper', 'keeper', ['keepersecurity.com']],
  ['NordPass', 'nordpass', ['nordpass.com']],
  ['RoboForm', 'roboform', ['roboform.com']],
  ['Proton', 'proton', ['proton.me'], ['protonmail', 'proton mail']],
  ['Proton VPN', 'protonvpn', ['protonvpn.com', 'proton.me']],
  ['NordVPN', 'nordvpn', ['nordvpn.com', 'nordaccount.com']],
  ['ExpressVPN', 'expressvpn', ['expressvpn.com']],
  ['Surfshark', 'surfshark', ['surfshark.com']],
  ['Mullvad', 'mullvad', ['mullvad.net']],
  ['Tuta', 'tuta', ['tuta.com'], ['tutanota']],
  ['Fastmail', 'fastmail', ['fastmail.com']],
  ['Hey', 'hey', ['hey.com']],
  ['Kaspersky', 'kaspersky', ['kaspersky.com']],
  ['Malwarebytes', 'malwarebytes', ['malwarebytes.com']],
  ['Norton', 'norton', ['norton.com']],
  ['Avast', 'avast', ['avast.com']],

  // Productivity & work
  ['Dropbox', 'dropbox', ['dropbox.com']],
  ['Box', 'box', ['box.com']],
  ['OneDrive', 'logos:microsoft-onedrive', ['onedrive.live.com', 'live.com']],
  ['Google Drive', 'logos:google-drive', ['drive.google.com', 'google.com']],
  ['MEGA', 'mega', ['mega.nz', 'mega.io']],
  ['pCloud', 'pcloud', ['pcloud.com']],
  ['Notion', 'si:notion', ['notion.so']],
  ['Obsidian', 'obsidian', ['obsidian.md']],
  ['Evernote', 'evernote', ['evernote.com']],
  ['Todoist', 'todoist', ['todoist.com']],
  ['Asana', 'asana', ['asana.com']],
  ['ClickUp', 'clickup', ['clickup.com']],
  ['Monday.com', 'monday', ['monday.com'], ['monday']],
  ['Basecamp', 'basecamp', ['basecamp.com']],
  ['Airtable', 'airtable', ['airtable.com']],
  ['Linear', 'linear', ['linear.app']],
  ['Figma', 'figma', ['figma.com']],
  ['Canva', 'canva', ['canva.com']],
  ['Adobe', 'logos:adobe-icon', ['adobe.com']],
  ['Miro', 'miro', ['miro.com']],
  ['Zoom', 'logos:zoom-icon', ['zoom.us']],
  ['Webex', 'webex', ['webex.com']],
  ['Calendly', 'calendly', ['calendly.com']],
  ['DocuSign', 'docusign', ['docusign.com', 'docusign.net']],
  ['Zapier', 'zapier', ['zapier.com']],
  ['Make', 'make', ['make.com'], ['integromat']],
  ['IFTTT', 'ifttt', ['ifttt.com']],
  ['HubSpot', 'hubspot', ['hubspot.com']],
  ['Zendesk', 'zendesk', ['zendesk.com']],
  ['Intercom', 'intercom', ['intercom.com']],
  ['Freshworks', 'freshworks', ['freshworks.com'], ['freshdesk']],
  ['Typeform', 'typeform', ['typeform.com']],
  ['Jotform', 'jotform', ['jotform.com']],
  ['Mailchimp', 'mailchimp', ['mailchimp.com']],
  ['Medium', 'medium', ['medium.com']],
  ['Substack', 'substack', ['substack.com']],
  ['Upwork', 'upwork', ['upwork.com']],
  ['Fiverr', 'fiverr', ['fiverr.com']],
  ['Freelancer', 'freelancer', ['freelancer.com']],
  ['Indeed', 'indeed', ['indeed.com']],
  ['Glassdoor', 'glassdoor', ['glassdoor.com']],
  ['Coursera', 'coursera', ['coursera.org']],
  ['Udemy', 'udemy', ['udemy.com']],
  ['edX', 'edx', ['edx.org']],
  ['Duolingo', 'duolingo', ['duolingo.com']],
  ['Grammarly', 'grammarly', ['grammarly.com']],

  // Money & payments
  ['PayPal', 'logos:paypal', ['paypal.com']],
  ['Stripe', 'logos:stripe', ['stripe.com']],
  ['Wise', 'wise', ['wise.com'], ['transferwise']],
  ['Revolut', 'revolut', ['revolut.com']],
  ['Payoneer', 'payoneer', ['payoneer.com']],
  ['Skrill', 'skrill', ['skrill.com']],
  ['Neteller', 'neteller', ['neteller.com']],
  ['Square', 'square', ['squareup.com']],
  ['Venmo', 'venmo', ['venmo.com']],
  ['Cash App', 'cashapp', ['cash.app']],
  ['Xendit', 'none', ['xendit.co']],
  ['Midtrans', 'none', ['midtrans.com']],
  ['DANA', 'none', ['dana.id']],
  ['OVO', 'none', ['ovo.id']],
  ['Flip', 'none', ['flip.id']],
  ['Jenius', 'none', ['jenius.com']],
  ['Bank Jago', 'none', ['jago.com'], ['jago']],
  ['Robinhood', 'robinhood', ['robinhood.com']],
  ['eToro', 'etoro', ['etoro.com']],
  ['Interactive Brokers', 'interactivebrokers', ['interactivebrokers.com'], ['ibkr']],
  ['Bibit', 'none', ['bibit.id']],
  ['Stockbit', 'none', ['stockbit.com']],
  ['Ajaib', 'none', ['ajaib.co.id']],

  // Crypto
  ['Coinbase', 'token:coinbase', ['coinbase.com']],
  ['Binance', 'token:binance', ['binance.com']],
  ['Kraken', 'token:kraken', ['kraken.com']],
  ['KuCoin', 'token:kucoin', ['kucoin.com']],
  ['OKX', 'token:okx', ['okx.com']],
  ['Bybit', 'token:bybit-background', ['bybit.com']],
  ['Bitget', 'token:bitget', ['bitget.com']],
  ['Gate.io', 'token:gate-io', ['gate.io', 'gate.com'], ['gate']],
  ['MEXC', 'token:mexc', ['mexc.com']],
  ['HTX', 'token:htx', ['htx.com', 'huobi.com'], ['huobi']],
  ['Crypto.com', 'token:crypto-com', ['crypto.com']],
  ['Gemini', 'token:gemini', ['gemini.com']],
  ['Bitstamp', 'token:bitstamp', ['bitstamp.net']],
  ['Bitfinex', 'token:bitfinex', ['bitfinex.com']],
  ['Bitpanda', 'token:bitpanda', ['bitpanda.com']],
  ['Ledger', 'token:ledger', ['ledger.com']],
  ['Trezor', 'token:trezor', ['trezor.io']],
  ['Indodax', 'none', ['indodax.com']],
  ['Tokocrypto', 'token:tokocrypto', ['tokocrypto.com']],
  ['Pintu', 'none', ['pintu.co.id']],
  ['Reku', 'none', ['reku.id']],

  // Shopping, travel, food & streaming
  ['eBay', 'ebay', ['ebay.com']],
  ['AliExpress', 'aliexpress', ['aliexpress.com']],
  ['Etsy', 'etsy', ['etsy.com']],
  ['Walmart', 'walmart', ['walmart.com']],
  ['Shopee', 'shopee', ['shopee.co.id', 'shopee.com']],
  ['Lazada', 'lazada', ['lazada.co.id']],
  ['Tokopedia', 'none', ['tokopedia.com']],
  ['Bukalapak', 'none', ['bukalapak.com']],
  ['Blibli', 'none', ['blibli.com']],
  ['Gojek', 'gojek', ['gojek.com']],
  ['Grab', 'grab', ['grab.com']],
  ['Traveloka', 'none', ['traveloka.com']],
  ['tiket.com', 'none', ['tiket.com']],
  ['Agoda', 'agoda', ['agoda.com']],
  ['Airbnb', 'airbnb', ['airbnb.com']],
  ['Booking.com', 'bookingdotcom', ['booking.com']],
  ['Expedia', 'expedia', ['expedia.com']],
  ['Uber', 'uber', ['uber.com']],
  ['Spotify', 'logos:spotify-icon', ['spotify.com']],
  ['Netflix', 'logos:netflix-icon', ['netflix.com']],
  ['Disney+', 'disneyplus', ['disneyplus.com'], ['disney plus']],
  ['Prime Video', 'primevideo', ['primevideo.com', 'amazon.com']],
  ['Deezer', 'deezer', ['deezer.com']],
  ['Tidal', 'tidal', ['tidal.com']],

  // Games
  ['Steam', 'si:steam', ['steampowered.com', 'steamcommunity.com']],
  ['Battle.net', 'battledotnet', ['battle.net', 'blizzard.com'], ['blizzard']],
  ['Ubisoft', 'ubisoft', ['ubisoft.com']],
  ['EA', 'ea', ['ea.com'], ['electronic arts', 'origin']],
  ['Riot Games', 'riotgames', ['riotgames.com'], ['riot']],
  ['Nintendo', 'nintendo', ['nintendo.com']],
  ['PlayStation', 'playstation', ['playstation.com', 'sony.com'], ['psn']],
  ['Roblox', 'roblox', ['roblox.com']],
  ['GOG', 'gogdotcom', ['gog.com']],
  ['itch.io', 'itchdotio', ['itch.io']],
  ['Rockstar Games', 'rockstargames', ['rockstargames.com'], ['rockstar']],
  ['Bethesda', 'bethesda', ['bethesda.net']],
  ['Square Enix', 'squareenix', ['square-enix.com'], ['final fantasy']],
  ['Jagex', 'jagex', ['jagex.com'], ['runescape']],
  ['ArenaNet', 'none', ['arena.net'], ['guild wars']],
  ['Wargaming', 'wargaming', ['wargaming.net']],
  ['HoYoverse', 'hoyoverse', ['hoyoverse.com'], ['mihoyo', 'genshin']],
  ['Garena', 'garena', ['garena.com']],
  ['FACEIT', 'faceit', ['faceit.com']],
  ['Humble Bundle', 'humblebundle', ['humblebundle.com']],
  ['Minecraft', 'minecraft', ['minecraft.net']],
];

// Slugs saved by older versions that differ from today's name-based slug.
const LEGACY_SLUG = { 'Crypto.com': 'cryptodotcom' };

// Brand colours that would vanish on a dark or light background are drawn in the text colour instead.
const NEUTRAL = 'var(--text)';
function luminance(hex) {
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const tuned = (hex) => {
  const lum = luminance(hex);
  return lum < 0.03 || lum > 0.85 ? NEUTRAL : `#${hex}`;
};

const root = process.argv[2];
if (!root) throw new Error('pass the folder with the extracted icon packages');

// Brands whose only available mark is a wordmark, unreadable at 24px (checked by rendering every logo):
// they get a coloured initial in the brand colour instead.
const WORDMARK_ONLY = new Set(['Zoho', 'AOL', 'GMX', 'Samsung', 'IBM Cloud', 'ngrok', 'Wix', 'Plesk', 'Kinsta', 'Synology', 'QNAP',
  'Kaspersky', 'IFTTT', 'Fiverr', 'Venmo', 'eBay', 'AliExpress', 'Walmart', 'Grab', 'Uber', 'Prime Video', 'Nintendo', 'Minecraft']);
const pkgDir = (prefix) => {
  const d = readdirSync(root).find((n) => n.startsWith(prefix) && !n.endsWith('.tgz'));
  if (!d) throw new Error(`missing ${prefix}* in ${root}`);
  return join(root, d, 'package');
};
const load = (prefix) => {
  const dir = pkgDir(prefix);
  return {
    json: JSON.parse(readFileSync(join(dir, 'icons.json'), 'utf8')),
    version: JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).version,
    license: JSON.parse(readFileSync(join(dir, 'info.json'), 'utf8')).license?.spdx,
  };
};
const SOURCES = {
  logos: load('iconify-json-logos-'),
  devicon: load('iconify-json-devicon-'),
  token: load('iconify-json-token-branded-'),
  si: load('iconify-json-simple-icons-'),
};
const siMeta = JSON.parse(readFileSync(join(root, 'si', 'package', 'data', 'simple-icons.json'), 'utf8'));
const hexBySlug = Object.fromEntries((Array.isArray(siMeta) ? siMeta : siMeta.icons).map((i) => [i.slug, i.hex]));

const MAX_BODY = 12_000;

function getIcon(src, name) {
  const { json } = SOURCES[src];
  let ic = json.icons[name];
  if (!ic && json.aliases?.[name]) ic = json.icons[json.aliases[name].parent];
  if (!ic) return null;
  return { body: ic.body, left: ic.left || 0, top: ic.top || 0, w: ic.width || json.width || 16, h: ic.height || json.height || 16 };
}

// Colours used in an SVG body (fill / stroke / stop-color, as attribute or style).
function colors(body) {
  const out = new Set();
  for (const m of body.matchAll(/(?:fill|stroke|stop-color)(?:="|:)\s*(#[0-9a-fA-F]{3,8}|white|black)/g)) {
    let c = m[1].toLowerCase();
    if (c === 'white') c = '#ffffff';
    if (c === 'black') c = '#000000';
    if (c.length === 4) c = `#${[...c.slice(1)].map((x) => x + x).join('')}`;
    out.add(c.slice(0, 7));
  }
  return out;
}

/** One candidate icon, or null if unsuitable (missing, wordmark-shaped, too big, or black-and-white only). */
function tryIcon(src, name, plain) {
  const ic = getIcon(src, name);
  if (!ic) return null;
  const ratio = ic.w / ic.h;
  if (ratio > 2.3 || ratio < 0.6) return null; // a long wordmark is unreadable at 24px
  if (ic.body.length > MAX_BODY) return null;
  const viewBox = `${ic.left} ${ic.top} ${ic.w} ${ic.h}`;
  if (src === 'si') return { src, name, viewBox, body: ic.body, mono: true, color: tuned(hexBySlug[name] || hexBySlug[plain] || '888888') };
  const cs = colors(ic.body);
  if (cs.size === 0) return { src, name, viewBox, body: ic.body, mono: true, color: NEUTRAL };
  const vivid = [...cs].filter((c) => {
    const l = luminance(c.slice(1));
    return l > 0.03 && l < 0.85;
  });
  const named = /(?:fill|stroke|stop-color)(?:="|:)\s*(?!none|currentColor|white|black|url)[a-z]{3,}/i.test(ic.body);
  if (vivid.length || named || ic.body.includes('url(#')) {
    // Near-black parts (often lettering) follow the text colour so they stay visible in dark mode.
    const dark = [...cs].filter((c) => luminance(c.slice(1)) <= 0.03);
    let body = ic.body;
    if (dark.length) body = body.replace(/#[0-9a-fA-F]{3,8}|black/g, (c) => (dark.some((d) => colors(`fill="${c}"`).has(d)) ? 'currentColor' : c));
    return { src, name, viewBox, body, mono: false, color: vivid[0] || NEUTRAL };
  }
  // Only black or only white: draw it in the text colour so it shows in both themes.
  if (cs.size > 1) return null;
  const only = [...cs][0];
  const body = ic.body.replace(/(#[0-9a-fA-F]{3,8}|white|black)/g, (c) => (colors(`fill="${c}"`).has(only) ? 'currentColor' : c));
  return { src, name, viewBox, body, mono: true, color: NEUTRAL };
}

const services = [];
const logos = {};
const report = [];
const used = new Set();
for (const [name, hint, domains, keys = []] of LIST) {
  const plain = name.toLowerCase().replace(/[^a-z0-9]+/g, '');
  let logo = null;
  if (hint !== 'none' && !WORDMARK_ONLY.has(name)) {
    const tries = [];
    if (hint.includes(':')) tries.push(hint.split(':'));
    else {
      for (const b of [...new Set([hint, plain])]) tries.push(['logos', `${b}-icon`], ['logos', b]);
      for (const b of [...new Set([hint, plain])]) tries.push(['devicon', b]);
      for (const b of [...new Set([hint, plain])]) tries.push(['si', b]);
    }
    for (const [src, n] of tries) if ((logo = tryIcon(src, n, plain))) break;
    if (!logo && hint.includes(':')) logo = tryIcon('si', plain, plain);
  }
  let slug = LEGACY_SLUG[name] || (hint.startsWith('si:') ? hint.slice(3) : /^[a-z0-9]+$/.test(hint) && hint !== 'none' ? hint : plain);
  while (used.has(slug)) slug += 'x';
  used.add(slug);
  if (logo) logos[slug] = [logo.viewBox, logo.body, logo.mono ? 1 : 0];
  report.push(`${name.padEnd(22)} ${logo ? `${logo.src}:${logo.name}${logo.mono ? ' (1 colour)' : ''}` : '-'}`);
  services.push({ name, keys: [...new Set([name.toLowerCase(), ...keys])], domains, icon: logo ? slug : '', color: logo?.color || (hexBySlug[hint] || hexBySlug[plain] ? tuned(hexBySlug[hint] || hexBySlug[plain]) : '') });
}

const target = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'lib', 'services.js');
const credit = (k) => `${k} ${SOURCES[k].version} (${SOURCES[k].license})`;
writeFileSync(target, `// Generated by scripts/services.mjs. Do not edit by hand.
// Logos from Iconify packages: ${['logos', 'devicon', 'token', 'si'].map(credit).join(', ')}.
// "logos" is gilbarbara/logos, "token" is token-branded, "si" is Simple Icons. Brand names and logos belong to their owners.
// SERVICES: { name, keys (lower-case match words), domains (login sites, for the phishing check), icon (logo slug or ''), color }
export const SERVICES = [
${services.map((s) => `  ${JSON.stringify(s)},`).join('\n')}
];

// slug -> [viewBox, SVG body, 1 if single-colour (drawn in the service colour) else 0]
export const LOGOS = {
${Object.entries(logos).map(([k, val]) => `  ${JSON.stringify(k)}: ${JSON.stringify(val)},`).join('\n')}
};
`);
const size = Math.round(readFileSync(target).length / 1024);
console.log(report.join('\n'));
const colourful = Object.values(logos).filter((l) => !l[2]).length;
console.log(`\n${services.length} services, ${Object.keys(logos).length} logos (${colourful} full colour), ${size} KB`);
