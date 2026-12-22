// ══ PRODUCT-MODEL PARTS ══
// Shared modelling kit for the bespoke objects (TV, drum machine, record crate). Exhibits reach
// it as `core.parts`. Everything is real geometry merged by material, so a model with hundreds of
// small parts still costs only a handful of draw calls.
import { Merger, roundedBox, frameMoulding } from './geometry.js';
const THREE = window.THREE;

export { roundedBox, frameMoulding };
export const rgb = (hex) => [(hex >> 16 & 255) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255];

// Skin a stack of equal-length rings (each [[x,y,z],...]). Repeating a ring gives a hard edge.
export function stack(rings, capTop = true, capBottom = false) {
  const n = rings[0].length, pos = [], uv = [], idx = [];
  rings.forEach((r, j) => r.forEach((p, i) => { pos.push(p[0], p[1], p[2]); uv.push(i / n, j / (rings.length - 1)); }));
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < n; i++) {
    const a = j * n + i, b = j * n + (i + 1) % n;
    idx.push(a, a + n, b, b, a + n, b + n);
  }
  const cap = (ring, up) => {
    const c = pos.length / 3, m = [0, 0, 0];
    ring.forEach(p => { m[0] += p[0] / n; m[1] += p[1] / n; m[2] += p[2] / n; });
    pos.push(...m); uv.push(0.5, 0.5);
    ring.forEach(p => { pos.push(...p); uv.push(0.5, 0.5); });
    for (let i = 0; i < n; i++) { const a = c + 1 + i, b = c + 1 + (i + 1) % n; idx.push(c, ...(up ? [b, a] : [a, b])); }
  };
  if (capTop) cap(rings[rings.length - 1], true);
  if (capBottom) cap(rings[0], false);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// Rounded-rectangle ring in the XZ plane at height y.
export function rrRing(w, d, r, y, k = 5) {
  const out = []; r = Math.min(r, w / 2, d / 2);
  [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([sx, sz], q) => {
    for (let i = 0; i <= k; i++) {
      const a = (q + i / k) * Math.PI / 2;
      out.push([sx * (w / 2 - r) + Math.cos(a) * r, y, sz * (d / 2 - r) + Math.sin(a) * r]);
    }
  });
  return out;
}
// Loft through rounded-rect sections [w, d, r, y].
export const loft = (secs, k, top, bottom) => stack(secs.map(s => rrRing(s[0], s[1], s[2], s[3], k)), top, bottom);

// Moulded key / button: slight draft on the walls, soft shoulder, flat top. Base sits at y = 0.
export function keycap(w, d, h, r = 0.02) {
  const s = h * 0.3;
  return loft([[w, d, r, 0], [w * 0.985, d * 0.97, r, h - s], [w * 0.975 - s * 0.5, d * 0.96 - s * 0.5, r, h - s * 0.28],
    [w * 0.97 - s * 1.7, d * 0.95 - s * 1.7, r * 0.8, h], [w * 0.97 - s * 1.7, d * 0.95 - s * 1.7, r * 0.8, h]], 4);
}

// Cushioned rubber pad, centred on its own origin, with a gently crowned top.
export function cushion(w, d, h, r, crown) {
  const secs = [[w, d, r, -h / 2], [w, d, r, h * 0.12]];
  for (let i = 1; i <= 3; i++) { const a = i / 3 * Math.PI / 2, s = h * 0.38; secs.push([w - 2 * s * (1 - Math.cos(a)), d - 2 * s * (1 - Math.cos(a)), r, h * 0.12 + Math.sin(a) * s]); }
  const [w1, d1] = secs[secs.length - 1];
  [0.72, 0.4, 0.12].forEach(t => secs.push([w1 * t, d1 * t, r * t, h / 2 + crown * (1 - t * t)]));
  return loft(secs, 5);
}

// Turned knob on the +Y axis: chamfered base, `flutes` finger grooves up the skirt, dished top.
export function flutedKnob(r, h, flutes = 24, depth = 0.07, dish = 0.12) {
  const seg = flutes * 4, prof = [[1, 0, 0], [1, 0.10, 0], [0.97, 0.16, 1], [0.93, 0.80, 1], [0.90, 0.90, 0.5],
    [0.84, 0.98, 0], [0.76, 1, 0], [0.76, 1, 0], [0.70, 1 - dish, 0], [0.35, 1 - dish * 1.3, 0]];
  return stack(prof.map(([q, y, f]) => {
    const ring = [];
    for (let i = 0; i < seg; i++) {
      const a = i / seg * Math.PI * 2, R = r * q * (1 - depth * f * (0.5 - 0.5 * Math.cos(a * flutes)));
      ring.push([Math.cos(a) * R, y * h, Math.sin(a) * R]);
    }
    return ring;
  }));
}

// Pan-head screw on +Y (head only).
export const screwHead = (r) => stack([[1, 0], [1, 0.25], [0.86, 0.48], [0.5, 0.62], [0.2, 0.66]].map(([q, y]) =>
  Array.from({ length: 12 }, (_, i) => { const a = i / 12 * Math.PI * 2; return [Math.cos(a) * r * q, y * r, Math.sin(a) * r * q]; })));

// Box-project UVs. `along(nx,ny,nz,x,y,z)` may return true to run the grain (V) along X.
export function boxUV(geo, scale, along) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ay >= ax && ay >= az) { u = z; v = x; } else if (ax >= az) { u = z; v = y; } else if (along && along(x, y)) { u = y; v = x; } else { u = x; v = y; }
    uv[i * 2] = u * scale; uv[i * 2 + 1] = v * scale;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

// Collects parts per material; each part carries its own colour as a vertex attribute.
const _o = new THREE.Object3D();
export class Kit {
  constructor() { this.bins = {}; }
  add(bin, geo, hex, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    _o.position.set(x, y, z); _o.rotation.set(rx, ry, rz); _o.updateMatrix();
    (this.bins[bin] = this.bins[bin] || new Merger({ color: 3 })).add(geo, _o.matrix, { color: rgb(hex) });
    return this;
  }
  into(group, mats) {
    for (const k in this.bins) group.add(new THREE.Mesh(this.bins[k].build(), mats[k]));
    this.bins = {};
    return group;
  }
}

// A small photographic studio (soft overhead, side strips, dark floor) prefiltered once. It is what
// makes knobs, chrome and lacquer read as real materials instead of flat colour in a dark room.
let _env = null, _warmer = null;
function studioScene() {
  const s = new THREE.Scene(), geo = new THREE.PlaneGeometry(1, 1), mats = [];
  const panel = (r, g, b, w, h, x, y, z) => {
    const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }); m.color.setRGB(r, g, b); mats.push(m);
    const q = new THREE.Mesh(geo, m); q.scale.set(w, h, 1); q.position.set(x, y, z); q.lookAt(0, 0, 0); s.add(q);
  };
  const room = new THREE.Mesh(new THREE.SphereGeometry(20, 24, 12), new THREE.MeshBasicMaterial({ color: 0x15120f, side: THREE.BackSide }));
  s.add(room); mats.push(room.material);
  panel(3.2, 2.9, 2.5, 9, 5, 0, 9, 3);        // overhead softbox
  panel(2.2, 1.9, 1.6, 1.6, 10, -10, 2, 4);   // left strip
  panel(1.1, 1.2, 1.4, 1.2, 9, 10, 1, 2);     // cool right strip
  panel(0.9, 0.7, 0.5, 12, 1.4, 0, -1, -11);  // low warm rim behind
  return { s, dispose() { geo.dispose(); room.geometry.dispose(); mats.forEach(m => m.dispose()); } };
}
// The prefilter's own shaders are the slowest in the app to link (200–500 ms), so start them early.
// It writes RGBE targets, which is baked into the programs — hence the stand-in render target.
export function warmStudio(renderer, warmer) {
  _warmer = warmer;
  const rt = new THREE.WebGLRenderTarget(4, 4, { encoding: THREE.RGBEEncoding });
  renderer.setRenderTarget(rt);
  warmer.warm([studioScene().s], { bare: true, draw: false, toneMapping: THREE.NoToneMapping });
  warmer.deferred(() => warmer.hold(new THREE.PMREMGenerator(renderer)));
  renderer.setRenderTarget(null);
}
export function studioEnv(renderer) {
  if (_env) return _env;
  if (_warmer) _warmer.flush();
  const { s, dispose } = studioScene();
  const gen = new THREE.PMREMGenerator(renderer);
  _env = gen.fromScene(s, 0.02).texture;
  gen.dispose(); dispose();
  return _env;
}
export const paint = (renderer, roughness, metalness, envMapIntensity = 0.6, extra) => new THREE.MeshStandardMaterial(
  { color: 0xffffff, vertexColors: true, roughness, metalness, envMap: studioEnv(renderer), envMapIntensity, ...extra });

// Straight-grained hardwood, grain along V. Returns { map, bump }; boards vary by UV offset + tint.
export function woodGrain(seed, dark, mid, light) {
  const S = 512, mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c; };
  const cm = mk(), cb = mk(), x = cm.getContext('2d'), b = cb.getContext('2d');
  let s = seed; const rnd = () => ((s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
  x.fillStyle = mid; x.fillRect(0, 0, S, S); b.fillStyle = '#999'; b.fillRect(0, 0, S, S);
  const line = (c, gx, amp, ph, w, style) => {                    // every wave has a whole period, so it tiles
    c.strokeStyle = style; c.lineWidth = w;
    for (const o of [0, gx < 40 ? S : -S]) {
      c.beginPath();
      for (let yy = 0; yy <= S; yy += 16) { const q = yy / S * Math.PI * 2, X = gx + o + Math.sin(q + ph) * amp + Math.sin(q * 2 + ph * 3) * amp * 0.35; yy ? c.lineTo(X, yy) : c.moveTo(X, yy); }
      c.stroke();
    }
  };
  for (let i = 0; i < 26; i++) { x.globalAlpha = 0.10 + rnd() * 0.16; line(x, rnd() * S, 9, rnd() * 6, 8 + rnd() * 30, rnd() < 0.55 ? dark : light); }
  for (let i = 0; i < 300; i++) {
    const gx = rnd() * S, ph = gx * 0.012, w = 0.4 + rnd() * 1.3, dk = rnd() < 0.62;
    x.globalAlpha = 0.10 + rnd() * 0.30; line(x, gx, 7, ph, w, dk ? dark : light);
    if (dk) { b.globalAlpha = 0.22; line(b, gx, 7, ph, w, '#333'); }
  }
  x.globalAlpha = 0.5; x.fillStyle = dark; b.globalAlpha = 0.5; b.fillStyle = '#222';   // open pores
  for (let i = 0; i < 1500; i++) { const px = rnd() * S, py = rnd() * S, l = 3 + rnd() * 12; x.fillRect(px, py, 0.8, l); b.fillRect(px, py, 0.8, l); }
  const tex = (c) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
  return { map: tex(cm), bump: tex(cb) };
}
