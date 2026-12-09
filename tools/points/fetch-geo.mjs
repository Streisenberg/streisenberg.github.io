#!/usr/bin/env node
/**
 * fetch-geo.mjs — download the open map data that bake.mjs needs for the three
 * real places (the Bosphorus, downtown Houston, the MD Anderson campus).
 *
 * The downloaded files are kept in ./data, so this only needs running again to
 * refresh them. Files that already exist are left alone; pass --force to redo.
 *
 *   node fetch-geo.mjs
 *
 * Sources and the credit each one asks for are listed in places.mjs.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PLACES, SOURCES, tileRange, M_PER_DEG_LAT, mPerDegLon } from './places.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FORCE = process.argv.includes('--force');
const HEADERS = { 'User-Agent': 'points-bake/1.0 (static site build tool)' };
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const exists = (f) => fs.access(f).then(() => true, () => false);

async function tile(source, z, x, y) {
  const file = path.join(HERE, source.file(z, x, y));
  if (!FORCE && (await exists(file))) return 'kept';
  const res = await fetch(source.url(z, x, y), { headers: HEADERS });
  if (!res.ok || !/image/.test(res.headers.get('content-type') || '')) throw new Error(`${source.url(z, x, y)} -> ${res.status}`);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, Buffer.from(await res.arrayBuffer()));
  return 'fetched';
}

async function tiles(name, source, range) {
  let fetched = 0, kept = 0;
  for (let x = range.x0; x <= range.x1; x++)
    for (let y = range.y0; y <= range.y1; y++) (await tile(source, range.z, x, y)) === 'kept' ? kept++ : fetched++;
  console.log(`${name}: ${fetched} tiles fetched, ${kept} already here (zoom ${range.z})`);
}

/** Keep only what the bake reads, so the files in the repo stay small. */
function compact(osm) {
  const TAGS = ['building', 'building:part', 'height', 'min_height', 'building:levels', 'building:min_level', 'name', 'operator'];
  const round = (g) => g?.map((p) => [+p.lat.toFixed(6), +p.lon.toFixed(6)]);
  return {
    licence: 'Map data © OpenStreetMap contributors, Open Database License (ODbL)',
    fetched: new Date().toISOString().slice(0, 10),
    elements: (osm.elements || []).map((e) => ({
      type: e.type,
      id: e.id,
      tags: Object.fromEntries(TAGS.filter((k) => e.tags?.[k] !== undefined).map((k) => [k, e.tags[k]])),
      ...(e.geometry ? { geometry: round(e.geometry) } : {}),
      ...(e.members ? { members: e.members.filter((m) => m.geometry).map((m) => ({ role: m.role, geometry: round(m.geometry) })) } : {}),
    })),
  };
}

async function buildings(name, place) {
  const file = path.join(HERE, SOURCES.osm.file(place.osm));
  if (!FORCE && (await exists(file))) return console.log(`${name}: buildings already here`);
  const r = place.radius * 1.5;
  const dLat = r / M_PER_DEG_LAT, dLon = r / mPerDegLon(place.centre.lat);
  const box = [place.centre.lat - dLat, place.centre.lon - dLon, place.centre.lat + dLat, place.centre.lon + dLon].map((v) => v.toFixed(5)).join(',');
  const query = `[out:json][timeout:120];(way["building"](${box});relation["building"](${box});way["building:part"](${box});relation["building:part"](${box}););out body geom;`;
  // The public servers are often busy: try each in turn, waiting longer every round.
  for (let round = 0; round < 8; round++) {
    for (const host of OVERPASS) {
      try {
        const res = await fetch(host, { method: 'POST', headers: { ...HEADERS, 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(query) });
        const text = await res.text();
        if (res.ok && text.trimStart().startsWith('{')) {
          const data = compact(JSON.parse(text));
          await fs.mkdir(path.dirname(file), { recursive: true });
          await fs.writeFile(file, JSON.stringify(data));
          return console.log(`${name}: ${data.elements.length} buildings and building parts fetched`);
        }
      } catch {
        /* try the next server */
      }
    }
    await sleep(15000 * (round + 1));
  }
  throw new Error(`${name}: no Overpass server answered. Try again later.`);
}

for (const [name, place] of Object.entries(PLACES)) {
  if (place.terrainZoom) await tiles(`${name} terrain`, SOURCES.terrain, tileRange(place, place.terrainZoom));
  if (place.imagery) await tiles(`${name} imagery`, SOURCES[place.imagery.source], tileRange(place, place.imagery.zoom));
  if (place.osm) await buildings(name, place);
}
