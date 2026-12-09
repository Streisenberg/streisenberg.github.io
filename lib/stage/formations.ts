/**
 * The shapes the cells can take.
 *
 * Every shape is a file of points in /public/points (made by tools/points),
 * except `tissue`, which is drawn in the browser.
 *
 *   file    where the points are; null = generated at run time
 *   rx, ry  how the shape is turned to face the viewer (radians)
 *   fit     size inside its slot (1 = the shape's largest half-extent fills it)
 *   turn    how far it turns, in radians, while its scene scrolls past
 *   spin    optional: it also turns by itself, this many radians a second on
 *           average, slowing each time its front comes round
 *   cell    size of a cell relative to the default
 */
export interface Formation {
  file: string | null;
  rx: number;
  ry: number;
  fit: number;
  turn: number;
  cell: number;
  spin?: number;
}

export const FORMATIONS = {
  tissue: { file: null, rx: -0.42, ry: -0.3, fit: 1.12, turn: 0.35, cell: 0.86 },
  "maidens-tower": { file: "/points/maidens-tower.bin", rx: 0.26, ry: 0.7, fit: 1.0, turn: 0.9, cell: 1 },
  "white-tower": { file: "/points/white-tower.bin", rx: 0.3, ry: 0.5, fit: 1.04, turn: 0.9, cell: 1 },
  "tunel-tram": { file: "/points/tunel-tram.bin", rx: 0.12, ry: 1.9, fit: 1.3, turn: 0.5, cell: 1 },
  bosphorus: { file: "/points/bosphorus.bin", rx: 0.74, ry: -0.2, fit: 1.12, turn: 0.5, cell: 0.9 },
  airliner: { file: "/points/airliner.bin", rx: 0.2, ry: 1.25, fit: 1.25, turn: 0.4, cell: 1 },
  "houston-skyline": { file: "/points/houston-skyline.bin", rx: 0.24, ry: 1.3, fit: 1.1, turn: 0.8, cell: 0.9 },
  "md-anderson": { file: "/points/md-anderson.bin", rx: 0.4, ry: 0.1, fit: 1.12, turn: 0.7, cell: 0.9 },
  medal: { file: "/points/medal.bin", rx: 0.08, ry: 0.16, fit: 0.86, turn: 1.1, cell: 0.95, spin: 0.7 },
  globe: { file: "/points/globe.bin", rx: -0.74, ry: 0, fit: 1, turn: 0.24, cell: 0.9 },
} as const satisfies Record<string, Formation>;

export type FormationId = keyof typeof FORMATIONS;
/** A scene shows a formation, or `dust`: the cells drift freely. */
export type SceneKind = FormationId | "dust";

export const isFormation = (v: string | undefined | null): v is FormationId => !!v && v in FORMATIONS;

/** How many points each device class draws. Files hold 60,000, in an order that lets any prefix stand alone. */
export const TIERS = {
  high: { count: 60000, dpr: 2, msaa: true },
  mid: { count: 36000, dpr: 2, msaa: true },
  low: { count: 24000, dpr: 1.5, msaa: false },
} as const;
export type Tier = keyof typeof TIERS;

export const FILE_COUNT = 60000;
export const HEADER_BYTES = 32;
export const STRIDE = 12;
/** Share of the points that never join a shape: the loose cells that always drift. */
export const LOOSE = 0.03;
