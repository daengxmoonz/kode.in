// Webcam QR scanner shared by the popup (in its own window) and the settings page.
// Reads plain otpauth:// QRs and Google Authenticator export QRs, including exports split over several QRs.
import { t, errorText } from './i18n.js';
import { h } from './dom.js';
import { toast, avatar } from './ui.js';
import { entriesFromText, migrationInfo } from './otpauth.js';
import { decodeBitmap, loadJsQR } from './qr.js';
import { touch } from './vault.js';

let stopCurrent = () => {};

/** Turn the camera off (safe to call any time). */
export function stopCamera() {
  stopCurrent();
}

/**
 * Show the camera inside `area`. `onAdd(entries)` saves what was found; `onClose()` runs on Cancel.
 * Returns false when the camera could not be opened.
 */
export async function cameraScan(area, { onAdd, onClose }) {
  stopCamera();
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
  } catch (ex) {
    console.warn(ex);
    toast(errorText({ code: 'no-camera' }), { kind: 'error', duration: 4000 });
    return false;
  }
  const jsQR = await loadJsQR();
  const video = h('video', { class: 'cam-video', autoplay: true, muted: true, playsinline: true });
  video.srcObject = stream;
  const found = new Map(); // type:secret -> entry
  const seen = new Set(); // QR texts already read
  const batches = new Map(); // export id -> { size, got: Set }
  const status = h('p', { class: 'small cam-status' }, t('camWaiting'));
  const names = h('ul', { class: 'cam-found' });
  const add = h('button', { class: 'btn primary', type: 'button', disabled: true, onClick: async () => {
    add.disabled = true;
    stopCamera();
    await onAdd([...found.values()]);
  } }, t('camAdd', 0));
  let running = true;
  let timer = 0;
  stopCurrent = () => {
    running = false;
    clearTimeout(timer);
    stream.getTracks().forEach((tr) => tr.stop());
    stopCurrent = () => {};
  };
  area.replaceChildren(h('div', { class: 'cam' }, h('div', { class: 'cam-frame' }, video, h('div', { class: 'cam-guide' })), h('div', { class: 'stack' }, status, names,
    h('div', { class: 'row' }, add, h('button', { class: 'btn ghost', type: 'button', onClick: () => { stopCamera(); onClose(); } }, t('cancel'))))));

  function onText(text) {
    if (seen.has(text)) return;
    let entries;
    try {
      entries = entriesFromText(text);
    } catch {
      return; // some other QR
    }
    seen.add(text);
    const info = migrationInfo(text);
    if (info && info.size > 1) {
      const b = batches.get(info.id) || { size: info.size, got: new Set() };
      b.got.add(info.index);
      batches.set(info.id, b);
    }
    for (const e of entries) {
      const key = `${e.type}:${e.secret}`;
      if (!found.has(key)) {
        found.set(key, e);
        names.append(h('li', {}, avatar(e), h('span', {}, e.issuer || e.account)));
      }
    }
    const open = [...batches.values()].find((b) => b.got.size < b.size);
    status.textContent = open ? t('camBatch', open.got.size, open.size) : t('camFound', found.size);
    status.classList.add('ok');
    add.textContent = t('camAdd', found.size);
    add.disabled = false;
    touch();
  }

  // Chrome's own detector (macOS, ChromeOS) reads dense phone-screen QRs far better than jsQR.
  let detector = null;
  try {
    if ('BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('qr_code')) detector = new BarcodeDetector({ formats: ['qr_code'] });
  } catch { /* fall back to jsQR */ }

  // jsQR: whole frame, then the middle (where the guide box is) at two sizes, one per tick.
  let pass = 0;
  async function readFrame() {
    if (detector) {
      const codes = await detector.detect(video);
      return codes.map((c) => c.rawValue);
    }
    const bmp = await createImageBitmap(video);
    try {
      const side = Math.min(bmp.width, bmp.height) * 0.8;
      const mid = { x: (bmp.width - side) / 2, y: (bmp.height - side) / 2, w: side, h: side };
      const text = [() => decodeBitmap(jsQR, bmp), () => decodeBitmap(jsQR, bmp, mid, [1]), () => decodeBitmap(jsQR, bmp, mid, [1.5])][pass++ % 3]();
      return text ? [text] : [];
    } finally {
      bmp.close();
    }
  }

  async function tick() {
    if (!running) return;
    if (video.readyState >= 2 && video.videoWidth) {
      try {
        for (const text of await readFrame()) onText(text);
      } catch (ex) {
        console.warn(ex); // keep scanning
      }
    }
    if (running) timer = setTimeout(tick, 120);
  }
  tick();
  return true;
}
