/**
 * The runtime ties the page to the stage.
 *
 * A page marks its scenes in the markup:
 *
 *   <section data-scene="white-tower" data-pose="right" data-tint="#4fd5ea"
 *            data-beat="Thessaloniki" data-lead="1">
 *
 *   data-scene  the shape the cells take here (see formations.ts), or "dust"
 *   data-pose   where it sits and how it moves (see poses.ts)
 *   data-tint   the scene colour
 *   data-beat   optional: a stop on the story rail
 *   data-lead   length of the flight into the scene, in viewport heights
 *
 * While the page scrolls, the flight into scene k plays over the last `lead`
 * viewport heights before its top edge reaches the top of the window. Each
 * scene element receives two custom properties, --in and --out (0..1), which
 * the stylesheet uses to bring its copy in and out. Left unset, both leave the
 * copy fully visible, so the page reads normally if this script never runs.
 */
import Lenis from "lenis";
import { CAMERA_Z, Stage, TAN_HALF_FOV, type Rgb, type StageEnd } from "./engine";
import { FILE_COUNT, FORMATIONS, HEADER_BYTES, LOOSE, STRIDE, TIERS, isFormation, type FormationId, type SceneKind, type Tier } from "./formations";
import { REST, place, type Env, type Placed } from "./poses";
import { makeTissue } from "./tissue";

/** Wide layout: copy pinned beside the shape. Keep in step with the same query in globals.css. */
export const PINNED_QUERY = "(min-width: 900px) and (min-height: 620px)";

interface Scene {
  el: HTMLElement;
  kind: SceneKind;
  pose: string;
  tint: Rgb;
  lead: number;
  beat: string | null;
  top: number;
  height: number;
  start: number;
  end: number;
  wroteIn: string;
  wroteOut: string;
}

export interface Beat {
  label: string;
  el: HTMLElement;
}
export interface StoryState {
  beats: Beat[];
  active: number;
}
type Listener = (state: StoryState) => void;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v: number) => v * v * (3 - 2 * v);
const now = () => performance.now() / 1000;
const DEFAULT_TINT: Rgb = [0.56, 0.52, 1];

function parseTint(value: string | undefined): Rgb {
  const m = value && /^#?([0-9a-f]{6})$/i.exec(value.trim());
  if (!m) return DEFAULT_TINT;
  const n = parseInt(m[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function pickTier(): Tier {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  const coarse = matchMedia("(pointer: coarse)").matches;
  const small = Math.min(window.screen.width, window.screen.height) < 700;
  if (nav.connection?.saveData) return "low";
  if (!coarse && !small) return (nav.hardwareConcurrency ?? 8) <= 2 ? "mid" : "high";
  return (nav.deviceMemory ?? 8) <= 4 || (nav.hardwareConcurrency ?? 8) <= 4 ? "low" : "mid";
}

/** Read a point file, or only its first `count` points when the server honours byte ranges. */
async function fetchPoints(url: string, count: number): Promise<Uint8Array> {
  const want = HEADER_BYTES + count * STRIDE;
  const res = await fetch(url, count < FILE_COUNT ? { headers: { Range: `bytes=0-${want - 1}` } } : undefined);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const buf = await res.arrayBuffer();
  if (buf.byteLength < HEADER_BYTES || new DataView(buf).getUint32(0, true) !== 0x32535450) throw new Error(`${url}: not a point file`);
  const have = Math.min(count, new DataView(buf).getUint32(4, true), Math.floor((buf.byteLength - HEADER_BYTES) / STRIDE));
  const out = new Uint8Array(count * STRIDE);
  out.set(new Uint8Array(buf, HEADER_BYTES, have * STRIDE));
  return out;
}

class Runtime {
  private canvas: HTMLCanvasElement | null = null;
  private stage: Stage | null = null;
  private lenis: Lenis | null = null;
  private scenes: Scene[] = [];
  private beats: Beat[] = [];
  private beatScenes: Scene[] = [];
  private active = -1;
  private listeners = new Set<Listener>();
  private raf = 0;
  private cleanups: (() => void)[] = [];

  private calm = false;
  private pinned = false;
  private vh = 1;
  private limit = 0;
  private dpr = 1;
  private baseCount: number = TIERS.high.count;
  private env: Env = { halfW: 1, halfH: 1, pinned: false, time: 0, calm: false, count: TIERS.high.count, below: 0, past: 0 };
  private dirty = true;

  private asked = new Set<FormationId>();
  private readyAt = new Map<FormationId, number>();

  private clock = 0;
  private lastY = -1;
  private lastMoved = 0;
  private lastDrawn = 0;
  private route = 0;
  private routeTarget = 0;
  private warpUntil = 0;
  private ambient: Rgb = [...DEFAULT_TINT];
  private glow = { x: 0.5, y: 0.5, size: 0.42, amount: 0 };
  private pointer = { x: 0, y: 0, tx: 0, ty: 0, heat: 0, force: 0 };
  private slow = 0;
  private settleUntil = 0;
  private progressEl: HTMLElement | null = null;
  private wroteProgress = "";

  /** Start drawing on this canvas. Returns the function that stops it. */
  mount(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const params = new URLSearchParams(window.location.search);
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    this.calm = reduce.matches || params.has("calm");
    const tier = TIERS[pickTier()];
    this.baseCount = tier.count;
    this.dpr = Math.min(window.devicePixelRatio || 1, tier.dpr);
    this.stage = Stage.create(canvas, { count: tier.count, loose: LOOSE, msaa: tier.msaa, force: params.has("forcegl") });
    const root = document.documentElement;
    root.classList.toggle("no-stage", !this.stage);
    root.classList.toggle("has-stage", !!this.stage);
    root.classList.add("is-live"); // scroll-linked styles may now rely on --in and --out
    this.asked.clear();
    this.readyAt.clear();

    if (!this.calm) this.lenis = new Lenis({ lerp: 0.11, wheelMultiplier: 1, autoRaf: false });

    const on = <K extends keyof WindowEventMap>(type: K, fn: (e: WindowEventMap[K]) => void, opts?: AddEventListenerOptions) => {
      window.addEventListener(type, fn, opts);
      this.cleanups.push(() => window.removeEventListener(type, fn, opts));
    };
    on("resize", () => (this.dirty = true), { passive: true });
    on("pointermove", (e) => {
      if (e.pointerType === "touch" || !this.canvas) return;
      this.pointer.tx = (e.clientX / Math.max(1, this.canvas.clientWidth)) * 2 - 1;
      this.pointer.ty = 1 - (e.clientY / Math.max(1, this.canvas.clientHeight)) * 2;
      this.pointer.heat = 1;
    }, { passive: true });
    const visibility = () => {
      cancelAnimationFrame(this.raf);
      if (!document.hidden) {
        this.clock = now();
        this.raf = requestAnimationFrame(this.frame);
      }
    };
    document.addEventListener("visibilitychange", visibility);
    this.cleanups.push(() => document.removeEventListener("visibilitychange", visibility));
    const calmChanged = () => window.location.reload(); // rare; simplest way to rebuild everything in the other mode
    reduce.addEventListener("change", calmChanged);
    this.cleanups.push(() => reduce.removeEventListener("change", calmChanged));
    if ("ResizeObserver" in window) {
      const ro = new ResizeObserver(() => (this.dirty = true));
      ro.observe(document.body);
      this.cleanups.push(() => ro.disconnect());
    }
    document.fonts?.ready.then(() => (this.dirty = true));

    this.clock = now();
    this.settleUntil = this.clock + 2.5;
    this.collect();
    this.raf = requestAnimationFrame(this.frame);
    return () => this.unmount();
  }

  private unmount() {
    cancelAnimationFrame(this.raf);
    for (const fn of this.cleanups.splice(0)) fn();
    this.lenis?.destroy();
    this.lenis = null;
    this.stage?.destroy();
    this.stage = null;
    this.canvas = null;
    this.scenes = [];
  }

  /* ---------------------------------------------------------------- */
  /* Scenes                                                            */
  /* ---------------------------------------------------------------- */

  /** Read the scenes of the page now in the document. Call after every page change. */
  collect() {
    this.scenes = Array.from(document.querySelectorAll<HTMLElement>("[data-scene]")).map((el) => ({
      el,
      kind: isFormation(el.dataset.scene) ? el.dataset.scene : "dust",
      pose: el.dataset.pose || "centre",
      tint: parseTint(el.dataset.tint),
      lead: Math.max(0.2, parseFloat(el.dataset.lead || "1") || 1),
      beat: el.dataset.beat || null,
      top: 0,
      height: 0,
      start: 0,
      end: 0,
      wroteIn: "",
      wroteOut: "",
    }));
    this.beatScenes = this.scenes.filter((s) => s.beat);
    this.beats = this.beatScenes.map((s) => ({ label: s.beat as string, el: s.el }));
    this.active = -1;
    this.lastY = -1;
    this.measure();
    this.emit();
  }

  private measure() {
    const y = window.scrollY;
    this.vh = window.innerHeight;
    this.limit = Math.max(0, document.documentElement.scrollHeight - this.vh);
    this.pinned = matchMedia(PINNED_QUERY).matches;
    this.scenes.forEach((s, k) => {
      const r = s.el.getBoundingClientRect();
      s.top = r.top + y;
      s.height = r.height;
      if (k === 0) return;
      // a last scene too short to reach the top of the window still completes at the end of the page
      s.end = Math.max(1, Math.min(s.top, this.limit));
      s.start = Math.min(s.end - 1, Math.max(s.end - s.lead * this.vh, this.scenes[k - 1].top));
    });
    if (this.canvas && this.stage) {
      const w = this.canvas.clientWidth || window.innerWidth, h = this.canvas.clientHeight || window.innerHeight;
      this.stage.resize(w, h, this.dpr);
      this.env.halfH = TAN_HALF_FOV * CAMERA_Z;
      this.env.halfW = (this.env.halfH * w) / h;
    }
    this.env.pinned = this.pinned;
    this.env.calm = this.calm;
    this.lastY = -1;
  }

  /* ---------------------------------------------------------------- */
  /* Point sets                                                        */
  /* ---------------------------------------------------------------- */

  private ensure(id: FormationId) {
    if (this.asked.has(id) || !this.stage) return;
    this.asked.add(id);
    const file = FORMATIONS[id].file;
    if (!file) {
      this.stage.upload(id, makeTissue(this.baseCount, Math.round(this.baseCount * (1 - LOOSE))));
      this.readyAt.set(id, now());
      return;
    }
    fetchPoints(file, this.baseCount).then(
      (bytes) => {
        if (!this.stage) return;
        this.stage.upload(id, bytes);
        this.readyAt.set(id, now());
        this.lastMoved = now();
      },
      () => window.setTimeout(() => this.asked.delete(id), 4000), // try again later
    );
  }

  /** 0 while a shape's points are not here yet, easing to 1 once they are: the cells gather. */
  private gathered(id: FormationId, time: number) {
    const at = this.readyAt.get(id);
    if (at === undefined) return 0;
    if (this.calm) return 1;
    const v = (time - at) / 1.6;
    return v >= 1 ? 1 : v <= 0 ? 0 : smooth(v);
  }

  /* ---------------------------------------------------------------- */
  /* The frame                                                         */
  /* ---------------------------------------------------------------- */

  private frame = (stamp: number) => {
    this.raf = requestAnimationFrame(this.frame);
    const time = stamp / 1000;
    const dt = Math.min(0.1, Math.max(0.001, time - this.clock));
    this.clock = time;
    this.lenis?.raf(stamp);
    if (this.dirty) {
      this.dirty = false;
      this.measure();
    }
    const y = this.lenis ? this.lenis.scroll : window.scrollY;
    const scenes = this.scenes, n = scenes.length;

    // route: page changes and long jumps let every cell go, then gather again
    if (this.warpUntil && time > this.warpUntil) {
      this.warpUntil = 0;
      this.routeTarget = 0;
    }
    const step = this.routeTarget > this.route ? dt * 4.6 : -dt * 1.15;
    const routeBefore = this.route;
    this.route = this.calm ? this.routeTarget : clamp01(Math.abs(this.routeTarget - this.route) < Math.abs(step) ? this.routeTarget : this.route + step);

    // pointer
    const p = this.pointer;
    p.heat *= Math.exp(-dt * 1.5);
    p.force += (p.heat - p.force) * (1 - Math.exp(-dt * 7));
    p.x += (p.tx - p.x) * (1 - Math.exp(-dt * 12));
    p.y += (p.ty - p.y) * (1 - Math.exp(-dt * 12));

    const moved = Math.abs(y - this.lastY) > 0.01;
    if (moved || this.route !== routeBefore || p.force > 0.02) this.lastMoved = time;

    if (moved) {
      this.lastY = y;
      this.writeScroll(y);
    }
    if (!this.stage) return;

    // which flight are we in?
    let b = 0, t = 1;
    for (let k = n - 1; k >= 1; k--) {
      if (y > scenes[k].start) {
        b = k;
        t = clamp01((y - scenes[k].start) / (scenes[k].end - scenes[k].start));
        break;
      }
    }
    const a = b > 0 ? b - 1 : 0;

    for (let k = Math.max(0, b - 1); k <= Math.min(n - 1, b + 2); k++) {
      const kind = scenes[k].kind;
      if (kind !== "dust") this.ensure(kind);
    }

    this.env.time = time;
    this.env.count = this.stage.count;
    let gathering = false;
    const endOf = (s: Scene | undefined): [StageEnd, Placed] => {
      if (!s || s.kind === "dust") return [{ cloud: null, pose: REST, tint: s ? s.tint : DEFAULT_TINT, scatter: 1, cell: REST.cell, dim: 1 }, REST];
      const q = clamp01((y + this.vh - s.top) / (s.height + this.vh));
      this.env.below = clamp01((y + this.vh - s.top - s.height) / this.vh);
      this.env.past = (y - s.top) / this.vh;
      const placed = place(s.pose, FORMATIONS[s.kind], q, this.env, s.kind);
      const g = this.gathered(s.kind, time);
      if (g > 0 && g < 1) gathering = true;
      return [{ cloud: g > 0 ? s.kind : null, pose: placed, tint: s.tint, scatter: 1 - g, cell: placed.cell, dim: placed.dim }, placed];
    };
    const [endA, placedA] = endOf(scenes[a]);
    const [endB, placedB] = endOf(scenes[b]);
    if (gathering) this.lastMoved = time;

    // idle: nothing is moving but the breathing, so draw at a calmer rate
    const idle = time - this.lastMoved > 1.2;
    if (idle && time - this.lastDrawn < (this.calm ? 0.5 : 1 / 31)) return;
    this.lastDrawn = time;

    const e = smooth(t);
    const ease = 1 - Math.exp(-dt * 4);
    for (let i = 0; i < 3; i++) this.ambient[i] += (endA.tint[i] + (endB.tint[i] - endA.tint[i]) * e - this.ambient[i]) * ease;
    const shapeA = endA.cloud ? 1 - endA.scatter : 0, shapeB = endB.cloud ? 1 - endB.scatter : 0;
    const presence = (shapeA + (shapeB - shapeA) * e) * (1 - this.route);
    const from = endA.cloud ? placedA : placedB, to = endB.cloud ? placedB : placedA;
    const g = this.glow, gEase = 1 - Math.exp(-dt * 5);
    g.x += (from.glow[0] + (to.glow[0] - from.glow[0]) * e - g.x) * gEase;
    g.y += (from.glow[1] + (to.glow[1] - from.glow[1]) * e - g.y) * gEase;
    g.size += (from.glow[2] + (to.glow[2] - from.glow[2]) * e - g.size) * gEase;
    g.amount += ((0.035 + 0.075 * presence) - g.amount) * gEase;

    this.stage.render({
      a: endA,
      b: endB,
      t,
      time,
      scroll: y / Math.max(1, this.vh),
      route: smooth(this.route),
      ambient: this.ambient,
      glow: g,
      pointer: { x: p.x, y: p.y, force: p.force },
      calm: this.calm,
    });

    // if frames keep arriving late while things move, ask less of the machine
    if (!idle && time > this.settleUntil && dt < 0.09) {
      this.slow = dt > 1 / 38 ? this.slow + 1 : Math.max(0, this.slow - 2);
      if (this.slow > 50) {
        this.slow = 0;
        this.settleUntil = time + 2;
        if (this.dpr > 1) {
          this.dpr = Math.max(1, this.dpr - 0.5);
          this.dirty = true;
        } else if (this.stage.count > 16000) this.stage.setCount(Math.round(this.stage.count * 0.72));
      }
    }
  };

  /** Scroll-linked styles: each scene's --in / --out, the story rail, the progress bar. */
  private writeScroll(y: number) {
    const scenes = this.scenes, n = scenes.length;
    let next = 0; // arrival of scene k + 1, walked from the end
    for (let k = n - 1; k >= 0; k--) {
      const s = scenes[k];
      const arrived = k === 0 ? 1 : clamp01((y - s.start) / (s.end - s.start));
      const vin = arrived.toFixed(3), vout = next.toFixed(3);
      if (vin !== s.wroteIn) s.el.style.setProperty("--in", (s.wroteIn = vin));
      if (vout !== s.wroteOut) s.el.style.setProperty("--out", (s.wroteOut = vout));
      next = arrived;
    }
    let active = this.beatScenes.length ? 0 : -1;
    for (let i = this.beatScenes.length - 1; i >= 0; i--) {
      if (y >= this.beatScenes[i].top - this.vh * 0.5) {
        active = i;
        break;
      }
    }
    if (active !== this.active) {
      this.active = active;
      this.emit();
    }
    if (this.progressEl) {
      const value = (this.limit > 0 ? clamp01(y / this.limit) : 0).toFixed(4);
      if (value !== this.wroteProgress) this.progressEl.style.transform = `scaleX(${(this.wroteProgress = value)})`;
    }
  }

  /* ---------------------------------------------------------------- */
  /* For the interface                                                 */
  /* ---------------------------------------------------------------- */

  private emit() {
    const state: StoryState = { beats: this.beats, active: this.active };
    for (const fn of this.listeners) fn(state);
  }

  /** Follow the story: the stops on this page and which one is current. */
  subscribe(fn: Listener) {
    this.listeners.add(fn);
    fn({ beats: this.beats, active: this.active });
    return () => {
      this.listeners.delete(fn);
    };
  }

  /** An element whose width should follow the page's scroll progress. */
  trackProgress(el: HTMLElement | null) {
    this.progressEl = el;
    this.wroteProgress = "";
    this.lastY = -1;
  }

  get reducedMotion() {
    return this.calm;
  }

  /** Scroll to a position or an element. Long jumps let the cells go and gather them at the other end. */
  scrollTo(target: number | HTMLElement, options: { instant?: boolean } = {}) {
    const y = typeof target === "number" ? target : target.getBoundingClientRect().top + window.scrollY;
    const to = Math.max(0, Math.min(y, Math.max(0, document.documentElement.scrollHeight - window.innerHeight)));
    if (!this.lenis || options.instant) {
      if (this.lenis) this.lenis.scrollTo(to, { immediate: true, force: true });
      else window.scrollTo(0, to);
      this.lastY = -1;
      return;
    }
    const far = Math.abs(to - this.lenis.scroll) > this.vh * 1.6;
    const duration = far ? 1.5 : 0.9;
    if (far) {
      this.routeTarget = 0.9;
      this.warpUntil = now() + duration * 0.72;
    }
    this.lenis.scrollTo(to, { duration, easing: (v: number) => (v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2), force: true });
  }

  /** Freeze or release page scrolling (the menu overlay uses this). */
  lock(on: boolean) {
    if (on) this.lenis?.stop();
    else this.lenis?.start();
    document.documentElement.classList.toggle("is-locked", on);
  }

  /** A page change begins: the cells let go and the page fades. Resolves when it is time to swap pages. */
  leave(): Promise<void> {
    document.documentElement.classList.add("is-leaving");
    this.routeTarget = 1;
    this.warpUntil = 0;
    return new Promise((resolve) => window.setTimeout(resolve, this.calm ? 0 : 240));
  }

  /** The new page is in the document. `fresh` is false for back and forward, where the browser restores the position. */
  arrive(fresh: boolean) {
    if (fresh) this.scrollTo(0, { instant: true });
    this.collect();
    if (!this.calm) this.route = 1; // also for back and forward: the new page's shape gathers from loose cells
    this.routeTarget = 0;
    this.settleUntil = now() + 1.5;
    const root = document.documentElement;
    root.classList.remove("is-leaving");
    root.classList.add("is-entering");
    window.setTimeout(() => root.classList.remove("is-entering"), 900);
  }
}

export const runtime = new Runtime();
