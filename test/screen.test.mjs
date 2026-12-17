import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync, gzipSync, inflateSync } from "node:zlib";
import { createHash } from "node:crypto";
import { mockKino } from "./kino-mock.mjs";
import { checkScreenTree } from "../sdk/screen.mjs";
import { art } from "../scripts/render-ui-art.mjs";
import { tonight, weekly } from "../src/picks.js";
import * as P from "../plugin.js";
import { preparingNodes } from "../src/ui/pages.js";

const file = JSON.parse(gunzipSync(readFileSync(new URL("../catalog/catalog.json.gz", import.meta.url))));
const sum = file.summary;
const PHONE_IMM = { device: "phone", caps: ["immersive"], insets: { top: 24, bottom: 20 } };
const CTXS = [PHONE_IMM, { device: "phone" }, { device: "tv" }];

/** A Kino with the real catalog already imported. */
function ready() {
  const m = mockKino();
  for (const i of file.upsert) m.cat.set(i.id, { id: i.id, title: i.title, sort: i.sort || 0, data: i.data });
  m.store.set("cat1", "sha");
  m.store.set("cat1t", String(Date.now()));
  m.store.set("cat1s", JSON.stringify(sum));
  return m;
}
const walk = (x, f) => { if (x && typeof x === "object") { f(x); Object.values(x).forEach((y) => walk(y, f)); } };
const find = (t, pred) => { const out = []; walk(t, (x) => { if (pred(x)) out.push(x); }); return out; };
const byKey = (t, key) => find(t, (x) => x.key === key)[0];
const texts = (t) => find(t, (x) => x.type === "Text").map((x) => x.text);
const nodes = (t) => find(t, (x) => typeof x.type === "string").length;
const ev = async (state, name, arg, extra = {}) => (await P.screenEvent({ name, arg, state, ...extra })).state;

test("every tab and the film page: nothing dropped, at most 600 nodes, on phone (immersive and not) and TV", async () => {
  ready();
  const states = [{}, { dec: "later" }, { nav: "buscar" }, { nav: "buscar", q: "a", found: file.upsert.slice(0, 48).map((i) => i.id) }, { nav: "buscar", q: "zzz", found: [] }, { nav: "milista" }, { view: "film", id: sum.featured[0] }];
  P.screenEvent({ name: "lista", arg: sum.featured[1], state: {} });
  await P.playerEvent({ type: "paused" }, { ref: sum.featured[2], positionMs: 600000, durationMs: 3600000 });
  for (const c of CTXS) for (const st of states) {
    const t = await P.screen({ state: st, ...c });
    const r = checkScreenTree(t);
    assert.deepEqual(r.dropped, [], `${c.device} ${c.caps} ${JSON.stringify(st).slice(0, 40)}`);
    assert.ok(nodes(t) <= 600, `${nodes(t)} nodes`);
  }
});

test("Sala follows the design: tonight's film in the hero, the week's bill, decades, directors, genres, own bottom bar", async () => {
  ready();
  const t = await P.screen({ state: {}, ...PHONE_IMM });
  assert.equal(t.immersive, true);
  const hero = byKey(t, "hero");
  assert.equal(hero.type, "Stack");
  const [first] = tonight(sum);
  const d = file.upsert.find((i) => i.id === first).data;
  assert.equal(byKey(t, "hero-img").url, d.bg || d.img);
  assert.ok(texts(hero).includes("FUNCIÓN DE ESTA NOCHE"));
  assert.ok(texts(hero).includes("Kino") && texts(hero).includes("Clásicos"));
  assert.ok(byKey(t, "hero-scrim").url.startsWith("data:image/png;base64,"));
  assert.equal(find(t, (x) => String(x.key).startsWith("wk") && x.width === 240).length, weekly(sum).length);
  assert.ok(texts(t).includes("ESTRENO EN LA SALA"));
  assert.ok(texts(t).includes("Por décadas") && texts(t).includes("Directores") && texts(t).includes("Géneros"));
  assert.equal(find(t, (x) => String(x.key).startsWith("dr") && x.type === "Image" && x.width === 64).length, 15);
  assert.ok(find(t, (x) => String(x.key).startsWith("dps") && x.width === 96 && x.height === 160).length > 0);
  assert.deepEqual(byKey(t, "navRow").children.map((c) => c.key), ["nb-sala", "nb-buscar", "nb-milista"]);
  assert.ok(!texts(t).includes("Seguir viendo"), "no Seguir viendo without a started film");
  // the Close Kino draws stays clear: the brand ends 80 dp before the edge
  assert.equal(byKey(t, "brand").positioned.right, 80);
});

test("decade chips stay on one line: a sideways scroll holds them; a chip changes the poster row", async () => {
  ready();
  const t = await P.screen({ state: {}, ...PHONE_IMM });
  const holder = byKey(t, "decChips");
  assert.equal(holder.direction, "horizontal");
  const pills = holder.children[0].children;
  assert.deepEqual(pills.map((p) => p.children[0].text), ["Antes", "1900", "1910", "1920", "1930", "1940", "1950", "Después"]);
  assert.ok(pills.every((p) => p.borderRadius === "full" && p.onTap.event === "dec"));
  const on = pills.filter((p) => p.background === "primary");
  assert.equal(on.length, 1);
  assert.equal(on[0].onTap.arg, "1920");
  assert.equal(on[0].children[0].color, undefined); // Kino reads it on the primary fill
  assert.ok(pills.filter((p) => p !== on[0]).every((p) => p.border.width === 1 && p.border.color === "muted"));
  assert.deepEqual(checkScreenTree(t).dropped, []);
  assert.equal(find(t, (x) => x.type === "Chips").length, 0);
  // «Ver todo»: muted tappable text; Después and Antes open their own lists
  const all = byKey(t, "h-dec-l");
  assert.equal(all.type, "Text");
  assert.equal(all.color, "muted");
  assert.equal(all.onTap.go.browse.ref, "decade:1920");
  const later = await P.screen({ state: { dec: "later" }, ...PHONE_IMM });
  assert.equal(byKey(later, "h-dec-l").onTap.go.browse.ref, "decade:later");
  const early = await P.screen({ state: { dec: "early" }, ...PHONE_IMM });
  assert.equal(byKey(early, "h-dec-l").onTap.go.browse.ref, "decade:early");
  assert.ok(byKey(early, "dp0"), "pre-1900 films show");
  const s = await ev({}, "dec", undefined, { value: "1950" });
  const t2 = await P.screen({ state: s, ...PHONE_IMM });
  const ids50 = sum.decades.find((x) => x.key === "1950").ids;
  const firstPoster = byKey(t2, "dp0");
  assert.equal(firstPoster.onTap.arg, ids50[0]);
});

test("«Ver ahora» plays that film (go.play with its Q-id) in the hero and on the film page", async () => {
  ready();
  const t = await P.screen({ state: {}, ...PHONE_IMM });
  const id = tonight(sum)[0];
  assert.deepEqual(byKey(t, "hero-b-play").onTap.go.play.ref, id);
  assert.equal(byKey(t, "hero-b-play").onTap.go.play.kind, "movie");
  const s = await ev({}, "film", sum.featured[5]);
  const f = await P.screen({ state: s, ...PHONE_IMM });
  assert.equal(byKey(f, "fAct-play").onTap.go.play.ref, sum.featured[5]);
  assert.equal(byKey(f, "fAct-play").onTap.go.play.id, sum.featured[5]);
  // attribution: licence, author and Wikimedia Commons
  const tx = texts(f);
  assert.ok(tx.some((x) => x.startsWith("Licencia: ")));
  assert.ok(tx.includes("Fuente: Wikimedia Commons"));
  assert.match(byKey(f, "fCommons").onPressed.go.url.href, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
  assert.deepEqual((await P.screenEvent({ name: "back", state: s })).state.view, "main");
});

test("Mi lista: add and remove; 200 films keep the state under 64 KB and the screen under 600 nodes", async () => {
  const m = ready();
  const id = tonight(sum)[0];
  let s = await ev({}, "lista", id);
  assert.deepEqual(JSON.parse(m.store.get("lista1")), [id]);
  let t = await P.screen({ state: { ...s, nav: "milista" }, ...PHONE_IMM });
  assert.equal(byKey(t, "mlc0").onTap.arg, id);
  assert.equal(byKey(await P.screen({ state: s, ...PHONE_IMM }), "hero-b-lt").text, "En mi lista");
  s = await ev(s, "lista", id);
  assert.deepEqual(JSON.parse(m.store.get("lista1")), []);
  for (const i of file.upsert.slice(0, 200)) s = await ev(s, "lista", i.id);
  assert.equal(JSON.parse(m.store.get("lista1")).length, 200);
  s = await ev({ ...s, nav: "milista" }, "listaPage", "next");
  s = await ev(s, "listaPage", "next");
  s = await ev(s, "listaPage", "next");
  s = await ev(s, "listaPage", "next"); // past the last page: stays on it
  assert.equal(s.lp, 4);
  t = await P.screen({ state: s, ...PHONE_IMM });
  assert.ok(JSON.stringify(s).length < 65536);
  assert.ok(nodes(t) <= 600, `${nodes(t)} nodes`);
  assert.deepEqual(checkScreenTree(t).dropped, []);
  assert.ok(texts(t).includes("200 películas · 193–200"));
  assert.ok(byKey(t, "lPrev") && !byKey(t, "lNext"));
});

test("Seguir viendo: playerEvent keeps where a film was; ended takes it off; hidden when empty", async () => {
  const m = ready();
  const id = sum.featured[7];
  await P.playerEvent({ type: "started" }, { ref: id, positionMs: 0, durationMs: 3600000 });
  await P.playerEvent({ type: "paused" }, { ref: id, positionMs: 1800000, durationMs: 3600000 });
  await P.playerEvent({ type: "paused" }, { ref: "not-ours", positionMs: 5, durationMs: 10 });
  let t = await P.screen({ state: {}, ...PHONE_IMM });
  assert.ok(texts(t).includes("Seguir viendo"));
  assert.equal(byKey(t, "cvb0").value, 0.5);
  assert.equal(byKey(t, "cvq0").text, "Quedan 30 min");
  assert.equal(byKey(t, "cv0").onTap.go.play.ref, id);
  await P.playerEvent({ type: "ended" }, { ref: id, positionMs: 3600000, durationMs: 3600000 });
  assert.deepEqual(JSON.parse(m.store.get("seg1")), []);
  t = await P.screen({ state: {}, ...PHONE_IMM });
  assert.ok(!texts(t).includes("Seguir viendo"));
});

test("pin card: phone only, gone once answered; Agregar asks for the shortcut", async () => {
  ready();
  assert.ok(byKey(await P.screen({ state: {}, ...PHONE_IMM }), "pin"));
  assert.ok(byKey(await P.screen({ state: {}, device: "phone" }), "pin"));
  assert.equal(byKey(await P.screen({ state: {}, device: "tv" }), "pin"), undefined);
  const yes = await P.screenEvent({ name: "pinYes", state: {} });
  assert.deepEqual(yes.go, { addShortcut: true });
  assert.equal(byKey(await P.screen({ state: yes.state, ...PHONE_IMM }), "pin"), undefined);
});

test("TV: tabs on top, no bottom bar, every film and button takes a press", async () => {
  ready();
  const t = await P.screen({ state: {}, device: "tv" });
  assert.equal(t.appBar.title.type, "TabBar");
  assert.equal(byKey(t, "navBar"), undefined);
  for (const k of ["hero-b-play", "hero-b-list", "wk0", "dp0", "dr0", "g-drama"]) assert.ok(byKey(t, k).onTap, k);
  const s = await ev({}, "nav", undefined, { value: "buscar" });
  assert.equal(s.nav, "buscar");
});

test("Buscar: the query goes to kino.catalog.search and the results open their pages", async () => {
  ready();
  const s = await ev({ nav: "buscar" }, "search", undefined, { value: "nosferatu" });
  assert.equal(s.q, "nosferatu");
  assert.ok(s.found.length > 0);
  const t = await P.screen({ state: s, ...PHONE_IMM });
  assert.equal(byKey(t, "qrc0").onTap.arg, s.found[0]);
  assert.equal(byKey(t, "q").value, "nosferatu");
});

test("preparing state: progress and a timer until the catalog is in; open imports it", async () => {
  const sub = { v: 1, upsert: file.upsert.slice(0, 30), remove: [], summary: sum };
  const gz = gzipSync(JSON.stringify(sub));
  const MURL = "https://raw.githubusercontent.com/kinotvapp/kino-plugin-clasicos/main/catalog/manifest.json";
  const FURL = "https://raw.githubusercontent.com/kinotvapp/kino-plugin-clasicos/main/catalog/catalog.json.gz";
  const manifest = { v: 1, url: FURL, sha256: createHash("sha256").update(gz).digest("hex"), bytes: gz.length, count: 30 };
  mockKino({ native: true, routes: { [MURL]: manifest, [FURL]: gz } });
  for (const c of CTXS) {
    const t = await P.screen({ state: {}, ...c });
    assert.deepEqual(checkScreenTree(t).dropped, []);
    assert.ok(texts(t).includes("Preparando el catálogo…"));
    assert.deepEqual(t.every, { ms: 1000, event: "prep" });
  }
  const s = await ev({}, "open");
  assert.equal(s.prep, null);
  assert.ok(byKey(await P.screen({ state: s, ...PHONE_IMM }), "page-sala"));
  // a failed step shows the error and «Reintentar», without the timer
  mockKino();
  const bad = await ev({}, "open");
  assert.ok(bad.prep.error);
  const t = await P.screen({ state: bad, ...PHONE_IMM });
  assert.ok(byKey(t, "prepRetry"));
  assert.equal(t.every, undefined);
});

test("icons and scrims: PNG data addresses with visible pixels; src/art.js is the script's output", async () => {
  const ICON = await import("../src/icons.js");
  const names = Object.keys(ICON);
  for (const n of ["navSalaOn", "navSalaOff", "navBuscarOn", "navBuscarOff", "navMilistaOn", "navMilistaOff", "play", "plus", "homeAdd", "clock"]) assert.ok(names.includes(n), n);
  for (const n of names) {
    assert.match(ICON[n], /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/, n);
    assert.ok(visiblePixels(ICON[n]) > 50, `${n} is an empty picture`);
  }
  const ART = await import("../src/art.js");
  assert.equal(readFileSync(new URL("../src/art.js", import.meta.url), "utf8"), art());
  assert.ok(visiblePixels(ART.SCRIM_DOWN) > 1000 && visiblePixels(ART.SCRIM_TOP) > 1000);
});

/** The pixels of a data:image/png (8-bit RGBA or gray+alpha, not interlaced) whose alpha is above 0. */
function visiblePixels(uri) {
  const png = Buffer.from(uri.slice(uri.indexOf(",") + 1), "base64");
  let at = 8, w = 0, h = 0, type = 0;
  const idat = [];
  while (at < png.length) {
    const len = png.readUInt32BE(at), kind = png.toString("latin1", at + 4, at + 8), data = png.subarray(at + 8, at + 8 + len);
    if (kind === "IHDR") { w = data.readUInt32BE(0); h = data.readUInt32BE(4); assert.equal(data[8], 8); type = data[9]; assert.equal(data[12], 0); }
    if (kind === "IDAT") idat.push(data);
    at += 12 + len;
  }
  const bpp = { 6: 4, 4: 2 }[type];
  assert.ok(bpp, "color type " + type);
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * bpp;
  let prev = Buffer.alloc(stride), seen = 0;
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? line[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const add = f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : f === 4 ? (pa <= pb && pa <= pc ? a : pb <= pc ? b : c) : 0;
      line[i] = (line[i] + add) & 255;
    }
    for (let x = bpp - 1; x < stride; x += bpp) if (line[x] > 0) seen++;
    prev = line;
  }
  return seen;
}

test("a start at 0 keeps the stored place; a non-zero start updates it", async () => {
  const m = ready();
  const id = sum.featured[3];
  await P.playerEvent({ type: "paused" }, { ref: id, positionMs: 1800000, durationMs: 3600000 });
  await P.playerEvent({ type: "started" }, { ref: id, positionMs: 0, durationMs: 3600000 });
  assert.equal(JSON.parse(m.store.get("seg1"))[0].pos, 1800000);
  await P.playerEvent({ type: "started" }, { ref: id, durationMs: 3600000 });
  assert.equal(JSON.parse(m.store.get("seg1"))[0].pos, 1800000);
  await P.playerEvent({ type: "started" }, { ref: id, positionMs: 600000, durationMs: 3600000 });
  assert.equal(JSON.parse(m.store.get("seg1"))[0].pos, 600000);
});

test("preparing bar is indeterminate when progress is unknown", async () => {
  const mk = (p) => byKey({ n: preparingNodes(p) }, "prepBar");
  assert.equal("value" in mk({ progress: 0 }), false);
  assert.equal("value" in mk(undefined), false);
  assert.equal(mk({ progress: 0.4 }).value, 0.4);
});

test("open and prep wait at most 4 s on a running import; the timer carries on", async () => {
  const MURL = "https://raw.githubusercontent.com/kinotvapp/kino-plugin-clasicos/main/catalog/manifest.json";
  const FURL = "https://raw.githubusercontent.com/kinotvapp/kino-plugin-clasicos/main/catalog/catalog.json.gz";
  const gz = gzipSync(JSON.stringify({ v: 1, upsert: file.upsert.slice(0, 3), remove: [], summary: sum }));
  const m = mockKino({ native: true, routes: { [MURL]: { v: 1, url: FURL, sha256: "a".repeat(64), count: 3 }, [FURL]: gz } });
  m.kino.catalog.importStatus = async () => ({ state: "running", phase: "write" });
  const real = Date.now, t0 = real();
  let off = 0;
  Date.now = () => t0 + off;
  m.kino.sleep = async (ms) => { off += ms; };
  try {
    for (const name of ["open", "prep"]) {
      const before = off;
      const s = await ev({}, name);
      assert.ok(off - before <= 4000, `${name} ${off - before}`);
      assert.equal(s.prep.error, "");
    }
  } finally { Date.now = real; }
  const t = await P.screen({ state: { prep: { progress: 0, error: "" } }, ...PHONE_IMM });
  assert.deepEqual(t.every, { ms: 1000, event: "prep" });
});
