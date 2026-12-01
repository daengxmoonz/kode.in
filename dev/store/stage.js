// Builds one store scene, chosen by ?s=codes|scan|phish|icons|settings|marquee|promo.
// Sets document.title to "ready" when the scene is complete (scripts/store-shots.ps1 waits for it).
import * as vault from '../../src/lib/vault.js';
import { updateSettings } from '../../src/lib/settings.js';
import { normalizeEntry, buildOtpauth } from '../../src/lib/otpauth.js';
import { base32Encode } from '../../src/lib/base32.js';
import { logo } from '../../src/lib/dom.js';

const scene = new URLSearchParams(location.search).get('s') || 'codes';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const html = (s) => {
  const t = document.createElement('template');
  t.innerHTML = s.trim();
  return t.content.firstElementChild;
};

// Northwind is a made-up site; the rest are well-known services so the logos show.
const NORTHWIND_SECRET = 'JBSWY3DPEHPK3PXPNORTHWNDKODEIN2F';
const ACCOUNTS = [
  { issuer: 'Northwind', account: 'alex@northwind.app', secret: NORTHWIND_SECRET, domain: 'northwind.app' },
  { issuer: 'Google', account: 'alex.morgan@gmail.com' },
  { issuer: 'GitHub', account: 'alexmorgan' },
  { issuer: 'Cloudflare', account: 'alex@morgan.dev' },
  { issuer: 'Discord', account: 'alexm' },
  { issuer: 'Binance', account: 'alex.morgan@gmail.com', digits: 8 },
  { issuer: 'Proton', account: 'alex@proton.me' },
  { issuer: 'Steam', account: 'alexplays', type: 'steam' },
  { issuer: 'AWS', account: 'root · 4417-2290' },
  { issuer: 'Bitwarden', account: 'alex@morgan.dev' },
  { issuer: 'Spotify', account: 'alex.morgan@gmail.com' },
];

async function seed() {
  await updateSettings({ theme: "dark", showNext: true, lastBackupAt: Date.now() });
  if (!(await vault.isSetup())) await vault.setup('store-demo-password');
  const rnd = (i) => base32Encode(new TextEncoder().encode(`${i}-${i * 7919}-kode.in-store-demo`).slice(0, 20));
  await vault.updateData((d) => {
    if (d.entries.length) return;
    d.entries = ACCOUNTS.map((a, i) => normalizeEntry({ secret: rnd(i), ...a }));
  });
}

function northwind({ bad = false, body }) {
  const site = html(`<div class="site ${bad ? 'bad' : ''}">
    <div class="nav"><span class="brand"><i></i>Northwind</span><a>Dashboard</a><a>Projects</a><a>Billing</a><a>Docs</a></div>
  </div>`);
  site.append(html(body));
  document.body.append(site);
}

const VERIFY = `<div class="card">
  <h1>Two-step verification</h1>
  <p>Enter the 6-digit code from your authenticator app to sign in as alex@northwind.app.</p>
  <div class="otp"><span class="focus"></span><span></span><span></span><span></span><span></span><span></span></div>
  <button class="btn">Verify</button>
  <p class="muted" style="margin:16px 0 0">Lost your device? Use a recovery code.</p>
</div>`;

function popupFrame(tab) {
  const f = document.createElement('iframe');
  f.className = 'popup';
  f.src = `popup.html?lang=en&tab=${encodeURIComponent(tab)}`;
  document.body.append(f);
  return f;
}

async function waitFor(frame, selector, ms = 15000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const el = frame.contentDocument?.querySelector(selector);
    if (el) return el;
    await sleep(100);
  }
  throw new Error(`timeout: ${selector}`);
}

async function qrSvg(text) {
  const qrcode = (await import('../../vendor/qrcode.mjs')).default;
  const q = qrcode(0, 'M');
  q.addData(text);
  q.make();
  const n = q.getModuleCount();
  const m = 3;
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`;
  return `<svg viewBox="0 0 ${n + 2 * m} ${n + 2 * m}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}"/></svg>`;
}

const scenes = {
  async codes() {
    northwind({ body: VERIFY });
    const f = popupFrame('https://northwind.app/login/2fa');
    await waitFor(f, '.card .code');
  },

  async phish() {
    northwind({ bad: true, body: VERIFY });
    const f = popupFrame('https://n0rthwind-login.xyz/verify');
    const fillBtn = await waitFor(f, '.card [aria-label="Fill into page"]').catch(() => null);
    const btn = fillBtn || [...f.contentDocument.querySelectorAll('.card')].find((c) => c.textContent.includes('Northwind'))?.querySelectorAll('.icon-btn')[1];
    btn.click();
    await waitFor(f, '.modal');
  },

  async icons() {
    northwind({ body: VERIFY });
    const f = popupFrame('https://northwind.app/login/2fa');
    await waitFor(f, '.card .code');
    const card = [...f.contentDocument.querySelectorAll('.card')].find((c) => c.textContent.includes('Bitwarden'));
    card.querySelector('[aria-label="Edit"]').click();
    (await waitFor(f, '.icon-pick')).click();
    await waitFor(f, '.icon-grid .icon-tile:nth-child(30)');
  },

  async scan() {
    const uri = buildOtpauth(normalizeEntry({ issuer: 'Northwind', account: 'alex@northwind.app', secret: NORTHWIND_SECRET }));
    northwind({ body: `<div class="card setup">
      <h1>Set up two-factor authentication</h1>
      <ol><li>Open your authenticator app.</li><li>Scan this QR code.</li><li>Enter the 6-digit code to finish.</li></ol>
      <div class="qrwrap">${await qrSvg(uri)}<div><p class="muted" style="margin:0 0 6px">Can't scan it? Enter this key:</p>
      <div class="key">${NORTHWIND_SECRET.match(/.{4}/g).join(' ')}</div></div></div>
    </div>` });
    // Let the real crop overlay draw a selection around the QR (its shadow root opened only on this stage).
    const attach = Element.prototype.attachShadow;
    Element.prototype.attachShadow = function (init) { return attach.call(this, { ...init, mode: 'open' }); };
    await import('../../src/content/crop.js');
    const layer = document.querySelector('kodein-crop').shadowRoot.querySelector('.layer');
    const qr = document.querySelector('.qrwrap svg').getBoundingClientRect();
    const ev = (type, x, y) => layer.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, bubbles: true, button: 0, buttons: 1 }));
    layer.setPointerCapture = () => {};
    ev('pointerdown', qr.left - 14, qr.top - 14);
    ev('pointermove', qr.left + qr.width / 2, qr.top + qr.height / 2);
    ev('pointermove', qr.right + 14, qr.bottom + 14);
  },

  async settings() {
    const f = document.createElement('iframe');
    f.src = '../options.html?lang=en';
    f.style.cssText = 'position:absolute;inset:0;width:1280px;height:800px;border:0;background:#131314';
    document.body.append(f);
    await waitFor(f, '.panel-head');
  },

  async marquee() {
    document.body.style.cssText = 'width:1400px;height:560px';
    const p = html(`<div class="promo">
      <div style="position:absolute;left:84px;top:118px">
        <div style="display:flex;align-items:center;gap:22px"><span class="m"></span><span class="name">kode<b>.in</b></span></div>
        <div class="tag" style="margin-top:34px">2FA codes in one click.</div>
        <div class="sub" style="margin-top:14px">Scan from screen · Encrypted · Phishing warning</div>
      </div></div>`);
    p.querySelector('.m').append(logo(86));
    document.body.append(p);
    const f = popupFrame('https://northwind.app/login/2fa');
    f.style.cssText = 'top:40px;right:110px;height:560px';
    await waitFor(f, '.card .code');
  },

  // Project card for hahah.id (1200x640, shown cropped to the middle on small cards).
  async card() {
    document.body.style.cssText = 'width:1200px;height:640px';
    const p = html(`<div class="promo">
      <div style="position:absolute;left:150px;top:200px">
        <div style="display:flex;align-items:center;gap:18px"><span class="m"></span><span class="name" style="font-size:76px">kode<b>.in</b></span></div>
        <div class="tag" style="margin-top:30px;font-size:30px">2FA codes in one click.</div>
      </div></div>`);
    p.querySelector('.m').append(logo(76));
    document.body.append(p);
    const f = popupFrame('https://northwind.app/login/2fa');
    f.style.cssText = 'top:120px;right:110px;height:600px';
    await waitFor(f, '.card .code');
  },

  async promo() {
    document.body.style.cssText = 'width:440px;height:280px';
    const p = html(`<div class="promo" style="display:grid;place-items:center;text-align:center">
      <div><div style="display:flex;align-items:center;justify-content:center;gap:12px"><span class="m"></span>
      <span class="name" style="font-size:46px">kode<b>.in</b></span></div>
      <div class="sub" style="margin-top:14px;font-size:19px;color:#e8eaed">2FA codes in one click</div></div></div>`);
    p.querySelector('.m').append(logo(46));
    document.body.append(p);
  },
};

try {
  await seed();
  await scenes[scene]();
  await document.fonts.ready;
  await sleep(1500); // let dialogs finish their fade-in
  document.title = 'ready';
} catch (e) {
  document.title = `error: ${e.message}`;
  console.error(e);
}
