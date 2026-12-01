// Service worker: auto-lock, screen scan (capture -> decode -> crop fallback), clipboard clearing.
import jsQR from '../vendor/jsqr.mjs';
import { decodeBlob } from './lib/qr.js';
import * as vault from './lib/vault.js';
import { entriesFromText, mergeEntries } from './lib/otpauth.js';
import { registrableDomain } from './lib/domains.js';

const EXT_ORIGIN = chrome.runtime.getURL('');

// ---------------------------------------------------------------- auto-lock

function ensureAlarm() {
  chrome.alarms.get('autolock', (a) => {
    if (!a) chrome.alarms.create('autolock', { periodInMinutes: 1 });
  });
}
chrome.runtime.onInstalled.addListener(ensureAlarm);
chrome.runtime.onStartup.addListener(ensureAlarm);
chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === 'autolock') vault.isUnlocked();
});

// ---------------------------------------------------------------- scanning

function fail(code) {
  return Object.assign(new Error(code), { code });
}

async function capture(windowId) {
  try {
    return await chrome.tabs.captureVisibleTab(windowId, { format: 'png' });
  } catch {
    throw fail('cannot-capture');
  }
}

async function decodeCapture(dataUrl, rect) {
  const blob = await (await fetch(dataUrl)).blob();
  return decodeBlob(jsQR, blob, rect);
}

async function tabHost(tabId) {
  try {
    const tab = await chrome.tabs.get(tabId);
    const u = new URL(tab.url);
    return /^https?:$/.test(u.protocol) ? u.hostname : '';
  } catch {
    return '';
  }
}

const brief = (e) => ({ issuer: e.issuer, account: e.account });

async function addFromText(text, host) {
  if (!(await vault.isUnlocked())) throw fail('locked');
  const incoming = entriesFromText(text);
  // A QR shown on a site's own 2FA settings page tells us which domain the account belongs to.
  for (const e of incoming) if (!e.domain && host) e.domain = registrableDomain(host);
  const r = await vault.updateData((d) => {
    const m = mergeEntries(d.entries, incoming);
    d.entries = m.list;
    return m;
  });
  await vault.touch();
  return { status: 'done', added: r.added.map(brief), duplicates: r.duplicates.map(brief) };
}

async function scanTab({ tabId, windowId }) {
  if (!(await vault.isUnlocked())) throw fail('locked');
  const shot = await capture(windowId);
  const text = await decodeCapture(shot);
  if (text) return addFromText(text, await tabHost(tabId));
  // Nothing found automatically: let the user draw a box around the QR.
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: ['src/content/crop.js'] });
  } catch {
    throw fail('cannot-capture');
  }
  return { status: 'cropping' };
}

async function scanRegion(tab, { rect, viewportWidth }) {
  const shot = await capture(tab.windowId);
  const blob = await (await fetch(shot)).blob();
  const bitmap = await createImageBitmap(blob);
  const scale = bitmap.width / (viewportWidth || bitmap.width);
  bitmap.close();
  const scaled = { x: rect.x * scale, y: rect.y * scale, w: rect.w * scale, h: rect.h * scale };
  const text = await decodeBlob(jsQR, blob, scaled);
  if (!text) throw fail('no-qr');
  return addFromText(text, await tabHost(tab.id));
}

// ---------------------------------------------------------------- clipboard

let offscreenReady = null;
async function ensureOffscreen() {
  if (await chrome.offscreen.hasDocument?.()) return;
  offscreenReady ||= chrome.offscreen.createDocument({
    url: 'src/offscreen/offscreen.html',
    reasons: ['CLIPBOARD'],
    justification: 'Clear a copied 2FA code from the clipboard after a short delay.',
  }).finally(() => {
    offscreenReady = null;
  });
  await offscreenReady;
}

async function scheduleClipboardClear(delaySec) {
  await ensureOffscreen();
  await chrome.runtime.sendMessage({ type: 'offscreen-clear', delayMs: Math.max(5, Math.min(300, delaySec)) * 1000 });
}

// ---------------------------------------------------------------- messages

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id) return false;
  const fromExtensionPage = sender.url?.startsWith(EXT_ORIGIN) && !sender.tab?.url?.startsWith('http');
  let job;
  if (msg?.type === 'scan' && fromExtensionPage) job = scanTab(msg);
  else if (msg?.type === 'crop' && sender.tab?.id) job = scanRegion(sender.tab, msg);
  else if (msg?.type === 'clipboard-clear' && fromExtensionPage) job = scheduleClipboardClear(msg.delaySec).then(() => ({ status: 'ok' }));
  else if (msg?.type === 'offscreen-done' && fromExtensionPage) job = chrome.offscreen.closeDocument().catch(() => {}).then(() => ({ status: 'ok' }));
  else return false;
  job.then(sendResponse, (err) => sendResponse({ status: 'error', error: err?.code || 'generic' }));
  return true;
});
