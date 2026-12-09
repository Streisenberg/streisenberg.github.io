#!/usr/bin/env node
/**
 * bake.mjs — turn the landmark models into the point files the site draws.
 *
 * The home page renders every landmark as a field of points ("cells"). Sampling
 * the meshes here, once, means a visitor's browser never downloads a model,
 * decodes Draco or WebP, or walks hundreds of thousands of triangles.
 *
 * Usage (from this folder, after `npm install`):
 *   node bake.mjs                      bake every target
 *   node bake.mjs medal globe          bake only these
 *   node bake.mjs --preview <name>     also write top/front/side PNGs of the raw
 *                                      model to ./preview, with a labelled grid,
 *                                      to help choose a crop
 *   --models <dir>   where the .glb files are   (default ../../public/assets)
 *   --out <dir>      where to write .bin files  (default ../../public/points)
 *
 * Three formations are real places, built from open map data instead of a
 * model: the Bosphorus (terrain and satellite colour), downtown Houston and the
 * MD Anderson campus (building footprints and heights). Their sources live in
 * ./data; `node fetch-geo.mjs` downloads them again. See places.mjs for credits.
 *
 * File layout (little-endian):
 *   0   4  magic "PTS2"
 *   4   4  uint32  count
 *   8   4  uint32  stride (12)
 *   12  12 float32 x3  half-extents of the shape (the largest is 1)
 *   24  8  reserved
 *   32     count x 12 bytes, one point each:
 *            int16 x3  position, -32767..32767 = -1..1 around the bbox centre
 *            uint8 x3  colour (sRGB)
 *            int8  x2  normal, octahedral
 *            uint8     size, 128 = normal size, 0 = hidden
 *
 * Points are stored in a progressive order: any prefix of the file is an even
 * subsample of the whole shape, so small screens can draw (and download) less.
 */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import draco3d from 'draco3dgltf';
import sharp from 'sharp';
import { feature } from 'topojson-client';
import { geoEquirectangular, geoPath } from 'd3-geo';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { terrainGroups, cityGroups } from './geo.mjs';

const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEG = Math.PI / 180;
const COUNT = 60000;

/* ------------------------------------------------------------------ */
/* What to bake                                                        */
/* ------------------------------------------------------------------ */

/**
 * exclude   node / mesh / material names to leave out
 * density   [pattern, multiplier] pairs: more or fewer points on a surface
 * keep      (x, y, z, surface) => boolean, in the model's own units
 * accept    (x, y, z, nx, ny, nz) => 0..1, the chance a sample is used:
 *           thins some surfaces (flat roofs, open water) in favour of others
 * rotate    XYZ euler in degrees, applied before normalising
 * grade     { lift, gain, sat } colour grade applied to every point
 * texScale  shrink textures before sampling so a point takes the average
 *           colour of the area it stands for (1 = sample texels as they are)
 */
const disc = (cx, cz, r) => (x, _y, z) => (x - cx) * (x - cx) + (z - cz) * (z - cz) <= r * r;

export const TARGETS = [
  {
    // A diorama: a cube of sea with the tower on a rock in the middle.
    // Keep a round core of it: the tower, its islet, and a disc of water.
    name: 'maidens-tower',
    src: 'maidens_tower-transformed.glb',
    texScale: 1,
    keep: (x, y, z) => y > -1.6 && y < 6.4 && disc(0.15, 0.3, 4.7)(x, y, z),
    accept: (x, y, z, nx, ny) => (y < 0.62 && ny > 0.6 ? 0.42 : 1),
    grade: { sat: 1.08, gain: 1.04 },
  },
  {
    // Photogrammetry of the whole waterfront. Keep the tower and its round garden.
    name: 'white-tower',
    src: 'the_white_tower_of_thessaloniki_greece-transformed.glb',
    keep: disc(0.2, -21.2, 11.2),
    accept: (x, y, z, nx, ny) => (ny > 0.75 ? 0.5 : 1),
    grade: { sat: 1.15, gain: 1.08 },
  },
  {
    name: 'tunel-tram',
    src: 'taksim_tunel-transformed.glb',
    exclude: ['rain'],
    grade: { sat: 1.05, gain: 1.1, lift: 0.02 },
  },
  {
    name: 'airliner',
    src: 'turkish_airlines-transformed.glb',
  },
  {
    // The medal lies flat in its file; stand it up with the portrait of
    // Alfred Nobel to the front. The other face is at the back.
    name: 'medal',
    src: 'wisawa_szymborskas_nobel_prize_medal-transformed.glb',
    rotate: [-90, 180, 0],
    grade: { sat: 1.1, gain: 1.06 },
  },
  { name: 'globe', kind: 'globe', centre: [0, 0, 0] },
  {
    // The whole strait, seen as on a map: Europe on the left, Asia on the right,
    // the Sea of Marmara in front and the Black Sea behind. Heights are
    // exaggerated five times; true to scale, the hills would not show.
    name: 'bosphorus',
    kind: 'terrain',
    place: 'bosphorus',
    exaggerate: 5,
    water: 0.1,
    bridges: [
      { from: [41.0478, 29.0268], to: [41.0427, 29.0414] }, // 15 July Martyrs Bridge
      { from: [41.0936, 29.0548], to: [41.0893, 29.0682] }, // Fatih Sultan Mehmet Bridge
      { from: [41.2046, 29.1048], to: [41.2011, 29.1186] }, // Yavuz Sultan Selim Bridge
    ],
    beacons: [
      { at: [41.0105, 28.964], colour: [0.56, 0.52, 1.0], height: 0.11, ring: 0.028 }, // Istanbul University
      { at: [41.205, 29.0724], colour: [0.27, 0.88, 0.64], height: 0.16, ring: 0.034 }, // Koç University
    ],
    landLook: { gamma: 0.8, sat: 1.25, gain: 1.3 },
  },
  {
    // Downtown, to scale, from mapped footprints and heights.
    name: 'houston-skyline',
    kind: 'city',
    place: 'houston-downtown',
    grade: { sat: 1.05, gain: 1.04 },
  },
  {
    // MD Anderson's main campus in the Texas Medical Center. Its own buildings
    // take the chapter colour; the neighbours stay pale. Heights are stretched
    // by a third so the campus reads from a low angle, and where the map has no
    // height for a building the figure below is an estimate from its floor count.
    name: 'md-anderson',
    kind: 'city',
    place: 'md-anderson',
    vertical: 1.3,
    highlight: { match: /MD Anderson/i, colour: [1.0, 0.42, 0.45], others: 0.66 },
    heights: [
      [/Pickens/i, 97],
      [/Zayed/i, 62],
      [/Faculty Center$/i, 58],
      [/Mays Clinic/i, 52],
      [/Duncan Building/i, 50],
      [/Rotary House/i, 44],
      [/^University of Texas MD Anderson Cancer Center$/i, 48],
    ],
    grade: { sat: 1.05, gain: 1.04 },
  },
];

/* ------------------------------------------------------------------ */
/* Small maths                                                         */
/* ------------------------------------------------------------------ */

// Deterministic PRNG: re-baking an unchanged model gives an identical file.
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const seedOf = (s) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;

const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const linearToSrgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

function transformPoint(m, x, y, z, out, o) {
  out[o] = m[0] * x + m[4] * y + m[8] * z + m[12];
  out[o + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
  out[o + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
}

function eulerMatrix([rx, ry, rz]) {
  const [a, b, c] = [rx * DEG, ry * DEG, rz * DEG];
  const [ca, sa, cb, sb, cc, sc] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(c), Math.sin(c)];
  // R = Rz * Ry * Rx, row-major 3x3
  return [
    cc * cb, cc * sb * sa - sc * ca, cc * sb * ca + sc * sa,
    sc * cb, sc * sb * sa + cc * ca, sc * sb * ca - cc * sa,
    -sb, cb * sa, cb * ca,
  ];
}

function octEncode(nx, ny, nz) {
  const l = Math.abs(nx) + Math.abs(ny) + Math.abs(nz) || 1;
  let x = nx / l;
  let y = ny / l;
  if (nz < 0) {
    const ox = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1);
    const oy = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1);
    x = ox;
    y = oy;
  }
  return [Math.round(Math.max(-1, Math.min(1, x)) * 127), Math.round(Math.max(-1, Math.min(1, y)) * 127)];
}

const matches = (patterns, ...names) =>
  !!patterns && patterns.some((p) => names.some((n) => n && (p instanceof RegExp ? p.test(n) : n.includes(p))));

/* ------------------------------------------------------------------ */
/* Read a model into triangle soup with colour lookups                 */
/* ------------------------------------------------------------------ */

const imageCache = new Map();
async function decodeTexture(texture, texScale) {
  if (!texture) return null;
  const key = `${texScale}`;
  const hit = imageCache.get(texture)?.[key];
  if (hit) return hit;
  let img = sharp(Buffer.from(texture.getImage())).ensureAlpha();
  const meta = await img.metadata();
  // Palette strips must be sampled exactly; photographs are better averaged.
  if (texScale < 1 && Math.min(meta.width, meta.height) >= 64) {
    img = img.resize(Math.max(1, Math.round(meta.width * texScale)), Math.max(1, Math.round(meta.height * texScale)), { kernel: 'cubic' });
  }
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  const out = { data, w: info.width, h: info.height };
  imageCache.set(texture, { ...(imageCache.get(texture) || {}), [key]: out });
  return out;
}

function texel(img, u, v) {
  u -= Math.floor(u); // glTF samplers repeat by default
  v -= Math.floor(v);
  const x = Math.min(img.w - 1, Math.floor(u * img.w));
  const y = Math.min(img.h - 1, Math.floor(v * img.h));
  const i = (y * img.w + x) * 4;
  return [img.data[i] / 255, img.data[i + 1] / 255, img.data[i + 2] / 255, img.data[i + 3] / 255];
}

async function readSurfaces(doc, target) {
  const scene = doc.getRoot().getDefaultScene() || doc.getRoot().listScenes()[0];
  const surfaces = [];
  const texScale = target.texScale ?? 0.5;

  const visit = async (node) => {
    const mesh = node.getMesh();
    if (mesh) {
      const world = node.getWorldMatrix();
      for (const prim of mesh.listPrimitives()) {
        if (prim.getMode() !== 4) continue; // triangles only
        const material = prim.getMaterial();
        const names = [node.getName(), mesh.getName(), material?.getName()];
        if (matches(target.exclude, ...names)) continue;

        const position = prim.getAttribute('POSITION');
        if (!position) continue;
        const uvAcc = prim.getAttribute('TEXCOORD_0');
        const nAcc = prim.getAttribute('NORMAL');
        const indexAcc = prim.getIndices();
        const vcount = position.getCount();

        const P = new Float32Array(vcount * 3);
        const el = [0, 0, 0];
        for (let i = 0; i < vcount; i++) {
          position.getElement(i, el);
          transformPoint(world, el[0], el[1], el[2], P, i * 3);
        }
        let N = null;
        if (nAcc) {
          N = new Float32Array(vcount * 3);
          for (let i = 0; i < vcount; i++) {
            nAcc.getElement(i, el);
            // rotation part only: none of these models carries a non-uniform scale worth correcting
            N[i * 3] = world[0] * el[0] + world[4] * el[1] + world[8] * el[2];
            N[i * 3 + 1] = world[1] * el[0] + world[5] * el[1] + world[9] * el[2];
            N[i * 3 + 2] = world[2] * el[0] + world[6] * el[1] + world[10] * el[2];
          }
        }
        let UV = null;
        if (uvAcc) {
          UV = new Float32Array(vcount * 2);
          const e2 = [0, 0];
          for (let i = 0; i < vcount; i++) {
            uvAcc.getElement(i, e2);
            UV[i * 2] = e2[0];
            UV[i * 2 + 1] = e2[1];
          }
        }
        const tcount = Math.floor((indexAcc ? indexAcc.getCount() : vcount) / 3);
        const I = new Uint32Array(tcount * 3);
        for (let i = 0; i < tcount * 3; i++) I[i] = indexAcc ? indexAcc.getScalar(i) : i;

        const density = (target.density || []).reduce(
          (acc, [pattern, k]) => (matches([pattern], ...names) ? acc * k : acc),
          1
        );

        surfaces.push({
          names,
          label: names.filter(Boolean).join(' / '),
          P, N, UV, I, tcount, density,
          baseFactor: material ? material.getBaseColorFactor() : [1, 1, 1, 1],
          baseTex: await decodeTexture(material?.getBaseColorTexture(), texScale),
          emissiveFactor: material ? material.getEmissiveFactor() : [0, 0, 0],
          emissiveTex: await decodeTexture(material?.getEmissiveTexture(), texScale),
          alphaMode: material ? material.getAlphaMode() : 'OPAQUE',
          alphaCutoff: material ? material.getAlphaCutoff() : 0.5,
        });
      }
    }
    for (const child of node.listChildren()) await visit(child);
  };
  for (const child of scene.listChildren()) await visit(child);
  return surfaces;
}

/* ------------------------------------------------------------------ */
/* Sample candidate points on the surfaces                             */
/* ------------------------------------------------------------------ */

function sampleCandidates(surfaces, total, rand, target) {
  const cdfs = [];
  let grand = 0;
  for (const s of surfaces) {
    const areas = new Float64Array(s.tcount);
    let sum = 0;
    for (let t = 0; t < s.tcount; t++) {
      const a = s.I[t * 3] * 3, b = s.I[t * 3 + 1] * 3, c = s.I[t * 3 + 2] * 3;
      const ux = s.P[b] - s.P[a], uy = s.P[b + 1] - s.P[a + 1], uz = s.P[b + 2] - s.P[a + 2];
      const vx = s.P[c] - s.P[a], vy = s.P[c + 1] - s.P[a + 1], vz = s.P[c + 2] - s.P[a + 2];
      const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
      sum += 0.5 * Math.sqrt(cx * cx + cy * cy + cz * cz);
      areas[t] = sum;
    }
    cdfs.push({ areas, sum });
    grand += sum * s.density;
  }

  const pos = new Float32Array(total * 3);
  const col = new Float32Array(total * 3);
  const nrm = new Float32Array(total * 3);
  let n = 0;
  let guard = total * 60;
  let keptArea = 0;
  let tried = 0;

  while (n < total && guard-- > 0) {
    let r = rand() * grand;
    let si = 0;
    for (; si < surfaces.length - 1; si++) {
      const w = cdfs[si].sum * surfaces[si].density;
      if (r < w) break;
      r -= w;
    }
    const s = surfaces[si];
    const { areas, sum } = cdfs[si];
    if (sum <= 0) continue;
    const want = rand() * sum;
    let lo = 0, hi = s.tcount - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (areas[mid] < want) lo = mid + 1;
      else hi = mid;
    }
    const ia = s.I[lo * 3], ib = s.I[lo * 3 + 1], ic = s.I[lo * 3 + 2];
    const su = Math.sqrt(rand());
    const v = rand();
    const wa = 1 - su, wb = su * (1 - v), wc = su * v;

    const x = s.P[ia * 3] * wa + s.P[ib * 3] * wb + s.P[ic * 3] * wc;
    const y = s.P[ia * 3 + 1] * wa + s.P[ib * 3 + 1] * wb + s.P[ic * 3 + 1] * wc;
    const z = s.P[ia * 3 + 2] * wa + s.P[ib * 3 + 2] * wb + s.P[ic * 3 + 2] * wc;
    tried++;
    if (target.keep && !target.keep(x, y, z, s)) continue;

    let nx, ny, nz;
    if (s.N) {
      nx = s.N[ia * 3] * wa + s.N[ib * 3] * wb + s.N[ic * 3] * wc;
      ny = s.N[ia * 3 + 1] * wa + s.N[ib * 3 + 1] * wb + s.N[ic * 3 + 1] * wc;
      nz = s.N[ia * 3 + 2] * wa + s.N[ib * 3 + 2] * wb + s.N[ic * 3 + 2] * wc;
    } else {
      const ux = s.P[ib * 3] - s.P[ia * 3], uy = s.P[ib * 3 + 1] - s.P[ia * 3 + 1], uz = s.P[ib * 3 + 2] - s.P[ia * 3 + 2];
      const vx = s.P[ic * 3] - s.P[ia * 3], vy = s.P[ic * 3 + 1] - s.P[ia * 3 + 1], vz = s.P[ic * 3 + 2] - s.P[ia * 3 + 2];
      nx = uy * vz - uz * vy;
      ny = uz * vx - ux * vz;
      nz = ux * vy - uy * vx;
    }
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    if (target.accept && rand() > target.accept(x, y, z, nx, ny, nz)) continue;

    let r0 = s.baseFactor[0], g0 = s.baseFactor[1], b0 = s.baseFactor[2], a0 = s.baseFactor[3];
    let u = 0, w = 0;
    if (s.UV) {
      u = s.UV[ia * 2] * wa + s.UV[ib * 2] * wb + s.UV[ic * 2] * wc;
      w = s.UV[ia * 2 + 1] * wa + s.UV[ib * 2 + 1] * wb + s.UV[ic * 2 + 1] * wc;
    }
    if (s.baseTex && s.UV) {
      const t = texel(s.baseTex, u, w);
      r0 *= srgbToLinear(t[0]);
      g0 *= srgbToLinear(t[1]);
      b0 *= srgbToLinear(t[2]);
      a0 *= t[3];
    }
    if (s.alphaMode === 'MASK' && a0 < s.alphaCutoff) continue;
    if (s.alphaMode === 'BLEND' && a0 < 0.35 && rand() > a0 * 2) continue;
    if (s.emissiveTex && s.UV) {
      const t = texel(s.emissiveTex, u, w);
      r0 += srgbToLinear(t[0]) * s.emissiveFactor[0];
      g0 += srgbToLinear(t[1]) * s.emissiveFactor[1];
      b0 += srgbToLinear(t[2]) * s.emissiveFactor[2];
    } else if (!s.emissiveTex) {
      r0 += s.emissiveFactor[0];
      g0 += s.emissiveFactor[1];
      b0 += s.emissiveFactor[2];
    }

    pos[n * 3] = x; pos[n * 3 + 1] = y; pos[n * 3 + 2] = z;
    col[n * 3] = clamp01(r0); col[n * 3 + 1] = clamp01(g0); col[n * 3 + 2] = clamp01(b0);
    nrm[n * 3] = nx; nrm[n * 3 + 1] = ny; nrm[n * 3 + 2] = nz;
    n++;
    keptArea++;
  }
  if (n < total) throw new Error(`${target.name}: only ${n}/${total} samples survived the crop`);
  // surface area that the kept points stand for (for the first radius guess)
  const area = grand * (keptArea / Math.max(1, tried));
  return { pos, col, nrm, area, aux: null };
}

/* ------------------------------------------------------------------ */
/* Even spacing: dart throwing on a hashed grid                        */
/* ------------------------------------------------------------------ */

const TABLE = 1 << 19;
const cellHash = (cx, cy, cz) => (Math.imul(cx, 73856093) ^ Math.imul(cy, 19349663) ^ Math.imul(cz, 83492791)) & (TABLE - 1);

/**
 * One pass: walk candidates in order, accept one when no accepted point lies
 * within `radius`. `accepted` (indices) may already hold points from earlier,
 * coarser passes; they are respected.
 */
function dartPass(pos, total, radius, accepted, taken, limit) {
  const inv = 1 / radius;
  const r2 = radius * radius;
  const head = new Int32Array(TABLE).fill(-1);
  const next = new Int32Array(total).fill(-1);
  const insert = (i) => {
    const h = cellHash(Math.floor(pos[i * 3] * inv), Math.floor(pos[i * 3 + 1] * inv), Math.floor(pos[i * 3 + 2] * inv));
    next[i] = head[h];
    head[h] = i;
  };
  for (const i of accepted) insert(i);
  for (let i = 0; i < total && accepted.length < limit; i++) {
    if (taken[i]) continue;
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    const cx = Math.floor(x * inv), cy = Math.floor(y * inv), cz = Math.floor(z * inv);
    let ok = true;
    for (let dx = -1; dx <= 1 && ok; dx++)
      for (let dy = -1; dy <= 1 && ok; dy++)
        for (let dz = -1; dz <= 1 && ok; dz++) {
          for (let j = head[cellHash(cx + dx, cy + dy, cz + dz)]; j !== -1; j = next[j]) {
            const ex = pos[j * 3] - x, ey = pos[j * 3 + 1] - y, ez = pos[j * 3 + 2] - z;
            if (ex * ex + ey * ey + ez * ez < r2) { ok = false; break; }
          }
        }
    if (!ok) continue;
    taken[i] = 1;
    accepted.push(i);
    insert(i);
  }
  return accepted;
}

/** Pick `want` evenly spaced points, ordered so that every prefix is even too. */
function progressiveSelect(pos, total, want, areaGuess) {
  // largest final radius that still yields enough points (single pass estimate)
  let lo = 0;
  let hi = Math.sqrt(areaGuess / want) * 1.8;
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2;
    const got = dartPass(pos, total, mid, [], new Uint8Array(total), Math.ceil(want * 1.02)).length;
    if (got >= want * 1.02) lo = mid;
    else hi = mid;
  }
  let rFinal = lo || hi * 0.5;
  for (let attempt = 0; attempt < 12; attempt++) {
    const accepted = [];
    const taken = new Uint8Array(total);
    const LEVELS = 14;
    for (let k = LEVELS; k >= 0; k--) {
      dartPass(pos, total, rFinal * Math.pow(2, k / 4), accepted, taken, want);
      if (accepted.length >= want) break;
    }
    if (accepted.length >= want) return { order: accepted.slice(0, want), radius: rFinal };
    rFinal *= 0.96;
  }
  throw new Error('could not reach the requested point count');
}

/* ------------------------------------------------------------------ */
/* The globe: land from Natural Earth, the route from Istanbul to Houston */
/* ------------------------------------------------------------------ */

const CITIES = {
  istanbul: { lat: 41.0082, lon: 28.9784, color: [0.62, 0.56, 1.0] },
  thessaloniki: { lat: 40.6401, lon: 22.9444, color: [0.33, 0.86, 0.93] },
  houston: { lat: 29.7604, lon: -95.3698, color: [1.0, 0.63, 0.34] },
};

const sphere = (lat, lon) => {
  const p = lat * DEG, l = lon * DEG;
  return [Math.cos(p) * Math.sin(l), Math.sin(p), Math.cos(p) * Math.cos(l)];
};
const norm3 = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function slerp(a, b, t) {
  const o = Math.acos(Math.max(-1, Math.min(1, dot3(a, b))));
  const s = Math.sin(o) || 1;
  const ka = Math.sin((1 - t) * o) / s, kb = Math.sin(t * o) / s;
  return [a[0] * ka + b[0] * kb, a[1] * ka + b[1] * kb, a[2] * ka + b[2] * kb];
}

async function landMask() {
  const topo = JSON.parse(await fs.readFile(require.resolve('world-atlas/land-50m.json'), 'utf8'));
  const land = feature(topo, topo.objects.land);
  // Draw the land onto an equirectangular bitmap and look points up in it.
  // d3-geo cuts polygons at the date line and closes the polar ones properly.
  const W = 4096, H = 2048;
  const projection = geoEquirectangular().scale(W / (2 * Math.PI)).translate([W / 2, H / 2]);
  const d = geoPath(projection)(land);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%" fill="#000"/><path d="${d}" fill="#fff"/></svg>`;
  const { data } = await sharp(Buffer.from(svg)).greyscale().raw().toBuffer({ resolveWithObject: true });
  return (lat, lon) => {
    const x = Math.min(W - 1, Math.max(0, Math.floor(((lon + 180) / 360) * W)));
    const y = Math.min(H - 1, Math.max(0, Math.floor(((90 - lat) / 180) * H)));
    return data[y * W + x] > 127;
  };
}

async function globeCandidates(target, rand) {
  const isLand = await landMask();
  const groups = []; // { pos[], col[], nrm[], aux[], want, area }

  const randomOnSphere = () => {
    const z = rand() * 2 - 1, a = rand() * Math.PI * 2, r = Math.sqrt(1 - z * z);
    return [r * Math.cos(a), z, r * Math.sin(a)];
  };
  const latLonOf = (v) => [Math.asin(v[1]) / DEG, Math.atan2(v[0], v[2]) / DEG];

  // Land: pale, cool cells with a little variation, faintly warmer near the equator.
  const land = { pos: [], col: [], nrm: [], aux: [], want: 50500, area: 4 * Math.PI * 0.3 };
  while (land.pos.length < land.want * 5) {
    const v = randomOnSphere();
    const [lat, lon] = latLonOf(v);
    if (!isLand(lat, lon)) continue;
    const k = 0.72 + rand() * 0.28;
    const warm = Math.max(0, 1 - Math.abs(lat) / 55) * 0.08;
    land.pos.push(v);
    land.col.push([(0.70 + warm) * k, 0.77 * k, (0.92 - warm) * k]);
    land.nrm.push(v);
    land.aux.push(118 + Math.floor(rand() * 26));
  }
  groups.push(land);

  // Ocean: sparse, dim cells that give the sphere a body.
  const ocean = { pos: [], col: [], nrm: [], aux: [], want: 5600, area: 4 * Math.PI * 0.7 };
  while (ocean.pos.length < ocean.want * 5) {
    const v = randomOnSphere();
    const [lat, lon] = latLonOf(v);
    if (isLand(lat, lon)) continue;
    const k = 0.75 + rand() * 0.25;
    ocean.pos.push(v);
    ocean.col.push([0.16 * k, 0.22 * k, 0.40 * k]);
    ocean.nrm.push(v);
    ocean.aux.push(92);
  }
  groups.push(ocean);

  const A = sphere(CITIES.istanbul.lat, CITIES.istanbul.lon);
  const T = sphere(CITIES.thessaloniki.lat, CITIES.thessaloniki.lon);
  const B = sphere(CITIES.houston.lat, CITIES.houston.lon);

  // Routes: a lifted great-circle arc of bright cells, coloured city to city.
  const arc = (from, to, cFrom, cTo, lift, want, tube) => {
    const g = { pos: [], col: [], nrm: [], aux: [], want, area: 0 };
    const up0 = norm3(cross3(from, to));
    for (let i = 0; i < want; i++) {
      const t = (i + rand()) / want;
      const base = norm3(slerp(from, to, t));
      const h = 1 + Math.sin(Math.PI * t) * lift + 0.004;
      const side = cross3(base, up0);
      const a = rand() * Math.PI * 2, rr = Math.sqrt(rand()) * tube;
      const off = [
        (up0[0] * Math.cos(a) + side[0] * 0) * rr + base[0] * Math.sin(a) * rr,
        (up0[1] * Math.cos(a) + side[1] * 0) * rr + base[1] * Math.sin(a) * rr,
        (up0[2] * Math.cos(a) + side[2] * 0) * rr + base[2] * Math.sin(a) * rr,
      ];
      g.pos.push([base[0] * h + off[0], base[1] * h + off[1], base[2] * h + off[2]]);
      const c = [0, 1, 2].map((k) => (cFrom[k] * (1 - t) + cTo[k] * t) * 0.92 + 0.08);
      g.col.push(c);
      g.nrm.push(base);
      g.aux.push(150 + Math.floor(rand() * 40));
    }
    g.exact = true; // already evenly spaced: keep every point
    return g;
  };
  groups.push(arc(A, B, CITIES.istanbul.color, CITIES.houston.color, 0.16, 2300, 0.0045));
  groups.push(arc(A, T, CITIES.istanbul.color, CITIES.thessaloniki.color, 0.022, 260, 0.003));

  // Cities: a bright core and a ring, lying on the surface.
  const marker = (c, color, ringR, want) => {
    const g = { pos: [], col: [], nrm: [], aux: [], want, area: 0, exact: true };
    const ref = Math.abs(c[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const e1 = norm3(cross3(ref, c));
    const e2 = cross3(c, e1);
    for (let i = 0; i < want; i++) {
      const core = i < want * 0.28;
      const a = rand() * Math.PI * 2;
      const rr = core ? Math.sqrt(rand()) * ringR * 0.3 : ringR * (0.94 + rand() * 0.12);
      const p = [
        c[0] * 1.006 + (e1[0] * Math.cos(a) + e2[0] * Math.sin(a)) * rr,
        c[1] * 1.006 + (e1[1] * Math.cos(a) + e2[1] * Math.sin(a)) * rr,
        c[2] * 1.006 + (e1[2] * Math.cos(a) + e2[2] * Math.sin(a)) * rr,
      ];
      g.pos.push(p);
      g.col.push(core ? [1, 0.98, 0.94] : color);
      g.nrm.push(c);
      g.aux.push(core ? 190 : 140);
    }
    return g;
  };
  groups.push(marker(A, CITIES.istanbul.color, 0.03, 500));
  groups.push(marker(B, CITIES.houston.color, 0.03, 500));
  groups.push(marker(T, CITIES.thessaloniki.color, 0.017, 340));

  // View: the middle of the long route faces +Z, east is +X, north is up.
  const M = norm3([A[0] + B[0], A[1] + B[1], A[2] + B[2]]);
  const X = norm3([A[0] - dot3(A, M) * M[0], A[1] - dot3(A, M) * M[1], A[2] - dot3(A, M) * M[2]]);
  const Y = cross3(M, X);
  const view = (v) => [dot3(v, X), dot3(v, Y), dot3(v, M)];

  return mergeGroups(groups, rand, view);
}

/* ------------------------------------------------------------------ */
/* Groups of points: thinned one by one, then interleaved               */
/* ------------------------------------------------------------------ */

/**
 * A group is { pos, col, nrm, aux, want, area, exact }: candidate points
 * (colours in sRGB, 0..1), how many to keep, and the area they cover (a first
 * guess for the spacing). `exact` groups are already evenly spaced.
 * Each group is thinned on its own, so sparse features (a route, a bridge)
 * keep their share, and the result is interleaved so any prefix has all of them.
 */
function mergeGroups(groups, rand, view = (v) => v) {
  const merged = [];
  for (const g of groups) {
    const n = g.pos.length;
    let order;
    if (g.exact) order = Array.from({ length: n }, (_, i) => i).sort(() => rand() - 0.5);
    else {
      const flat = new Float32Array(n * 3);
      g.pos.forEach((p, i) => flat.set(p, i * 3));
      order = progressiveSelect(flat, n, g.want, g.area).order;
    }
    order.forEach((i, rank) => merged.push({ key: (rank + rand()) / order.length, p: view(g.pos[i]), c: g.col[i], n: view(g.nrm[i]), a: g.aux[i] }));
  }
  merged.sort((a, b) => a.key - b.key);
  const count = Math.min(COUNT, merged.length);
  const pos = new Float32Array(count * 3), col = new Float32Array(count * 3), nrm = new Float32Array(count * 3);
  const aux = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    pos.set(merged[i].p, i * 3);
    col.set(merged[i].c.map(srgbToLinear), i * 3);
    nrm.set(merged[i].n, i * 3);
    aux[i] = merged[i].a;
  }
  return { pos, col, nrm, aux, order: Array.from({ length: count }, (_, i) => i), surfaces: groups.length };
}

/* ------------------------------------------------------------------ */
/* Write                                                               */
/* ------------------------------------------------------------------ */

function grade(rgbLinear, g) {
  if (!g) return rgbLinear;
  let [r, gg, b] = rgbLinear.map(linearToSrgb);
  const luma = r * 0.299 + gg * 0.587 + b * 0.114;
  const sat = g.sat ?? 1, gain = g.gain ?? 1, lift = g.lift ?? 0;
  [r, gg, b] = [r, gg, b].map((c) => clamp01((luma + (c - luma) * sat) * gain * (1 - lift) + lift));
  return [r, gg, b].map(srgbToLinear);
}

async function writePoints(target, { pos, col, nrm, aux, order }, outDir) {
  const R = target.rotate ? eulerMatrix(target.rotate) : null;
  const count = order.length;
  const p = new Float32Array(count * 3);
  const nn = new Float32Array(count * 3);
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let k = 0; k < count; k++) {
    const i = order[k];
    let x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    let nx = nrm[i * 3], ny = nrm[i * 3 + 1], nz = nrm[i * 3 + 2];
    if (R) {
      [x, y, z] = [R[0] * x + R[1] * y + R[2] * z, R[3] * x + R[4] * y + R[5] * z, R[6] * x + R[7] * y + R[8] * z];
      [nx, ny, nz] = [R[0] * nx + R[1] * ny + R[2] * nz, R[3] * nx + R[4] * ny + R[5] * nz, R[6] * nx + R[7] * ny + R[8] * nz];
    }
    p[k * 3] = x; p[k * 3 + 1] = y; p[k * 3 + 2] = z;
    nn[k * 3] = nx; nn[k * 3 + 1] = ny; nn[k * 3 + 2] = nz;
    for (let a = 0; a < 3; a++) {
      if (p[k * 3 + a] < min[a]) min[a] = p[k * 3 + a];
      if (p[k * 3 + a] > max[a]) max[a] = p[k * 3 + a];
    }
  }
  const centre = target.centre ?? [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
  const half = [0, 1, 2].map((a) => Math.max(max[a] - centre[a], centre[a] - min[a]));
  const scale = 1 / Math.max(half[0], half[1], half[2]);

  const STRIDE = 12;
  const buf = Buffer.alloc(32 + count * STRIDE);
  buf.write('PTS2', 0, 'ascii');
  buf.writeUInt32LE(count, 4);
  buf.writeUInt32LE(STRIDE, 8);
  buf.writeFloatLE(half[0] * scale, 12);
  buf.writeFloatLE(half[1] * scale, 16);
  buf.writeFloatLE(half[2] * scale, 20);
  for (let k = 0; k < count; k++) {
    const i = order[k];
    const o = 32 + k * STRIDE;
    for (let a = 0; a < 3; a++) {
      const v = (p[k * 3 + a] - centre[a]) * scale;
      buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), o + a * 2);
    }
    const c = grade([col[i * 3], col[i * 3 + 1], col[i * 3 + 2]], target.grade);
    for (let a = 0; a < 3; a++) buf.writeUInt8(Math.round(clamp01(linearToSrgb(c[a])) * 255), o + 6 + a);
    const [ex, ey] = octEncode(nn[k * 3], nn[k * 3 + 1], nn[k * 3 + 2]);
    buf.writeInt8(ex, o + 9);
    buf.writeInt8(ey, o + 10);
    buf.writeUInt8(aux ? aux[i] : 128, o + 11);
  }
  await fs.mkdir(outDir, { recursive: true });
  await fs.writeFile(path.join(outDir, `${target.name}.bin`), buf);
  return { bytes: buf.length, half: half.map((h) => h * scale) };
}

/* ------------------------------------------------------------------ */
/* Preview: labelled orthographic views of the raw model               */
/* ------------------------------------------------------------------ */

async function preview(target, cand, n, dir) {
  const { pos, col } = cand;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) {
    const v = pos[i * 3 + a];
    if (v < min[a]) min[a] = v;
    if (v > max[a]) max[a] = v;
  }
  const span = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
  const step = Math.pow(10, Math.floor(Math.log10(span / 4)));
  const grid = span / step > 12 ? step * 5 : span / step > 6 ? step * 2 : step;
  const S = 760, PAD = 30;
  const views = [
    { name: 'top-xz', a: 0, b: 2, flipB: false, depth: 1 },
    { name: 'front-xy', a: 0, b: 1, flipB: true, depth: 2 },
    { name: 'side-zy', a: 2, b: 1, flipB: true, depth: 0 },
  ];
  await fs.mkdir(dir, { recursive: true });
  for (const v of views) {
    const k = (S - PAD * 2) / span;
    const ox = (min[v.a] + max[v.a]) / 2, oy = (min[v.b] + max[v.b]) / 2;
    const px = (x) => Math.round(S / 2 + (x - ox) * k);
    const py = (y) => Math.round(S / 2 + (v.flipB ? -1 : 1) * (y - oy) * k);
    const img = Buffer.alloc(S * S * 3, 12);
    const zbuf = new Float32Array(S * S).fill(-Infinity);
    for (let i = 0; i < n; i++) {
      const x = px(pos[i * 3 + v.a]), y = py(pos[i * 3 + v.b]);
      if (x < 0 || y < 0 || x >= S || y >= S) continue;
      const d = pos[i * 3 + v.depth] * (v.name === 'top-xz' ? 1 : v.name === 'front-xy' ? 1 : 1);
      if (d < zbuf[y * S + x]) continue;
      zbuf[y * S + x] = d;
      for (let c = 0; c < 3; c++) img[(y * S + x) * 3 + c] = Math.round(clamp01(linearToSrgb(col[i * 3 + c])) * 255);
    }
    let lines = '';
    const label = (t, x, y) => `<text x="${x}" y="${y}" font-family="Helvetica" font-size="11" fill="#ff0">${t}</text>`;
    for (let g = Math.ceil(min[v.a] / grid) * grid; g <= max[v.a]; g += grid) {
      lines += `<line x1="${px(g)}" y1="0" x2="${px(g)}" y2="${S}" stroke="#ff0" stroke-opacity="${Math.abs(g) < 1e-9 ? 0.7 : 0.22}"/>` + label(+g.toFixed(4), px(g) + 2, 11);
    }
    for (let g = Math.ceil(min[v.b] / grid) * grid; g <= max[v.b]; g += grid) {
      lines += `<line x1="0" y1="${py(g)}" x2="${S}" y2="${py(g)}" stroke="#ff0" stroke-opacity="${Math.abs(g) < 1e-9 ? 0.7 : 0.22}"/>` + label(+g.toFixed(4), 2, py(g) - 2);
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}">${lines}${label(`${target.name} ${v.name}  (${'xyz'[v.a]} right, ${'xyz'[v.b]} ${v.flipB ? 'up' : 'down'})`, 8, S - 8)}</svg>`;
    await sharp(img, { raw: { width: S, height: S, channels: 3 } }).composite([{ input: Buffer.from(svg) }]).png().toFile(path.join(dir, `${target.name}-${v.name}.png`));
  }
  console.log(`   preview: bbox x[${min[0].toFixed(2)}, ${max[0].toFixed(2)}] y[${min[1].toFixed(2)}, ${max[1].toFixed(2)}] z[${min[2].toFixed(2)}, ${max[2].toFixed(2)}]  grid ${grid}`);
}

/* ------------------------------------------------------------------ */

async function main() {
  const argv = process.argv.slice(2);
  const opt = (name, fallback) => {
    const i = argv.indexOf(name);
    if (i === -1) return fallback;
    const v = argv[i + 1];
    argv.splice(i, 2);
    return v;
  };
  const modelsDir = path.resolve(opt('--models', path.join(HERE, '../../public/assets')));
  const outDir = path.resolve(opt('--out', path.join(HERE, '../../public/points')));
  const wantPreview = argv.includes('--preview');
  const only = argv.filter((a) => !a.startsWith('--'));

  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule() });

  for (const target of TARGETS) {
    if (only.length && !only.includes(target.name)) continue;
    const t0 = Date.now();
    const rand = mulberry32(seedOf(target.name));
    let cand, order, surfaces;

    if (target.kind === 'globe') {
      cand = await globeCandidates(target, rand);
      order = cand.order;
      surfaces = cand.surfaces;
    } else if (target.kind === 'terrain' || target.kind === 'city') {
      const groups = await (target.kind === 'terrain' ? terrainGroups : cityGroups)(target, rand, COUNT);
      cand = mergeGroups(groups, rand);
      order = cand.order;
      surfaces = cand.surfaces;
    } else {
      imageCache.clear();
      const doc = await io.read(path.join(modelsDir, target.src));
      const surf = await readSurfaces(doc, target);
      if (!surf.length) throw new Error(`${target.name}: nothing to sample`);
      surfaces = surf.length;
      const total = (target.count ?? COUNT) * (target.oversample ?? 5);
      if (wantPreview) {
        const raw = sampleCandidates(surf, 400000, mulberry32(7), { ...target, keep: null });
        for (const s of surf) console.log('    ', String(s.tcount).padStart(7), 'tris', s.label);
        await preview(target, raw, 400000, path.join(HERE, 'preview'));
      }
      cand = sampleCandidates(surf, total, rand, target);
      order = progressiveSelect(cand.pos, total, target.count ?? COUNT, cand.area).order;
    }

    const info = await writePoints(target, { ...cand, order }, outDir);
    console.log(
      `${target.name.padEnd(18)} ${String(order.length).padStart(6)} pts ${(info.bytes / 1024).toFixed(0).padStart(5)} KB  ` +
        `${String(surfaces).padStart(3)} surfaces  extents ${info.half.map((h) => h.toFixed(2)).join(' x ')}  ${((Date.now() - t0) / 1000).toFixed(1)} s`
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
