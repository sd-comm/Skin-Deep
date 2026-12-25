// Small joinery shared by the shops on Bussorah Street (dev-only): scopes, softened boxes and bent tube, all on one Builder.
import { mat, THREE } from './kit.mjs';
export const shopParts = (b) => {
  const PI = Math.PI, tint = (t, fn) => { const o = b.tint; b.tint = t; fn(); b.tint = o; }, fine = (L, fn) => { const o = b.L; b.L = L; fn(); b.L = o; }, ghost = (fn) => { const o = b.solid; b.solid = false; fn(); b.solid = o; }, on = (x, y, z, ry, fn) => b.at(mat(x, y, z, ry), fn);
  const euler = (x, y, z, rx, ry, rz, fn) => b.at(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z), fn);
  // Box with softened edges: nothing in here has a knife edge. `skip` lists hidden faces as in Builder.box
  const rbox = (x0, y0, z0, x1, y1, z1, c, mt, skip = '') => { const lo = [x0, y0, z0], hi = [x1, y1, z1], N = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], ch = 'xyzXYZ';
    const P = (s, ax) => s.map((v, d) => v > 0 ? hi[d] - (d === ax ? 0 : c) : lo[d] + (d === ax ? 0 : c)), n = (s, ax) => N[ax].map(v => v * s[ax]), hid = (s, ax) => skip.includes(ch[ax + (s > 0 ? 3 : 0)]);
    for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) { if (hid(s, ax)) continue; const [u, v] = [(ax + 1) % 3, (ax + 2) % 3], q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const r = [0, 0, 0]; r[ax] = s; r[u] = i; r[v] = j; return P(r, ax); }); b.quad(...q, n([s, s, s], ax), null, mt); }
    for (let a = 0; a < 3; a++) { const e = (a + 1) % 3, t = (a + 2) % 3; for (const i of [-1, 1]) for (const j of [-1, 1]) { if (hid(i, a) || hid(j, e)) continue; const S = (k) => { const r = [0, 0, 0]; r[a] = i; r[e] = j; r[t] = k; return r; }; b.quad(P(S(-1), a), P(S(-1), e), P(S(1), e), P(S(1), a), [n(S(0), a), n(S(0), e), n(S(0), e), n(S(0), a)], null, mt); } }
    for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) { const s = [i, j, k]; if (hid(i, 0) || hid(j, 1) || hid(k, 2)) continue; b.tri(P(s, 0), P(s, 1), P(s, 2), n(s, 0), n(s, 1), n(s, 2), null, mt); } };
  const tube = (pts, r, seg, mt, n = 4) => { const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), m = Math.max(1, (pts.length - 1) * n), fr = c.computeFrenetFrames(m, false); b.surf((u, v) => { const i = Math.round(v * m), p = c.getPoint(i / m), a = -u * 2 * PI; return [0, 1, 2].map(d => p.getComponent(d) + r * (Math.cos(a) * fr.normals[i].getComponent(d) + Math.sin(a) * fr.binormals[i].getComponent(d))); }, seg, m, mt, { closeU: true, flip: true, uvm: (i, j) => [i / seg * r * 6.28, j * .05] }); };
  return { tint, fine, ghost, on, euler, rbox, tube };
};
