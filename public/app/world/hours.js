// ══ AFTER HOURS ══ (?look=hours)
// The hall as a mosque in a converted warehouse, late, in the rain, after everyone has gone: worn carpet, strip lights, gloss-painted walls
// with nothing on them, and the street lamps coming orange through the lattices. Loaded by main.js only when the flag is there.
// This file holds the materials and light; hours-room.js the building and what is in it; hours-sound.js the sound. The glass pieces and the orb stay as they are:
// they are the only precious things in the room.
import { U, skin } from './shading.js';
import { R, VERT, PRINT, WALLS, loadLook } from './look-kit.js';
import { core } from '../core.js';
import { buildRoom, SPOT, TUBE_Y } from './hours-room.js';
import { makeSound } from './hours-sound.js';
const THREE = window.THREE;

const H = { uFlick: { value: 0.9 }, uCar: { value: new THREE.Vector2(0, 0) } };   // one tube is on its way out; a car passing: how bright, and which way it is

const LIGHT = /* glsl */`
  uniform vec2 uBeamP[9]; uniform float uBeamI[9], uFlick; uniform vec2 uCar;
  // Strip lights, one over each piece, lying along x. Some are old and warm; the far corner one is failing.
  vec3 strips(vec3 p, vec3 N) {
    vec3 sum = vec3(0.0);
    for (int i = 0; i < 9; i++) {
      vec3 L = vec3(uBeamP[i].x, ${TUBE_Y.toFixed(1)}, uBeamP[i].y) - p; L.x -= clamp(L.x, -1.2, 1.2) ; float d2 = dot(L, L);
      float k = uBeamI[i] * (max(dot(N, L * inversesqrt(d2 + 1e-4)), 0.0) * 0.88 + 0.12) / (1.0 + d2 * 0.085);
      sum += (i == 3 || i == 6 ? vec3(1.0, 0.84, 0.62) : vec3(0.84, 0.93, 1.0)) * k * (i == 5 ? uFlick : 1.0);
    }
    return sum;
  }
  const vec3 SODIUM = vec3(1.0, 0.50, 0.16);
  vec3 lampOrb(vec3 p, vec3 N) { return vec3(1.0, 0.60, 0.28) * orbLight(p) * (max(dot(N, normalize(uOrbPos - p)), 0.0) * 0.75 + 0.25); }
  vec3 nicheLamp(vec3 p, vec3 N) { vec3 L = vec3(0.0, 3.1, -21.7) - p; float d2 = dot(L, L); return vec3(1.0, 0.70, 0.42) * (max(dot(N, normalize(L)), 0.0) * 0.85 + 0.15) * 2.2 / (1.0 + d2 * 0.30) * smoothstep(9.0, 4.0, length(L)); }   // one bulb left on in the mihrab
  vec3 film(vec3 c) { return 1.0 - exp(-c * 1.55); }
`;

// ── Walls, ceiling, plinths ──
const hallMat = () => new THREE.ShaderMaterial({
  uniforms: { ...U, ...R, ...H }, extensions: { derivatives: true },
  vertexShader: `attribute vec3 aLamp, aGlow; attribute float aKind; varying vec3 vP, vN; varying float vKind; varying vec2 vUv2;
    void main() { ${VERT} vKind = aKind; vUv2 = uv; }`,
  fragmentShader: /* glsl */`
    ${PRINT} ${WALLS} ${LIGHT}
    varying float vKind; varying vec2 vUv2;
    void main() {
      vec3 N = normalize(vN); float rv = revealAt(vP), fog = pow(fogOf(vP), 0.45);
      float n8 = floor(atan(N.x, N.z) * 1.2732395 + 0.5), k = n8 * 0.78539816; vec3 W = vec3(sin(k), 0.0, cos(k));
      bool level = abs(N.y) > 0.7, flat_ = dot(N, W) > 0.995;
      vec2 q = level ? vP.xz : vec2(dot(vP.xz, vec2(W.z, -W.x)), vP.y);
      float grime = vnoise(q * 0.7) * 0.6 + vnoise(q * 5.0) * 0.4;
      vec3 light = strips(vP, N) * 1.60 + vec3(0.085, 0.090, 0.125) * rv + lampOrb(vP, N) * 0.55 + nicheLamp(vP, N) * rv;
      vec3 c = vec3(0.80, 0.68, 0.48) * (0.80 + 0.28 * grime), glow = vec3(0.0);                      // magnolia, some years ago

      if (vKind > 2.5 && vKind < 3.5) { c = vec3(0.10); }                                             // the old lamps are off
      else if (vKind > 1.5) {
        float s = smoothstep(0.35, 0.60, texture2D(uPattern, vUv2 * (vKind < 2.5 ? 0.5 : 1.0)).a);
        if (vKind < 2.5) { c = vec3(0.10, 0.08, 0.07) * s; glow = SODIUM * (1.0 - s) * (0.20 + 0.80 * exp(-vP.y * 0.30)) * (0.75 + 0.35 * vnoise(q * 0.9)) * (0.93 + 0.55 * smoothstep(0.74, 0.92, vnoise(vec2(q.x * 30.0, q.y * 5.0 + uTime * (0.8 + hash(vec2(floor(q.x * 30.0), 1.0)) * 1.6)))) * smoothstep(22.0, 9.0, length(vP - cameraPosition))) * rv;      // rain running down the glass
          float turn = atan(vP.x, vP.z) - uCar.y; glow += vec3(0.95, 0.97, 1.0) * (1.0 - s) * uCar.x * exp(-turn * turn * 9.0) * smoothstep(5.0, 0.5, vP.y) * rv; }
        else c *= mix(0.66, 1.0, s) * (vP.z < -22.0 ? vec3(0.44, 0.70, 0.78) * smoothstep(-0.3, 1.2, vP.y) : vec3(1.0));     // the mihrab is glazed a grey green
      } else if (vKind > 0.5) c = vec3(0.10, 0.09, 0.09);
      else if (vP.y > 12.4) c = vec3(0.17, 0.16, 0.17);                                                // painted-out warehouse ceiling
      else if (vP.y < 0.2) c = vec3(0.30, 0.27, 0.25) * (0.85 + 0.2 * grime);                          // plinths: scuffed ply
      else if (flat_) {
        c = wornWall(q, vec3(0.80, 0.68, 0.48), vec3(0.085, 0.175, 0.255), vec3(0.42, 0.38, 0.32), vec3(0.30, 0.07, 0.07), vec3(0.74, 0.62, 0.48));
        if (vP.y < GLOSS) { vec3 V = normalize(cameraPosition - vP); light += strips(vP, reflect(-V, N)) * 0.35; }
      }
      if (doorLabel(vP)) c = vec3(0.025, 0.02, 0.02);
      c *= mix(0.62, 1.0, smoothstep(0.0, 0.5, vP.y + (vP.y < 0.2 ? 1.0 : 0.0)));
      vec3 col = film(c * light * mix(0.55, 1.0, fog) + glow * fog);
      gl_FragColor = vec4(col + (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * 0.022, 1.0);     // a little film grain
    }`,
});

// ── Carpet ── rows of plain niches facing the mihrab, woven, faded and walked on for years. No tape and no pale outlines: they read as graphics, not carpet
const floorMat = () => new THREE.ShaderMaterial({
  uniforms: { ...U, ...R, ...H }, extensions: { derivatives: true },
  vertexShader: `varying vec3 vP, vN; void main() { ${VERT} }`,
  fragmentShader: /* glsl */`
    ${PRINT} ${LIGHT}
    uniform sampler2D uPattern;
    float edge(float d, float w, float aa) { return smoothstep(w + aa, w, d); }
    float spot(vec2 p, vec2 r) { p /= r; return exp(-dot(p, p)); }
    vec3 carpet(vec2 w, float px) {
      const float ROW = 1.30, COL = 0.78, KNOT = 0.0085;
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
      // the weave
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
      float pile = vnoise(w * 0.8) * 0.45 + vnoise(w * vec2(3.0, 2.2)) * 0.30 + vnoise(w * 17.0) * 0.25; c *= 0.62 + 0.72 * pile;
      vec2 f = fract(w / KNOT) - 0.5; c *= 1.0 + close * ((tuft - 0.5) * 0.42 - dot(f, f) * 0.55 * (1.0 - bald));
      // joins between the rolls, tea spilled once or twice, damp under the leak
      float roll = abs(fract(w.x / 3.9 + 0.31) - 0.5) * 3.9; c *= 1.0 - 0.35 * edge(roll, 0.004, aa) * (1.0 - far);
      float spill = smoothstep(0.80, 0.86, vnoise(w * 0.62 + 31.0) + (vnoise(w * 5.0) - 0.5) * 0.10); c *= mix(vec3(1.0), vec3(0.66, 0.60, 0.56), spill * 0.8);
      float wet = smoothstep(0.95, 0.45, length(w - vec2(${SPOT.bucket.map(v => v.toFixed(1)).join(', ')})) + (vnoise(w * 4.0) - 0.5) * 0.35); return c * (1.0 - 0.50 * wet);
    }
    // Vinyl by the doors, where the shoes come off
    vec3 vinyl(vec2 w, float px) {
      vec2 t = w / 0.5, g = abs(fract(t) - 0.5); float n = hash(floor(t)), fine = smoothstep(0.02, 0.004, px);
      vec3 c = mix(vec3(0.150, 0.150, 0.135), vec3(0.185, 0.175, 0.150), n) * (0.80 + 0.35 * vnoise(w * 1.3)); c *= 1.0 + (hash(floor(w * 140.0)) - 0.5) * 0.30 * fine;
      c *= 1.0 - 0.40 * smoothstep(0.490 - px * 2.0, 0.496, max(g.x, g.y)) * (1.0 - smoothstep(0.03, 0.10, px)); return c * (1.0 - 0.30 * smoothstep(0.55, 0.85, vnoise(w * vec2(2.0, 5.0) + 3.0)));
    }
    void main() {
      vec2 q = vP.xz; float rv = revealAt(vP), fog = pow(fogOf(vP), 0.5), px = max(fwidth(q.x), fwidth(q.y));
      const float SILL = 18.55; vec3 up = vec3(0.0, 1.0, 0.0), c = q.y < SILL ? carpet(q, px) : vinyl(q, px); c = mix(c, vec3(0.10, 0.095, 0.09), smoothstep(0.035 + px, 0.030, abs(q.y - SILL)));
      vec3 light = strips(vP, up) * 1.75 + vec3(0.085, 0.090, 0.125) * rv + lampOrb(vP, up) * 1.5 + nicheLamp(vP, up) * rv * 1.3;
      float ang = atan(q.x, q.y), a8 = ang * 1.2732395, near = floor(a8 + 0.5), r = length(q), da = (a8 - near) * 0.78539816, lat = sin(da) * r, dist = (mod(near + 8.0, 2.0) < 0.5 ? 21.5 : 26.2) - cos(da) * r;
      float open_ = step(abs(near), 3.5), fan = 1.0 + dist * 0.10, beam = smoothstep(1.9, 1.3, abs(lat) / fan) * smoothstep(8.5, 1.0, dist) * open_;     // no street behind the mihrab
      float stars = 1.0 - smoothstep(0.30, 0.65, texture2D(uPattern, vec2(lat / fan, dist * 0.55) * 0.62).a) * smoothstep(9.0, 2.0, dist);
      light += SODIUM * beam * stars * 1.5 * rv;
      // a car going by: its headlights swing the lattice across the floor
      float turn = near * 0.78539816 - uCar.y, sh = lat / fan + turn * 2.2, sweep = uCar.x * exp(-turn * turn * 2.6) * open_;
      if (sweep > 0.01) light += vec3(0.95, 0.97, 1.0) * sweep * smoothstep(1.7, 1.1, abs(sh)) * smoothstep(13.0, 1.0, dist) * (1.0 - 0.9 * smoothstep(0.30, 0.65, texture2D(uPattern, vec2(sh, dist * 0.35) * 0.62).a)) * 1.5 * rv;
      float in_ = 21.5 - q.x, spill = smoothstep(0.85 + in_ * 0.30, 0.45 + in_ * 0.12, abs(q.y - 6.22)) * exp(-in_ * 0.42) * step(0.0, q.x); light += vec3(0.80, 1.0, 0.92) * spill * 1.5 * rv;   // from the wash room door
      vec3 col = film(c * light * mix(0.5, 1.0, fog) * 1.35);
      gl_FragColor = vec4(col + (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * 0.022, 1.0);
    }`,
});

// ── Everything in the room ── one material. Colour per part; `aLit` says what it is made of (see add() in hours-room.js)
const propMat = () => new THREE.ShaderMaterial({
  uniforms: { ...U, ...R, ...H }, extensions: { derivatives: true },
  vertexShader: `attribute vec3 aCol; attribute float aLit; uniform float uTime; varying vec3 vP, vN, vCol; varying float vLit; void main() {
    vec3 pos = position; if (aLit < -2.5) pos.x += (sin(uTime * 0.55 + pos.z * 1.7) + 0.5 * sin(uTime * 0.9 + pos.z * 4.0)) * 0.022 * (2.9 - pos.y);   // the curtain, in a draught
    ${VERT.replace('vec4(position', 'vec4(pos')} vCol = aCol; vLit = aLit; }`,
  fragmentShader: /* glsl */`
    ${PRINT.replace('uniform float uTime,', 'uniform float uTime; uniform float')} ${LIGHT}
    varying vec3 vCol; varying float vLit;
    void main() {
      float rv = revealAt(vP), fog = pow(fogOf(vP), 0.45); vec3 N = normalize(vN), c = vCol, light;
      if (vLit > 3.5) { gl_FragColor = vec4(vCol * mix(0.06, 1.0, rv), 1.0); return; }
      if (vLit > 0.5) { int i = int(vLit - 0.5); float on = i == 0 ? uBeamI[0] : i == 1 ? uBeamI[1] * uFlick : uBeamI[2]; gl_FragColor = vec4(mix(vec3(0.05), vCol, clamp(on * 1.3, 0.0, 1.0)), 1.0); return; }
      vec3 V = normalize(cameraPosition - vP), Rf = reflect(-V, N); float gloss = vLit > -1.5 ? -vLit : 0.0;
      if (vP.x > 21.84 && vP.y < 2.8) {                                                              // the wash room has its own light
        vec3 L = vec3(23.7, 2.62, 6.22) - vP; L.z -= clamp(L.z, -0.6, 0.6); float d2 = dot(L, L), nl = max(dot(N, normalize(L)), 0.0);
        if (vLit < -1.5) { vec2 q = abs(N.y) > 0.7 ? vP.xz : vec2(abs(N.x) > 0.7 ? vP.z : vP.x, vP.y); float w = abs(N.y) > 0.7 ? 0.20 : 0.15, px = max(fwidth(q.x), fwidth(q.y)) / w; vec2 g = abs(fract(q / w) - 0.5);
          c *= 0.90 + 0.16 * hash(floor(q / w)); c = mix(c, c * 0.66, smoothstep(0.462 - px, 0.475, max(g.x, g.y)) * smoothstep(0.7, 0.2, px)); c *= 1.0 - 0.35 * smoothstep(0.55, 0.0, vP.y) * vnoise(q * 6.0) * step(abs(N.y), 0.7); gloss = 0.5; }
        light = vec3(0.86, 1.0, 0.93) * ((nl * 0.85 + 0.22) * 2.5 / (1.0 + d2 * 0.22) + 0.10 + gloss * 0.9 * pow(max(dot(Rf, normalize(L)), 0.0), 24.0)) * mix(0.10, 1.0, rv);
      } else {
        light = strips(vP, N) * 2.1 + vec3(0.17, 0.17, 0.20) * rv + lampOrb(vP, N) * 0.8 + nicheLamp(vP, N) * rv;
        if (gloss > 0.0) { vec3 hi = strips(vP, Rf); c += hi * hi * 0.14 * gloss; }
        light *= mix(0.55, 1.0, smoothstep(0.0, 0.35, vP.y + max(N.y, 0.0)));
      }
      gl_FragColor = vec4(film(c * light * mix(0.55, 1.0, fog)), 1.0);
    }`,
});

// ── The red digital clock every mosque has ── showing the visitor's own time
function clock() {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 192; const x = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv), SEG = ['1110111', '0010010', '1011101', '1011011', '0111010', '1101011', '1101111', '1010010', '1111111', '1111011'];
  let shown = '';
  const seg = (ox, w, h, on) => { const t = 15; x.fillStyle = on ? '#ff3a22' : '#240806'; x.fillRect(ox, w, h[0] || t, h[1] || t); };
  const draw = () => { const d = new Date(), s = String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0'); if (s === shown) return; shown = s;
    x.fillStyle = '#0b0606'; x.fillRect(0, 0, 512, 192); [...s].forEach((c, i) => { const o = 42 + i * 106 + (i > 1 ? 24 : 0), b = SEG[+c];
      [[o + 12, 24, [50, 0]], [o, 36, [0, 50]], [o + 60, 36, [0, 50]], [o + 12, 86, [50, 0]], [o, 98, [0, 50]], [o + 60, 98, [0, 50]], [o + 12, 148, [50, 0]]].forEach(([a, y, h], j) => seg(a, y, h, b[j] === '1')); });
    x.fillStyle = '#ff3a22'; x.fillRect(249, 62, 14, 14); x.fillRect(249, 112, 14, 14); tex.needsUpdate = true; };
  draw();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.64), new THREE.ShaderMaterial({ uniforms: { t: { value: tex }, uReveal: U.uReveal }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 vUv; uniform sampler2D t; uniform float uReveal; void main() { gl_FragColor = vec4(texture2D(t, vUv).rgb * (0.05 + 0.95 * uReveal), 1.0); }' }));
  mesh.position.set(0, 7.35, 21.36); mesh.rotation.y = Math.PI; return { mesh, draw };
}

const QS = new URLSearchParams(location.search);
function dress({ scene, mirror, hall, floaters }) {
  loadLook();
  const plain = hall.hall.material, worn = hallMat(), c = clock(), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  scene.traverse(o => { if (o.material === plain) o.material = worn; });
  hall.floor.material.dispose(); hall.floor.material = floorMat();
  const room = buildRoom({ floaters, hall, isMobile: core.isMobile, propMat, wallMat: worn }), sound = QS.has('tour') ? null : makeSound();
  scene.add(...room.objects, c.mesh); window.__hours = { sound, uniforms: H };
  let next = 0, last = 0;
  hall.hall.onBeforeRender = () => { const t = U.uTime.value; if (t > next) { next = t + 5; c.draw(); }
    const p = t % 19; H.uFlick.value = still || p > 1.6 ? 0.9 : 0.9 - 0.45 * Math.sin(p / 1.6 * Math.PI) ** 2;         // a slow sag every so often, never a strobe
    const u = (t % 37 - 12) / 5.5; H.uCar.value.set(still || u < 0 || u > 1 ? 0 : Math.sin(u * Math.PI) ** 1.5, -2.9 + u * 2.9);   // every so often a car goes by on the left
    room.update(t, Math.min(0.1, t - last), still, () => sound?.drip()); last = t; sound?.update(t, core.getYaw(), H.uFlick.value, H.uCar.value); };
  skin.roam = true;                                                                   // the walls have things on them here: let people come up to them
  mirror.visible = false;                                                             // carpet doesn't reflect
  hall.lampMat.visible = false;
  floaters.forEach(f => { f.beamCone.material.uniforms.uColor.value.set(0x26292e); });
}

skin.dress = dress; document.documentElement.classList.add('hours');
