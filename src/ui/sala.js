// «Sala»: the design ClasMezcla from top to bottom: the night's film (hero), Seguir viendo, Cartelera de la semana, Por décadas,
// Directores, Géneros. [x] = { sum, names, hero, cont, week, decade, dec, mine (Set), pin, immersive, tv, top }.
import * as ICON from "../icons.js";
import { SCRIM_TOP } from "../art.js";
import { FILL, txt, pic, head, titleEs, titleEn, metaLine, licence, dur, count, tag, scrimDown, picOf, playGo, openFilm, initials, surname, upScale } from "./parts.js";

export const HERO_H = 400; // the design's 400 px, on Kino's size scale
export const DECADES = ["early", "1900", "1910", "1920", "1930", "1940", "1950", "later"];

/** The two buttons under a title: «Ver ahora» (gold pill with the design's triangle) and «+ Mi lista» (outlined pill). */
export function actions(key, d, inList) {
  return {
    type: "Row", key, gap: 8, crossAxisAlignment: "center", margin: { top: 4 }, children: [
      {
        type: "Row", key: key + "-play", gap: 8, crossAxisAlignment: "center", padding: { x: 24, y: 12 }, borderRadius: "full", background: "primary", onTap: playGo(d),
        children: [pic(key + "-pi", ICON.play, 16, "", ""), txt(key + "-pt", "Ver ahora", "Watch now", { style: "p", bold: true })],
      },
      {
        type: "Row", key: key + "-list", gap: 8, crossAxisAlignment: "center", padding: { x: 16, y: 12 }, borderRadius: "full", border: { width: 1, color: "muted" }, onTap: { event: "lista", arg: d.id },
        children: inList
          ? [{ type: "Icon", key: key + "-li", name: "check", color: "primary" }, txt(key + "-lt", "En mi lista", "In my list", { style: "p", bold: true })]
          : [pic(key + "-li", ICON.plus, 16, "", ""), txt(key + "-lt", "Mi lista", "My list", { style: "p", bold: true })],
      },
    ],
  };
}

/** «Subtítulos ES» when the film has Spanish subtitles, then its licence. */
export const tags = (key, d) => {
  const [les, len] = licence(d.lic);
  return {
    type: "Row", key, gap: 8, children: [
      ...((d.sub || []).includes("es") ? [tag(key + "-s", "Subtítulos ES", "Spanish subtitles", true)] : []),
      ...(les ? [tag(key + "-l", les, len, false)] : []),
    ],
  };
};

/** The brand of the design's top band: «Kino» and «Clásicos» in gold; the end stays free for Kino's Close. */
const brand = (top) => ({
  type: "Row", key: "brand", gap: 4, crossAxisAlignment: "center", positioned: { top: top + 12, left: 16, right: 80 }, children: [
    txt("brand-k", "Kino", "Kino", { style: "h4", bold: true }), txt("brand-c", "Clásicos", "Clásicos", { style: "h4", bold: true, color: "primary" }),
  ],
});

function hero(d, x) {
  const [mes, men] = metaLine(d, x.names);
  return {
    type: "Stack", key: "hero", height: HERO_H, background: "surfaceVariant", children: [
      { type: "Image", key: "hero-img", url: picOf(d, true), fit: "cover", alt: titleEs(d), altEn: titleEn(d), positioned: FILL },
      ...(x.immersive ? [{ type: "Image", key: "hero-top", url: SCRIM_TOP, fit: "cover", alt: "", altEn: "", positioned: { left: 0, right: 0, top: 0, height: 120 } }, brand(x.top)] : []),
      scrimDown("hero-scrim", 240),
      {
        type: "Column", key: "hero-c", gap: 8, positioned: { left: 16, right: 16, bottom: 16 }, children: [
          txt("hero-tag", "FUNCIÓN DE ESTA NOCHE", "TONIGHT'S SCREENING", { style: "label", bold: true, color: "primary" }),
          txt("hero-t", titleEs(d), titleEn(d), { style: "h1", bold: true, maxLines: 2 }),
          txt("hero-m", mes, men, { style: "caption", color: "muted", maxLines: 2 }),
          tags("hero-tags", d),
          actions("hero-b", d, x.mine.has(d.id)),
        ],
      },
    ],
  };
}

/** Seguir viendo: what the person started here (playerEvent's record), with a bar and «Quedan …». */
function contRow(c, i) {
  const d = c.d, left = Math.max(0, (c.dur - c.pos) / 1000);
  return {
    type: "Row", key: "cv" + i, gap: 12, padding: 8, borderRadius: "large", background: "surface", crossAxisAlignment: "center", onTap: playGo(d), children: [
      { type: "Image", key: "cvi" + i, url: picOf(d, true), width: 96, aspect: "16:9", fit: "cover", borderRadius: "medium", alt: titleEs(d), altEn: titleEn(d) },
      {
        type: "Column", key: "cvc" + i, flex: 1, gap: 4, children: [
          txt("cvt" + i, titleEs(d), titleEn(d), { style: "p", bold: true, maxLines: 1 }),
          { type: "LinearProgressIndicator", key: "cvb" + i, value: Math.min(1, Math.max(0, c.pos / c.dur)) },
          {
            type: "Row", key: "cvr" + i, gap: 4, crossAxisAlignment: "center", children: [
              pic("cvk" + i, ICON.clock, 16, "", ""),
              txt("cvq" + i, `Quedan ${dur(left) || "1 min"}`, `${dur(left) || "1 min"} left`, { style: "caption", color: "muted" }),
            ],
          },
        ],
      },
    ],
  };
}

/** Cartelera de la semana: big cards (240 wide) with the still, the tag and the line. */
function weekCard(d, i, x) {
  const short = (x.sum.shorts || []).includes(d.id);
  const [tes, ten] = i === 0 ? ["ESTRENO EN LA SALA", "PREMIERE"] : short ? ["CORTO DE LA SEMANA", "SHORT OF THE WEEK"] : ["EN CARTELERA", "NOW SHOWING"];
  const [mes, men] = metaLine(d, x.names, { silent: false });
  return {
    type: "Column", key: "wk" + i, width: 240, borderRadius: "large", background: "surface", onTap: openFilm(d.id), children: [
      {
        type: "Stack", key: "wks" + i, height: 120, children: [
          { type: "Image", key: "wki" + i, url: picOf(d, true), fit: "cover", alt: titleEs(d), altEn: titleEn(d), positioned: FILL },
          { type: "Row", key: "wkg" + i, padding: { x: 8, y: 4 }, borderRadius: "small", background: "primary", positioned: { top: 8, left: 8 }, children: [txt("wkgt" + i, tes, ten, { style: "label", bold: true })] },
        ],
      },
      {
        type: "Column", key: "wkc" + i, padding: { x: 12, y: 12 }, gap: 4, children: [
          txt("wkt" + i, titleEs(d), titleEn(d), { style: "h4", bold: true, maxLines: 2 }),
          txt("wkm" + i, mes, men, { style: "caption", color: "muted", maxLines: 1 }),
        ],
      },
    ],
  };
}

const sideways = (key, gap, children) => ({ type: "SingleChildScrollView", key, direction: "horizontal", padding: { x: 16 }, children: [{ type: "Row", key: key + "-r", gap, crossAxisAlignment: "start", children }] });

/** A poster of the decade row: 96 x 160 with the year on it and the title at its foot, the director under it. */
function poster(d, i) {
  return {
    type: "Column", key: "dp" + i, width: 96, gap: 4, onTap: openFilm(d.id), children: [
      {
        type: "Stack", key: "dps" + i, width: 96, height: 160, borderRadius: "medium", background: "surfaceVariant", children: [
          { type: "Image", key: "dpi" + i, url: picOf(d, false), fit: "cover", alt: titleEs(d), altEn: titleEn(d), positioned: FILL },
          scrimDown("dpf" + i, 80),
          { type: "Row", key: "dpy" + i, padding: { x: 4, y: 4 }, borderRadius: "small", background: "surface", positioned: { top: 8, left: 8 }, children: [txt("dpyt" + i, String(d.y || "—"), String(d.y || "—"), { style: "label", bold: true })] },
          txt("dpt" + i, titleEs(d), titleEn(d), { style: "caption", bold: true, maxLines: 3, positioned: { left: 8, right: 8, bottom: 8 } }),
        ],
      },
      ...(surname(d.d && d.d[0]) ? [txt("dpd" + i, surname(d.d[0]), surname(d.d[0]), { style: "caption", color: "muted", maxLines: 1 })] : []), // an empty text is dropped
    ],
  };
}

// «Después» has no list of its own in browse: its «Ver todo» opens the 1960s, the first decade it holds
const decadeRef = (dec) => `decade:${dec}`;
const decadeTitle = (dec) => (dec === "later" ? ["Después de 1960", "From 1960"] : dec === "early" ? ["Antes de 1900", "Before 1900"] : [`Años ${dec}`, `The ${dec}s`]);
const decadeLabel = (k) => (k === "later" ? ["Después", "Later"] : k === "early" ? ["Antes", "Before"] : [k, k + "s"]);

/** The design's decade pills: tappable boxes (gold when chosen, outlined otherwise) in a sideways row. */
const decPills = (dec) => ({
  type: "SingleChildScrollView", key: "decChips", direction: "horizontal", padding: { x: 16, bottom: 12 }, children: [{
    type: "Row", key: "dec", gap: 8, crossAxisAlignment: "center", children: DECADES.map((k) => {
      const on = k === dec, [es, en] = decadeLabel(k);
      return {
        type: "Row", key: "dec-" + k, padding: { x: 16, y: 8 }, borderRadius: "full", onTap: { event: "dec", arg: k },
        ...(on ? { background: "primary" } : { border: { width: 1, color: "muted" } }), children: [txt("decl-" + k, es, en, { style: "p", bold: true })],
      };
    }),
  }],
});

function director(a, i) {
  return {
    type: "Column", key: "dr" + i, width: 64, gap: 4, crossAxisAlignment: "center", onTap: { go: { browse: { ref: `director:${a.q}`, title: a.name, titleEn: a.name } } }, children: [
      {
        type: "Image", key: "dri" + i, url: a.img, width: 64, height: 64, fit: "cover", borderRadius: "full", alt: a.name, altEn: a.name,
        fallback: { type: "Column", key: "drf" + i, width: 64, height: 64, borderRadius: "full", background: "surfaceVariant", crossAxisAlignment: "center", mainAxisAlignment: "center", children: [txt("drn" + i, initials(a.name), initials(a.name), { style: "h4", bold: true })] },
      },
      txt("drs" + i, surname(a.name), surname(a.name), { style: "caption", bold: true, maxLines: 1, textAlign: "center" }),
    ],
  };
}

/** Géneros: two columns of blocks with their counts; the fills alternate (Kino paints by role, not by the design's hues). */
function genres(sum) {
  const list = (sum.genres || []).filter((g) => g.count > 0);
  const rows = [];
  for (let i = 0; i < list.length; i += 2) {
    rows.push({
      type: "Row", key: "gr" + i, gap: 12, children: list.slice(i, i + 2).map((g, j) => ({
        type: "Row", key: "g-" + g.key, flex: 1, padding: 16, borderRadius: "large", crossAxisAlignment: "center", background: (i / 2 + j) % 2 ? "primaryContainer" : "surfaceVariant",
        onTap: { go: { browse: { ref: `genre:${g.key}`, title: g.es, titleEn: g.en || g.es } } },
        children: [txt("gn-" + g.key, g.es, g.en || g.es, { style: "p", bold: true, flex: 1, maxLines: 1 }), txt("gc-" + g.key, count(g.count, "."), count(g.count, ","), { style: "caption", color: "muted" })],
      })),
    });
  }
  return { type: "Column", key: "genres", gap: 12, padding: { x: 16 }, children: rows };
}

/** The pin card (as the Lector's): phone only, one answer ever. */
export const pinCard = () => ({
  type: "Column", key: "pin", background: "surfaceVariant", borderRadius: "large", padding: 16, gap: 12, margin: { x: 16, top: 16 }, children: [
    { type: "Row", key: "pin-r", gap: 12, crossAxisAlignment: "center", children: [pic("pin-i", ICON.homeAdd, 32, "Pantalla de inicio", "Home screen"), txt("pin-h", "Agrega Kino Clásicos a tu pantalla de inicio", "Add Kino Clásicos to your home screen", { style: "p", bold: true, flex: 1 })] },
    txt("pin-s", "Ábrelo de un toque, sin buscarlo en Kino.", "Open it with one tap, without looking for it in Kino.", { style: "caption", color: "muted" }),
    {
      type: "Row", key: "pin-b", fill: true, mainAxisAlignment: "end", gap: 8, children: [
        { type: "TextButton", key: "pin-no", labelText: "Ahora no", labelTextEn: "Not now", onPressed: { event: "pinNo" } },
        { type: "ElevatedButton", key: "pin-yes", icon: "add", labelText: "Agregar", labelTextEn: "Add", onPressed: { event: "pinYes" } },
      ],
    },
  ],
});

/** The Sala's nodes, in the scroll's order. */
export function salaNodes(x) {
  const sum = x.sum;
  const dirs = (sum.directors || []).slice(0, 15);
  return [
    ...(x.hero ? [hero(x.hero, x)] : [{ type: "SizedBox", key: "heroGap", height: upScale((x.top | 0) + 16) }]),
    ...(x.pin ? [pinCard()] : []),
    ...(x.cont.length ? [head("h-cont", "Seguir viendo", "Continue watching"), { type: "Column", key: "cont", gap: 8, padding: { x: 16 }, children: x.cont.map(contRow) }] : []),
    ...(x.week.length ? [head("h-week", "Cartelera de la semana", "This week's bill"), sideways("week", 12, x.week.map((d, i) => weekCard(d, i, x)))] : []),
    head("h-dec", "Por décadas", "By decade", { go: { browse: { ref: decadeRef(x.dec), title: decadeTitle(x.dec)[0], titleEn: decadeTitle(x.dec)[1] } } }),
    decPills(x.dec),
    ...(x.decade.length ? [sideways("decRow", 12, x.decade.map(poster))] : [txt("decNone", "Sin películas de esta década.", "No films from this decade.", { style: "caption", color: "muted", padding: { x: 16 } })]),
    ...(dirs.length ? [head("h-dir", "Directores", "Directors"), sideways("dirs", 12, dirs.map(director))] : []),
    ...((sum.genres || []).length ? [head("h-gen", "Géneros", "Genres"), genres(sum)] : []),
    { type: "SizedBox", key: "salaEnd", height: 24 },
  ];
}
