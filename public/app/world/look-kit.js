// ══ LOOK KIT ══ what the alternative looks of the hall share (world/raw.js, world/hours.js): print dots, noise, the worn walls, textures.
import { DOORS, WALL_AXIS, WALL_DIAG } from './hall.js';
const THREE = window.THREE;

// brick, teal, mustard, faded rose, washed indigo
export const INKS = [0xb5482f, 0x2f7f78, 0xd39a34, 0xc9788a, 0x4a5a8c].map(h => new THREE.Color(h));
export const R = {
  uInks:  { value: INKS },
  uMashq: { value: null },                    // single practice letters, never words (tools/look/mashq.html)
  uPx:    { value: 1 },                       // device pixels per CSS pixel, so the dots keep their size
};

export const VERT = /* glsl */`
  vec4 wp4 = modelMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * viewMatrix * wp4;
  vP = wp4.xyz; vN = mat3(modelMatrix) * normal;`;

export const PRINT = /* glsl */`
  uniform float uTime, uOrbI, uReveal, uWave, uFogD, uPx; uniform vec3 uOrbPos, uInks[5];
  varying vec3 vP, vN;
  const vec3 PAPER = vec3(0.945, 0.895, 0.800), INK = vec3(0.115, 0.070, 0.066);
  vec3 inkOf(float h) { int n = int(mod(h, 5.0)); return n == 0 ? uInks[0] : n == 1 ? uInks[1] : n == 2 ? uInks[2] : n == 3 ? uInks[3] : uInks[4]; }
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float dotAt(vec2 p) { p = mat2(0.7986, 0.6018, -0.6018, 0.7986) * p * 6.2831853; return 0.5 + 0.25 * (cos(p.x) + cos(p.y)); }
  // Tone → paper (1) or ink (0). The screen is fixed to the surface, not the glass, and changes scale so its dots stay the same size on screen.
  float print(vec2 q, float tone, float grit) {
    vec2 a = dFdx(q), b = dFdy(q);
    float l = log2(max(sqrt(abs(a.x * b.y - a.y * b.x)), 1e-5) * 5.0 * uPx), c = exp2(floor(l)), f = fract(l);
    float th = mix(dotAt(q / c), dotAt(q / (c * 2.0)), f);
    float gr = mix(vnoise(q / c * 2.3), vnoise(q / c * 1.15), f);
    th = clamp(mix(0.5 + (th - 0.5) * 1.15, gr, grit), 0.12, 0.90);
    return smoothstep(-0.07, 0.07, tone - th);
  }
  // A soft grey roughened by the screen: mostly tone, some dots, fewer the further off it is.
  float toner(vec2 q, float tone, float grit) {
    float k = 0.24 * smoothstep(17.0, 4.0, length(vP - cameraPosition));
    return mix(tone, print(q, tone, grit), k * smoothstep(0.02, 0.16, tone));
  }
  // Shadow is a warmer, deeper version of the colour itself; black only before the lights are up.
  vec3 shade(vec3 c, float p, float rv) { return mix(mix(INK * 0.35, c, p), c * mix(vec3(0.46, 0.33, 0.31), vec3(1.0), p), rv); }
  // Loose toner. Fades with distance: a speck smaller than a pixel only twinkles.
  float specks(vec2 q, float n, float amount, float seed) {
    float s = max(length(dFdx(q)), length(dFdy(q))) * n;
    return step(1.0 - amount * smoothstep(0.75, 0.25, s), hash(floor(q * n) + seed));
  }
  float revealAt(vec3 p) { return uReveal * smoothstep(0.0, 1.2, uWave * 38.0 - length(p.xz)); }
  float fogOf(vec3 p) { float d = length(p - cameraPosition) * uFogD; return exp(-d * d); }
  float orbLight(vec3 p) { float k = max(1.0 - length(uOrbPos - p) / 5.2, 0.0); return k * k * (3.0 - 2.0 * k) * uOrbI * 1.9; }
`;


// ── Walls ── which of the eight walls a fragment faces, and coordinates that run flat along it
export const WALLS = /* glsl */`
  uniform sampler2D uPattern, uMashq;
  // The wall a point belongs to, wherever its own face points (the sides of an arch face along the wall)
  float wallOf(vec3 p) {
    vec2 a = abs(p.xz);
    if (max(a.x, a.y) / ${WALL_AXIS.toFixed(2)} > (a.x + a.y) * 0.70711 / ${WALL_DIAG.toFixed(2)}) return a.y > a.x ? (p.z > 0.0 ? 4.0 : 0.0) : (p.x > 0.0 ? 6.0 : 2.0);
    return p.z > 0.0 ? (p.x > 0.0 ? 5.0 : 3.0) : (p.x > 0.0 ? 7.0 : 1.0);
  }
  // Old wall, aged and not dirty: uneven plaster, hairline cracks, patches painted over in a slightly different batch, the faintest water marks; gloss paint to shoulder height with chair-backs and heels worn into it, one trim line
  const float GLOSS = 1.62;
  vec3 wornWall(vec2 q, vec3 plaster, vec3 gloss, vec3 under, vec3 trim, vec3 stain) {
    float grime = vnoise(q * 0.7) * 0.6 + vnoise(q * 5.0) * 0.4; vec3 c = plaster * (0.86 + 0.16 * grime);
    if (q.y < GLOSS) {
      float chip = smoothstep(0.60, 0.64, vnoise(q * vec2(2.4, 3.6)) * 0.62 + vnoise(q * 14.0) * 0.38);
      c = mix(gloss * (0.85 + 0.3 * grime), under, chip * 0.8);
      c *= 1.0 - 0.45 * smoothstep(0.72, 0.86, vnoise(q * vec2(1.3, 24.0))) * smoothstep(0.42, 0.10, abs(q.y - 0.75));
    } else if (q.y < GLOSS + 0.05) c = trim;
    else {
      vec2 b = q / vec2(2.7, 1.9) + (vnoise(q * 1.6) - 0.5) * 0.10, e = abs(fract(b) - 0.5); float some = hash(floor(b) + 5.0);     // repainted squares, soft at the edge
      c *= 1.0 + (some > 0.66 ? 0.085 : some < 0.14 ? -0.06 : 0.0) * smoothstep(0.47, 0.40, max(e.x, e.y));
      vec2 k = q * vec2(0.95, 0.60) + (vec2(vnoise(q * 3.1), vnoise(q * 3.1 + 9.0)) * 0.24 + vec2(vnoise(q * 11.0), vnoise(q * 11.0 + 4.0)) * 0.07); float ridge = abs(vnoise(k) - 0.5), px = max(fwidth(q.x), fwidth(q.y));
      c *= 1.0 - 0.17 * smoothstep(1.3, 0.3, ridge / max(fwidth(ridge), 1e-4)) * smoothstep(0.60, 0.80, vnoise(q * 0.42 + 21.0)) * smoothstep(0.035, 0.012, px);   // cracks, only where one could be seen
    }
    float drip = vnoise(vec2(q.x * 6.5, q.y * 0.16)) * 0.7 + vnoise(vec2(q.x * 19.0, q.y * 0.4)) * 0.3;
    return c * mix(vec3(1.0), stain, smoothstep(0.60, 0.86, drip) * smoothstep(3.0, 8.5, q.y) * 0.55);
  }
  bool doorLabel(vec3 p) { return p.z > ${(DOORS[0].z - 0.4).toFixed(2)} && abs(abs(p.x) - ${Math.abs(DOORS[0].x).toFixed(3)}) < 1.75 && abs(p.y - ${(DOORS[0].height + 1.12).toFixed(3)}) < 0.34; }
`;

export function loadLook() {
  const t = new THREE.TextureLoader().load('images/raw/mashq.webp'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; R.uMashq.value = t;
}
