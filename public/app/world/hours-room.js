// ══ AFTER HOURS: THE ROOM ══ everything in the building that isn't the hall itself (?look=hours)
// The mihrab and minbar, the wash room through its doorway, roof steel and fans, radiators, and what people left behind.
// All of it is one merged mesh, plus the few things that move. Each part is placed in wall coordinates: x along the wall, z out of it into the room.
// The visitor can come within 1.9 of the walls and the camera, 3 m up, within 0.3: nothing near a wall may be taller than 2.9 and stand out from it.
import { WALL_AXIS, WALL_DIAG, HALL_H } from './hall.js';
import { Merger, mat4, archRise } from './geometry.js';
const THREE = window.THREE;

export const TUBE_Y = 5.2;
const BAY = (WALL_DIAG * Math.SQRT2 - WALL_AXIS) * 2 / 5;
export const SPOT = { wash: [23.4, BAY], tea: [-20.9, BAY * 2], bucket: [-17.2, -3.6], fan: [6, 6], tube: 5 };   // where the sounds come from
const wall = (k) => { const th = k * Math.PI / 4, d = k % 2 ? WALL_DIAG : WALL_AXIS; return mat4(Math.sin(th) * d, 0, Math.cos(th) * d, th + Math.PI); };
const rotX = (a) => new THREE.Matrix4().makeRotationX(a), rotZ = (a) => new THREE.Matrix4().makeRotationZ(a);

// A sheet from a function of (u, v), its faces turned towards `to`
function sheet(f, nu, nv, to) {
  const pos = [], idx = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pos.push(...f(i / nu, j / nv));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const P = g.attributes.position, N = g.attributes.normal, k = Math.floor(nv / 2) * (nu + 1) + Math.floor(nu / 2);
  if ((to[0] - P.getX(k)) * N.getX(k) + (to[1] - P.getY(k)) * N.getY(k) + (to[2] - P.getZ(k)) * N.getZ(k) < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]; g.setIndex(idx); g.computeVertexNormals(); }
  return g;
}

// Takes flat panels out of the hall's own mesh, so there can be something behind them
function cut(geo, k, test) {
  const inv = wall(k).invert(), P = geo.attributes.position, K = geo.attributes.aKind, ix = geo.index, v = new THREE.Vector3(); let n = 0;
  for (let i = 0; i < ix.count; i += 3) { let all = true;
    for (let j = 0; j < 3 && all; j++) { const a = ix.getX(i + j); all = test(v.fromBufferAttribute(P, a).applyMatrix4(inv), K.getX(a)); }
    if (all) { ix.setX(i + 1, ix.getX(i)); ix.setX(i + 2, ix.getX(i)); n++; } }
  ix.needsUpdate = true; if (!n) console.warn('hours: nothing to cut in wall', k);
}

export function buildRoom({ floaters, hall, isMobile, propMat, wallMat }) {
  const m = new Merger({ aCol: 3, aLit: 1 }), shell = new Merger({ aLamp: 3, aGlow: 3, aKind: 1 }), dark = new Merger();
  let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, pick = (a) => a[Math.floor(rnd() * a.length)];
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d), C = (r, h, n = 14, r2 = r) => new THREE.CylinderGeometry(r2, r, h, n), S = (n = 10, k = 7) => new THREE.SphereGeometry(1, n, k);
  // lit: 0 matt, down to -1 glossy; -2 tiles, -3 cloth that sways; 1–3 strip lights, 4 a small lamp
  const add = (geo, M, col, lit = 0) => m.add(geo, M, { aCol: col, aLit: lit });
  const put = (geo, M, x, y, z, col, lit = 0, ry = 0) => add(geo, M.clone().multiply(mat4(x, y, z, ry)), col, lit);
  const tilt = (geo, M, x, y, z, R, col, lit = 0) => add(geo, M.clone().multiply(mat4(x, y, z)).multiply(R), col, lit);
  const shade = (M, x, z, w, d, ry = 0) => { const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); dark.add(g, M.clone().multiply(mat4(x, 0.014, z, ry))); };   // the soft dark under a thing standing on the floor
  const I = mat4(0, 0, 0), STEEL = [0.42, 0.42, 0.44], IRON = [0.13, 0.13, 0.14], WOOD = [0.19, 0.105, 0.055], PALE = [0.33, 0.215, 0.12], CREAM = [0.62, 0.57, 0.46];

  // ── Overhead ── strip lights on chains, roof steel, a duct, fans
  floaters.forEach((f, i) => { const M = mat4(f.mesh.position.x, TUBE_Y, f.mesh.position.z);
    put(B(2.6, 0.09, 0.20), M, 0, 0.09, 0, [0.55, 0.54, 0.50]);
    put(B(2.44, 0.05, 0.05), M, 0, 0, 0, i === 3 || i === 6 ? [1, 0.90, 0.72] : [0.93, 0.98, 1], i === 0 ? 1 : i === SPOT.tube ? 2 : 3);
    for (const e of [-1.1, 1.1]) put(B(0.012, HALL_H - TUBE_Y, 0.012), M, e, (HALL_H - TUBE_Y) / 2, 0, [0.12, 0.12, 0.12]); });
  for (const z of [-8.6, 0, 8.6]) { const lo = 9.35, hi = 11.9, L = WALL_AXIS * 2, n = 16, step = L / n, web = Math.hypot(step, hi - lo), a = Math.atan2(hi - lo, step);
    put(B(L, 0.16, 0.16), I, 0, lo, z, IRON); put(B(L, 0.16, 0.16), I, 0, hi, z, IRON);
    for (let i = 0; i < n; i++) tilt(B(web, 0.07, 0.07), I, -L / 2 + (i + 0.5) * step, (lo + hi) / 2, z, rotZ(i % 2 ? a : -a), IRON); }
  tilt(C(0.34, WALL_AXIS * 2, 16), I, 0, 10.4, 4.4, rotZ(Math.PI / 2), [0.34, 0.35, 0.36], -0.5);
  for (let i = -4; i <= 4; i++) tilt(C(0.37, 0.07, 16), I, i * 4.6, 10.4, 4.4, rotZ(Math.PI / 2), [0.28, 0.29, 0.30], -0.4);
  const fan = (M, add2) => { add2(C(0.13, 0.16, 16, 0.10), M, 0, 0, 0, CREAM, -0.4); for (let i = 0; i < 3; i++) { const R = M.clone().multiply(mat4(0, -0.03, 0, i * 2.0944)); add2(B(0.16, 0.012, 0.05), R, 0.20, 0, 0, STEEL, -0.4); add2(B(0.72, 0.014, 0.15), R.clone().multiply(rotX(0.18)), 0.62, 0, 0, CREAM, -0.3); } };
  const FY = 7.3; for (const [x, z] of [[-6, -6], [6, -6], [-6, 6], SPOT.fan]) { put(C(0.018, HALL_H - FY, 6), I, x, (HALL_H + FY) / 2, z, CREAM); put(C(0.07, 0.10, 10), I, x, FY + 0.16, z, CREAM); if (x !== SPOT.fan[0] || z !== SPOT.fan[1]) fan(mat4(x, FY, z, x + z * 0.3), put); }
  const mf = new Merger({ aCol: 3, aLit: 1 }); fan(I, (g, M, x, y, z, col, lit = 0) => mf.add(g, M.clone().multiply(mat4(x, y, z)), { aCol: col, aLit: lit }));

  // ── The far wall ── the portal becomes the mihrab: a real niche where the lattice was, a minbar to its right, books to its left
  const Q = wall(4), geo = hall.hall.geometry, a = 2.2 - 2.2 * 0.075 * (isMobile ? 3 : 5) + 0.02, r = a + 1.2, end = Math.acos(1.2 / r), rise = archRise(a, 1.2);
  cut(geo, 4, (p, kind) => kind === 2 && Math.abs(p.z + 1.38) < 0.02);
  const nz = isMobile ? -0.90 : -1.36, kindAt = (k) => ({ aLamp: [0, 2, -18], aGlow: [1, 0.8, 0.6], aKind: k });
  const niche = sheet((u, v) => { const th = Math.PI * u, H = 3.4 + rise, y = v * H; let R = a; if (y > 3.4) { const t = Math.asin(Math.min(1, (y - 3.4) / r)); R = Math.max(0, Math.cos(t) * r - 1.2); } return [-Math.cos(th) * R, y, nz - Math.sin(th) * R * 0.92]; }, 28, 30, [0, 2.4, 0]);
  { const P = niche.attributes.position, uv = []; for (let j = 0, i = 0; j <= 30; j++) for (let u = 0; u <= 28; u++, i++) uv.push(u / 28 * Math.PI * a / 0.9, P.getY(i) / 0.9); niche.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); }
  shell.add(niche, Q, kindAt(4));
  put(new THREE.PlaneGeometry(a * 2, a).rotateX(-Math.PI / 2), Q, 0, 0.012, nz - a / 2 + 0.4, [0.10, 0.03, 0.035]);
  put(B(0.80, 0.014, 1.30), Q, 0, 0.012, 0.85, [0.045, 0.115, 0.085]); put(B(0.68, 0.004, 1.16), Q, 0, 0.021, 0.85, [0.065, 0.155, 0.115]);
  put(C(0.13, 0.02, 18), Q, 0.62, 0.012, 0.35, IRON, -0.4); put(C(0.010, 1.25, 8), Q, 0.62, 0.64, 0.35, IRON, -0.6); tilt(C(0.017, 0.15, 10, 0.024), Q, 0.60, 1.30, 0.38, rotX(1.0), [0.05, 0.05, 0.055], -0.4);
  shade(Q, 0.62, 0.35, 0.5, 0.5);
  { const X = 3.78, W = 0.82;                                                                        // minbar: three steps, a seat, a plain pointed back
    for (let i = 0; i < 4; i++) { const h = 0.24 * (4 - i), d = i ? 0.28 : 0.46, z = i ? 0.46 + (i - 0.5) * 0.28 : 0.23; put(B(W, h, d), Q, X, h / 2, z, WOOD, -0.25); put(B(W - 0.10, 0.012, d - 0.04), Q, X, h + 0.004, z, [0.05, 0.12, 0.09]); }
    for (const e of [-1, 1]) { put(B(0.05, 1.35, 0.05), Q, X + e * W / 2, 0.675, 1.30, WOOD, -0.3); put(S(8, 6), Q.clone().multiply(mat4(X + e * W / 2, 1.38, 1.30, 0, 0.045, 0.045, 0.045)), 0, 0, 0, WOOD, -0.4); put(B(0.05, 2.0, 0.05), Q, X + e * W / 2, 1.0, 0.05, WOOD, -0.3);
      tilt(B(0.045, 0.06, 1.42), Q, X + e * W / 2, 1.52, 0.68, rotX(0.40), WOOD, -0.3); for (let i = 1; i < 6; i++) put(B(0.02, 0.62, 0.02), Q, X + e * W / 2, 1.62 - i * 0.090, 0.05 + i * 0.21, WOOD); }
    const b = new THREE.Shape(); b.moveTo(-W / 2, 0.9); b.lineTo(W / 2, 0.9); b.lineTo(W / 2, 1.9); b.quadraticCurveTo(W / 2 - 0.05, 2.25, 0, 2.5); b.quadraticCurveTo(-W / 2 + 0.05, 2.25, -W / 2, 1.9);
    put(new THREE.ExtrudeGeometry(b, { depth: 0.04, bevelEnabled: false, curveSegments: 6 }), Q, X, 0, 0.02, WOOD, -0.25); shade(Q, X, 0.7, 1.5, 2.2); }
  { const X = -BAY, W = 2.6, SPINE = [[0.05, 0.12, 0.08], [0.20, 0.04, 0.04], [0.04, 0.06, 0.13], [0.06, 0.05, 0.05], [0.24, 0.14, 0.07], [0.32, 0.28, 0.20], [0.05, 0.14, 0.15]];   // bookcase: spines only, nothing readable
    for (const e of [-1, 0, 1]) put(B(0.035, 2.14, 0.32), Q, X + e * (W / 2), 1.07, -0.10, WOOD, -0.2); put(B(W, 2.1, 0.02), Q, X, 1.07, -0.25, [0.10, 0.06, 0.03]);
    for (let i = 0; i < 6; i++) { const y = 0.08 + i * 0.41; put(B(W, 0.03, 0.32), Q, X, y, -0.10, WOOD, -0.2); if (i === 5 || i === 0) continue;
      let x = -W / 2 + 0.05; while (x < W / 2 - 0.10) { if (Math.abs(x) < 0.06) { x = 0.07; continue; } if (rnd() < 0.08) { x += 0.12 + rnd() * 0.25; continue; } const c = pick(SPINE), n = 1 + Math.floor(rnd() * (isMobile ? 3 : 6)), h = 0.22 + rnd() * 0.10, w = 0.026 + rnd() * 0.028;
        for (let j = 0; j < n && x < W / 2 - 0.06 && !(x < 0 && x + w > -0.03); j++, x += w + 0.002) { const lean = j === n - 1 && rnd() < 0.4 ? -0.12 : 0; tilt(B(w, h, 0.20), Q, X + x + w / 2, y + 0.016 + h / 2, -0.07 + rnd() * 0.02, rotZ(lean), c, -0.2); } if (x < 0 && x > -0.1) x = 0.07; } }
    for (let i = 0; i < 5; i++) put(B(0.62, 0.022, 0.24), Q, X - 0.75, 2.17 + i * 0.026, -0.09, PALE, -0.2, (rnd() - 0.5) * 0.08);   // folded book stands on top
    shade(Q, X, 0.02, 3.0, 0.9); }

  // ── The wash room ── a doorway in the blind arch by the entrance, tiles and taps behind it, its light left on
  const A = wall(2), top = 3.4 + archRise(1.7, 0.95), DW = 0.80, DH = 2.35;
  cut(geo, 2, (p) => Math.abs(p.z + 0.30) < 0.01 && Math.abs(p.x - BAY) < 1.705 && (Math.abs(p.y) < 0.01 || Math.abs(p.y - top) < 0.01));
  { const g = new THREE.Shape(); g.moveTo(-1.7, 0); g.lineTo(-DW, 0); g.lineTo(-DW, DH); g.lineTo(DW, DH); g.lineTo(DW, 0); g.lineTo(1.7, 0); g.lineTo(1.7, top); g.lineTo(-1.7, top);
    shell.add(new THREE.ShapeGeometry(g), A.clone().multiply(mat4(BAY, 0, -0.30)), { ...kindAt(0), aLamp: [18, 2, BAY] });
    const M = A.clone().multiply(mat4(BAY, 0, 0)), P = (w, h) => new THREE.PlaneGeometry(w, h), T = [0.66, 0.70, 0.66], F = [0.10, 0.18, 0.15], Z0 = -0.36, Z1 = -4.2, D = Z0 - Z1, zc = (Z0 + Z1) / 2, W = 2.3, H = 2.75;
    put(P(W * 2, H), M, 0, H / 2, Z1, T, -2); put(P(D, H), M, -W, H / 2, zc, T, -2, Math.PI / 2); put(P(D, H), M, W, H / 2, zc, T, -2, -Math.PI / 2);
    put(P(W * 2, D).rotateX(-Math.PI / 2), M, 0, 0.004, zc, [0.26, 0.29, 0.29], -2); put(P(W * 2, D).rotateX(Math.PI / 2), M, 0, H, zc, [0.55, 0.55, 0.52]);
    for (const e of [-1, 1]) put(B(0.09, DH + 0.09, 0.16), M, e * (DW + 0.02), (DH + 0.09) / 2, -0.32, F, -0.5); put(B(DW * 2 + 0.13, 0.09, 0.16), M, 0, DH + 0.04, -0.32, F, -0.5);
    put(B(0.045, DH - 0.03, DW * 1.5), M, -DW - 0.05, DH / 2, -0.98, F, -0.5, -0.12);                 // its door, left open inwards
    put(B(W * 2 - 0.1, 0.34, 0.50), M, 0, 0.17, Z1 + 0.25, T, -2); put(B(W * 2 - 0.4, 0.02, 0.34), M, 0, 0.345, Z1 + 0.25, [0.13, 0.15, 0.15], -1);
    tilt(C(0.018, W * 2 - 0.3, 8), M, 0, 1.0, Z1 + 0.06, rotZ(Math.PI / 2), STEEL, -1);
    for (let i = 0; i < 4; i++) { const x = -1.5 + i; tilt(C(0.02, 0.16, 8), M, x, 0.98, Z1 + 0.13, rotX(Math.PI / 2), STEEL, -1); put(C(0.014, 0.08, 8), M, x, 0.945, Z1 + 0.205, STEEL, -1); put(B(0.09, 0.02, 0.02), M, x, 1.035, Z1 + 0.13, STEEL, -1);
      put(C(0.17, 0.36, 14, 0.16), M, x, 0.18, Z1 + 1.0, [0.40, 0.41, 0.39], -0.4); }
    put(C(0.075, 0.17, 12, 0.09), M, 0.62, 0.44, Z1 + 0.42, [0.05, 0.16, 0.34], -0.7); tilt(C(0.012, 0.16, 6), M, 0.73, 0.47, Z1 + 0.42, rotZ(-0.7), [0.05, 0.16, 0.34], -0.7);
    put(B(1.25, 0.05, 0.10), M, 0, H - 0.05, -2.2, [0.86, 1, 0.94], 4);
    for (const [x, z, t] of [[0.42, -1.25, 0.3], [0.56, -1.32, 0.55]]) { put(B(0.10, 0.03, 0.27), M, x, 0.02, z, [0.05, 0.13, 0.24], -0.3, t); put(B(0.105, 0.03, 0.05), M, x + 0.02, 0.055, z + 0.05, [0.04, 0.10, 0.20], -0.3, t); } }

  // ── Shoe racks and coats by the doors ── half empty by now
  const LEATHER = [[0.05, 0.04, 0.04], [0.20, 0.10, 0.05], [0.10, 0.06, 0.04], [0.40, 0.39, 0.37], [0.07, 0.10, 0.20], [0.34, 0.07, 0.06], [0.30, 0.22, 0.13]];
  const shoe = (M, x, y, z, c, ry) => { const N = M.clone().multiply(mat4(x, y, z, ry)); put(B(0.088, 0.022, 0.27), N, 0, 0.011, 0, c.map(v => v * 0.45));
    add(S(8, 6), N.clone().multiply(mat4(0, 0.035, 0.065, 0, 0.043, 0.040, 0.075)), c, -0.3); add(S(8, 6), N.clone().multiply(mat4(0, 0.050, -0.065, 0, 0.040, 0.050, 0.068)), c, -0.3); add(S(8, 5), N.clone().multiply(mat4(0, 0.088, -0.062, 0, 0.026, 0.015, 0.045)), [0.03, 0.025, 0.025]); };
  const E = wall(0);
  for (const e of [-1, 1]) { const M = E.clone().multiply(mat4(e * BAY * 2, 0, 0)); shade(M, 0, 0.15, 3.1, 1.0);
    for (const x of [-1.35, 0, 1.35]) put(B(0.04, 1.16, 0.36), M, x, 0.58, 0, PALE, -0.15);
    for (let q = 0; q < 4; q++) { put(B(2.74, 0.03, 0.36), M, 0, 0.10 + q * 0.34, 0, PALE, -0.15);
      for (let i = 0; i < 9; i++) { if (rnd() < 0.55 || i === 4 || q === 3) continue; const c = pick(LEATHER), x = -1.2 + i * 0.30, t = (rnd() - 0.5) * 0.3; for (const o of [-0.055, 0.055]) shoe(M, x + o, 0.115 + q * 0.34, 0.02, c, t); } }
    for (let i = 0; i < 4; i++) { const c = pick(LEATHER), x = -1.5 + rnd() * 3, z = 0.42 + rnd() * 0.35, t = (rnd() - 0.5) * 1.6; shoe(M, x, 0, z, c, t); shoe(M, x + 0.12, 0, z + (rnd() - 0.5) * 0.1, c, t + (rnd() - 0.5) * 0.7); shade(M, x + 0.06, z, 0.36, 0.42); }
    put(B(2.5, 0.10, 0.025), M, 0, 1.95, -0.28, PALE, -0.2); for (let i = 0; i < 9; i++) { tilt(C(0.008, 0.09, 6), M, -1.12 + i * 0.28, 1.94, -0.23, rotX(1.1), STEEL, -0.8); } }
  // someone's coat, a cap, a bag and a wet umbrella
  { const M = E.clone().multiply(mat4(BAY * 2, 0, 0)), hang = (x, w, h, col, n) => add(sheet((u, v) => { const t = Math.PI * u, sh = Math.min(1, v * 5.5), W = w * (0.30 + 0.70 * Math.sqrt(sh)) * (0.88 + 0.16 * v), f = Math.sin(u * n + v * 2.0) * 0.016 * v; return [x - Math.cos(t) * W, 1.92 - v * h, -0.25 + Math.sin(t) * (0.10 + 0.05 * v) * (0.5 + 0.5 * sh) + f]; }, 26, 14, [x, 1.4, 4]), M, col);
    hang(-0.56, 0.23, 0.98, [0.055, 0.075, 0.065], 38); hang(0.28, 0.10, 0.80, [0.24, 0.10, 0.07], 22);
    add(new THREE.SphereGeometry(1, 14, 6, 0, 6.283, 0, 1.5), M.clone().multiply(mat4(0.84, 1.83, -0.18, 0, 0.088, 0.075, 0.088)), [0.56, 0.54, 0.48]);
    tilt(new THREE.ConeGeometry(0.045, 0.62, 10), M, 1.62, 0.46, 0.02, rotX(Math.PI - 0.16), [0.03, 0.035, 0.05], -0.4); tilt(C(0.009, 0.32, 6), M, 1.62, 0.90, -0.05, rotX(-0.16), WOOD, -0.4); shade(M, 1.62, 0.08, 0.42, 0.38); }
  // donation box on its stand between the doors
  { const X = 3.12, M = E; put(B(0.30, 0.95, 0.26), M, X, 0.475, 0.22, WOOD, -0.25); put(B(0.27, 0.30, 0.23), M, X, 1.10, 0.22, [0.30, 0.33, 0.33], -1); put(B(0.29, 0.03, 0.25), M, X, 1.265, 0.22, IRON, -0.5); put(B(0.09, 0.006, 0.012), M, X, 1.283, 0.22, [0.01, 0.01, 0.01]); put(B(0.25, 0.07, 0.21), M, X, 0.99, 0.22, [0.30, 0.22, 0.12], -0.8); shade(M, X, 0.24, 0.6, 0.6); }

  // ── Tea ── the urn still cooling, a sleeve of cups, somebody's last one
  const L = wall(6);
  { const M = L.clone().multiply(mat4(-BAY * 2, 0, 0.36)), y = 0.76, cup = (x, h, z, n = 1) => { for (let i = 0; i < n; i++) put(C(0.028, 0.085, 12, 0.038), M, x, h + 0.043 + i * 0.016, z, [0.62, 0.60, 0.55]); };
    put(B(1.9, 0.035, 0.72), M, 0, y - 0.02, 0, [0.40, 0.37, 0.32], -0.25); for (const x of [-0.85, 0.85]) for (const z of [-0.28, 0.28]) put(C(0.014, y, 8), M, x, y / 2, z, STEEL, -0.6); shade(M, 0, 0, 2.3, 1.1);
    put(C(0.17, 0.40, 22), M, -0.55, y + 0.24, -0.05, [0.46, 0.46, 0.47], -1); put(C(0.175, 0.03, 22, 0.13), M, -0.55, y + 0.455, -0.05, [0.40, 0.40, 0.41], -1); put(C(0.02, 0.05, 10), M, -0.55, y + 0.49, -0.05, [0.03, 0.03, 0.03]); put(C(0.18, 0.04, 22), M, -0.55, y + 0.02, -0.05, [0.04, 0.04, 0.04]);
    tilt(C(0.013, 0.08, 8), M, -0.55, y + 0.10, 0.15, rotX(Math.PI / 2), IRON, -0.5); put(B(0.02, 0.05, 0.02), M, -0.55, y + 0.13, 0.18, [0.03, 0.03, 0.03]); put(S(6, 5), M.clone().multiply(mat4(-0.46, y + 0.07, 0.125, 0, 0.010, 0.010, 0.010)), 0, 0, 0, [1.0, 0.16, 0.06], 4);
    cup(-0.18, y, -0.14, 14); cup(-0.08, y, -0.17, 9); cup(0.10, y, 0.18); cup(0.62, y, 0.05); put(C(0.10, 0.07, 20), M, 0.34, y + 0.035, -0.10, [0.10, 0.17, 0.26], -0.7); put(C(0.045, 0.12, 14), M, 0.10, y + 0.06, -0.16, [0.40, 0.36, 0.30], -0.4); put(B(0.32, 0.02, 0.22), M, 0.66, y + 0.01, -0.12, [0.32, 0.10, 0.08], 0, 0.2); }

  // ── A curtain on a rail, half drawn, prayer mats folded behind it ──
  { const M = L.clone().multiply(mat4(BAY, 0, 0)), H = 2.86; tilt(C(0.016, 3.5, 8), M, 0, H + 0.05, 0.16, rotZ(Math.PI / 2), STEEL, -0.6);
    add(sheet((u, v) => { const f = u * 60 + Math.sin(u * 9) * 1.4; return [-1.68 + u * 2.15, H - v * (H - 0.05), 0.16 + Math.sin(f) * (0.035 + 0.02 * v) + Math.sin(u * 17 + v * 3) * 0.015 * v]; }, isMobile ? 90 : 170, 8, [0, 1.4, 4]), M, [0.07, 0.125, 0.105], -3);
    const MAT = [[0.20, 0.05, 0.05], [0.05, 0.11, 0.09], [0.06, 0.08, 0.17], [0.27, 0.20, 0.12]]; for (let i = 0; i < 9; i++) put(B(0.66, 0.045, 0.32), M, 1.06, 0.03 + i * 0.048, -0.05, MAT[(i * 3 + (i >> 1)) % 4], 0, (rnd() - 0.5) * 0.09);
    for (let i = 0; i < 3; i++) tilt(C(0.07, 0.68, 12), M, 0.70 + i * 0.155, 0.35, 0.24 - i * 0.02, rotX(-0.10 - i * 0.02), MAT[(i + 1) % 4]); shade(M, -0.5, 0.16, 2.6, 0.6); shade(M, 1.0, 0.08, 1.2, 0.8); }

  // ── Stacked chairs, folded tables, a stepladder ──
  const stack = (M, x, z, n, col, ry = 0) => { const N = M.clone().multiply(mat4(x, 0, z, ry)); shade(N, 0, 0, 0.8, 0.8);
    for (const u of [-0.21, 0.21]) for (const v of [-0.19, 0.19]) put(B(0.024, 0.46 + n * 0.09, 0.024), N, u, (0.46 + n * 0.09) / 2, v, STEEL, -0.5);
    for (let i = 0; i < n; i++) { const t = (rnd() - 0.5) * 0.05, y = 0.46 + i * 0.09; put(B(0.45, 0.03, 0.42), N, 0, y, 0, col, -0.4, t); put(B(0.45, 0.30, 0.025), N, 0, y + 0.36, -0.215 - i * 0.004, col, -0.4, t); } };
  const RUST = [0.40, 0.11, 0.05], NAVY = [0.08, 0.14, 0.25];
  stack(L, -BAY - 0.8, 0.45, 7, RUST); stack(L, -BAY, 0.45, 6, RUST); stack(L, -BAY + 0.8, 0.47, 3, RUST, 0.06); stack(A, -BAY - 0.4, 0.45, 6, NAVY); stack(A, -BAY + 0.4, 0.45, 4, NAVY, -0.05);
  for (let i = 0; i < 3; i++) tilt(B(1.8, 0.75, 0.04), A, BAY * 2 + i * 0.1, 0.39, 0.02 + i * 0.09, rotX(-0.12), [0.20 + i * 0.02, 0.145 + i * 0.012, 0.09], -0.3); shade(A, BAY * 2 + 0.1, 0.18, 2.2, 0.6);
  { const M = A.clone().multiply(mat4(-BAY * 2, 0, 0.16)); for (const e of [-1, 1]) tilt(B(0.05, 2.5, 0.03), M, e * 0.22, 1.24, -0.02, rotX(-0.10), [0.44, 0.45, 0.46], -0.6); for (let i = 0; i < 8; i++) put(B(0.42, 0.03, 0.06), M, 0, 0.26 + i * 0.29, 0.10 - i * 0.029, [0.44, 0.45, 0.46], -0.6); shade(M, 0, 0.1, 0.8, 0.5); }

  // ── Radiators, pipes, speakers, an extinguisher ──
  const radiator = (M, x, n = 10) => { for (let i = 0; i < n; i++) { const X = x + (i - (n - 1) / 2) * 0.085; put(B(0.062, 0.60, 0.13), M, X, 0.46, 0.14, CREAM, -0.35); put(B(0.045, 0.66, 0.08), M, X, 0.46, 0.14, CREAM, -0.35); }
    const e = x + (n / 2) * 0.085; put(C(0.014, 0.18, 8), M, e, 0.10, 0.14, CREAM, -0.4); put(C(0.026, 0.05, 10), M, e, 0.20, 0.14, [0.50, 0.49, 0.45], -0.5); shade(M, x, 0.14, n * 0.085 + 0.3, 0.4); };
  for (const k of [1, 3, 5, 7]) radiator(wall(k), k === 3 || k === 5 ? 3.66 : -3.66, 9);
  for (const k of [2, 6]) for (const e of [-1, 1]) { const M = wall(k), x = e * 3.12; put(B(0.17, 0.62, 0.14), M, x, 3.7, 0.10, [0.30, 0.29, 0.26], -0.2); put(B(0.13, 0.56, 0.01), M, x, 3.7, 0.175, [0.10, 0.10, 0.10]); put(B(0.022, 4.4, 0.022), M, x, 6.2, 0.02, CREAM); }
  put(B(0.022, 3.6, 0.022), E, 0.0, 9.4, 0.13, CREAM);                                               // the clock's cable
  { const x = -3.12; put(C(0.075, 0.46, 16), E, x, 0.62, 0.12, [0.42, 0.04, 0.03], -0.8); put(C(0.07, 0.05, 16, 0.03), E, x, 0.875, 0.12, [0.42, 0.04, 0.03], -0.8); put(B(0.05, 0.06, 0.10), E, x, 0.92, 0.14, IRON, -0.4); }

  // ── On the carpet ── prayer beads and a toy car, where they were dropped
  { const M = mat4(-5.4, 0.018, -6.6, 0.5); for (let i = 0; i < 33; i++) { const u = i / 33 * Math.PI * 2, R = 0.115 + 0.028 * Math.sin(u * 2 + 1) + 0.016 * Math.sin(u * 3); add(S(8, 6), M.clone().multiply(mat4(Math.cos(u) * R * 1.35, 0, Math.sin(u) * R, 0, 0.0125, 0.0125, 0.0125)), i % 11 ? [0.30, 0.13, 0.05] : [0.44, 0.34, 0.20], -0.9); }
    put(C(0.010, 0.045, 8, 0.007), M, 0.20, 0, 0.02, [0.30, 0.13, 0.05], -0.8); for (let i = 0; i < 5; i++) put(B(0.055, 0.003, 0.003), M, 0.245, -0.010, 0.01 + i * 0.006, [0.10, 0.22, 0.16], 0, (i - 2) * 0.12); shade(mat4(-5.4, 0, -6.6, 0.5), 0.02, 0, 0.5, 0.42); }
  { const M = mat4(6.9, 0.012, -4.9, 2.2), c = [0.05, 0.20, 0.38]; put(B(0.075, 0.026, 0.16), M, 0, 0.028, 0, c, -0.9); put(B(0.064, 0.026, 0.075), M, 0, 0.053, -0.010, [0.06, 0.07, 0.08], -1); put(B(0.058, 0.006, 0.066), M, 0, 0.068, -0.010, c, -0.9); for (const x of [-0.036, 0.036]) for (const z of [-0.05, 0.05]) tilt(C(0.016, 0.014, 12), M, x, 0.016, z, rotZ(Math.PI / 2), [0.02, 0.02, 0.02]); shade(mat4(6.9, 0, -4.9, 2.2), 0, 0, 0.17, 0.26); }
  // The leak: a bucket under it
  const [bx, bz] = SPOT.bucket, K = mat4(bx, 0, bz, 0.4); shade(K, 0, 0, 0.8, 0.8);
  add(new THREE.CylinderGeometry(0.19, 0.145, 0.32, 22, 1, true), K.clone().multiply(mat4(0, 0.16, 0)), [0.05, 0.13, 0.27], -0.5); add(sheet((u, v) => { const t = u * Math.PI * 2, R = 0.183 - v * 0.03; return [Math.cos(t) * R, 0.32 - v * 0.26, Math.sin(t) * R]; }, 22, 2, [0, 0.2, 0]), K, [0.035, 0.09, 0.19], -0.3);
  tilt(new THREE.TorusGeometry(0.19, 0.008, 6, 24), K, 0, 0.32, 0, rotX(Math.PI / 2), [0.06, 0.15, 0.30], -0.6); put(new THREE.CircleGeometry(0.165, 22).rotateX(-Math.PI / 2), K, 0, 0.155, 0, [0.05, 0.06, 0.07], -1);

  const mat = propMat(), still = (mesh) => { mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; return mesh; };
  const room = still(new THREE.Mesh(m.build(), mat)), walls = still(new THREE.Mesh(shell.build(), wallMat)), turning = new THREE.Mesh(mf.build(), mat); turning.position.set(SPOT.fan[0], FY, SPOT.fan[1]);
  const under = still(new THREE.Mesh(dark.build(), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 vUv; void main() { vec2 d = abs(vUv - 0.5) * 2.0; float a = (1.0 - smoothstep(0.35, 1.0, d.x)) * (1.0 - smoothstep(0.35, 1.0, d.y)); gl_FragColor = vec4(0.012, 0.006, 0.008, a * 0.72); }' })));
  const md = new Merger({ aCol: 3, aLit: 1 }).add(S(8, 6), mat4(0, 0, 0, 0, 0.012, 0.012, 0.012), { aCol: [0.75, 0.80, 0.85], aLit: -1 }), drop = new THREE.Mesh(md.build(), mat); drop.visible = false;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.80, 1, 28), new THREE.MeshBasicMaterial({ color: 0x8f9aa2, transparent: true, opacity: 0, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.set(bx, 0.162, bz);

  // ── What moves ── the fan, and a drop falling from the roof steel into the bucket. `hit` runs as it lands.
  const TOP = 9.2, FALL = Math.sqrt((TOP - 0.16) / 4.9); let from = 0, landed = true;
  const update = (t, dt, calm, hit) => {
    if (!calm) turning.rotation.y -= dt * 1.5;
    const p = t - from; if (p > 3.4 || p < 0) { from = t; landed = false; }
    else if (p < FALL) { drop.visible = true; drop.position.set(bx, TOP - 4.9 * p * p, bz); drop.scale.y = 1 + p * 5; }
    else { drop.visible = false; if (!landed) { landed = true; hit(); } }
    const q = (p - FALL) / 0.9; ring.material.opacity = q > 0 && q < 1 ? (1 - q) * 0.35 : 0; ring.scale.setScalar(0.02 + Math.max(0, Math.min(1, q)) * 0.14);
  };
  return { objects: [room, walls, under, turning, drop, ring], update, tris: room.geometry.index.count / 3 };
}
