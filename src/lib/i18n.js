// chrome.i18n wrapper: follows the browser language (Indonesian or English).
export function t(key, ...subs) {
  try {
    const msg = chrome.i18n.getMessage(key, subs.map(String));
    if (msg) return msg;
  } catch {
    // not in an extension context
  }
  return key;
}

/** Map a thrown error to a user-facing message. */
export function errorText(err) {
  const code = err?.code || err?.message || String(err);
  const msg = t(`err_${code.replace(/[^a-zA-Z0-9_]/g, '_')}`);
  return msg.startsWith('err_') ? t('err_generic') : msg;
}
