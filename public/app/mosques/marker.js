// ══ THE MARKERS ══ — the main hall's own pieces, brought out into the mosque, so a visitor who has opened one there knows what these are:
// the same bevelled solids in the same glass, lamp inside, one slim bronze ring. Bigger and brighter, because they have to be seen across a
// courtyard in the sun. Each place has its own solid and colour. Over it a caption; under it an arrow and a ring on the ground that say
// where to stand. Plain geometry only: the lotus, lantern, kite, crescent, hand and bicycle are all Indian party symbols.
import { S as SS, COMMON } from './stone.js';
import { STUDIO } from '../world/shading.js';
import { pieceGeometry } from '../world/pieces.js';
import { caption, glow, merge, arrow, keepInView } from './signs.js';
const THREE = window.THREE, TAU = Math.PI * 2, { sin, cos, min, max, hypot, exp, pow, PI } = Math, ease = (t) => { t = max(0, min(1, t)); return t * t * (3 - 2 * t); };
const GLASS = 0, BRONZE = 1, IVORY = 2, MARK = 3;              // finishes; MARK is the arrow's
const Y = 2.0;                                                 // how high it hovers over the floor
const plain = (g) => g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
const ringGeometry = (r, lite) => merge([[new THREE.TorusGeometry(r, 0.0075, 10, lite ? 56 : 112), BRONZE], [new THREE.SphereGeometry(0.021, 16, 12).translate(r, 0, 0), BRONZE]]);

const material = (uniforms) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...SS, ...uniforms }, side: THREE.DoubleSide,
  vertexShader: 'precision highp float; in vec3 position, normal; in float aK; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; uniform vec3 cameraPosition; out vec3 vP, vN, vO, vVo; flat out float vK; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; vN = mat3(modelMatrix) * normal; vO = position; vVo = normalize(transpose(mat3(modelMatrix)) * (cameraPosition - p.xyz)); vK = aK; gl_Position = projectionMatrix * viewMatrix * p; }',
  fragmentShader: `${COMMON} ${STUDIO} precision highp sampler2DShadow; uniform sampler2DShadow uShadow; uniform mat4 uShadowM; uniform vec3 cameraPosition, uTint, uDeep, uSign; uniform float uShow, uIn, uCall, uEye; in vec3 vP, vN, vO, vVo; flat in float vK; out vec4 c;
    vec3 day(vec3 r) { return mix(vec3(0.46, 0.33, 0.25), mix(vec3(0.95, 1.0, 1.05), vec3(0.42, 0.62, 0.95), smoothstep(0.05, 0.8, r.y)), smoothstep(-0.12, 0.10, r.y)); }
    vec3 around(vec3 r) { return studio(r) + day(r) * 0.55 * (1.0 - uIn); }                  // the hall's lamps, and out of doors the sky and the paving as well
    vec3 inner(vec3 d) { return around(normalize(d + 0.55 * normalize(floor(d * 2.6 + 0.5) + 0.01))); }
    void main() {
      float show = min(uShow, smoothstep(0.7, 1.7, length(cameraPosition - vP))); if (show < 1.0 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= show) discard;
      int k = int(vK + 0.5); vec3 V = normalize(cameraPosition - vP), N = normalize(vN); if (dot(N, V) < 0.0) N = -N; vec3 R = reflect(-V, N); float nv = max(dot(N, V), 0.0), F = 0.05 + 0.95 * pow(1.0 - nv, 5.0);
      vec3 s = (uShadowM * vec4(vP + SUN_DIR * 0.08, 1.0)).xyz; float sun = (s.x < 0.0 || s.y < 0.0 || s.x > 1.0 || s.y > 1.0 ? 1.0 : texture(uShadow, s)) * (1.0 - uIn), nl = max(dot(N, SUN_DIR), 0.0); vec3 H = normalize(V + SUN_DIR), l = uOrb.xyz - vP, orb = vec3(1.0, 0.56, 0.24) * uOrb.w / (0.4 + dot(l, l)), col;
      if (k == ${GLASS}) {                                                   // makeGemMaterial in world/shading.js, with more light in the lamp
        vec3 body = vec3(inner(refract(-V, N, 0.645)).r, inner(refract(-V, N, 0.660)).g, inner(refract(-V, N, 0.675)).b), absorb = mix(uTint, uDeep, 0.40 + 0.40 * (1.0 - nv)), x = cross(vO, normalize(vVo)); float core = exp(-dot(x, x) * 26.0);
        col = absorb * body * body * 2.6 + (uDeep * 0.55 + uTint * core * 0.50) * (0.55 + 0.75 * uCall) + around(R) * (F * 1.3 + 0.07) + SUN_E * sun * pow(max(dot(N, H), 0.0), 260.0) * 0.4 + orb * pow(max(dot(R, normalize(l)), 0.0), 40.0);
      } else { vec3 light = day(vec3(N.x, 0.35 * N.y + 0.2, N.z)) * (1.0 - 0.6 * uIn) * 0.95 + SUN_E * nl * sun * 0.30 + orb * (0.25 + 0.75 * max(0.0, dot(N, normalize(l))));
        if (k == ${BRONZE}) col = vec3(0.80, 0.62, 0.43) * (around(R) * 1.15 + light * 0.10 + 0.10 * uCall); else if (k == ${MARK}) col = uSign * (light * 0.6 + 0.35 + 0.35 * uCall); else col = vec3(0.86, 0.80, 0.69) * (light + 0.10 + 0.22 * uCall); }
      c = vec4(film(haze(col * uEye, vP, cameraPosition)), 1.0); }` });
const ground = (u) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, uniforms: { uTime: SS.uTime, ...u }, vertexShader: 'varying vec2 vQ; void main() { vQ = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying vec2 vQ; uniform float uTime, uGo, uR; uniform vec3 uMark; void main() { float r = length(vQ) * uR, e = fwidth(r) + 0.004, a = atan(vQ.y, vQ.x), n = 16.0, t = abs(fract(a / 6.2831853 * n) - 0.5) * 6.2831853 / n * r, beat = fract(uTime * 0.45);
      float line = smoothstep(0.055 + e, 0.055 - e, abs(r - uR * 0.93)), edge = smoothstep(0.10 + e, 0.10 - e, abs(r - uR * 0.93)), d = r - uR * 0.76 - t * 0.85, v = smoothstep(0.075 + e, 0.075 - e, abs(d)) * smoothstep(0.24, 0.23, t), ve = smoothstep(0.12 + e, 0.12 - e, abs(d)) * smoothstep(0.28, 0.27, t), rr = uR * (0.93 - 0.55 * beat), pulse = smoothstep(0.22, 0.0, abs(r - rr)) * (1.0 - beat) * 0.55;
      float m = max(line, v); gl_FragColor = vec4(mix(mix(vec3(0.20, 0.09, 0.05), uMark, max(m, pulse)), vec3(1.0, 0.97, 0.88), m), uGo * max(max(m * 0.95, max(edge, ve) * 0.40), pulse * 0.6)); }` });      // a rim to step over, and darts that point in at it

const SOLIDS = {                                               // kinds as in world/pieces.js; tint and deep as the hall gives its pieces; scale brings them all to about a metre and a half
  octa: { tint: 0x88ddff, deep: 0x0a4fc0, scale: 2.05, mark: [0.10, 0.42, 0.85], ground: 'rgba(12,30,84,0.93)' },
  dodeca: { tint: 0xcc99ff, deep: 0x5a18c0, scale: 2.35, mark: [0.50, 0.25, 0.85], ground: 'rgba(52,22,92,0.93)' },
  ring: { tint: 0x86e6f0, deep: 0x067c94, scale: 1.95, mark: [0.10, 0.62, 0.64], ground: 'rgba(6,62,70,0.94)' },
};

//   at { x, y, z }  the floor beneath it      r  how near it opens      indoors      flock  birds that should fly round it, if any
//   y  how high it hovers      under  something hangs over it: the caption stays smaller and stands a little in front
//   solid  octa | dodeca | ring      size      title  what the caption says is here
// It casts nothing on the paving: under a sign that never leaves, a shadow reads as a stain.
//   share(key, make)  keeps one copy of what several markers have in common
const opened = new Set();                                      // for as long as the page is open, so coming back doesn't start again
export function makeMarker({ scene, owned, lite, hideInMirror, S, share, site }, { at, r = 3.8, size = 1, indoors = false, flock, y = Y, under = false, solid = 'octa', title = 'Photo exhibition' }) {
  const A = SOLIDS[solid], id = `${site} ${title}`, own = (g) => { owned.push(g); return g; }, V = (q) => ({ value: new THREE.Vector3(...q) }), go = { uGo: { value: 0 }, uR: { value: r }, uMark: V(A.mark) };
  const u = { uShow: { value: 1 }, uIn: { value: indoors ? 1 : 0 }, uCall: { value: 0 }, uEye: { value: 1 }, uTint: { value: new THREE.Color(A.tint).convertSRGBToLinear() }, uDeep: { value: new THREE.Color(A.deep).convertSRGBToLinear() }, uSign: V(A.mark) }, mat = own(material(u)), mesh = (k, make) => { const m = new THREE.Mesh(share(k, () => own(make())), mat); m.frustumCulled = false; return m; };
  const body = mesh('solid ' + solid, () => merge([[plain(pieceGeometry(solid).gem), GLASS]])), ring = mesh('marker ring ' + solid, () => ringGeometry(pieceGeometry(solid).ringR, lite)), point = mesh('marker arrow', () => { const g = arrow(MARK, IVORY); g.attributes.uv.array.fill(0); return g; }), group = new THREE.Group(), words = ['walk up and open it', 'opened \u2713  open it again'].map(q => own(caption(title, q, A.ground)));
  const sprite = (map, o) => { const s = new THREE.Sprite(own(new THREE.SpriteMaterial({ map, transparent: true, opacity: 0, depthWrite: false, ...o }))); s.renderOrder = 3; return s; };
  const halo = sprite(share('halo', () => own(glow())), { blending: THREE.AdditiveBlending }), sign = sprite(words[opened.has(id) ? 1 : 0], {}), disc = new THREE.Mesh(own(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-PI / 2)), own(ground(go))); halo.scale.setScalar(2.6); sign.center.set(0.5, 0); sign.renderOrder = 60; sign.frustumCulled = false; disc.position.set(at.x, at.y + 0.03, at.z); disc.renderOrder = 2;
  group.add(body, ring, halo); for (const o of [group, point, sign, disc]) { scene.add(o); hideInMirror.push(o); }
  const y0 = at.y + y, screen = { on: true, x: at.x, y: y0, z: at.z, ax: 1, az: 0, hw: 0.45, hh: 0.55 }; flock?.screens.push(screen);
  let here = 1, t = at.x, face = 0;                             // no two sway in step
  return {
    group, get here() { return ease(here); }, get done() { return opened.has(id); },
    seen() { opened.add(id); sign.material.map = words[1]; },
    // away: its exhibition is open; it lifts off with the birds, and settles again as they come down
    update(dt, away, camera) {
      t += dt; here = max(0, min(1, here + (away ? -dt / 0.8 : dt / 1.7))); const s = ease(here), o = S.uOrb.value, by = hypot(o.x - at.x, o.z - at.z), near = max(0, 1 - by / 11), on = here > 0; group.visible = point.visible = sign.visible = disc.visible = on; screen.on = !away && here > 0.4; if (!on) return;
      const far = hypot(camera.position.x - at.x, camera.position.z - at.z), grow = max(1, min(1.45, far / 24)); group.position.set(at.x, y0 + sin(t * 1.3) * 0.08 + (1 - s) * 2.1 + (grow - 1) * 0.6, at.z); group.scale.setScalar(size * A.scale * grow * (0.75 + 0.25 * s));      // a little larger from across the court
      let d = Math.atan2(camera.position.x - at.x, camera.position.z - at.z) - face; d -= TAU * Math.round(d / TAU); face += d * (1 - exp(-dt * 1.6)); if (solid === 'ring') body.rotation.set(0.16 * sin(t * 0.5), face + 0.55 * sin(t * 0.38), t * 0.25); else body.rotation.set(t * 0.21, t * 0.36, 0); ring.rotation.set(1.25, t * 0.36, 0.5 + t * 0.22);      // turning like the hall's; the ring keeps its open side to the visitor, or it reads as a slab
     
      u.uEye.value = indoors ? 0.62 / max(0.1, S.uExposure.value) : 1; u.uShow.value = ease(here * 1.3); u.uCall.value = (0.35 + 0.65 * near) * (0.90 + 0.10 * sin(t * 2.2)) * s; halo.material.opacity = (0.16 + near * 0.16) * s * (indoors ? 0.55 : 1); screen.y = group.position.y;
      const nudge = pow(0.5 + 0.5 * sin(t * 4.2), 2) * 0.13, top = group.position.y + size * grow * 0.86; point.position.set(at.x, at.y + 0.72 - nudge, at.z); point.rotation.set(0, face, PI, 'YXZ'); point.scale.setScalar(0.62 * (1 + (grow - 1) * 0.8));
      const q = max(0.8, min((under ? 2.2 : 3.4) * min(1, 0.35 + 0.65 * camera.aspect), far / 6.2)); { const k = under ? min(1.1, far * 0.2) / max(0.1, far) : 0; sign.position.set(at.x + (camera.position.x - at.x) * k, top + 0.06, at.z + (camera.position.z - at.z) * k); } sign.scale.set(1.75 * q, 0.4375 * q, 1); sign.material.opacity = s * max(0, min(1, (62 - far) / 8)) * max(0, min(1, (far - 1.6) / 1.2)); keepInView(sign, camera); go.uGo.value = s * max(0, min(1, (46 - far) / 10));
    },
  };
}
