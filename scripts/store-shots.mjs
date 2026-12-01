// Renders the Chrome Web Store / README images into store/ with headless Chrome (DevTools protocol, no packages).
// Each scene is dev/store/scene.html?s=<name>: the real popup and options UI with made-up accounts.
// Usage: node scripts/store-shots.mjs            (Node 22+, Chrome or Edge installed, python for the static server)
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync, rmSync, mkdtempSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'store');
mkdirSync(out, { recursive: true });
const PORT = 5179;
const DEBUG = 9333;

const SHOTS = [
  ['codes', '1-codes.png', 1280, 800],
  ['scan', '2-scan.png', 1280, 800],
  ['phish', '3-phishing.png', 1280, 800],
  ['icons', '4-icons.png', 1280, 800],
  ['settings', '5-settings.png', 1280, 800],
  ['marquee', 'marquee-1400x560.png', 1400, 560],
  ['promo', 'promo-440x280.png', 440, 280],
  ['card', 'card-1200x640.png', 1200, 640], // project card on hahah.id
];

const chromePath = [
  `${process.env.ProgramFiles}\\Google\\Chrome\\Application\\chrome.exe`,
  `${process.env['ProgramFiles(x86)']}\\Google\\Chrome\\Application\\chrome.exe`,
  `${process.env['ProgramFiles(x86)']}\\Microsoft\\Edge\\Application\\msedge.exe`,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
].find((p) => p && existsSync(p));
if (!chromePath) throw new Error('Chrome or Edge not found');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const server = spawn('python', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
const profile = mkdtempSync(join(tmpdir(), 'kodein-shots-'));
const chrome = spawn(chromePath, ['--headless=new', `--remote-debugging-port=${DEBUG}`, `--user-data-dir=${profile}`,
  '--hide-scrollbars', '--force-device-scale-factor=1', '--no-first-run', 'about:blank'], { stdio: 'ignore' });

async function cdp() {
  for (let i = 0; i < 50; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${DEBUG}/json/list`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error('Chrome did not start');
}

try {
  const ws = new WebSocket(await cdp());
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  let id = 0;
  const pending = new Map();
  ws.addEventListener('message', (e) => {
    const msg = JSON.parse(e.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    }
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const n = ++id;
    pending.set(n, { resolve, reject });
    ws.send(JSON.stringify({ id: n, method, params }));
  });
  const evaluate = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true })).result.value;

  await send('Page.enable');
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
  for (const [scene, file, width, height] of SHOTS) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    // Fresh storage per scene, so every scene seeds its own accounts.
    await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/dev/store/blank.html` });
    await sleep(300);
    await evaluate('localStorage.clear(); sessionStorage.clear(); 1');
    await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/dev/store/scene.html?s=${scene}` });
    let title = '';
    for (let i = 0; i < 150 && !/^(ready|error)/.test(title); i++) {
      await sleep(200);
      title = (await evaluate('document.title')) || '';
    }
    if (title !== 'ready') throw new Error(`${scene}: ${title || 'timed out'}`);
    const { data } = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width, height, scale: 1 } });
    writeFileSync(join(out, file), Buffer.from(data, 'base64'));
    console.log(`${file.padEnd(22)} ${Math.round(Buffer.from(data, 'base64').length / 1024)} KB`);
  }
  ws.close();
} finally {
  chrome.kill();
  server.kill();
  await sleep(500);
  rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
}
