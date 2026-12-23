// ══ THE GUIDE ══ — a record that floats in the street outside the shop, in the family of the hall's glass pieces: one solid, one slim
// ring, a slow bob. Walk up to it and it goes in ahead of you, through the door and along to the shelf. It never touches the visitor.
// Under it an arrow points the way, always; chevrons run along the ground to the door.
import { S, COMMON } from './stone.js';
import { PICK, toShop, toWorld } from './record-shop-plan.js';
const THREE = window.THREE, TAU = Math.PI * 2, { sin, cos, min, max, hypot, exp, pow } = Math, clamp = (v, a, b) => max(a, min(b, v)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const R = 0.40, RING = 0.53, VINYL = 0, LABEL = 1, BRASS = 2, ENAMEL = 3;
// Shop metres: over the pavement, under the arcade, just inside, above the cubby of records to play
const PATH = new THREE.CatmullRomCurve3([[-.35, 2.0, 1.75], [-.10, 1.88, -1.1], [-.15, 1.85, -3.5], [1.40, 1.96, PICK.z]].map(p => new THREE.Vector3(...p)));

const material = (uniforms) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...S, ...uniforms }, side: THREE.DoubleSide,
  vertexShader: `precision highp float; in vec3 position, normal; in vec2 uv; in float aK; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; out vec3 vP, vN, vO; out vec2 vUv; flat out float vK; flat out vec3 vAx;
    void main() { vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; vN = mat3(modelMatrix) * normal; vO = position; vUv = uv; vK = aK; vAx = normalize(mat3(modelMatrix) * vec3(0, 0, 1)); gl_Position = projectionMatrix * viewMatrix * p; }`,
  fragmentShader: `${COMMON} precision highp sampler2DShadow; uniform sampler2DShadow uShadow; uniform mat4 uShadowM, modelMatrix; uniform sampler2D uInk; uniform vec3 cameraPosition; uniform float uShow, uIn, uCall;
    in vec3 vP, vN, vO; in vec2 vUv; flat in float vK; flat in vec3 vAx; out vec4 c;
    vec3 env(vec3 r, float k) { vec3 day = mix(vec3(0.46, 0.33, 0.25), mix(vec3(0.95, 1.0, 1.05), vec3(0.42, 0.62, 0.95), smoothstep(0.05, 0.8, r.y)), smoothstep(-0.12, 0.10, r.y)), room = mix(vec3(0.05, 0.035, 0.02), vec3(0.36, 0.24, 0.11), smoothstep(-0.5, 0.6, r.y)); return mix(day * mix(1.0, 0.75, k), room, uIn); }
    void main() {
      if (uShow < 1.0 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= uShow) discard;
      int k = int(vK + 0.5); vec3 V = normalize(cameraPosition - vP), N = normalize(vN); if (dot(N, V) < 0.0) N = -N; float nv = max(dot(N, V), 0.02), fr = 0.04 + 0.96 * pow(1.0 - nv, 5.0);
      vec3 s = (uShadowM * vec4(vP + SUN_DIR * 0.08, 1.0)).xyz; float sun = (s.x < 0.0 || s.y < 0.0 || s.x > 1.0 || s.y > 1.0 ? 1.0 : texture(uShadow, s)) * (1.0 - uIn), nl = max(dot(N, SUN_DIR), 0.0);
      vec3 amb = env(vec3(N.x, 0.35 * N.y + 0.2, N.z), 1.0) * 0.95, H = normalize(V + SUN_DIR), l = uOrb.xyz - vP; vec3 orb = vec3(1.0, 0.56, 0.24) * uOrb.w * (0.25 + 0.75 * max(0.0, dot(N, normalize(l)))) / (0.4 + dot(l, l)), L = normalize(vAx * sign(dot(vAx, V)) + vec3(0, 1.1, 0)), H2 = normalize(V + L), col;
      if (k == ${VINYL}) {                                                  // the shop's own green, pressed: grooves throw light in two blades across the disc
        float r = length(vO.xy) / ${R.toFixed(2)}, px = fwidth(r), gap = 0.0; for (int i = 0; i < 4; i++) gap += smoothstep(0.004 + px, 0.0, abs(r - (0.50 + 0.125 * float(i) + 0.018 * float(i * i % 3)))); float cut = smoothstep(0.415, 0.425, r) * smoothstep(0.972, 0.965, r);
        vec3 T = normalize(cross(vAx, vP - (modelMatrix * vec4(0, 0, 0, 1)).xyz)); float ring = 0.5 + 0.5 * sin(r * 310.0), fine = mix(ring, 0.5, smoothstep(0.004, 0.012, px)), a = sqrt(max(0.0, 1.0 - pow(dot(T, H), 2.0))), b = sqrt(max(0.0, 1.0 - pow(dot(T, H2), 2.0)));
        vec3 base = mix(vec3(0.010, 0.085, 0.052), vec3(0.016, 0.130, 0.078), fine * cut); base = mix(base, vec3(0.006, 0.050, 0.032), gap * 0.7);
        col = base * (amb * 1.25 + SUN_E * nl * sun * 0.42 + orb) + env(reflect(-V, N), 0.0) * fr * (1.0 - 0.45 * cut);
        col += mix(vec3(0.30, 0.52, 0.40), vec3(1.0, 0.88, 0.66), 0.45) * cut * (0.55 + 0.45 * fine) * (SUN_E * sun * pow(a, 190.0) * 0.030 + (0.22 + 0.55 * uCall) * mix(1.0, 0.7, uIn) * pow(b, 70.0));
        col += vec3(0.10, 0.62, 0.36) * smoothstep(0.955, 0.995, r) * (0.10 + 0.40 * uCall);                                     // light caught in the rim
      } else if (k == ${LABEL}) { vec3 t = texture(uInk, vUv).rgb; t *= t; col = t * (amb * 0.85 + SUN_E * nl * sun * 0.30 + orb + vec3(1.0, 0.78, 0.50) * (0.10 + 0.32 * uCall)); }
      else if (k == 3) col = vec3(0.90, 0.74, 0.40) * (amb * 0.9 + SUN_E * nl * sun * 0.26 + orb + vec3(1.0, 0.82, 0.52) * (0.30 + 0.55 * uCall)) + env(reflect(-V, N), 0.2) * fr * 0.6;      // enamelled, and lit from within so it shows in shade
      else { vec3 q = env(reflect(-V, N), 0.0); col = vec3(0.80, 0.52, 0.22) * (q * 0.95 + orb * 0.6 + SUN_E * sun * (pow(max(dot(N, H), 0.0), 60.0) * 1.1 + nl * 0.05)) + vec3(1.0, 0.70, 0.36) * uCall * 0.10; }
      c = vec4(film(haze(col, vP, cameraPosition)), 1.0); }` });

function geometry(lite) {                                     // [geometry, finish] → one mesh; the disc faces +z
  const merge = (list) => { const P = [], N = [], T = [], K = [], I = []; for (const [g, k] of list) { const o = P.length / 3, n = g.attributes.position.count; P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); T.push(...g.attributes.uv.array); for (let i = 0; i < n; i++) K.push(k); if (g.index) for (const i of g.index.array) I.push(i + o); else for (let i = 0; i < n; i++) I.push(i + o); g.dispose(); }
    const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', F(P, 3)); g.setAttribute('normal', F(N, 3)); g.setAttribute('uv', F(T, 2)); g.setAttribute('aK', F(K, 1)); g.setIndex(I); return g; };
  const seg = lite ? 56 : 112, side = (e) => { const p = [[.150, .0062], [.166, .0050], [.385, .0050], [.392, .0064], [.3985, .0044], [R, 0]].map(q => new THREE.Vector2(q[0], q[1])); const g = new THREE.LatheGeometry(p, seg); g.rotateX(Math.PI / 2); if (e < 0) g.rotateY(Math.PI); return [g, VINYL]; };
  const label = (e) => { const g = new THREE.RingGeometry(.0085, .1505, 64, 1); g.translate(0, 0, .0064); if (e < 0) g.rotateY(Math.PI); return [g, LABEL]; };
  const a = new THREE.Shape([[0, .46], [.30, .10], [.115, .10], [.115, -.40], [-.115, -.40], [-.115, .10], [-.30, .10]].map(q => new THREE.Vector2(...q))), solid = (depth, bevel, grow) => new THREE.ExtrudeGeometry(a, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: grow, bevelSegments: 3 }).translate(0, 0, -depth / 2);
  const bead = new THREE.SphereGeometry(.021, 16, 12).translate(RING, 0, 0);
  return [merge([side(1), side(-1), label(1), label(-1)]), merge([[new THREE.TorusGeometry(RING, .0062, 10, seg), BRASS], [bead, BRASS]]), merge([[solid(.052, .012, .012), ENAMEL], [solid(.030, .006, .034), BRASS]])];
}
const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t; };
const label = () => canvas(512, 512, (x) => {                 // cream paper, green ink, as on the sign over the door
  x.fillStyle = '#efe2bd'; x.fillRect(0, 0, 512, 512); x.strokeStyle = x.fillStyle = '#17513a'; x.lineWidth = 5; x.beginPath(); x.arc(256, 256, 238, 0, TAU); x.stroke(); x.lineWidth = 2; x.beginPath(); x.arc(256, 256, 226, 0, TAU); x.stroke();
  const arc = (s, r, mid, top) => { x.save(); x.translate(256, 256); const w = [...s].map(q => x.measureText(q).width + 5), all = w.reduce((a, b) => a + b, 0); let a = mid - (top ? 1 : -1) * all / r / 2; x.textAlign = 'center'; [...s].forEach((q, i) => { const d = w[i] / r / 2 * (top ? 1 : -1); a += d; x.save(); x.rotate(a); x.translate(0, top ? -r : r); x.fillText(q, 0, 0); x.restore(); a += d; }); x.restore(); };
  x.font = '600 50px Georgia, serif'; arc('KEDAI BULBUL', 166, 0, true); x.font = 'italic 400 38px Georgia, serif'; arc('records & wireless', 200, 0, false); x.textAlign = 'center'; x.font = 'italic 400 62px Georgia, serif'; x.fillText('come', 142, 276); x.fillText('in', 366, 276); });
const caption = () => canvas(1024, 256, (x) => { const pill = (d, r) => { x.beginPath(); x.moveTo(d + r, d); x.arcTo(1024 - d, d, 1024 - d, 256 - d, r); x.arcTo(1024 - d, 256 - d, d, 256 - d, r); x.arcTo(d, 256 - d, d, d, r); x.arcTo(d, d, 1024 - d, d, r); x.closePath(); }; pill(6, 60); x.fillStyle = 'rgba(12,44,31,0.90)'; x.fill(); pill(16, 50); x.lineWidth = 3; x.strokeStyle = 'rgba(239,226,189,0.65)'; x.stroke(); x.textAlign = 'center'; x.fillStyle = '#fff3dc'; x.font = '600 80px Georgia, serif'; x.fillText('Come in: record shop', 512, 118); x.font = 'italic 400 54px Georgia, serif'; x.fillText('pick a record and play it', 512, 194); });
// The chevrons: one strip over the paving, lit in turn towards the door
const GROUND = { x: -.35, z0: 4.1, z1: -3.6, w: .84, step: .62 };
const chevrons = (u) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, uniforms: { uTime: S.uTime, ...u }, vertexShader: 'varying vec2 vQ; void main() { vQ = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying vec2 vQ; uniform float uTime, uGo; void main() { float x = abs(vQ.x - 0.5) * ${GROUND.w.toFixed(2)}, d = vQ.y * ${(GROUND.z0 - GROUND.z1).toFixed(2)} + x * 0.62, k = d / ${GROUND.step.toFixed(2)}, f = fract(k), px = fwidth(k), n = floor(k), bar = smoothstep(0.30 - px, 0.30 + px, f) * smoothstep(0.62 + px, 0.62 - px, f) * smoothstep(0.36, 0.345, x), wave = pow(0.5 + 0.5 * cos((n * 0.17 - uTime * 0.75) * 6.28318), 3.0), ends = smoothstep(0.02, 0.12, vQ.y) * smoothstep(1.0, 0.90, vQ.y); float m = smoothstep(0.525, 0.54, vQ.y) * smoothstep(0.84, 0.825, vQ.y); gl_FragColor = vec4(mix(mix(vec3(0.93, 0.83, 0.58), vec3(1.0, 0.96, 0.82), wave), vec3(0.05, 0.36, 0.22), m), bar * ends * uGo * (0.34 + 0.62 * wave)); /* green where the arcade's marble is too pale for cream */ }` });
const glow = () => canvas(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,214,160,0.9)'); g.addColorStop(.4, 'rgba(255,186,120,0.34)'); g.addColorStop(1, 'rgba(255,170,100,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });

export function makeGuide({ scene, owned, lite }) {
  const tex = [label(), caption(), glow()], u = { uInk: { value: tex[0] }, uShow: { value: 0 }, uIn: { value: 0 }, uCall: { value: 0 } }, mat = material(u), geos = geometry(lite), [disc, ring, arrow] = geos.map(g => new THREE.Mesh(g, mat)), group = new THREE.Group();
  const sprite = (map, w, h, o = {}) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, opacity: 0, depthWrite: false, ...o })); s.scale.set(w, h, 1); s.renderOrder = 60; owned.push(s.material); return s; };
  const words = sprite(tex[1], 1.75, .4375, { depthTest: false }), halo = sprite(tex[2], 1.9, 1.9, { blending: THREE.AdditiveBlending }); words.center.set(.5, 0);
  const go = { uGo: { value: 0 } }, cm = chevrons(go), cg = new THREE.PlaneGeometry(GROUND.w, GROUND.z0 - GROUND.z1).rotateX(-Math.PI / 2), strip = new THREE.Mesh(cg, cm), RY = Math.atan2(toWorld(0, 0, 1)[0] - toWorld(0, 0, 0)[0], toWorld(0, 0, 1)[2] - toWorld(0, 0, 0)[2]); strip.position.set(...toWorld(GROUND.x, .05, (GROUND.z0 + GROUND.z1) / 2)); strip.rotation.y = RY; strip.renderOrder = 2; owned.push(cm, cg);
  group.add(disc, ring, halo); scene.add(group, words, arrow, strip); for (const o of [disc, ring, halo, words, arrow, strip]) o.frustumCulled = false; owned.push(mat, ...geos, ...tex);
  let t = 0, at = 0, vel = 0, show = 0, face = null, home = false; const p = new THREE.Vector3(), dir = new THREE.Vector3(), up = new THREE.Vector3(), eye = new THREE.Vector3(), side = new THREE.Vector3(), basis = new THREE.Matrix4();
  return {
    group, get at() { return at; }, get show() { return show; },
    update(dt, camera, busy) {
      t += dt; const o = S.uOrb.value, [x, z] = o.y > -50 ? toShop(o.x, o.z) : [0, 99], [cx, cz] = toShop(camera.position.x, camera.position.z), inside = z < -2.2 && Math.abs(x) < 2.7;
      const along = Math.abs(x) < 2.7 || inside ? smooth(3.6, 1.0, z) * .34 + smooth(1.0, -1.2, z) * .33 + smooth(-1.2, -3.2, z) * .33 : 0;
      // going in it leads the way; coming out it slips away and is waiting in the street again, rather than chase the visitor
      if (along < at - .30) home = true; if (home && show <= 0) { at = along; vel = 0; home = false; }
      if (!home) { vel += ((along - at) * 9 - vel * 6) * dt; vel = clamp(vel, -.30, .42); at = clamp(at + vel * dt, 0, 1); }
      PATH.getPoint(at, p); const near = hypot(cx - p.x, cz - p.z), want = home || busy || near > 46 ? 0 : 1; show = clamp(show + (want ? dt / .9 : -dt / .45), 0, 1);
      const k = smooth(0, 1, show) * smooth(.55, 1.15, near), w = toWorld(p.x, p.y + sin(t * 1.3) * .06, p.z), hand = max(0, 1 - hypot(x - p.x, z - p.z) / 9); group.position.set(...w); group.scale.setScalar(.82 + .18 * k);
      const to = Math.atan2(camera.position.x - w[0], camera.position.z - w[2]); if (face === null) face = to; let d = to - face; d -= TAU * Math.round(d / TAU); face += d * (1 - exp(-dt * 2.2)); disc.rotation.set(-.10 + .07 * sin(t * .47), face + .34 * sin(t * .55), .13 * sin(t * .36), 'YXZ'); ring.rotation.set(1.22 + .05 * sin(t * .5), t * .30, .42, 'XYZ');
      u.uShow.value = k; u.uIn.value = smooth(-1.6, -3.0, p.z); u.uCall.value = (.35 + .65 * hand) * (.92 + .08 * sin(t * 1.9)); halo.material.opacity = (.10 + .16 * hand) * k; const far = hypot(camera.position.x - w[0], camera.position.z - w[2]);
      words.position.set(w[0], w[1] + .60, w[2]); words.material.opacity = k * smooth(.22, .04, at) * smooth(24, 17, far); const q = clamp(far / 6, .8, 2.4); words.scale.set(1.75 * q, .4375 * q, 1);
      // the arrow: along the path, then down at the records; its flat side turned to whoever is looking, nudging forward as it goes
      const last = smooth(.80, 1, at); PATH.getTangent(min(at, .93), dir); dir.y = 0; dir.normalize().multiplyScalar(1 - last); dir.x += .75 * last; dir.y += .10 * (1 - last) - .80 * last; dir.normalize(); const o0 = toWorld(0, 0, 0), a1 = toWorld(dir.x, dir.y, dir.z); dir.set(a1[0] - o0[0], a1[1] - o0[1], a1[2] - o0[2]).normalize();
      const nudge = pow(.5 + .5 * sin(t * 4.2), 2) * .13; arrow.position.set(w[0], w[1] - .86 + .30 * last, w[2]).addScaledVector(dir, nudge + .10); eye.copy(camera.position).sub(arrow.position); eye.y += 2.2; side.crossVectors(dir, eye).normalize(); up.crossVectors(side, dir).normalize(); basis.makeBasis(side, dir, up); arrow.quaternion.setFromRotationMatrix(basis); arrow.scale.setScalar(clamp(far / 9, .9, 1.5) * (1 - .35 * last)); arrow.visible = halo.visible = k > 0;
      go.uGo.value = k * smooth(.75, .45, at);
    },
  };
}
