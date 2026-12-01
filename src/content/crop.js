// Injected only after the user clicks Scan and no QR was found automatically.
// Draws a selection overlay; the page itself is never read.
(() => {
  if (window.__kodeinCrop) return;
  window.__kodeinCrop = true;

  const t = (key, ...subs) => chrome.i18n.getMessage(key, subs.map(String)) || key;
  const host = document.createElement('kodein-crop');
  host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;';
  const root = host.attachShadow({ mode: 'closed' });
  root.innerHTML = `
    <style>
      :host { all: initial; }
      .layer { position: fixed; inset: 0; cursor: crosshair; background: rgba(8, 8, 14, .38); font: 600 13px "Segoe UI", system-ui, sans-serif; }
      .layer.selecting { background: transparent; }
      .box { position: fixed; display: none; border: 2px solid #1a73e8; border-radius: 6px;
             box-shadow: 0 0 0 9999px rgba(8, 8, 14, .45); pointer-events: none; }
      .size { position: absolute; right: -2px; bottom: -26px; padding: 2px 6px; border-radius: 6px;
              background: #1a73e8; color: #fff; font: 600 11px ui-monospace, Consolas, monospace; }
      .hint, .toast { position: fixed; left: 50%; transform: translateX(-50%); display: flex; align-items: center; gap: 8px;
              padding: 9px 14px; border-radius: 12px; background: #15151b; color: #ededf2;
              border: 1px solid rgba(255, 255, 255, .12); box-shadow: 0 10px 30px rgba(0, 0, 0, .45); pointer-events: none; }
      .hint { top: 18px; }
      .toast { bottom: 22px; }
      .dot { width: 8px; height: 8px; border-radius: 50%; background: #1a73e8; }
      .toast.ok .dot { background: #3ddc97; }
      .toast.error .dot { background: #ff5d6e; }
    </style>
    <div class="layer"><div class="box"><span class="size"></span></div><div class="hint"><span class="dot"></span><span></span></div></div>`;
  const layer = root.querySelector('.layer');
  const box = root.querySelector('.box');
  const size = root.querySelector('.size');
  root.querySelector('.hint span:last-child').textContent = t('cropHint');
  document.documentElement.append(host);

  let start = null;
  let rect = null;

  const cleanup = () => {
    removeEventListener('keydown', onKey, true);
    host.remove();
    window.__kodeinCrop = false;
  };

  const onKey = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      cleanup();
    }
  };
  addEventListener('keydown', onKey, true);
  layer.addEventListener('wheel', (e) => e.preventDefault(), { passive: false });
  layer.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    cleanup();
  });

  layer.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    layer.setPointerCapture(e.pointerId);
    start = { x: e.clientX, y: e.clientY };
    layer.classList.add('selecting');
    root.querySelector('.hint').style.display = 'none';
  });

  layer.addEventListener('pointermove', (e) => {
    if (!start) return;
    const x = Math.min(start.x, e.clientX);
    const y = Math.min(start.y, e.clientY);
    rect = { x, y, w: Math.abs(e.clientX - start.x), h: Math.abs(e.clientY - start.y) };
    Object.assign(box.style, { display: 'block', left: `${x}px`, top: `${y}px`, width: `${rect.w}px`, height: `${rect.h}px` });
    size.textContent = `${Math.round(rect.w)} × ${Math.round(rect.h)}`;
  });

  layer.addEventListener('pointerup', async () => {
    if (!start) return;
    start = null;
    if (!rect || rect.w < 12 || rect.h < 12) {
      layer.classList.remove('selecting');
      box.style.display = 'none';
      root.querySelector('.hint').style.display = '';
      rect = null;
      return;
    }
    // Hide the overlay so the fresh screenshot shows the page, not our UI.
    layer.style.display = 'none';
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 40))));
    let res;
    try {
      res = await chrome.runtime.sendMessage({ type: 'crop', rect, viewportWidth: innerWidth });
    } catch {
      res = { status: 'error', error: 'generic' };
    }
    showResult(res);
  });

  function showResult(res) {
    let text;
    let kind = 'ok';
    if (res?.status === 'done' && res.added.length === 1) text = t('addedOne', res.added[0].issuer || res.added[0].account);
    else if (res?.status === 'done' && res.added.length > 1) text = t('addedMany', res.added.length);
    else if (res?.status === 'done' && res.duplicates.length) {
      text = t('duplicate', res.duplicates[0].issuer || res.duplicates[0].account);
      kind = 'error';
    } else {
      const code = String(res?.error || 'generic').replace(/[^a-zA-Z0-9_]/g, '_');
      text = chrome.i18n.getMessage(`err_${code}`) || t('err_generic');
      kind = 'error';
    }
    const toast = document.createElement('div');
    toast.className = `toast ${kind}`;
    const dot = document.createElement('span');
    dot.className = 'dot';
    const label = document.createElement('span');
    label.textContent = text;
    toast.append(dot, label);
    root.append(toast);
    host.style.pointerEvents = 'none';
    setTimeout(cleanup, 2600);
  }
})();
