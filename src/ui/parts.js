// Small pieces every part of the «Sala» screen uses: texts in both languages, our pictures, a film's lines.
import { SCRIM_DOWN } from "../art.js";

export const SCALE = [0, 4, 8, 12, 16, 24, 32, 48];
/** The smallest spacing of Kino's scale that is at least n (the largest when none is). */
export const upScale = (n) => SCALE.find((v) => v >= n) ?? SCALE[SCALE.length - 1];
export const FILL = { top: 0, left: 0, right: 0, bottom: 0 };

export const txt = (key, es, en, extra) => ({ type: "Text", key, text: es, textEn: en == null ? es : en, ...extra });
/** One of our own pictures (src/icons.js) at [size] dp. */
export const pic = (key, data, size, alt, altEn) => ({ type: "Image", key, url: data, width: size, height: size, aspect: "1:1", fit: "contain", alt, altEn });
export const head = (key, es, en, link) => ({
  type: "Row", key, crossAxisAlignment: "center", padding: { x: 16, top: 24, bottom: 12 }, children: [
    txt(key + "-t", es, en, { style: "h3", bold: true, flex: 1 }),
    ...(link ? [{ type: "TextButton", key: key + "-l", labelText: "Ver todo", labelTextEn: "See all", onPressed: link }] : []),
  ],
});

export const titleEs = (d) => (d.t && (d.t.es || d.t.en)) || d.title || d.id;
export const titleEn = (d) => (d.t && (d.t.en || d.t.es)) || d.title || d.id;
/** "1 h 34 min", "13 min" ("" without a duration). */
export const dur = (secs) => {
  const m = Math.round((secs || 0) / 60);
  if (!m) return "";
  return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min` : `${m} min`;
};
export const licence = (lic) => (/^public domain$/i.test(lic || "") ? ["Dominio público", "Public domain"] : [lic || "", lic || ""]);
/** "1.241" in Spanish, "1,241" in English. */
export const count = (n, sep) => String(n | 0).replace(/\B(?=(\d{3})+(?!\d))/g, sep);

/** Genre names by key, from the summary. */
export const genreNames = (sum) => Object.fromEntries(((sum && sum.genres) || []).map((g) => [g.key, [g.es, g.en || g.es]]));

/** The design's line under a title: "1922 · F. W. Murnau · Terror · Muda · 1 h 34 min", in both languages. */
export function metaLine(d, names, { silent = true } = {}) {
  const g = (d.g || []).map((k) => names[k]).find(Boolean);
  const bits = (en) => [d.y, d.d && d.d[0], g && g[en ? 1 : 0], silent && d.sil ? (en ? "Silent" : "Muda") : "", dur(d.dur)].filter(Boolean).join(" · ");
  return [bits(false), bits(true)];
}

/** What a tap on a film does: its page on this screen. */
export const openFilm = (id) => ({ event: "film", arg: id });
/** «Ver ahora»: Kino plays the film of this plugin, calling resolve(id). */
export const playGo = (d) => ({ go: { play: { ref: d.id, kind: "movie", id: d.id, title: String(titleEs(d)).slice(0, 200) } } });

/** A chip of the hero and the film page: «Subtítulos ES» (gold) or the licence (muted). */
export const tag = (key, es, en, gold) => ({
  type: "Row", key, padding: { x: 8, y: 4 }, borderRadius: "small", background: gold ? "primaryContainer" : "surfaceVariant",
  children: [txt(key + "-t", es, en, { style: "label", bold: true, color: gold ? "primary" : "muted" })],
});

/** The scrim that fades a picture into the page (PNG: Kino has no gradients). */
export const scrimDown = (key, height) => ({ type: "Image", key, url: SCRIM_DOWN, fit: "cover", alt: "", altEn: "", positioned: { left: 0, right: 0, bottom: 0, height } });

/** A film's picture: the still (`bg`) for wide boxes, the poster (`img`) for tall ones, each the other when missing. */
export const picOf = (d, wide) => (wide ? d.bg || d.img : d.img || d.bg);

/** The design's initials in a director's circle: "Georges Méliès" -> "GM". */
export const initials = (name) => {
  const w = String(name || "").split(/\s+/).filter(Boolean);
  return ((w[0] || "?")[0] + (w.length > 1 ? w[w.length - 1][0] : "")).toUpperCase();
};
export const surname = (name) => { const w = String(name || "").split(/\s+/).filter(Boolean); return w[w.length - 1] || ""; };
