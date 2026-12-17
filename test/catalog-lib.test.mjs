import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isTrailer, isClip, isAdult, longest, buildOk, licenceOk, cleanText, genreKey, buildSummary, pickStreams } from '../scripts/catalog-lib.mjs';
import { streamOrder, isPlayable, hasAudio } from '../src/streams.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures/commons.json', import.meta.url), 'utf8'));
const films = JSON.parse(readFileSync(new URL('./fixtures/films.json', import.meta.url), 'utf8'));
const sp = JSON.parse(readFileSync(new URL('./fixtures/sparql.json', import.meta.url), 'utf8'));

test('licences: PD/CC0/CC BY/CC BY-SA in; NC, ND, unknown out', () => {
  for (const k of ['pd', 'cc0', 'by', 'bysa']) assert.equal(licenceOk(fx[k]), true, k);
  for (const k of ['nc', 'nd', 'unknown']) assert.equal(licenceOk(fx[k]), false, k);
  assert.equal(licenceOk({}), false);
  assert.equal(licenceOk(undefined), false);
});

test('cleanText strips HTML, decodes entities, cuts', () => {
  assert.equal(cleanText('<a href="x">Hola</a> &amp; <b>adios</b>&#33;\n\n  ok'), 'Hola & adios! ok');
  assert.equal(cleanText('<script>alert(1)</script>Texto'), 'Texto');
  const c = cleanText('x'.repeat(1000), 50);
  assert.equal(c.length, 50);
  assert.ok(c.endsWith('…'));
  assert.equal(cleanText(null), '');
});

test('genre mapping', () => {
  for (const [q, k] of Object.entries(sp.genres)) assert.equal(genreKey(q), k ?? undefined);
});

test('pickStreams and fallback order', () => {
  const s = pickStreams(fx.derivatives, { url: 'o.webm', mime: 'video/webm', width: 1, height: 1 });
  assert.equal(s.p1080.height, 1080);
  assert.equal(s.p480.url.endsWith('480p.vp9.webm'), true);
  assert.equal(s.p360mov.mime.startsWith('video/quicktime'), true);
  assert.deepEqual(streamOrder(s).map((x) => x.url), [s.p1080.url, s.p480.url, s.p360mov.url, 'o.webm']);
  const only = pickStreams([], { url: 'o.webm', mime: 'video/webm' });
  assert.equal(isPlayable(only), true);
  assert.equal(isPlayable(pickStreams([], { url: 'o.ogv', mime: 'video/mpeg' })), false);
  assert.equal(isPlayable(pickStreams([])), false);
  assert.equal(hasAudio(fx.derivatives), true);
  assert.equal(hasAudio([{ type: 'video/webm; codecs="vp9"' }]), false);
});

const mk = (n, o = {}) => ({ id: 'Q' + n, title: 't' + n, sort: 0, data: { t: {}, f: 'f.webm', lic: 'PD', ...o } });

test('buildSummary', () => {
  const items = [];
  for (let i = 1; i <= 100; i++) items.push(mk(i, { y: 1900 + (i % 60), dur: i % 4 ? 7200 : 600, sub: i % 5 === 0 ? ['es'] : undefined, bg: 'b', sil: i % 7 === 0 ? true : undefined, g: i % 3 === 0 ? ['drama'] : [], d: ['Dir' + (i % 40)], dq: ['Q9' + (i % 40)] }));
  items.push(mk(500, { dur: 2399 }), mk(501, { dur: 2400 }));
  const s = buildSummary(items, '2026-01-01');
  assert.equal(s.builtAt, '2026-01-01');
  assert.equal(s.count, 102);
  assert.ok(s.featured.length >= 60);
  const byId = Object.fromEntries(items.map((i) => [i.id, i]));
  assert.ok(s.featured.every((id) => byId[id].data.dur >= 3600));
  assert.equal(byId[s.featured[0]].data.sub?.[0], 'es'); // prefers sub es
  assert.ok(s.shorts.includes('Q500') && !s.shorts.includes('Q501') && s.shorts.every((id) => byId[id].data.dur < 2400));
  assert.ok(s.subsEs.length === 20 && s.silent.length === 14);
  assert.deepEqual(s.decades.map((d) => d.key), ['1900', '1910', '1920', '1930', '1940', '1950']);
  assert.equal(s.directors.length, 30);
  assert.ok(s.directors.every((d, i, a) => !i || a[i - 1].count >= d.count));
  assert.deepEqual(s.genres.map((g) => g.key), ['drama']);
  for (const k of ['featured', 'shorts', 'subsEs', 'silent']) assert.ok(s[k].length > 0, k);
  assert.ok(Buffer.byteLength(JSON.stringify(s)) < 262144);
});

test('trailers are detected and never featured', () => {
  for (const n of ['Citizen Kane Trailer (1940).webm', 'Eraserhead (1977) - Trailer', 'Teaser', 'Avance de X', 'Tráiler']) assert.equal(isTrailer(n), true, n);
  assert.equal(isTrailer('Trailers of the West.webm') , false);
  assert.equal(isTrailer('Nosferatu.webm', 'Nosferatu'), false);
  const mk = (n, title, f) => ({ id: 'Q' + n, title, data: { f, t: { en: title }, dur: 5400, y: 1940 } });
  const s = buildSummary([mk(1, 'Citizen Kane Trailer', 'CK Trailer.webm'), mk(2, 'Film', 'Film.webm'), mk(3, 'Other', 'Other - Teaser.webm')]);
  assert.deepEqual(s.featured, ['Q2']);
});

test('trailers: no word boundary needed ("Businesstrailer", "(traileri)")', () => {
  for (const n of ['Mr Smith Businesstrailer.webm', 'Elokuva (traileri).webm']) assert.equal(isTrailer(n), true, n);
});

test('adult films are out: Wikidata genre/class or the words of their titles and descriptions', () => {
  const adultQ = new Set(films.adultWikidata);
  for (const f of films.adult) assert.equal(isAdult(f, adultQ), true, f.ten || f.tes);
  for (const f of films.clean) assert.equal(isAdult(f, adultQ), false, f.ten);
});

test('the longest file wins (ties: the taller picture); an excerpt is never featured', () => {
  assert.equal(longest(films.files).file, 'Film 720.webm');
  assert.equal(longest([films.files[0]]).file, 'Film (excerpt).webm');
  const mk = (n, f, dur) => ({ id: 'Q' + n, title: 'T' + n, data: { f, t: { en: 'T' + n }, dur } });
  const s = buildSummary([mk(1, 'Film (excerpt).webm', 7200), mk(2, 'Film (audio muted).webm', 7200), mk(3, 'Film fragmento.webm', 7200), mk(4, 'Film.webm', 7200), mk(5, 'Short.webm', 1200)]);
  assert.deepEqual(s.featured.slice(0, 1), ['Q4']);
  for (const q of ['Q1', 'Q2', 'Q3']) assert.ok(!s.featured.includes(q), q);
  assert.equal(isClip('Nosferatu.webm'), false);
});

test('a partial run is refused', () => {
  assert.equal(buildOk(4000, 140000), true);
  assert.equal(buildOk(2999, 140000), false);
  assert.equal(buildOk(4000, 262145), false);
});
