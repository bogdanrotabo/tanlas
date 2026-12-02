#!/usr/bin/env node
/**
 * Draws the pictures that cannot be SVG: the card a shared link shows
 * (og-image.png) and the icons for a phone's home screen and for browsers
 * that do not take an SVG favicon.
 *
 *   SHARP_FROM=C:/dev/topten/package.json node scripts/make-images.mjs
 *
 * The wall in the card is not redrawn here. It is lifted out of index.html,
 * so the card shows the same wall as the page and cannot drift from it.
 * sharp is not a dependency of this site (the site has none); SHARP_FROM
 * names any project that has it installed.
 */
import { readFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(process.env.SHARP_FROM || import.meta.url);
const sharp = require("sharp");

const html = readFileSync(join(root, "index.html"), "utf8");
const wall = (/<g id="wallArt">[\s\S]*?\n {10}<\/g>\n/.exec(html) || [""])[0];
if (!wall) throw new Error("wallArt not found in index.html");

const FONT = "Segoe UI, Helvetica Neue, Arial, sans-serif";

const og = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <radialGradient id="glow" cx="72%" cy="34%" r="70%">
      <stop offset="0" stop-color="#17525a"/><stop offset=".6" stop-color="#0c2b30"/><stop offset="1" stop-color="#071c20"/>
    </radialGradient>
    <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
      <path d="M40 0H0V40" fill="none" stroke="#ffffff" stroke-opacity=".06" stroke-width="1"/>
    </pattern>
    <pattern id="hatchA" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="12" stroke="#ffffff" stroke-opacity=".09"/></pattern>
    <pattern id="hatchB" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><line x1="0" y1="0" x2="0" y2="12" stroke="#ffffff" stroke-opacity=".09"/></pattern>
    <style>
      .w-floor line{stroke:#ffffff;stroke-opacity:.5;stroke-width:1.5}
      .w-floor path{stroke:#ffffff;stroke-opacity:.2;fill:none}
      .in-premium{display:none}
      .w-frame rect{fill:#1d4d55;stroke:#d3dee1;stroke-width:1.6}
      .w-el rect,.w-el line,.w-el circle{fill:none;stroke:#eef5f6;stroke-width:1.7}
      .w-el .w-elframe{stroke:#01beb8;stroke-width:2}
      .w-el .w-cistern{fill:#ffffff;fill-opacity:.14}
      .w-el .w-window{fill:#ffffff;fill-opacity:.12;stroke:#01beb8;stroke-width:2.2}
      .w-el .w-panel{fill:#ffffff;fill-opacity:.12}
      .w-el .w-bar{fill:#01beb8;stroke:none}
      .w-el .w-bolt,.w-el .w-dark{fill:#08191c}
      .w-el .w-valve{fill:#9fb1b6}
      .w-el .w-port,.w-el .w-knob{fill:#ffffff;stroke:#08191c;stroke-width:1.5}
      .w-el .w-lever{fill:#ffffff;stroke:none}
      .w-water path{fill:none;stroke:#01beb8;stroke-width:7;stroke-linecap:round;stroke-linejoin:round}
      .w-waste path{fill:none;stroke:#8a9aa0;stroke-width:12;stroke-linecap:round;stroke-linejoin:round}
      .w-waste circle{fill:#0c2b30;stroke:#8a9aa0;stroke-width:7}
      .w-sleeve path{stroke:#01beb8;stroke-opacity:.3;stroke-width:26}
      .w-heat path{fill:none;stroke:#ffb454;stroke-width:4.5;stroke-linecap:round;stroke-linejoin:round}
      .w-prep rect{fill:#0c2b30;stroke:#ffb454;stroke-width:1.7}
      .w-prep path{fill:none;stroke:#ffb454;stroke-width:1.7}
    </style>
  </defs>
  <rect width="1200" height="630" fill="url(#glow)"/>
  <rect width="1200" height="630" fill="url(#grid)"/>
  <rect x="64" y="64" width="6" height="150" fill="#01beb8"/>
  <text x="96" y="124" font-family="${FONT}" font-size="60" font-weight="800" letter-spacing="2"><tspan fill="#01beb8">TANLAS</tspan><tspan fill="#ffffff" dx="16">MODUL</tspan></text>
  <text x="96" y="176" font-family="${FONT}" font-size="26" font-weight="600" fill="#ffffff" fill-opacity=".72" letter-spacing="4">SCHAFFHAUSEN / SCHWEIZ</text>
  <text x="96" y="470" font-family="${FONT}" font-size="46" font-weight="800" fill="#ffffff" letter-spacing="1">VORGEFERTIGTE</text>
  <text x="96" y="524" font-family="${FONT}" font-size="46" font-weight="800" fill="#ffffff" letter-spacing="1">SANITÄRWÄNDE</text>
  <text x="96" y="574" font-family="${FONT}" font-size="34" font-weight="300" fill="#ffffff" letter-spacing="1">NACH MASS</text>
  <g transform="translate(648 40) scale(.76)">${wall.replace(/id="wallArt"/, "")}</g>
</svg>`;

const icon = readFileSync(join(root, "favicon.svg"));

mkdirSync(join(root, "icons"), { recursive: true });
await sharp(Buffer.from(og)).png({ compressionLevel: 9 }).toFile(join(root, "og-image.png"));
await sharp(icon, { density: 400 }).resize(180, 180).png().toFile(join(root, "icons", "apple-touch-icon.png"));
await sharp(icon, { density: 400 }).resize(32, 32).png().toFile(join(root, "icons", "favicon-32.png"));
await sharp(icon, { density: 400 }).resize(192, 192).png().toFile(join(root, "icons", "icon-192.png"));
await sharp(icon, { density: 800 }).resize(512, 512).png().toFile(join(root, "icons", "icon-512.png"));
// The maskable icon is cut to a circle or a squircle by the phone, so the
// mark sits inside the middle 80% (the "safe zone") on the same background.
const maskable = icon.toString().replace(/<path/, '<g transform="translate(6.4 6.4) scale(.8)"><path').replace(/<\/svg>/, "</g></svg>");
await sharp(Buffer.from(maskable), { density: 800 }).resize(512, 512).png().toFile(join(root, "icons", "icon-512-maskable.png"));
console.log("og-image.png, icons/apple-touch-icon.png, icons/favicon-32.png, icons/icon-192.png, icons/icon-512.png, icons/icon-512-maskable.png");
