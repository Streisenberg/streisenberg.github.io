/**
 * Where a shape sits on screen, and how it turns while its scene scrolls past.
 *
 * Scenes name a pose in their `data-pose` attribute. A pose is a function of
 *   q    how far the scene has travelled through the viewport (0 = its top
 *        edge enters at the bottom, 1 = its bottom edge leaves at the top)
 *   env  the visible area at the shape's distance, in world units
 */
import type { Pose } from "./engine";
import type { Formation, SceneKind } from "./formations";

export interface Env {
  halfW: number;
  halfH: number;
  /** wide layout: copy pinned beside the shape. Otherwise the shape sits above the copy. */
  pinned: boolean;
  time: number;
  calm: boolean;
  /** points drawn, to keep surfaces closed when fewer are used */
  count: number;
  /** share of the window, from the bottom, taken by whatever follows this scene (the footer) */
  below: number;
  /** how far the scene's top edge has travelled above the top of the window, in window heights */
  past: number;
}

export interface Placed extends Pose {
  cell: number;
  dim: number;
  /** where the backdrop glows: x, y as fractions of the view, and a radius */
  glow: [number, number, number];
}

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * The angle of a shape that turns by itself. `scrolled` is the turn its scene
 * gives it. A spinning shape goes right round, slowly while its front faces the
 * viewer and quickly while its back does, so the front is what is mostly seen.
 * With reduced motion it only follows the scroll, and its front stays forward.
 */
const turning = (f: Formation, scrolled: number, env: Env) => {
  if (!f.spin) return scrolled;
  const a = scrolled + (env.calm ? 0 : env.time * f.spin);
  return a - 0.6 * Math.sin(a);
};

type PoseFn = (f: Formation, q: number, env: Env, kind: SceneKind) => Omit<Placed, "cell" | "glow"> & { glow?: number };

/** A chapter: the shape takes one half of a wide screen, or the upper part of a narrow one. */
const beside = (sign: 1 | -1): PoseFn => (f, q, env) => {
  const sway = env.calm ? 0 : Math.sin(env.time * 0.23) * 0.035;
  if (env.pinned) {
    const r = Math.min(env.halfH * 0.66, env.halfW * 0.43);
    return { x: sign * env.halfW * 0.46, y: -env.halfH * 0.03, z: 0, scale: r * f.fit, rx: f.rx, ry: f.ry + f.turn * (q - 0.5) + sway, rz: 0, dim: 1 };
  }
  const r = Math.min(env.halfW * 0.9, env.halfH * 0.36);
  return {
    x: 0,
    y: env.halfH * mix(0.44, 0.52, smooth(0.36, 0.7, q)),
    z: 0,
    scale: r * f.fit,
    rx: f.rx,
    ry: f.ry + f.turn * (q - 0.5) + sway,
    rz: 0,
    // once the copy scrolls over the shape, the shape steps back
    dim: 1 - 0.62 * smooth(0.04, 0.42, env.past),
  };
};

/** A passage: the vehicle crosses the screen while the page scrolls. `sign` -1 travels west (leftwards). */
const crossing = (sign: 1 | -1): PoseFn => (f, q, env) => {
  const along = mix(-0.66, 0.66, smooth(0.08, 0.92, q)) * sign;
  const r = env.pinned ? Math.min(env.halfH * 0.6, env.halfW * 0.38) : Math.min(env.halfW * 0.8, env.halfH * 0.3);
  return {
    x: env.halfW * along * (env.pinned ? 1 : 0.5),
    y: env.halfH * ((env.pinned ? 0.04 : 0.3) + 0.12 * Math.sin(Math.PI * q)),
    z: 0,
    scale: r * f.fit,
    rx: f.rx,
    // nose first: a three-quarter view that opens as it passes
    ry: f.ry + sign * -0.5 * (q - 0.5) + (sign === 1 ? 0 : 0),
    rz: sign * -0.07 + (env.calm ? 0 : Math.sin(env.time * 0.6) * 0.012),
    dim: 1,
  };
};

const POSES: Record<string, PoseFn> = {
  left: beside(-1),
  right: beside(1),
  west: crossing(-1),
  east: crossing(1),

  /** The opening: the tissue lies like a slide on a bench and turns slowly. */
  hero: (f, q, env) => {
    const drift = env.calm ? 0 : env.time * 0.012;
    if (env.pinned) {
      const r = Math.min(env.halfH * 0.84, env.halfW * 0.5);
      return { x: env.halfW * 0.4, y: -env.halfH * 0.04, z: 0, scale: r * f.fit, rx: f.rx - (q - 0.43) * 0.5, ry: f.ry + (q - 0.43) * f.turn, rz: 0.2 + drift + (q - 0.43) * 0.7, dim: 1 };
    }
    const r = Math.min(env.halfW * 0.86, env.halfH * 0.36);
    return { x: 0, y: env.halfH * 0.4, z: 0, scale: r * f.fit, rx: f.rx - 0.1, ry: f.ry * 0.6, rz: 0.2 + drift + (q - 0.43) * 0.7, dim: 1 - 0.3 * smooth(0.1, 0.4, env.past) };
  },

  /** Publications: the medal keeps to the lower left while the list scrolls. */
  research: (f, q, env) => {
    const spin = f.ry + turning(f, f.turn * (q - 0.3) * 2.2, env) + (env.calm || f.spin ? 0 : Math.sin(env.time * 0.2) * 0.06);
    if (env.pinned) {
      const r = Math.min(env.halfH * 0.36, env.halfW * 0.2);
      return { x: -env.halfW * 0.6, y: -env.halfH * 0.36, z: 0, scale: r * f.fit, rx: f.rx, ry: spin, rz: 0, dim: 1 };
    }
    const r = Math.min(env.halfW * 0.62, env.halfH * 0.27);
    return { x: 0, y: env.halfH * 0.46, z: 0, scale: r * f.fit, rx: f.rx, ry: spin, rz: 0, dim: 1 - 0.72 * smooth(0.04, 0.4, env.past) };
  },

  /** Contact: the globe rises like a horizon, the route arching over it. */
  contact: (f, q, env) => {
    const radius = Math.min(Math.max(env.halfW * 0.94, env.halfH * 1.15), env.halfH * 2.3);
    const rise = smooth(0.0, 0.5, q);
    // the crest of the dome climbs to about a third of the way up the window
    // ...and keeps clear of the footer as it comes up
    const crest = Math.min(0.8, Math.max(mix(0.16, env.pinned ? 0.36 : 0.3, rise), env.below + 0.15));
    return {
      x: 0,
      y: -env.halfH + crest * 2 * env.halfH - radius,
      z: 0,
      scale: radius / 0.86,
      rx: f.rx,
      ry: f.ry + f.turn * (q - 0.6) + (env.calm ? 0 : Math.sin(env.time * 0.11) * 0.03),
      rz: 0,
      dim: 1,
      glow: 0.9,
    };
  },

  /** The head of a sub-page: the shape keeps to the right, clear of the title. */
  header: (f, q, env, kind) => {
    const whole = kind === "globe"; // show the planet whole, tipped to bring the route forward
    const rx = whole ? 0.5 : f.rx, ry0 = whole ? 0.25 : f.ry;
    const sway = env.calm || f.spin ? 0 : Math.sin(env.time * 0.2) * 0.05;
    const ry = ry0 + turning(f, f.turn * (q - 0.5), env) + sway;
    if (env.pinned) {
      const r = Math.min(env.halfH * 0.5, env.halfW * 0.3);
      return { x: env.halfW * 0.56, y: env.halfH * 0.02, z: 0, scale: r * f.fit, rx, ry, rz: 0, dim: 1 };
    }
    const r = Math.min(env.halfW * 0.5, env.halfH * 0.22);
    return { x: env.halfW * 0.42, y: env.halfH * 0.56, z: 0, scale: r * f.fit, rx, ry, rz: 0, dim: 0.85 };
  },

  centre: (f, q, env) => {
    const r = Math.min(env.halfH * 0.6, env.halfW * 0.6);
    return { x: 0, y: 0, z: 0, scale: r * f.fit, rx: f.rx, ry: f.ry + f.turn * (q - 0.5), rz: 0, dim: 1 };
  },
};

export const REST: Placed = { x: 0, y: 0, z: 0, scale: 1, rx: 0, ry: 0, rz: 0, cell: 0.03, dim: 1, glow: [0.5, 0.5, 0.5] };

export function place(name: string, f: Formation, q: number, env: Env, kind: SceneKind): Placed {
  const p = (POSES[name] ?? POSES.centre)(f, q, env, kind);
  // cells grow with the shape, and grow a little more when fewer are drawn
  const cell = 0.0105 * p.scale * f.cell * Math.sqrt(60000 / Math.max(1, env.count));
  const gy = Math.max(-0.1, 0.5 + (0.5 * p.y) / env.halfH);
  return { ...p, cell, glow: [0.5 + (0.5 * p.x) / env.halfW, gy, p.glow ?? 0.42] };
}
