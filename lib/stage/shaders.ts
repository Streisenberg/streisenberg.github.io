/**
 * GLSL for the stage. One draw call: every point has a place in shape A and a
 * place in shape B, and `uT` carries it from one to the other.
 */

export const POINT_VERT = /* glsl */ `#version 300 es
precision highp float;
precision highp int;

layout(location = 0) in vec3 aPosA;
layout(location = 1) in vec3 aColA;
layout(location = 2) in vec2 aNrmA;
layout(location = 3) in float aAuxA;
layout(location = 4) in vec3 aPosB;
layout(location = 5) in vec3 aColB;
layout(location = 6) in vec2 aNrmB;
layout(location = 7) in float aAuxB;

uniform mat4 uProj;
uniform mat4 uViewA;     // shape A: model, then camera
uniform mat4 uViewB;
uniform mat3 uTurnA;     // rotation only, for normals
uniform mat3 uTurnB;
uniform float uT;        // 0 = shape A, 1 = shape B
uniform float uTime;
uniform vec2 uScatter;   // per shape: 0 = assembled, 1 = drifting loose
uniform float uRoute;    // page change: everything lets go
uniform vec2 uCell;      // cell size per shape, world units
uniform float uDustCell;
uniform float uPx;       // pixels per world unit at distance 1
uniform vec3 uTintA;
uniform vec3 uTintB;
uniform vec3 uAmbient;
uniform vec2 uFrustum;   // tan(fov / 2) * aspect, tan(fov / 2)
uniform float uScroll;   // page scroll, in viewport heights
uniform float uFormed;   // points from this index on never join a shape
uniform float uDustShow; // share of a shape's cells that stay visible while loose
uniform vec3 uPointer;   // x, y in clip space; z = strength
uniform float uCalm;     // 1 = reduced motion
uniform vec2 uDim;
uniform float uMaxSize;
uniform float uSolid;    // 1 = no multisampling: fade through colour instead of coverage

out vec3 vColor;
out float vAlpha;

uint hashu(uint x) { x ^= x >> 16; x *= 0x7feb352dU; x ^= x >> 15; x *= 0x846ca68bU; x ^= x >> 16; return x; }
float rnd(uint n) { return float(hashu(n) & 0x00ffffffU) / 16777216.0; }

vec3 octDecode(vec2 e) {
  vec3 v = vec3(e, 1.0 - abs(e.x) - abs(e.y));
  float t = max(-v.z, 0.0);
  v.x += v.x >= 0.0 ? -t : t;
  v.y += v.y >= 0.0 ? -t : t;
  return normalize(v);
}

void main() {
  uint id = uint(gl_VertexID);
  float r1 = rnd(id), r2 = rnd(id ^ 0x9e3779b9U), r3 = rnd(id * 3U + 7U);
  float r4 = rnd(id + 1013904223U), r5 = rnd(id * 7U + 13U);
  float lively = 1.0 - uCalm;

  vec3 pa = (uViewA * vec4(aPosA, 1.0)).xyz;
  vec3 pb = (uViewB * vec4(aPosB, 1.0)).xyz;

  // Each cell leaves and lands at its own moment: tops lift off first, bases settle first.
  float dep = 0.36 * mix(r1, 1.0 - (aPosA.y * 0.5 + 0.5), 0.6);
  float arr = 1.0 - 0.36 * mix(r2, 1.0 - (aPosB.y * 0.5 + 0.5), 0.6);
  float t = clamp((uT - dep) / (arr - dep), 0.0, 1.0);
  float e = t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
  e = mix(e, step(0.5, uT), uCalm);
  float fly = 4.0 * e * (1.0 - e);

  // The flight: a loose spiral around the line of travel, bowed toward the viewer.
  vec3 p = mix(pa, pb, e);
  vec3 d = pb - pa;
  float dist = length(d);
  vec3 dir = dist > 1e-4 ? d / dist : vec3(0.0, 1.0, 0.0);
  vec3 side = normalize(cross(dir, vec3(0.0, 0.0, 1.0)) + vec3(1e-4, 2e-4, 0.0));
  vec3 lift = cross(side, dir);
  float ang = r3 * 6.2831853 + e * (2.2 + r1 * 2.4) * (r4 > 0.5 ? 1.0 : -1.0);
  float rad = fly * (0.2 + 0.8 * r2) * min(dist * 0.27, 0.95);
  p += (side * cos(ang) + lift * sin(ang)) * rad;
  p.z += fly * (0.3 + r4 * 1.1) * min(dist, 1.0);
  p += fly * 0.16 * vec3(
    sin(p.y * 1.7 + uTime * 0.9 + r1 * 6.0),
    sin(p.x * 1.3 + uTime * 0.7 + r2 * 6.0),
    sin(p.x * 1.1 - uTime * 0.8 + r3 * 6.0));

  vec3 n = normalize(mix(uTurnA * octDecode(aNrmA), uTurnB * octDecode(aNrmB), e));
  float cell = mix(uCell.x, uCell.y, e);
  // at rest every cell breathes a little along its normal
  p += n * sin(uTime * 0.9 + r1 * 6.2831853) * cell * 0.16 * (1.0 - fly) * lively;

  // Loose cells: a field of motes that fills the view and drifts with the page.
  float loose = step(uFormed, float(gl_VertexID) + 0.5);
  float s = max(max(mix(uScatter.x, uScatter.y, e), uRoute), loose);
  float k = smoothstep(r3 * 0.6, r3 * 0.6 + 0.4, s);
  k = mix(k, step(0.5, s), uCalm);
  float zd = -mix(17.0, 8.4, r4 * r4);
  vec2 box = -zd * uFrustum * 1.12;
  vec2 q = vec2(r1, fract(r2 + uScroll * (0.05 + 0.2 * r4) + uTime * 0.004 * (r5 - 0.35) * lively));
  vec3 mote = vec3((q * 2.0 - 1.0) * box, zd);
  mote.x += sin(uTime * 0.13 + r5 * 6.2831853) * 0.14 * lively;
  mote.y += cos(uTime * 0.11 + r1 * 6.2831853) * 0.10 * lively;
  p = mix(p, mote, k);

  // The pointer parts the cells like a finger through water.
  vec2 away = p.xy - uPointer.xy * uFrustum * -p.z;
  float pd = length(away);
  float push = uPointer.z * smoothstep(0.9, 0.0, pd) * lively;
  p.xy += (pd > 1e-4 ? away / pd : vec2(0.0)) * push * 0.22;
  p.z += push * 0.25;

  gl_Position = uProj * vec4(p, 1.0);

  float open = max(fly, k);
  float facing = dot(n, normalize(-p));
  float front = mix(smoothstep(-0.35, 0.2, facing), 1.0, open);
  float shown = mix(1.0, max(step(r5, uDustShow), loose), k);
  float aux = mix(aAuxA, aAuxB, e) * 1.9921875;
  float size = mix(cell * aux * (0.8 + 0.4 * r2) * mix(0.7, 1.0, front), uDustCell * (0.55 + 0.9 * r5), k) * shown;
  size *= mix(1.0, smoothstep(0.0, 0.3, abs(uT - 0.5) * 2.0), uCalm);
  float px = size * uPx / -p.z;
  vAlpha = clamp(px / 1.6, 0.0, 1.0);
  gl_PointSize = clamp(px, 1.6, uMaxSize);
  if (px < 0.08 || p.z > -0.6) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);

  vec3 c = mix(aColA, aColB, e) * 0.94 + 0.06;
  float lambert = max(dot(n, vec3(0.4205, 0.7476, 0.514)), 0.0);
  float rim = pow(1.0 - max(facing, 0.0), 2.5);
  vec3 tint = mix(uTintA, uTintB, e);
  c *= mix(0.62 + 0.5 * lambert, 1.0, open * 0.6);
  c += tint * rim * 0.1 * (1.0 - open);
  c = mix(c, tint * 1.08 + 0.07, fly * 0.55);   // travelling cells take the chapter colour
  c *= mix(0.14, 1.0, front);                    // the far side of a shape stays in shadow
  c *= mix(uDim.x, uDim.y, e);
  vec3 moteColor = mix(uAmbient, vec3(0.8, 0.84, 0.95), 0.35) * mix(0.2, 0.74, r4 * r4);
  vColor = mix(c, moteColor, k) * mix(1.0, vAlpha, uSolid);
}
`;

export const POINT_FRAG = /* glsl */ `#version 300 es
precision mediump float;
in vec3 vColor;
in float vAlpha;
out vec4 outColor;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float d = dot(q, q);
  if (d > 1.0) discard;
  // alpha feeds multisample coverage, which softens the rim
  outColor = vec4(vColor * (1.0 - 0.3 * d), (1.0 - smoothstep(0.7, 1.0, d)) * vAlpha);
}
`;

/** The backdrop: the page colour, a soft glow behind the shape, a faint vignette. */
export const BACK_VERT = /* glsl */ `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

export const BACK_FRAG = /* glsl */ `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform vec3 uBase;
uniform vec3 uGlow;
uniform vec3 uGlowAt;   // x, y in 0..1 (y up), z = radius in viewport heights
uniform float uGlowAmount;
out vec4 outColor;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 d = (uv - uGlowAt.xy) * vec2(uRes.x / uRes.y, 1.0);
  float g = exp(-dot(d, d) / (uGlowAt.z * uGlowAt.z));
  vec3 c = uBase + uGlow * g * uGlowAmount;
  vec2 v = uv - 0.5;
  c *= 1.0 - dot(v, v) * 0.3;
  c += (hash(gl_FragCoord.xy) - 0.5) / 255.0;   // dither, or the glow shows bands
  outColor = vec4(c, 1.0);
}
`;
