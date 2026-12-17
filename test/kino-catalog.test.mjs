import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { mockKino } from "./kino-mock.mjs";
import { home, search, browse } from "../src/plugin.js";
import { isoWeek, weekly, tonight } from "../src/kino-catalog.js";

const MURL = "https://raw.githubusercontent.com/kinotvapp/kino-plugin-clasicos/main/catalog/manifest.json";
const FURL = "https://raw.githubusercontent.com/kinotvapp/kino-plugin-clasicos/main/catalog/catalog.json.gz";
const fixture = JSON.parse(readFileSync(new URL("./fixtures/catalog.json", import.meta.url), "utf8"));
const realGz = readFileSync(new URL("../catalog/catalog.json.gz", import.meta.url));
const real = JSON.parse(gunzipSync(realGz).toString());

function setup(file, gz = gzipSync(JSON.stringify(file))) {
  const manifest = { v: 1, url: FURL, sha256: createHash("sha256").update(gz).digest("hex"), bytes: gz.length, count: file.upsert.length };
  return mockKino({ native: true, routes: { [MURL]: manifest, [FURL]: gz } });
}
const D = new Date("2026-12-17T12:00:00Z");

test("iso week", () => {
  assert.equal(isoWeek(new Date("2021-01-03")), 202053);
  assert.equal(isoWeek(new Date("2024-12-30")), 202501);
  assert.equal(isoWeek(D), 202651);
});

test("real catalog: home rows non-empty, refs browsable, cards well formed", async () => {
  setup(real, realGz);
  const rows = await home(D);
  assert.deepEqual(rows.map((r) => r.id).slice(0, 5), ["row:tonight", "row:week", "row:subs", "row:silent", "row:shorts"]);
  assert.equal(rows.length, 11);
  for (const r of rows) {
    assert.ok(r.items.length > 0, r.id);
    for (const it of r.items) { assert.equal(it.kind, "movie"); assert.equal(it.id, it.ref); assert.ok(it.title); }
  }
  assert.equal(rows[0].items.length, 10);
  assert.equal(rows[1].items.length, 3);
  assert.equal(rows[1].ref, undefined);
  const p = await browse(rows[2].ref, null, D);
  assert.equal(p.items.length, 24);
  assert.equal(p.next, "24");
});

test("daily and weekly picks are deterministic by date", () => {
  const s = real.summary;
  const a = tonight(s, new Date("2026-12-17T01:00:00Z")), b = tonight(s, new Date("2026-12-17T23:00:00Z"));
  assert.deepEqual(a, b);
  assert.notEqual(tonight(s, new Date("2026-12-18T01:00:00Z"))[0], a[0]);
  assert.equal(a.length, s.featured.length);
  const w1 = weekly(s, new Date("2026-12-14")), w2 = weekly(s, new Date("2026-12-20"));
  assert.deepEqual(w1, w2);
  assert.equal(new Set(w1).size, 3);
  assert.ok(s.shorts.includes(w1[2]) && s.featured.includes(w1[0]) && s.featured.includes(w1[1]));
  assert.notDeepEqual(w1, weekly(s, new Date("2026-12-28")));
});

test("browse paging: decade, genre, director, tonight; bad refs and cursors", async () => {
  setup(real, realGz);
  await home(D);
  const s = real.summary;
  const dec = s.decades.find((d) => d.ids.length > 24);
  const seen = [];
  let cur = null;
  do { const p = await browse(`decade:${dec.key}`, cur, D); seen.push(...p.items.map((i) => i.id)); cur = p.next || null; } while (cur);
  assert.deepEqual(seen, dec.ids);
  assert.ok((await browse(`genre:${s.genres[0].key}`, null, D)).items.length > 0);
  assert.ok((await browse(`director:${s.directors[0].q}`, null, D)).items.length > 0);
  const t = await browse("row:tonight", "24", D);
  assert.equal(t.items[0].id, tonight(s, D)[24]);
  await assert.rejects(browse("nada:1", null, D), (e) => e.code === "not_found" || /existe/.test(e.message));
  await assert.rejects(browse("row:subs", "abc", D));
});

test("search maps catalog results and pages", async () => {
  const m = setup(fixture);
  await home(D);
  const first = fixture.upsert[0];
  const word = first.title.split(/\s+/)[0];
  const r = await search({ q: word, cursor: null });
  assert.ok(r.items.length >= 1);
  assert.equal(r.items[0].kind, "movie");
  assert.deepEqual(await search({ q: "   " }), []);
  assert.deepEqual(await search({ q: "zzzzzzqq" }).then((x) => x.items), []);
  m.kino.catalog.search = async () => { throw new Error("boom"); };
  assert.deepEqual(await search({ q: word }), []);
});

test("catalog not ready: home does not throw, search is empty", async () => {
  mockKino({ routes: {} }); // manifest unreachable
  const rows = await home(D);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].title, "Preparando el catálogo…");
  assert.deepEqual(await search({ q: "x" }), []);
  await assert.rejects(browse("row:subs", null, D));
});

test("fixture summary: rows built, empty lists skipped, English titles", async () => {
  setup(fixture);
  const rows = await home(D);
  assert.ok(rows.length > 0 && rows.every((r) => r.items.length > 0));
  globalThis.kino.lang = "en-US";
  const en = await home(D);
  assert.ok(en[0].title.startsWith("Tonight"));
});

test("search and browse never sync: a hanging network does not stall them", async () => {
  const m = mockKino({ routes: {} });
  m.kino.fetch = () => new Promise(() => {}); // would hang forever
  assert.deepEqual(await search({ q: "x" }), []);
  await assert.rejects(browse("row:subs", null, D));
  assert.equal(m.calls.fetch.length, 0);
});

test("home never throws and translates the notice", async () => {
  const m = setup(fixture);
  m.kino.catalog.get = async () => { throw new Error("db down"); };
  const rows = await home(D);
  assert.equal(rows[0].id, "preparing");
  m.kino.lang = "en";
  assert.equal((await home(D))[0].title, "Preparing the catalog…");
});

test("decade:later and decade:early browse the spans past 1960 and before 1900", async () => {
  setup(real, realGz);
  await home(D);
  const span = (ok) => real.summary.decades.filter((d) => ok(+d.key)).flatMap((d) => d.ids);
  for (const [ref, ids] of [["decade:later", span((k) => k >= 1960)], ["decade:early", span((k) => k < 1900)]]) {
    assert.ok(ids.length > 0, ref);
    const p = await browse(ref, undefined, D);
    assert.deepEqual(p.items.map((i) => i.id), ids.slice(0, 24));
  }
});

/** Runs fn with a fake clock that only kino.sleep moves; answers the fake time fn took. */
async function clocked(m, fn) {
  const real = Date.now, t0 = real();
  let off = 0;
  Date.now = () => t0 + off;
  m.kino.sleep = async (ms) => { off += ms; };
  try { await fn(); return off; } finally { Date.now = real; }
}

test("home waits at most 12 s on a running native import", async () => {
  const m = setup(fixture);
  m.kino.catalog.importStatus = async () => ({ state: "running", phase: "download" });
  let rows;
  const took = await clocked(m, async () => { rows = await home(D); });
  assert.ok(took <= 12000 && took >= 9000, String(took));
  assert.equal(rows[0].id, "preparing");
});

test("cards: Spanish name shown though the catalog title is «es · en»; English name found; licence in the overview", async () => {
  const it = { id: "Q9", title: "El chico · The Kid", sort: 1921, data: { t: { es: "El chico", en: "The Kid" }, f: "Kid.webm", lic: "Public domain", by: "Charles Chaplin", desc: { es: "película muda" } } };
  const m = setup({ v: 1, upsert: [it], remove: [], summary: fixture.summary });
  await home(D);
  const r = await search({ q: "kid" });
  assert.equal(r.items[0].title, "El chico");
  assert.equal(r.items[0].overview, "película muda\nLicencia: Public domain · Charles Chaplin");
  m.kino.lang = "en";
  assert.equal((await search({ q: "chico" })).items[0].title, "The Kid");
  assert.match((await search({ q: "chico" })).items[0].overview, /\nLicense: Public domain · Charles Chaplin$/);
});
