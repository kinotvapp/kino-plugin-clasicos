// Kino Clásicos: core (catalog sync + resolve). Home, search, browse and the screen come in later tasks.
import { COMMONS_API } from "./constants.js";
import { pickStreams } from "./streams.js";
import { itemsOf } from "./catalog.js";

export { ensureCatalog, itemsOf, summary } from "./catalog.js";

/** Subtitle tracks from Commons TimedText, es first. */
export function subtitlesOf(d) {
  const langs = [...(d.sub || [])].sort((a, b) => (b === "es") - (a === "es"));
  return langs.map((lang) => ({ lang, format: "vtt", url: `${COMMONS_API}?action=timedtext&title=${encodeURIComponent(`File:${d.f}`)}&lang=${encodeURIComponent(lang)}&trackformat=vtt` }));
}

async function derivativesOf(file) {
  const r = await kino.fetch(`${COMMONS_API}?action=query&format=json&formatversion=2&prop=videoinfo&viprop=derivatives%7Curl%7Cmime%7Cdimensions&titles=${encodeURIComponent(`File:${file}`)}`, { timeoutMs: 15000 });
  if (!r.ok) throw new Error(`Commons ${r.status}`);
  const vi = ((r.json().query || {}).pages || [])[0];
  const info = vi && vi.videoinfo && vi.videoinfo[0];
  if (!info) throw new Error("El archivo ya no está en Commons");
  // the original has no transcodekey: it is the file itself
  return { ds: info.derivatives || [], orig: { url: info.url, mime: info.mime, width: info.width, height: info.height }, duration: info.duration };
}

/** One url + `alternatives` (best first, Kino falls through them by itself): 1080p, 480p, 360p mov, the original. */
export async function resolve(ref) {
  const [d] = await itemsOf([String(ref)]);
  if (!d || !d.f) throw new Error("Película no encontrada en el catálogo");
  const { ds, orig, duration } = await derivativesOf(d.f);
  const s = pickStreams(ds, orig);
  const copies = [["1080p", s.p1080], ["480p", s.p480], ["360p", s.p360mov], ["Original", s.orig]].filter(([, v]) => v && v.url);
  if (!copies.length) throw new Error("Esta película no tiene copias reproducibles");
  const mk = ([label, v]) => ({ url: v.url, mime: String(v.mime || "").split(";")[0].trim(), label });
  const [first, ...rest] = copies.map(mk);
  const secs = d.dur || duration;
  return { ...first, ...(rest.length ? { alternatives: rest } : {}), subtitles: subtitlesOf(d), ...(secs ? { durationMs: Math.round(secs * 1000) } : {}) };
}

// Placeholders so the manifest's capabilities validate; Task 3 (home/search/browse) and Task 4 (screen) replace them.
export async function home() { return []; }
export async function search() { return []; }
export async function browse() { return { items: [] }; }
export async function screen() { return { state: {} }; }
export async function screenEvent() { return { state: {} }; }
