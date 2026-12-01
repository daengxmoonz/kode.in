// Injected into the active tab with chrome.scripting.executeScript (only when the user clicks "Fill").
// Must stay self-contained: no imports, no outer variables.
export function fillOtpInPage(code) {
  const HINT = /one.?time|otp|totp|2fa|mfa|two.?factor|authenticat|verif|token|security.?code|passcode|kode|code|pin/i;
  const NEGATIVE = /user|email|login|search|name|phone|captcha|promo|coupon|zip|postal/i;

  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return false;
    const s = getComputedStyle(el);
    return s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.05;
  };
  const usable = (el) => !el.disabled && !el.readOnly && /^(text|tel|number|password|)$/.test(el.type || '') && visible(el);
  const collect = (root, out) => {
    for (const el of root.querySelectorAll('input')) out.push(el);
    for (const node of root.querySelectorAll('*')) if (node.shadowRoot) collect(node.shadowRoot, out);
    return out;
  };
  const setValue = (el, value) => {
    el.focus();
    const desc = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value');
    if (desc && desc.set) desc.set.call(el, value);
    else el.value = value;
    el.dispatchEvent(new InputEvent('input', { bubbles: true, data: value, inputType: 'insertText' }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };

  const inputs = collect(document, []).filter(usable);
  const boxes = inputs.filter((el) => el.maxLength === 1);
  const fillBoxes = () => {
    const group = boxes.slice(0, code.length);
    group.forEach((el, i) => {
      setValue(el, code[i]);
      el.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: code[i] }));
    });
    group[group.length - 1].focus();
    return 'split';
  };
  const hasBoxes = code.length >= 4 && boxes.length >= code.length;
  if (hasBoxes && boxes.includes(document.activeElement)) return fillBoxes();

  let best = null;
  let bestScore = 0;
  for (const el of inputs) {
    if (el.maxLength === 1) continue;
    let score = 0;
    const label = el.labels && el.labels[0] ? el.labels[0].textContent : '';
    const text = [el.name, el.id, el.placeholder, el.getAttribute('aria-label'), el.className, label].join(' ');
    if (el.autocomplete === 'one-time-code') score += 10;
    if (HINT.test(text)) score += 5;
    if (el.inputMode === 'numeric' || el.type === 'tel' || el.type === 'number') score += 2;
    if (el.maxLength === code.length) score += 3;
    if (el === document.activeElement) score += 4;
    if (el.type === 'password') score -= 2;
    if (NEGATIVE.test(`${el.name} ${el.id} ${el.type} ${el.autocomplete}`)) score -= 5;
    if (el.value) score -= 1;
    if (score > bestScore) {
      best = el;
      bestScore = score;
    }
  }
  // Priority: an explicit one-time-code / focused field, then per-digit boxes, then a likely-looking field.
  if (best && bestScore >= 10) {
    setValue(best, code);
    return 'single';
  }
  if (hasBoxes) return fillBoxes();
  if (!best || bestScore < 4) return 'none';
  setValue(best, code);
  return 'single';
}
