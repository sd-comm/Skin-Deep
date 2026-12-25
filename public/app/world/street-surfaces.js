// ══ WHITECHAPEL: SURFACES ══ what the streets outside the after-hours hall are made of (?look=hours)
// Each vertex carries a material id, a colour index (street-plan.js) and path-traced light from the lamps and the few lit fronts (tools/mosques/whitechapel.mjs).
// It has been raining for hours: the road mirrors the fronts opposite, read from a small picture of them taken once at the start (street.js).
import { U } from './shading.js';
import { BAKE_MAX } from '../mosques/light.js';
import { TURN, DROP, ROAD, FIELD, LAMP_GAP, LAMP_H, OLD_LAMPS, SIGN, PAL } from './street-plan.js';
const THREE = window.THREE;

export const W = {
  uSigns: { value: null }, uNorth: { value: null }, uSouth: { value: null }, uRaw: { value: 0 },
  uMov: { value: [0, 1].map(() => new THREE.Vector4(0, 0, 1, 0)) },                                // the car and the night bus: u, v, which way, how much of its lights
  uOut: { value: 1 },                                                                             // the whole view, turned down while an exhibit is open
  uBad: { value: 1 },                                                                             // the street lamp on its way out
};
const f = (n) => { const s = String(+n.toFixed(5)); return /[.e]/.test(s) ? s : s + '.0'; }, v3 = (a) => `vec3(${a.map(f).join(',')})`, pal = (k) => `const vec3 ${k}[${PAL[k].length}] = vec3[](${PAL[k].map(v3).join(',')});`;
export const NORTH = [-150, 170, 16], SOUTH = [-56, 120, 16];                                    // what the two pictures cover: from u, to u, height

const TO = /* glsl */`
  const float TC = ${f(Math.cos(TURN))}, TS = ${f(Math.sin(TURN))};
  vec3 street(vec3 p) { return vec3(TC * p.x - TS * p.z, p.y, TS * p.x + TC * p.z); }               // hall axes → x = east, z = south`;
const TONE = /* glsl */`
  uniform float uTime, uRaw, uOut, uBad;
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vnoise(vec2 p) { vec2 i = floor(p), q = fract(p); q = q * q * (3.0 - 2.0 * q); return mix(mix(hash(i), hash(i + vec2(1, 0)), q.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), q.x), q.y); }
  const vec3 HAZE = vec3(.034, .025, .023);
  vec3 haze(vec3 c, float d) { return mix(HAZE, c, exp(-d * 0.0062)); }                             // fine rain, lit from below by the city
  vec3 film(vec3 x) { if (uRaw > 0.5) return sqrt(clamp(x * 0.25, 0.0, 1.0)); x *= 1.95 * uOut; x = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14); return pow(clamp(x, 0.0, 1.0), vec3(1.0 / 2.2)); }
  float grain() { return (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * 0.016; }`;
// Live light for whatever moves: the nearest street lamps, worked out from their spacing
const LAMPLIGHT = /* glsl */`
  vec3 one(vec3 p, vec3 n, vec3 l, vec3 c) { vec3 L = l - p; float d2 = dot(L, L); return c * (max(dot(n, L) / sqrt(d2), 0.0) * 0.85 + 0.15) / (d2 + 1.0); }
  vec3 lamplight(vec3 p, vec3 n) { vec3 s = vec3(.030, .025, .024), led = vec3(44.0, 37.0, 27.5);
    for (int i = 0; i < 2; i++) { float off = i == 0 ? 5.0 : -8.0, z = i == 0 ? -34.2 : -46.5, k = floor((p.x - off) / ${f(LAMP_GAP)}); for (float j = 0.0; j < 2.0; j++) s += one(p, n, vec3((k + j) * ${f(LAMP_GAP)} + off, ${f(LAMP_H)}, z), led); }
    if (p.z > 10.0) for (float j = -1.0; j < 2.0; j++) { float u = floor((p.x + 57.0) / 22.0) * 22.0 - 46.0 + j * 22.0; s += one(p, n, vec3(u, 5.3, 33.8), vec3(26.0, 11.6, 3.2)); }
    return s; }`;

const VERT = /* glsl */`
  precision highp float; precision highp int;
  in vec4 position, aN, aBake; in vec2 uv; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; uniform vec3 cameraPosition;
  out vec3 vP, vN, vD, vE, vCam; out vec2 vUv; out float vA; flat out int vM, vK;
  ${TO}
  vec3 oct(vec2 e) { vec3 v = vec3(e, 1.0 - abs(e.x) - abs(e.y)); if (v.z < 0.0) v.xy = (1.0 - abs(v.yx)) * vec2(v.x >= 0.0 ? 1.0 : -1.0, v.y >= 0.0 ? 1.0 : -1.0); return normalize(v); }
  void main() { float w = position.w < 0.0 ? position.w + 65536.0 : position.w, t = floor(w / 256.0); vM = int(w - t * 256.0 + 0.5); vK = int(floor(t / 16.0) + 0.5);
    vec4 p = modelMatrix * vec4(position.xyz, 1.0); vN = oct(aN.xy); vD = oct(aN.zw); vE = aBake.rgb; vA = aBake.a; vUv = vM == 4 ? uv / 16384.0 : uv / 256.0;
    vP = street(p.xyz) - vec3(0.0, ${f(DROP)}, 0.0); vCam = street(cameraPosition) - vec3(0.0, ${f(DROP)}, 0.0); gl_Position = projectionMatrix * viewMatrix * p; }`;

const FRAG = (lite) => /* glsl */`
  precision highp float; precision highp int;
  in vec3 vP, vN, vD, vE, vCam; in vec2 vUv; in float vA; flat in int vM, vK; out vec4 outC;
  uniform sampler2D uSigns, uNorth, uSouth; uniform vec4 uMov[2];
  ${TONE}
  ${['BRICK', 'STUCCO', 'PAINT', 'GLOW'].map(pal).join('\n  ')}
  float cut(float d, float px) { return clamp(0.5 - d / px, 0.0, 1.0); }
  // A shop after closing, or one that never quite closes: a box 5 m deep behind the glass, walked into along the eye's own line
  vec3 inside(vec3 q, vec3 d, int k, float id) { vec3 lo = vec3(-2.6, 0.0, -5.0), hi = vec3(2.6, 2.75, 0.0), t3 = (mix(lo, hi, step(0.0, d)) - q) / (abs(d) + 1e-5) * sign(d) * sign(d); t3 = max((mix(lo, hi, step(0.0, d)) - q) / (d + sign(d) * 1e-5 + 1e-7), 0.0);
    float t = min(t3.x, min(t3.y, t3.z)); vec3 h = q + d * t; vec3 tone = k == 0 ? vec3(1.0, .74, .46) : k == 1 ? vec3(1.0, .56, .34) : k == 2 ? vec3(.86, .95, 1.0) : k == 3 ? vec3(.62, .80, 1.0) : vec3(1.0, .72, .44); vec3 c;
    if (t == t3.y) c = d.y > 0.0 ? vec3(.8) + 3.0 * step(abs(abs(h.x) - 1.1), 0.09) * step(fract(h.z * 0.6), 0.7) : vec3(.26) * (0.7 + 0.3 * step(0.5, fract(floor(h.x * 2.0) * 0.5 + floor(h.z * 2.0) * 0.5)));
    else { vec2 s = t == t3.z ? h.xy : h.zy; float shelf = floor(s.y / 0.42), cell = hash(vec2(floor(s.x * (3.0 + 3.0 * hash(vec2(shelf, id)))), shelf + id)); vec3 goods = vec3(hash(vec2(cell, 1.0)), hash(vec2(cell, 2.0)), hash(vec2(cell, 3.0))); goods = 0.10 + 0.55 * mix(vec3(dot(goods, vec3(0.33))) * vec3(1.05, 1.0, 0.92), goods, 0.32) * (0.4 + 0.9 * hash(vec2(cell, 4.0)));
      c = k < 2 ? (s.y > 1.9 ? vec3(1.5, 1.2, .75) * (0.45 + 0.7 * step(0.12, fract(s.x * 1.1))) * (0.6 + 0.5 * cell) : s.y < 1.05 ? vec3(.55, .20, .12) : vec3(.62, .58, .50)) : goods * (0.35 + 0.65 * smoothstep(0.0, 0.10, fract(s.y / 0.42))) * 0.8; if (t != t3.z) c *= 0.7; }
    // the counter across the back half
    if (k < 3) { float u = (-3.0 - q.z) / (d.z - 1e-5); vec3 p = q + d * u; if (u > 0.0 && u < t && p.y < 1.05 && abs(p.x) < 1.9) c = p.y > 0.98 ? vec3(.7) : vec3(.42, .40, .38) * (0.6 + 0.5 * step(0.06, fract(p.x * 0.8))); }
    return c * tone * (k == 5 ? 0.06 : k == 3 ? 0.13 : k == 1 ? 0.75 : k == 2 ? 0.85 : 0.80); }
  // What the wet ground sees along R. Rain-rough: tall soft streaks, sharper close to
  vec3 mirrored(vec3 p, vec3 R, float rough) { vec3 sky = HAZE * 1.1; bool n = R.z < 0.0; if (n ? -p.z > ${f(ROAD.front - .5)} : p.z < 24.0) return sky; float reach = n ? (p.z + ${f(ROAD.front)}) / -R.z : (${f(-FIELD.front)} - p.z) / R.z; if (reach < 0.0 || reach > 160.0) return sky;
    float u = p.x + R.x * reach; vec3 s = vec3(0.0); float lod = clamp(log2(1.0 + reach * rough * 5.0), 0.0, 5.0);
    for (int i = 0; i < ${lite ? 3 : 6}; i++) { float y = R.y * reach * mix(0.35, 1.75, (float(i) + 0.5) / ${lite ? '3.0' : '6.0'}); vec3 c = y > 15.5 ? sqrt(sky * 0.25) : n ? textureLod(uNorth, vec2((u - ${f(NORTH[0])}) / ${f(NORTH[1] - NORTH[0])}, y / ${f(NORTH[2])}), lod).rgb : textureLod(uSouth, vec2((${f(SOUTH[1])} - u) / ${f(SOUTH[1] - SOUTH[0])}, y / ${f(SOUTH[2])}), lod).rgb; s += c * c * 4.0; }
    return s / ${lite ? '3.0' : '6.0'} * exp(-reach * 0.006); }

  void main() {
    int M = vM, K = vK; vec3 N = normalize(vN), V = vCam - vP; float dist = length(V), px = max(length(dFdx(vP)), length(dFdy(vP))); V /= dist;
    vec3 T = abs(N.y) > 0.7 ? vec3(1, 0, 0) : normalize(vec3(N.z, 0.0, -N.x)); vec2 q = abs(N.y) > 0.7 ? vP.xz : vec2(dot(vP, T), vP.y); float v = -vP.z;
    vec3 E = vE * vE * vE * ${f(BAKE_MAX)}, alb = vec3(.2), emit = vec3(0.0); float wet = 0.0, rough = 0.5; float n1 = vnoise(q * 0.8), n2 = vnoise(q * 6.0);
    // the lamp at u = 31 is failing: what it put into the bake sinks with it
    if (uBad < 0.99) { vec3 L = vec3(31.0, ${f(LAMP_H - .1)}, -34.2) - vP; float d2 = dot(L, L); E = max(E - vec3(44.0, 37.0, 27.5) * max(dot(N, L), 0.0) / (d2 * sqrt(d2)) * (1.0 - uBad), E * 0.12); }

    if (M == 1) {                                              // ── brick ── English bond near enough, soot, a paler course here and there
      alb = BRICK[min(K, 5)]; vec2 b = q / vec2(0.225, 0.075); b.x += 0.5 * mod(floor(b.y), 2.0); vec2 id = floor(b), e = fract(b); float k = smoothstep(0.05, 0.015, px); float joint = max(step(e.x, 0.05), step(e.y, 0.14)) * k; alb *= mix(1.0, 0.62 + 0.75 * hash(id), k * 0.8) * (0.66 + 0.55 * n1); alb = mix(alb, vec3(.20, .18, .15), joint * 0.45); alb *= 0.80 + 0.3 * n2; }
    else if (M == 2) { alb = STUCCO[min(K, 5)] * (0.62 + 0.42 * n1) * (0.86 + 0.18 * n2); float run = vnoise(vec2(q.x * 5.0, q.y * 0.35)); alb *= 1.0 - 0.45 * smoothstep(0.55, 0.85, run);      // streaked render
      if (K == 5) alb *= 1.0 - 0.55 * cut(abs(fract(q.x / 0.42) - 0.5) * 0.42 - 0.012, max(px, 0.004)) * smoothstep(0.2, 0.05, px); }
    else if (M == 3) {                                         // ── windows ── nearly all dark. One goes on or off now and then
      vec2 id = floor(vUv), p = (vUv - id) / 0.98; float h = hash(id * 0.731 + 0.17), when = floor(uTime / (70.0 + 90.0 * h) + h * 7.0), on = step(0.95, hash(id + when * 3.7)), tv = step(0.986, hash(id.yx + 9.3)); vec2 e = min(p, 1.0 - p); float a = max(length(fwidth(vUv)), 0.004), bar = max(max(cut(e.x - 0.055, a), cut(e.y - 0.04, a)), cut(abs(p.y - 0.52) - 0.022, a));
      vec3 warm = mix(vec3(1.0, .62, .30), vec3(.95, .86, .66), hash(id + 5.0)); float drape = 0.55 + 0.45 * sin(p.x * 60.0 + 3.0 * sin(p.x * 9.0)) * smoothstep(0.05, 0.01, a), gap = smoothstep(0.02, 0.10, abs(p.x - 0.35 - 0.3 * h)); vec3 room = warm * 0.75 * mix(1.3, 0.34 * drape, gap) * (0.6 + 0.5 * p.y);
      float fl = hash(vec2(floor(uTime * 3.0), id.x)); room = mix(room * on, vec3(.30, .48, 1.0) * (0.10 + 0.22 * fl) * (0.7 + 0.3 * drape), tv * (1.0 - on)); float F = 0.04 + 0.5 * pow(1.0 - max(dot(N, V), 0.0), 4.0);
      alb = vec3(.34) * bar; emit = (1.0 - bar) * (room + mix(HAZE * 2.2, HAZE * 0.7, p.y) * F * 3.0 + vec3(.010, .009, .010) * h); }
    else if (M == 4) { vec4 s = texture(uSigns, vUv); alb = s.rgb * s.rgb * 0.8; vec2 c = floor(vec2(vUv.x * 2.0, (1.0 - vUv.y) * 16.0)); float i = c.x + c.y * 2.0; float buzz = i > 28.5 && i < 29.5 ? 0.55 + 0.45 * step(0.12, fract(sin(floor(uTime * 9.0)) * 91.7)) : 1.0; if (i == 4.0 || (i > 25.5 && i < 29.5)) emit = alb * (i > 25.5 ? 3.2 : 1.7) * buzz; }
    else if (M == 6) { vec3 d = -V; vec3 q3 = vec3(vUv, 0.0), D = vec3(dot(d, T), d.y, dot(d, N)); vec3 room = inside(q3, D, K, floor(vP.x * 0.2)); float F = 0.04 + 0.6 * pow(1.0 - max(dot(N, V), 0.0), 4.0); emit = room * (1.0 - F) + HAZE * F * 3.0; alb = vec3(0.0); }
    else if (M == 7) {                                         // ── the road ── patched, painted, running with water
      alb = vec3(.040, .040, .043) * (0.72 + 0.5 * n1) * (0.80 + 0.4 * hash(floor(vP.xz * 90.0)) * smoothstep(0.02, 0.004, px)); float patch_ = step(0.80, hash(floor(vP.xz * vec2(0.11, 0.42)))); alb *= 1.0 - 0.30 * patch_; float a = max(px, 0.01), line = 0.0, worn = 0.55 + 0.45 * smoothstep(0.30, 0.62, vnoise(vP.xz * 3.1)); vec3 ink = vec3(.52);
      if (v > ${f(ROAD.cycle - .1)} && v < ${f(ROAD.far + .1)}) { float dash = step(fract(vP.x / 6.0), 0.36); line = cut(abs(v - 41.55) - 0.07, a) * step(fract(vP.x / 9.0), 0.72); line = max(line, max(cut(abs(v - 38.5) - 0.055, a), cut(abs(v - 44.6) - 0.055, a)) * dash);
        float red = max(cut(abs(abs(v - 35.75) - 0.11) - 0.045, a), cut(abs(abs(v - 47.25) - 0.11) - 0.045, a)); if (red > line) { line = red; ink = vec3(.34, .035, .030); }
        float cross_ = step(abs(vP.x + 10.0), 1.7); line = max(line, cut(abs(abs(vP.x + 10.0) - 1.75) - 0.06, a) * step(fract(v / 1.0), 0.5)); line = max(line, cut(abs(vP.x + 13.2) - 0.14, a) * step(41.6, v)); line = max(line, cut(abs(vP.x + 6.8) - 0.14, a) * step(v, 41.4));
        if (v > 44.7 && vP.x > 44.0 && vP.x < 68.0) { float box_ = max(cut(abs(v - 44.9) - 0.06, a) * step(fract(vP.x), 0.6), 0.0); if (box_ > 0.0) { line = box_; ink = vec3(.50, .36, .05); } } }
      if (v < -30.9 && v > -36.5) { float y = max(cut(abs(abs(v + 31.35) - 0.09) - 0.035, a), cut(abs(abs(v + 36.0) - 0.09) - 0.035, a)); line = y; ink = vec3(.46, .32, .04); }
      alb = mix(alb, ink, line * worn * 0.8); float pool = smoothstep(0.46, 0.76, 0.75 * vnoise(vP.xz * vec2(0.22, 0.5) + 3.0) + 0.25 * vnoise(vP.xz * 1.7) + 0.16 * smoothstep(1.2, 0.0, min(abs(v - 35.6), abs(v - 47.4)))); wet = mix(0.55, 1.0, pool); rough = mix(0.34, 0.07, pool); }
    else if (M == 8) { float near = min(abs(v - 28.0), 99.0); vec2 s = vP.xz / vec2(0.90, 0.60); s.x += 0.5 * mod(floor(s.y), 2.0); vec2 e = fract(s); float k = smoothstep(0.10, 0.02, px); alb = vec3(.150, .142, .132) * (0.70 + 0.35 * n1) * mix(1.0, 0.82 + 0.32 * hash(floor(s)), k); alb *= 1.0 - 0.5 * k * max(step(e.x, 0.014), step(e.y, 0.020)); alb *= 1.0 - 0.35 * step(0.80, vnoise(floor(vP.xz * 22.0))) * smoothstep(0.04, 0.01, px); float pool = smoothstep(0.50, 0.86, 0.72 * vnoise(vP.xz * 0.42 + 11.0) + 0.28 * vnoise(vP.xz * 1.9)); wet = N.y > 0.7 ? mix(0.55, 0.85, pool) : 0.0; rough = mix(0.42, 0.10, pool); }
    else if (M == 16) { alb = vec3(.026, .062, .115) * (0.65 + 0.55 * n1); wet = 0.6; rough = 0.30; }
    else if (M == 9) { alb = PAINT[min(K, 9)] * (0.80 + 0.28 * n1); emit = HAZE * 1.4 * pow(1.0 - max(dot(N, V), 0.0), 4.0); }
    else if (M == 10) { alb = mix(vec3(.17, .15, .11), vec3(.085, .080, .058), smoothstep(0.40, 0.62, vnoise(vec2(q.x * 7.0, q.y * 3.0)))); if (N.y < -0.2) alb *= 0.9; }                 // plane bark, flaking
    else if (M == 11) { alb = K == 0 ? vec3(.24, .13, .035) : vec3(.15, .075, .030); }
    else if (M == 12) {                                        // ── shutters ── slats, dents, and what has been written on them: only loops, no letters
      vec3 base = K == 4 ? PAINT[4] * 0.6 : vec3(.235, .240, .245); float sl = fract(vP.y / 0.085), k = smoothstep(0.045, 0.012, px); alb = base * (0.72 + 0.35 * n1) * mix(1.0, 0.55 + 0.75 * sl, k); alb = mix(alb, vec3(.12, .065, .035), 0.55 * smoothstep(0.62, 0.85, vnoise(vec2(q.x * 2.0, q.y * 7.0))) * smoothstep(0.9, 0.0, vP.y));
      float tag = hash(floor(vec2(vP.x / 3.0, vP.z / 4.0))); if (tag > 0.42) { vec2 g = q * vec2(1.6, 2.2) + tag * 37.0; float l = abs(vnoise(g) + 0.5 * vnoise(g * 2.1 + 4.0) - 0.74); vec3 ink = tag > 0.8 ? vec3(.45, .06, .10) : tag > 0.6 ? vec3(.40, .42, .45) : vec3(.02, .02, .03); alb = mix(alb, ink, cut(l - 0.032, max(px * 1.6, 0.01)) * smoothstep(0.35, 0.6, vP.y) * smoothstep(2.1, 1.7, vP.y) * 0.85); } }
    else if (M == 13) { float on = 1.0; if (K >= 8) { float side = vP.z > -40.0 ? 0.0 : 1.0, c = mod(uTime + (vP.x > 20.0 ? 0.0 : 13.0), 34.0); int s = c < 17.0 ? 10 : c < 20.0 ? 9 : c < 32.5 ? 8 : 9; on = (K == s || (c >= 32.5 && K == 8)) ? 1.0 : 0.02; emit = (K == 8 ? GLOW[3] : K == 9 ? vec3(1.0, .55, .08) : GLOW[4]) * 4.0 * on; } else { if (distance(vP.xz, vec2(31.0, -34.2)) < 1.5) on = uBad; vec3 c = GLOW[min(K, 6)]; if (K == 2) emit = vP.y > 0.0 && abs(N.x) > 0.7 ? mix(vec3(.25, .50, .75), vec3(.95, .85, .70), smoothstep(0.9, 1.5, vP.y + 0.15 * sin(vP.z * 9.0))) * 1.3 : c * 0.8; else emit = c * (K == 5 ? 5.0 : 9.0) * on; alb = vec3(.1); } }
    else if (M == 14) {                                        // ── far off ── offices with the cleaners in, and the odd light left on
      bool tall = K >= 3; vec2 c = tall ? vec2(1.1, 1.15) : vec2(2.1, 2.9), g = vec2(dot(vP, T), vP.y) / c, id = floor(g), e = fract(g); float strip = hash(vec2(id.y, floor(vP.x * 0.02) + float(K))), k = smoothstep(1.2, 0.3, px / c.x), lit = tall ? step(0.86, hash(id * 0.37)) + step(0.84, strip) * step(0.25, hash(id * 0.71)) : step(0.972, hash(id * 0.37 + floor(vP.x * 0.03)));
      float pane_ = tall ? step(0.14, e.x) * step(0.24, e.y) : step(abs(e.x - 0.5), 0.24) * step(abs(e.y - 0.55), 0.27); vec3 c1 = K == 4 ? vec3(.50, .72, 1.0) : mix(vec3(1.0, .80, .52), vec3(.80, .92, 1.0), hash(id + 3.0)); if (K == 5) { float dz = abs(fract((atan(N.x, N.z) * 3.2 + vP.y * 0.17)) - 0.5); pane_ *= 0.35 + smoothstep(0.05, 0.12, dz); }
      vec3 body = tall ? (K == 4 ? vec3(.016, .026, .050) : vec3(.020, .022, .030)) : vec3(.030, .022, .019) * (0.55 + 0.45 * abs(N.x)) * (0.75 + 0.5 * vnoise(q * 0.25)) * (1.0 - 0.45 * pane_ * k) * (0.6 + 0.8 * hash(vec2(float(K), floor(vP.x * 0.02)))); emit = body * (0.6 + 0.6 * smoothstep(0.0, 60.0, vP.y)) + c1 * mix(tall ? 0.085 : 0.004, lit * pane_, k) * (tall ? 0.50 : 0.40) * step(abs(N.y), 0.7); outC = vec4(film(mix(HAZE * 1.35, emit, tall ? 0.62 : 0.60)) + grain(), 1.0); return; }
    else if (M == 17) { alb = vec3(.040, .058, .022) * (0.55 + 0.7 * n1) * (0.75 + 0.5 * vnoise(vP.xz * 14.0)); alb = mix(alb, vec3(.085, .050, .022), smoothstep(0.66, 0.74, vnoise(vP.xz * 2.7)) * 0.8); }
    else if (M == 18) { alb = vec3(.060, .062, .070) * (0.7 + 0.5 * n1); emit = HAZE * 0.5 * max(N.y, 0.0); }
    else if (M == 20) alb = vec3(.62, .61, .58) * (0.86 + 0.14 * n1);

    // headlights on whatever they pass over
    for (int i = 0; i < 2; i++) if (uMov[i].w > 0.01) { vec2 d = vec2(vP.x - uMov[i].x, v - uMov[i].y); float ah = d.x * uMov[i].z - (i == 1 ? 5.4 : 2.1); if (ah > 0.0 && ah < 46.0) E += vec3(.95, .97, 1.0) * uMov[i].w * smoothstep(0.0, 2.0, ah) * exp(-pow(d.y / (1.3 + ah * 0.16), 2.0)) * 22.0 / (14.0 + ah * ah) * (N.y > 0.7 ? 0.55 : max(-N.x * uMov[i].z, 0.0) * 1.6 + 0.10) * step(vP.y, 3.5); }
    vec3 col = alb * 0.3183099 * E * clamp(1.0 + 0.5 * dot(N, normalize(vD)) - 0.4, 0.6, 1.2) * mix(1.0, 0.72, wet) + emit;
    if (wet > 0.0 && uRaw < 0.5) { float drop = 0.0; vec2 rp = vP.xz * 3.2, ri = floor(rp); float h = hash(ri), t = fract(uTime * 1.3 + h * 9.0), r = length(fract(rp) - 0.5); drop = sin((r - t * 0.5) * 60.0) * smoothstep(0.10, 0.0, abs(r - t * 0.5)) * (1.0 - t) * smoothstep(0.03, 0.008, px);
      vec3 Nw = normalize(vec3((vnoise(vP.xz * 5.0) - 0.5) * rough * 0.30 + drop * 0.05, 1.0, (vnoise(vP.xz * 5.0 + 40.0) - 0.5) * rough * 0.30)), R = reflect(-V, Nw); R.y = abs(R.y) + 0.002; float F = 0.030 + 0.97 * pow(1.0 - max(dot(Nw, V), 0.0), 5.0); col += mirrored(vP, R, rough) * min(F * 2.6 + 0.02, 0.85) * wet; }
    outC = vec4(film(haze(col, dist)) + (uRaw > 0.5 ? 0.0 : grain()), 1.0);
  }`;
export const streetMaterial = ({ lite = false } = {}) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { uTime: U.uTime, ...W }, vertexShader: VERT, fragmentShader: FRAG(lite) });

// ── The sky ── low cloud over London, never black: orange from below, brightest over the City
export const skyMaterial = () => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.BackSide, depthWrite: false, uniforms: { uTime: U.uTime, ...W },
  vertexShader: 'precision highp float; in vec3 position; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; out vec3 vL; void main() { vL = position; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */`precision highp float; in vec3 vL; out vec4 outC; ${TONE}
    void main() { vec3 d = normalize(vL); float h = max(d.y, 0.0), city = max(dot(normalize(d.xz + 1e-5), normalize(vec2(-0.93, 0.37))), 0.0); vec2 q = d.xz / (h + 0.22) * 1.3 + uTime * vec2(0.006, 0.003); float cloud = 0.55 * vnoise(q) + 0.3 * vnoise(q * 2.3 + 7.0) + 0.15 * vnoise(q * 5.1);
      vec3 c = mix(HAZE * 1.35, vec3(.0135, .0125, .0155), smoothstep(0.0, 0.62, h)); c *= 0.50 + 0.56 * cloud; c += vec3(.034, .021, .013) * city * city * exp(-h * 4.5); outC = vec4(film(c) + grain(), 1.0); }` });

// ── What moves ── one material for the vehicles, the walker and the fox. aSw = [pivot x, pivot y, how far it swings]; kind 0 paint · 1 glass · 2 white lamp · 3 red lamp · 4 bus body · 5 fur or cloth
export const thingMaterial = ({ many = false } = {}) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { uTime: U.uTime, ...W, uGait: { value: 0 }, uLook: { value: 0 }, uLights: { value: 0 }, uFade: { value: 1 } },
  vertexShader: /* glsl */`precision highp float; in vec3 position, normal, aCol, aSw; in float aKind; ${many ? 'in mat4 instanceMatrix; in vec3 iCol;' : ''} uniform mat4 modelMatrix, viewMatrix, projectionMatrix; uniform vec3 cameraPosition; uniform float uGait, uLook;
    out vec3 vL, vN, vNl, vCol, vE, vP, vCam; flat out float vKind; ${TO} ${LAMPLIGHT}
    void main() { vec3 p = position, n = normal; vL = p; vNl = n; float a = aSw.z < 5.0 ? aSw.z * sin(uGait) : (aSw.z - 6.0) * uLook, c = cos(a), s = sin(a);
      if (aSw.z < 5.0) { vec2 d = p.xy - aSw.xy; p.xy = aSw.xy + vec2(c * d.x - s * d.y, s * d.x + c * d.y); n.xy = vec2(c * n.x - s * n.y, s * n.x + c * n.y); } else { float d = p.x - aSw.x; p.x = aSw.x + c * d + s * p.z; p.z = -s * d + c * p.z; }     // legs swing; a head turns
      mat4 M = modelMatrix${many ? ' * instanceMatrix' : ''}; vec4 w = M * vec4(p, 1.0); vP = street(w.xyz) - vec3(0.0, ${f(DROP)}, 0.0); vN = normalize(street(mat3(M) * n)); vCam = street(cameraPosition) - vec3(0.0, ${f(DROP)}, 0.0); vE = lamplight(vP, vN); vCol = ${many ? 'aKind < 0.5 ? iCol : aCol' : 'aCol'}; vKind = aKind; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: /* glsl */`precision highp float; in vec3 vL, vN, vNl, vCol, vE, vP, vCam; flat in float vKind; out vec4 outC; uniform float uLights, uFade; uniform sampler2D uSigns; ${TONE}
    void main() { vec3 N = normalize(vN), V = vCam - vP; float d = length(V); V /= d; float F = 0.04 + 0.96 * pow(1.0 - max(dot(N, V), 0.0), 5.0); vec3 R = reflect(-V, N), sky = HAZE * 1.6 + vec3(.9, .78, .60) * 0.45 * smoothstep(0.86, 1.0, sin(R.x * 5.0 + vP.x * 0.25) * smoothstep(0.1, 0.5, R.y)); vec3 c = vCol * 0.3183 * vE; int k = int(vKind + 0.5);
      if (k == 0) c += sky * (F + 0.05); else if (k == 1) c = vec3(.004) + sky * (F + 0.10); else if (k == 2) c += vec3(1.0, .97, .88) * 9.0 * uLights; else if (k == 3) c += vec3(1.0, .05, .02) * (0.05 + 3.0 * uLights); else if (k == 5) c += vCol * vE * 0.25 * pow(1.0 - max(dot(N, V), 0.0), 2.0);
      else if (k == 4) { vec3 p = vL, in_ = vec3(.46, .40, .30) * uLights; float glass = 0.0; vec3 g = vec3(0.0); c += sky * (F + 0.04);
        if (abs(vNl.z) > 0.7) { float lo = step(1.35, p.y) * step(p.y, 2.30), hi = step(2.95, p.y) * step(p.y, 3.72); glass = max(lo, hi) * step(abs(p.x), 5.05) * step(0.045, abs(fract(p.x / 1.55 + 0.2) - 0.5) * 1.55 - 0.0); float y = lo > 0.5 ? p.y - 1.35 : p.y - 2.95; float seat = step(y, 0.34) * step(0.30, fract(p.x / 0.78)); g = in_ * (0.62 + 0.75 * smoothstep(0.4, 0.95, y)) * mix(1.0, 0.16, seat); g += vec3(.9, .55, .05) * 0.35 * uLights * step(abs(fract(p.x / 1.55) - 0.5), 0.016); }
        else if (vNl.x > 0.7) { float lo = step(1.05, p.y) * step(p.y, 2.42), hi = step(3.0, p.y) * step(p.y, 3.85); glass = max(lo, hi) * step(abs(p.z), 1.08); g = in_ * (lo > 0.5 ? 0.16 : 0.60); g *= 1.0 - 0.9 * smoothstep(0.30, 0.22, length((p.zy - vec2(0.55, 1.62)) * vec2(1.0, 0.8)));
          if (p.y > 2.52 && p.y < 2.88 && abs(p.z) < 0.95) { vec4 s = texture(uSigns, vec2(0.5 + (0.95 - p.z) / 1.9 * 0.5 * 0.92 + 0.02, (p.y - 2.52) / 0.36 / 16.0)); glass = 1.0; g = s.rgb * s.rgb * 2.2 * uLights + 0.002; } }
        else if (vNl.x < -0.7) { glass = step(3.0, p.y) * step(p.y, 3.75) * step(abs(p.z), 0.95); g = in_ * 0.6; }
        c = mix(c, g + sky * F, glass); }
      outC = vec4(film(haze(c, d) * uFade) + grain(), 1.0); }` });

// ── Halos ── every lamp's glow in the rain, and its long streak in the wet ground: one draw for all of them
//   iPos  east, up, south (from the vehicle's middle if it rides on one) · iInf  size, which vehicle (-1 none), mode, 1 = the streak
//   mode  0 steady · 1 failing · 2 red, 3 green (traffic lights) · 4 slow blink
export const glowMaterial = () => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, ...W },
  vertexShader: /* glsl */`precision highp float; in vec3 position, iPos, iCol; in vec4 iInf; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; uniform vec3 cameraPosition; uniform vec4 uMov[2]; uniform float uTime, uBad; out vec2 vQ; out vec3 vC; out float vR; ${TO}
    void main() { vec3 p = iPos; float k = 1.0; vec3 cam = street(cameraPosition) - vec3(0.0, ${f(DROP)}, 0.0);
      if (iInf.y > -0.5) { vec4 m = uMov[int(iInf.y + 0.5)]; p.x = m.x + p.x * m.z; p.z = -m.y + p.z * m.z; float face = dot(normalize(cam.xz - p.xz), vec2(m.z * sign(iPos.x), 0.0)); k = m.w * smoothstep(-0.05, 0.55, face); }
      if (iInf.z == 1.0) k *= uBad; else if (iInf.z == 4.0) k *= 0.15 + 0.85 * smoothstep(0.4, 0.9, sin(uTime * 2.0 + p.x)); else if (iInf.z > 1.5) { float c = mod(uTime + (p.x > 20.0 ? 0.0 : 13.0), 34.0); k *= iInf.z < 2.5 ? step(20.0, c) * step(c, 32.5) : step(c, 17.0); }
      float d = distance(cam, p), s = iInf.x; vQ = position.xy; vR = iInf.w; vC = iCol * k * exp(-d * 0.0062); mat4 G = viewMatrix * modelMatrix;
      if (vR < 0.5) { vec4 e = G * vec4(p, 1.0); e.xy += position.xy * s; e.z += min(0.4, s * 0.5); gl_Position = projectionMatrix * e; }
      else { float h = max(p.y, 0.05); float up = position.y * (0.5 + h * 0.62), hv = max(h - up, 0.03); vec3 q = vec3(p.x, -h, p.z), g = mix(cam, vec3(p.x, -hv, p.z), cam.y / (cam.y + hv)); float reach = distance(cam, q); vec4 e = G * vec4(q, 1.0); e.x += position.x * (0.16 + s * 0.16); e.y += up; vec4 c = projectionMatrix * (G * vec4(g.x, 0.14, g.z, 1.0)); gl_Position = projectionMatrix * e; gl_Position.z = (c.z / c.w - 0.00004) * gl_Position.w; if (dot(g.xz, g.xz) < 560.0) k = 0.0; vC *= 0.55 * (0.25 + 0.75 * smoothstep(12.0, 60.0, reach)); }
      if (k < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
  fragmentShader: /* glsl */`precision highp float; in vec2 vQ; in vec3 vC; in float vR; out vec4 outC; uniform float uOut, uTime; float hash(float n) { return fract(sin(n * 91.7) * 4375.5); }
    void main() { float r = length(vQ), a; if (vR < 0.5) { a = max(1.0 - r, 0.0); a = a * a * a * 0.62 + exp(-r * r * 70.0) * 1.1; } else { float w = exp(-vQ.x * vQ.x * 7.0), y = 1.0 - abs(vQ.y); float broken = 0.55 + 0.45 * sin(vQ.y * 41.0 + sin(vQ.y * 17.0 + uTime * 1.7) * 2.0); a = max(w - 0.02, 0.0) * smoothstep(0.0, 0.8, y) * broken * 1.0; } outC = vec4(vC * a * uOut, 1.0); }` });

// ── Rain ── thin falling lines round the hall, seen only where a lamp catches them
export const rainMaterial = () => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, ...W },
  vertexShader: /* glsl */`precision highp float; in vec3 position, iPos; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; uniform float uTime; uniform vec3 cameraPosition; out vec3 vC; out float vY; ${TO} ${LAMPLIGHT}
    void main() { float y = 13.0 - mod(iPos.y + uTime * 8.5, 13.0); vec3 p = vec3(iPos.x + (13.0 - y) * 0.10, y, iPos.z); vC = lamplight(p, vec3(0.0, 1.0, 0.0)) * 0.42; vY = position.y; vec4 a = viewMatrix * modelMatrix * vec4(p + vec3(-0.05, 0.5, 0.0) * position.y, 1.0); a.x += position.x * (0.004 + 0.00055 * -a.z); gl_Position = projectionMatrix * a; }`,
  fragmentShader: 'precision highp float; in vec3 vC; in float vY; out vec4 outC; uniform float uOut; void main() { outC = vec4(vC * uOut * vY * (1.0 - vY) * 2.4, 1.0); }' });
