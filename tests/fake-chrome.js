// Minimal in-memory chrome.storage for Node tests.
function area() {
  let store = {};
  return {
    async get(keys) {
      if (keys == null) return { ...store };
      const list = typeof keys === 'string' ? [keys] : Array.isArray(keys) ? keys : Object.keys(keys);
      const out = {};
      for (const k of list) if (k in store) out[k] = structuredClone(store[k]);
      return out;
    },
    async set(obj) {
      for (const [k, v] of Object.entries(obj)) store[k] = structuredClone(v);
    },
    async remove(keys) {
      for (const k of [].concat(keys)) delete store[k];
    },
    async clear() {
      store = {};
    },
  };
}

export function installFakeChrome() {
  globalThis.chrome = { storage: { local: area(), session: area() } };
  return globalThis.chrome;
}
