// ══ AFTER HOURS ══ (?look=hours)
// The hall as a mosque in a converted warehouse, late, after everyone has gone: patterned carpet with taped rows, strip lights, gloss-painted
// walls, a noticeboard, shoes left on the rack, and the street lamps coming orange through the lattices. Inert without the flag.
// It swaps the materials of the hall and floor and adds one merged mesh of things (`props`). The glass pieces and the orb stay as they are:
// they are the only precious things in the room.
import { U, skin } from './shading.js';
import { R, VERT, PRINT, WALLS, loadLook } from './look-kit.js';
import { Merger, mat4 } from './geometry.js';
const THREE = window.THREE;

const H = { uFlick: { value: 1 } };                       // one tube is on its way out
const TUBE_Y = 5.2;

const LIGHT = /* glsl */`
  uniform vec2 uBeamP[9]; uniform float uBeamI[9], uFlick;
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
      vec3 light = strips(vP, N) * 1.60 + vec3(0.085, 0.090, 0.125) * rv + lampOrb(vP, N) * 0.55;
      vec3 c = vec3(0.80, 0.68, 0.48) * (0.80 + 0.28 * grime), glow = vec3(0.0);                      // magnolia, some years ago

      if (vKind > 2.5 && vKind < 3.5) { c = vec3(0.10); }                                             // the old lamps are off
      else if (vKind > 1.5) {
        float s = smoothstep(0.35, 0.60, texture2D(uPattern, vUv2 * (vKind < 2.5 ? 0.5 : 1.0)).a);
        if (vKind < 2.5) { c = vec3(0.10, 0.08, 0.07) * s; glow = SODIUM * (1.0 - s) * (0.20 + 0.80 * exp(-vP.y * 0.30)) * (0.75 + 0.35 * vnoise(q * 0.9)) * rv; }
        else c *= mix(0.66, 1.0, s);
      } else if (vKind > 0.5) c = vec3(0.10, 0.09, 0.09);
      else if (vP.y > 12.4) c = vec3(0.17, 0.16, 0.17);                                                // painted-out warehouse ceiling
      else if (vP.y < 0.2) c = vec3(0.30, 0.27, 0.25) * (0.85 + 0.2 * grime);                          // plinths: scuffed ply
      else if (flat_) {
        float gloss = 1.62, chip = smoothstep(0.60, 0.64, vnoise(q * vec2(2.4, 3.6)) * 0.62 + vnoise(q * 14.0) * 0.38);
        if (vP.y < gloss) {                                                                           // blue gloss to shoulder height, chair-backs and heels worn into it
          c = mix(vec3(0.085, 0.175, 0.255) * (0.85 + 0.3 * grime), vec3(0.42, 0.38, 0.32), chip * 0.8);
          c = mix(c, vec3(0.05, 0.06, 0.08), 0.55 * smoothstep(0.72, 0.86, vnoise(q * vec2(1.3, 24.0))) * smoothstep(0.42, 0.10, abs(vP.y - 0.75)));
          vec3 V = normalize(cameraPosition - vP); light += strips(vP, reflect(-V, N)) * 0.35;
        } else if (vP.y < gloss + 0.05) c = vec3(0.30, 0.07, 0.07);
        float drip = vnoise(vec2(q.x * 6.5, q.y * 0.16)) * 0.7 + vnoise(vec2(q.x * 19.0, q.y * 0.4)) * 0.3; c *= mix(vec3(1.0), vec3(0.74, 0.62, 0.48), smoothstep(0.58, 0.80, drip) * smoothstep(2.4, 7.0, vP.y));   // the roof leaks
        if (vP.y > 1.0 && vP.y < 4.4 && onWall(vP, W, n8)) {
          vec3 before = c;
          paste(q + vec2(k * 5.0, 0.30), vec2(1.15, 1.30), 9.0 + k, 0.46 * smoothstep(4.0, 3.0, vP.y), 0.12, 1.0, c);
          paste(q + vec2(k * 3.0, 0.95), vec2(1.55, 1.75), 2.0 + k, 0.22 * smoothstep(4.0, 3.2, vP.y), 0.25, 1.0, c);
          if (c != before) c *= vec3(0.86, 0.82, 0.74);
        }
      }
      if (doorLabel(vP)) c = vec3(0.025, 0.02, 0.02);
      c *= mix(0.62, 1.0, smoothstep(0.0, 0.5, vP.y + (vP.y < 0.2 ? 1.0 : 0.0)));
      vec3 col = film(c * light * mix(0.55, 1.0, fog) + glow * fog);
      gl_FragColor = vec4(col + (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * 0.022, 1.0);     // a little film grain
    }`,
});

// ── Carpet ── rows of plain niches facing the far wall, the edges of the rows taped straight by hand
const floorMat = () => new THREE.ShaderMaterial({
  uniforms: { ...U, ...R, ...H }, extensions: { derivatives: true },
  vertexShader: `varying vec3 vP, vN; void main() { ${VERT} }`,
  fragmentShader: /* glsl */`
    ${PRINT} ${LIGHT}
    uniform sampler2D uPattern;
    float edge(float d, float w, float aa) { return smoothstep(w + aa, w, d); }
    void main() {
      vec2 q = vP.xz; float rv = revealAt(vP), fog = pow(fogOf(vP), 0.5), px = max(fwidth(q.x), fwidth(q.y));
      const float ROW = 1.30, COL = 0.78;
      vec2 id = floor(q / vec2(COL, ROW)), p = (fract(q / vec2(COL, ROW)) - 0.5) * vec2(COL, ROW); p.y = -p.y;   // +y points at the far wall
      float far = smoothstep(0.035, 0.12, px), aa = px * 0.9 + 0.002;
      // a pointed niche: straight sides, then two arcs
      float w = 0.27, top = p.y - 0.12, body = top < 0.0 ? abs(p.x) - w : length(vec2(abs(p.x) + 0.17, top)) - (w + 0.17);
      float niche = max(body, -(p.y + 0.52));
      vec3 red = vec3(0.200, 0.044, 0.050), deep = vec3(0.105, 0.022, 0.040), cream = vec3(0.50, 0.40, 0.27), blue = vec3(0.060, 0.090, 0.165);
      vec3 c = mix(deep, red, edge(niche, 0.0, aa));
      c = mix(c, cream, max(edge(abs(niche - 0.012), 0.007, aa), edge(abs(niche + 0.045), 0.003, aa)) * 0.85);
      float star = texture2D(uPattern, q / COL * 0.5).a; c = mix(c, blue, smoothstep(0.4, 0.6, star) * step(0.0, niche) * 0.8);
      float band = abs(abs(p.y) - ROW * 0.5); c = mix(c, blue, edge(band, 0.055, aa)); c = mix(c, cream, edge(abs(band - 0.048), 0.006, aa) * 0.8);
      c = mix(c, vec3(0.185, 0.050, 0.060), far);                                                      // far off it is just carpet
      // wear: a path from the doors, and the pile lying different ways
      float path = smoothstep(2.6, 0.4, abs(abs(q.x) - 6.2 * smoothstep(2.0, 18.0, q.y)) + vnoise(q * 1.3) * 0.9) * step(0.0, q.y);
      float pile = vnoise(q * 0.8) * 0.5 + vnoise(q * vec2(3.0, 2.2)) * 0.3 + mix(hash(floor(q * 170.0)), 0.5, smoothstep(0.002, 0.007, px)) * 0.2;
      c = mix(c, vec3(0.27, 0.17, 0.15), path * 0.55) * (0.56 + 0.80 * pile);
      // masking tape: every other row line, not quite straight, lifting in places
      float r2 = abs(fract(q.y / (ROW * 2.0) + 0.25) - 0.5) * ROW * 2.0, wob = (vnoise(vec2(q.x * 0.35, floor(q.y / ROW))) - 0.5) * 0.05;
      float tape = edge(abs(abs(r2) + wob - 0.0), 0.028, aa) * step(0.30, vnoise(vec2(q.x * 0.8, floor(q.y / (ROW * 2.0) + 0.25) * 7.0)));
      float near = 1e3; for (int i = 0; i < 9; i++) near = min(near, length(q - uBeamP[i]));
      tape = max(tape * step(2.3, near), edge(abs(near - 2.2 + (vnoise(q * 1.5) - 0.5) * 0.05), 0.030, aa));   // and a taped ring round each piece
      c = mix(c, vec3(0.62, 0.54, 0.37) * (0.80 + 0.30 * vnoise(q * 8.0)), tape * 0.92);

      vec3 light = strips(vP, vec3(0.0, 1.0, 0.0)) * 1.75 + vec3(0.085, 0.090, 0.125) * rv + lampOrb(vP, vec3(0.0, 1.0, 0.0)) * 1.5;
      float a8 = atan(q.x, q.y) * 1.2732395, r = length(q), da = (a8 - floor(a8 + 0.5)) * 0.78539816, lat = sin(da) * r, dist = (mod(floor(a8 + 0.5) + 8.0, 2.0) < 0.5 ? 21.5 : 26.2) - cos(da) * r;
      float fan = 1.0 + dist * 0.10, beam = smoothstep(1.9, 1.3, abs(lat) / fan) * smoothstep(8.5, 1.0, dist);
      float stars = 1.0 - smoothstep(0.30, 0.65, texture2D(uPattern, vec2(lat / fan, dist * 0.55) * 0.62).a) * smoothstep(9.0, 2.0, dist);
      light += SODIUM * beam * stars * 1.5 * rv;
      vec3 col = film(c * light * mix(0.5, 1.0, fog) * 1.25);
      gl_FragColor = vec4(col + (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * 0.022, 1.0);
    }`,
});

// ── Things left out ── one mesh, colour per part; `aLit` above 0 shines (tubes)
const propMat = () => new THREE.ShaderMaterial({
  uniforms: { ...U, ...R, ...H },
  vertexShader: `attribute vec3 aCol; attribute float aLit; varying vec3 vP, vN, vCol; varying float vLit; void main() { ${VERT} vCol = aCol; vLit = aLit; }`,
  fragmentShader: /* glsl */`
    ${PRINT} ${LIGHT}
    varying vec3 vCol; varying float vLit;
    void main() {
      float rv = revealAt(vP); vec3 N = normalize(vN);
      if (vLit > 0.5) { int i = int(vLit - 0.5); float on = i == 0 ? uBeamI[0] : i == 1 ? uBeamI[1] * uFlick : uBeamI[2]; gl_FragColor = vec4(mix(vec3(0.05), vCol, clamp(on * 1.3, 0.0, 1.0)), 1.0); return; }
      vec3 light = strips(vP, N) * 2.1 + vec3(0.17, 0.17, 0.20) * rv + lampOrb(vP, N) * 0.8;
      gl_FragColor = vec4(film(vCol * light * mix(0.55, 1.0, pow(fogOf(vP), 0.45))), 1.0);
    }`,
});

function props(floaters) {
  const m = new Merger({ aCol: 3, aLit: 1 }), B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const put = (geo, M, x, y, z, col, lit = 0, ry = 0) => m.add(geo, M.clone().multiply(mat4(x, y, z, ry)), { aCol: col, aLit: lit });
  // strip lights: a batten and its tube, on two chains, one over each piece
  floaters.forEach((f, i) => { const M = mat4(f.mesh.position.x, TUBE_Y, f.mesh.position.z);
    put(B(2.6, 0.09, 0.20), M, 0, 0.09, 0, [0.55, 0.54, 0.50]);
    put(B(2.44, 0.05, 0.05), M, 0, 0.0, 0, i === 3 || i === 6 ? [1, 0.90, 0.72] : [0.93, 0.98, 1], i === 0 ? 1 : i === 5 ? 2 : 3);
    for (const e of [-1.1, 1.1]) put(B(0.012, 13 - TUBE_Y, 0.012), M, e, (13 - TUBE_Y) / 2, 0, [0.12, 0.12, 0.12]); });
  // shoe racks in the blind arches either side of the doors, half empty by now
  const LEATHER = [[0.05, 0.04, 0.04], [0.20, 0.10, 0.05], [0.10, 0.06, 0.04], [0.55, 0.54, 0.52], [0.07, 0.10, 0.20], [0.42, 0.08, 0.07], [0.30, 0.22, 0.13]];
  for (const e of [-1, 1]) { const M = mat4(e * 12.44, 0, 21.02, Math.PI), wood = [0.52, 0.36, 0.20];
    for (const x of [-1.35, 0, 1.35]) put(B(0.04, 1.16, 0.36), M, x, 0.58, 0, wood);
    for (let r = 0; r < 4; r++) { put(B(2.74, 0.03, 0.36), M, 0, 0.10 + r * 0.34, 0, wood);
      for (let i = 0; i < 9; i++) { if (rnd() < 0.55 || Math.abs(i - 4) < 0.5) continue; const c = LEATHER[Math.floor(rnd() * LEATHER.length)], x = -1.2 + i * 0.30, turn = (rnd() - 0.5) * 0.3;
        if (r < 3) for (const o of [-0.055, 0.055]) shoe(M, x + o, 0.115 + r * 0.34, 0.02, c, turn); } }
    for (let i = 0; i < 4; i++) { const c = LEATHER[Math.floor(rnd() * LEATHER.length)], x = -1.5 + rnd() * 3, z = 0.42 + rnd() * 0.35, t = (rnd() - 0.5) * 1.6; shoe(M, x, 0, z, c, t); shoe(M, x + 0.12, 0, z + (rnd() - 0.5) * 0.1, c, t + (rnd() - 0.5) * 0.7); } }
  function shoe(M, x, y, z, c, ry) { const S = M.clone().multiply(mat4(x, y, z, ry)), dark = c.map(v => v * 0.45);
    put(B(0.088, 0.022, 0.27), S, 0, 0.011, 0, dark); m.add(new THREE.SphereGeometry(1, 8, 6), S.clone().multiply(mat4(0, 0.035, 0.065, 0, 0.043, 0.040, 0.075)), { aCol: c, aLit: 0 });
    m.add(new THREE.SphereGeometry(1, 8, 6), S.clone().multiply(mat4(0, 0.050, -0.065, 0, 0.040, 0.050, 0.068)), { aCol: c, aLit: 0 }); m.add(new THREE.SphereGeometry(1, 8, 5), S.clone().multiply(mat4(0, 0.088, -0.062, 0, 0.026, 0.015, 0.045)), { aCol: [0.03, 0.025, 0.025], aLit: 0 }); }
  // stacked chairs against the side walls
  const stack = (x, z, ry, n, col) => { const M = mat4(x, 0, z, ry), steel = [0.42, 0.42, 0.44];
    for (const a of [-0.21, 0.21]) for (const b of [-0.19, 0.19]) put(B(0.024, 0.46 + n * 0.09, 0.024), M, a, (0.46 + n * 0.09) / 2, b, steel);
    for (let i = 0; i < n; i++) { const t = (rnd() - 0.5) * 0.05, y = 0.46 + i * 0.09; put(B(0.45, 0.03, 0.42), M, 0, y, 0, col, 0, t); put(B(0.45, 0.30, 0.025), M, 0, y + 0.36, -0.215 - i * 0.004, col, 0, t); } };
  for (const [x, z, ry, n, c] of [[-20.9, 5.4, 1.57, 7, [0.46, 0.13, 0.06]], [-20.9, 6.2, 1.57, 6, [0.46, 0.13, 0.06]], [-20.9, 7.0, 1.62, 3, [0.46, 0.13, 0.06]], [20.9, -5.6, -1.57, 6, [0.09, 0.16, 0.28]], [20.9, -6.4, -1.52, 5, [0.09, 0.16, 0.28]], [5.6, -20.9, 0, 6, [0.46, 0.13, 0.06]], [6.4, -20.9, 0.06, 4, [0.09, 0.16, 0.28]]]) stack(x, z, ry, n, c);
  // folded tables leaning on the wall, a bucket and mop
  for (let i = 0; i < 3; i++) { const M = mat4(-6.2 + i * 0.10, 0, -20.95 + i * 0.09).multiply(new THREE.Matrix4().makeRotationX(-0.12)); put(B(1.8, 0.75, 0.04), M, 0, 0.39, 0, [0.38, 0.35, 0.30]); }
  const K = mat4(-20.6, 0, -6.0, 0.4); m.add(new THREE.CylinderGeometry(0.17, 0.13, 0.30, 14), K.clone().multiply(mat4(0, 0.15, 0)), { aCol: [0.42, 0.07, 0.06], aLit: 0 });
  m.add(new THREE.CylinderGeometry(0.014, 0.014, 1.45, 6), K.clone().multiply(new THREE.Matrix4().makeRotationZ(0.16)).multiply(mat4(0, 0.78, 0)), { aCol: [0.42, 0.30, 0.16], aLit: 0 });
  const g = new THREE.Mesh(m.build(), propMat()); g.frustumCulled = false; g.matrixAutoUpdate = false; return g;
}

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

function dress({ scene, mirror, hall, floaters }) {
  loadLook();
  const plain = hall.hall.material, worn = hallMat(), c = clock(), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  scene.traverse(o => { if (o.material === plain) o.material = worn; });
  hall.floor.material.dispose(); hall.floor.material = floorMat();
  scene.add(props(floaters), c.mesh);
  let next = 0;
  hall.hall.onBeforeRender = () => { const t = U.uTime.value; if (t > next) { next = t + 5; c.draw(); }
    const p = t % 19; H.uFlick.value = still || p > 1.6 ? 0.9 : 0.9 - 0.45 * Math.sin(p / 1.6 * Math.PI) ** 2; };      // a slow sag every so often, never a strobe
  mirror.visible = false;                                                             // carpet doesn't reflect
  hall.lampMat.visible = false;
  floaters.forEach(f => { f.beamCone.material.uniforms.uColor.value.set(0x26292e); });
}

if (new URLSearchParams(location.search).get('look') === 'hours') { skin.dress = dress; document.documentElement.classList.add('hours'); }
