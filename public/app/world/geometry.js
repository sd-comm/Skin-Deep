// ══ WORLD GEOMETRY HELPERS ══
const THREE = window.THREE;

// Merge many small parts into one indexed BufferGeometry so a whole structure is one draw call.
// `extra` names per-part constant attributes, e.g. { aGlow: 3 }; add() takes their values.
export class Merger {
  constructor(extra = {}) {
    this.extra = extra;
    this.pos = []; this.nor = []; this.uv = []; this.idx = []; this.n = 0;
    this.ex = {}; for (const k in extra) this.ex[k] = [];
  }
  add(geo, matrix, values = {}, uvScale) {
    // Raw arrays + inlined maths: this runs for every vertex in the app while the splash is up.
    const p = geo.attributes.position, P = p.array, N = geo.attributes.normal.array, u = geo.attributes.uv;
    const m = (matrix || _I).elements, k = _nm.getNormalMatrix(matrix || _I).elements;
    const { pos, nor, uv } = this, su = uvScale ? uvScale[0] : 1, sv = uvScale ? uvScale[1] : 1;
    for (let i = 0, j = 0; i < p.count; i++, j += 3) {
      const x = P[j], y = P[j + 1], z = P[j + 2], a = N[j], b = N[j + 1], c = N[j + 2];
      pos.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);
      const nx = k[0] * a + k[3] * b + k[6] * c, ny = k[1] * a + k[4] * b + k[7] * c, nz = k[2] * a + k[5] * b + k[8] * c;
      const l = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
      nor.push(nx * l, ny * l, nz * l);
      uv.push(u ? u.array[i * 2] * su : 0, u ? u.array[i * 2 + 1] * sv : 0);
    }
    for (const key in this.extra) {
      const val = values[key], out = this.ex[key];
      if (this.extra[key] === 1) for (let i = 0; i < p.count; i++) out.push(val || 0);
      else for (let i = 0; i < p.count; i++) out.push(val[0], val[1], val[2]);
    }
    if (geo.index) for (let i = 0; i < geo.index.count; i++) this.idx.push(geo.index.getX(i) + this.n);
    else for (let i = 0; i < p.count; i++) this.idx.push(i + this.n);
    this.n += p.count;
    geo.dispose();
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    for (const k in this.extra) g.setAttribute(k, new THREE.Float32BufferAttribute(this.ex[k], this.extra[k]));
    g.setIndex(this.idx);
    return g;
  }
}
const _I = new THREE.Matrix4(), _nm = new THREE.Matrix3();

export function mat4(x, y, z, ry = 0, sx = 1, sy = sx, sz = sx) {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(sx, sy, sz));
}

// ── Polyhedra ──
// Recover the true polygon faces of a convex solid from three's triangle soup.
function polyFaces(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position;
  const verts = [], faces = new Map();
  const vid = (v) => {
    let i = verts.findIndex(w => w.distanceToSquared(v) < 1e-8);
    if (i < 0) { i = verts.length; verts.push(v.clone()); }
    return i;
  };
  const t = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < p.count; i += 3) {
    t.forEach((v, k) => v.fromBufferAttribute(p, i + k));
    const n = t[1].clone().sub(t[0]).cross(t[2].clone().sub(t[0])).normalize();
    let f = [...faces.values()].find(o => o.n.dot(n) > 0.9999);
    if (!f) { f = { n, ids: new Set() }; faces.set(faces.size, f); }
    t.forEach(v => f.ids.add(vid(v)));
  }
  const out = [...faces.values()].map(f => {
    const ids = [...f.ids], c = new THREE.Vector3();
    ids.forEach(i => c.add(verts[i])); c.divideScalar(ids.length);
    const x = verts[ids[0]].clone().sub(c).normalize(), y = f.n.clone().cross(x);
    ids.sort((a, b) => {
      const A = verts[a].clone().sub(c), B = verts[b].clone().sub(c);
      return Math.atan2(A.dot(y), A.dot(x)) - Math.atan2(B.dot(y), B.dot(x));
    });
    return { n: f.n, ids, c };
  });
  if (g !== geo) g.dispose();
  return { verts, faces: out };
}

// Cut-stone version of a convex solid: every edge and corner gets its own flat bevel facet.
export function bevelSolid(geo, k = 0.14) {
  const { verts, faces } = polyFaces(geo);
  const pos = [], nor = [];
  const poly = (pts) => {                                  // fan, wound to face outward
    const c = new THREE.Vector3(); pts.forEach(p => c.add(p)); c.divideScalar(pts.length);
    const n = pts[1].clone().sub(pts[0]).cross(pts[2].clone().sub(pts[0])).normalize();
    if (n.dot(c) < 0) { pts.reverse(); n.negate(); }
    for (let i = 1; i < pts.length - 1; i++)
      for (const p of [pts[0], pts[i], pts[i + 1]]) { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); }
  };
  const inset = faces.map(f => new Map(f.ids.map(i => [i, verts[i].clone().lerp(f.c, k)])));
  const edges = new Map();
  faces.forEach((f, fi) => {
    poly(f.ids.map(i => inset[fi].get(i).clone()));
    f.ids.forEach((a, j) => {
      const b = f.ids[(j + 1) % f.ids.length], key = Math.min(a, b) + '_' + Math.max(a, b);
      if (edges.has(key)) {
        const g = edges.get(key);
        poly([inset[fi].get(a), inset[fi].get(b), inset[g].get(b), inset[g].get(a)].map(p => p.clone()));
      } else edges.set(key, fi);
    });
  });
  verts.forEach((v, i) => {                                // corner caps, ordered around the vertex
    const pts = []; faces.forEach((f, fi) => { if (inset[fi].has(i)) pts.push(inset[fi].get(i).clone()); });
    const ax = v.clone().normalize(), x = pts[0].clone().sub(v); x.addScaledVector(ax, -x.dot(ax)).normalize();
    const y = ax.clone().cross(x);
    pts.sort((A, B) => { const a = A.clone().sub(v), b = B.clone().sub(v); return Math.atan2(a.dot(y), a.dot(x)) - Math.atan2(b.dot(y), b.dot(x)); });
    poly(pts);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.dispose();
  return g;
}

export function flatShade(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  if (g !== geo) geo.dispose();
  return g;
}

// A square bar swept round a ring while it twists — reads as a folded ribbon.
export function twistedRing(R, r, turns, seg = 96) {
  const pos = [], idx = [];
  for (let j = 0; j < 4; j++) for (let i = 0; i <= seg; i++) for (let e = 0; e < 2; e++) {   // one smooth strip per side
    const u = i / seg * Math.PI * 2, w = (j + e) / 4 * Math.PI * 2 + u * turns / 4, q = R + Math.cos(w) * r;
    if (i < seg && !e) { const a = pos.length / 3; idx.push(a, a + 2, a + 1, a + 2, a + 3, a + 1); }
    pos.push(Math.cos(u) * q, Math.sin(u) * q, Math.sin(w) * r);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Slim ring with a single bead, so its rotation can be read.
export function slimRing(R, seg = 96) {
  return new Merger().add(new THREE.TorusGeometry(R, 0.0045, 8, seg))
    .add(new THREE.SphereGeometry(0.014, 12, 8), new THREE.Matrix4().makeTranslation(R, 0, 0)).build();
}

// ── Arches ──
// Two-centred pointed arch: half-width a, springing at y = s, centres c past the middle.
export function archPoints(a, s, c, n = 12) {
  const r = a + c, end = Math.acos(c / r), pts = [];
  for (let i = 0; i <= n; i++) { const t = end * i / n; pts.push([-c + Math.cos(t) * r, s + Math.sin(t) * r]); }
  const left = pts.slice(0, -1).reverse().map(p => [-p[0], p[1]]);
  return [...pts, ...left];                       // right springing → apex → left springing
}
export const archRise = (a, c) => Math.sqrt((a + c) * (a + c) - c * c);

const shapeOf = (pts) => new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));

// Solid between two nested arches (one "order" of a recessed portal), front face at z = 0.
export function archBand(aOut, aIn, s, c, depth, bevel, n) {
  const o = archPoints(aOut, s, c, n), i = archPoints(aIn, s, c, n);
  const g = new THREE.ExtrudeGeometry(shapeOf([[aOut, 0], ...o, [-aOut, 0], [-aIn, 0], ...i.reverse(), [aIn, 0]]),
    { depth: depth - bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: 1 });
  g.translate(0, 0, -depth);
  return g;
}

// Flat wall panel w × h with the arch cut out of it.
export function archWall(w, h, a, s, c, depth, n) {
  const pts = [[w / 2, 0], [w / 2, h], [-w / 2, h], [-w / 2, 0], [-a, 0], ...archPoints(a, s, c, n).reverse(), [a, 0]];
  const g = new THREE.ExtrudeGeometry(shapeOf(pts), { depth, bevelEnabled: false });
  g.translate(0, 0, -depth);
  return g;
}

// The two corner fields between an arch and the rectangle framing it, from the springing line up.
export function spandrel(w, h, a, s, c, n) {
  return new THREE.ShapeGeometry(shapeOf([[w / 2, s], [w / 2, h], [-w / 2, h], [-w / 2, s], [-a, s], ...archPoints(a, s, c, n).reverse(), [a, s]]));
}

export const lathe = (pts, seg) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg);

// Mitred picture-frame moulding around a w × h opening; profile = [[outward, forward], ...].
export function frameMoulding(w, h, profile) {
  const pos = [], idx = [], cs = [[1, 1], [-1, 1], [-1, -1], [1, -1]], P = profile.length;
  for (let s = 0; s < 4; s++) {
    const a = cs[s], b = cs[(s + 1) % 4], base = pos.length / 3;
    for (const c of [a, b]) for (const [o, z] of profile) pos.push(c[0] * (w / 2 + o), c[1] * (h / 2 + o), z);
    for (let i = 0; i < P - 1; i++) { const p = base + i, q = p + P; idx.push(p, p + 1, q, q, p + 1, q + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  return flatShade(g);
}

// Box with softened edges. Drop-in for BoxGeometry: same UV layout and per-face material groups.
export function roundedBox(w, h, d, r, seg = 2) {
  r = Math.min(r, w / 2, h / 2, d / 2);
  const n = seg * 2 + 1, g = new THREE.BoxGeometry(1, 1, 1, n, n, n);
  const p = g.attributes.position, nr = g.attributes.normal, uv = g.attributes.uv;
  const half = [w / 2, h / 2, d / 2], v = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const q = [p.getX(i), p.getY(i), p.getZ(i)].map((x, k) => {         // grid lines → the two corner arcs
      const s = Math.sign(x), j = Math.round((0.5 - Math.abs(x)) * n);  // 0 at the edge … seg at the flat
      return s * (half[k] - r + r * Math.tan((1 - j / seg) * Math.PI / 4));
    });
    c.set(...q.map((x, k) => Math.max(-half[k] + r, Math.min(half[k] - r, x))));
    v.set(...q).sub(c);
    if (v.lengthSq() > 1e-12) v.normalize(); else v.set(nr.getX(i), nr.getY(i), nr.getZ(i));
    const ax = [Math.abs(nr.getX(i)), Math.abs(nr.getY(i)), Math.abs(nr.getZ(i))], sx = nr.getX(i), sy = nr.getY(i), sz = nr.getZ(i);
    nr.setXYZ(i, v.x, v.y, v.z);
    v.multiplyScalar(r).add(c); p.setXYZ(i, v.x, v.y, v.z);
    const U = v.x / w + 0.5, V = v.y / h + 0.5, D = v.z / d + 0.5;
    if (ax[0] > 0.5) uv.setXY(i, sx > 0 ? 1 - D : D, V);
    else if (ax[1] > 0.5) uv.setXY(i, U, sy > 0 ? 1 - D : D);
    else uv.setXY(i, sz > 0 ? U : 1 - U, V);
  }
  return g;
}
