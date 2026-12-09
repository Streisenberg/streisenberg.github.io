#!/usr/bin/env node
/**
 * Checks the built site (./out) for broken internal links and missing files.
 * Run after `npm run build`:  npm run check:links
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const out = resolve(dirname(fileURLToPath(import.meta.url)), "..", "out");
if (!existsSync(out)) {
  console.error("No ./out folder. Run `npm run build` first.");
  process.exit(1);
}

const pages = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (name.endsWith(".html")) pages.push(path);
  }
})(out);

const exists = (url) => {
  const path = join(out, decodeURIComponent(url));
  if (!existsSync(path)) return false;
  return statSync(path).isDirectory() ? existsSync(join(path, "index.html")) : true;
};

let checked = 0;
const broken = [];
for (const page of pages) {
  const html = readFileSync(page, "utf8");
  const urls = new Set();
  for (const m of html.matchAll(/\b(?:href|src)="([^"]+)"/g)) urls.add(m[1]);
  for (const m of html.matchAll(/\bsrcset="([^"]+)"/gi)) for (const part of m[1].split(",")) urls.add(part.trim().split(/\s+/)[0]);
  for (const raw of urls) {
    const url = raw.replace(/&amp;/g, "&").split("#")[0].split("?")[0];
    if (!url.startsWith("/") || url.startsWith("//")) continue; // external, mailto, anchors
    checked++;
    if (!exists(url)) broken.push(`${page.slice(out.length)}  ->  ${raw}`);
  }
}

// files the scripts load at run time
for (const file of readdirSync(join(out, "points"))) checked++;
for (const needed of ["points/globe.bin", "og.jpg", "robots.txt", "sitemap.xml", "404.html"]) {
  checked++;
  if (!existsSync(join(out, needed))) broken.push(`missing file: /${needed}`);
}

if (broken.length) {
  console.error(`${broken.length} broken of ${checked} checked:\n` + broken.join("\n"));
  process.exit(1);
}
console.log(`${pages.length} pages, ${checked} internal links and files: all present.`);
