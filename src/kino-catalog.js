// Kino's own exports over the catalog: home rows, search and "Ver más" pages.
import { ensureCatalog, itemsOf, summary } from "./catalog.js";
import { K } from "./constants.js";

const PAGE = 24;
const en = () => String(kino.lang || "es").slice(0, 2) === "en";
const pick = (o) => (o ? (en() ? o.en || o.es : o.es || o.en) : undefined) || undefined;

/** «Licencia: CC BY 3.0 · Autor» (short), so Kino's own cards credit the film as its licence asks. */
const credit = (d) => (d.lic ? `${en() ? "License" : "Licencia"}: ${d.lic}${d.by ? " · " + String(d.by).slice(0, 80) : ""}` : "");

/** A catalog item (D + id) as a Kino card. `img` is the poster (<= 400 px); `bg` is often small, so backdrop only. */
export function toItem(d) {
  const title = pick(d.t) || d.title || d.id;
  const mins = d.dur ? Math.min(1000, Math.max(1, Math.round(d.dur / 60))) : undefined;
  return {
    id: d.id, ref: d.id, title: String(title).slice(0, 300), kind: "movie",
    year: d.y || undefined, poster: d.img, backdrop: d.bg, overview: [pick(d.desc), credit(d)].filter(Boolean).join("\n") || undefined,
    runtimeMinutes: mins, badges: (d.sub || []).includes("es") ? ["Subs ES"] : undefined,
  };
}

const cards = async (ids) => {
  const byId = new Map((await itemsOf(ids)).map((d) => [d.id, d]));
  return ids.map((i) => byId.get(i)).filter(Boolean).map(toItem);
};

export { dayOf, tonight, isoWeek, weekly } from "./picks.js";
import { tonight, weekly } from "./picks.js";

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
  const span = (ok) => (s.decades || []).filter((d) => ok(Number(d.key))).flatMap((d) => d.ids);
  L["decade:early"] = { title: e ? "Before 1900" : "Antes de 1900", ids: span((k) => k < 1900) };
  L["decade:later"] = { title: e ? "From 1960" : "Después de 1960", ids: span((k) => k >= 1960) };
  for (const g of s.genres || []) L[`genre:${g.key}`] = { title: (e ? g.en : g.es) || g.key, ids: g.ids };
  for (const d of s.directors || []) L[`director:${d.q}`] = { title: d.name, ids: d.ids };
  return L;
}

const HOME_REFS = (s) => ["row:tonight", "row:week", "row:subs", "row:silent", "row:shorts",
  ...top(s.decades, 3).map((d) => `decade:${d.key}`), ...top(s.genres, 3).map((g) => `genre:${g.key}`)];

async function ready() {
  const r = await ensureCatalog({ budgetMs: 12000 });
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
