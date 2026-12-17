import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { mockKino } from "./kino-mock.mjs";
import { ensureCatalog, itemsOf, summary, resolve, subtitlesOf } from "../src/plugin.js";
import { pickStreams } from "../src/streams.js";

const raw = JSON.parse(readFileSync(new URL("./fixtures/catalog.json", import.meta.url), "utf8"));
const MURL = "https://raw.githubusercontent.com/kinotvapp/kino-plugin-clasicos/main/catalog/manifest.json";
const FURL = "https://raw.githubusercontent.com/kinotvapp/kino-plugin-clasicos/main/catalog/catalog.json.gz";
function remote(file = raw) {
  const gz = gzipSync(JSON.stringify(file));
  return { gz, manifest: { v: 1, url: FURL, sha256: createHash("sha256").update(gz).digest("hex"), bytes: gz.length, count: file.upsert.length } };
}

test("native path: importFile once, sha and summary stored, no re-check within 6 h", async () => {
  const { gz, manifest } = remote();
  const m = mockKino({ native: true, routes: { [MURL]: manifest, [FURL]: gz } });
  assert.deepEqual(await ensureCatalog(), { ready: true });
  assert.equal(m.calls.importFile, 1);
  assert.equal(m.store.get("cat1"), manifest.sha256);
  assert.equal(summary().count, 10);
  assert.equal((await itemsOf(["Q1003"]))[0].f, "Film_3.webm");
  const n = m.calls.fetch.length;
  await ensureCatalog();
  assert.equal(m.calls.fetch.length, n);
});

test("native import that fails falls back to upserts", async () => {
  const { gz, manifest } = remote();
  const m = mockKino({ native: true, nativeStatus: { state: "failed", error: { code: "network" } }, routes: { [MURL]: manifest, [FURL]: gz } });
  assert.equal((await ensureCatalog()).ready, true);
  assert.equal(m.cat.size, 10);
});

test("fallback path: resumable steps, never more than the batch per call", async () => {
  const { gz, manifest } = remote();
  const m = mockKino({ routes: { [MURL]: manifest, [FURL]: gz } });
  const a = await ensureCatalog({ batch: 4, maxBatches: 1 });
  assert.equal(a.ready, false);
  assert.equal(a.progress, 0.4);
  assert.equal(m.cat.size, 4);
  const b = await ensureCatalog({ batch: 4, maxBatches: 1 });
  assert.deepEqual([b.ready, b.progress], [false, 0.8]);
  const c = await ensureCatalog({ batch: 4, maxBatches: 1 });
  assert.deepEqual(c, { ready: true });
  assert.deepEqual(m.calls.upsert, [4, 4, 2]);
  assert.equal(m.calls.clear, 1);
  assert.equal(m.store.get("cat1"), manifest.sha256);
  assert.equal(summary().count, 10);
});

test("a new sha re-imports once and replaces the items", async () => {
  const r1 = remote();
  const routes = { [MURL]: r1.manifest, [FURL]: r1.gz };
  const m = mockKino({ routes });
  await ensureCatalog();
  const changed = { ...raw, upsert: raw.upsert.slice(0, 6).map((i) => ({ ...i, title: i.title + "!" })) };
  const r2 = remote(changed);
  routes[MURL] = r2.manifest; routes[FURL] = r2.gz;
  m.store.set("cat1t", "0"); // the 6 h check is due
  assert.equal((await ensureCatalog({ batch: 4, maxBatches: 1 })).ready, false);
  assert.equal((await ensureCatalog({ batch: 4, maxBatches: 1 })).ready, true);
  assert.equal(m.calls.clear, 2); // one per import, none while resuming
  assert.equal(m.cat.size, 6);
  assert.equal(m.cat.get("Q1000").title, "Película 0!");
  m.store.set("cat1t", "0");
  await ensureCatalog();
  assert.equal(m.calls.clear, 2); // same sha: nothing again
});

test("offline with a catalog already in place stays ready; offline without it reports not ready", async () => {
  const m = mockKino({ routes: {} });
  assert.equal((await ensureCatalog()).ready, false);
  m.store.set("cat1", "x"); m.store.set("cat1t", "0");
  assert.equal((await ensureCatalog()).ready, true);
});

const D = (key, w, h, type = 'video/webm; codecs="vp9, opus"') => ({ type, transcodekey: key, width: w, height: h, src: `https://upload.wikimedia.org/${key}` });
const info = (derivatives) => ({ query: { pages: [{ videoinfo: [{ url: "https://upload.wikimedia.org/orig.webm", mime: "video/webm", width: 1920, height: 1080, duration: 99, derivatives }] }] } });
const filmRoutes = (derivatives) => ({ "https://commons.wikimedia.org/w/api.php": info(derivatives) });
async function withFilm(derivatives) {
  const m = mockKino({ routes: filmRoutes(derivatives) });
  await m.kino.catalog.upsert(raw.upsert);
  return m;
}

test("resolve: 1080p first, then 480p, 360p mov and the original as alternatives", async () => {
  await withFilm([D("1080p.vp9.webm", 1920, 1080), D("480p.vp9.webm", 854, 480), D("360p.mpeg4.mov", 640, 360, "video/quicktime; codecs=\"mp4v\""), D("240p.vp9.webm", 426, 240)]);
  const s = await resolve("Q1001");
  assert.equal(s.url, "https://upload.wikimedia.org/1080p.vp9.webm");
  assert.equal(s.mime, "video/webm");
  assert.deepEqual(s.alternatives.map((a) => a.label), ["480p", "360p", "Original"]);
  assert.equal(s.alternatives[1].mime, "video/quicktime");
  assert.equal(s.durationMs, 1200000); // the catalog's dur wins
});

test("resolve: lost transcodes fall back to the original; nothing at all errors cleanly", async () => {
  await withFilm([D("480p.vp9.webm", 854, 480)]);
  assert.equal((await resolve("Q1000")).url, "https://upload.wikimedia.org/480p.vp9.webm");
  await withFilm([]);
  const s = await resolve("Q1000");
  assert.equal(s.url, "https://upload.wikimedia.org/orig.webm");
  assert.equal(s.alternatives, undefined);
  mockKino({ routes: { "https://commons.wikimedia.org/w/api.php": { query: { pages: [{ missing: true }] } } } });
  await kino.catalog.upsert(raw.upsert);
  await assert.rejects(resolve("Q1000"), /ya no está/);
  await assert.rejects(resolve("Q9999"), /no encontrada/);
});

test("pickStreams: only the shape it promises", () => {
  const s = pickStreams([D("1080p.vp9.webm", 1920, 1080)], { url: "u", mime: "video/webm", width: 1, height: 1 });
  assert.deepEqual(Object.keys(s).sort(), ["orig", "p1080"]);
  assert.deepEqual(s.orig, { url: "u", mime: "video/webm", width: 1, height: 1 });
});

test("subtitles: Commons TimedText VTT, es first", () => {
  const t = subtitlesOf({ f: "Mi peli (1920).webm", sub: ["en", "es", "fr"] });
  assert.deepEqual(t.map((x) => x.lang), ["es", "en", "fr"]);
  assert.equal(t[0].url, "https://commons.wikimedia.org/w/api.php?action=timedtext&title=File%3AMi%20peli%20(1920).webm&lang=es&trackformat=vtt");
  assert.equal(t[0].format, "vtt");
  assert.deepEqual(subtitlesOf({ f: "x.webm" }), []);
});

test("manifest: theme, hosts, capabilities", () => {
  const m = JSON.parse(readFileSync(new URL("../kino-plugin.json", import.meta.url), "utf8"));
  assert.equal(m.id, "kino-clasicos");
  assert.equal(m.theme.accent, "#E8B04A");
  for (const h of ["raw.githubusercontent.com", "commons.wikimedia.org", "upload.wikimedia.org"]) assert.ok(m.hosts.includes(h));
  for (const c of ["catalog", "search", "home", "browse", "resolve", "screen"]) assert.ok(m.capabilities.includes(c));
});

test("icon.png is 512x512 with visible pixels", async () => {
  const { Resvg } = await import("@resvg/resvg-js");
  const png = readFileSync(new URL("../icon.png", import.meta.url));
  const r = new Resvg(readFileSync(new URL("../assets/icon.svg", import.meta.url), "utf8"), { fitTo: { mode: "width", value: 512 } }).render();
  assert.equal(png.readUInt32BE(16), 512);
  assert.equal(png.readUInt32BE(20), 512);
  assert.ok(r.pixels.some((v, i) => i % 4 === 3 && v > 0));
});

test("an expired import job is forgotten and a new import starts", async () => {
  const { gz, manifest } = remote();
  const m = mockKino({ native: true, routes: { [MURL]: manifest, [FURL]: gz } });
  m.store.set("cat1j", JSON.stringify({ job: "old", sha: manifest.sha256 }));
  let first = true;
  const ok = kino.catalog.importStatus;
  kino.catalog.importStatus = async (j) => { if (first) { first = false; throw Object.assign(new Error("nf"), { code: "not_found" }); } return ok(j); };
  assert.deepEqual(await ensureCatalog(), { ready: true });
  assert.equal(m.calls.importFile, 1);
  assert.equal(m.store.get("cat1j"), undefined);
});

test("a gz that does not match the manifest count is not marked imported", async () => {
  const { gz, manifest } = remote();
  const m = mockKino({ routes: { [MURL]: { ...manifest, count: 99 }, [FURL]: gz } });
  const r = await ensureCatalog();
  assert.equal(r.ready, false);
  assert.match(r.error, /no coincide/);
  assert.equal(m.store.get("cat1"), undefined);
  assert.ok(m.calls.fetch.some((u) => u.endsWith(`?sha=${manifest.sha256.slice(0, 12)}`)));
});

test("native: a new sha clears the catalog first, so films gone upstream go away", async () => {
  const r1 = remote();
  const routes = { [MURL]: r1.manifest, [FURL]: r1.gz };
  const m = mockKino({ native: true, routes });
  await ensureCatalog();
  assert.equal(m.calls.clear, 0); // first import: nothing to clear
  const r2 = remote({ ...raw, upsert: raw.upsert.slice(0, 6) });
  routes[MURL] = r2.manifest; routes[FURL] = r2.gz;
  m.store.set("cat1t", "0");
  let seen;
  const imp = kino.catalog.importFile;
  kino.catalog.importFile = async (o) => { seen = m.store.get("cat1"); return imp(o); };
  assert.deepEqual(await ensureCatalog(), { ready: true });
  assert.equal(seen, undefined); // the old sha is gone before the import: the screen shows «Preparando…»
  assert.equal(m.calls.clear, 1);
  assert.equal(m.cat.size, 6);
  assert.equal(m.store.get("cat1"), r2.manifest.sha256);
});

test("a pending native job is polled even within 6 h of the last check", async () => {
  const { gz, manifest } = remote();
  const m = mockKino({ native: true, routes: { [MURL]: manifest, [FURL]: gz } });
  m.store.set("cat1", "old"); m.store.set("cat1t", String(Date.now()));
  m.store.set("cat1j", JSON.stringify({ job: "j0", sha: manifest.sha256 }));
  assert.deepEqual(await ensureCatalog(), { ready: true });
  assert.equal(m.store.get("cat1"), manifest.sha256);
  assert.equal(m.calls.importFile, 0); // the job already running was polled, not restarted
});

test("fallback: the fetches never get more time than the caller's budget", async () => {
  const { gz, manifest } = remote();
  const m = mockKino({ routes: { [MURL]: manifest, [FURL]: gz } });
  await ensureCatalog({ budgetMs: 4000 });
  assert.equal(m.calls.fetchOpts.length, 2);
  for (const o of m.calls.fetchOpts) assert.ok(o.timeoutMs <= 4000, String(o.timeoutMs));
  assert.equal(m.cat.size, 10); // a short budget still writes at least one batch
});

test("resolve asks Commons with the KinoClasicos User-Agent", async () => {
  const m = await withFilm([D("480p.vp9.webm", 854, 480)]);
  await resolve("Q1000");
  assert.match(m.calls.fetchOpts.at(-1).headers["User-Agent"], /^KinoClasicos\//);
});
