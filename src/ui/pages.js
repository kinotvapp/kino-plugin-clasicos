// Buscar, Mi lista, a film's page and the «Preparando el catálogo…» state.
import { SCRIM_TOP } from "../art.js";
import { FILL, txt, titleEs, titleEn, metaLine, licence, dur, scrimDown, picOf, openFilm } from "./parts.js";
import { actions, tags } from "./sala.js";

/** A grid of posters (search results, Mi lista); a tap opens the film's page. */
export function grid(key, list) {
  return {
    type: "GridView", key, columns: { compact: 3, medium: 4, expanded: 6 }, gap: 12, padding: { x: 16 }, children: list.map((d, i) => ({
      type: "Column", key: key + "c" + i, gap: 4, onTap: openFilm(d.id), children: [
        {
          type: "Image", key: key + "i" + i, url: picOf(d, false), aspect: "2:3", fit: "cover", borderRadius: "medium", alt: titleEs(d), altEn: titleEn(d),
          fallback: { type: "Column", key: key + "f" + i, padding: 8, background: "surfaceVariant", borderRadius: "medium", children: [txt(key + "ft" + i, titleEs(d), titleEn(d), { style: "caption", bold: true, maxLines: 4 })] },
        },
        txt(key + "t" + i, titleEs(d), titleEn(d), { style: "caption", bold: true, maxLines: 2 }),
        txt(key + "y" + i, String(d.y || ""), String(d.y || ""), { style: "label", color: "muted" }),
      ],
    })),
  };
}

export function buscarNodes(s, found) {
  const box = {
    type: "Column", key: "qBox", padding: 16, children: [{
      type: "TextField", key: "q", kind: "search", labelText: "Buscar en Kino Clásicos", labelTextEn: "Search Kino Clásicos",
      hintText: "Título de la película", hintTextEn: "Film title", value: s.q || "",
      onSubmitted: { event: "search" }, trailingIcon: "search", trailingLabel: "Buscar", trailingLabelEn: "Search", onTrailingTap: { event: "search" },
    }],
  };
  if (!s.q) return [box, { type: "emptyState", key: "qHint", icon: "search", title: "Busca una película", titleEn: "Find a film", text: "Miles de clásicos de dominio público y con licencia libre, de Wikimedia Commons.", textEn: "Thousands of public-domain and freely licensed classics, from Wikimedia Commons." }];
  if (!found.length) return [box, { type: "emptyState", key: "qNone", icon: "search", title: "Sin resultados", titleEn: "No results", text: "Prueba con otra palabra: se busca en el título en español y en inglés.", textEn: "Try another word: both the Spanish and the English titles are searched." }];
  return [box, grid("qr", found)];
}

export function listaNodes(mine, total, from, prev, next) {
  if (!total) return [{ type: "emptyState", key: "lEmpty", icon: "bookmark", title: "Tu lista está vacía", titleEn: "Your list is empty", text: "Toca «Mi lista» en una película para guardarla aquí.", textEn: "Tap «My list» on a film to keep it here." }];
  const range = prev || next ? ` · ${from + 1}–${from + mine.length}` : "";
  const btn = (key, es, en, arg) => ({ type: "Button", key, labelText: es, labelTextEn: en, variant: "secondary", onPressed: { event: "listaPage", arg } });
  return [
    txt("lCount", `${total} películas${range}`, `${total} films${range}`, { style: "caption", color: "muted", padding: { x: 16, y: 8 } }),
    grid("ml", mine),
    ...(prev || next ? [{ type: "Row", key: "lPages", padding: 16, gap: 8, mainAxisAlignment: "center", children: [...(prev ? [btn("lPrev", "Anteriores", "Previous", "prev")] : []), ...(next ? [btn("lNext", "Siguientes", "Next", "next")] : [])] }] : []),
  ];
}

const fact = (key, es, en, ves, ven) => ({
  type: "Row", key, gap: 12, children: [txt(key + "-k", es, en, { style: "caption", color: "muted", width: 96 }), txt(key + "-v", ves, ven == null ? ves : ven, { style: "caption", flex: 1 })],
});

/** A film's page: the picture, its data and description, the licence with author and «Wikimedia Commons», Ver ahora / Mi lista. */
export function filmNodes(d, x) {
  const [mes, men] = metaLine(d, x.names);
  const [les, len] = licence(d.lic);
  const gs = (d.g || []).map((k) => x.names[k]).filter(Boolean);
  const subs = [...new Set(d.sub || [])].map((l) => l.toUpperCase()).join(", ");
  const page = `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(String(d.f || "").replace(/ /g, "_"))}`;
  return [
    {
      type: "Stack", key: "fHero", height: 320, background: "surfaceVariant", children: [
        { type: "Image", key: "fImg", url: picOf(d, true), fit: "cover", alt: titleEs(d), altEn: titleEn(d), positioned: FILL },
        ...(x.immersive ? [{ type: "Image", key: "fTop", url: SCRIM_TOP, fit: "cover", alt: "", altEn: "", positioned: { left: 0, right: 0, top: 0, height: 120 } }] : []),
        scrimDown("fScrim", 160),
        { type: "Column", key: "fBackBox", width: 40, height: 40, borderRadius: "full", background: "surface", crossAxisAlignment: "center", mainAxisAlignment: "center", positioned: { top: (x.top | 0) + 8, left: 12 }, onTap: { event: "back" }, children: [{ type: "Icon", key: "fBack", name: "arrow_back" }] },
      ],
    },
    {
      type: "Column", key: "fBody", gap: 12, padding: { x: 16, bottom: 24 }, children: [
        txt("fT", titleEs(d), titleEn(d), { style: "h1", bold: true }),
        txt("fM", mes, men, { style: "caption", color: "muted" }),
        tags("fTags", d),
        actions("fAct", d, x.mine.has(d.id)),
        ...(d.desc && (d.desc.es || d.desc.en) ? [txt("fDesc", d.desc.es || d.desc.en, d.desc.en || d.desc.es, { style: "p" })] : []),
        {
          type: "Column", key: "fFacts", gap: 8, children: [
            ...(d.d && d.d.length ? [fact("fDir", "Dirección", "Director", d.d.join(", "))] : []),
            ...(d.y ? [fact("fYear", "Año", "Year", String(d.y))] : []),
            ...(d.dur ? [fact("fDur", "Duración", "Length", dur(d.dur))] : []),
            ...(gs.length ? [fact("fGen", "Género", "Genre", gs.map((g) => g[0]).join(", "), gs.map((g) => g[1]).join(", "))] : []),
            ...(subs ? [fact("fSub", "Subtítulos", "Subtitles", subs)] : []),
            ...(d.sil ? [fact("fSil", "Sonido", "Sound", "Muda", "Silent")] : []),
          ],
        },
        {
          type: "Column", key: "fLic", gap: 4, padding: 12, borderRadius: "large", background: "surface", children: [
            txt("fLicT", `Licencia: ${les}`, `Licence: ${len}`, { style: "caption", bold: true }),
            ...(d.by ? [txt("fBy", `Autor: ${d.by}`, `Author: ${d.by}`, { style: "caption", color: "muted", maxLines: 3 })] : []),
            txt("fSrc", "Fuente: Wikimedia Commons", "Source: Wikimedia Commons", { style: "caption", color: "muted" }),
            { type: "TextButton", key: "fCommons", labelText: "Ver en Wikimedia Commons", labelTextEn: "View on Wikimedia Commons", icon: "open_in_new", onPressed: { go: { url: { href: page, title: "Wikimedia Commons" } } } },
          ],
        },
      ],
    },
  ];
}

/** While the catalog is not in Kino yet: its progress, and the error with «Reintentar» when a step failed. */
export function preparingNodes(prep) {
  const p = prep || {};
  return [{
    type: "Column", key: "prepBox", gap: 16, padding: { x: 24, top: 48, bottom: 24 }, children: [
      { type: "Row", key: "prepBrand", gap: 4, children: [txt("prepK", "Kino", "Kino", { style: "h2", bold: true }), txt("prepC", "Clásicos", "Clásicos", { style: "h2", bold: true, color: "primary" })] },
      txt("prepT", "Preparando el catálogo…", "Preparing the catalog…", { style: "h4", bold: true }),
      { type: "LinearProgressIndicator", key: "prepBar", ...(Number(p.progress) > 0 ? { value: Math.min(1, Number(p.progress)) } : {}) }, // no value: indeterminate
      txt("prepS", "Kino guarda la lista de miles de películas para buscarlas y abrirlas al instante. Pasa una sola vez.", "Kino keeps the list of thousands of films to search and open them at once. It happens only once.", { style: "caption", color: "muted" }),
      ...(p.error ? [
        txt("prepE", "No se pudo bajar el catálogo. Revisa la conexión.", "The catalog could not be downloaded. Check the connection.", { style: "caption", color: "error" }),
        { type: "Button", key: "prepRetry", labelText: "Reintentar", labelTextEn: "Retry", variant: "primary", onPressed: { event: "prep" } },
      ] : []),
    ],
  }];
}
