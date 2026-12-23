// ══ CAROUSELS ══ — the hall's photo carousel, rebuilt in stone: walk up to a floating star, open it, and frames of carved
// sandstone and marble come out to circle the visitor. Give a place `birds` and it stands in a flock of pigeons, which takes
// off and wheels round the frames; leave them out and the frames simply gather. A mosque can have any number of places.
// Only one is ever open, so they all share one set of frames, which is dressed for whichever place is opened.
import { S, stoneMaterial } from './stone.js';
import { BAKE_MAX, LIGHT } from './light.js';
import { makeShade, outdoors } from './moving-shade.js';
import { makeFlock } from './pigeons.js';
import { LIT } from './pigeon-model.js';
import { makeMarker } from './marker.js';
const THREE = window.THREE, TAU = Math.PI * 2, { sin, cos, min, max, abs, hypot, exp, PI } = Math, clamp = (v, a, b) => max(a, min(b, v)), ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// How the frames move at a place. Outdoors: the hall's height and pace, but wider, so the trailing camera (4.6 m) rides inside.
//   r, y      radius, and height over the floor      size   of the frames       from   seconds before the first one shows
//   roam      how far off the middle the circle may be centred on the visitor   leave  how far they can walk from its centre before it closes
//   close     0..0.5: bring the camera this much of the way in to the visitor, where walls leave no room for a wide circle
const ORBIT = { r: 6.2, y: 2.05, size: 1, from: 2.0, roam: Infinity, leave: 3.4, close: 0 }, SPIN = 0.04;
const BOX = [2.9, 2.16], BORDER = 0.205;                        // the largest picture, and the moulding round it
const IN_DUR = 1.15, IN_GAP = 0.09, OUT_DUR = 0.75, FOCUS_DUR = 0.62, FOCUS_D = 2.6, LOAD = 24, DROP = 34;
const M = { SAND: 1, MARB: 3, INLAY: 4, RELIEF: 15 };          // finishes, by the ids in tools/mosques/kit.mjs

// ── One frame ── local metres, picture facing +z. aK: finish, tint, occlusion, star lattice (0 none)
function frameGeometry(w, h, { photo, cell }) {
  const P = [], N = [], U = [], G = [], K = [], I = [], a = w / 2, b = h / 2;
  const tri = (p, n, uv, k, g = p.map(q => [q[0], q[1]])) => { const o = P.length / 3; p.forEach((q, i) => { P.push(...q); N.push(...(Array.isArray(n[0]) ? n[i] : n)); U.push(...(uv ? uv[i] : g[i])); G.push(...g[i]); K.push(...k); }); for (let i = 1; i < p.length - 1; i++) I.push(o, o + i, o + i + 1); };
  const quad = (p, uv, k, g) => { const u = p[1].map((v, i) => v - p[0][i]), v = p[3].map((q, i) => q - p[0][i]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = hypot(...n) || 1; tri(p, n.map(q => q / l), uv, k, g); };
  const corner = (o) => [[-a - o, -b - o], [a + o, -b - o], [a + o, b + o], [-a - o, b + o]];
  // Mitred moulding: a profile of [outward, forward] carried round the opening, one finish per run
  const run = (prof, mat, tint, occ = () => 1) => { for (let s = 0; s < prof.length - 1; s++) { const [o0, z0] = prof[s], [o1, z1] = prof[s + 1], A = corner(o0), B = corner(o1), l = hypot(o1 - o0, z1 - z0);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, L = hypot(A[j][0] - A[i][0], A[j][1] - A[i][1]); quad([[...B[i], z1], [...B[j], z1], [...A[j], z0], [...A[i], z0]], null, [mat, tint + 0.12 * ((i * 7 + 3) % 4) / 4, occ(s), 0], [[0, s * 0.3], [L, s * 0.3], [L, s * 0.3 + l], [0, s * 0.3 + l]].map(q => [q[0] + i * 3.7, q[1]])); } } };
  run([[0, -0.030], [0, 0.010], [0.005, 0.017], [0.026, 0.017], [0.031, 0.011]], M.MARB, 0.5, (s) => s ? 1 : 0.75);
  run([[0.031, 0.011], [0.036, -0.004], [0.044, -0.004], [0.050, 0.012]], M.SAND, 0.25, () => 0.55);
  run([[0.142, 0.012], [0.148, 0.000], [0.155, 0.000]], M.SAND, 0.25, () => 0.6);
  run([[0.155, 0.000], [0.158, 0.014], [0.165, 0.025], [0.176, 0.031], [0.187, 0.029], [0.197, 0.020], [0.203, 0.006], [BORDER, -0.012], [BORDER, -0.062], [0.196, -0.072]], M.SAND, 0.55);
  // the band between them, marble let into red stone: the façade's ogee net, with a star at each corner
  { const o0 = 0.050, o1 = 0.142, t = o1 - o0, [u0, v0, du, dv] = cell.net, st = cell.star; for (let i = 0; i < 4; i++) { const v = i % 2, L = v ? h : w, H = v ? w : h, m = max(1, Math.round((L + 2 * o0) / (t * 2))), c = [[-1, 0], [0, -1]], R = i * PI / 2, rot = ([x, y]) => [x * cos(R) - y * sin(R), x * sin(R) + y * cos(R)], half = L / 2 + o0, y0 = -H / 2 - o1, y1 = -H / 2 - o0;
      const q = [[-half, y0], [half, y0], [half, y1], [-half, y1]].map(rot); quad(q.map(p => [...p, 0.012]), [[u0, v0], [u0 + du * m, v0], [u0 + du * m, v0 + dv * 0.5], [u0, v0 + dv * 0.5]], [M.INLAY, 0.42, 1, 0]);
      const e = [[half, y0], [half + t, y0], [half + t, y1], [half, y1]].map(rot); quad(e.map(p => [...p, 0.012]), [[st[0], st[1]], [st[0] + st[2], st[1]], [st[0] + st[2], st[1] + st[3]], [st[0], st[1] + st[3]]], [M.INLAY, 0.62, 1, 0]); } }
  // the back is dressed too: a chamfered panel with the mosque's rosette in low relief
  { const z = -0.072, B = corner(0.196), p = corner(0.10), d = corner(0.086); const back = (q, zz, k, uv, g) => quad([...q].reverse().map(c => [...c, zz]), uv && [...uv].reverse(), k, g); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad([[...B[j], z], [...B[i], z], [...p[i], z], [...p[j], z]], null, [M.SAND, 0.45, 1, 0]); quad([[...p[j], z], [...p[i], z], [...d[i], z + 0.014], [...d[j], z + 0.014]], null, [M.SAND, 0.4, 0.8, 0]); }
    back(d, z + 0.014, [M.SAND, 0.62, 0.94, 0]); const r = min(w, h) * 0.27, c = cell.rose; back([[-r, -r], [r, -r], [r, r], [-r, r]], z + 0.0125, [M.INLAY, 0.62, 0.96, 0], [[c[0], c[1]], [c[0] + c[2], c[1]], [c[0] + c[2], c[1] + c[3]], [c[0], c[1] + c[3]]]); }
  if (!photo) {                                                 // an empty frame is a finished thing: a blind cusped niche in pale marble, starred within
    const aw = w * (w > h ? 0.40 : 0.375), y0 = -b + h * 0.085, sp = -b + h * (w > h ? 0.40 : 0.50), top = b - h * 0.095, n = 5, half = [[aw, y0], [aw, sp]], base = (t) => { const q = t * PI / 2; return [aw * cos(q) ** 0.92, sp + (top - sp) * (0.86 * sin(q) + 0.14 * t ** 3)]; };
    for (let f = 0; f < n; f++) { const p = base(f / n), q = base((f + 1) / n), dx = q[0] - p[0], dy = q[1] - p[1], sag = f === n - 1 ? 0.10 : 0.24, seg = 7; for (let i = 1; i <= seg; i++) { const t = i / seg, k = 4 * t * (1 - t) * sag; half.push([max(0, p[0] + dx * t + dy * k), p[1] + dy * t - dx * k]); } }
    const o = [...half, ...half.slice(0, -1).reverse().map(([x, y]) => [-x, y])], Z = -0.014, D = 0.030, V = (q) => q.map(p => new THREE.Vector2(...p)), outer = V(corner(0.001)), hole = V(o).reverse(), all = [...outer, ...hole]; if (!THREE.ShapeUtils.isClockWise(hole)) hole.reverse();
    all.length = 0; all.push(...outer, ...hole); for (const f of THREE.ShapeUtils.triangulateShape(outer, [hole])) tri(f.map(i => [all[i].x, all[i].y, Z]), [0, 0, 1], null, [M.MARB, 0.62, 1, 0]);
    const inset = (d) => o.map((p, i) => { const q = o[(i - 1 + o.length) % o.length], r = o[(i + 1) % o.length], x = r[0] - q[0], y = r[1] - q[1], l = hypot(x, y) || 1; return [p[0] - y / l * d, p[1] + x / l * d]; }), lip = inset(0.007), deep = inset(0.012);
    for (let i = 0; i < o.length; i++) { const j = (i + 1) % o.length, k = [M.MARB, 0.62, 1, 0]; quad([[...o[i], Z], [...o[j], Z], [...lip[j], Z - 0.006], [...lip[i], Z - 0.006]], null, k); quad([[...lip[i], Z - 0.006], [...lip[j], Z - 0.006], [...deep[j], Z - D], [...deep[i], Z - D]], null, [M.MARB, 0.5, 0.72, 0]); }
    const d = V(deep); for (const f of THREE.ShapeUtils.triangulateShape(d, [])) tri(f.map(i => [d[i].x, d[i].y, Z - D]), [0, 0, 1], null, [M.MARB, 0.40, 0.90, 1]);
    const r = min(w, h) * 0.066, c = cell.rose; for (const e of [-1, 1]) { const x = e * (a - r - w * 0.040), y = b - r - h * 0.050; const m = 28, at = (i, q) => { const a = i / m * TAU; return [x + cos(a) * r * q, y + sin(a) * r * q]; }, uvOf = ([X, Y]) => [c[0] + c[2] * (0.5 + (X - x) / r * 0.5), c[1] + c[3] * (0.5 + (Y - y) / r * 0.5)], rim = Array.from({ length: m }, (_, i) => at(i, 0.97)); tri(rim.map(p => [...p, Z + 0.0015]), [0, 0, 1], rim.map(uvOf), [M.RELIEF, 0.80, 1, 0]);
      for (let i = 0; i < m; i++) for (const [q0, z0, q1, z1] of [[1.12, 0, 1.08, 0.005], [1.08, 0.005, 1.02, 0.005], [1.02, 0.005, 0.97, 0.0015]]) quad([[...at(i, q0), Z + z0], [...at(i + 1, q0), Z + z0], [...at(i + 1, q1), Z + z1], [...at(i, q1), Z + z1]], null, [M.MARB, 0.62, 0.95, 0]); }
  }
  const g = new THREE.BufferGeometry(), F = (q, n2) => new THREE.Float32BufferAttribute(q, n2); g.setAttribute('position', F(P, 3)); g.setAttribute('normal', F(N, 3)); g.setAttribute('uv', F(U, 2)); g.setAttribute('aG', F(G, 2)); g.setAttribute('aK', F(K, 4)); g.setIndex(I); g.computeBoundingSphere(); return g;
}

// ── Finish ── the mosque's own stone shader, taught to move: light is worked out for where the frame faces, not baked
function frameMaterial(uniforms, surf, lite) {
  const m = stoneMaterial({ lite, taps: 1, surf }), swap = (a, b) => { if (!m.fragmentShader.includes(a)) console.warn('[bird-carousel] stone.js has changed; not found:', a); m.fragmentShader = m.fragmentShader.replace(a, () => b); };
  m.uniforms = uniforms; m.side = THREE.FrontSide;
  m.vertexShader = `precision highp float; precision highp int; in vec3 position, normal; in vec2 uv, aG; in vec4 aK; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; uniform vec3 uEup, uEside, uEdown, uKey; uniform vec2 uLean; uniform float uOpen;
    out vec3 vP, vN, vD, vE; out vec2 vUv, vG; out float vA, vL; flat out float vM, vT;
    void main() { vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; vN = normalize(mat3(modelMatrix) * normal); vec3 side = uEside * (1.0 + dot(vN.xz, uLean)), E = (vN.y > 0.0 ? mix(side, uEup, vN.y) : mix(side, uEdown, -vN.y)) * aK.z; vE = pow(E / ${BAKE_MAX.toFixed(2)}, vec3(1.0 / 3.0)); vD = normalize(vec3(0.0, 0.7, 0.0) + uKey * 0.5 + vN * 0.4); vA = aK.z * uOpen; vUv = uv; vG = aG; vM = aK.x; vT = aK.y; vL = aK.w; gl_Position = projectionMatrix * viewMatrix * p; }`;
  const lit = LIT(lite ? 1 : 4).replace(/precision highp sampler2DShadow;|uniform sampler2DShadow uShadow, uFlock; uniform mat4 uShadowM, uFlockM;/g, '').replace(/float gateAt[^\n]*\n/, '');
  swap('in vec2 vUv;', `in vec2 vUv, vG; in float vL; uniform float uShow, uLamp; uniform sampler2DShadow uFlock; uniform mat4 uFlockM; ${lit}
    float star(vec2 p) { vec2 q = abs(fract(p) - 0.5); return min(max(q.x, q.y), (q.x + q.y) * 0.70710678) - 0.35355; }                                    // eight-point stars, tip to tip
 `);
  swap('void main() {\n    vec3 Ng', 'void main() {\n    if (thin(uShow * smoothstep(0.7, 1.7, length(cameraPosition - vP)))) discard;\n    vec3 Ng');
  swap('atlas ? (abs(Ng.y) > 0.72 ? vP.xz : vec2(dot(vP, T), vP.y)) : u', 'atlas ? vG : u');
  swap('vec3 N = normalize(Ng - (T', `if (vL > 1.5) emit += vec3(1.0, 0.47, 0.15) * uLamp; else if (vL > 0.5) { vec2 s = vG / 0.215; float aa = length(fwidth(s)), w = 0.020, d = star(s), l = abs(d), r = abs(d + 0.085); float k = max(line(l, w, aa), 0.55 * line(r, 0.008, aa)); alb *= 1.0 - 0.13 * k; alb *= 1.0 - 0.035 * step(d, 0.0);
      ${lite ? '' : 'vec2 e = vec2(0.004, 0.0); float h0 = smoothstep(w * 1.7, w * 0.5, l); bump += vec2(smoothstep(w * 1.7, w * 0.5, abs(star(s + e))) - h0, smoothstep(w * 1.7, w * 0.5, abs(star(s + e.yx))) - h0) * 0.85 / (1.0 + 60.0 * aa);'} }
    vec3 N = normalize(Ng - (T`);
  swap('shadowAt(vP, Ng) : 0.0;', 'shadowAt(vP, Ng) * flockAt(vP + Ng * 0.03, Ng) : 0.0;');
  m.fragmentShader = m.fragmentShader.replace(/smoothstep\(0\.30, 0\.85, vA\)/g, '0.12');                          // no rain-runs on something that has hung here a minute
  return m;
}
const photoMaterial = (uniforms) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms,
  vertexShader: 'precision highp float; in vec3 position; in vec2 uv; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; out vec2 vUv; out vec3 vP, vN; void main() { vUv = uv; vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; vN = normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0)); gl_Position = projectionMatrix * viewMatrix * p; }',
  fragmentShader: `precision highp float; precision highp int; uniform vec4 uOrb; uniform vec3 SUN_DIR; uniform float uFade; ${LIT(1)} in vec2 vUv; in vec3 vP, vN; uniform vec3 cameraPosition; uniform sampler2D tPhoto; uniform float uShow, uNear, uHas; out vec4 c;
    void main() { if (thin(uShow * smoothstep(0.7, 1.7, length(cameraPosition - vP)))) discard; float s = smoothstep(-0.1, 0.5, dot(vN, SUN_DIR)) * gateAt(vP) * flockAt(vP, vN); vec3 a = mix(vec3(0.80, 0.77, 0.72), texture(tPhoto, vUv).rgb, uHas); c = vec4(a * mix(mix(0.80, 1.0, s), 1.0, uNear) * uFade, 1.0); }` });   // up close a photograph shows its own colours, nothing else

const STYLE = `.bc-pill { position: fixed; z-index: 24; transform: translate(-50%, -50%); padding: 8px 15px; border-radius: 22px; font-size: 13px; letter-spacing: 0.04em; white-space: nowrap; pointer-events: none; color: rgba(255,235,205,0.95); background: rgba(12,7,4,0.66); border: 1px solid rgba(255,235,210,0.24); opacity: 0; transition: opacity 0.35s ease; }
  .bc-pill.on { opacity: 1; } .bc-pill kbd { font: inherit; padding: 1px 6px; border: 1px solid rgba(255,235,210,0.3); border-radius: 4px; }
  .bc-words { position: fixed; z-index: 24; left: 50%; top: 18px; transform: translateX(-50%); max-width: 52vw; padding: 7px 18px; border-radius: 16px; background: rgba(12,7,4,0.62); text-align: center; pointer-events: none; color: rgba(255,240,218,0.96); text-shadow: 0 1px 8px rgba(0,0,0,0.75); opacity: 0; transition: opacity 0.4s ease; } .bc-words.on { opacity: 1; } .bc-words b { display: block; font-weight: 400; font-size: 17px; letter-spacing: 0.04em; } .bc-words span { font-size: 13px; opacity: 0.82; } @media (max-width: 700px) { .bc-words { top: auto; bottom: 150px; max-width: 84vw; } .in-world #exhibit-guide { top: 62px; } }`;

// Soft dark on the floor under whatever hovers where no sun casts a shadow: [x, z, yaw, strength], [half-sizes]
function floorShade({ scene, owned, hideInMirror }, n, y) {
  const g = new THREE.InstancedBufferGeometry(), a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), b = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2); a.setUsage(THREE.DynamicDrawUsage); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); g.setIndex([0, 2, 1, 0, 3, 2]); g.setAttribute('iA', a); g.setAttribute('iB', b); g.instanceCount = n;
  const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -3, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcAlphaFactor, uniforms: { uY: { value: y + 0.006 } },
    vertexShader: 'precision highp float; in vec3 position; in vec4 iA; in vec2 iB; uniform float uY; uniform mat4 viewMatrix, projectionMatrix; out vec2 vQ; out float vK; void main() { float s = sin(iA.z), c = cos(iA.z); vec2 q = position.xz * iB; vQ = position.xz; vK = iA.w; gl_Position = vK > 0.0 ? projectionMatrix * viewMatrix * vec4(iA.x + c * q.x + s * q.y, uY, iA.y + c * q.y - s * q.x, 1.0) : vec4(2.0, 2.0, 2.0, 1.0); }',
    fragmentShader: 'precision highp float; in vec2 vQ; in float vK; out vec4 c; void main() { vec2 q = max(1.0 - vQ * vQ, 0.0); float d = q.x * q.y; c = vec4(0.0, 0.0, 0.0, 1.0 - vK * d * d); }' });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 2; scene.add(mesh); hideInMirror.push(mesh); owned.push(g, m);
  return { put(i, x, z, yaw, k, hx, hz) { a.setXYZW(i, x, z, yaw, k); b.setXY(i, hx, hz); a.needsUpdate = b.needsUpdate = true; } };
}

//   atlas { net, star, rose }  cells of the ornament atlas, [u, v, width, height]
//   places [{ name, at: { x, y = 0, z }, photos, r, label, orbit, star, birds, light }]
//     photos  one entry a frame, see jama-masjid-photos.js      r   how near the prompt appears       orbit  whatever differs from ORBIT
//     star    { size, glow }         birds  makeFlock's options, or nothing          light  as makeShade takes it; left out, the open sky and sun
//             light.steady: indoors the eye closes down on turning to the daylight, which would leave the frames as silhouettes. Their light rises to match, so they look this bright whichever way one faces
export async function makeCarousels(kit, { site, surf, atlas, places: list }) {
  const { scene, owned, lite, hideInMirror } = kit, kept = new Map(), share = (k, make) => { if (!kept.has(k)) kept.set(k, make()); return kept.get(k); }, all = { ...kit, site, share };
  // The hall's runtime: input, the shared buttons and hints, photo loading. Absent in the dev viewer, which only looks.
  const core = document.getElementById('world-veil') ? (await import('../core.js')).core : null, $ = (id) => document.getElementById(id), touch = lite || window.matchMedia('(pointer: coarse)').matches;
  const style = document.createElement('style'), pill = document.createElement('div'), words = document.createElement('div'); style.textContent = STYLE; pill.className = 'bc-pill'; words.className = 'bc-words'; if (core) document.body.append(style, pill, words); owned.push({ dispose() { style.remove(); pill.remove(); words.remove(); } });
  pill.innerHTML = touch ? 'tap to focus' : 'click to focus &nbsp;·&nbsp; <kbd>Space</kbd>';
  const blank = new THREE.DataTexture(new Uint8Array([204, 196, 184, 255]), 1, 1); blank.needsUpdate = true; owned.push(blank);
  let gone = false; owned.push({ dispose() { gone = true; } });

  // ── Places ──
  const places = list.map((q) => {
    const at = { y: 0, ...q.at }, flock = q.birds ? makeFlock(all, { ...q.birds, at }) : null, shade = flock ? flock.shade : makeShade({ ...kit, S }, q.light || outdoors(LIGHT[site]), q.light ? 0 : lite ? 1024 : 2048);
    return { name: q.name, light: q.light, at, flock, shade, photos: q.photos, orbit: { ...ORBIT, ...q.orbit }, label: q.label || 'open the exhibition', r: q.r || 3.8, floor: q.light ? floorShade(kit, q.photos.length + 1, at.y) : null, pics: null, marker: makeMarker({ ...all, S }, { at, ...q.star, shade, flock, material: (u) => frameMaterial(u, surf, lite) }) };
  });
  const usual = (i) => i % 2 ? 3 / 4 : 4 / 3, shape = (aspect, photo) => {      // the largest that fits the box, without stretching
    let w = BOX[0], h = w / aspect; if (h > BOX[1]) { h = BOX[1]; w = h * aspect; } return share(`frame ${w.toFixed(3)} ${h.toFixed(3)} ${photo}`, () => { const g = frameGeometry(w, h, { photo, cell: atlas }); g.size = [w, h]; owned.push(g); return g; });
  };
  // Photographs come in as the visitor draws near, and go again once they are well away
  const drop = (P) => { for (const q of P.pics || []) if (q) { q.dead = true; if (q.ready) { q.tex.dispose(); q.tex.image?.close?.(); } } P.pics = null; }; owned.push({ dispose() { places.forEach(drop); } });
  const fetchPics = (P) => { P.pics = P.photos.map((e, i) => { if (!e?.image) return null; const q = { aspect: e.aspect || usual(i), ready: false, dead: false };
    q.tex = core.loadPhotoTex(e.image, (t) => { if (gone || q.dead) { t.dispose(); t.image?.close?.(); return; } core.initTex(t); q.ready = true; q.aspect = t.image.width / t.image.height; shape(q.aspect, true); if (now === P) hang(P, frames[i]); }); q.tex.minFilter = THREE.LinearFilter; q.tex.generateMipmaps = false; q.tex.wrapS = q.tex.wrapT = THREE.ClampToEdgeWrapping; q.tex.anisotropy = lite ? 2 : 8; return q; }); };

  // ── Frames ── the one set
  const group = new THREE.Group(), casts = new THREE.Group(), most = Math.max(...places.map(P => P.photos.length)), pictured = places.some(P => P.photos.some(e => e?.image)); scene.add(group); hideInMirror.push(group);
  const steady = (P, q) => { const k = q.steady / max(0.1, S.uExposure.value), u = P.shade.uniforms; for (const [n, c] of [['uEup', q.up], ['uEside', q.side], ['uEdown', q.down]]) u[n].value.set(c[0] * k, c[1] * k, c[2] * k); };
  const env = places[0].shade.uniforms, frames = Array.from({ length: most }, (_, i) => {
    const u = { ...S, uShow: { value: 0 }, uNear: { value: 0 }, uLamp: { value: 0 }, uHas: { value: 0 }, tPhoto: { value: blank } }; for (const k in env) u[k] = { value: env[k].value }; const mat = frameMaterial(u, surf, lite), f = { i, entry: null, u, node: new THREE.Group(), cast: null, slab: null, w: 0, h: 0, near: 0, k: 0, screen: { on: false, x: 0, y: 0, z: 0, ax: 1, az: 0, hw: 1, hh: 1 } };
    f.hit = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ visible: false })); f.hit.userData.i = i; f.slab = new THREE.Mesh(shape(usual(i), false), mat); f.slab.frustumCulled = false; f.cast = new THREE.Mesh(f.slab.geometry, places[0].shade.solid); f.cast.matrixAutoUpdate = false; f.cast.visible = false; casts.add(f.cast); f.node.add(f.hit, f.slab); f.node.visible = false; group.add(f.node); owned.push(mat, f.hit.geometry, f.hit.material);
    if (pictured) { f.pic = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), photoMaterial(u)); f.pic.position.z = -0.012; f.pic.frustumCulled = false; f.node.add(f.pic); owned.push(f.pic.geometry, f.pic.material); }
    return f;
  });
  function hang(P, f) {
    const e = f.entry = P.photos[f.i], q = P.pics?.[f.i], photo = !!e?.image, g = shape(q?.aspect || e?.aspect || usual(f.i), photo), [w, h] = g.size; f.slab.geometry = f.cast.geometry = g; f.w = w + BORDER * 2; f.h = h + BORDER * 2; f.hit.scale.set(f.w, f.h, 1);
    if (f.pic) { f.pic.visible = photo; f.pic.scale.set(w, h, 1); } f.u.tPhoto.value = q?.ready ? q.tex : blank; f.u.uHas.value = q?.ready ? 1 : 0;
  }
  function dress(P) { now = P; N = P.photos.length; for (const f of frames) { f.k = f.near = 0; if (f.i >= N) continue; hang(P, f); for (const k in P.shade.uniforms) f.u[k].value = P.shade.uniforms[k].value; } P.shade.scene.add(casts); P.flock?.screens.push(...frames.slice(0, N).map(f => f.screen)); }
  const undress = () => { const s = now.flock?.screens; if (s) for (const f of frames) { f.screen.on = false; const i = s.indexOf(f.screen); if (i >= 0) s.splice(i, 1); } now = null; };

  // ── State ──
  let now = null, N = most, act = null, near = 0, t = 0, cx = 0, cz = 0, ang = 0, angTo = 0, leaving = false, focus = -1, aimed = -1, warm = 2, guideShut = false;
  const cam = { p: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 65, aspect: 1.6 }, v = new THREE.Vector3(), pos = new THREE.Vector3(), look = new THREE.Vector3(), quat = new THREE.Quaternion(), slot = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), ray = new THREE.Raycaster(), eye = new THREE.PerspectiveCamera();
  const slotAt = (i) => ang - i * TAU / N, open = () => act && !leaving && t > now.orbit.from + IN_DUR * 0.8;

  // Where walls leave no room for the full boom, shorten it: the camera only slides along the line door.js has already found clear
  function comeCloser(dt, camera) {
    const to = act && !leaving ? now.orbit.close : 0; if (!near && !to) return; near = to > near ? min(to, near + dt * to / 1.1) : max(to, near - dt * 0.5); const o = S.uOrb.value; look.set(o.x, o.y + 0.45, o.z); const c = to || 0.5; camera.position.lerp(look, min(ease(near / c) * c, max(0, 1 - 2.1 / look.distanceTo(camera.position))));
  }
  function place(dt, camera) {
    cam.p.copy(camera.position); cam.q.copy(camera.quaternion); cam.fov = camera.fov; cam.aspect = camera.aspect; const O = now.orbit, reach = FOCUS_D * (1 - 0.6 * O.close);      // a frame brought close stops short of the visitor's lamp
    ang += (angTo - ang) * (1 - exp(-dt * 5.5));
    for (const f of frames) if (f.i < N) {
      const j = (f.i % 2 ? N - (f.i + 1) / 2 : f.i / 2), due = O.from + j * IN_GAP, to = !leaving && t > due; f.k = clamp(f.k + (to ? dt / IN_DUR : -dt / OUT_DUR), 0, 1); f.near = clamp(f.near + (focus === f.i ? dt : -dt) / FOCUS_DUR, 0, 1);
      const on = f.k > 0, sc = f.screen; sc.on = on || (!leaving && t > due - 1.0); f.node.visible = f.cast.visible = on;      // the birds make way a moment before a frame comes through
      const k = ease(f.k), s = ease(f.near), a = slotAt(f.i), R = O.r + (1 - k) * 0.95 * O.size, y = now.at.y + O.y; f.u.uShow.value = ease(f.k * 1.5); f.u.uNear.value = s; let scale = O.size * (0.86 + 0.14 * k);
      pos.set(cx + sin(a) * R, y + (1 - k) * 0.55 * O.size, cz + cos(a) * R); sc.x = pos.x; sc.y = pos.y; sc.z = pos.z; sc.ax = cos(a); sc.az = -sin(a); sc.hw = f.w / 2 * O.size; sc.hh = f.h / 2 * O.size; now.floor?.put(f.i, pos.x, pos.z, a, on ? 0.34 * k * (1 - s) : 0, f.w * O.size * 0.72, 0.62); if (!on) continue; slot.setFromAxisAngle(UP, a + PI + (1 - k) * 0.5);
      if (s > 0) {                                              // brought up to the eye, filling the view as in the hall
        const H = 2 * reach * Math.tan(cam.fov * PI / 360), fill = min(0.94, 1 - 148 / window.innerHeight), z = min(H * cam.aspect * 0.94 / f.w, H * fill / f.h, 1.15); v.set(0, 0, -1).applyQuaternion(cam.q); look.copy(cam.p).addScaledVector(v, reach); pos.lerp(look, s); slot.slerp(cam.q, s); scale += (z - scale) * s;
      }
      f.node.position.copy(pos); f.node.quaternion.copy(slot); f.node.scale.setScalar(scale); f.node.updateMatrixWorld(); f.cast.matrix.copy(f.node.matrixWorld); f.cast.matrixWorld.copy(f.node.matrixWorld);
    }
  }

  // ── Aim ── the frame under the pointer, else the one nearest the middle of the view
  function under(p) { eye.position.copy(cam.p); eye.quaternion.copy(cam.q); eye.fov = cam.fov; eye.aspect = cam.aspect; eye.updateProjectionMatrix(); eye.updateMatrixWorld(); ray.setFromCamera(p, eye); const h = ray.intersectObjects(frames.filter(f => f.i < N && f.k > 0.8).map(f => f.hit), false); return h.length ? h[0].object.userData.i : -1; }
  function central() { let best = -1, bd = 1.1; v.set(0, 0, -1).applyQuaternion(cam.q); const yaw = Math.atan2(v.x, v.z); for (const f of frames) if (f.i < N) { const p = f.node.position; let d = Math.atan2(p.x - cam.p.x, p.z - cam.p.z) - yaw; d = abs(d - TAU * Math.round(d / TAU)); if (d < bd) { bd = d; best = f.i; } } return best; }

  // ── On screen ── the hall's own hints and buttons
  const hint = $('focus-escape-hint'), guide = $('exhibit-guide'), guideBody = $('exhibit-guide-body'), prev = $('exhibit-prev'), next = $('exhibit-next'), key = (k) => `<span class="feh-key">${k}</span>`, lab = (s) => `<span class="feh-label">${s}</span>`; let dimmer = 0, shown = '';
  function hud(state) {
    if (!core || state === shown) return; shown = state; clearTimeout(dimmer); const nav = state === 'orbit' || state === 'focus'; prev.classList.toggle('visible', nav); next.classList.toggle('visible', nav); hint.classList.toggle('visible', nav); hint.classList.remove('dim'); if (nav) dimmer = setTimeout(() => hint.classList.add('dim'), 7000);
    if (state === 'orbit') hint.innerHTML = touch ? lab('tap a frame to focus') : key('spc') + lab('focus') + key('esc') + lab('close');
    if (state === 'focus') hint.innerHTML = touch ? lab('tap to return') : `<span style="display:inline-flex;gap:4px">${key('&larr;')}${key('&rarr;')}</span>` + lab('browse') + lab('&middot;') + key('esc') + lab('back');
    const g = state === 'orbit' && !guideShut; if (g) guideBody.innerHTML = touch ? 'These frames orbit around you. <b>Drag to look around</b> them, then <b>tap a frame</b> to bring it close and swipe through the rest. Tap away to close.' : `These frames orbit around you. Turn to look around them, then <b>click a frame</b> (or press ${key('spc')}) to bring it close and step through the rest with ${key('&larr;')}${key('&rarr;')}. ${key('esc')} closes.`; guide.classList.toggle('visible', g);
    if (touch) core.jZone.style.visibility = state === 'focus' ? 'hidden' : '';
    const e = state === 'focus' && frames[focus].entry; words.classList.toggle('on', !!(e && (e.title || e.caption))); if (e) { words.replaceChildren(); if (e.title) { const b = document.createElement('b'); b.textContent = e.title; words.append(b); } if (e.caption) { const s = document.createElement('span'); s.textContent = e.caption; words.append(s); } }
  }
  const hudOff = () => { hud('off'); pill.classList.remove('on'); };

  function begin(P, visit) {
    const ac = new AbortController(), on = { signal: ac.signal }; let cd = 0.4, kl = true, kr = true, sx = 0, sid = -1;
    t = 0; leaving = false; focus = aimed = -1; dress(P); { const dx = visit.p.x - P.at.x, dz = visit.p.z - P.at.z, d = hypot(dx, dz), k = d > P.orbit.roam ? P.orbit.roam / d : 1; cx = P.at.x + dx * k; cz = P.at.z + dz * k; } ang = angTo = visit.yaw; $('world-hint')?.classList.remove('visible'); P.flock?.launch(cx, cz);
    const step = (d) => { if (cd > 0 || !open()) return; cd = 0.28; angTo += d * TAU / N; if (focus >= 0) { focus = (focus + d + N) % N; shown = ''; hud('focus'); } };
    const bring = (i) => { if (i < 0 || cd > 0) return; cd = 0.35; focus = i; pill.classList.remove('on'); hud('focus'); }, letGo = () => { focus = -1; cd = 0.35; hud('orbit'); };
    for (const [b, d] of [[prev, -1], [next, 1]]) { b.addEventListener('click', () => step(d), on); b.addEventListener('touchstart', () => step(d), { ...on, passive: true }); }
    guide.querySelector('.exhibit-guide-close')?.addEventListener('click', () => { guideShut = true; }, on);
    const el = core.renderer.domElement; el.addEventListener('touchstart', (e) => { sid = e.changedTouches[0].identifier; sx = e.changedTouches[0].clientX; }, { ...on, passive: true });
    el.addEventListener('touchmove', (e) => { if (focus < 0) return; for (const q of e.changedTouches) if (q.identifier === sid && abs(q.clientX - sx) > 55) { step(q.clientX < sx ? 1 : -1); sx = q.clientX; } }, { ...on, passive: true });
    act = {
      get holds() { return focus >= 0; },
      frame(dt, now, input) {
        t += dt; cd -= dt; if (!leaving && focus < 0) angTo += dt * SPIN; const k = core.keys, ready = open();
        if (hypot(visit.p.x - cx, visit.p.z - cz) > P.orbit.leave && !leaving) act.dismiss();
        if (ready) {
          const L = !!(k.ArrowLeft || k.KeyA), R = !!(k.ArrowRight || k.KeyD); if (focus >= 0) { if (L && !kl) step(-1); if (R && !kr) step(1); } kl = L; kr = R; if (shown !== 'orbit' && shown !== 'focus') hud('orbit');
          if (focus < 0) {
            const mouse = touch ? -1 : under(input.point); aimed = mouse >= 0 ? mouse : central(); if (input.tap && cd <= 0) { const h = under(input.tap); if (h >= 0) bring(h); else if (touch) act.dismiss(); else bring(aimed); } else if (input.use) bring(aimed);
          } else if (cd <= 0 && touch && input.tap) letGo();
          if (focus < 0 && aimed >= 0 && !leaving) { v.copy(frames[aimed].node.position); v.y -= frames[aimed].h / 2 + 0.20; v.project(eye); pill.style.left = clamp((v.x * 0.5 + 0.5) * 100, touch ? 18 : 8, touch ? 82 : 92) + '%'; pill.style.top = clamp((0.5 - v.y * 0.5) * 100, 5, 90) + '%'; pill.classList.toggle('on', v.z < 1); } else pill.classList.remove('on');
        }
        if (leaving && frames.every(f => f.i >= N || f.k <= 0)) { act.end(); return false; }
      },
      close() { if (focus >= 0) letGo(); else act.dismiss(); },
      dismiss() { if (leaving) return; leaving = true; focus = -1; hudOff(); P.flock?.land(OUT_DUR + 0.15); },
      end() { hudOff(); ac.abort(); if (core && touch) core.jZone.style.visibility = ''; for (const f of frames) f.node.visible = f.cast.visible = false; undress(); act = null; },
    };
    return act;
  }

  return {
    spots: places.map((P) => ({ x: P.at.x, z: P.at.z, r: P.r, label: P.label, open: (visit) => begin(P, visit), name: P.name, frames: frames.slice(0, P.photos.length), flock: P.flock, orbit: P.orbit, floor: P.at.y, state: () => ({ t, focus, aimed, leaving, ang, cx, cz }) })),
    update(dt, camera) {
      if (warm > 0) { warm--; for (const f of frames) { f.node.visible = f.cast.visible = true; f.u.uShow.value = 0; f.node.position.set(places[0].at.x, -3, places[0].at.z); f.node.updateMatrixWorld(); } if (!warm) for (const f of frames) f.node.visible = f.cast.visible = false; else places[0].shade.scene.add(casts); }        // first frames, behind the veil: compile and upload everything
      else { comeCloser(dt, camera); if (act) place(dt, camera); }
      for (const P of places) {
        if (P.light?.steady) steady(P, P.light);
        P.marker.update(dt, now === P, camera); P.floor?.put(P.photos.length, P.at.x, P.at.z, 0, 0.42 * P.marker.here, 0.85, 0.85); P.flock?.update(dt, camera);
        if (core && P.photos.some(e => e?.image)) { const d = hypot(camera.position.x - P.at.x, camera.position.z - P.at.z); if (!P.pics && d < LOAD) fetchPics(P); else if (P.pics && d > DROP && now !== P) drop(P); }
      }
    },
  };
}
