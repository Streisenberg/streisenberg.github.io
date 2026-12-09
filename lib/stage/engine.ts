/**
 * The stage engine: a WebGL2 canvas that draws one field of points.
 * It knows nothing about pages or scrolling; `runtime.ts` tells it, every
 * frame, which two shapes to blend and how far along the flight is.
 */
import { BACK_FRAG, BACK_VERT, POINT_FRAG, POINT_VERT } from "./shaders";
import { STRIDE } from "./formations";

export type Rgb = [number, number, number];

export interface Pose {
  x: number;
  y: number;
  z: number;
  scale: number;
  rx: number;
  ry: number;
  rz: number;
}

export interface StageEnd {
  /** id of an uploaded point set, or null when this end has no shape */
  cloud: string | null;
  pose: Pose;
  tint: Rgb;
  /** 0 = assembled, 1 = drifting loose */
  scatter: number;
  cell: number;
  dim: number;
}

export interface StageFrame {
  a: StageEnd;
  b: StageEnd;
  t: number;
  time: number;
  scroll: number;
  route: number;
  ambient: Rgb;
  glow: { x: number; y: number; size: number; amount: number };
  pointer: { x: number; y: number; force: number };
  calm: boolean;
}

export const CAMERA_Z = 10;
export const FOV = (35 * Math.PI) / 180;
export const TAN_HALF_FOV = Math.tan(FOV / 2);
const BASE: Rgb = [5 / 255, 7 / 255, 15 / 255]; // the page background, #05070f
const BLANK = "\u0000blank";

const POINT_UNIFORMS = [
  "uProj", "uViewA", "uViewB", "uTurnA", "uTurnB", "uT", "uTime", "uScatter", "uRoute", "uCell", "uDustCell", "uPx",
  "uTintA", "uTintB", "uAmbient", "uFrustum", "uScroll", "uFormed", "uDustShow", "uPointer", "uCalm", "uDim",
  "uMaxSize", "uSolid",
] as const;
const BACK_UNIFORMS = ["uRes", "uBase", "uGlow", "uGlowAt", "uGlowAmount"] as const;

type Locations<T extends readonly string[]> = Record<T[number], WebGLUniformLocation | null>;

function compile(gl: WebGL2RenderingContext, vert: string, frag: string): WebGLProgram {
  const make = (type: number, source: string) => {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error(`Shader did not compile: ${log}`);
    }
    return shader;
  };
  const program = gl.createProgram()!;
  const vs = make(gl.VERTEX_SHADER, vert);
  const fs = make(gl.FRAGMENT_SHADER, frag);
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`Program did not link: ${gl.getProgramInfoLog(program)}`);
  return program;
}

function locate<T extends readonly string[]>(gl: WebGL2RenderingContext, program: WebGLProgram, names: T): Locations<T> {
  const out = {} as Locations<T>;
  for (const name of names) out[name as T[number]] = gl.getUniformLocation(program, name);
  return out;
}

/** Rotation Rx · Ry · Rz as nine numbers, column by column. */
function turn(out: Float32Array, rx: number, ry: number, rz: number) {
  const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
  out[0] = cy * cz;
  out[1] = cx * sz + sx * sy * cz;
  out[2] = sx * sz - cx * sy * cz;
  out[3] = -cy * sz;
  out[4] = cx * cz - sx * sy * sz;
  out[5] = sx * cz + cx * sy * sz;
  out[6] = sy;
  out[7] = -sx * cy;
  out[8] = cx * cy;
}

/** Model matrix (scale, turn, move) followed by the camera, which only steps back along z. */
function view(out: Float32Array, rot: Float32Array, pose: Pose) {
  const s = pose.scale;
  out[0] = rot[0] * s; out[1] = rot[1] * s; out[2] = rot[2] * s; out[3] = 0;
  out[4] = rot[3] * s; out[5] = rot[4] * s; out[6] = rot[5] * s; out[7] = 0;
  out[8] = rot[6] * s; out[9] = rot[7] * s; out[10] = rot[8] * s; out[11] = 0;
  out[12] = pose.x; out[13] = pose.y; out[14] = pose.z - CAMERA_Z; out[15] = 1;
}

export interface StageOptions {
  count: number;
  /** share of the points that never join a shape */
  loose: number;
  msaa: boolean;
  /** accept a software renderer (only for automated checks) */
  force?: boolean;
}

export class Stage {
  private gl: WebGL2RenderingContext;
  private points!: WebGLProgram;
  private back!: WebGLProgram;
  private u!: Locations<typeof POINT_UNIFORMS>;
  private ub!: Locations<typeof BACK_UNIFORMS>;
  private vao!: WebGLVertexArrayObject;
  private buffers = new Map<string, WebGLBuffer>();
  private data = new Map<string, Uint8Array>();
  private bound: [string, string] = ["", ""];
  private proj = new Float32Array(16);
  private viewA = new Float32Array(16);
  private viewB = new Float32Array(16);
  private turnA = new Float32Array(9);
  private turnB = new Float32Array(9);
  private maxPoint = 64;
  private solid = false;
  private aspect = 1;
  private height = 1;
  lost = false;
  count: number;
  readonly loose: number;

  private constructor(private canvas: HTMLCanvasElement, gl: WebGL2RenderingContext, options: StageOptions) {
    this.gl = gl;
    this.count = options.count;
    this.loose = options.loose;
    this.init();
    canvas.addEventListener("webglcontextlost", this.onLost);
    canvas.addEventListener("webglcontextrestored", this.onRestored);
  }

  /** Returns null when the browser cannot give us a hardware WebGL2 context. */
  static create(canvas: HTMLCanvasElement, options: StageOptions): Stage | null {
    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: options.msaa,
      depth: true,
      stencil: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
      powerPreference: "default",
      failIfMajorPerformanceCaveat: !options.force,
    });
    if (!gl) return null;
    try {
      return new Stage(canvas, gl, options);
    } catch (error) {
      console.warn(error);
      return null;
    }
  }

  private init() {
    const gl = this.gl;
    this.points = compile(gl, POINT_VERT, POINT_FRAG);
    this.back = compile(gl, BACK_VERT, BACK_FRAG);
    this.u = locate(gl, this.points, POINT_UNIFORMS);
    this.ub = locate(gl, this.back, BACK_UNIFORMS);
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    for (let i = 0; i < 8; i++) gl.enableVertexAttribArray(i);
    this.maxPoint = (gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) as Float32Array)[1] || 64;
    this.solid = !(gl.getParameter(gl.SAMPLES) > 0);
    this.buffers.clear();
    this.bound = ["", ""];
    this.data.set(BLANK, new Uint8Array(this.count * STRIDE));
    for (const [id, bytes] of this.data) this.send(id, bytes);
    gl.clearColor(BASE[0], BASE[1], BASE[2], 1);
    gl.depthFunc(gl.LESS);
    gl.disable(gl.BLEND);
  }

  private onLost = (event: Event) => {
    event.preventDefault();
    this.lost = true;
  };

  private onRestored = () => {
    try {
      this.init();
      this.lost = false;
    } catch (error) {
      console.warn(error);
    }
  };

  private send(id: string, bytes: Uint8Array) {
    const gl = this.gl;
    let buffer = this.buffers.get(id);
    if (!buffer) {
      buffer = gl.createBuffer()!;
      this.buffers.set(id, buffer);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, bytes, gl.STATIC_DRAW);
    this.bound = ["", ""];
  }

  /** Hand over a point set: `count` records of 12 bytes, as laid out in tools/points/bake.mjs. */
  upload(id: string, bytes: Uint8Array) {
    this.data.set(id, bytes);
    if (!this.lost) this.send(id, bytes);
  }

  has(id: string) {
    return this.data.has(id);
  }

  /** Draw fewer points (used when frames run slow). Point sets keep their size; only a prefix is drawn. */
  setCount(count: number) {
    this.count = Math.max(1000, Math.min(count, this.count));
  }

  resize(cssWidth: number, cssHeight: number, dpr: number) {
    const w = Math.max(1, Math.round(cssWidth * dpr)), h = Math.max(1, Math.round(cssHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.aspect = w / h;
    this.height = h;
    const f = 1 / TAN_HALF_FOV, near = 0.5, far = 60, nf = 1 / (near - far);
    this.proj.fill(0);
    this.proj[0] = f / this.aspect;
    this.proj[5] = f;
    this.proj[10] = (far + near) * nf;
    this.proj[11] = -1;
    this.proj[14] = 2 * far * near * nf;
  }

  private attach(id: string, base: number) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.get(id)!);
    gl.vertexAttribPointer(base, 3, gl.SHORT, true, STRIDE, 0);
    gl.vertexAttribPointer(base + 1, 3, gl.UNSIGNED_BYTE, true, STRIDE, 6);
    gl.vertexAttribPointer(base + 2, 2, gl.BYTE, true, STRIDE, 9);
    gl.vertexAttribPointer(base + 3, 1, gl.UNSIGNED_BYTE, true, STRIDE, 11);
  }

  render(frame: StageFrame) {
    if (this.lost) return;
    const gl = this.gl, u = this.u;
    const known = (id: string | null) => (id && this.buffers.has(id) ? id : null);
    const a = known(frame.a.cloud) ?? known(frame.b.cloud) ?? BLANK;
    const b = known(frame.b.cloud) ?? known(frame.a.cloud) ?? BLANK;

    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.bindVertexArray(this.vao);

    // backdrop
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.useProgram(this.back);
    gl.uniform2f(this.ub.uRes, this.canvas.width, this.canvas.height);
    gl.uniform3f(this.ub.uBase, BASE[0], BASE[1], BASE[2]);
    gl.uniform3f(this.ub.uGlow, frame.ambient[0], frame.ambient[1], frame.ambient[2]);
    gl.uniform3f(this.ub.uGlowAt, frame.glow.x, frame.glow.y, frame.glow.size);
    gl.uniform1f(this.ub.uGlowAmount, frame.glow.amount);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // points
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    if (!this.solid) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.useProgram(this.points);
    if (this.bound[0] !== a) { this.attach(a, 0); this.bound[0] = a; }
    if (this.bound[1] !== b) { this.attach(b, 4); this.bound[1] = b; }

    turn(this.turnA, frame.a.pose.rx, frame.a.pose.ry, frame.a.pose.rz);
    turn(this.turnB, frame.b.pose.rx, frame.b.pose.ry, frame.b.pose.rz);
    view(this.viewA, this.turnA, frame.a.pose);
    view(this.viewB, this.turnB, frame.b.pose);

    gl.uniformMatrix4fv(u.uProj, false, this.proj);
    gl.uniformMatrix4fv(u.uViewA, false, this.viewA);
    gl.uniformMatrix4fv(u.uViewB, false, this.viewB);
    gl.uniformMatrix3fv(u.uTurnA, false, this.turnA);
    gl.uniformMatrix3fv(u.uTurnB, false, this.turnB);
    gl.uniform1f(u.uT, frame.t);
    gl.uniform1f(u.uTime, frame.time % 4096);
    // an end without a shape of its own borrows the other end's points and keeps them loose
    gl.uniform2f(u.uScatter, known(frame.a.cloud) ? frame.a.scatter : 1, known(frame.b.cloud) ? frame.b.scatter : 1);
    gl.uniform1f(u.uRoute, frame.route);
    gl.uniform2f(u.uCell, frame.a.cell, frame.b.cell);
    gl.uniform1f(u.uDustCell, 0.034);
    gl.uniform1f(u.uPx, this.height / 2 / TAN_HALF_FOV);
    gl.uniform3fv(u.uTintA, frame.a.tint);
    gl.uniform3fv(u.uTintB, frame.b.tint);
    gl.uniform3fv(u.uAmbient, frame.ambient);
    gl.uniform2f(u.uFrustum, TAN_HALF_FOV * this.aspect, TAN_HALF_FOV);
    gl.uniform1f(u.uScroll, frame.scroll);
    gl.uniform1f(u.uFormed, Math.round(this.count * (1 - this.loose)));
    gl.uniform1f(u.uDustShow, 0.02);
    gl.uniform3f(u.uPointer, frame.pointer.x, frame.pointer.y, frame.pointer.force);
    gl.uniform1f(u.uCalm, frame.calm ? 1 : 0);
    gl.uniform2f(u.uDim, frame.a.dim, frame.b.dim);
    gl.uniform1f(u.uMaxSize, this.maxPoint);
    gl.uniform1f(u.uSolid, this.solid ? 1 : 0);
    gl.drawArrays(gl.POINTS, 0, this.count);
  }

  destroy() {
    this.canvas.removeEventListener("webglcontextlost", this.onLost);
    this.canvas.removeEventListener("webglcontextrestored", this.onRestored);
    const gl = this.gl;
    for (const buffer of this.buffers.values()) gl.deleteBuffer(buffer);
    gl.deleteProgram(this.points);
    gl.deleteProgram(this.back);
    gl.deleteVertexArray(this.vao);
    this.buffers.clear();
    this.data.clear();
  }
}
