// ══ AFTER HOURS: SURFACES ══ what every part of the baked room is made of, and how it is lit
// Each vertex carries a material id and a colour index (hours-plan.js), path-traced light with its main direction, and how open it is.
// The bake holds every lamp at once; the shader takes back what flickers and adds what moves. The star lattice is a distance field worked out
// per pixel, so its edges stay sharp however close the visitor comes, and it can be carved, glazed or pierced from the same few lines.
import { U } from './shading.js';
import { R, PRINT, WALLS } from './look-kit.js';
import { BAKE_MAX } from '../mosques/light.js';
import { paintStone } from '../mosques/stone.js';
import { M, PAL, SPOT, SILL, TUBE_Y, FAN_Y, FAILING, NICHE, WASH, BAY, AXIS, WINDOWS, WIN } from './hours-plan.js';
const THREE = window.THREE;

export const H = {
  uFlick: { value: 0.9 }, uCar: { value: new THREE.Vector2() },              // one tube is on its way out; a car passing: how bright, and which way it is
  uFan: { value: 0 }, uDrip: { value: 9 },                                   // the fan's angle; seconds since the last drop landed
  uSand: { value: null }, uSandN: { value: null },
  uOut: { value: 1 },                                                        // the street outside: how much of it is let in (street-surfaces.js has the same number)
};
export function loadSurfaces(renderer, lite) { const [a, b] = paintStone(renderer, 'sand', lite ? 512 : 1024, Math.min(8, renderer.capabilities.getMaxAnisotropy()), 7); H.uSand.value = a; H.uSandN.value = b; }

const f = (n) => { const s = String(+n.toFixed(4)); return /[.e]/.test(s) ? s : s + '.0'; }, v3 = (a) => `vec3(${a.map(f).join(',')})`;
const pal = (k) => `const vec3 ${k}[${PAL[k].length}] = vec3[](${PAL[k].map(v3).join(',')});`;

const HEAD = /* glsl */`
  precision highp float; precision highp int;
  #define varying in
  #define texture2D texture
  uniform vec3 cameraPosition;`;

// Hankin's polygons-in-contact star on the octagon and square tiling: distance to the middle of the strap, in cells
export const GIRIH = /* glsl */`
  float segD(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
  vec2 foldN(vec2 p, float n) { float s = 6.2831853 / n, a = atan(p.y, p.x + 1e-7); a = abs(a - s * floor(a / s + 0.5)); return length(p) * vec2(cos(a), sin(a)); }
  float girih(vec2 uv) { vec2 c = fract(uv) - 0.5, k = 0.5 - abs(c);
    if (k.x + k.y < 0.29289) return segD(foldN(vec2(k.x + k.y, k.y - k.x) * 0.70710678, 4.0), vec2(0.20711, 0.0), vec2(0.0607));
    vec2 p = foldN(c, 8.0), X = vec2(0.25, 0.10355); return min(segD(p, vec2(0.5, 0.0), X), segD(p, X, vec2(0.20711, 0.0))); }`;

const LIGHTS = /* glsl */`
  uniform vec2 uBeamP[9]; uniform float uBeamI[9], uFlick; uniform vec2 uCar;
  const vec3 SODIUM = vec3(1.0, 0.45, 0.13), COLD = vec3(.84, .95, 1.0), OLD = vec3(1.0, .80, .55);
  vec3 tubeTo(int i, vec3 p) { vec3 L = vec3(uBeamP[i].x, ${f(TUBE_Y - .03)}, uBeamP[i].y) - p; L.x -= clamp(L.x, -1.2, 1.2); return L; }
  vec3 tubeE(int i, vec3 p, vec3 n) { vec3 L = tubeTo(i, p); float d2 = dot(L, L) + 0.02; return (i == 3 || i == 6 ? OLD : COLD) * 33.0 * max(dot(n, L), 0.0) / (d2 * sqrt(d2)); }
  float level() { return clamp(max(uBeamI[1], uBeamI[2]) * 1.05, 0.0, 1.0); }                       // the core turns the strips down when an exhibit is open
  vec3 orbE(vec3 p, vec3 n) { vec3 L = uOrbPos - p; return vec3(1.0, 0.54, 0.22) * orbLight(p) * (max(dot(n, normalize(L)), 0.0) * 0.8 + 0.2) * 1.5; }
  vec3 film(vec3 x) { x *= 1.22; x = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14); return pow(clamp(x, 0.0, 1.0), vec3(1.0 / 2.2)); }
  float grain() { return (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * 0.020; }`;

// ── Light through the windows ── a street lamp out beyond each one throws its bars across the floor. p: a point on the floor
const HAS = [0, 2, 4, 6].map(k => [-2, -1, 1, 2].map(i => WINDOWS.some(w => w[0] === k && w[1] === i) ? '1.0' : '0.0'));
const PANES = /* glsl */`
  uniform float uOut;
  float slot(float x, float half_, float soft) { return smoothstep(half_ + soft, max(half_ - soft, 0.0), abs(x)) * min(1.0, half_ / soft); }
  float panes(vec2 q, float soft) { float R = ${f(WIN.a + WIN.c)}, y = max(q.y - ${f(WIN.s)}, 0.0), hw = sqrt(max(R * R - y * y, 0.0)) - ${f(WIN.c)}, in_ = smoothstep(-soft, soft, hw - abs(q.x)) * smoothstep(-soft, soft, q.y - ${f(WIN.sill + .05)}), bars = 0.0;
    ${WIN.bars.map(x => `bars = max(bars, slot(q.x - ${f(x)}, 0.022, soft));`).join(' ')} ${WIN.rails.map(y => `bars = max(bars, slot(q.y - ${f(y)}, ${y === WIN.s ? '0.035' : '0.020'}, soft));`).join(' ')} return in_ * (1.0 - bars); }
  float throughWindows(vec2 p) { float sum = 0.0;
    ${[[0, '0.0, 1.0', '-1.0, 0.0'], [2, '1.0, 0.0', '0.0, 1.0'], [4, '0.0, -1.0', '1.0, 0.0'], [6, '-1.0, 0.0', '0.0, -1.0']].map(([k, out, along], j) => `{ float away = ${f(AXIS + .46)} - dot(p, vec2(${out})), lat = dot(p, vec2(${along})); if (away > 1.5 && away < 14.0) { float t = away / (away + 7.0), bay = clamp(floor((lat + t * 2.2) / ${f(BAY)} + 0.5), -2.0, 2.0), lamp = bay * ${f(BAY)} - 2.6, x = lat + (lamp - lat) * t - bay * ${f(BAY)}, y = 8.6 * t; float has = bay == -2.0 ? ${HAS[j][0]} : bay == -1.0 ? ${HAS[j][1]} : bay == 1.0 ? ${HAS[j][2]} : bay == 2.0 ? ${HAS[j][3]} : 0.0; if (has > 0.5) sum += panes(vec2(x, y), 0.03 + away * 0.018) * smoothstep(14.0, 5.0, away); } }`).join(' ')}
    return sum; }`;

// ── The carpet ── rows of plain niches facing the mihrab, woven, faded and walked on for years. No tape and no pale outlines: they read as graphics, not carpet
const CARPET = /* glsl */`
  float edge(float d, float w, float aa) { return smoothstep(w + aa, w, d); }
  float spot(vec2 p, vec2 r) { p /= r; return exp(-dot(p, p)); }
  float pile; vec2 lie;
  vec3 carpet(vec2 w, float px) {
    const float ROW = 1.30, COL = 0.78, KNOT = 0.0048;
    float close = smoothstep(KNOT * 0.75, KNOT * 0.22, px); vec2 kn = floor(w / KNOT); float tuft = hash(kn);
    vec2 q = mix(w, (kn + 0.5) * KNOT, close) + (vnoise(w * 2.2) - 0.5) * 0.010;                    // drawn in knots close to, and never quite straight
    vec2 id = floor(q / vec2(COL, ROW)), p = (fract(q / vec2(COL, ROW)) - 0.5) * vec2(COL, ROW); p.y = -p.y;   // +y points at the mihrab
    float aa = px * 0.9 + 0.004, far = smoothstep(0.035, 0.12, px);
    // wear: the ways people walk, then where each of them stands, kneels and bows
    float path = smoothstep(2.4, 0.2, abs(abs(w.x) - 6.2 * smoothstep(1.0, 18.0, w.y)) + vnoise(w * 0.9) * 1.6) * smoothstep(-3.0, 3.0, w.y);
    path = max(path, smoothstep(2.4, 0.2, length((w - vec2(21.0, 6.2)) * vec2(0.45, 1.0)) + vnoise(w * 1.1) * 0.9) * 0.9);
    float used = 0.35 + 0.65 * hash(id + 3.0), body = (spot(p - vec2(-0.11, -0.10), vec2(0.075, 0.12)) + spot(p - vec2(0.11, -0.10), vec2(0.075, 0.12))) * 0.8 + spot(p - vec2(0.0, 0.27), vec2(0.12, 0.09)) + (spot(p - vec2(-0.10, -0.46), vec2(0.06, 0.13)) + spot(p - vec2(0.10, -0.46), vec2(0.06, 0.13))) * 0.7;
    float worn = clamp(path * 0.85 + body * used * 0.55 * (1.0 - far) + smoothstep(0.50, 0.85, vnoise(w * 0.45 + 7.0)) * 0.45, 0.0, 1.0);
    float bald = smoothstep(0.62, 0.95, worn + (vnoise(w * 9.0) - 0.5) * 0.35 + (tuft - 0.5) * 0.35 * close);
    float x = abs(p.x), top = p.y - 0.12, d = top < 0.0 ? x - 0.29 : length(vec2(x + 0.17, top)) - 0.46; d = max(d, -(p.y + 0.55));
    vec3 red = vec3(0.180, 0.043, 0.046), deep = vec3(0.112, 0.027, 0.036), line = vec3(0.198, 0.070, 0.058), night = vec3(0.066, 0.040, 0.062);
    vec3 c = mix(deep, red, edge(d, 0.0, aa)); c = mix(c, line, edge(abs(d + 0.012), 0.005, aa) * 0.55 * smoothstep(0.25, 0.60, vnoise(w * 3.1 + 11.0))); c = mix(c, deep, edge(abs(d + 0.040), 0.004, aa) * 0.5);
    vec2 s = vec2(x - COL * 0.5, p.y - 0.40); c = mix(c, line, edge(abs(abs(s.x) + abs(s.y) - 0.055), 0.006, aa) * step(0.0, d) * 0.35);     // one small lozenge between the points
    vec2 h = vec2(x, p.y - 0.17); c = mix(c, deep, edge(abs(abs(h.x) + abs(h.y) * 0.8 - 0.045), 0.007, aa) * 0.6);
    float band = abs(abs(p.y) - ROW * 0.5); c = mix(c, night, edge(band, 0.040, aa)); c = mix(c, line, edge(abs(band - 0.046), 0.004, aa) * 0.45);
    c = mix(c, vec3(0.150, 0.038, 0.043), far * 0.85);
    // faded by sun and feet, then down to the backing
    vec3 dusty = vec3(dot(c, vec3(0.45, 0.4, 0.15))) * vec3(1.9, 1.25, 1.10) + vec3(0.050, 0.030, 0.026); c = mix(c, dusty, clamp(worn * 0.80 + 0.20, 0.0, 0.92));
    float warp = 0.86 + 0.14 * sin(w.x / KNOT * 3.14159) * close; c = mix(c, vec3(0.215, 0.158, 0.128) * warp, bald * 0.68);
    // pile lying different ways, and every tuft its own
    float nap = vnoise(w * 0.8) * 0.45 + vnoise(w * vec2(3.0, 2.2)) * 0.30 + vnoise(w * 17.0) * 0.25; c *= 0.70 + 0.56 * nap;
    vec2 k = fract(w / KNOT) - 0.5; c *= 1.0 + close * ((tuft - 0.5) * 0.30 - dot(k, k) * 0.28 * (1.0 - bald)); lie = k * close * 0.5 * (1.0 - bald) + (vec2(hash(kn + 7.0), hash(kn + 13.0)) - 0.5) * 0.5 * close; pile = 1.0 - bald;
    // joins between the rolls, tea spilled once or twice, damp under the leak
    float roll = abs(fract(w.x / 3.9 + 0.31) - 0.5) * 3.9; c *= 1.0 - 0.35 * edge(roll, 0.004, aa) * (1.0 - far);
    float spill = smoothstep(0.80, 0.86, vnoise(w * 0.62 + 31.0) + (vnoise(w * 5.0) - 0.5) * 0.10); c *= mix(vec3(1.0), vec3(0.66, 0.60, 0.56), spill * 0.8);
    float wet = smoothstep(0.95, 0.45, length(w - vec2(${SPOT.bucket.map(f).join(', ')})) + (vnoise(w * 4.0) - 0.5) * 0.35); c *= 1.0 - 0.50 * wet; c = mix(vec3(dot(c, vec3(.40, .42, .18))) * vec3(1.55, 1.02, .92), c, 0.62); return pow(c * 1.62, vec3(1.50));
  }`;

const VERT = /* glsl */`
  precision highp float; precision highp int;
  in vec4 position, aN, aBake; in vec2 uv; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; uniform float uTime, uFan;
  out vec3 vP, vN, vD, vE; out vec2 vUv; out float vA; flat out float vM, vT;
  vec3 oct(vec2 e) { vec3 v = vec3(e, 1.0 - abs(e.x) - abs(e.y)); if (v.z < 0.0) v.xy = (1.0 - abs(v.yx)) * vec2(v.x >= 0.0 ? 1.0 : -1.0, v.y >= 0.0 ? 1.0 : -1.0); return normalize(v); }
  void main() {
    float w = position.w < 0.0 ? position.w + 65536.0 : position.w; vT = floor(w / 256.0); vM = w - vT * 256.0; vT = floor(vT / 16.0);
    vec3 p = (modelMatrix * vec4(position.xyz, 1.0)).xyz; vN = oct(aN.xy); vD = oct(aN.zw); vE = aBake.rgb; vA = aBake.a; vUv = uv / 256.0;
    if (vM > 17.5 && vM < 18.5) { float c = cos(uFan), s = sin(uFan); mat2 r = mat2(c, s, -s, c); p.xz = r * (p.xz - vec2(${SPOT.fan.map(f).join(', ')})) + vec2(${SPOT.fan.map(f).join(', ')}); vN.xz = r * vN.xz; }
    if (vM > 10.5 && vM < 11.5 && vT < 0.5 && p.x < ${f(-AXIS + .4)} && abs(p.z + ${f(BAY)}) < 2.2) p.x += (sin(uTime * 0.55 + p.z * 1.7) + 0.5 * sin(uTime * 0.9 + p.z * 4.0)) * 0.020 * max(0.0, 2.9 - p.y);   // the curtain, in a draught
    vP = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }`;

const FRAG = (lite) => /* glsl */`
  ${HEAD} ${PRINT} ${WALLS} ${GIRIH} ${LIGHTS} ${PANES} ${CARPET}
  in vec3 vD, vE; in vec2 vUv; in float vA; flat in float vM, vT; out vec4 outC;
  uniform sampler2D uSand, uSandN; uniform float uDrip;
  ${['WOOD', 'PAINT', 'METAL', 'PLASTIC', 'CLOTH', 'LEATHER', 'BOOK'].map(pal).join('\n  ')}
  vec3 dPx, dPy, tw;
  // Grain without uv: the same tile seen along each axis, mixed by which way the surface faces
  vec4 sand(vec3 s) { vec3 w = abs(vN); w = max(w * w * w - 0.12, 0.0) + 1e-4; w /= w.x + w.y + w.z; vec3 p = vP * s, a = dPx * s, b = dPy * s; vec4 c = vec4(0.0);
    if (w.x > 0.02) c += w.x * textureGrad(uSand, p.zy, a.zy, b.zy); if (w.y > 0.02) c += w.y * textureGrad(uSand, p.xz, a.xz, b.xz); if (w.z > 0.02) c += w.z * textureGrad(uSand, p.xy, a.xy, b.xy); return vec4(c.rgb / 0.7, c.a); }
  vec3 dent(float s) { vec3 w = abs(vN); w /= w.x + w.y + w.z; vec3 p = vP * s, a = dPx * s, b = dPy * s; vec2 x = textureGrad(uSandN, p.zy, a.zy, b.zy).xy - 0.5, y = textureGrad(uSandN, p.xz, a.xz, b.xz).xy - 0.5, z = textureGrad(uSandN, p.xy, a.xy, b.xy).xy - 0.5; return vec3(0.0, x.yx) * w.x + vec3(y.x, 0.0, y.y) * w.y + vec3(z.xy, 0.0) * w.z; }
  float h1(vec2 p) { return hash(p * 0.317 + 0.13); }
  // Sawn timber: cathedral figure wandering along the board, fine open pores, no two pieces alike
  float timber(vec3 along, float px) { vec3 s = abs(along.y) > 0.5 ? (abs(dot(vN, tw)) > 0.70 ? cross(tw, along) : tw) : abs(vN.y) > 0.70 ? cross(vec3(0, 1, 0), along) : vec3(0, 1, 0); vec2 p = vec2(dot(vP, s), dot(vP, along)); float b = p.x * 17.0 + vnoise(vec2(p.x * 7.0, p.y * 0.8)) * 5.0 + vnoise(vec2(p.x * 26.0, p.y * 2.0)) * 0.9, r = fract(b), k = smoothstep(0.012, 0.002, px);
    float ring = smoothstep(0.0, 0.75, r) * smoothstep(1.0, 0.88, r), pore = vnoise(vec2(p.x * 900.0, p.y * 16.0)), fibre = vnoise(vec2(p.x * 220.0, p.y * 3.0)); return (0.80 + 0.30 * vnoise(vec2(p.x * 3.0, p.y * 0.5) + 5.0)) * mix(1.0, 1.10 - 0.25 * ring, k) * mix(1.0, 0.84 + 0.30 * fibre, k) * (1.0 - 0.30 * smoothstep(0.66, 0.85, pore) * smoothstep(0.0016, 0.0004, px)); }
  float cut(float d, float px) { return clamp(0.5 - d / px, 0.0, 1.0); }                             // distance field → coverage
  // Star lattice in relief. x: how high (0 field, 1 strap), yz: slope, w: distance to the strap's middle in metres
  vec4 carved(vec2 q, float cell, float half_, float px) { vec2 u = q / cell; float e = max(px * 0.35, 0.0006) / cell, d = girih(u) * cell; if (px > cell * 0.10) return vec4(0.45, 0.0, 0.0, d);
    vec2 g = vec2(girih(u + vec2(e, 0.0)) - girih(u - vec2(e, 0.0)), girih(u + vec2(0.0, e)) - girih(u - vec2(0.0, e))) / (2.0 * e); float b = 0.38 * half_, a = smoothstep(half_ + px * 0.6, half_ - b - px * 0.6, d), slope = step(half_ - b - px * 0.5, d) * step(d, half_ + px * 0.5) * b / (b + px); return vec4(a, g * slope, d); }
  // Glazed tiles: colour variation, a grout line, each one set a little out of true
  float tiles(vec2 q, float size, float px, out vec2 id, out vec2 tip) { vec2 t = q / size; id = floor(t); vec2 e = (0.5 - abs(fract(t) - 0.5)) * size; float d = min(e.x, e.y); tip = (vec2(h1(id), h1(id + 9.0)) - 0.5) * 0.030 + (fract(t) - 0.5) * 0.03; return cut(0.0014 - d, max(px, 0.0008)) * smoothstep(size * 0.35, size * 0.06, px); }

  void main() {
    int M = int(vM + 0.5), K = int(vT + 0.5); if (K > 7 && M != 11) K = 0;
    dPx = dFdx(vP); dPy = dFdy(vP); vec3 Ng = normalize(vN), V = cameraPosition - vP; float dist = length(V), px = max(length(dPx), length(dPy)); V /= dist; if (dot(Ng, V) < 0.0 && M != 11) Ng = normalize(Ng - V * dot(Ng, V) * 1.02);
    float rv = revealAt(vP), wa = (wallOf(vP) - 4.0) * 0.78539816; vec3 W = vec3(sin(wa), 0.0, cos(wa));      // W points out through the wall this belongs to
    tw = vec3(W.z, 0.0, -W.x); vec2 q = abs(Ng.y) > 0.72 ? vP.xz : vec2(abs(dot(Ng, tw)) > 0.72 ? dot(vP, W) : dot(vP, tw), vP.y);
    vec3 alb = vec3(0.4), emit = vec3(0.0), bump = vec3(0.0); float rough = 0.85, f0 = 0.04, sheen = 0.0, alpha = 1.0; vec4 n = sand(vec3(1.1));
    vec3 e1 = abs(Ng.y) > 0.72 ? vec3(1, 0, 0) : normalize(vec3(Ng.z, 0.0, -Ng.x)), e2 = abs(Ng.y) > 0.72 ? vec3(0, 0, 1) : vec3(0, 1, 0); if (abs(Ng.y) < 0.72 && dot(e1, abs(dot(Ng, tw)) > 0.72 ? W : tw) < 0.0) e1 = -e1;

    if (M == 1) {                                              // ── plaster ──
      vec4 n3 = sand(vec3(0.27)); alb = vec3(.56, .47, .325) * (0.80 + 0.22 * n3.r) * (0.94 + 0.07 * n.g); bump = dent(0.9) * 0.16; rough = 0.9;
      if (vP.y > 12.4) alb *= 0.5;
      else if (abs(dot(Ng, W)) > 0.98 && (abs(fract(dot(vP, W) - (abs(W.x * W.z) > 0.1 ? 26.2 : 21.5) + 0.5) - 0.5) < 0.014 || abs(dot(vP, W) - 21.8) < 0.014) && !(vP.x > ${f(AXIS + .355)} && vP.y < 2.8)) { alb = wornWall(q, vec3(.56, .47, .325), vec3(.034, .078, .125), vec3(.080, .100, .115), vec3(.13, .020, .018), vec3(.74, .62, .48)) * (0.92 + 0.09 * n.r);
        if (vP.y < 1.62) { rough = 0.20 + 0.20 * n3.g; f0 = 0.05; bump = dent(2.3) * 0.10; } else if (vP.y < 1.67) rough = 0.35; }
      if (vP.y < 0.31 && abs(Ng.y) < 0.98) alb *= mix(0.62, 1.0, smoothstep(0.0, 0.16, vP.y + (n.r - 0.9) * 0.10));
      if (doorLabel(vP)) alb = vec3(0.012); }
    else if (M == 3) { alb = carpet(vP.xz, px); bump = vec3(lie.x, 0.0, lie.y) * 0.55; rough = 1.0; sheen = 0.5 * pile; }
    else if (M == 6) {                                         // ── vinyl tiles by the doors ──
      vec2 id = floor(vP.xz / 0.5), e = (0.5 - abs(fract(vP.xz / 0.5) - 0.5)) * 0.5; float k = h1(id); alb = mix(vec3(.105, .105, .088), vec3(.150, .140, .110), k) * (0.72 + 0.34 * n.r); alb *= 1.0 + (hash(floor(vP.xz * 160.0)) - 0.5) * 0.5 * smoothstep(0.012, 0.002, px); alb = mix(alb, vec3(.03), cut(0.0009 - min(e.x, e.y), max(px, 0.0008)) * smoothstep(0.03, 0.004, px) * 0.8);
      float scuff = smoothstep(0.55, 0.85, vnoise(vP.xz * vec2(2.0, 5.0) + 3.0)); alb *= 1.0 - 0.25 * scuff; rough = 0.27 + 0.14 * scuff + 0.10 * n.g; f0 = 0.05; bump = dent(1.7) * 0.05; bump.xz += (vec2(h1(id + 3.0), h1(id + 5.0)) - 0.5) * 0.012; }
    else if (M == 7) {                                         // ── the star lattice, carved ──
      if (vP.z < ${f(-AXIS - .2)}) {                           // the mihrab, glazed: straps a paler grey green, tiles each fired a little differently
        vec2 c = vP.xz - vec2(0.0, ${f(-AXIS - 1.36)}); q = vec2(atan(c.x, -c.y) * 1.38, vP.y); vec4 r = carved(q + vec2(0.31, 0.0), 0.62, 0.030, px); vec2 id = floor((q + vec2(0.31, 0.0)) / 0.155); float fire = h1(id); alb = mix(vec3(.060, .150, .145) * (0.62 + 0.75 * fire), vec3(.36, .44, .385), r.x); alb *= 0.86 + 0.16 * n.r; float cr = cut(abs(r.w - 0.030) - 0.0008, max(px, 0.0009)) * smoothstep(0.02, 0.002, px); alb *= 1.0 - 0.55 * cr; bump = (e1 * r.y + e2 * r.z) * 0.45; bump += e1 * (h1(id + 2.0) - 0.5) * 0.05 + e2 * (h1(id + 8.0) - 0.5) * 0.05; rough = 0.15; f0 = 0.055; }
      else { bool wood = K == 1; vec2 o = wood ? vec2(0.0) : abs(vP.y - 8.76) < 0.37 ? vec2(0.0, -8.40) : vec2(0.0); float cell = wood ? 0.27 : 0.72; vec4 r = carved(q + o, cell, wood ? 0.0085 : 0.022, px); vec3 base = wood ? WOOD[0] : vec3(.56, .47, .325);
        if (wood) { base *= timber(vec3(0, 1, 0), px); alb = mix(base * 0.55, base * 1.5, r.x); rough = 0.36; bump = (e1 * r.y + e2 * r.z) * 0.75; }
        else { alb = base * (0.84 + 0.16 * n.r) * mix(0.74, 1.03, r.x); float inner = smoothstep(0.022, 0.034, r.w) * smoothstep(0.075, 0.034, r.w); alb *= 1.0 - 0.16 * inner * smoothstep(0.05, 0.01, px); bump = (e1 * r.y + e2 * r.z) * 0.85 + dent(1.3) * 0.12; rough = 0.9; } } }
    else if (M == 8) {                                         // ── wood ── even indices run upright, +4 along the wall
      int w = K >= 4 ? K - 4 : K; vec3 along = K >= 4 ? tw : abs(Ng.y) > 0.72 ? W : vec3(0, 1, 0); alb = WOOD[min(w, 3)] * timber(along, px); rough = w == 3 ? 0.58 : w == 1 ? 0.50 : 0.32 + 0.12 * n.g; bump = dent(2.0) * 0.02; }
    else if (M == 2 || M == 18) {                              // ── painted steel and joinery ──
      vec3 c = M == 18 && K == 1 ? METAL[0] : PAINT[min(K, 5)]; vec4 m = sand(vec3(2.7)); float chip = K == 2 ? 0.0 : smoothstep(1.105, 1.135, m.g * 0.55 + n.r * 0.45 + (vA < 0.35 ? -0.05 : 0.0)); alb = c * (0.88 + 0.12 * n.r); alb = mix(alb, K == 1 ? vec3(.20, .16, .11) : vec3(.10, .062, .040), chip * 0.8); rough = K == 4 || K == 1 ? 0.24 : 0.42; f0 = 0.05; bump = dent(4.0) * 0.045; if (vP.y > 5.0) alb *= mix(1.0, 0.62, smoothstep(0.0, 0.9, Ng.y)); }
    else if (M == 9) {                                         // ── metal ──
      alb = METAL[min(K, 4)]; f0 = 0.6; if (K == 2) { f0 = 0.05; alb *= 0.75 + 0.3 * n.r; if (vP.y > 9.0) alb = mix(alb, vec3(.13, .060, .030), smoothstep(1.02, 1.18, n.g) * 0.7); rough = 0.52; } else if (K == 3) { vec2 c = floor(vP.xy * 34.0 + vnoise(vP.xy * 90.0)); alb *= 0.72 + 0.34 * n.r + 0.12 * (h1(c) - 0.5); rough = 0.42; } else if (K == 1) { rough = 0.11; alb *= 0.93 + 0.08 * n.g; } else rough = 0.27 + 0.08 * n.r;
      if (vP.y < 4.0) bump = dent(6.0) * 0.012; }
    else if (M == 10) { alb = PLASTIC[min(K, 7)] * (0.90 + 0.12 * n.r); rough = K == 6 ? 0.16 : 0.38 + 0.10 * n.g; f0 = 0.05; bump = dent(14.0) * 0.05 * smoothstep(0.003, 0.0005, px); }
    else if (M == 11) {                                        // ── cloth ──
      alb = CLOTH[min(K, 9)]; vec3 s = vP * 1500.0; float wv = (sin(s.x + s.z) * sin(s.y) + sin(s.x - s.z) * 0.4) * smoothstep(0.0018, 0.0004, px); alb *= 0.82 + 0.18 * n.r + 0.12 * wv; rough = 0.95; sheen = 0.35; bump = dent(5.0) * 0.10;
      if (K == 9) { rough = 0.34; sheen = 0.0; } if (K == 1) { rough = 0.62; sheen = 0.12; }
      if (K == 4 && abs(vP.x) < 0.4 && vP.z < -19.9 && vP.y < 0.05 && Ng.y > 0.7) { vec2 p = vec2(abs(vP.x), vP.z + ${f(AXIS - .82)}); float fr = max(p.x - 0.315, abs(p.y) - 0.575), ar = p.y > -0.18 ? p.x - 0.19 : length(vec2(p.x + 0.16, p.y + 0.18)) - 0.35; ar = max(ar, p.y - 0.47); float a = max(px, 0.002); alb = mix(alb, vec3(.105, .165, .115), cut(abs(fr) - 0.006, a)); alb = mix(alb, vec3(.030, .078, .060), cut(ar, a)); alb = mix(alb, vec3(.135, .175, .125), cut(abs(ar) - 0.004, a)); alb = mix(alb, vec3(.105, .165, .115), cut(girih(vP.xz / 0.155) * 0.155 - 0.0032, a) * cut(-fr - 0.0, a) * cut(-ar + 0.012, a) * 0.6); }
      if (K >= 5 && K <= 8 && vP.y < 1.0) alb *= 0.80 + 0.34 * step(0.5, fract(dot(vP, tw) * 9.0)) * smoothstep(0.02, 0.004, px); }
    else if (M == 12) {                                        // ── glazed tiles in the wash room ──
      vec2 id, tip, c = abs(Ng.y) > 0.72 ? vP.xz : vec2(abs(Ng.x) > 0.72 ? vP.z : vP.x, vP.y); float gr = tiles(c, K == 1 ? 0.20 : 0.15, px, id, tip), k = h1(id + 4.0); alb = K == 1 ? vec3(.155, .185, .185) * (0.75 + 0.4 * k) : vec3(.60, .65, .60) * (0.90 + 0.12 * k); alb *= 0.93 + 0.08 * n.r; if (K == 0 && k > 0.985) alb *= vec3(.86, .84, .74); alb = mix(alb, K == 1 ? vec3(.055, .052, .046) : mix(vec3(.36, .35, .30), vec3(.17, .145, .10), smoothstep(0.7, 0.0, vP.y)), gr); rough = mix(K == 1 ? 0.26 : 0.10, 0.9, gr); f0 = 0.05; bump = (e1 * tip.x + e2 * tip.y) * (1.0 - gr); alb *= mix(0.72, 1.0, smoothstep(0.0, 0.5, vP.y + n.r * 0.15 + (K == 1 ? 1.0 : 0.0))); }
    else if (M == 13) { alb = vec3(.6); float on = K == 0 ? uBeamI[0] : K == 1 ? uBeamI[1] * uFlick : K == 4 || K == 5 ? rv : K == 6 ? rv : uBeamI[2]; vec3 c = K == 3 ? vec3(1.0, .84, .60) : K == 4 ? vec3(1.0, .66, .33) : K == 6 ? vec3(1.0, .10, .03) : vec3(.88, .97, 1.0); emit = c * (K == 6 ? 1.6 : 5.0) * on + 0.02; }
    else if (M == 14) {                                        // ── books ── cloth and leather boards, raised bands, a blind-tooled rule; no lettering
      alb = BOOK[min(K, 7)]; float id = floor(vUv.x), w = fract(vUv.x), k = h1(vec2(id, 3.0)), y = vUv.y; bool spine = w < 0.4; alb *= (0.70 + 0.5 * h1(vec2(id, 7.0))) * (0.80 + 0.22 * n.r); rough = k > 0.5 ? 0.38 : 0.72; float a = max(px, 0.0008);
      if (spine) { if (k > 0.45) { float b = abs(fract(y / 0.058 + 0.5) - 0.5) * 0.058; float r = cut(b - 0.0030, a); alb *= 1.0 + 0.5 * r; bump += e2 * (fract(y / 0.058 + 0.5) - 0.5) * r * 6.0; } else { float t = min(abs(y - 0.035), abs(y - 0.200)); alb = mix(alb, vec3(.30, .20, .08), cut(abs(t - 0.004) - 0.0007, a) * 0.6); } alb = mix(alb, alb * 1.7 + 0.02, smoothstep(0.012, 0.0, y) * 0.5 * n.r); } }
    else if (M == 16) { float x = fract(vP.x / 0.25), e = abs(x - 0.5); alb = vec3(.115, .110, .115) * (0.70 + 0.35 * n.r) * mix(0.72, 1.0, smoothstep(0.17, 0.21, e) * smoothstep(0.35, 0.2, px) + smoothstep(0.1, 0.35, px) * 0.5); alb = mix(alb, vec3(.12, .070, .040), smoothstep(1.02, 1.2, sand(vec3(0.2)).g) * 0.5); rough = 0.7; bump = vec3(smoothstep(0.14, 0.18, e) * smoothstep(0.24, 0.20, e) * sign(x - 0.5) * 0.7 * smoothstep(0.1, 0.03, px), 0.0, 0.0); }
    else if (M == 20) { alb = LEATHER[min(K, 6)] * (0.70 + 0.34 * n.r); rough = K == 3 || K == 6 ? 0.75 : 0.36 + 0.16 * n.g; bump = dent(9.0) * 0.12 * smoothstep(0.004, 0.0008, px); alb = mix(alb, alb * 1.6 + 0.02, smoothstep(1.02, 1.2, n.g) * 0.35); }
    else if (M == 21) { alb = K == 0 ? vec3(.012, .022, .034) : vec3(.030, .042, .038); rough = 0.06; f0 = 0.03; vec2 c = vP.xz - vec2(${SPOT.bucket.map(f).join(', ')}); float r = length(c); if (K == 0) { float a = uDrip, k = sin((r - a * 0.22) * 260.0) * exp(-abs(r - a * 0.22) * 38.0) * exp(-a * 2.4); bump = vec3(c.x, 0.0, c.y) / max(r, 0.004) * k * 0.35; } else bump = dent(2.0) * 0.06 + vec3(sin(vP.z * 21.0 + uTime * 1.3), 0.0, sin(vP.x * 34.0 - uTime * 1.1)) * 0.012; }
    else if (M == 22) {                                        // ── stage ply under the pieces ── scuffed, with one star scribed in the top
      alb = vec3(.150, .122, .095) * timber(vec3(1, 0, 0), px) * (0.80 + 0.22 * n.g); rough = 0.50; if (Ng.y < 0.7) alb = mix(alb, vec3(.12, .085, .055) * (0.6 + 0.7 * step(0.5, fract(vP.y / 0.011))), smoothstep(0.02, 0.004, px) * 0.7);
      else if (length(vP.xz) < 18.0) { vec2 c = vP.xz; float best = 1e9, R = 0.74; for (int i = 0; i < 9; i++) { vec2 e = vP.xz - uBeamP[i]; float d = dot(e, e); if (d < best) { best = d; c = e; R = i == 0 ? 0.925 : 0.74; } } vec2 a = abs(c), b = abs(vec2(c.x + c.y, c.x - c.y) * 0.70710678); float s = R * 0.70710678, d = min(abs(max(a.x, a.y) - s), abs(max(b.x, b.y) - s)); float g = cut(d - 0.0045, max(px, 0.001)); alb *= 1.0 - 0.62 * g; alb = mix(alb, alb * 1.35, smoothstep(0.02, 0.0, 1.20 - max(max(a.x, a.y), 0.0)) * 0.2); } }
    else if (M == 24) { alb = K == 1 ? vec3(.46, .40, .29) * (0.72 + 0.4 * h1(floor(vP.xz * 1700.0))) : K == 3 ? vec3(.36, .20, .085) * (0.75 + 0.3 * n.r) : vec3(.66, .63, .57) * (0.93 + 0.08 * n.r); rough = 0.75; }
    else if (M == 19) {                                        // ── glass ──
      float fr = pow(1.0 - abs(dot(Ng, V)), 3.0); rough = 0.07; f0 = 0.05; if (K == 3) { alb = vec3(.70, .62, .48); rough = 0.3; emit = vP.z < -21.0 && vP.y < 4.0 ? vec3(1.0, .60, .27) * 0.95 * rv : vec3(0.02); alpha = 0.90; } else { alb = vec3(.55, .60, .58); alpha = 0.13 + 0.55 * fr; } }

    vec3 N = normalize(Ng + bump); if (dot(N, V) < 0.02) N = normalize(N + V * (0.03 - dot(N, V)));
    // ── Light ── what was baked, less what the failing tube isn't giving, scaled by how far up the strips are
    bool wash = vP.x > ${f(AXIS + .36)} && vP.y < ${f(WASH.high + .1)}; vec3 E = vE * vE * vE * ${f(BAKE_MAX)}, D = normalize(vD); float lv = level(), up = wash ? 1.0 : mix(0.16, 1.0, lv);
    if (M == 1) E = max(E, vec3(.10, .085, .065) * (0.4 + vA));      // no groove in the mouldings goes quite black
    vec3 fail = tubeE(${FAILING}, vP, Ng) * 0.92; float has = dot(E, vec3(.333)); E = max(E - fail * (1.0 - uFlick) * smoothstep(0.0, 0.25, has), E * 0.35);
    float dir = clamp(1.0 + 1.10 * (dot(N, D) - dot(Ng, D)), 0.30, 1.9); vec3 light = E * dir * up * rv;
    light += tubeE(0, vP, N) * uBeamI[0] * 0.75 * (1.0 - rv) * smoothstep(9.0, 3.0, length(vP.xz));                // before the room is lit only the middle one burns
    light += orbE(vP, N);
    float seen = smoothstep(0.02, 0.30, has) * rv * up;
    if (M == 3 || M == 6) {                                    // what the lattices throw on the floor, and a car's headlights swinging it across
      vec2 w = vP.xz; float ang = atan(w.x, w.y), a8 = ang * 1.2732395, near = floor(a8 + 0.5), r = length(w), da = (a8 - near) * 0.78539816, lat = sin(da) * r, away = (mod(near + 8.0, 2.0) < 0.5 ? 21.5 : 26.2) - cos(da) * r, open_ = step(abs(near), 3.5) , fan = 1.0 + away * 0.10;
      float soft = 0.030 + away * 0.012, star = smoothstep(0.045 - soft, 0.045 + soft, girih(vec2(lat / fan, away * 0.55) / 0.62) * 0.62 + 0.008);
      light += SODIUM * smoothstep(1.9, 1.3, abs(lat) / fan) * smoothstep(8.5, 0.5, away) * open_ * star * 1.15 * rv;
      float turn = near * 0.78539816 - uCar.y, sh = lat / fan + turn * 2.2, sweep = uCar.x * exp(-turn * turn * 2.6) * open_; if (sweep > 0.01) light += vec3(.95, .97, 1.0) * sweep * smoothstep(1.7, 1.1, abs(sh)) * smoothstep(13.0, 1.0, away) * smoothstep(0.045 - soft, 0.045 + soft, girih(vec2(sh, away * 0.35) / 0.62) * 0.62) * 1.7 * rv; }
    if ((M == 3 || M == 6 || M == 22) && N.y > 0.4 && vP.y < 0.2) light += vec3(1.0, .74, .48) * throughWindows(vP.xz) * uOut * mix(0.50, 0.62, rv) * 0.95;      // there before the room's own lights are
    vec3 col = alb * 0.3183099 * light * (f0 > 0.5 ? 0.25 : 1.0);
    float nv = max(dot(N, V), 0.02); if (sheen > 0.0) col += alb * light * 0.3183 * sheen * pow(1.0 - nv, 3.0) * 1.6;

    // ── Shine ── the tubes themselves in anything polished, then the baked room as a reflection
    vec3 Rf = reflect(-V, N), sc = f0 > 0.5 ? alb : vec3(1.0);
    if (rough < 0.62) { float al = max(rough * rough, 0.012), nr = min(2.0 / (al * al) - 2.0, 1400.0), F = f0 + (1.0 - f0) * pow(1.0 - nv, 5.0) * (1.0 - rough); vec3 sp = vec3(0.0);
      if (!wash) for (int i = 0; i < 9; i++) { vec3 L = vec3(uBeamP[i].x, ${f(TUBE_Y)}, uBeamP[i].y) - vP; float d2 = dot(L.xz, L.xz); if (d2 > ${lite ? '64.0' : '260.0'}) continue;
          float t = clamp((Rf.x * dot(L, Rf) - L.x) / max(1.0 - Rf.x * Rf.x, 0.02), -1.2, 1.2); L.x += t; float l = length(L); L /= l; vec3 h = normalize(L + V); float nl = max(dot(N, L), 0.0);     // the point on the tube nearest the mirror line
          sp += (i == 3 || i == 6 ? OLD : COLD) * (i == ${FAILING} ? uFlick : 1.0) * uBeamI[i] * nl * min(26.0, (nr + 2.0) * 0.0398 * pow(max(dot(N, h), 0.0), nr)) * 14.0 / (l * (l + 1.0)); }
      else { vec3 L = vec3(${f(AXIS + 2.2)}, ${f(WASH.high - .06)}, ${f(BAY)}) - vP; L.z -= clamp(L.z, -0.62, 0.62); float l = length(L); L /= l; vec3 h = normalize(L + V); sp = vec3(.84, 1.0, .92) * rv * min(26.0, (nr + 2.0) * 0.0398 * pow(max(dot(N, h), 0.0), nr)) * max(dot(N, L), 0.0) * 5.0 / (l * (l + 0.6)); }
      if (vP.z < -15.0) { vec3 L = vec3(0.0, ${f(NICHE.y - .1)}, ${f(NICHE.z)}) - vP; float l = length(L); L /= l; sp += vec3(1.0, .63, .32) * rv * min(26.0, (nr + 2.0) * 0.0398 * pow(max(dot(N, normalize(L + V)), 0.0), nr)) * max(dot(N, L), 0.0) * 4.0 / (l * l + 0.3); }
      { vec3 L = uOrbPos - vP; float l = length(L); L /= l; sp += vec3(1.0, .56, .24) * orbLight(vP) * min(8.0, (nr + 2.0) * 0.0398 * pow(max(dot(N, normalize(L + V)), 0.0), nr)) * max(dot(N, L), 0.0) * 0.6; }
      col += sp * sc * (f0 > 0.5 ? 0.9 : F) * seen;
      vec3 room = light * 0.3183 * (0.75 + 0.7 * dot(Rf, D)) * mix(vec3(.62, .56, .48), vec3(.95, .97, 1.0), smoothstep(-0.2, 0.9, Rf.y)); if (f0 > 0.5) { float bands = 0.45 + 1.1 * smoothstep(0.1, 0.9, 0.5 + 0.5 * sin(Rf.x * 5.0 + Rf.z * 3.5 + Rf.y * 4.0)); room *= mix(1.0, bands, 1.0 - rough); col += room * sc * 1.25; } else col += room * F * 0.8; }
    if (M == 19) alpha = max(alpha, clamp(dot(col, vec3(0.6)), 0.0, 0.95));
    float fog = pow(fogOf(vP), 0.35); col = (col + emit) * mix(0.72, 1.0, fog);
    outC = vec4(film(col) + grain(), alpha);
  }`;

// One shader for every finish took 11 s to compile on a first visit. Each group of finishes gets its own, with the rest struck out, and the driver
// compiles them side by side. `ids` are the finishes a mesh holds; an id in no group goes with the solid ones (fifth).
export const GROUPS = [[M.CARPET, M.VINYL, M.PLINTH], [M.PLASTER], [M.RELIEF], [M.CLOTH, M.TILE, M.BOOK, M.DECK, M.WATER, M.PAPER], [M.PAINT, M.WOOD, M.METAL, M.PLASTIC, M.GLOW, M.FAN, M.LEATHER], [M.GLASS]];
export const only = (src, ids) => src.replace(/\bM (==|!=) (\d+)/g, (was, op, n) => !ids.includes(+n) ? String(op === '!=') : ids.length === 1 ? String(op === '==') : was);
export const roomMaterial = ({ lite = false, ids, glass = false } = {}) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...U, ...R, ...H }, vertexShader: VERT, fragmentShader: only(FRAG(lite), ids), transparent: glass, depthWrite: !glass, side: glass ? THREE.DoubleSide : THREE.FrontSide });

// ── The windows ── a pierced screen 7 cm thick with rain running down the glass behind it. The screen has real depth: the shader walks into the holes to find their sides
export const latticeMaterial = ({ lite = false } = {}) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...U, ...R, ...H },
  vertexShader: 'precision highp float; in vec3 position; in vec2 uv; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; out vec3 vP, vN, vL; out vec2 vUv; uniform vec3 cameraPosition; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; mat3 m = mat3(modelMatrix); vN = m[2]; vL = transpose(m) * (cameraPosition - p.xyz); vUv = uv; gl_Position = projectionMatrix * viewMatrix * p; }',
  fragmentShader: /* glsl */`
    ${HEAD} ${PRINT} ${GIRIH} ${LIGHTS}
    in vec3 vL; in vec2 vUv; out vec4 outC; uniform sampler2D uSand;
    void main() {
      const float CELL = 0.62, HALF = 0.030; vec2 q = vUv; float px = max(length(dFdx(q)), length(dFdy(q))), rv = revealAt(vP), up = mix(0.16, 1.0, level()); vec3 V = normalize(vL), N = normalize(vN); vec2 run = -V.xy / max(V.z, 0.12) * 0.07;
      float d = girih(q / CELL) * CELL - HALF, face = clamp(0.5 - d / max(px, 0.0008), 0.0, 1.0), hit = 1.0; vec2 p = q;
      ${lite ? '' : 'if (face < 0.99 && px < 0.03) { hit = 2.0; for (int i = 1; i <= 7; i++) { float t = float(i) / 7.0; if (girih((q + run * t) / CELL) * CELL < HALF) { hit = t; break; } } }'}
      vec3 paint = vec3(.40, .33, .23), room = vec3(.50, .52, .52) * up * rv + orbE(vP, N); float e = 0.0015; vec2 g = vec2(girih((q + vec2(e, 0.0)) / CELL) - girih((q - vec2(e, 0.0)) / CELL), girih((q + vec2(0.0, e)) / CELL) - girih((q - vec2(0.0, e)) / CELL)); g = length(g) > 1e-5 ? normalize(g) : g; float bev = smoothstep(-0.011, -0.002, d) * smoothstep(0.02, 0.004, px);
      vec3 strap = paint * (0.75 + 0.3 * texture(uSand, q * 1.4).r) * 0.3183 * room * (1.0 + bev * 0.75 * g.y); strap *= 1.0 - 0.25 * smoothstep(-0.004, 0.0, d) * smoothstep(0.02, 0.004, px);
      // the street: a sodium lamp low on the left somewhere, wet brick opposite, all of it blurred by the rain on the pane
      vec2 w = q + run * 1.25; float drops = smoothstep(0.74, 0.92, vnoise(vec2(w.x * 30.0, w.y * 5.0 + uTime * (0.8 + hash(vec2(floor(w.x * 30.0), 1.0)) * 1.6)))) * smoothstep(0.02, 0.004, px), bead = smoothstep(0.72, 0.90, vnoise(w * 70.0)) * smoothstep(0.008, 0.002, px);
      vec3 street = SODIUM * (0.10 + 0.75 * exp(-w.y * 0.42)) * (0.62 + 0.55 * vnoise(w * 0.9 + 3.0)); street *= 1.0 + 0.9 * drops + 0.8 * bead; float turn = atan(vP.x, vP.z) - uCar.y; street += vec3(.95, .97, 1.0) * uCar.x * exp(-turn * turn * 9.0) * smoothstep(5.0, 0.5, w.y) * (0.8 + drops);
      vec3 side = paint * 0.3183 * (street * 2.6 * hit + room * (1.0 - hit) * 0.7);
      vec3 hole = hit > 1.5 || ${lite} ? street * 0.85 : side;
      // Too far off to walk into each hole: what the holes average to at this angle (measured from the loop above), faded in, or a line where the two meet follows the camera across the screens
      ${lite ? '' : 'float r = length(run), thru = pow(max(0.0, 1.0 - r * 5.0), 1.6), deep = max(0.24, 0.57 - 0.7 * r); hole = mix(hole, mix(paint * 0.3183 * (street * 2.6 * deep + room * (1.0 - deep) * 0.7), street * 0.85, thru), smoothstep(0.012, 0.029, px));'}
      vec3 col = mix(hole, strap, face);
      outC = vec4(film(col * rv * mix(0.6, 1.0, pow(fogOf(vP), 0.35))) + grain(), 1.0);
    }` });

// ── The glass ── one pane behind each casement: drops standing on it and running down, a little breath in the corners, and the strip lights inside caught in it
export const paneMaterial = ({ lite = false } = {}) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, uniforms: { ...U, ...R, ...H },
  vertexShader: 'precision highp float; in vec3 position; in vec2 uv; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; out vec3 vP, vN; out vec2 vUv; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; vN = mat3(modelMatrix)[2]; vUv = uv; gl_Position = projectionMatrix * viewMatrix * p; }',
  fragmentShader: /* glsl */`
    ${HEAD} ${PRINT} ${LIGHTS}
    in vec2 vUv; out vec4 outC; uniform float uOut;
    // Drops: x how much of one is here, yz which way its face leans
    vec3 beads(vec2 q, float n, float amount, float fall) { vec2 g = q * n; float col = floor(g.x), h0 = hash(vec2(col, 7.0)); g.y += uTime * fall * (0.4 + h0); vec2 id = floor(g), c = fract(g) - 0.5; float h = hash(id); if (h > amount) return vec3(0.0); vec2 o = (vec2(hash(id + 3.0), hash(id + 8.0)) - 0.5) * 0.55; c -= o; c.y *= fall > 0.0 ? 0.55 : 0.85; float r = 0.10 + 0.20 * hash(id + 5.0), d = length(c); return vec3(smoothstep(r, r * 0.7, d), c / r); }
    void main() { vec3 V = normalize(cameraPosition - vP), N = normalize(vN); vec2 q = vUv; float px = max(length(dFdx(q)), length(dFdy(q))), rv = revealAt(vP), fr = 0.045 + 0.9 * pow(1.0 - abs(dot(N, V)), 5.0); vec3 Rf = reflect(-V, N), c = vec3(0.0);
      for (int i = 0; i < 9; i++) { float t = (${f(TUBE_Y)} - vP.y) / (abs(Rf.y) < 1e-3 ? 1e-3 : Rf.y); if (t < 0.0) break; vec3 h = vP + Rf * t; vec2 d = abs(h.xz - uBeamP[i]) - vec2(1.2, 0.03); float e = length(max(d, 0.0)), w = 0.02 + t * 0.004; c += (i == 3 || i == 6 ? OLD : COLD) * (i == ${FAILING} ? uFlick : 1.0) * uBeamI[i] * smoothstep(w, 0.0, e) * 2.2; }
      c += vec3(.030, .027, .022) * rv * level(); c *= fr * 1.6; float a = fr * 0.5 * rv;
      float near = smoothstep(${lite ? '0.012, 0.003' : '0.020, 0.004'}, px); if (near > 0.0) { vec3 b1 = beads(q, 26.0, 0.42, 0.0), b2 = beads(q + 3.7, 55.0, 0.40, 0.0), run = beads(q + 9.1, 9.0, 0.10, 0.9); float on = max(max(b1.x, b2.x * 0.8), run.x), lean = b1.x > 0.5 ? b1.z : run.x > 0.5 ? run.z : b2.z; float track = smoothstep(0.05, 0.0, abs(fract(q.x * 9.0 + 0.9) - 0.5)) * 0.0;
        vec3 street = mix(vec3(.030, .026, .026), vec3(1.0, .72, .42), smoothstep(-0.15, -0.95, lean) * 0.30) * uOut; c = mix(c, street + c, on * near); a = max(a, on * near * 0.62); }
      float corner = smoothstep(0.75, 0.0, q.y - ${f(WIN.sill)} + 0.35 * vnoise(q * vec2(2.0, 1.0)) - 0.25 * smoothstep(0.7, 1.5, abs(q.x))) * (0.6 + 0.4 * vnoise(q * 7.0)); c += vec3(.060, .050, .042) * corner * 0.5 * uOut; a = max(a, corner * 0.26);
      outC = vec4(film(c), a); }` });
