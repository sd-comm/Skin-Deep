// ══ THE MARKER ══ — the hall signals an exhibition with a floating cut-glass solid and one slim ring. Out in a mosque the
// same sign is carved: an eight-pointed star, facets of marble and sandstone, lamplight in the seams, a marble ring.
const THREE = window.THREE, TAU = Math.PI * 2, { sin, cos, min, max, hypot, exp } = Math, ease = (t) => { t = max(0, min(1, t)); return t * t * (3 - 2 * t); };
const SAND = 1, MARB = 3, SEAM = 2;                             // finishes as in tools/mosques/kit.mjs; SEAM marks the lit channels
const Y = 1.95, R0 = 0.52, R1 = 0.398, H = 0.19;                // how high it hovers over the floor; the star's points, its hollows (two squares crossed), its depth either way

function pack(tris) {                                           // [points, normal, finish, seam] → the attributes frameMaterial reads
  const P = [], N = [], G = [], K = []; for (const [p, n, m, seam, tint] of tris) { const u = p[1].clone().sub(p[0]).normalize(), w = new THREE.Vector3().crossVectors(n, u); for (let i = 1; i < p.length - 1; i++) for (const q of [p[0], p[i], p[i + 1]]) { P.push(q.x, q.y, q.z); N.push(n.x, n.y, n.z); const d = q.clone().sub(p[0]); G.push(d.dot(u) + tint * 3, d.dot(w)); K.push(m, tint, 1, seam); } }
  const g = new THREE.BufferGeometry(), F = (a, k) => new THREE.Float32BufferAttribute(a, k); g.setAttribute('position', F(P, 3)); g.setAttribute('normal', F(N, 3)); g.setAttribute('uv', F(G, 2)); g.setAttribute('aG', F(G, 2)); g.setAttribute('aK', F(K, 4)); return g;
}
function starGeometry() {
  const T = [], V = (x, y, z) => new THREE.Vector3(x, y, z), rim = (i) => { const a = i / 16 * TAU, r = i % 2 ? R1 : R0; return V(cos(a) * r, 0, sin(a) * r); };
  const face = (p, m, seam, tint) => { const n = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0])).normalize(); T.push([p, n, m, seam, tint]); };
  for (let i = 0; i < 16; i++) for (const e of [1, -1]) {
    let t = [V(0, H * e, 0), rim(i + (e > 0 ? 1 : 0)), rim(i + (e > 0 ? 0 : 1))]; const n = t[1].clone().sub(t[0]).cross(t[2].clone().sub(t[0])).normalize(), tint = 0.40 + 0.25 * ((i * 5 + (e > 0 ? 0 : 3)) % 7) / 7;
    // step in from every edge by d, and up or down by h
    const L = [t[1].distanceTo(t[2]), t[2].distanceTo(t[0]), t[0].distanceTo(t[1])], per = L[0] + L[1] + L[2], c = V(0, 0, 0); t.forEach((q, k) => c.addScaledVector(q, L[k] / per)); const inr = 2 * (t[1].clone().sub(t[0]).cross(t[2].clone().sub(t[0])).length() / 2) / per;
    const inset = (d, h) => t.map(q => q.clone().lerp(c, d / inr).addScaledVector(n, h)), A = inset(0, 0), B = inset(0.0035, 0), C = inset(0.0050, -0.006), D = inset(0.0105, -0.006), E = inset(0.0125, 0.001), F = inset(0.0175, 0.004);
    for (let k = 0; k < 3; k++) { const j = (k + 1) % 3; for (const [a, b, m, seam] of [[A, B, SAND, 0], [B, C, SAND, SEAM], [C, D, SAND, SEAM], [D, E, i % 2 === (e > 0 ? 0 : 1) ? MARB : SAND, 0], [E, F, i % 2 === (e > 0 ? 0 : 1) ? MARB : SAND, 0]]) face([a[k], a[j], b[j], b[k]], m, seam, tint); } face(F, i % 2 === (e > 0 ? 0 : 1) ? MARB : SAND, 0, tint);
  }
  // a turned boss where the facets meet, eight-sided, front and back
  const prof = [[0.118, 0.140], [0.112, 0.170], [0.096, 0.176], [0.090, 0.168], [0.078, 0.168], [0.070, 0.190], [0.040, 0.206]]; for (const e of [1, -1]) { const at = (k, i) => { const a = (i + 0.5) / 8 * TAU; return V(cos(a) * prof[k][0], prof[k][1] * e, sin(a) * prof[k][0]); };
    for (let i = 0; i < 8; i++) for (let k = 0; k < prof.length - 1; k++) { const q = [at(k, i), at(k, i + 1), at(k + 1, i + 1), at(k + 1, i)]; if (e > 0) q.reverse(); face(q, k < 3 ? SAND : MARB, k === 3 ? SEAM : 0, 0.55); }
    const cap = Array.from({ length: 8 }, (_, i) => at(prof.length - 1, i)); if (e > 0) cap.reverse(); face(cap, MARB, 0, 0.6); }
  return pack(T).rotateX(Math.PI / 2);                          // stood upright, so it is a star you see
}
function ringGeometry(lite) {
  const a = new THREE.TorusGeometry(0.70, 0.0075, 8, lite ? 48 : 96), b = new THREE.SphereGeometry(0.024, 14, 10).translate(0.70, 0, 0), P = [], N = [], I = []; for (const g of [a, b]) { const o = P.length / 3; P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); for (const i of g.index.array) I.push(o + i); g.dispose(); }
  const n = P.length / 3, g = new THREE.BufferGeometry(), F = (q, k) => new THREE.Float32BufferAttribute(q, k), uv = new Float32Array(n * 2), k = new Float32Array(n * 4); for (let i = 0; i < n; i++) { uv[i * 2] = P[i * 3] * 0.6; uv[i * 2 + 1] = P[i * 3 + 1] * 0.6; k.set([MARB, 0.62, 1, 0], i * 4); } g.setAttribute('position', F(P, 3)); g.setAttribute('normal', F(N, 3)); g.setAttribute('uv', F(uv, 2)); g.setAttribute('aG', F(uv, 2)); g.setAttribute('aK', F(k, 4)); g.setIndex(I); return g;
}

//   at { x, y, z }  the floor beneath it      size, glow      shade  from moving-shade.js      flock  birds that should fly round it, if any
// It casts nothing on the paving: under a sign that never leaves, a shadow reads as a stain.
//   material(uniforms)  the finish it is carved in     share(key, make)  keeps one copy of what several markers have in common
export function makeMarker({ scene, owned, lite, hideInMirror, S, share }, { at, size = 1.22, glow = 1, shade, flock, material }) {
  const own = (g) => { owned.push(g); return g; }, geos = [share('star', () => own(starGeometry())), share('star ring', () => own(ringGeometry(lite)))], u = { ...S, ...shade.uniforms, uShow: { value: 1 }, uLamp: { value: 0 } }, mat = own(material(u)), group = new THREE.Group(), [star, ring] = geos.map(g => new THREE.Mesh(g, mat));
  const tex = share('halo', () => { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d'), gr = c.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,214,160,0.9)'); gr.addColorStop(0.4, 'rgba(255,186,120,0.34)'); gr.addColorStop(1, 'rgba(255,170,100,0)'); c.fillStyle = gr; c.fillRect(0, 0, 64, 64); return own(new THREE.CanvasTexture(cv)); });
  const halo = new THREE.Sprite(own(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }))); halo.scale.setScalar(2.3); halo.renderOrder = 3;
  group.add(star, ring, halo); scene.add(group); hideInMirror.push(group); ring.rotation.set(1.25, 0, 0.5);
  const y0 = at.y + Y, screen = { on: true, x: at.x, y: y0, z: at.z, ax: 1, az: 0, hw: 0.3, hh: 0.4 }; flock?.screens.push(screen);
  let here = 1, t = at.x, face = 0;                             // no two sway in step
  return {
    group, get here() { return ease(here); },
    // away: its exhibition is open; it lifts off with the birds, and settles again as they come down
    update(dt, away, camera) {
      t += dt; here = max(0, min(1, here + (away ? -dt / 0.8 : dt / 1.7))); const s = ease(here), o = S.uOrb.value, near = max(0, 1 - hypot(o.x - at.x, o.z - at.z) / 9); star.visible = ring.visible = halo.visible = here > 0; screen.on = !away && here > 0.4; if (here <= 0) return;
      group.position.set(at.x, y0 + sin(t * 1.3) * 0.09 + (1 - s) * 2.1, at.z); group.scale.setScalar(size * (0.75 + 0.25 * s));
      let d = Math.atan2(camera.position.x - at.x, camera.position.z - at.z) - face; d -= TAU * Math.round(d / TAU); face += d * (1 - exp(-dt * 1.6)); star.rotation.set(0.10 * sin(t * 0.43), face + 0.62 * sin(t * 0.42), t * 0.05);      // sways, but keeps its face to the visitor
      ring.rotation.y = t * 0.36; ring.rotation.z = 0.5 + t * 0.22;
      const eye = min(1, 0.62 / max(0.1, S.uExposure.value));   // indoors the eye opens up; the lamp in it shouldn't flare
      u.uShow.value = ease(here * 1.3); u.uLamp.value = (1.6 + near * 3.2) * (0.92 + 0.08 * sin(t * 1.9)) * s * eye * glow; halo.material.opacity = (0.16 * glow + near * 0.22) * s; screen.y = group.position.y;
    },
  };
}
