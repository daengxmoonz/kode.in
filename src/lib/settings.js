// Non-secret preferences, stored in plain chrome.storage.local.
export const DEFAULT_SETTINGS = {
  theme: 'system', // 'system' | 'light' | 'dark'
  autoLockMin: 15, // 0 = only when the browser closes
  clipboardClearSec: 30, // 0 = never
  blurLabels: false,
  showNext: true,
  lastBackupAt: 0,
  backupSnoozeUntil: 0,
};

export async function getSettings() {
  const { settings } = await chrome.storage.local.get('settings');
  return { ...DEFAULT_SETTINGS, ...(settings || {}) };
}

export async function updateSettings(patch) {
  const next = { ...(await getSettings()), ...patch };
  await chrome.storage.local.set({ settings: next });
  return next;
}
