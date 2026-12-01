// Dev-only: lets the popup / options pages render in a normal browser tab for design work.
// Never shipped (dev/ is excluded from the package).
(() => {
  if (globalThis.chrome?.storage) return;
  const lang = new URLSearchParams(location.search).get('lang') || 'id';
  const xhr = new XMLHttpRequest();
  xhr.open('GET', `${location.origin}/_locales/${lang}/messages.json`, false);
  xhr.send();
  const messages = JSON.parse(xhr.responseText);

  const listeners = [];
  const area = (backing, name) => ({
    async get(keys) {
      const all = JSON.parse(backing.getItem(`kodein-${name}`) || '{}');
      if (keys == null) return all;
      const out = {};
      for (const k of [].concat(keys)) if (k in all) out[k] = all[k];
      return out;
    },
    async set(obj) {
      const all = JSON.parse(backing.getItem(`kodein-${name}`) || '{}');
      const changes = {};
      for (const [k, v] of Object.entries(obj)) {
        changes[k] = { oldValue: all[k], newValue: v };
        all[k] = v;
      }
      backing.setItem(`kodein-${name}`, JSON.stringify(all));
      listeners.forEach((l) => l(changes, name));
    },
    async remove(keys) {
      const all = JSON.parse(backing.getItem(`kodein-${name}`) || '{}');
      const changes = {};
      for (const k of [].concat(keys)) {
        changes[k] = { oldValue: all[k] };
        delete all[k];
      }
      backing.setItem(`kodein-${name}`, JSON.stringify(all));
      listeners.forEach((l) => l(changes, name));
    },
    async clear() {
      backing.removeItem(`kodein-${name}`);
    },
  });

  globalThis.chrome = {
    storage: { local: area(localStorage, 'local'), session: area(sessionStorage, 'session'), onChanged: { addListener: (l) => listeners.push(l) } },
    i18n: {
      getUILanguage: () => lang,
      getMessage: (key, subs = []) => {
        let m = messages[key]?.message;
        if (m == null) return '';
        [].concat(subs).forEach((s, i) => { m = m.replaceAll(`$${i + 1}`, s); });
        return m;
      },
    },
    runtime: {
      id: 'dev',
      getURL: (p) => `${location.origin}/${p}`,
      openOptionsPage: () => window.open('/dev/options.html', '_blank'),
      sendMessage: async (msg) => (msg.type === 'scan' ? { status: 'error', error: 'cannot-capture' } : { status: 'ok' }),
      onMessage: { addListener() {} },
    },
    tabs: {
      query: async () => [{ id: 1, windowId: 1, url: new URLSearchParams(location.search).get('tab') || 'https://accounts.google.com/signin/challenge' }],
      create: async ({ url }) => window.open(url, '_blank'),
    },
    scripting: { executeScript: async () => [{ result: 'single' }] },
    windows: { create: async () => {} },
  };
})();
