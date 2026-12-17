export { pickStreams } from '../src/streams.js';

const GENRES = {
  Q157443: 'comedia', Q200092: 'terror', Q319221: 'aventura', Q130232: 'drama', Q93204: 'documental', Q202866: 'animacion',
  Q471839: 'ciencia_ficcion', Q172980: 'western', Q1054574: 'romance', Q959790: 'crimen', Q103495: 'guerra', Q842256: 'musical',
};
export const GENRE_QIDS = Object.keys(GENRES);
export const GENRE_NAMES = {
  comedia: ['Comedia', 'Comedy'], terror: ['Terror', 'Horror'], aventura: ['Aventura', 'Adventure'], drama: ['Drama', 'Drama'],
  documental: ['Documental', 'Documentary'], animacion: ['Animación', 'Animation'], ciencia_ficcion: ['Ciencia ficción', 'Science fiction'],
  western: ['Western', 'Western'], romance: ['Romance', 'Romance'], crimen: ['Crimen', 'Crime'], guerra: ['Guerra', 'War'], musical: ['Musical', 'Musical'],
};
export const genreKey = (qid) => GENRES[qid];

const val = (x) => (x == null ? '' : typeof x === 'object' ? String(x.value ?? '') : String(x));

// Allowed: public domain, CC0, CC BY, CC BY-SA (any version). NC, ND and unknown are out.
export function licenceOk(ext) {
  const key = val(ext?.License).toLowerCase().trim();
  const name = val(ext?.LicenseShortName).toLowerCase().trim();
  const s = `${key} ${name}`;
  if (!key && !name) return false;
  if (/(^|[\s-])(nc|nd)([\s-]|$)|noncommercial|non-commercial|noderiv/.test(s)) return false;
  if (/^(pd|cc-pd|cc0)(-|$)/.test(key) || /^cc-by(-sa)?(-[\d.]+)?(-[a-z]{2,3})?$/.test(key)) return true;
  return /^(public domain|pd\b|cc0|cc[- ]by(-sa)?\b)/.test(name);
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export function cleanText(html, max = 300) {
  let t = String(html ?? '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<\/?(br|p|div|li|tr|td|h\d)\b[^>]*>/gi, ' ').replace(/<[^>]*>/g, '');
  t = t.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') { const c = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); try { return String.fromCodePoint(c); } catch { return ' '; } }
    return ENT[e.toLowerCase()] ?? m;
  });
  t = t.replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max - 1).trimEnd() + '…' : t;
}

/** Trailers, teasers and the like are not films: out of the whole catalog. No \b: "Businesstrailer", "(traileri)"; "Trailers of the West" stays. */
export const isTrailer = (...names) => names.some((n) => /trailer(?!s\b)|tráiler|teaser|\bavance\b/i.test(String(n ?? "")));

/** Excerpts, clips, muted copies and trailers may stay in the catalog but are never featured. */
const CLIP = /excerpt|fragment|fragmento|extracto|clip|\(audio muted\)|muted|trailer|traileri|teaser|tráiler/i;
export const isClip = (...names) => names.some((n) => CLIP.test(String(n ?? "")));

/** Wikidata roots of adult films (pornographic, erotic, stag, sexploitation film); their subclasses count too (wdt:P279*). */
export const ADULT_QIDS = ['Q185529', 'Q599558', 'Q20649407', 'Q2292320'];
const ADULT = /porn|pornogr|stag film|erotic|erótic|sexploitation|hardcore/i;
/** Adult films are out of the whole catalog (no 18+ gate; Kino Home shows the rows to everyone). f = { q, tes, ten, des, den }. */
export const isAdult = (f, adultQ = new Set()) => adultQ.has(f.q) || [f.tes, f.ten, f.des, f.den].some((t) => ADULT.test(String(t ?? '')));

/** The film's file: the longest real duration (Commons videoinfo), ties to the taller picture. cands = [{ file, vi }], non-empty. */
export const longest = (cands) => cands.reduce((a, b) => ((+b.vi.duration || 0) - (+a.vi.duration || 0) || (b.vi.height || 0) - (a.vi.height || 0)) > 0 ? b : a);

/** A partial run (WDQS or Commons trouble) must never be written: the weekly Action would commit it. */
export const buildOk = (count, summaryBytes) => count >= 3000 && summaryBytes <= 262144;

const byId = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const nid = (id) => +String(id).slice(1);

export function buildSummary(items, today = new Date().toISOString(), dirImgs = {}) {
  const d = (i) => i.data;
  const ids = (arr) => arr.map((i) => i.id);
  const sorted = [...items].sort((a, b) => nid(a.id) - nid(b.id));
  const subEs = (i) => (d(i).sub || []).includes('es');
  const trailer = (i) => isTrailer(i.title, d(i).f, d(i).t?.es, d(i).t?.en) || isClip(i.title, d(i).f, d(i).t?.es, d(i).t?.en);
  const feature = sorted.filter((i) => !trailer(i) && (d(i).dur || 0) >= 3600);
  const rank = (i) => (subEs(i) ? 0 : 2) + (d(i).bg ? 0 : 1);
  const pool = [...feature].sort((a, b) => rank(a) - rank(b) || nid(a.id) - nid(b.id));
  if (pool.length < 60) { // too few feature-length films: fill with the longest remaining
    const rest = sorted.filter((i) => !pool.includes(i) && !trailer(i)).sort((a, b) => (d(b).dur || 0) - (d(a).dur || 0) || nid(a.id) - nid(b.id));
    pool.push(...rest.slice(0, 60 - pool.length));
  }
  const featured = ids(pool.slice(0, 120));

  const dec = new Map();
  for (const i of sorted) if (d(i).y) { const k = String(Math.floor(d(i).y / 10) * 10); (dec.get(k) || dec.set(k, []).get(k)).push(i.id); }
  const decades = [...dec].sort((a, b) => a[0] - b[0]).map(([key, v]) => ({ key, count: v.length, ids: v }));

  const dir = new Map();
  for (const i of sorted) (d(i).dq || []).forEach((q, n) => {
    const e = dir.get(q) || dir.set(q, { q, name: d(i).d?.[n] || q, count: 0, ids: [] }).get(q);
    e.count++; e.ids.push(i.id);
  });
  const directors = [...dir.values()].sort((a, b) => b.count - a.count || byId(a.q, b.q)).slice(0, 30)
    .map((e) => (dirImgs[e.q] ? { ...e, img: dirImgs[e.q] } : e));

  const genres = Object.keys(GENRE_NAMES).map((key) => {
    const v = ids(sorted.filter((i) => (d(i).g || []).includes(key)));
    return { key, es: GENRE_NAMES[key][0], en: GENRE_NAMES[key][1], count: v.length, ids: v };
  }).filter((g) => g.count);

  return {
    builtAt: today, count: items.length, featured,
    shorts: ids(sorted.filter((i) => d(i).dur > 0 && d(i).dur < 2400)),
    subsEs: ids(sorted.filter(subEs)),
    silent: ids(sorted.filter((i) => d(i).sil)),
    decades, directors, genres,
  };
}
