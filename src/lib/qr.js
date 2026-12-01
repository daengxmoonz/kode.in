// QR decoding on top of jsQR. The caller passes the jsQR function so the service worker
// can import it statically (dynamic import() is not allowed there) while pages load it lazily.

function readRegion(bitmap, sx, sy, sw, sh, scale) {
  const w = Math.max(1, Math.round(sw * scale));
  const hgt = Math.max(1, Math.round(sh * scale));
  const canvas = new OffscreenCanvas(w, hgt);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = scale < 1;
  ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, w, hgt);
  return ctx.getImageData(0, 0, w, hgt);
}

/**
 * Decode a QR inside bitmap (optionally inside rect {x,y,w,h} in bitmap pixels). Returns text or null.
 * `only` forces a list of scales instead of the automatic ones.
 */
export function decodeBitmap(jsQR, bitmap, rect, only) {
  const sx = Math.max(0, Math.round(rect?.x || 0));
  const sy = Math.max(0, Math.round(rect?.y || 0));
  const sw = Math.min(bitmap.width - sx, Math.round(rect?.w || bitmap.width));
  const sh = Math.min(bitmap.height - sy, Math.round(rect?.h || bitmap.height));
  if (sw < 8 || sh < 8) return null;
  const side = Math.max(sw, sh);
  const scales = only ? [...only] : [1];
  if (!only && side > 1400) scales.push(1400 / side, 900 / side);
  if (!only && side < 320) scales.push(2.5);
  for (const scale of scales) {
    const img = readRegion(bitmap, sx, sy, sw, sh, scale);
    const res = jsQR(img.data, img.width, img.height, { inversionAttempts: 'attemptBoth' });
    if (res?.data) return res.data;
  }
  return null;
}

export async function decodeBlob(jsQR, blob, rect) {
  const bitmap = await createImageBitmap(blob);
  try {
    return decodeBitmap(jsQR, bitmap, rect);
  } finally {
    bitmap.close();
  }
}

let lazy;
export function loadJsQR() {
  lazy ||= import('../../vendor/jsqr.mjs').then((m) => m.default);
  return lazy;
}
