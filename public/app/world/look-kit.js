// ══ LOOK KIT ══ what the alternative looks of the hall share (world/raw.js, world/hours.js): print dots, noise, pasted sheets, textures.
import { DOORS, WALL_AXIS, WALL_DIAG } from './hall.js';
const THREE = window.THREE;

// brick, teal, mustard, faded rose, washed indigo
export const INKS = [0xb5482f, 0x2f7f78, 0xd39a34, 0xc9788a, 0x4a5a8c].map(h => new THREE.Color(h));
export const R = {
  uInks:  { value: INKS },
  uMashq: { value: null },                    // single practice letters, never words (tools/look/mashq.html)
  uNotes: { value: null },                    // eight everyday notices, 4 x 2 (tools/look/notes.html)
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
  uniform sampler2D uPattern, uMashq, uNotes;
  const vec3 CORE = vec3(0.93, 0.90, 0.85), TAPE = vec3(0.80, 0.69, 0.46);
  bool onWall(vec3 p, vec3 W, float k) { return dot(p, -W) < (mod(k + 8.0, 2.0) < 0.5 ? ${WALL_AXIS.toFixed(2)} : ${WALL_DIAG.toFixed(2)}) + 0.05; }   // the wall itself, not inside the arches
  bool doorLabel(vec3 p) { return p.z > ${(DOORS[0].z - 0.4).toFixed(2)} && abs(abs(p.x) - ${Math.abs(DOORS[0].x).toFixed(3)}) < 1.75 && abs(p.y - ${(DOORS[0].height + 1.12).toFixed(3)}) < 0.34; }
  // One layer of pasted sheets over whatever is there: taped at the corners, "rip" of them torn through to the paper's white core.
  // notes 1 = noticeboard sheets, 0 = printed posters
  void paste(vec2 q, vec2 cell, float seed, float keep, float rip, float notes, inout vec3 c) {
    vec2 g = q / cell; g.x += hash(vec2(floor(g.y), seed)); vec2 id = floor(g);
    float h = hash(id + seed); if (h > keep) return;
    float h2 = hash(id * 1.7 + seed + 3.1), h3 = hash(id * 2.3 + seed + 9.7), h4 = hash(id * 3.1 + seed + 5.3);
    vec2 p = (fract(g) - 0.5) * cell - (vec2(h2, h3) - 0.5) * cell * 0.16;
    float a = (h3 - 0.5) * 0.24; p = mat2(cos(a), sin(a), -sin(a), cos(a)) * p;
    vec2 hs = notes > 0.5 ? vec2(0.354, 0.5) * cell.y * (0.66 + 0.16 * h2) : cell * vec2(0.36 + 0.06 * h2, 0.37 + 0.05 * h3);
    vec2 e = hs - abs(p); float d = min(e.x, e.y) + (vnoise(p * 31.0) - 0.5) * 0.012;
    if (d > 0.0) {
      float n = vnoise(p * vec2(1.6, 1.1) + id * 7.0) * 0.72 + vnoise(p * 9.0) * 0.28, torn = h4 < rip ? 0.34 + 0.22 * h2 : -1.0;
      if (n < torn - 0.035) d = -1.0;                                                                // gone: what is underneath shows
      else if (n < torn) c = CORE;
      else {
        float k = h / keep, v; vec3 ink = h4 > 0.68 ? INK * 1.5 : inkOf(floor(h2 * 4.99)), pap = PAPER * 1.03;
        if (notes > 0.5) { vec2 uv = p / hs * 0.5 + 0.5; float nn = floor(k * 7.99); pap = mix(PAPER * 1.03, inkOf(floor(h2 * 4.99)), h3 > 0.45 ? 0.30 : 0.0); ink = INK;
          v = texture2D(uNotes, (vec2(mod(nn, 4.0), 1.0 - floor(nn / 4.0)) + uv) / vec2(4.0, 2.0)).r; }
        else if (k < 0.22) v = 1.0 - texture2D(uMashq, p * 0.30 + h2).r;                               // letters
        else if (k < 0.44) v = texture2D(uMashq, p * 0.24 + h3).r;
        else if (k < 0.60) v = 1.0 - smoothstep(0.35, 0.6, texture2D(uPattern, p * 0.34 + h2).a);      // star, cropped far too close
        else if (k < 0.76) v = smoothstep(0.35, 0.6, texture2D(uPattern, p * 0.80 + 0.5).a);
        else { float t = 0.5 + 0.5 * p.y / hs.y; v = smoothstep(-0.06, 0.06, t * 0.9 - dotAt(p * 9.0)); }   // a blown-up screen of dots
        if (notes < 0.5) v = mix(v, 1.0, 0.75 * smoothstep(0.60, 0.80, vnoise(p * vec2(2.0, 14.0) + id)));   // the ink didn't take everywhere
        c = mix(ink, pap, v) * (1.0 - 0.18 * smoothstep(0.60, 0.62, vnoise(p * 2.3 + id * 3.0)))        // paste and damp
          * (0.80 + 0.20 * smoothstep(0.0, 0.03, d));
      }
    }
    if (h2 > 0.3 && d > -0.5) { vec2 t = abs(p) - hs; t = vec2(t.x + t.y, t.y - t.x) * 0.7071; if (abs(t.x) < 0.045 && abs(t.y) < 0.15) c = mix(c, TAPE, 0.86); }
  }
`;

export function loadLook() {
  const tex = (f, wrap) => { const t = new THREE.TextureLoader().load('images/raw/' + f); t.wrapS = t.wrapT = wrap; t.anisotropy = 4; return t; };
  R.uMashq.value = tex('mashq.webp', THREE.RepeatWrapping); R.uNotes.value = tex('notes.webp', THREE.ClampToEdgeWrapping);
}
