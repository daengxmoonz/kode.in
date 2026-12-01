// Test page: demo QR codes (fake accounts) and OTP forms that check the filled code.
import qrcode from '../vendor/qrcode.mjs';
import { generate, prettyCode } from '../src/lib/otp.js';
import { normalizeEntry, buildOtpauth } from '../src/lib/otpauth.js';
import { base32Decode } from '../src/lib/base32.js';

const DEMO = {
  local: normalizeEntry({ issuer: 'Demo Lokal', account: 'tester@kode.in', secret: 'KVKFKRCPNZQUYMLXOVYDSQKJKZDTSRLD', domain: '' }),
  google: normalizeEntry({ issuer: 'Google', account: 'demo.palsu@gmail.com', secret: 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP' }),
  tiny: normalizeEntry({ issuer: 'QR Kecil', account: 'crop@kode.in', secret: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', domain: '' }),
  migA: normalizeEntry({ issuer: 'GitHub', account: 'demo-ga', secret: 'MFRGGZDFMZTWQ2LKNNWG23TPOBYXE43U' }),
  migB: normalizeEntry({ issuer: 'Discord', account: 'demo-ga', secret: 'ONSWG4TFOQYTEMZUGU3DOOBZGAYTEMZU' }),
};

function drawQr(text, cell = 6) {
  const q = qrcode(0, 'M');
  q.addData(text);
  q.make();
  const n = q.getModuleCount();
  const quiet = 4;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = (n + quiet * 2) * cell;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#000';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) ctx.fillRect((c + quiet) * cell, (r + quiet) * cell, cell, cell);
  return canvas;
}

// Minimal protobuf writer for the Google Authenticator export format.
function migrationUri(entries) {
  const enc = new TextEncoder();
  const bytes = (field, data) => [field * 8 + 2, data.length, ...data];
  const varint = (field, v) => [field * 8, v];
  const payload = [];
  for (const e of entries) {
    const p = [...bytes(1, base32Decode(e.secret)), ...bytes(2, enc.encode(`${e.issuer}:${e.account}`)), ...bytes(3, enc.encode(e.issuer)), ...varint(4, 1), ...varint(5, 1), ...varint(6, 2)];
    payload.push(...bytes(1, p));
  }
  payload.push(...varint(2, 1), ...varint(3, 1), ...varint(4, 0));
  const b64 = btoa(String.fromCharCode(...payload));
  return `otpauth-migration://offline?data=${encodeURIComponent(b64)}`;
}

const cards = [
  { step: 1, title: 'Scan otomatis', text: 'Klik tombol Scan di kode.in. QR ini harus langsung terbaca. Domain akun akan diisi otomatis dengan "localhost".', uri: buildOtpauth(DEMO.local), entries: [DEMO.local] },
  { step: 2, title: 'Peringatan phishing', text: 'Akun ini untuk google.com. Setelah ditambahkan, coba "Isi" di halaman ini: harus muncul peringatan karena kamu ada di localhost.', uri: buildOtpauth(DEMO.google), entries: [DEMO.google] },
  { step: 3, title: 'Ekspor Google Authenticator', text: 'Satu QR berisi 2 akun (GitHub + Discord), format otpauth-migration.', uri: migrationUri([DEMO.migA, DEMO.migB]), entries: [DEMO.migA, DEMO.migB] },
  { step: 5, title: 'QR kecil / mode crop', text: 'QR kecil di antara elemen lain. Kalau scan otomatis tidak menemukannya, kode.in membuka mode crop: seret kotak mengelilingi QR.', uri: buildOtpauth(DEMO.tiny), entries: [DEMO.tiny], cell: 3, tiny: true },
];

// Show one QR at a time so a scan can only pick the intended one.
const grid = document.getElementById('qrs');
const tabs = document.createElement('div');
tabs.className = 'tabs';
grid.before(tabs);
const nowEls = [];
const cardEls = [];
const show = (i) => {
  cardEls.forEach((el, j) => { el.hidden = i !== j; });
  [...tabs.children].forEach((b, j) => b.classList.toggle('on', i === j));
};
cards.forEach((c, i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = `${c.step}. ${c.title}`;
  b.addEventListener('click', () => show(i));
  tabs.append(b);
});
for (const c of cards) {
  const now = document.createElement('div');
  now.className = 'now';
  nowEls.push([now, c.entries]);
  const card = document.createElement('div');
  card.className = `card ${c.tiny ? 'tiny' : ''}`;
  const h = document.createElement('h2');
  h.innerHTML = `<span class="step">${c.step}</span>`;
  h.append(c.title);
  const p = document.createElement('p');
  p.textContent = c.text;
  const noise = document.createElement('div');
  noise.className = 'noise';
  for (let i = 0; i < 14; i++) {
    const s = document.createElement('span');
    s.style.width = `${20 + ((i * 37) % 60)}px`;
    noise.append(s);
  }
  card.append(h, p, drawQr(c.uri, c.cell), now);
  if (c.tiny) card.append(noise);
  grid.append(card);
  cardEls.push(card);
}
show(0);

async function tick() {
  for (const [el, entries] of nowEls) {
    const parts = await Promise.all(entries.map(async (e) => `${e.issuer}: ${prettyCode((await generate(e)).code)}`));
    el.textContent = `Kode benar sekarang → ${parts.join(' · ')}`;
  }
}
tick();
setInterval(tick, 1000);

// OTP forms: accept the current code of any demo account.
async function validCodes() {
  const all = Object.values(DEMO);
  return new Set((await Promise.all(all.map((e) => generate(e)))).flatMap((r) => [r.code, r.next]));
}

const boxes = document.querySelector('.boxes');
for (let i = 0; i < 6; i++) {
  const b = document.createElement('input');
  b.maxLength = 1;
  b.inputMode = 'numeric';
  b.addEventListener('input', () => b.value && b.nextElementSibling?.focus());
  boxes.append(b);
}

for (const id of ['single', 'split']) {
  const form = document.getElementById(id);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = id === 'single' ? form.otp.value.trim() : [...boxes.children].map((b) => b.value).join('');
    const ok = (await validCodes()).has(code);
    const out = form.querySelector('.result');
    out.className = `result ${ok ? 'ok' : 'bad'}`;
    out.textContent = ok ? `✓ Kode ${code} benar` : `✗ Kode "${code}" salah`;
  });
}
