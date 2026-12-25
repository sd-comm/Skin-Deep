// ══ BUILD + BAKE ══ (dev-only)   SITE=<id> node bake.mjs [--rays 128] [--quick] [--map]
// Builds the mosque, path-traces sky and bounced light into its vertices across worker threads,
// and writes public/mosques/<id>/model.bin (gzip) for the runtime loader.
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { gzipSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import { LIGHT, BAKE_MAX, sky } from '../../public/app/mosques/light.js';
import { SITE, LOAD, outDir } from './sites.mjs';
const L0 = LIGHT[SITE], SUN_DIR = L0.dir, SUN_E = L0.E;

// ── BVH ── binned SAH, flat arrays
function buildBVH(pos, idx) {
  const n = idx.length / 3, c = new Float32Array(n * 3), bb = new Float32Array(n * 6), order = new Uint32Array(n);
  for (let i = 0; i < n; i++) { order[i] = i; for (let d = 0; d < 3; d++) { const a = pos[idx[i * 3] * 3 + d], b = pos[idx[i * 3 + 1] * 3 + d], e = pos[idx[i * 3 + 2] * 3 + d]; bb[i * 6 + d] = Math.min(a, b, e); bb[i * 6 + 3 + d] = Math.max(a, b, e); c[i * 3 + d] = (a + b + e) / 3; } }
  const nb = new Float32Array(new SharedArrayBuffer(n * 2 * 6 * 4)), nd = new Int32Array(new SharedArrayBuffer(n * 2 * 2 * 4)); let cnt = 1; const st = [[0, 0, n]], B = 12;
  while (st.length) {
    const [node, s, e] = st.pop(), mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9], cn = [1e9, 1e9, 1e9], cx = [-1e9, -1e9, -1e9];
    for (let i = s; i < e; i++) { const t = order[i]; for (let d = 0; d < 3; d++) { if (bb[t * 6 + d] < mn[d]) mn[d] = bb[t * 6 + d]; if (bb[t * 6 + 3 + d] > mx[d]) mx[d] = bb[t * 6 + 3 + d]; const v = c[t * 3 + d]; if (v < cn[d]) cn[d] = v; if (v > cx[d]) cx[d] = v; } }
    for (let d = 0; d < 3; d++) { nb[node * 6 + d] = mn[d]; nb[node * 6 + 3 + d] = mx[d]; }
    const m = e - s; let ax = 0; for (let d = 1; d < 3; d++) if (cx[d] - cn[d] > cx[ax] - cn[ax]) ax = d; const ex = cx[ax] - cn[ax];
    if (m <= 4 || ex < 1e-6) { nd[node * 2] = -s - 1; nd[node * 2 + 1] = m; continue; }
    const bc = new Uint32Array(B), bm = new Float32Array(B * 6); for (let i = 0; i < B; i++) for (let d = 0; d < 3; d++) { bm[i * 6 + d] = 1e9; bm[i * 6 + 3 + d] = -1e9; }
    const bin = (t) => Math.min(B - 1, ((c[t * 3 + ax] - cn[ax]) / ex * B) | 0);
    for (let i = s; i < e; i++) { const t = order[i], k = bin(t); bc[k]++; for (let d = 0; d < 3; d++) { bm[k * 6 + d] = Math.min(bm[k * 6 + d], bb[t * 6 + d]); bm[k * 6 + 3 + d] = Math.max(bm[k * 6 + 3 + d], bb[t * 6 + 3 + d]); } }
    const area = (a) => { const x = a[3] - a[0], y = a[4] - a[1], z = a[5] - a[2]; return x < 0 ? 0 : x * y + y * z + z * x; }, L = [], acc = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; let q = 0;
    const grow = (k) => { for (let d = 0; d < 3; d++) { acc[d] = Math.min(acc[d], bm[k * 6 + d]); acc[3 + d] = Math.max(acc[3 + d], bm[k * 6 + 3 + d]); } };
    for (let k = 0; k < B - 1; k++) { grow(k); q += bc[k]; L.push(area(acc) * q); }
    acc.splice(0, 6, 1e9, 1e9, 1e9, -1e9, -1e9, -1e9); q = 0; let best = 1e30, bk = -1; for (let k = B - 1; k > 0; k--) { grow(k); q += bc[k]; const cst = L[k - 1] + area(acc) * q; if (cst < best && q && q < m) { best = cst; bk = k; } }
    let i = s, j = e - 1; if (bk >= 0) while (i <= j) { if (bin(order[i]) < bk) i++; else { const t = order[i]; order[i] = order[j]; order[j--] = t; } }
    if (i === s || i === e) i = (s + e) >> 1;
    const l = cnt; cnt += 2; nd[node * 2] = l; nd[node * 2 + 1] = 0; st.push([l, s, i], [l + 1, i, e]);
  }
  const T = new Float32Array(new SharedArrayBuffer(n * 9 * 4)), id = new Uint32Array(new SharedArrayBuffer(n * 4));   // leaf-ordered v0,e1,e2
  for (let i = 0; i < n; i++) { const t = order[i]; id[i] = t; const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, e = idx[t * 3 + 2] * 3; for (let d = 0; d < 3; d++) { T[i * 9 + d] = pos[a + d]; T[i * 9 + 3 + d] = pos[b + d] - pos[a + d]; T[i * 9 + 6 + d] = pos[e + d] - pos[a + d]; } }
  return { nb, nd, T, id };
}
const stack = new Int32Array(96), hit = { t: 0, id: -1, u: 0, v: 0, back: false };
function trace(B, ox, oy, oz, dx, dy, dz, tmax, any) {
  const { nb, nd, T, id } = B, ix = 1 / (dx || 1e-12), iy = 1 / (dy || 1e-12), iz = 1 / (dz || 1e-12); let sp = 0, best = tmax, h = -1, hu = 0, hv = 0, hb = false; stack[sp++] = 0;
  const box = (k) => { k *= 6; let a = (nb[k] - ox) * ix, b = (nb[k + 3] - ox) * ix, t0 = a < b ? a : b, t1 = a < b ? b : a; a = (nb[k + 1] - oy) * iy; b = (nb[k + 4] - oy) * iy; if (a > b) { const q = a; a = b; b = q; } if (a > t0) t0 = a; if (b < t1) t1 = b; a = (nb[k + 2] - oz) * iz; b = (nb[k + 5] - oz) * iz; if (a > b) { const q = a; a = b; b = q; } if (a > t0) t0 = a; if (b < t1) t1 = b; return t1 >= t0 && t1 > 0 && t0 < best ? t0 : 1e30; };
  while (sp) {
    const n = stack[--sp], c = nd[n * 2];
    if (c < 0) { for (let i = -c - 1, e = i + nd[n * 2 + 1]; i < e; i++) { const k = i * 9, e1x = T[k + 3], e1y = T[k + 4], e1z = T[k + 5], e2x = T[k + 6], e2y = T[k + 7], e2z = T[k + 8], px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz; if (det > -1e-12 && det < 1e-12) continue; const inv = 1 / det, tx = ox - T[k], ty = oy - T[k + 1], tz = oz - T[k + 2], u = (tx * px + ty * py + tz * pz) * inv; if (u < 0 || u > 1) continue; const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (dx * qx + dy * qy + dz * qz) * inv; if (v < 0 || u + v > 1) continue; const t = (e2x * qx + e2y * qy + e2z * qz) * inv; if (t > 1e-4 && t < best) { if (any) return true; best = t; h = i; hu = u; hv = v; hb = det < 0; } } continue; }
    const a = box(c), b = box(c + 1); if (a < b) { if (b < 1e29) stack[sp++] = c + 1; stack[sp++] = c; } else if (b < 1e29) { if (a < 1e29) stack[sp++] = c; stack[sp++] = c + 1; } else if (a < 1e29) stack[sp++] = c;
  }
  if (any) return false; hit.t = best; hit.id = h < 0 ? -1 : id[h]; hit.u = hu; hit.v = hv; hit.back = hb; return h >= 0;
}

if (!isMainThread) {
  const { g, B, adjS, adj, E0, E, EL, AL, lamps, F, D, A, next } = workerData, { pos, nor, idx, mat } = g; let seed = workerData.seed; const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const o = [0, 0, 0], s = [0, 0, 0]; const origin = (v) => {     // a point near the vertex on one of its triangles, lifted off the surface
    const k = adjS[v] + ((rnd() * (adjS[v + 1] - adjS[v])) | 0), t = adj[k] * 3; let a = rnd(), b = rnd(); if (a + b > 1) { a = 1 - a; b = 1 - b; } a *= 0.42; b *= 0.42; const c = 1 - a - b; let i0 = idx[t], i1 = idx[t + 1], i2 = idx[t + 2]; if (i1 === v) { i1 = i0; } else if (i2 === v) { i2 = i0; }
    for (let d = 0; d < 3; d++) o[d] = pos[v * 3 + d] * c + pos[i1 * 3 + d] * a + pos[i2 * 3 + d] * b + nor[v * 3 + d] * 0.012; };
  parentPort.on('message', ({ pass, rays }) => {
    const nv = pos.length / 3; let done;
    while ((done = Atomics.add(next, 0, 512)) < nv) for (let v = done; v < Math.min(nv, done + 512); v++) {
      const nx = nor[v * 3], ny = nor[v * 3 + 1], nz = nor[v * 3 + 2];
      if (adjS[v + 1] === adjS[v]) { F[v] = 1; continue; }
      if (pass === 0) { const c = nx * SUN_DIR[0] + ny * SUN_DIR[1] + nz * SUN_DIR[2]; let q = 0; if (c > 0) for (let k = 0; k < 10; k++) { origin(v); if (!trace(B, o[0], o[1], o[2], ...SUN_DIR, 1e4, true)) q++; } for (let d = 0; d < 3; d++) E0[v * 3 + d] = Math.max(0, c) * q / 10 * SUN_E[d];
        for (const [lx, ly, lz, r, cr, cg, cb] of lamps) {               // lamps: soft spheres of intensity c, with shadows
          const X = lx - pos[v * 3], Y = ly - pos[v * 3 + 1], Z = lz - pos[v * 3 + 2], d2 = X * X + Y * Y + Z * Z; if (d2 > 900 || X * nx + Y * ny + Z * nz < -r) continue; let q2 = 0; const n = 6;
          for (let k = 0; k < n; k++) { origin(v); const a = rnd() * 6.2832, h = rnd() * 2 - 1, w = Math.sqrt(1 - h * h) * r, dx = lx + Math.cos(a) * w - o[0], dy = ly + h * r - o[1], dz = lz + Math.sin(a) * w - o[2], l = Math.hypot(dx, dy, dz), cs = (dx * nx + dy * ny + dz * nz) / l; if (cs > 0 && !trace(B, o[0], o[1], o[2], dx / l, dy / l, dz / l, l, true)) q2 += cs / (l * l + r * r); }
          EL[v * 3] += cr * q2 / n; EL[v * 3 + 1] += cg * q2 / n; EL[v * 3 + 2] += cb * q2 / n; }
        continue; }
      const sg = nz >= 0 ? 1 : -1, aa = -1 / (sg + nz), bb = nx * ny * aa, tx = 1 + sg * nx * nx * aa, ty = sg * bb, tz = -sg * nx, bx = bb, by = sg + ny * ny * aa, bz = -ny;
      let r = 0, gg = 0, bl = 0, bad = 0, ok = 0, ao = 0, mx = 0, my = 0, mz = 0; const m = Math.round(Math.sqrt(rays)), jx = rnd();
      for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) { const u = (i + rnd()) / m, ph = 2 * Math.PI * ((j + rnd()) / m), rr = Math.sqrt(u), lx = rr * Math.cos(ph), ly = rr * Math.sin(ph), lz = Math.sqrt(1 - u), dx = tx * lx + bx * ly + nx * lz, dy = ty * lx + by * ly + ny * lz, dz = tz * lx + bz * ly + nz * lz; origin(v);
        if (trace(B, o[0], o[1], o[2], dx, dy, dz, 1e4, false)) { if (hit.back) { bad++; continue; } ok++; if (hit.t > 3.5) ao++; else ao += hit.t / 3.5; const t = hit.id * 3, i0 = idx[t], i1 = idx[t + 1], i2 = idx[t + 2], w0 = 1 - hit.u - hit.v, al = i0 * 3; for (let d = 0; d < 3; d++) s[d] = AL[al + d] / Math.PI * (w0 * (E0[i0 * 3 + d] + E[i0 * 3 + d]) + hit.u * (E0[i1 * 3 + d] + E[i1 * 3 + d]) + hit.v * (E0[i2 * 3 + d] + E[i2 * 3 + d])); }
        else { ok++; ao++; sky(L0, dx, dy, dz, s); }
        r += s[0]; gg += s[1]; bl += s[2]; const L = s[0] + s[1] + s[2]; mx += dx * L; my += dy * L; mz += dz * L; }
      F[v] = bad > ok * 0.8 ? 1 : 0; workerData.H[v] = ok <= m * m * 0.012 ? 1 : 0; const k = Math.PI / Math.max(1, ok); workerData.EN[v * 3] = r * k; workerData.EN[v * 3 + 1] = gg * k; workerData.EN[v * 3 + 2] = bl * k; const l = Math.hypot(mx, my, mz) || 1; D[v * 3] = mx / l; D[v * 3 + 1] = my / l; D[v * 3 + 2] = mz / l; A[v] = ao / Math.max(1, ok);
    }
    parentPort.postMessage(0);
  });
} else {
  const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : +process.argv[i + 1]; }, quick = process.argv.includes('--quick');
  const { spec } = await LOAD[SITE](), FLOORS = spec.floors, lamps = spec.lamps || [], levels = spec.levels || 1, VK = spec.vk || 1;
  console.time('model'); const G = spec.build().build(); console.timeEnd('model'); const nv = G.pos.length / 3, nt = G.idx.length / 3; console.log(nv, 'verts', nt, 'tris');
  const sh = (a) => { const o = new a.constructor(new SharedArrayBuffer(a.byteLength)); o.set(a); return o; }, f3 = () => new Float32Array(new SharedArrayBuffer(nv * 12)); const g = { pos: sh(G.pos), nor: sh(G.nor), idx: sh(G.idx), mat: sh(G.mat) };
  console.time('bvh'); // `clear` finishes (glass, the lamps themselves) stop no light: their triangles collapse to a point no ray can hit
  const seen = g.idx.slice(); if (spec.clear) for (let t = 0; t < nt * 3; t += 3) if (spec.clear(G.mat[G.idx[t]])) seen[t + 1] = seen[t + 2] = seen[t];
  const B = buildBVH(g.pos, seen); console.timeEnd('bvh');
  const adjS = new Uint32Array(new SharedArrayBuffer((nv + 1) * 4)), adj = new Uint32Array(new SharedArrayBuffer(nt * 12)); for (const i of G.idx) adjS[i + 1]++; for (let i = 0; i < nv; i++) adjS[i + 1] += adjS[i]; { const p = adjS.slice(); for (let i = 0; i < nt * 3; i++) adj[p[G.idx[i]]++] = (i / 3) | 0; }
  const E0 = f3(), E = f3(), EL = f3(), AL = f3(), EN = f3(), D = f3(), F = new Uint8Array(new SharedArrayBuffer(nv)), A = new Float32Array(new SharedArrayBuffer(nv * 4)), next = new Int32Array(new SharedArrayBuffer(4)), H = new Uint8Array(new SharedArrayBuffer(nv));
  for (let i = 0; i < nv; i++) AL.set(spec.albedo(G.mat[i], G.tint[i]), i * 3);
  // weld by position + normal so light is continuous across UV and material seams; also used to heal buried vertices
  const N = Math.max(2, Math.min(12, os.cpus().length - 4)), W = Array.from({ length: N }, (_, i) => new Worker(fileURLToPath(import.meta.url), { workerData: { g, B, adjS, adj, E0, E, EL, AL, lamps, EN, F, D, A, H, next, seed: i * 7919 + 1 } }));
  const run = (m) => { next[0] = 0; return Promise.all(W.map(w => new Promise(r => { w.once('message', r); w.postMessage(m); }))); };
  const smooth = (X, it) => { const T = new Float32Array(nv * 3), C = new Float32Array(nv); for (let k = 0; k < it; k++) { T.fill(0); C.fill(0); for (let t = 0; t < nt * 3; t += 3) for (let e = 0; e < 3; e++) { const a = G.idx[t + e], b = G.idx[t + (e + 1) % 3]; for (const [p, q] of [[a, b], [b, a]]) if (!F[q]) { const w = 1; for (let d = 0; d < 3; d++) T[p * 3 + d] += X[q * 3 + d] * w; C[p] += w; } } for (let i = 0; i < nv; i++) { if (!C[i]) continue; const own = F[i] ? 0 : 0.62; for (let d = 0; d < 3; d++) X[i * 3 + d] = X[i * 3 + d] * own + T[i * 3 + d] / C[i] * (1 - own); if (F[i] && C[i]) F[i] = 0; } } };
  const seam = new Map(), gid = new Uint32Array(nv); for (let i = 0; i < nv; i++) { const q = (a, k, m) => Math.round(a[i * 3 + k] * m), k = `${q(G.pos, 0, 200)},${q(G.pos, 1, 200)},${q(G.pos, 2, 200)},${q(G.nor, 0, 6)},${q(G.nor, 1, 6)},${q(G.nor, 2, 6)}`; let g2 = seam.get(k); if (g2 === undefined) seam.set(k, g2 = seam.size); gid[i] = g2; }
  const stitch = (X, heal) => { const n = X.length / nv, S = new Float64Array(seam.size * n), C = new Uint32Array(seam.size); for (let i = 0; i < nv; i++) if (!F[i]) { C[gid[i]]++; for (let d = 0; d < n; d++) S[gid[i] * n + d] += X[i * n + d]; } for (let i = 0; i < nv; i++) { const c = C[gid[i]]; if (c) { for (let d = 0; d < n; d++) X[i * n + d] = S[gid[i] * n + d] / c; if (heal) F[i] = 0; } } };
  const mapOnly = process.argv.includes('--map');              // geometry unchanged: only rebuild the collision maps inside model.bin
  console.time('bake'); if (!mapOnly) { await run({ pass: 0 }); if (spec.cap) for (let i = 0; i < nv * 3; i++) EL[i] = Math.min(EL[i], spec.cap);   // a fitting centimetres from its own tube would speckle the walls
    if (lamps.length) { stitch(EL); smooth(EL, 1); E.set(EL); } } const R = mapOnly ? [] : quick ? [25, 25, 36] : [49, 64, 81, arg('rays', 196)];
  for (let p = 0; p < R.length; p++) { await run({ pass: p + 1, rays: R[p] }); const n = F.reduce((a, c) => a + c, 0); for (let k = 0; k < (p === R.length - 1 ? 3 : 4); k++) { stitch(EN, true); smooth(EN, 1); } stitch(EN); if (p === R.length - 1) { stitch(D); stitch(A); } for (let i = 0; i < nv * 3; i++) E[i] = EN[i] + EL[i]; console.log('pass', p + 1, 'buried', n); } console.timeEnd('bake'); W.forEach(w => w.terminate());

  // ── Collision ── 0.125 m bitmap: anything the mesh puts between knee and head height above the local floor
  const CS = 0.125, x0 = -64, z0 = -32, W2 = Math.round(128 / CS), H2 = Math.round(128 / CS), solids = [];
  for (let lv = 0; lv < levels; lv++) { const solid = new Uint8Array(W2 * H2 / 8); solids.push(solid);
  const fl = (x, z) => { let y = null; for (const f of FLOORS) if (((f[6] || 0) === lv || f[6] === 2) && x >= f[0] && x <= f[2] && z >= f[1] && z <= f[3]) y = f.length > 5 ? f[4] + (f[5] - f[4]) * (z - f[1]) / (f[3] - f[1]) : f[4]; return y; };
  const flo = new Float32Array(W2 * H2).fill(-99); for (let j = 0; j < H2; j++) for (let i = 0; i < W2; i++) { const y = fl(x0 + (i + 0.5) * CS, z0 + (j + 0.5) * CS); if (y !== null) flo[j * W2 + i] = y; }
  // a step you can climb is not a wall: near an edge, judge height from the higher of the two floors
  const low = flo.slice(), RD = 8; for (let j = RD; j < H2 - RD; j++) for (let i = RD; i < W2 - RD; i++) { const y = low[j * W2 + i]; let m = y; for (let a = -RD; a <= RD; a++) for (let c = -RD; c <= RD; c++) { const q = low[(j + a) * W2 + i + c]; if (q > m && q - y < 0.65) m = q; } flo[j * W2 + i] = m; }
  for (let t = 0; t < nt; t++) { if (!G.solid[t]) continue; const P = [0, 1, 2].map(k => { const i = G.idx[t * 3 + k] * 3; return [G.pos[i], G.pos[i + 1], G.pos[i + 2]]; }), l = Math.max(Math.hypot(P[0][0] - P[1][0], P[0][1] - P[1][1], P[0][2] - P[1][2]), Math.hypot(P[1][0] - P[2][0], P[1][1] - P[2][1], P[1][2] - P[2][2]), Math.hypot(P[2][0] - P[0][0], P[2][1] - P[0][1], P[2][2] - P[0][2])), n = Math.ceil(l / 0.09);
    for (let a = 0; a <= n; a++) for (let b = 0; b <= n - a; b++) { const u = a / n, v = b / n, w = 1 - u - v, x = P[0][0] * w + P[1][0] * u + P[2][0] * v, y = P[0][1] * w + P[1][1] * u + P[2][1] * v, z = P[0][2] * w + P[1][2] * u + P[2][2] * v, i = Math.floor((x - x0) / CS), j = Math.floor((z - z0) / CS); if (i < 0 || j < 0 || i >= W2 || j >= H2) continue; const f = flo[j * W2 + i]; if (y > f + 0.42 && y < f + 1.75) solid[(j * W2 + i) >> 3] |= 1 << ((j * W2 + i) & 7); } } }

  // ── Air ── 0.25 m voxels, 8 m of height per 32-bit word (`vk` words a cell) so the trailing camera can stay out of the stone
  const VX = 0.25, VW = 512, vox = new Uint32Array(VW * VW * VK);
  for (let t = 0; t < nt; t++) { if (!G.solid[t]) continue; const P = [0, 1, 2].map(k => { const i = G.idx[t * 3 + k] * 3; return [G.pos[i], G.pos[i + 1], G.pos[i + 2]]; }), len = (a, c) => Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]), n = Math.ceil(Math.max(len(P[0], P[1]), len(P[1], P[2]), len(P[2], P[0])) / 0.18);
    for (let a = 0; a <= n; a++) for (let b = 0; b <= n - a; b++) { const u = a / n, v = b / n, w = 1 - u - v, [x, y, z] = [0, 1, 2].map(d => P[0][d] * w + P[1][d] * u + P[2][d] * v), i = Math.floor((x - x0) / VX), j = Math.floor((z - z0) / VX), k = Math.floor((y + 0.5) / VX); if (i >= 0 && j >= 0 && i < VW && j < VW && k >= 0 && k < 32 * VK) vox[(j * VW + i) * VK + (k >> 5)] |= 1 << (k & 31); } }
  // boxes the camera must stay out of though they are open to walk under (porch arches, canopies)
  for (const [a, b, c, d, e, f] of spec.keepOut || []) for (let i = Math.floor((a - x0) / VX); i <= (d - x0) / VX; i++) for (let j = Math.floor((c - z0) / VX); j <= (f - z0) / VX; j++) for (let k = Math.floor((b + 0.5) / VX); k <= (e + 0.5) / VX; k++) vox[(j * VW + i) * VK + (k >> 5)] |= 1 << (k & 31);
  const maps = [...solids, new Uint8Array(vox.buffer)], colHead = { levels, vk: VK, cs: CS, x0, z0, w: W2, h: H2, vx: VX, vw: VW, vy: -0.5 };
  if (mapOnly) { const { readFileSync } = await import('node:fs'), { gunzipSync } = await import('node:zlib'), f = outDir + 'model.bin', M = gunzipSync(readFileSync(f)), hl = M.readUInt32LE(0), hd = JSON.parse(M.subarray(4, 4 + hl)), body = M.subarray(4 + hl, 4 + hl + hd.verts * 20 + hd.idx * 2); hd.floors = FLOORS; hd.col = colHead; const h2 = Buffer.from(JSON.stringify(hd)), l2 = Buffer.alloc(4); l2.writeUInt32LE(h2.length); const o = gzipSync(Buffer.concat([l2, h2, body, ...maps]), { level: 9 }); writeFileSync(f, o); console.log('maps rebuilt; model.bin', (o.length / 1e6).toFixed(2), 'MB'); process.exit(0); }

  // ── Pack ── 20 bytes a vertex, split into ~18 m chunks with 16-bit indices
  const oct = (x, y, z) => { const s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; let a = x / s, b = y / s; if (z < 0) { const t = (1 - Math.abs(b)) * (a >= 0 ? 1 : -1); b = (1 - Math.abs(a)) * (b >= 0 ? 1 : -1); a = t; } return [Math.round(a * 127), Math.round(b * 127)]; };
  // A site may keep a crowded room in chunks of its own, with whatever stands nearest the visitor drawn first: spec.room(x, y, z, ny) → order, or null
  const order = new Float32Array(nt), cells = new Map(), key = (t) => { const i = G.idx[t * 3] * 3, x = G.pos[i], z = G.pos[i + 2], o = spec.room?.(x, G.pos[i + 1], z, G.nor[i + 1]) ?? null; if (o !== null) { order[t] = o; return 'room'; } const far = spec.far(x, z); if (far) return 'f' + Math.floor((Math.atan2(x, z - 30) + Math.PI) / (Math.PI / 4)); return Math.floor((x + 9) / 18) + ',' + Math.floor(z / 18); };
  let gone = 0; for (let t = 0; t < nt; t++) { if (H[G.idx[t * 3]] && H[G.idx[t * 3 + 1]] && H[G.idx[t * 3 + 2]]) { gone++; continue; } if (spec.skip?.(G.mat[G.idx[t * 3]])) continue; const k = key(t); (cells.get(k) || cells.set(k, []).get(k)).push(t); }
  console.log('culled', gone, 'buried triangles'); const chunks = [], VB = [], IB = []; let vo = 0, io = 0;
  const flush = (map, ids, far) => { const n = map.size, buf = new DataView(new ArrayBuffer(n * 20)), S = far ? 24 : 400, mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (const i of map.keys()) for (let d = 0; d < 3; d++) { mn[d] = Math.min(mn[d], G.pos[i * 3 + d]); mx[d] = Math.max(mx[d], G.pos[i * 3 + d]); } const o = mn.map((v, d) => (v + mx[d]) / 2), sc = Math.max(...mx.map((v, d) => v - mn[d])) / 2 / 32760 || 1e-6;
    let q = 0; for (const i of map.keys()) { const p = q++ * 20, m = G.mat[i]; for (let d = 0; d < 3; d++) buf.setInt16(p + d * 2, Math.round((G.pos[i * 3 + d] - o[d]) / sc), true); buf.setUint8(p + 6, m); buf.setUint8(p + 7, G.tint[i]); const a = oct(G.nor[i * 3], G.nor[i * 3 + 1], G.nor[i * 3 + 2]), b = oct(D[i * 3], D[i * 3 + 1], D[i * 3 + 2]); buf.setInt8(p + 8, a[0]); buf.setInt8(p + 9, a[1]); buf.setInt8(p + 10, b[0]); buf.setInt8(p + 11, b[1]);
      const atlas = m === 4 || m === 5 || m === 15, us = atlas ? 16384 : 256, cl = (v) => Math.max(-32767, Math.min(32767, Math.round(v))); buf.setInt16(p + 12, cl(G.uv[i * 2] * us), true); buf.setInt16(p + 14, cl(G.uv[i * 2 + 1] * us), true); for (let d = 0; d < 3; d++) buf.setUint8(p + 16 + d, Math.round(255 * Math.cbrt(Math.min(1, E[i * 3 + d] / BAKE_MAX)))); buf.setUint8(p + 19, Math.round(255 * Math.min(1, A[i]))); }
    chunks.push({ v: vo, n, i: io, c: ids.length, o: o.map(v => +v.toFixed(4)), s: sc, r: +(Math.hypot(...mx.map((v, d) => v - mn[d])) / 2).toFixed(2), far: far ? 1 : 0 }); VB.push(new Uint8Array(buf.buffer)); IB.push(new Uint16Array(ids)); vo += n; io += ids.length; };
  for (const [k, ts] of cells) { if (k === 'room') ts.sort((a, b) => order[a] - order[b]); let map = new Map(), ids = []; for (const t of ts) { if (map.size > 65000) { flush(map, ids, k[0] === 'f'); map = new Map(); ids = []; } for (let e = 0; e < 3; e++) { const i = G.idx[t * 3 + e]; let j = map.get(i); if (j === undefined) map.set(i, j = map.size); ids.push(j); } } flush(map, ids, k[0] === 'f'); }
  // Planar layout (byte-plane + delta) compresses far better than interleaved vertices
  const V = Buffer.concat(VB), P = Buffer.alloc(V.length); for (let k = 0; k < 20; k++) { let pr = 0; for (let i = 0; i < vo; i++) { const v = V[i * 20 + k]; P[k * vo + i] = (v - pr) & 255; pr = v; } }
  const I16 = new Uint16Array(io); { let q = 0; for (const a of IB) { let pr = 0; for (const v of a) { I16[q++] = (v - pr) & 65535; pr = v; } } } const Ib = new Uint8Array(io * 2); for (let i = 0; i < io; i++) { Ib[i] = I16[i] & 255; Ib[io + i] = I16[i] >> 8; }
  const head = Buffer.from(JSON.stringify({ verts: vo, idx: io, chunks, floors: FLOORS, col: colHead })), len = Buffer.alloc(4); len.writeUInt32LE(head.length);
  const out = gzipSync(Buffer.concat([len, head, P, Ib, ...maps]), { level: 9 }), dir = outDir; mkdirSync(dir, { recursive: true }); writeFileSync(dir + 'model.bin', out); console.log('model.bin', (out.length / 1e6).toFixed(2), 'MB', chunks.length, 'chunks'); process.exit(0);
}
