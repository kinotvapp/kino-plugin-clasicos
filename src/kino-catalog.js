// Kino's own exports over the catalog: home rows, search and "Ver más" pages.
import { ensureCatalog, itemsOf, summary } from "./catalog.js";
import { K } from "./constants.js";

const PAGE = 24;
const DAY = 86400000;
const en = () => String(kino.lang || "es").slice(0, 2) === "en";
const pick = (o) => (o ? (en() ? o.en || o.es : o.es || o.en) : undefined) || undefined;

/** A catalog item (D + id) as a Kino card. `img` is the poster (<= 400 px); `bg` is often small, so backdrop only. */
export function toItem(d) {
  const title = pick(d.t) || d.title || d.id;
  const mins = d.dur ? Math.min(1000, Math.max(1, Math.round(d.dur / 60))) : undefined;
  return {
    id: d.id, ref: d.id, title: String(title).slice(0, 300), kind: "movie",
    year: d.y || undefined, poster: d.img, backdrop: d.bg, overview: pick(d.desc),
    runtimeMinutes: mins, badges: (d.sub || []).includes("es") ? ["Subs ES"] : undefined,
  };
}

const cards = async (ids) => {
  const byId = new Map((await itemsOf(ids)).map((d) => [d.id, d]));
  return ids.map((i) => byId.get(i)).filter(Boolean).map(toItem);
};

/** Day number since the epoch, UTC (Kino gives no time zone to home). */
export const dayOf = (date) => Math.floor(date.getTime() / DAY);

/** Today's featured film first, then the following ones, wrapping around. */
export function tonight(s, date = new Date()) {
  const f = s.featured || [];
  if (!f.length) return [];
  const at = dayOf(date) % f.length;
  return [...f.slice(at), ...f.slice(0, at)];
}

/** ISO 8601 week as year*100+week (the Thursday decides the year). */
export function isoWeek(date) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const n = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - n + 3);
  const w = 1 + Math.round((d - Date.UTC(d.getUTCFullYear(), 0, 4)) / (7 * DAY) + (((new Date(Date.UTC(d.getUTCFullYear(), 0, 4)).getUTCDay() + 6) % 7) - 3) / 7);
  return d.getUTCFullYear() * 100 + w;
}

/** The week's three: 2 features and 1 short, seeded by the ISO week. */
export function weekly(s, date = new Date()) {
  const seed = isoWeek(date), f = s.featured || [], sh = s.shorts || [], out = [];
  if (f.length) {
    const i = (seed * 7919) % f.length;
    out.push(f[i]);
    if (f.length > 1) out.push(f[(i + 1 + ((seed * 104729) % (f.length - 1))) % f.length]);
  }
  if (sh.length) out.push(sh[(seed * 31) % sh.length]);
  return out;
}

const top = (list, n) => [...(list || [])].sort((a, b) => b.count - a.count).slice(0, n);

/** Every browsable list as ref -> { title, ids }. */
function lists(s, date) {
  const e = en(), L = {};
  L["row:tonight"] = { title: e ? "Tonight's feature" : "Función de esta noche", ids: tonight(s, date).slice(0, 10) };
  L["row:week"] = { title: e ? "This week's lineup" : "Cartelera de la semana", ids: weekly(s, date) };
  L["row:subs"] = { title: e ? "With Spanish subtitles" : "Con subtítulos en español", ids: s.subsEs || [] };
  L["row:silent"] = { title: e ? "Silent cinema" : "Cine mudo", ids: s.silent || [] };
  L["row:shorts"] = { title: e ? "Shorts" : "Cortos", ids: s.shorts || [] };
  for (const d of s.decades || []) L[`decade:${d.key}`] = { title: e ? `${d.key}s` : `Años ${d.key}`, ids: d.ids };
  for (const g of s.genres || []) L[`genre:${g.key}`] = { title: (e ? g.en : g.es) || g.key, ids: g.ids };
  for (const d of s.directors || []) L[`director:${d.q}`] = { title: d.name, ids: d.ids };
  return L;
}

const HOME_REFS = (s) => ["row:tonight", "row:week", "row:subs", "row:silent", "row:shorts",
  ...top(s.decades, 3).map((d) => `decade:${d.key}`), ...top(s.genres, 3).map((g) => `genre:${g.key}`)];

async function ready() {
  const r = await ensureCatalog();
  return r.ready && summary();
}

// search (15 s) and browse must not sync: only look at what home already imported.
const stored = () => (kino.storage.get(K.sha) ? summary() : null);

export async function home(date = new Date()) {
  const preparing = [{ id: "preparing", title: en() ? "Preparing the catalog…" : "Preparando el catálogo…", items: [] }];
  try {
    const s = await ready();
    if (!s) return preparing;
    const L = lists(s, date), out = [];
    for (const ref of HOME_REFS(s)) {
      const l = L[ref];
      if (!l || !l.ids.length) continue;
      // the week row is 3 cards: no ref, so no "Ver más" that would repeat it
      out.push({ id: ref, title: l.title, ...(ref === "row:week" ? {} : { ref }), items: await cards(l.ids.slice(0, ref === "row:tonight" ? 10 : 20)) });
    }
    return out;
  } catch (e) {
    if (typeof kino.log === "function") kino.log("home failed", String((e && e.message) || e));
    return preparing;
  }
}

export async function browse(ref, cursor, date = new Date()) {
  await null; // the checks below may throw: never before the first await
  const s = stored();
  if (!s) throw kino.error("unavailable", "el catálogo se está preparando");
  const l = lists(s, date)[ref];
  if (!l) throw kino.error("not_found", "esa fila ya no existe");
  const at = cursor ? Number(cursor) : 0;
  if (!Number.isInteger(at) || at < 0) throw kino.error("not_found", "página inválida");
  const ids = ref === "row:tonight" ? tonight(s, date) : l.ids;
  const end = at + PAGE;
  return { items: await cards(ids.slice(at, end)), next: end < ids.length ? String(end) : undefined };
}

export async function search(query) {
  const q = String((query && query.q) || "").trim();
  const at = query && query.cursor ? Number(query.cursor) : 0;
  if (!q || !Number.isInteger(at) || at < 0) return [];
  try {
    if (!stored()) return [];
    const page = await kino.catalog.search({ q, limit: PAGE, offset: at, order: "title" });
    const items = page.items.map((it) => toItem({ ...(it.data || {}), id: it.id, title: it.title }));
    return { items, next: at + page.items.length < page.total ? String(at + page.items.length) : undefined };
  } catch (e) {
    return [];
  }
}
