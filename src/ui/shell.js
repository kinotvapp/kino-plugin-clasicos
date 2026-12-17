// The frame: phone immersive (edge to edge, Kino's floating Close), phone with Kino's bar, or TV (tabs on top, no bottom bar).
import * as ICON from "../icons.js";
import { txt, pic } from "./parts.js";

export const NAVS = ["sala", "buscar", "milista"];
const ITEMS = [
  { key: "sala", img: "navSala", label: "Sala", labelEn: "Theater" },
  { key: "buscar", img: "navBuscar", label: "Buscar", labelEn: "Search" },
  { key: "milista", img: "navMilista", label: "Mi lista", labelEn: "My list" },
];
const SIZES = [16, 24, 32, 40, 48, 64, 80, 96];
const sizeUp = (n) => SIZES.find((v) => v >= n) ?? SIZES[SIZES.length - 1];

/** The phone's own header on Buscar and Mi lista (immersive): past the status bar, the tab's name; the end free for Kino's Close. */
const header = (x, nav) => ({
  type: "Column", key: "ihead", children: [
    { type: "SizedBox", key: "itop", height: sizeUp((x.top | 0) + 8) },
    {
      type: "Row", key: "irow", crossAxisAlignment: "center", padding: { start: 16, end: 16, bottom: 8 }, children: [
        txt("ititle", ITEMS.find((i) => i.key === nav).label, ITEMS.find((i) => i.key === nav).labelEn, { style: "h2", bold: true, flex: 1 }),
        { type: "SizedBox", key: "iclose", width: 64 },
      ],
    },
  ],
});

/** The design's bottom bar: our pictures, gold and bold when selected (a NavigationBar only takes Kino's icons). */
const navBar = (x, nav) => ({
  type: "Column", key: "navBar", children: [
    { type: "Divider", key: "navLine" },
    {
      type: "Row", key: "navRow", padding: { top: 8, bottom: 12 }, children: ITEMS.map((i) => ({
        type: "Column", key: "nb-" + i.key, flex: 1, gap: 4, crossAxisAlignment: "center", onTap: { event: "nav", arg: i.key },
        children: [
          pic("nbi-" + i.key, ICON[i.img + (i.key === nav ? "On" : "Off")], 24, i.label, i.labelEn),
          txt("nbt-" + i.key, i.label, i.labelEn, { style: "caption", bold: i.key === nav, color: i.key === nav ? "primary" : "muted" }),
        ],
      })),
    },
    ...(x.immersive && x.bottom > 0 ? [{ type: "SizedBox", key: "navInset", height: sizeUp(x.bottom) }] : []),
  ],
});

/**
 * The screen around [nodes]. [o] = { nav, film (a film's page: no bar, Back returns), prep (no tabs yet), every }.
 * The Sala draws its own brand in the hero, so the immersive phone has no header there.
 */
export function frame(x, nodes, o = {}) {
  const nav = NAVS.includes(o.nav) ? o.nav : "sala";
  const bare = o.film || o.prep;
  const head = x.immersive && !bare && nav !== "sala" ? [header(x, nav)] : [];
  const lead = x.immersive && o.prep ? [{ type: "SizedBox", key: "itop", height: sizeUp((x.top | 0) + 8) }] : [];
  const scroll = { type: "SingleChildScrollView", key: "page-" + (o.film ? "film" : o.prep ? "prep" : nav), children: [...head, ...lead, ...nodes] };
  const back = o.film || (!o.prep && nav !== "sala");
  return {
    type: "Scaffold",
    ...(o.every ? { every: o.every } : {}),
    ...(back ? { onBack: { event: o.film ? "back" : "nav", arg: "sala" } } : {}),
    ...(x.immersive ? { immersive: true } : {
      appBar: {
        type: "AppBar", key: "bar", mergeWithKinoBar: true, dense: true, divider: false,
        leading: { type: "IconButton", key: "closeBtn", icon: "close", labelText: "Cerrar", labelTextEn: "Close", onPressed: { close: true } },
        // the TV has no bottom bar: the sections are tabs on top
        ...(x.tv && !bare
          ? { title: { type: "TabBar", key: "navTabs", value: nav, onChanged: "nav", tabs: ITEMS.map((i) => ({ value: i.key, label: i.label, labelEn: i.labelEn })) } }
          : { title: "Kino Clásicos", titleEn: "Kino Clásicos" }),
      },
    }),
    body: x.tv || bare ? scroll : { type: "Column", key: "root", children: [{ ...scroll, flex: 1 }, navBar(x, nav)] },
  };
}
