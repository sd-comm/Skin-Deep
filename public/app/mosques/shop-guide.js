// ══ THE GUIDES ══ — something that floats in the street outside each shop, in the family of the hall's glass pieces: one solid, one slim
// ring, a slow bob. A record for the record shop, a pan with a roti in the air for the hawker stall. Walk up to it and it goes in ahead of
// you, through the door and along to the thing to do. It never touches the visitor.
// Under it an arrow points the way, always; chevrons run along the ground to the door.
import { S, COMMON } from './stone.js';
import { glyph as canvas, caption, glow, merge, arrow as arrowOf, keepInView } from './signs.js';
import * as RP from './record-shop-plan.js';
import * as HP from './hawker-stall-plan.js';
const THREE = window.THREE, TAU = Math.PI * 2, { sin, cos, min, max, hypot, exp, pow } = Math, clamp = (v, a, b) => max(a, min(b, v)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const R = 0.40, RING = 0.53, VINYL = 0, LABEL = 1, BRASS = 2, ENAMEL = 3, PAN = 4, ROTI = 5;
const curve = (...p) => new THREE.CatmullRomCurve3(p.map(q => new THREE.Vector3(...q)));

const material = (uniforms) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...S, ...uniforms }, side: THREE.DoubleSide,
  vertexShader: `precision highp float; in vec3 position, normal; in vec2 uv; in float aK; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; out vec3 vP, vN, vO; out vec2 vUv; flat out float vK; flat out vec3 vAx;
    void main() { vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; vN = mat3(modelMatrix) * normal; vO = position; vUv = uv; vK = aK; vAx = normalize(mat3(modelMatrix) * vec3(0, 0, 1)); gl_Position = projectionMatrix * viewMatrix * p; }`,
  fragmentShader: `${COMMON} precision highp sampler2DShadow; uniform sampler2DShadow uShadow; uniform mat4 uShadowM, modelMatrix; uniform sampler2D uInk; uniform vec3 cameraPosition; uniform float uShow, uIn, uCall; uniform vec3 uEnamel;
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
      else if (k == 3) col = uEnamel * (amb * 0.9 + SUN_E * nl * sun * 0.26 + orb + vec3(1.0, 0.82, 0.52) * (0.30 + 0.55 * uCall)) + env(reflect(-V, N), 0.2) * fr * 0.6;      // enamelled, and lit from within so it shows in shade
      else if (k == 4) { vec3 b = vec3(0.62, 0.050, 0.030); col = b * (amb * 1.05 + SUN_E * nl * sun * 0.34 + orb + vec3(1.0, 0.62, 0.40) * (0.16 + 0.34 * uCall)) + env(reflect(-V, N), 0.0) * fr * 1.1; }
      else if (k == 5) { vec2 q = vO.xy * 34.0; float a = sin(q.x * 1.3 + 2.0 * sin(q.y * 0.7)) * sin(q.y * 1.1 + 1.7 * sin(q.x * 0.6 + 1.0)), b2 = sin(q.x * 2.9 + 3.0 * sin(q.y * 1.3)) * sin(q.y * 2.7 + 2.0 * sin(q.x * 1.9)), br = smoothstep(-0.05, 0.60, a * 0.7 + b2 * 0.45); vec3 b = mix(vec3(0.86, 0.56, 0.21), vec3(0.42, 0.155, 0.040), br); col = b * (amb * 0.95 + SUN_E * nl * sun * 0.32 + orb + vec3(1.0, 0.80, 0.52) * (0.20 + 0.42 * uCall)) + env(reflect(-V, N), 0.4) * fr * 0.4; }
      else { vec3 q = env(reflect(-V, N), 0.0); col = vec3(0.80, 0.52, 0.22) * (q * 0.95 + orb * 0.6 + SUN_E * sun * (pow(max(dot(N, H), 0.0), 60.0) * 1.1 + nl * 0.05)) + vec3(1.0, 0.70, 0.36) * uCall * 0.10; }
      c = vec4(film(haze(col, vP, cameraPosition)), 1.0); }` });

const ringOf = (seg) => merge([[new THREE.TorusGeometry(RING, .0062, 10, seg), BRASS], [new THREE.SphereGeometry(.021, 16, 12).translate(RING, 0, 0), BRASS]]);
function record(lite) {                                       // [geometry, finish] → one mesh; the disc faces +z
  const seg = lite ? 56 : 112, side = (e) => { const p = [[.150, .0062], [.166, .0050], [.385, .0050], [.392, .0064], [.3985, .0044], [R, 0]].map(q => new THREE.Vector2(q[0], q[1])); const g = new THREE.LatheGeometry(p, seg); g.rotateX(Math.PI / 2); if (e < 0) g.rotateY(Math.PI); return [g, VINYL]; };
  const label = (e) => { const g = new THREE.RingGeometry(.0085, .1505, 64, 1); g.translate(0, 0, .0064); if (e < 0) g.rotateY(Math.PI); return [g, LABEL]; };
  return [merge([side(1), side(-1), label(1), label(-1)])];
}
function pan(lite) {                                          // a red enamelled pan, and the roti it is tossing; both lie flat, y up
  const seg = lite ? 48 : 88, lathe = (p, k) => [new THREE.LatheGeometry(p.map(q => new THREE.Vector2(...q)), seg), k], handle = new THREE.CatmullRomCurve3([[.36, .05, 0], [.46, .085, 0], [.66, .10, 0], [.80, .095, 0]].map(p => new THREE.Vector3(...p))), h = new THREE.TubeGeometry(handle, 20, .026, 12).scale(1, .62, 1);
  const n = 26, P = [], I = []; for (const sd of [1, -1]) { const o = P.length / 3; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const u = i / n * 2 - 1, v = j / n * 2 - 1, r = pow(pow(Math.abs(u), 2.4) + pow(Math.abs(v), 2.4), 1 / 2.4), e = max(Math.abs(u), Math.abs(v)), f = r > 0 ? e / r : 1; P.push(u * f * .215, sd * .013 * pow(max(0, 1 - pow(e, 6)), .5) * (1 + .22 * sin(u * 5 + v * 3) * cos(v * 6)) + .016 * sin(u * 2.2 + .6) * cos(v * 2), v * f * .200); } for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = o + j * (n + 1) + i; if (sd > 0) I.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); else I.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.rotateX(Math.PI / 2);        // the browning is drawn in xy
  return [merge([lathe([[0, -.012], [.29, -.012], [.355, .035], [.385, .072], [.390, .074], [.388, .080], [.350, .044], [.284, .002], [0, .002]], PAN), [h, PAN], [new THREE.TorusGeometry(.387, .006, 8, seg).rotateX(Math.PI / 2).translate(0, .077, 0), BRASS]]), merge([[g, ROTI]])];
}
const label = () => canvas(512, 512, (x) => {                 // cream paper, green ink, as on the sign over the door
  x.fillStyle = '#efe2bd'; x.fillRect(0, 0, 512, 512); x.strokeStyle = x.fillStyle = '#17513a'; x.lineWidth = 5; x.beginPath(); x.arc(256, 256, 238, 0, TAU); x.stroke(); x.lineWidth = 2; x.beginPath(); x.arc(256, 256, 226, 0, TAU); x.stroke();
  const arc = (s, r, mid, top) => { x.save(); x.translate(256, 256); const w = [...s].map(q => x.measureText(q).width + 5), all = w.reduce((a, b) => a + b, 0); let a = mid - (top ? 1 : -1) * all / r / 2; x.textAlign = 'center'; [...s].forEach((q, i) => { const d = w[i] / r / 2 * (top ? 1 : -1); a += d; x.save(); x.rotate(a); x.translate(0, top ? -r : r); x.fillText(q, 0, 0); x.restore(); a += d; }); x.restore(); };
  x.font = '600 50px Georgia, serif'; arc('KEDAI BULBUL', 166, 0, true); x.font = 'italic 400 38px Georgia, serif'; arc('records & wireless', 200, 0, false); x.textAlign = 'center'; x.font = 'italic 400 62px Georgia, serif'; x.fillText('come', 142, 276); x.fillText('in', 366, 276); });
// The chevrons: one strip over the paving, lit in turn towards the door
const chevrons = (u, GROUND) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, uniforms: { uTime: S.uTime, ...u }, vertexShader: 'varying vec2 vQ; void main() { vQ = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying vec2 vQ; uniform float uTime, uGo; void main() { float x = abs(vQ.x - 0.5) * ${GROUND.w.toFixed(2)}, d = vQ.y * ${(GROUND.z0 - GROUND.z1).toFixed(2)} + x * 0.62, k = d / ${GROUND.step.toFixed(2)}, f = fract(k), px = fwidth(k), n = floor(k), bar = smoothstep(0.30 - px, 0.30 + px, f) * smoothstep(0.62 + px, 0.62 - px, f) * smoothstep(0.36, 0.345, x), wave = pow(0.5 + 0.5 * cos((n * 0.17 - uTime * 0.75) * 6.28318), 3.0), ends = smoothstep(0.02, 0.12, vQ.y) * smoothstep(1.0, 0.90, vQ.y); float m = smoothstep(${GROUND.pale[0]}, ${GROUND.pale[0] + .015}, vQ.y) * smoothstep(${GROUND.pale[1]}, ${GROUND.pale[1] - .015}, vQ.y); gl_FragColor = vec4(mix(mix(vec3(0.93, 0.83, 0.58), vec3(1.0, 0.96, 0.82), wave), vec3(${GROUND.dark}), m), bar * ends * uGo * (0.34 + 0.62 * wave)); /* a strong colour where the arcade's marble is too pale for cream */ }` });

// What tells one guide from another. Paths are in each shop's own metres: over the pavement, under the arcade, just inside, above the thing to do
const RECORDS = { toShop: RP.toShop, toWorld: RP.toWorld, path: curve([-.35, 2.0, 1.75], [-.10, 1.88, -1.1], [-.15, 1.85, -3.5], [1.40, 1.96, RP.PICK.z]), aim: .75, ground: { x: -.35, z0: 4.1, z1: -3.6, w: .84, step: .62, pale: [.525, .84], dark: '0.05, 0.36, 0.22' }, enamel: [.90, .74, .40], words: ['Come in: record shop', 'pick a record and play it', 'rgba(12,44,31,0.90)'], solid: record, ink: label,
  spin(t, face, [disc], ring) { disc.rotation.set(-.10 + .07 * sin(t * .47), face + .34 * sin(t * .55), .13 * sin(t * .36), 'YXZ'); ring.rotation.set(1.22 + .05 * sin(t * .5), t * .30, .42, 'XYZ'); } };
const COOKING = { toShop: HP.toStall, toWorld: HP.toWorld, path: curve([.35, 2.0, 1.75], [.35, 1.88, -1.1], [.05, 1.85, -3.1], [-1.05, 1.98, HP.STATION.board]), aim: -.75, ground: { x: .35, z0: 4.1, z1: -3.6, w: .84, step: .62, pale: [.525, .84], dark: '0.50, 0.045, 0.030' }, enamel: [.78, .085, .050], words: ['Come in: hawker stall', 'learn to cook three dishes', 'rgba(104,18,12,0.92)'], solid: pan, ink: () => canvas(4, 4, () => 0),
  // the pan dips and flicks, the roti goes up, turns over once and lands
  spin(t, face, [dish, roti], ring) { const c = (t / 2.6) % 1, up = clamp((c - .30) / .52, 0, 1), air = up > 0 && up < 1, h = 4 * up * (1 - up), flick = Math.exp(-pow((c - .29) / .07, 2)) - .6 * Math.exp(-pow((c - .84) / .06, 2)); dish.rotation.set(.62 - .16 * flick, face + .75 + .10 * sin(t * .5), 0, 'YXZ'); dish.position.y = -.16 + .05 * flick; roti.rotation.set(-Math.PI / 2 + .62 + (air ? Math.PI * 2 * smooth(0, 1, up) : 0), face + .75, 0, 'YXZ'); roti.position.set(0, -.115 + .05 * flick + h * .46, 0); ring.rotation.set(1.22 + .05 * sin(t * .5), t * .30, .42, 'XYZ'); } };
export const makeGuide = (o) => guide(o, RECORDS), makeStallGuide = (o) => guide(o, COOKING);

function guide({ scene, owned, lite }, A) {
  const { toShop, toWorld, path: PATH, ground: GROUND } = A, tex = [A.ink(), caption(...A.words), glow()], u = { uInk: { value: tex[0] }, uShow: { value: 0 }, uIn: { value: 0 }, uCall: { value: 0 }, uEnamel: { value: new THREE.Vector3(...A.enamel) } }, mat = material(u), solids = A.solid(lite), geos = [...solids, ringOf(lite ? 56 : 112), arrowOf(ENAMEL, BRASS)], meshes = geos.map(g => new THREE.Mesh(g, mat)), arrow = meshes.pop(), ring = meshes.pop(), group = new THREE.Group();
  const sprite = (map, w, h, o = {}) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, opacity: 0, depthWrite: false, ...o })); s.scale.set(w, h, 1); s.renderOrder = 60; owned.push(s.material); return s; };
  const words = sprite(tex[1], 1.75, .4375, { depthTest: false }), halo = sprite(tex[2], 1.9, 1.9, { blending: THREE.AdditiveBlending }); words.center.set(.5, 0);
  const go = { uGo: { value: 0 } }, cm = chevrons(go, GROUND), cg = new THREE.PlaneGeometry(GROUND.w, GROUND.z0 - GROUND.z1).rotateX(-Math.PI / 2), strip = new THREE.Mesh(cg, cm), RY = Math.atan2(toWorld(0, 0, 1)[0] - toWorld(0, 0, 0)[0], toWorld(0, 0, 1)[2] - toWorld(0, 0, 0)[2]); strip.position.set(...toWorld(GROUND.x, .05, (GROUND.z0 + GROUND.z1) / 2)); strip.rotation.y = RY; strip.renderOrder = 2; owned.push(cm, cg);
  group.add(...meshes, ring, halo); scene.add(group, words, arrow, strip); for (const o of [...meshes, ring, halo, words, arrow, strip]) o.frustumCulled = false; owned.push(mat, ...geos, ...tex);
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
      const to = Math.atan2(camera.position.x - w[0], camera.position.z - w[2]); if (face === null) face = to; let d = to - face; d -= TAU * Math.round(d / TAU); face += d * (1 - exp(-dt * 2.2)); A.spin(t, face, meshes, ring);
      u.uShow.value = k; u.uIn.value = smooth(-1.6, -3.0, p.z); u.uCall.value = (.35 + .65 * hand) * (.92 + .08 * sin(t * 1.9)); halo.material.opacity = (.10 + .16 * hand) * k; const far = hypot(camera.position.x - w[0], camera.position.z - w[2]);
      words.position.set(w[0], w[1] + .60, w[2]); words.material.opacity = k * smooth(.22, .04, at) * smooth(24, 17, far); const q = clamp(far / 6, .8, 2.4 * min(1, .25 + .75 * camera.aspect)); words.scale.set(1.75 * q, .4375 * q, 1);
      keepInView(words, camera);
      // the arrow: along the path, then down at the records or the stove; its flat side turned to whoever is looking, nudging forward as it goes
      const last = smooth(.80, 1, at); PATH.getTangent(min(at, .93), dir); dir.y = 0; dir.normalize().multiplyScalar(1 - last); dir.x += A.aim * last; dir.y += .10 * (1 - last) - .80 * last; dir.normalize(); const o0 = toWorld(0, 0, 0), a1 = toWorld(dir.x, dir.y, dir.z); dir.set(a1[0] - o0[0], a1[1] - o0[1], a1[2] - o0[2]).normalize();
      const nudge = pow(.5 + .5 * sin(t * 4.2), 2) * .13; arrow.position.set(w[0], w[1] - .86 + .30 * last, w[2]).addScaledVector(dir, nudge + .10); eye.copy(camera.position).sub(arrow.position); eye.y += 2.2; side.crossVectors(dir, eye).normalize(); up.crossVectors(side, dir).normalize(); basis.makeBasis(side, dir, up); arrow.quaternion.setFromRotationMatrix(basis); arrow.scale.setScalar(clamp(far / 9, .9, 1.5) * (1 - .35 * last)); arrow.visible = halo.visible = k > 0;
      go.uGo.value = k * smooth(.75, .45, at);
    },
  };
}
