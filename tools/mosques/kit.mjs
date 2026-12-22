// ══ MODELLING KIT ══ (dev-only, runs in node)
// A mesh builder for masonry: everything ends up as triangles with a material id and metre-space UVs,
// then is welded and tessellated finely enough to carry baked light per vertex.
import { createRequire } from 'node:module';
export const THREE = createRequire(import.meta.url)('../../public/three.min.js');
const { Vector3: V3, Matrix4: M4, Vector2: V2 } = THREE;

// Material ids — mirrored by MAT in public/app/mosques/stone.js
export const MAT = { SAND: 0, SANDP: 1, MARB: 2, MARBP: 3, INLAY: 4, SCRIPT: 5, PAVE: 6, FLOOR: 7, CARPET: 8, BLACK: 9,
  BRASS: 10, DOME: 11, WOOD: 12, LEAF: 13, CITY: 14, RELIEF: 15, LAMP: 16, GROUND: 17, SANDC: 18 };

export const mat = (x = 0, y = 0, z = 0, ry = 0, s = 1) =>
  new M4().makeRotationY(ry).scale(new V3(s, s, s)).setPosition(x, y, z);

export class Builder {
  constructor() { this.st = [new M4()]; this.t = []; this.L = 1.2; this.tint = 128; this.solid = true; }
  get m() { return this.st[this.st.length - 1]; }
  at(m, fn) { this.st.push(this.m.clone().multiply(m)); fn(); this.st.pop(); return this; }
  // p: 3 points, n: 3 normals (or one), uv: 3 [u,v] in atlas/metre space or null for automatic metres
  tri(a, b, c, na, nb, nc, uv, mt) {
    const m = this.m, P = [a, b, c].map(p => new V3(...p).applyMatrix4(m));
    const e = P[1].clone().sub(P[0]).cross(P[2].clone().sub(P[0]));
    if (e.lengthSq() < 1e-14) return;
    e.normalize();
    const nm = new THREE.Matrix3().getNormalMatrix(m);
    let N = na ? [na, nb || na, nc || na].map(n => new V3(...n).applyMatrix3(nm).normalize()) : [e, e, e];
    if (na && e.dot(N[0]) + e.dot(N[1]) + e.dot(N[2]) < 0) { P.reverse(); N.reverse(); if (uv) uv = [uv[2], uv[1], uv[0]]; }
    this.t.push({ P, N, uv, mt, L: this.L, tint: this.tint, solid: this.solid });
  }
  quad(a, b, c, d, n, uv, mt) {                     // n: single normal or 4 of them
    const k = n && Array.isArray(n[0]) ? n : [n, n, n, n];
    this.tri(a, b, c, k[0], k[1], k[2], uv && [uv[0], uv[1], uv[2]], mt);
    this.tri(a, c, d, k[0], k[2], k[3], uv && [uv[0], uv[2], uv[3]], mt);
  }
  // Axis-aligned box; `skip` lists hidden faces, any of 'x X y Y z Z' (lower = min side)
  box(x0, y0, z0, x1, y1, z1, mt, skip = '') {
    const s = (f) => !skip.includes(f);
    if (s('x')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], null, mt);
    if (s('X')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], null, mt);
    if (s('y')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], null, mt);
    if (s('Y')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], null, mt);
    if (s('z')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], null, mt);
    if (s('Z')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], null, mt);
    return this;
  }
  // Flat polygon in the local XY plane at depth z, facing +Z (or -Z). uvf maps (x,y) → atlas uv.
  poly(pts, z, mt, { holes = [], back = false, uvf = null } = {}) {
    const c = pts.map(p => new V2(p[0], p[1])), h = holes.map(q => q.map(p => new V2(p[0], p[1])));
    if (THREE.ShapeUtils.isClockWise(c)) c.reverse();
    h.forEach(q => { if (!THREE.ShapeUtils.isClockWise(q)) q.reverse(); });
    const all = c.concat(...h), n = [0, 0, back ? -1 : 1];
    for (const f of THREE.ShapeUtils.triangulateShape(c, h)) {
      const q = f.map(i => [all[i].x, all[i].y, z]);
      this.tri(q[0], q[1], q[2], n, n, n, uvf ? f.map(i => uvf(all[i].x, all[i].y)) : null, mt);
    }
  }
  rect(x0, y0, x1, y1, z, mt, uvr = null, back = false) {   // uvr: [u0,v0,u1,v1]
    const n = [0, 0, back ? -1 : 1];
    this.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], n, uvr && [[uvr[0], uvr[1]], [uvr[2], uvr[1]], [uvr[2], uvr[3]], [uvr[0], uvr[3]]], mt);
  }
  // Rectangular ring (a frame) between outer and inner rects, optionally raised by `h` with chamfered edges
  ring(x0, y0, x1, y1, t, z, mt, h = 0, open = false) {   // open: no bottom member, for frames round an opening
    const f = open ? 1 : 0, O = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], I = [[x0 + t, open ? y0 : y0 + t], [x1 - t, open ? y0 : y0 + t], [x1 - t, y1 - t], [x0 + t, y1 - t]];
    if (!h) { for (let i = f; i < 4; i++) { const j = (i + 1) % 4; this.quad([...O[i], z], [...O[j], z], [...I[j], z], [...I[i], z], [0, 0, 1], null, mt); } return; }
    const prof = [[0, 0], [Math.min(h, t * 0.25) / t, h], [0.62, h], [0.72, h * 0.55], [1 - 0.1, h * 0.55], [1, 0]];
    for (let i = f; i < 4; i++) { const j = (i + 1) % 4;
      const at = (k, q) => [O[k][0] + (I[k][0] - O[k][0]) * q[0], O[k][1] + (I[k][1] - O[k][1]) * q[0], z + q[1]];
      for (let s = 0; s < prof.length - 1; s++) { const a = at(i, prof[s]), b = at(j, prof[s]), c = at(j, prof[s + 1]), d = at(i, prof[s + 1]);
        const e = new V3(...b).sub(new V3(...a)).cross(new V3(...d).sub(new V3(...a))).normalize(); if (e.z < 0) e.negate();
        this.quad(a, b, c, d, [e.x, e.y, e.z], null, mt); } }
  }
  // Smooth surface through a (nu+1)x(nv+1) lattice. uvm(i,j) optional. `flip` turns it inside out.
  surf(f, nu, nv, mt, { flip = false, uvm = null, closeU = false } = {}) {
    const P = [], N = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(new V3(...f(i / nu, j / nv)));
    const id = (i, j) => j * (nu + 1) + i, W = closeU ? (i) => (i + nu) % nu : (i) => Math.max(0, Math.min(nu, i));
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const du = P[id(W(i + 1), j)].clone().sub(P[id(W(i - 1), j)]), dv = P[id(i, Math.min(nv, j + 1))].clone().sub(P[id(i, Math.max(0, j - 1))]);
      const n = du.cross(dv); if (n.lengthSq() < 1e-16) n.set(0, 0, 0); else n.normalize(); if (flip) n.negate(); N.push(n);
    }
    // poles: borrow the average of the neighbouring row
    for (const [j, k] of [[0, 1], [nv, nv - 1]]) for (let i = 0; i <= nu; i++) if (N[id(i, j)].lengthSq() < 0.5) { const s = new V3(); for (let q = 0; q <= nu; q++) s.add(N[id(q, k)]); N[id(i, j)].copy(s.lengthSq() > 1e-3 ? s.normalize() : N[id(i, k)]); }
    const a = (v) => [v.x, v.y, v.z];
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], k = q.map(([x, y]) => id(x, y));
      let t = uvm && q.map(([x, y]) => uvm(x, y));
      if (t && this.wrap && (mt === MAT.INLAY || mt === MAT.RELIEF)) { const [u0, v0, du, dv] = this.wrap, ku = Math.floor(Math.min(...t.map(c => (c[0] - u0) / du)) + 1e-4) * du, kv = Math.floor(Math.min(...t.map(c => (c[1] - v0) / dv)) + 1e-4) * dv; t = t.map(c => [c[0] - ku, c[1] - kv]); }   // stay near the tile: uvs are stored as int16
      this.quad(...k.map(x => a(P[x])), k.map(x => a(N[x])), t, mt);
    }
  }
  // Turned profile [[r,y],...] about local Y. Repeat a point for a hard edge. `sect(θ)` scales radius (flutes, polygons).
  lathe(prof, seg, mt, { sect = null, u0 = 0, u1 = Math.PI * 2, flat = false, cap = false } = {}) {
    const runs = [[]]; prof.forEach((p, i) => { if (i && p[0] === prof[i - 1][0] && p[1] === prof[i - 1][1]) runs.push([]); runs[runs.length - 1].push(p); });
    let vlen = 0; const rmax = Math.max(...prof.map(p => p[0]));
    for (const r of runs) {
      if (r.length < 2) continue;
      const ls = [vlen]; for (let j = 1; j < r.length; j++) ls.push(ls[j - 1] + Math.hypot(r[j][0] - r[j - 1][0], r[j][1] - r[j - 1][1])); vlen = ls[ls.length - 1];
      const f = (u, v) => { const j = Math.round(v * (r.length - 1)), a = u0 + (u1 - u0) * u, k = r[j][0] * (sect ? sect(a, r[j][1]) : 1); return [Math.sin(a) * k, r[j][1], Math.cos(a) * k]; };
      const uvm = (i, j) => [(i / seg) * (u1 - u0) * rmax, ls[j]];
      if (flat) for (let i = 0; i < seg; i++) for (let j = 0; j < r.length - 1; j++) {
        const q = [f(i / seg, j / (r.length - 1)), f((i + 1) / seg, j / (r.length - 1)), f((i + 1) / seg, (j + 1) / (r.length - 1)), f(i / seg, (j + 1) / (r.length - 1))];
        const e = new V3(...q[1]).sub(new V3(...q[0])).add(new V3(...q[2]).sub(new V3(...q[3]))).cross(new V3(...q[3]).sub(new V3(...q[0])).add(new V3(...q[2]).sub(new V3(...q[1])))).normalize();
        if (e.lengthSq() < 0.5) continue;
        this.quad(...q, [e.x, e.y, e.z], [uvm(i, j), uvm(i + 1, j), uvm(i + 1, j + 1), uvm(i, j + 1)], mt);
      } else this.surf(f, seg, r.length - 1, mt, { uvm, closeU: u1 - u0 > 6.28 });
    }
    if (cap) { const [r, y] = prof[prof.length - 1], q = []; for (let i = 0; i < seg; i++) { const a = u0 + (u1 - u0) * i / seg, k = r * (sect ? sect(a, y) : 1); q.push([Math.sin(a) * k, y, Math.cos(a) * k]); }
      for (let i = 0; i < seg; i++) this.tri([0, y, 0], q[i], q[(i + 1) % seg], [0, 1, 0], null, null, null, mt); }
  }
  // Moulding: profile [[out, y],...] run along a plan polyline [[x,z],...] (left side = outside), mitred
  mould(prof, path, mt, closed = false) {
    const n = path.length, off = [];
    for (let i = 0; i < n; i++) {
      const p = path[i], a = path[(i - 1 + n) % n], b = path[(i + 1) % n];
      const d = (q, r) => { const x = r[0] - q[0], z = r[1] - q[1], l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
      const da = !closed && i === 0 ? d(p, b) : d(a, p), db = !closed && i === n - 1 ? d(a, p) : d(p, b);
      const na = [da[1], -da[0]], nb = [db[1], -db[0]], k = 1 + na[0] * nb[0] + na[1] * nb[1];
      off.push([(na[0] + nb[0]) / k, (na[1] + nb[1]) / k]);
    }
    for (let i = 0; i < (closed ? n : n - 1); i++) { const j = (i + 1) % n;
      const at = (k, q) => [path[k][0] + off[k][0] * q[0], q[1], path[k][1] + off[k][1] * q[0]];
      const dx = path[j][0] - path[i][0], dz = path[j][1] - path[i][1], l = Math.hypot(dx, dz), o = [dz / l, -dx / l];
      for (let s = 0; s < prof.length - 1; s++) { const A = prof[s], B = prof[s + 1], ex = B[0] - A[0], ey = B[1] - A[1], m = Math.hypot(ex, ey); if (m < 1e-6) continue;
        let n2 = [ey / m, -ex / m]; this.quad(at(i, A), at(j, A), at(j, B), at(i, B), [o[0] * n2[0], n2[1], o[1] * n2[0]], null, mt); } }
  }

  // ── Finish: tessellate, weld, chunk ──
  build() {
    const pos = [], nor = [], uv = [], mt = [], tint = [], idx = [], solid = [], map = new Map();
    const T = new V3();
    const auto = (p, n) => {
      if (Math.abs(n.y) > 0.72) return [p.x, p.z];
      T.set(n.z, 0, -n.x).normalize(); return [p.x * T.x + p.z * T.z, p.y];
    };
    const vid = (p, n, u, m, ti) => {
      const k = `${Math.round(p.x * 500)},${Math.round(p.y * 500)},${Math.round(p.z * 500)},${Math.round(n.x * 24)},${Math.round(n.y * 24)},${Math.round(n.z * 24)},${Math.round(u[0] * 500)},${Math.round(u[1] * 500)},${m},${ti}`;
      let i = map.get(k); if (i !== undefined) return i;
      i = pos.length / 3; map.set(k, i); pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push(u[0], u[1]); mt.push(m); tint.push(ti); return i;
    };
    for (const t of this.t) {
      const fn = t.uv ? null : t.P[1].clone().sub(t.P[0]).cross(t.P[2].clone().sub(t.P[0])).normalize();
      const U = t.uv || t.P.map(p => auto(p, fn));
      const L2 = t.L * t.L, q = [[t.P[0], t.P[1], t.P[2], t.N[0], t.N[1], t.N[2], U[0], U[1], U[2]]];
      const mid = (a, b) => a.clone().add(b).multiplyScalar(0.5), mn = (a, b) => { const n = a.clone().add(b); return n.lengthSq() > 1e-6 ? n.normalize() : a.clone(); }, mu = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      while (q.length) {
        const [a, b, c, na, nb, nc, ua, ub, uc] = q.pop();
        const ab = a.distanceToSquared(b), bc = b.distanceToSquared(c), ca = c.distanceToSquared(a), mx = Math.max(ab, bc, ca);
        if (mx > L2) {                                   // split the longest edge: conforming because the choice is per edge
          if (mx === ab) { const m = mid(a, b), n = mn(na, nb), u = mu(ua, ub); q.push([a, m, c, na, n, nc, ua, u, uc], [m, b, c, n, nb, nc, u, ub, uc]); }
          else if (mx === bc) { const m = mid(b, c), n = mn(nb, nc), u = mu(ub, uc); q.push([b, m, a, nb, n, na, ub, u, ua], [m, c, a, n, nc, na, u, uc, ua]); }
          else { const m = mid(c, a), n = mn(nc, na), u = mu(uc, ua); q.push([c, m, b, nc, n, nb, uc, u, ub], [m, a, b, n, na, nb, u, ua, ub]); }
          continue;
        }
        const i = vid(a, na, ua, t.mt, t.tint), j = vid(b, nb, ub, t.mt, t.tint), k = vid(c, nc, uc, t.mt, t.tint);
        if (i !== j && j !== k && k !== i) { idx.push(i, j, k); solid.push(t.solid ? 1 : 0); }
      }
    }
    return { pos: new Float32Array(pos), nor: new Float32Array(nor), uv: new Float32Array(uv), mat: new Uint8Array(mt), tint: new Uint8Array(tint), idx: new Uint32Array(idx), solid: new Uint8Array(solid) };
  }
}

// ══ ARCHES ══
// Cusped (engrailed) Mughal arch. Returns polylines from the right springing over the top to the left:
// one per foil, so normals can crease at the cusps. `foils` counts one side; the crown is an ogee.
export function cusped(a, s, rise, foils = 4, { sag = 0.30, seg = 5, ogee = 0.16 } = {}) {
  const r0 = rise * (1 - ogee), K = 0.22;
  const C = (t) => { const th = t * Math.PI / 2; return [a * Math.cos(th), s + r0 * ((1 - K) * Math.sin(th) + K * t)]; };
  const S = 200, L = [0]; for (let i = 1; i <= S; i++) { const p = C((i - 1) / S), q = C(i / S); L.push(L[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1])); }
  const at = (d) => { let i = 1; while (i < S && L[i] < d) i++; return C((i - 1 + (d - L[i - 1]) / (L[i] - L[i - 1])) / S); };
  const total = L[S], step = total / (foils + 0.52), half = [];
  for (let k = 0; k < foils; k++) {
    const A = at(step * k), B = at(step * (k + 1)), mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2, dx = B[0] - A[0], dy = B[1] - A[1], c = Math.hypot(dx, dy), n = [dy / c, -dx / c], f = [];
    for (let i = 0; i <= seg; i++) { const u = i / seg * 2 - 1, h = sag * c * (1 - u * u); f.push([mx + dx / 2 * u + n[0] * h, my + dy / 2 * u + n[1] * h]); }
    half.push(f);
  }
  { const A = at(step * foils), T = [0, s + rise], f = [];                       // ogee crown
    for (let i = 0; i <= seg + 2; i++) { const t = i / (seg + 2), q = [[A[0], A[1]], [A[0] * 0.98, A[1] + (T[1] - A[1]) * 0.62], [A[0] * 0.18, T[1] - (T[1] - A[1]) * 0.42], T], u = 1 - t;
      const w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]; f.push([0, 1].map(d => w[0] * q[0][d] + w[1] * q[1][d] + w[2] * q[2][d] + w[3] * q[3][d])); }
    half.push(f); }
  const left = half.map(f => f.map(p => [-p[0], p[1]]).reverse()).reverse();
  return { a, s, top: s + rise, foils: [...half, ...left] };
}
// Plain four-centred arch
export function pointed(a, s, rise, seg = 16) {
  const K = 0.30, h = [];
  for (let i = 0; i <= seg; i++) { const t = i / seg, th = t * Math.PI / 2; h.push([a * Math.cos(th), s + rise * ((1 - K) * Math.sin(th) + K * t)]); }
  return { a, s, top: s + rise, foils: [h, h.map(p => [-p[0], p[1]]).reverse()] };
}
export const outline = (A) => { const o = []; for (const f of A.foils) for (const p of f) { const l = o[o.length - 1]; if (!l || Math.hypot(l[0] - p[0], l[1] - p[1]) > 1e-5) o.push(p); } return o; };
// Scale an arch outline away from its opening by d metres (for trims that follow the cusps)
export function offsetArch(A, d) {
  const k = (A.a + d) / A.a, q = (A.top - A.s + d * 1.1) / (A.top - A.s);
  return { a: A.a + d, s: A.s, top: A.s + (A.top - A.s) * q, foils: A.foils.map(f => f.map(p => [p[0] * k, A.s + (p[1] - A.s) * q])) };
}
// Rectangle with the arch cut out of its bottom edge (y0 = sill of the panel; jambs run down to it)
export const cutArch = (x0, x1, y0, y1, A) => {
  const o = outline(A).reverse(), jam = y0 < A.s - 1e-6;
  return [[x1, y0], [x1, y1], [x0, y1], [x0, y0], ...(jam ? [[-A.a, y0]] : []), ...o, ...(jam ? [[A.a, y0]] : [])];
};
// Underside (soffit) + jambs of an arch between depths z0 (back) and z1 (front). uv = (arc length, depth).
export function soffit(b, A, y0, z0, z1, mt, jambMat = mt, uvS = null, nz = 2) {
  let len = 0;
  for (const f of A.foils) {
    const ls = [len]; for (let i = 1; i < f.length; i++) ls.push(ls[i - 1] + Math.hypot(f[i][0] - f[i - 1][0], f[i][1] - f[i - 1][1])); len = ls[ls.length - 1];
    b.surf((u, v) => { const p = f[Math.round(u * (f.length - 1))]; return [p[0], p[1], z0 + (z1 - z0) * v]; }, f.length - 1, nz, mt,
      { flip: true, uvm: uvS ? (i, j) => uvS(ls[i], (z1 - z0) * j / nz) : null });
  }
  if (jambMat !== null && A.s > y0) for (const e of [-1, 1]) b.quad([e * A.a, y0, z0], [e * A.a, y0, z1], [e * A.a, A.s, z1], [e * A.a, A.s, z0], [-e, 0, 0], null, jambMat);
}
// Band of width between two arches with the same foil count, at depth z
export function archBand(b, A, B, z, mt, back = false) {
  A.foils.forEach((f, k) => { const g = B.foils[k]; for (let i = 0; i < f.length - 1; i++)
    b.quad([...f[i], z], [...f[i + 1], z], [...g[i + 1], z], [...g[i], z], [0, 0, back ? -1 : 1], null, mt); });
}
export function hash(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
