import { createHash } from 'node:crypto';
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { cleanText, licenceOk, genreKey, GENRE_QIDS, buildSummary, isTrailer } from './catalog-lib.mjs';
import { pickStreams, isPlayable, hasAudio } from '../src/streams.js';

const UA = 'KinoClasicos/1.0 (https://github.com/kinotvapp/kino-plugin-clasicos)';
const CACHE = new URL('../.cache/', import.meta.url);
const OUT = new URL('../catalog/', import.meta.url);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = Date.now();
let last = 0;

// One polite, cached, retrying request. body = URLSearchParams (POST) for SPARQL, GET otherwise.
async function req(url, params, { post = false, accept = 'application/json' } = {}) {
  const key = createHash('sha1').update(url + params.toString()).digest('hex');
  const f = new URL(key + '.json', CACHE);
  if (existsSync(f)) return JSON.parse(readFileSync(f, 'utf8'));
  for (let n = 0; n < 8; n++) {
    const wait = 1100 - (Date.now() - last);
    if (wait > 0) await sleep(wait);
    last = Date.now();
    try {
      const r = await fetch(post ? url : `${url}?${params}`, {
        method: post ? 'POST' : 'GET', headers: { 'User-Agent': UA, Accept: accept, ...(post ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) },
        body: post ? params : undefined, signal: AbortSignal.timeout(90000),
      });
      if (r.status === 429 || r.status >= 500) throw Object.assign(new Error('HTTP ' + r.status), { retryAfter: +r.headers.get('retry-after') || 0 });
      if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + (await r.text()).slice(0, 200));
      const j = await r.json();
      if (j.error?.code === 'maxlag') throw Object.assign(new Error('maxlag'), { retryAfter: 5 });
      mkdirSync(CACHE, { recursive: true });
      writeFileSync(f, JSON.stringify(j));
      return j;
    } catch (e) {
      if (n === 7) throw e;
      const w = Math.max(e.retryAfter * 1000 || 0, 2000 * 2 ** n);
      console.warn(`retry ${n + 1} (${e.message}) in ${w} ms`);
      await sleep(w);
    }
  }
}

const sparql = async (q) => (await req('https://query.wikidata.org/sparql', new URLSearchParams({ query: q, format: 'json' }), { post: true, accept: 'application/sparql-results+json' })).results.bindings;
const commons = (p) => req('https://commons.wikimedia.org/w/api.php', new URLSearchParams({ action: 'query', format: 'json', maxlag: '5', formatversion: '2', ...p }));
const qid = (u) => u.slice(u.lastIndexOf('/') + 1);
const v = (b, k) => b[k]?.value;
const chunks = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const fileOf = (u) => decodeURIComponent(u.slice(u.lastIndexOf('/') + 1)).replace(/_/g, ' ');
const thumbOf = (u, w) => `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(fileOf(u)).replace(/%20/g, '_')}?width=${w}`;

// 1. ids + files (one fast query, no details)
console.log('SPARQL: films');
const base = await sparql('SELECT ?film ?file WHERE { ?film wdt:P31/wdt:P279* wd:Q11424; wdt:P10 ?file }');
const films = new Map(); // qid -> { files: [] }
for (const b of base) { const q = qid(v(b, 'film')); (films.get(q) || films.set(q, { q, files: [] }).get(q)).files.push(fileOf(v(b, 'file'))); }
const sparqlFilms = films.size;
console.log(sparqlFilms, 'films');

// 2. details in chunks (keeps each WDQS query far below 60 s)
const dirImgs = {};
for (const ch of chunks([...films.keys()], 300)) {
  const vals = ch.map((q) => 'wd:' + q).join(' ');
  const main = await sparql(`SELECT ?film (SAMPLE(?les) AS ?les_) (SAMPLE(?len) AS ?len_) (SAMPLE(?des) AS ?des_) (SAMPLE(?den) AS ?den_) (MIN(?date) AS ?date_) (SAMPLE(?dur) AS ?dur_) (SAMPLE(?poster) AS ?poster_) (SAMPLE(?image) AS ?image_) WHERE { VALUES ?film { ${vals} }
    OPTIONAL { ?film rdfs:label ?les FILTER(lang(?les)="es") } OPTIONAL { ?film rdfs:label ?len FILTER(lang(?len)="en") }
    OPTIONAL { ?film schema:description ?des FILTER(lang(?des)="es") } OPTIONAL { ?film schema:description ?den FILTER(lang(?den)="en") }
    OPTIONAL { ?film wdt:P577 ?date } OPTIONAL { ?film p:P2047/psn:P2047/wikibase:quantityAmount ?dur }
    OPTIONAL { ?film wdt:P3383 ?poster } OPTIONAL { ?film wdt:P18 ?image } } GROUP BY ?film`);
  for (const b of main) {
    const f = films.get(qid(v(b, 'film')));
    Object.assign(f, { tes: v(b, 'les_'), ten: v(b, 'len_'), des: v(b, 'des_'), den: v(b, 'den_'), date: v(b, 'date_'), dur: v(b, 'dur_'), poster: v(b, 'poster_'), image: v(b, 'image_') });
  }
  for (const b of await sparql(`SELECT ?film ?dir ?dirLabel ?dimg WHERE { VALUES ?film { ${vals} } ?film wdt:P57 ?dir. OPTIONAL { ?dir wdt:P18 ?dimg } SERVICE wikibase:label { bd:serviceParam wikibase:language "es,en". } }`)) {
    const f = films.get(qid(v(b, 'film'))), q = qid(v(b, 'dir')), n = v(b, 'dirLabel');
    (f.dirs ||= new Map()).set(q, /^Q\d+$/.test(n) ? '' : n);
    if (v(b, 'dimg') && !dirImgs[q]) dirImgs[q] = thumbOf(v(b, 'dimg'), 160);
  }
  for (const b of await sparql(`SELECT DISTINCT ?film ?g WHERE { VALUES ?film { ${vals} } VALUES ?g { ${GENRE_QIDS.map((q) => 'wd:' + q).join(' ')} } ?film wdt:P136/wdt:P279* ?g }`)) (films.get(qid(v(b, 'film'))).gq ||= new Set()).add(qid(v(b, 'g')));
  for (const b of await sparql(`SELECT DISTINCT ?film ?l WHERE { VALUES ?film { ${vals} } ?film wdt:P364 ?l }`)) (films.get(qid(v(b, 'film'))).lang ||= new Set()).add(qid(v(b, 'l')));
  console.log('details', ch[0]);
}

// 3. Commons: licence, derivatives, frame thumbnail (960px; 330px variant derived from it)
for (const f of films.values()) f.file = f.files.sort()[0];
const titles = [...films.values()].map((f) => 'File:' + f.file);
const cinfo = new Map();
const rejected = { licence: 0, missing: 0, unplayable: 0 };
for (const [i, ch] of chunks(titles, 50).entries()) {
  const r = await commons({ prop: 'videoinfo', titles: ch.join('|'), viprop: 'derivatives|url|mime|size|extmetadata', viurlwidth: '960', viextmetadatafilter: 'LicenseShortName|License|Artist' });
  const norm = new Map((r.query.normalized || []).map((n) => [n.to, n.from]));
  for (const p of r.query.pages) { if (p.videoinfo?.[0]) cinfo.set(norm.get(p.title) || p.title, p.videoinfo[0]); }
  if (i % 10 === 0) console.log('commons batch', i);
}

const items = [];
let trailers = 0;
const licCount = {};
const accepted = [];
for (const f of films.values()) {
  const vi = cinfo.get('File:' + f.file);
  if (isTrailer(f.file, f.tes, f.ten)) { trailers++; continue; }
  if (!vi) { rejected.missing++; continue; }
  if (!licenceOk(vi.extmetadata)) { rejected.licence++; continue; }
  const streams = pickStreams(vi.derivatives, { url: vi.url?.replace(/\?.*$/, ''), mime: vi.mime, width: vi.width, height: vi.height });
  if (!isPlayable(streams)) { rejected.unplayable++; continue; }
  accepted.push({ f, vi, streams });
}

// 4. subtitles: TimedText (ns 102) pages for es/en, checked with prop=info, 50 titles per request
const LANGS = ['es', 'en'];
const subs = new Map();
const tt = accepted.flatMap(({ f }) => LANGS.map((l) => `TimedText:${f.file}.${l}.srt`));
for (const [i, ch] of chunks(tt, 50).entries()) {
  const r = await commons({ prop: 'info', titles: ch.join('|') });
  const norm = new Map((r.query.normalized || []).map((n) => [n.to, n.from]));
  for (const p of r.query.pages) if (!p.missing && !p.invalid) { const t = norm.get(p.title) || p.title; const m = /^TimedText:(.*)\.([a-z-]+)\.srt$/.exec(t); if (m) (subs.get(m[1]) || subs.set(m[1], []).get(m[1])).push(m[2]); }
  if (i % 20 === 0) console.log('timedtext batch', i);
}

for (const { f, vi, streams } of accepted) {
  const ext = vi.extmetadata || {};
  const title = cleanText(f.tes || f.ten || f.file.replace(/\.[^.]+$/, ''), 300);
  const y = f.date ? parseInt(f.date, 10) : 0;
  const dq = f.dirs ? [...f.dirs.keys()] : [];
  const d = {
    t: {}, f: f.file, lic: cleanText(ext.LicenseShortName?.value, 60) || 'Public domain',
  };
  if (f.tes) d.t.es = cleanText(f.tes, 300);
  if (f.ten) d.t.en = cleanText(f.ten, 300);
  if (!d.t.es && !d.t.en) d.t.en = title;
  if (y > 1800 && y < 2100) d.y = y;
  const names = dq.map((q) => f.dirs.get(q) || '').filter(Boolean);
  if (names.length) { d.d = dq.filter((q) => f.dirs.get(q)).map((q) => cleanText(f.dirs.get(q), 80)); d.dq = dq.filter((q) => f.dirs.get(q)); }
  const g = [...(f.gq || [])].map(genreKey).filter(Boolean);
  if (g.length) d.g = [...new Set(g)];
  const dur = Math.round(+f.dur || vi.duration || 0);
  if (dur > 0) d.dur = dur;
  const frame = vi.thumburl?.replace('thumb.wikimedia.org', 'upload.wikimedia.org').replace(/\?.*$/, '');
  const img = f.poster ? thumbOf(f.poster, 330) : f.image ? thumbOf(f.image, 330) : frame?.replace(/\/(\d+)px-/, (m, w) => (+w > 400 ? '/330px-' : m));
  if (img) d.img = img;
  if (frame) d.bg = frame;
  const sub = subs.get(f.file);
  if (sub) d.sub = sub.sort((a, b) => (a === 'es' ? -1 : b === 'es' ? 1 : a < b ? -1 : 1));
  const by = cleanText(ext.Artist?.value, 200);
  if (by) d.by = by;
  const desc = {};
  if (f.des) desc.es = cleanText(f.des, 400);
  if (f.den) desc.en = cleanText(f.den, 400);
  if (desc.es || desc.en) d.desc = desc;
  if (!hasAudio(vi.derivatives) || f.lang?.has('Q22282939')) d.sil = true;
  licCount[d.lic] = (licCount[d.lic] || 0) + 1;
  items.push({ id: f.q, title, sort: d.y || 0, data: d });
}
items.sort((a, b) => +a.id.slice(1) - +b.id.slice(1));

// Keep the previous builtAt when the films did not change, so the weekly Action commits nothing.
let builtAt = new Date().toISOString();
try {
  const old = JSON.parse(gunzipSync(readFileSync(new URL('catalog.json.gz', OUT))));
  if (JSON.stringify(old.upsert) === JSON.stringify(items)) builtAt = old.summary.builtAt;
} catch {}
const summary = buildSummary(items, builtAt, dirImgs);
const gz = gzipSync(Buffer.from(JSON.stringify({ v: 1, upsert: items, remove: [], summary })), { level: 9 });
mkdirSync(OUT, { recursive: true });
writeFileSync(new URL('catalog.json.gz', OUT), gz);
const manifest = { v: 1, url: 'https://raw.githubusercontent.com/kinotvapp/kino-plugin-clasicos/main/catalog/catalog.json.gz', sha256: createHash('sha256').update(gz).digest('hex'), bytes: gz.length, count: items.length, builtAt };
writeFileSync(new URL('manifest.json', OUT), JSON.stringify(manifest, null, 2) + '\n');
const stats = {
  sparqlFilms, accepted: items.length, rejected, trailers, subEs: summary.subsEs.length, silent: summary.silent.length, gzBytes: gz.length,
  summaryBytes: Buffer.byteLength(JSON.stringify(summary)), licences: licCount, seconds: Math.round((Date.now() - t0) / 1000),
};
console.log(JSON.stringify(stats, null, 1));
writeFileSync(new URL('../.cache/stats.json', import.meta.url), JSON.stringify(stats));
