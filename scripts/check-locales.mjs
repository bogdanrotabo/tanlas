#!/usr/bin/env node
/**
 * The dictionaries have to agree with each other and with the page.
 *
 *   node scripts/check-locales.mjs
 *
 * A missing key does not break anything a visitor can see as broken: the
 * page simply keeps the English it was written with, in the middle of a
 * Finnish paragraph, and nobody hears about it. So it is checked here:
 *
 *   1. every locale has exactly the keys en.json has, none empty;
 *   2. the languages listed in lang.js, in i18n.js and present in /locales
 *      are the same set, and each has its flag;
 *   3. every key the markup asks for exists;
 *   4. product names are never translated;
 *   5. every language has its own pages, with its canonical and hreflang.
 */
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const bad = [];
const read = (f) => readFileSync(join(root, f), "utf8");

const flat = (obj, prefix = "") =>
  Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === "object" ? flat(v, prefix + k + ".") : [[prefix + k, v]]);

const en = Object.fromEntries(flat(JSON.parse(read("locales/en.json"))));
const keys = Object.keys(en);

const files = readdirSync(join(root, "locales")).filter((f) => f.endsWith(".json")).sort();
const onDisk = files.map((f) => f.replace(".json", ""));

// Names that belong to somebody's product and stay as they are everywhere.
const FIXED = ["Geberit", "GIS", "Duofix", "Mepla", "FlowFit", "Silent-db20", "PEX-Al-PEX", "AquaClean", "COMPLETE", "Tanlas Modul"];

for (const code of onDisk) {
  let dict;
  try { dict = Object.fromEntries(flat(JSON.parse(read(`locales/${code}.json`)))); }
  catch (e) { bad.push(`${code}.json does not parse: ${e.message}`); continue; }
  for (const k of keys) {
    if (!(k in dict)) bad.push(`${code}: missing ${k}`);
    else if (typeof dict[k] !== "string" || !dict[k].trim()) bad.push(`${code}: empty ${k}`);
  }
  for (const k of Object.keys(dict)) if (!(k in en)) bad.push(`${code}: unknown key ${k}`);
  for (const k of keys) {
    for (const name of FIXED) {
      if (en[k].includes(name) && dict[k] && !dict[k].includes(name)) bad.push(`${code}: ${k} lost the name "${name}"`);
    }
  }
}

const listIn = (file, re) => {
  const m = re.exec(read(file));
  return m ? [...m[1].matchAll(/"([a-z]{2})"/g)].map((x) => x[1]) : [];
};
const fromLang = listIn("lang.js", /var CODES = \[([\s\S]*?)\];/);
const i18n = read("i18n.js");
const fromMenu = [...i18n.matchAll(/code: "([a-z]{2})",\s*name: "[^"]+",\s*flag: "([a-z]{2})"/g)].map((m) => ({ code: m[1], flag: m[2] }));

const same = (a, b) => a.length === b.length && [...a].sort().join() === [...b].sort().join();
if (!same(fromLang, onDisk)) bad.push(`lang.js lists ${fromLang.length} languages, /locales has ${onDisk.length}`);
if (!same(fromMenu.map((l) => l.code), onDisk)) bad.push(`i18n.js lists ${fromMenu.length} languages, /locales has ${onDisk.length}`);
for (const l of fromMenu) if (!existsSync(join(root, "flags", l.flag + ".png"))) bad.push(`no flag for ${l.code} (flags/${l.flag}.png)`);

for (const page of ["index.html", "404.html"]) {
  const html = read(page);
  if (html.includes("data-i18n-html")) bad.push(`${page} uses data-i18n-html, which i18n.js deliberately does not support`);
  for (const m of html.matchAll(/data-i18n(?:-placeholder|-label)?="([^"]+)"/g)) {
    if (!(m[1] in en)) bad.push(`${page} asks for ${m[1]}, which no dictionary has`);
  }
}
for (const m of read("app.js").matchAll(/"@([a-z_]+\.[a-z0-9_]+)"/g)) {
  if (!(m[1] in en)) bad.push(`app.js asks for ${m[1]}, which no dictionary has`);
}

// Every language has its own pages, written by scripts/build-pages.py, each
// in its language, under its own canonical, listing all the others.
for (const code of onDisk) {
  for (const [page, sub] of [["index.html", ""], ["planer/index.html", "planer/"]]) {
    const file = code === "de" ? page : `${code}/${page}`;
    if (!existsSync(join(root, file))) { bad.push(`${file} is missing: run python scripts/build-pages.py`); continue; }
    const html = read(file);
    const canonical = `https://tanlas.ch/${code === "de" ? "" : code + "/"}${sub}`;
    if (!html.includes(`<html lang="${code}"`)) bad.push(`${file} is not in ${code}: run python scripts/build-pages.py`);
    if (!html.includes(`<link rel="canonical" href="${canonical}">`)) bad.push(`${file} has the wrong canonical`);
    if ((html.match(/hreflang="/g) || []).length !== onDisk.length + 1) bad.push(`${file} does not list all ${onDisk.length} languages: run python scripts/build-pages.py`);
  }
}

if (bad.length) {
  for (const b of bad) console.error("check: " + b);
  process.exit(1);
}
console.log(`check: ${onDisk.length} languages, ${keys.length} strings each — all present.`);
