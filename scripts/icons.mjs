// Rasterizes assets/icon.svg to icon.png (512x512). Run: npm run icons
import { readFileSync, writeFileSync } from "node:fs";
import { Resvg } from "@resvg/resvg-js";

const svg = readFileSync(new URL("../assets/icon.svg", import.meta.url), "utf8");
writeFileSync(new URL("../icon.png", import.meta.url), new Resvg(svg, { fitTo: { mode: "width", value: 512 } }).render().asPng());
