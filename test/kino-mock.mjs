// A small stand-in for the `kino` global: in-memory storage and catalog, a fetch table, gunzip from node.
import { gunzipSync } from "node:zlib";

export function mockKino({ routes = {}, native = false, nativeStatus = null } = {}) {
  const store = new Map(), cat = new Map(), calls = { fetch: [], fetchOpts: [], upsert: [], clear: 0, importFile: 0 };
  const res = (v) => ({ ok: true, status: 200, truncated: false, json: () => v, text: () => JSON.stringify(v), base64: () => v.toString("base64") });
  const kino = {
    lang: "es", device: "phone",
    sleep: async () => {},
    error: (code, message) => Object.assign(new Error(message), { code }),
    storage: { get: (k) => (store.has(k) ? store.get(k) : null), set: (k, v) => { store.set(k, v); }, remove: (k) => { store.delete(k); } },
    fetch: async (url, opts) => {
      calls.fetch.push(url); calls.fetchOpts.push(opts);
      const hit = Object.keys(routes).find((p) => url.startsWith(p));
      if (!hit) return { ok: false, status: 404, json: () => ({}), text: () => "", base64: () => "" };
      const v = typeof routes[hit] === "function" ? routes[hit](url) : routes[hit];
      return res(v);
    },
    crypto: { gunzip: (data) => gunzipSync(Buffer.from(data, "base64")).toString("utf8") },
    catalog: {
      upsert: async (items) => { calls.upsert.push(items.length); items.forEach((i) => cat.set(i.id, { id: i.id, title: i.title, sort: i.sort || 0, data: i.data || null })); return { count: items.length }; },
      get: async (ids) => ids.map((i) => cat.get(i)).filter(Boolean),
      clear: async () => { calls.clear++; cat.clear(); },
      count: async () => cat.size,
      // every word somewhere in the title, ignoring case and accents (as Kino's)
      search: async ({ q = "", limit = 50, offset = 0 } = {}) => {
        const fold = (t) => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
        const words = fold(q).split(/\s+/).filter(Boolean);
        const hits = [...cat.values()].filter((i) => words.every((w) => fold(i.title).includes(w)));
        hits.sort((a, b) => a.title.localeCompare(b.title));
        return { items: hits.slice(offset, offset + limit), total: hits.length };
      },
    },
  };
  if (native) {
    kino.catalog.importFile = async ({ url, sha256 }) => {
      calls.importFile++;
      const file = JSON.parse(gunzipSync(routes[url]).toString());
      file.upsert.forEach((i) => cat.set(i.id, { id: i.id, title: i.title, sort: i.sort, data: i.data }));
      kino.catalog._summary = file.summary;
      return { job: "j" + calls.importFile };
    };
    kino.catalog.importStatus = async () => nativeStatus || { state: "done", result: { upserted: cat.size, removed: 0, summary: kino.catalog._summary } };
  }
  globalThis.kino = kino;
  return { kino, store, cat, calls };
}
