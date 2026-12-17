// Keeps kino.catalog in step with catalog/catalog.json.gz (see manifest.json's sha256).
import { MANIFEST_URL, K, BATCH, BUDGET_MS, RECHECK_MS } from "./constants.js";

const get = (k) => kino.storage.get(k);
const set = (k, v) => kino.storage.set(k, typeof v === "string" ? v : JSON.stringify(v));
const json = (k) => { try { return JSON.parse(get(k)); } catch { return null; } };
const nativeOn = () => !!kino.catalog && typeof kino.catalog.importFile === "function";

async function remoteManifest() {
  const r = await kino.fetch(MANIFEST_URL, { maxBytes: 20000, timeoutMs: 8000 });
  if (!r.ok) throw new Error(`manifest ${r.status}`);
  const m = r.json();
  if (!m || !m.sha256 || !m.url) throw new Error("manifest sin sha256/url");
  return m;
}

// Kino downloads, checks and writes the whole file in one transaction (Kino 0.9.97+).
async function nativeStep(m, end) {
  let job = json(K.job);
  if (!job || job.sha !== m.sha256) {
    const r = await kino.catalog.importFile({ url: m.url, sha256: m.sha256, gzip: true });
    job = { job: r.job, sha: m.sha256 };
    set(K.job, job);
  }
  for (;;) {
    let st;
    try { st = await kino.catalog.importStatus(job.job); } catch (e) {
      // an expired or unknown job (Kino keeps one 10 min): forget it and start over, next call if no time is left
      kino.storage.remove(K.job);
      if (Date.now() + 3000 > end) return { ready: false, progress: 0 };
      return nativeStep(m, end);
    }
    if (st.state === "done") {
      if (st.result && st.result.summary) set(K.summary, st.result.summary);
      kino.storage.remove(K.job);
      set(K.sha, m.sha256);
      return { ready: true };
    }
    if (st.state === "failed") { kino.storage.remove(K.job); throw new Error(`import ${st.error && st.error.code}`); }
    if (Date.now() + 1500 > end) return { ready: false, progress: 0 };
    await kino.sleep(1000);
  }
}

// Older Kino: download, unzip and upsert in resumable steps; the position lives in storage, so each call picks up where the last stopped.
async function fallbackStep(m, o, end) {
  let part = json(K.part);
  if (!part || part.sha !== m.sha256) {
    await kino.catalog.clear(); // the new catalog replaces the old one, once
    kino.storage.remove(K.sha);
    part = { sha: m.sha256, pos: 0 };
    set(K.part, part);
  }
  const r = await kino.fetch(`${m.url}?sha=${m.sha256.slice(0, 12)}`, { maxBytes: 2000000, timeoutMs: 15000 });
  if (!r.ok || r.truncated) throw new Error("catalog.json.gz no se pudo descargar entero");
  const file = JSON.parse(kino.crypto.gunzip(r.base64(), { inputEncoding: "base64" }));
  const items = file.upsert || [];
  // a cached gz of another build next to this manifest: do not mark it imported, try again later
  if (m.count != null && items.length !== m.count) { throw new Error("catalog.json.gz no coincide con el manifest"); }
  if (Date.now() + 6000 > end) return { ready: false, progress: part.pos / (items.length || 1) };
  const size = Math.min(o.batch || BATCH, BATCH);
  let n = 0;
  while (part.pos < items.length && n < (o.maxBatches || Infinity) && (n === 0 || Date.now() + 2000 < end)) {
    await kino.catalog.upsert(items.slice(part.pos, part.pos + size));
    part.pos = Math.min(part.pos + size, items.length);
    set(K.part, part);
    n++;
  }
  if (part.pos < items.length) return { ready: false, progress: part.pos / items.length };
  if (file.summary) set(K.summary, file.summary);
  kino.storage.remove(K.part);
  set(K.sha, m.sha256);
  return { ready: true };
}

/** -> { ready, progress?, error? }. o = { batch, maxBatches, budgetMs } (tests). */
export async function ensureCatalog(o = {}) {
  const end = Date.now() + (o.budgetMs || BUDGET_MS);
  const have = get(K.sha);
  if (have && Date.now() - Number(get(K.checked) || 0) < RECHECK_MS) return { ready: true };
  let m;
  try { m = await remoteManifest(); } catch (e) { return have ? { ready: true } : { ready: false, progress: 0, error: String(e.message || e) }; }
  set(K.checked, String(Date.now()));
  if (have === m.sha256) return { ready: true };
  try {
    if (nativeOn()) {
      try { return await nativeStep(m, end); } catch (e) { if (!/^import /.test(e.message)) throw e; } // a failed native import: try the plain path
    }
    return await fallbackStep(m, o, end);
  } catch (e) {
    return { ready: false, progress: 0, error: String(e.message || e) };
  }
}

/** Catalog items by id, as their data plus id and title. */
export async function itemsOf(ids) {
  const out = [];
  for (let i = 0; i < ids.length; i += BATCH) {
    for (const it of await kino.catalog.get(ids.slice(i, i + BATCH))) out.push({ ...(it.data || {}), id: it.id, title: it.title });
  }
  return out;
}

export function summary() { return json(K.summary); }
