// Offscreen document whose only job is clearing the clipboard after a copied code times out.
let timer = 0;

function clearClipboard() {
  const buf = document.getElementById('buf');
  const onCopy = (e) => {
    e.clipboardData.setData('text/plain', '');
    e.preventDefault();
  };
  document.addEventListener('copy', onCopy, { once: true });
  buf.value = ' ';
  buf.select();
  document.execCommand('copy');
  document.removeEventListener('copy', onCopy);
  chrome.runtime.sendMessage({ type: 'offscreen-done' });
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type !== 'offscreen-clear') return false;
  clearTimeout(timer);
  timer = setTimeout(clearClipboard, msg.delayMs);
  return false;
});
