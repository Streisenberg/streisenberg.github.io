/**
 * The opening shape: a section of bone marrow, the tissue this research maps,
 * drawn as a spatial plot. Round gaps are fat cells, cyan rings line sinusoids,
 * a red-lined vessel crosses it, two lymphoid aggregates sit in magenta and
 * green, and a few large gold megakaryocytes are scattered through.
 *
 * It is generated here rather than downloaded, in the same 12-byte layout as
 * the baked point files, so the first paint needs no network.
 */
import { STRIDE } from "./formations";

type Rgb = [number, number, number];

const hex = (h: string): Rgb => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const STROMA = hex("#6f77c9");
const MYELOID = hex("#8f85ff");
const ERYTHROID = hex("#ff9d57");
const LYMPH_CORE = hex("#df73ff");
const LYMPH_MANTLE = hex("#46e0a4");
const SINUSOID = hex("#4fd5ea");
const VESSEL = hex("#ff6470");
const MEGA = hex("#f2c866");
const RARE = hex("#6fa8ff");

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth value noise, 0..1. */
function makeNoise(rand: () => number) {
  const N = 64;
  const grid = new Float32Array(N * N);
  for (let i = 0; i < grid.length; i++) grid[i] = rand();
  const at = (x: number, y: number) => grid[(((y % N) + N) % N) * N + (((x % N) + N) % N)];
  return (x: number, y: number) => {
    const x0 = Math.floor(x), y0 = Math.floor(y);
    let fx = x - x0, fy = y - y0;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
  };
}

interface Cell {
  x: number;
  y: number;
  colour: Rgb;
  size: number;
}

/**
 * @param count   points to produce
 * @param formed  how many of them belong to the shape (the rest drift loose)
 */
export function makeTissue(count: number, formed: number): Uint8Array {
  const rand = mulberry32(190522);
  const noise = makeNoise(rand);
  const visible = Math.max(1500, Math.min(17000, Math.round(formed * 0.3)));

  // The outline: a lobed blob, a little wider than tall.
  const [p1, p2, p3] = [rand() * 6.28, rand() * 6.28, rand() * 6.28];
  const edge = (a: number) => 0.8 + 0.085 * Math.sin(2 * a + p1) + 0.06 * Math.sin(3 * a + p2) + 0.035 * Math.sin(5 * a + p3);
  const inside = (x: number, y: number) => Math.hypot(x, y / 0.8) < edge(Math.atan2(y / 0.8, x));

  // Lymphoid aggregates: dense, with no fat inside.
  const aggregates = [
    { x: -0.34, y: 0.22, r: 0.15 },
    { x: 0.42, y: -0.2, r: 0.115 },
  ];
  // Sinusoids: open lumens with a lining.
  const lumens = [
    { x: 0.2, y: 0.34, rx: 0.1, ry: 0.07, a: 0.5 },
    { x: -0.5, y: -0.24, rx: 0.085, ry: 0.06, a: -0.4 },
    { x: 0.05, y: -0.42, rx: 0.075, ry: 0.05, a: 0.2 },
  ];
  const lumenDist = (l: (typeof lumens)[number], x: number, y: number) => {
    const c = Math.cos(l.a), s = Math.sin(l.a), dx = x - l.x, dy = y - l.y;
    return Math.hypot((dx * c + dy * s) / l.rx, (-dx * s + dy * c) / l.ry); // 1 on the rim
  };
  // One vessel, wandering from side to side.
  const vesselY = (x: number) => 0.02 + 0.2 * Math.sin(2.2 * x + 1.1) + 0.06 * Math.sin(5.3 * x + 0.4);
  const vesselDist = (x: number, y: number) => Math.abs(y - vesselY(x)) / Math.hypot(1, 0.44 * Math.cos(2.2 * x + 1.1) + 0.32 * Math.cos(5.3 * x + 0.4));

  // Fat cells: round gaps, kept clear of the structures above.
  const fat: { x: number; y: number; r: number }[] = [];
  for (let tries = 0; tries < 4000 && fat.length < 46; tries++) {
    const x = rand() * 1.8 - 0.9, y = rand() * 1.5 - 0.75, r = 0.04 + rand() * 0.055;
    if (!inside(x, y) || !inside(x + r, y) || !inside(x - r, y) || !inside(x, y + r) || !inside(x, y - r)) continue;
    if (aggregates.some((g) => Math.hypot(x - g.x, y - g.y) < g.r + r + 0.02)) continue;
    if (lumens.some((l) => Math.hypot(x - l.x, y - l.y) < Math.max(l.rx, l.ry) + r + 0.03)) continue;
    if (vesselDist(x, y) < r + 0.05) continue;
    if (fat.some((f) => Math.hypot(x - f.x, y - f.y) < f.r + r + 0.022)) continue;
    fat.push({ x, y, r });
  }

  const open = (x: number, y: number) =>
    !inside(x, y) ||
    vesselDist(x, y) < 0.017 ||
    lumens.some((l) => lumenDist(l, x, y) < 0.8) ||
    fat.some((f) => Math.hypot(x - f.x, y - f.y) < f.r);

  // Share of the bounding box that holds cells, to choose the spacing.
  let hits = 0;
  for (let i = 0; i < 6000; i++) if (!open(rand() * 2 - 1, rand() * 1.6 - 0.8)) hits++;
  const area = (hits / 6000) * 3.2;
  const spacing = Math.sqrt((2 * area) / (Math.sqrt(3) * visible));

  const cells: Cell[] = [];
  const shade = (c: Rgb, k: number): Rgb => [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)];
  const rowH = (spacing * Math.sqrt(3)) / 2;
  for (let row = 0, y = -0.82; y < 0.82; y += rowH, row++) {
    for (let x = -1 + (row % 2 ? spacing / 2 : 0); x < 1; x += spacing) {
      const cx = x + (rand() - 0.5) * spacing * 0.62, cy = y + (rand() - 0.5) * spacing * 0.62;
      if (open(cx, cy)) continue;
      const k = 0.8 + rand() * 0.34;
      let colour: Rgb, size = 112 + rand() * 30;
      const agg = aggregates.find((g) => Math.hypot(cx - g.x, cy - g.y) < g.r);
      const lumen = lumens.find((l) => lumenDist(l, cx, cy) < 1.24);
      if (agg) colour = shade(Math.hypot(cx - agg.x, cy - agg.y) < agg.r * 0.58 ? LYMPH_CORE : LYMPH_MANTLE, k);
      else if (lumen) colour = shade(SINUSOID, k * 1.04);
      else if (vesselDist(cx, cy) < 0.04) colour = shade(VESSEL, k * 1.04);
      else {
        const n = noise(cx * 3.1 + 11, cy * 3.1 + 7) * 0.7 + noise(cx * 7.3 + 3, cy * 7.3 + 19) * 0.3;
        const roll = rand();
        if (roll < 0.012) { colour = MEGA; size = 205 + rand() * 30; } // megakaryocytes: few, and large
        else if (roll < 0.06) colour = shade(RARE, k);
        else if (n > 0.62) colour = shade(ERYTHROID, k * 0.96);
        else if (n < 0.36) colour = shade(MYELOID, k);
        else colour = shade(STROMA, k * 0.92);
      }
      cells.push({ x: cx, y: cy, colour, size });
    }
  }
  // any order: the flight staggers cells by index, and neighbours should not leave together
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [cells[i], cells[j]] = [cells[j], cells[i]];
  }

  const out = new Uint8Array(count * STRIDE);
  const dv = new DataView(out.buffer);
  const shown = Math.min(cells.length, formed);
  for (let i = 0; i < count; i++) {
    // cells beyond the visible ones wait, unseen, inside the tissue until a flight needs them
    const cell = cells[i < shown ? i : Math.floor(rand() * Math.max(1, shown))];
    if (!cell) break;
    const o = i * STRIDE;
    const z = (noise(cell.x * 2.2 + 31, cell.y * 2.2 + 5) - 0.5) * 0.09;
    dv.setInt16(o, Math.round(cell.x * 32767), true);
    dv.setInt16(o + 2, Math.round(cell.y * 32767), true);
    dv.setInt16(o + 4, Math.round(z * 32767), true);
    out[o + 6] = cell.colour[0];
    out[o + 7] = cell.colour[1];
    out[o + 8] = cell.colour[2];
    // normal: straight out of the section (octahedral 0, 0)
    out[o + 11] = i < shown ? Math.round(cell.size) : 0;
  }
  return out;
}
