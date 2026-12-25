// ══ THE RAW LOOK ══ (?look=raw)
// The hall as a sun-faded print: warm paper, five worn poster inks printed slightly out of register, sheets pasted over painted walls.
// Inert without the flag. It only swaps materials on the finished hall (`skin.dress`, called once by core.start); the geometry, the mosques,
// the photographs and every control are untouched.
//
//   legible   the room has to read before it feels rough: soft light, dots that only roughen a tone (`toner`), few sheets.
//   colour    each piece, and the wall behind it, has its own ink. An earlier version, black with one neon green, looked like The Matrix.
//
// Letters are single practice letters (tools/look/mashq.html), never words, and stay on the walls: nothing is written on the floor,
// and the floor is opaque here, so nothing written is reflected in it either.
import { U, skin } from './shading.js';
import { DOORS, WALL_AXIS, WALL_DIAG } from './hall.js';
const THREE = window.THREE, Q = new URLSearchParams(location.search);

// brick, teal, mustard, faded rose, washed indigo
const INKS = [0xb5482f, 0x2f7f78, 0xd39a34, 0xc9788a, 0x4a5a8c].map(h => new THREE.Color(h));
const R = {
  uInks:  { value: INKS },
  uMashq: { value: null },
  uPx:    { value: 1 },                       // device pixels per CSS pixel, so the dots keep their size
};

const VERT = /* glsl */`
  vec4 wp4 = modelMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * viewMatrix * wp4;
  vP = wp4.xyz; vN = mat3(modelMatrix) * normal;`;

const PRINT = /* glsl */`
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

// ── Walls, ceiling, plinths ──
const doorY = DOORS[0].height + 1.12, doorX = Math.abs(DOORS[0].x), doorZ = DOORS[0].z;
const hallMat = () => new THREE.ShaderMaterial({
  uniforms: { ...U, ...R }, extensions: { derivatives: true },
  vertexShader: `attribute vec3 aLamp, aGlow; attribute float aKind; varying vec3 vP, vN, vLamp; varying float vKind, vG; varying vec2 vUv2;
    void main() { ${VERT} vLamp = aLamp; vG = dot(aGlow, vec3(0.333)); vKind = aKind; vUv2 = uv; }`,
  fragmentShader: /* glsl */`
    ${PRINT}
    uniform sampler2D uPattern, uMashq; uniform float uBeamI[9];
    varying vec3 vLamp; varying float vKind, vG; varying vec2 vUv2;
    // One layer of pasted sheets. Returns what is printed on it (0 ink … 1 paper), whether it covers here, and which ink.
    vec3 sheets(vec2 q, vec2 cell, float seed, float keep) {
      vec2 g = q / cell; g.x += hash(vec2(floor(g.y), seed)); vec2 id = floor(g); float h = hash(id + seed), h2 = hash(id * 1.7 + seed + 3.1), h3 = hash(id * 2.3 + seed + 9.7);
      if (h > keep) return vec3(0.0);
      vec2 p = (fract(g) - 0.5) * cell - (vec2(h2, h3) - 0.5) * cell * 0.16;
      float a = (h3 - 0.5) * 0.17; p = mat2(cos(a), sin(a), -sin(a), cos(a)) * p;
      vec2 half_ = cell * vec2(0.33 + 0.06 * h2, 0.35 + 0.05 * h3);
      float tear = (vnoise(p * 9.0 + id * 7.0) - 0.5) * 0.10 * step(0.45, h2) + (vnoise(p * 31.0) - 0.5) * 0.018;
      vec2 e = half_ - abs(p); float d = min(e.x, e.y) + min(tear, 0.0);
      if (d < 0.0) return vec3(0.0);
      vec2 s = p / half_.y; float k = h / keep, v;
      if (k < 0.24)      v = 1.0 - texture2D(uMashq, p * 0.42 + h2).r;                                 // letters, white on black
      else if (k < 0.46) v = texture2D(uMashq, p * 0.36 + h3).r;                                       // letters, black on white
      else if (k < 0.60) { v = 1.0 - smoothstep(0.35, 0.6, texture2D(uPattern, p * 0.62).a); }                      // star, black on white
      else if (k < 0.78) v = smoothstep(0.35, 0.6, texture2D(uPattern, p * 0.95 + 0.5).a);             // star, white on black
      else if (k < 0.90) v = 0.5 + 0.5 * s.y + 0.15 * s.x;                                             // a grey wedge, as copiers are tested with
      else               v = 0.97;                                                                     // blank
      v *= smoothstep(0.0, 0.012, d) * 0.55 + 0.45;                                                    // the cut edge catches toner
      if (e.x < 0.045 || e.y < 0.045) v = mix(v, 0.94, step(0.24, k));                                 // unprinted margin
      return vec3(v, 1.0, floor(h2 * 4.99));
    }
    void main() {
      vec3 N = normalize(vN), V = normalize(cameraPosition - vP);
      float rv = revealAt(vP), fog = pow(fogOf(vP), 0.40);
      // which of the eight walls this faces, so prints run flat along it
      float k = floor(atan(N.x, N.z) * 1.2732395 + 0.5) * 0.78539816; vec3 W = vec3(sin(k), 0.0, cos(k));
      bool level = abs(N.y) > 0.7; bool flat_ = dot(N, W) > 0.995;
      vec2 q = level ? vP.xz : vec2(dot(vP.xz, vec2(W.z, -W.x)), vP.y);

      vec3 L = vLamp - vP; float d2 = dot(L, L); L *= inversesqrt(d2 + 1e-4);
      float lit = min(vG * (max(dot(N, L), 0.0) * 0.88 + 0.12) / (0.55 + d2 * 0.085) * 0.75, 0.45) + 0.55 + 0.07 * N.y + 0.06 * dot(N, vec3(0.6, 0.0, 0.8));
      lit *= mix(0.80, 1.0, smoothstep(0.0, 1.6, vP.y)); if (vP.y < 0.2) lit += 0.25 * max(N.y, 0.0);
      lit *= rv;
      lit += orbLight(vP) * (max(dot(N, normalize(uOrbPos - vP)), 0.0) * 0.8 + 0.2) * 0.35;
      lit += uBeamI[0] * max(N.y, 0.10) * smoothstep(3.0, 0.6, length(vP.xz)) * step(vP.y, 1.0) * 1.1 * (1.0 - rv);

      vec3 own = inkOf(k * 1.2732395 + 8.0), c = PAPER * (0.90 + 0.08 * vnoise(q * 1.3));             // this wall's ink, and plain distempered wall
      if (vKind > 2.5 && vKind < 3.5) { c = vec3(1.0, 0.97, 0.90); lit = max(lit, rv); }              // lamps
      else if (vKind > 1.5) {                                                                         // star lattice and carved friezes, printed twice, not quite in register
        vec2 u = vUv2 * (vKind < 2.5 ? 0.5 : 1.0); float eat = vnoise(q * 9.0) * 0.22;
        float s = smoothstep(0.35, 0.60, texture2D(uPattern, u).a - eat);
        if (vKind < 2.5) { float s2 = smoothstep(0.35, 0.60, texture2D(uPattern, u + vec2(0.022, 0.016)).a);
          c = PAPER * mix(vec3(1.0), inkOf(k * 1.2732395 + 10.0), s2 * 0.45) * mix(vec3(1.0), own, s); lit = rv * (0.80 + 0.25 * exp(-vP.y * 0.26)); }
        else c = mix(PAPER * 0.95, own, 0.62 * (1.0 - s));
      } else if (vKind > 0.5) c = INK * 1.6;                                                          // metal
      else if (flat_ && vP.y < 7.9) {
        float edge = 1.55 + (vnoise(q * vec2(5.0, 1.0)) - 0.5) * 0.03;                                // the painted lower wall, scuffed
        if (vP.y < edge) c = mix(own, c, 0.22 + 0.55 * smoothstep(0.62, 0.86, vnoise(q * vec2(2.2, 5.0)) * 0.6 + vnoise(q * 13.0) * 0.4));
        if (vP.y > 0.36 && dot(vP, -W) < (mod(k * 1.2732395 + 8.0, 2.0) < 0.5 ? ${WALL_AXIS.toFixed(2)} : ${WALL_DIAG.toFixed(2)}) + 0.05) {   // on the wall itself, not inside the arches
          vec3 s = sheets(q + vec2(k * 3.0, 0.35), vec2(1.9, 2.5), 1.0 + k, 0.30 * smoothstep(6.4, 3.6, vP.y));
          if (s.y < 0.5) s = sheets(q + vec2(k * 7.0, 0.9), vec2(3.5, 4.1), 4.0 + k, 0.26);
          if (s.y > 0.5) c = mix(mix(inkOf(s.z), PAPER, 0.12), PAPER * 1.03, s.x);
        }
      } else if (flat_ && vP.y > 10.3) c = mix(mix(PAPER, own, 0.34), c, texture2D(uMashq, q * 0.085).r);   // high wall: huge practice letters, a wash of the wall's ink
      if (vP.z > ${(doorZ - 0.4).toFixed(2)} && abs(abs(vP.x) - ${doorX.toFixed(3)}) < 1.75 && abs(vP.y - ${doorY.toFixed(3)}) < 0.34) c = INK;   // a dark label behind each mosque's name

      float drag = vnoise(vec2(q.x * 7.0, q.y * 0.22));                                               // damp and drips
      float tone = clamp(lit * mix(1.0, fog, 0.35), 0.0, 1.0) * (1.0 - smoothstep(0.70, 0.95, drag) * 0.10);
      float p = clamp(toner(q, tone, 0.3) - specks(q, 46.0, 0.003, 0.0) * 0.25 * lit, 0.0, 1.0);
      vec3 col = shade(c, p, rv);
      gl_FragColor = vec4(col, 1.0);
    }`,
});

// ── Floor ── the star pattern far too big, over itself at its proper size
const floorMat = () => new THREE.ShaderMaterial({
  uniforms: { ...U, ...R }, extensions: { derivatives: true },
  vertexShader: `varying vec3 vP, vN; void main() { ${VERT} }`,
  fragmentShader: /* glsl */`
    ${PRINT}
    uniform sampler2D uPattern; uniform vec2 uBeamP[9]; uniform float uBeamI[9];
    void main() {
      vec2 q = vP.xz; float rv = revealAt(vP), fog = pow(fogOf(vP), 0.5);
      float pool = 0.0, near = 1e3;
      for (int i = 0; i < 9; i++) { float d = length(q - uBeamP[i]); near = min(near, d); pool = max(pool, uBeamI[i] * smoothstep(3.3, 1.5, d)); }
      float wear = vnoise(q * 0.9) * 0.6 + vnoise(q * 4.1) * 0.4;
      float big = smoothstep(0.42, 0.52, texture2D(uPattern, q / 13.6 + 0.5).a) * (0.86 - 0.40 * smoothstep(0.5, 0.8, wear));
      float slip = smoothstep(0.42, 0.52, texture2D(uPattern, q / 13.6 + 0.507).a) * 0.55;             // the second ink, a hand's width out of register
      float fine = texture2D(uPattern, q / 1.7 + 0.5).b * smoothstep(1.2, 0.3, (fwidth(q.x) + fwidth(q.y)) * 18.0);
      float ring = smoothstep(0.022 + fwidth(near), 0.022, abs(near - 2.2));
      vec3 c = PAPER * (0.90 + 0.10 * wear) * mix(vec3(1.0), uInks[2], slip * 0.7) * mix(vec3(1.0), uInks[1], big * 0.62);
      c = mix(c, uInks[0], max(fine * 0.55, ring * 0.9));
      float lit = max(0.78 * rv * mix(1.0, fog, 0.4), 0.0) + orbLight(vP) * mix(0.62, 0.22, rv) + pool * mix(0.42, 0.16, rv);
      float p = clamp(toner(q, min(lit, 1.0), 0.3) - specks(q, 40.0, 0.003, 0.0) * 0.25 * lit, 0.0, 1.0);
      vec3 col = shade(c, p, rv);
      gl_FragColor = vec4(col, 1.0);
    }`,
});

// ── The pieces ── folded paper, each in its own ink
const gemMat = (seed, own, other) => new THREE.ShaderMaterial({
  uniforms: { ...U, ...R, uVis: { value: 0 }, uGlow: { value: 1 }, uSeed: { value: seed }, uOwn: { value: own }, uOther: { value: other } },
  extensions: { derivatives: true },
  vertexShader: `varying vec3 vP, vN, vO; void main() { ${VERT} vO = position; }`,
  fragmentShader: /* glsl */`
    ${PRINT}
    uniform float uVis, uGlow, uSeed; uniform vec3 uOwn, uOther; varying vec3 vO;
    void main() {
      vec3 f = normalize(cross(dFdx(vO), dFdy(vO))), N = normalize(vN), V = normalize(cameraPosition - vP);
      float h = hash(floor(f.xy * 3.0 + 0.5) + uSeed), h2 = hash(floor(f.yz * 3.0 + 0.5) + uSeed * 1.7);
      vec3 c = h2 < 0.62 ? uOwn : h < 0.5 ? PAPER : uOther;                                            // folded from its own ink, bare paper and one other
      float tone = clamp(0.72 + 0.30 * N.y + 0.12 * N.x + 0.12 * (uGlow - 0.8), 0.0, 1.0);
      tone = mix(tone, print(gl_FragCoord.xy * 0.01, tone, 0.12), 0.25) * uVis;
      vec3 col = mix(INK, c, tone);
      col = mix(INK, col, smoothstep(0.06, 0.16, abs(dot(N, V))));
      gl_FragColor = vec4(col, 1.0);
    }`,
});
const ringMat = (own) => new THREE.ShaderMaterial({
  uniforms: { uOwn: { value: own }, uVis: { value: 0 } },
  vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform vec3 uOwn; uniform float uVis; void main() { gl_FragColor = vec4(mix(vec3(0.04), uOwn, clamp(uVis, 0.0, 1.0)), 1.0); }',
});

// ── The orb ── a small brick-red sun
const orbMat = () => new THREE.ShaderMaterial({
  uniforms: { ...U, ...R },
  vertexShader: `varying vec3 vP, vN; void main() { ${VERT} }`,
  extensions: { derivatives: true },
  fragmentShader: /* glsl */`
    ${PRINT}
    void main() {
      float f = max(dot(normalize(vN), normalize(cameraPosition - vP)), 0.0);
      float p = mix(f, print(gl_FragCoord.xy * 0.01, f, 0.1), 0.35);
      gl_FragColor = vec4(mix(uInks[0], vec3(1.0, 0.62, 0.30), p), 1.0);
    }`,
});

// ── Light shafts ── a cone of loose dots
const beamMat = () => new THREE.ShaderMaterial({
  uniforms: { ...U, ...R, uI: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.BackSide, extensions: { derivatives: true },
  vertexShader: `varying vec3 vP, vN; varying float vH; void main() { ${VERT} vH = uv.y; }`,
  fragmentShader: /* glsl */`
    ${PRINT}
    uniform float uI; varying float vH;
    void main() {
      vec2 v = normalize(cameraPosition.xz - vP.xz + 1e-5), n = normalize(vN.xz + 1e-5);
      float a = pow(abs(dot(v, n)), 1.6) * (0.25 + 0.75 * vH) * smoothstep(0.0, 0.12, vH) * uI * 1.9 * fogOf(vP);
      float p = print(gl_FragCoord.xy * 0.01, a, 0.35);
      if (p < 0.02) discard;
      gl_FragColor = vec4(vec3(1.0, 0.96, 0.86), p * 0.40);
    }`,
});

function dress({ scene, mirror, hall, floaters, orb }) {
  const tex = new THREE.TextureLoader().load('images/raw/mashq.webp');
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 4; R.uMashq.value = tex;
  const plain = hall.hall.material, printed = hallMat(), paper = 0xf1e4cc;
  scene.traverse(o => { if (o.material === plain) o.material = printed; });
  hall.floor.material.dispose(); hall.floor.material = floorMat();
  hall.hall.onBeforeRender = (r) => { R.uPx.value = r.getPixelRatio(); };
  mirror.visible = false;                                                             // the floor is paper: nothing to reflect, and nothing to draw
  hall.lampMat.color.set(paper);
  floaters.forEach((f, i) => {
    const own = INKS[i % 5], other = INKS[(i + 2) % 5];
    f.mesh.material.dispose(); f.mesh.material = gemMat(i * 3.1 + 1, own, other); f.metal.dispose(); f.metal = f.ring.material = ringMat(own);
    f.beamCone.material.dispose(); f.beamCone.material = beamMat();
    f.aura.material.color.set(0x000000); f.seenHalo.material.blending = THREE.NormalBlending; f.seenHalo.material.color.copy(INKS[0]);
  });
  orb.material.dispose(); orb.material = orbMat();
  scene.traverse(o => { if (o.isPoints) o.material.color.set(paper); });               // dust and the orb's trail
}

if (Q.get('look') === 'raw') { skin.dress = dress; document.documentElement.classList.add('raw'); }
