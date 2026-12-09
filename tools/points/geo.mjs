/**
 * geo.mjs — formations built from open map data instead of a model:
 *   terrainGroups  a landscape from elevation tiles, coloured by satellite imagery
 *   cityGroups     a district from building footprints and heights
 *
 * Both return groups of candidate points for bake.mjs to thin and merge.
 * Space: x = east, y = up, z = south, in units of the place's radius.
 * Colours are sRGB, 0..1.
 */
import sharp from 'sharp';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PLACES, SOURCES, tileRange, tileXY, M_PER_DEG_LAT, mPerDegLon } from './places.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const norm3 = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const hash01 = (n) => { let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; };
const group = (want = 0, exact = false) => ({ pos: [], col: [], nrm: [], aux: [], want, area: 0, exact });
/** Colour grade in sRGB: gamma below 1 opens the shadows, then saturation and gain. */
const tone = (c, { gamma = 1, sat = 1, gain = 1 } = {}) => {
  const g = c.map((v) => Math.pow(v, gamma));
  const luma = g[0] * 0.299 + g[1] * 0.587 + g[2] * 0.114;
  return g.map((v) => clamp01((luma + (v - luma) * sat) * gain));
};

/* ------------------------------------------------------------------ */
/* Map tiles                                                           */
/* ------------------------------------------------------------------ */

/** Stitch the stored tiles that cover a place into one bitmap with a lat/lon lookup. */
async function mosaic(place, source, zoom) {
  const range = tileRange(place, zoom);
  const W = (range.x1 - range.x0 + 1) * 256, H = (range.y1 - range.y0 + 1) * 256;
  const data = new Uint8Array(W * H * 3);
  for (let tx = range.x0; tx <= range.x1; tx++)
    for (let ty = range.y0; ty <= range.y1; ty++) {
      const file = path.join(HERE, source.file(zoom, tx, ty));
      let tile;
      try {
        tile = await sharp(file).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
      } catch {
        throw new Error(`Missing map tile ${path.relative(HERE, file)}. Run: node fetch-geo.mjs`);
      }
      if (tile.info.width !== 256 || tile.info.height !== 256 || tile.info.channels !== 3) throw new Error(`Unexpected tile format: ${file}`);
      for (let y = 0; y < 256; y++) data.set(tile.data.subarray(y * 768, (y + 1) * 768), (((ty - range.y0) * 256 + y) * W + (tx - range.x0) * 256) * 3);
    }
  const px = (lat, lon) => { const [fx, fy] = tileXY(lat, lon, zoom); return [(fx - range.x0) * 256, (fy - range.y0) * 256]; };
  return { data, W, H, px };
}

function bilinear(field, W, H, px, py) {
  const x = Math.max(0, Math.min(W - 1.001, px - 0.5)), y = Math.max(0, Math.min(H - 1.001, py - 0.5));
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, i = y0 * W + x0;
  return (field[i] * (1 - fx) + field[i + 1] * fx) * (1 - fy) + (field[i + W] * (1 - fx) + field[i + W + 1] * fx) * fy;
}

function rgbAt(m, px, py) {
  const x = Math.max(0, Math.min(m.W - 1, Math.floor(px))), y = Math.max(0, Math.min(m.H - 1, Math.floor(py)));
  const i = (y * m.W + x) * 3;
  return [m.data[i] / 255, m.data[i + 1] / 255, m.data[i + 2] / 255];
}

/* ------------------------------------------------------------------ */
/* Terrain                                                             */
/* ------------------------------------------------------------------ */

/**
 * target:
 *   place        key in PLACES (needs terrainZoom and imagery)
 *   exaggerate   vertical exaggeration (heights are tiny next to the radius)
 *   water        share of the points spent on open water (sparse, dim cells)
 *   landLook     { gamma, sat, gain } grade for the satellite colours
 *   bridges      [{ from: [lat, lon], to: [lat, lon], deck: metres }]
 *   beacons      [{ at: [lat, lon], colour: [r, g, b], height, ring }]  a pin: a column and a ring
 */
export async function terrainGroups(target, rand, COUNT) {
  const place = PLACES[target.place];
  const { lat: lat0, lon: lon0 } = place.centre;
  const R = place.radius, mLon = mPerDegLon(lat0);
  const ex = target.exaggerate ?? 5;

  const tm = await mosaic(place, SOURCES.terrain, place.terrainZoom);
  // Terrarium encoding: metres = R * 256 + G + B / 256 - 32768
  const elev = new Float32Array(tm.W * tm.H);
  for (let i = 0; i < elev.length; i++) elev[i] = tm.data[i * 3] * 256 + tm.data[i * 3 + 1] + tm.data[i * 3 + 2] / 256 - 32768;
  const im = await mosaic(place, SOURCES[place.imagery.source], place.imagery.zoom);

  const latLon = (x, z) => [lat0 - (z * R) / M_PER_DEG_LAT, lon0 + (x * R) / mLon];
  const toXZ = ([lat, lon]) => [((lon - lon0) * mLon) / R, (-(lat - lat0) * M_PER_DEG_LAT) / R];
  const metres = (x, z) => { const [lat, lon] = latLon(x, z); const [px, py] = tm.px(lat, lon); return bilinear(elev, tm.W, tm.H, px, py); };
  const colour = (x, z) => { const [lat, lon] = latLon(x, z); const [px, py] = im.px(lat, lon); return rgbAt(im, px, py); };
  const yOf = (m) => (Math.max(m, 0) * ex) / R;
  const sea = target.seaLevel ?? 0.5;
  // Sea in the picture: dark and blue. Catches harbours the elevation data leaves at a metre or two.
  const looksLikeSea = (c) => c[2] > c[0] * 1.35 && c[2] > c[1] * 1.02 && c[0] + c[1] + c[2] < 0.75;

  const extras = [];

  for (const b of target.bridges || []) {
    const g = group(0, true);
    const [x0, z0] = toXZ(b.from), [x1, z1] = toXZ(b.to);
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(40, Math.round(len * (b.density ?? 1500)));
    const sx = -(z1 - z0) / len, sz = (x1 - x0) / len; // sideways
    for (let i = 0; i < n; i++) {
      const t = (i + rand()) / n, side = (rand() - 0.5) * (b.width ?? 0.006);
      g.pos.push([x0 + (x1 - x0) * t + sx * side, yOf(b.deck ?? 64) + (rand() - 0.5) * 0.002, z0 + (z1 - z0) * t + sz * side]);
      g.col.push(mix3([1, 0.9, 0.74], [1, 0.97, 0.9], rand()));
      g.nrm.push([0, 1, 0]);
      g.aux.push(150 + Math.floor(rand() * 40));
    }
    g.want = n;
    extras.push(g);
  }

  for (const b of target.beacons || []) {
    const g = group(0, true);
    const [x, z] = toXZ(b.at);
    const y0 = yOf(metres(x, z));
    const tall = b.height ?? 0.16, ring = b.ring ?? 0.034;
    const nCol = b.column ?? 150, nRing = b.ringPoints ?? 190, nCore = 60;
    for (let i = 0; i < nCol; i++) {
      const t = (i + rand()) / nCol, a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * 0.0035;
      g.pos.push([x + Math.cos(a) * r, y0 + 0.004 + t * tall, z + Math.sin(a) * r]);
      g.col.push(mix3(mix3(b.colour, [1, 1, 1], 0.35), b.colour, t));
      g.nrm.push([0, 1, 0]);
      g.aux.push(Math.round(168 - 70 * t));
    }
    for (let i = 0; i < nRing; i++) {
      const a = rand() * Math.PI * 2, r = ring * (0.94 + rand() * 0.12);
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      g.pos.push([px, yOf(metres(px, pz)) + 0.006, pz]);
      g.col.push(b.colour);
      g.nrm.push([0, 1, 0]);
      g.aux.push(140);
    }
    for (let i = 0; i < nCore; i++) {
      const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * ring * 0.26;
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      g.pos.push([px, yOf(metres(px, pz)) + 0.007, pz]);
      g.col.push([1, 0.98, 0.94]);
      g.nrm.push([0, 1, 0]);
      g.aux.push(185);
    }
    g.want = g.pos.length;
    extras.push(g);
  }

  const fixed = extras.reduce((s, g) => s + g.want, 0);
  const waterWant = Math.round((COUNT - fixed) * (target.water ?? 0.1));
  const land = group(COUNT - fixed - waterWant), water = group(waterWant);

  const step = 110 / R; // slope is measured across ~220 m, which calms the radar noise over the city
  let tries = 0, landHits = 0;
  while ((land.pos.length < land.want * 5 || water.pos.length < water.want * 5) && tries < 4e6) {
    tries++;
    const a = rand() * Math.PI * 2, r = Math.sqrt(rand());
    const x = r * Math.cos(a), z = r * Math.sin(a);
    const m = metres(x, z);
    const c = colour(x, z);
    const wet = m <= sea || (m < 6 && looksLikeSea(c));
    if (!wet) {
      landHits++;
      if (land.pos.length >= land.want * 5) continue;
      const gx = (metres(x + step, z) - metres(x - step, z)) / (2 * step * R);
      const gz = (metres(x, z + step) - metres(x, z - step)) / (2 * step * R);
      land.pos.push([x, yOf(m), z]);
      land.col.push(tone(c, target.landLook));
      land.nrm.push(norm3([-gx * ex, 1, -gz * ex]));
      land.aux.push(116 + Math.floor(rand() * 28));
    } else if (water.pos.length < water.want * 5) {
      const k = 0.7 + rand() * 0.3;
      water.pos.push([x, 0, z]);
      water.col.push([0.1 * k, 0.17 * k, 0.36 * k]);
      water.nrm.push([0, 1, 0]);
      water.aux.push(90);
    }
  }
  const landShare = landHits / tries;
  land.area = Math.PI * landShare * 1.25;
  water.area = Math.PI * (1 - landShare);
  return [land, water, ...extras];
}

/* ------------------------------------------------------------------ */
/* City                                                                */
/* ------------------------------------------------------------------ */

const num = (v) => {
  if (v == null) return null;
  const m = String(v).match(/-?\d+(?:\.\d+)?/);
  if (!m) return null;
  const n = parseFloat(m[0]);
  return /ft|feet|'/.test(String(v)) ? n * 0.3048 : n;
};

/** Join the member ways of a multipolygon into closed rings. */
function stitch(ways) {
  const same = (a, b) => Math.abs(a[0] - b[0]) < 0.02 && Math.abs(a[1] - b[1]) < 0.02;
  const open = ways.filter((w) => w.length > 1).map((w) => w.slice());
  const rings = [];
  while (open.length) {
    let cur = open.pop();
    let grew = true;
    while (!same(cur[0], cur[cur.length - 1]) && grew) {
      grew = false;
      for (let i = 0; i < open.length; i++) {
        const w = open[i], end = cur[cur.length - 1];
        if (same(w[0], end)) cur = cur.concat(w.slice(1));
        else if (same(w[w.length - 1], end)) cur = cur.concat(w.slice(0, -1).reverse());
        else continue;
        open.splice(i, 1);
        grew = true;
        break;
      }
    }
    if (cur.length >= 4 && same(cur[0], cur[cur.length - 1])) rings.push(cur);
  }
  return rings;
}

const ringArea = (r) => { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
const inRing = (r, x, z) => {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i], b = r[j];
    if ((a[1] > z) !== (b[1] > z) && x < a[0] + ((z - a[1]) / (b[1] - a[1])) * (b[0] - a[0])) inside = !inside;
  }
  return inside;
};
const inShape = (s, x, z) => { let odd = false; for (const r of s.rings) if (inRing(r, x, z)) odd = !odd; return odd; };

/**
 * target:
 *   place       key in PLACES (needs osm and imagery)
 *   floor       metres per storey when only a storey count is mapped
 *   heights     [[/name/, metres]]  for buildings the map has no height for
 *   highlight   { match: /name/, colour: [r, g, b] }  buildings drawn in the chapter colour
 *   palette     wall colours for everything else
 *   ground      share of the points spent on the ground between buildings
 *   vertical    stretch heights (1 = true to scale)
 */
export async function cityGroups(target, rand, COUNT) {
  const place = PLACES[target.place];
  const { lat: lat0, lon: lon0 } = place.centre;
  const R = place.radius, mLon = mPerDegLon(lat0);
  const FLOOR = target.floor ?? 3.9;
  const UP = (target.vertical ?? 1) / R;
  const osm = JSON.parse(await fs.readFile(path.join(HERE, SOURCES.osm.file(place.osm)), 'utf8'));
  const xz = ([lat, lon]) => [(lon - lon0) * mLon, -(lat - lat0) * M_PER_DEG_LAT];
  const closed = (r) => { const out = r.slice(); const a = out[0], b = out[out.length - 1]; if (Math.abs(a[0] - b[0]) < 0.02 && Math.abs(a[1] - b[1]) < 0.02) out.pop(); return out; };

  /* 1. footprints */
  const shapes = [];
  for (const e of osm.elements) {
    const t = e.tags || {};
    const part = !!t['building:part'] && t['building:part'] !== 'no';
    if (!part && (!t.building || t.building === 'no')) continue;
    let outers, inners = [];
    if (e.type === 'way') outers = e.geometry ? [e.geometry.map(xz)] : [];
    else {
      outers = stitch((e.members || []).filter((m) => m.role !== 'inner').map((m) => m.geometry.map(xz)));
      inners = stitch((e.members || []).filter((m) => m.role === 'inner').map((m) => m.geometry.map(xz)));
    }
    outers = outers.map(closed).filter((r) => r.length >= 3);
    inners = inners.map(closed).filter((r) => r.length >= 3);
    if (!outers.length) continue;
    const rings = [...outers, ...inners];
    const area = outers.reduce((s, r) => s + Math.abs(ringArea(r)), 0) - inners.reduce((s, r) => s + Math.abs(ringArea(r)), 0);
    if (area < 12) continue;
    const big = outers.reduce((a, b) => (Math.abs(ringArea(a)) > Math.abs(ringArea(b)) ? a : b));
    const cx = big.reduce((s, p) => s + p[0], 0) / big.length, cz = big.reduce((s, p) => s + p[1], 0) / big.length;
    const xs = rings.flat().map((p) => p[0]), zs = rings.flat().map((p) => p[1]);
    shapes.push({
      id: e.id, part, name: t.name || '', tags: t, rings, area, cx, cz,
      bbox: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)],
      height: num(t.height), levels: num(t['building:levels']),
      base: num(t.min_height) ?? (num(t['building:min_level']) != null ? num(t['building:min_level']) * FLOOR : 0),
    });
  }

  /* 2. parts stand in for the outline they belong to */
  const outlines = shapes.filter((s) => !s.part), parts = shapes.filter((s) => s.part);
  for (const o of outlines) o.partArea = 0;
  for (const p of parts) {
    const parent = outlines.find((o) => p.cx >= o.bbox[0] && p.cx <= o.bbox[2] && p.cz >= o.bbox[1] && p.cz <= o.bbox[3] && inShape(o, p.cx, p.cz));
    if (!parent) continue;
    p.parent = parent;
    parent.partArea += p.area;
    if (!p.name) p.name = parent.name;
  }
  const guess = (s) => { const k = hash01(s.id); return s.area < 120 ? 4 + k * 2 : s.area < 600 ? 6 + k * 5 : s.area < 3000 ? 9 + k * 9 : 12 + k * 12; };
  const heightOf = (s) => {
    for (const [pattern, metres] of target.heights || []) if (pattern.test(s.name)) return metres;
    if (s.height != null) return s.height;
    if (s.levels != null) return s.levels * FLOOR + 2;
    if (s.parent) return s.parent.height ?? (s.parent.levels != null ? s.parent.levels * FLOOR + 2 : guess(s));
    return guess(s);
  };
  const keep = [];
  for (const s of shapes) {
    if (!s.part && s.partArea > s.area * 0.4) continue; // drawn by its parts
    if (Math.hypot(s.cx, s.cz) > R * 0.97) continue;
    s.top = heightOf(s);
    if (s.base >= s.top - 1) s.base = 0;
    s.lit = !!target.highlight && target.highlight.match.test(s.name);
    keep.push(s);
  }

  /* 3. what stands where, at one metre: the tallest top and the lowest base */
  const N = Math.ceil(R * 2) + 8, off = Math.floor(N / 2);
  const top = new Float32Array(N * N), base = new Float32Array(N * N).fill(1e9);
  const cell = (x, z) => { const xi = Math.floor(x) + off, zi = Math.floor(z) + off; return xi < 0 || zi < 0 || xi >= N || zi >= N ? -1 : zi * N + xi; };
  for (const s of keep) {
    for (let zi = Math.floor(s.bbox[1]); zi <= Math.ceil(s.bbox[3]); zi++) {
      const zc = zi + 0.5, xsAt = [];
      for (const r of s.rings) for (let i = 0; i < r.length; i++) {
        const a = r[i], b = r[(i + 1) % r.length];
        if ((a[1] > zc) !== (b[1] > zc)) xsAt.push(a[0] + ((zc - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      }
      xsAt.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xsAt.length; k += 2)
        for (let xi = Math.ceil(xsAt[k] - 0.5); xi + 0.5 < xsAt[k + 1]; xi++) {
          const c = cell(xi, zi);
          if (c < 0) continue;
          if (s.top > top[c]) top[c] = s.top;
          if (s.base < base[c]) base[c] = s.base;
        }
    }
  }
  const solid = (x, y, z) => { const c = cell(x, z); return c >= 0 && top[c] > y + 0.75 && base[c] <= y; };

  /* 4. walls and roofs */
  const palette = target.palette || [[0.62, 0.71, 0.86], [0.8, 0.83, 0.88], [0.5, 0.58, 0.74], [0.72, 0.76, 0.8], [0.84, 0.78, 0.7], [0.58, 0.66, 0.8]];
  const prims = [];
  let total = 0;
  for (const s of keep) {
    s.tone = s.lit ? target.highlight.colour : palette[Math.floor(hash01(s.id * 7 + 3) * palette.length)];
    for (const r of s.rings)
      for (let i = 0; i < r.length; i++) {
        const a = r[i], b = r[(i + 1) % r.length];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (len < 0.3) continue;
        let nx = (b[1] - a[1]) / len, nz = -(b[0] - a[0]) / len;
        if (inShape(s, (a[0] + b[0]) / 2 + nx * 0.2, (a[1] + b[1]) / 2 + nz * 0.2)) { nx = -nx; nz = -nz; }
        const w = len * (s.top - s.base) * (s.lit ? 1.25 : 1);
        prims.push({ kind: 'wall', s, a, b, nx, nz, w });
        total += w;
      }
    const w = s.area * (target.roofWeight ?? 0.6);
    prims.push({ kind: 'roof', s, w });
    total += w;
  }
  const cdf = new Float64Array(prims.length);
  { let acc = 0; prims.forEach((p, i) => { acc += p.w; cdf[i] = acc; }); }

  const groundWant = Math.round(COUNT * (target.ground ?? 0.14));
  const built = group(COUNT - groundWant), ground = group(groundWant);
  const others = target.highlight ? target.highlight.others ?? 0.72 : 1;
  const window_ = target.windows ?? [1, 0.84, 0.58];
  let tried = 0, used = 0;
  while (built.pos.length < built.want * 5 && tried < 6e6) {
    tried++;
    const want = rand() * total;
    let lo = 0, hi = prims.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (cdf[mid] < want) lo = mid + 1; else hi = mid; }
    const p = prims[lo], s = p.s;
    let x, y, z, n, c, size;
    if (p.kind === 'wall') {
      const t = rand();
      x = p.a[0] + (p.b[0] - p.a[0]) * t;
      z = p.a[1] + (p.b[1] - p.a[1]) * t;
      y = s.base + (s.top - s.base) * rand();
      if (solid(x + p.nx * 0.9, y, z + p.nz * 0.9)) continue; // a wall shared with a neighbour
      n = [p.nx, 0, p.nz];
      const k = (0.58 + 0.42 * smooth(0, 70, y)) * (0.9 + rand() * 0.2) * (s.lit ? 1 : others);
      const litChance = (target.lit ?? 0.07) * (s.lit ? 1.6 : 1);
      if (rand() < litChance) { c = s.lit ? mix3(s.tone, [1, 0.95, 0.9], 0.55) : window_; size = 150; }
      else { c = [s.tone[0] * k, s.tone[1] * k, s.tone[2] * k]; size = 118 + Math.floor(rand() * 22); }
    } else {
      x = s.bbox[0] + (s.bbox[2] - s.bbox[0]) * rand();
      z = s.bbox[1] + (s.bbox[3] - s.bbox[1]) * rand();
      if (!inShape(s, x, z)) continue;
      const cl = cell(x, z);
      if (cl >= 0 && top[cl] > s.top + 0.75) continue; // something taller stands on it
      y = s.top;
      n = [0, 1, 0];
      const k = (0.92 + rand() * 0.16) * (s.lit ? 1 : others);
      c = [clamp01(s.tone[0] * k * 1.06), clamp01(s.tone[1] * k * 1.06), clamp01(s.tone[2] * k * 1.06)];
      size = 124;
    }
    used++;
    built.pos.push([x / R, y * UP, z / R]);
    built.col.push(c);
    built.nrm.push(n);
    built.aux.push(size);
  }
  built.area = ((total * used) / Math.max(1, tried) / (R * R)) * 1.6;

  /* 5. the ground between buildings, from the aerial picture, kept dim */
  const im = await mosaic(place, SOURCES[place.imagery.source], place.imagery.zoom);
  const g = { gain: 0.6, tint: [0.2, 0.25, 0.38], mix: 0.35, ...(target.groundLook || {}) };
  let open = 0, gTried = 0;
  while (ground.pos.length < ground.want * 5 && gTried < 4e6) {
    gTried++;
    const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * R;
    const x = r * Math.cos(a), z = r * Math.sin(a);
    const cl = cell(x, z);
    if (cl >= 0 && top[cl] > 0) continue;
    open++;
    const [px, py] = im.px(lat0 - z / M_PER_DEG_LAT, lon0 + x / mLon);
    const c = mix3(rgbAt(im, px, py).map((v) => v * g.gain), g.tint, g.mix);
    ground.pos.push([x / R, 0, z / R]);
    ground.col.push(c);
    ground.nrm.push([0, 1, 0]);
    ground.aux.push(96);
  }
  ground.area = Math.PI * (open / Math.max(1, gTried)) * 1.2;

  const tallest = keep.reduce((a, b) => (b.top > a.top ? b : a), keep[0]);
  console.log(`   ${keep.length} buildings and parts (${keep.filter((s) => s.lit).length} highlighted), tallest ${tallest.top.toFixed(0)} m ${tallest.name || ''}`);
  return [built, ground];
}
