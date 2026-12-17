// The «Sala» screen: screen / screenEvent, and playerEvent (what keeps «Seguir viendo»).
// The state holds only small things (tab, view, a film id, the decade, the query and up to 48 result ids): «Mi lista» and
// «Seguir viendo» live in kino.storage and the summary comes from catalog.js, so the state stays far under 64 KB.
import { ensureCatalog, itemsOf, summary } from "./catalog.js";
import { K } from "./constants.js";
import { tonight, weekly } from "./picks.js";
import { genreNames } from "./ui/parts.js";
import { salaNodes, DECADES } from "./ui/sala.js";
import { buscarNodes, listaNodes, filmNodes, preparingNodes } from "./ui/pages.js";
import { frame, NAVS } from "./ui/shell.js";

/** storage: lista1 = ids of «Mi lista», newest first; seg1 = [{ id, pos, dur, at }] of films started here, newest first; pin1 = the pin card was answered. */
export const LIST_KEY = "lista1", SEG_KEY = "seg1", PIN_KEY = "pin1";
const LIST_MAX = 1000, SEG_MAX = 12, PAGE = 48, FOUND_MAX = 48;
const ID = /^Q\d{1,12}$/;

const readJson = (k, dflt) => { try { const v = JSON.parse(kino.storage.get(k)); return Array.isArray(v) ? v : dflt; } catch { return dflt; } };
export const readList = () => readJson(LIST_KEY, []).filter((i) => typeof i === "string" && ID.test(i));
export const readSeg = () => readJson(SEG_KEY, []).filter((e) => e && ID.test(e.id) && e.dur > 0);

const ctxOf = ({ device, insets, caps }) => {
  const tv = device === "tv";
  return { tv, immersive: !tv && Array.isArray(caps) && caps.includes("immersive"), top: (insets && insets.top) | 0, bottom: (insets && insets.bottom) | 0 };
};
const ready = () => !!(summary() && kino.storage.get(K.sha));
const byIds = async (ids) => {
  const got = new Map((await itemsOf([...new Set(ids)])).map((d) => [d.id, d]));
  return (list) => list.map((i) => got.get(i)).filter(Boolean);
};

/** The ids of the decade chip [dec]: its own, or «Antes» (before 1900) or «Después» (1960 on). */
const decadeIds = (sum, dec) => (sum.decades || []).filter((d) => (dec === "later" ? Number(d.key) >= 1960 : dec === "early" ? Number(d.key) < 1900 : d.key === dec)).flatMap((d) => d.ids);

export async function screen(ctx) {
  const s = ctx.state && typeof ctx.state === "object" ? ctx.state : {};
  const x = ctxOf(ctx);
  if (!ready()) return frame(x, preparingNodes(s.prep), { prep: true, every: s.prep && s.prep.error ? undefined : { ms: 1000, event: "prep" } });
  const sum = summary();
  const mine = readList();
  const page = { ...x, sum, names: genreNames(sum), mine: new Set(mine) };
  const nav = NAVS.includes(s.nav) ? s.nav : "sala";
  if (s.view === "film" && ID.test(s.id || "")) {
    const [d] = await itemsOf([s.id]);
    if (d) return frame(x, filmNodes(d, page), { film: true, nav });
  }
  if (nav === "buscar") {
    const ids = Array.isArray(s.found) ? s.found.filter((i) => ID.test(i)) : [];
    const pick = await byIds(ids);
    return frame(x, buscarNodes(s, pick(ids)), { nav });
  }
  if (nav === "milista") {
    // pages of 48: a grid card is 6 nodes, so the whole list never goes past Kino's 600
    const last = Math.max(0, Math.ceil(mine.length / PAGE) - 1), lp = Math.min(Math.max(0, s.lp | 0), last);
    const shown = mine.slice(lp * PAGE, lp * PAGE + PAGE);
    const pick = await byIds(shown);
    return frame(x, listaNodes(pick(shown), mine.length, lp * PAGE, lp > 0, lp < last), { nav });
  }
  const dec = DECADES.includes(s.dec) ? s.dec : "1920";
  const heroId = tonight(sum)[0];
  const weekIds = weekly(sum);
  const seg = readSeg().filter((e) => e.pos > 0 && e.pos < e.dur).slice(0, 3);
  const decIds = decadeIds(sum, dec).slice(0, 12);
  const pick = await byIds([...(heroId ? [heroId] : []), ...weekIds, ...seg.map((e) => e.id), ...decIds]);
  let pin = false;
  try { pin = !x.tv && kino.storage.get(PIN_KEY) !== "1"; } catch { pin = false; }
  return frame(x, salaNodes({
    ...page, dec, pin,
    hero: heroId ? pick([heroId])[0] : null,
    week: pick(weekIds),
    cont: seg.map((e) => ({ ...e, d: pick([e.id])[0] })).filter((c) => c.d),
    decade: pick(decIds),
  }), { nav });
}

/** Runs a step of the catalog import; the state's `prep` keeps the progress (the screen's timer asks again until ready). */
async function prepStep(s) {
  const r = await ensureCatalog({ budgetMs: 4000 }); // short: taps wait on it; the `every` tick carries on
  return { state: { ...s, prep: r.ready ? null : { progress: r.progress || 0, error: r.error ? String(r.error).slice(0, 200) : "" } } };
}

async function search(s, q) {
  q = String(q || "").trim().slice(0, 200);
  if (!q) return { state: { ...s, q: "", found: [] } };
  const page = await kino.catalog.search({ q, limit: FOUND_MAX });
  return { state: { ...s, q, found: page.items.map((i) => i.id) } };
}

/** Adds [id] to «Mi lista» (first) or takes it out. */
export function toggleList(id) {
  const list = readList();
  const at = list.indexOf(id);
  if (at >= 0) list.splice(at, 1); else list.unshift(id);
  kino.storage.set(LIST_KEY, JSON.stringify(list.slice(0, LIST_MAX)));
  return at < 0;
}

export async function screenEvent(ev) {
  const s = ev.state && typeof ev.state === "object" ? ev.state : {};
  const name = ev.name;
  const arg = ev.arg != null ? ev.arg : ev.value;
  if (name === "open" || name === "prep") return ready() && name === "prep" ? { state: { ...s, prep: null } } : prepStep(s);
  if (name === "nav") {
    const nav = NAVS.includes(String(arg)) ? String(arg) : "sala";
    return { state: { ...s, nav, view: "main", lp: 0 } };
  }
  if (name === "dec") return { state: { ...s, dec: DECADES.includes(String(arg)) ? String(arg) : "1920" } };
  if (name === "film") return ID.test(String(arg)) ? { state: { ...s, view: "film", id: String(arg) } } : null;
  if (name === "back") return { state: { ...s, view: "main" } };
  if (name === "lista") {
    if (!ID.test(String(arg))) return null;
    toggleList(String(arg));
    return { state: { ...s, rev: ((s.rev | 0) + 1) % 1000 } }; // the list is in storage: a changed state redraws
  }
  if (name === "listaPage") {
    const last = Math.max(0, Math.ceil(readList().length / PAGE) - 1);
    return { state: { ...s, lp: Math.min(last, Math.max(0, (s.lp | 0) + (arg === "prev" ? -1 : 1))) } };
  }
  if (name === "search") {
    const q = ev.value != null ? ev.value : ((ev.values || {}).q != null ? ev.values.q : (s.inputs || {}).q);
    try { return await search(s, q); } catch { return { state: { ...s, q: String(q || ""), found: [] } }; }
  }
  if (name === "pinYes" || name === "pinNo") {
    try { kino.storage.set(PIN_KEY, "1"); } catch { /* asked anyway: the card may show again */ }
    return name === "pinYes" ? { state: { ...s, pinRev: 1 }, go: { addShortcut: true } } : { state: { ...s, pinRev: 1 } };
  }
  return null;
}

/**
 * «Seguir viendo»: Kino tells this plugin's playerEvent where its own films are (ref = the Q-id, positionMs, durationMs);
 * kino.library and tracking only name titles by TMDB/IMDb ids, which these films lack. No event comes when the person just
 * leaves the player, so the place kept is the last start, pause or resume (Kino itself resumes the film where it was).
 */
export async function playerEvent(event, context) {
  const c = context || {}, ref = String(c.ref || "");
  if (!ID.test(ref) || c.headless) return null;
  let seg = readSeg().filter((e) => e.id !== ref);
  if (event && event.type === "ended") {
    // finished: off the shelf
  } else if (event && ["started", "paused", "resumed"].includes(event.type) && c.durationMs > 0) {
    const prev = readSeg().find((e) => e.id === ref);
    const pos = event.type === "started" && !(c.positionMs > 0) && prev ? prev.pos : Math.max(0, c.positionMs | 0); // a start at 0 must not wipe the kept place
    seg = [{ id: ref, pos, dur: c.durationMs | 0, at: Date.now() }, ...seg];
  } else return null;
  kino.storage.set(SEG_KEY, JSON.stringify(seg.slice(0, SEG_MAX)));
  return null;
}
