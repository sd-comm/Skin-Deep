// ══ JAMA MASJID, OLD DELHI (1650–56) ══ — modelled in metres.
// +X north, +Z east (towards Mecca is −Z), y = 0 is the courtyard paving, z = 0 the façade of the prayer-hall wings.
// Plan from satellite imagery, elevations scaled from frontal photographs against the 40 m minarets.
import { THREE, Builder, MAT, mat, cusped, pointed, outline, offsetArch, cutArch, soffit, archBand, hash } from './kit.mjs';
import { uvOf } from './atlas-layout.mjs';
const { SAND, SANDP, MARB, MARBP, INLAY, SCRIPT, PAVE, FLOOR, CARPET, BLACK, BRASS, DOME, WOOD, LEAF, CITY, RELIEF, LAMP, GROUND, SANDC } = MAT;
const PI = Math.PI, sin = Math.sin, cos = Math.cos;

export const PF = 1.15;                         // prayer-hall floor
export const COURT = { x: 49, z: 77, w: -24 };  // half-width, east arcade line, west wall
export const ARC_D = 5.6, ARC_Y = 0.6;          // cloister depth + floor
export const POOL = { x: 0, z: 31, hx: 7.1, hz: 6.4, rim: 1.35, y: 0.62, water: 0.40 };

export function buildJama() {
  const b = new Builder();
  const rcell = (k) => uvOf(k);
  { const u = uvOf('net', 0); b.wrap = [u[0], u[1], u[2] - u[0], u[3] - u[1]]; }
  const wide = (L, fn) => { const o = b.L; b.L = Math.max(o, L); fn(); b.L = o; };
  const cell = (x0, y0, x1, y1, z, k, m = INLAY, flip = false) => { const u = rcell(k); b.rect(x0, y0, x1, y1, z, m, flip ? [u[2], u[1], u[0], u[3]] : u); };

  // ── Parapet of cusped merlons, running +X from 0 to len at y, thickness t ──
  function merlons(len, y, { pitch = 0.87, h = 1.12, t = 0.26, trim = MARBP, body = SANDP } = {}) {
    const n = Math.max(1, Math.round(len / pitch)), p = len / n, w = p * 0.92, a = w / 2;
    const A = cusped(a, h * 0.52, h * 0.48, 1, { seg: 2, sag: 0.16, ogee: 0.2 }), o = [[a, 0], ...outline(A), [-a, 0]];
    const s = 0.80, inner = o.map(([x, yy]) => [x * s, yy * (1 - (1 - s) * a / h) - (yy > 0.01 ? 0.02 : 0)]);
    for (let i = 0; i < n; i++) b.at(mat((i + 0.5) * p, y, 0), () => {
      for (let k = 0; k < o.length - 1; k++) {
        b.quad([...o[k], 0], [...o[k + 1], 0], [...inner[k + 1], 0], [...inner[k], 0], [0, 0, 1], null, trim);
        const dx = o[k + 1][0] - o[k][0], dy = o[k + 1][1] - o[k][1], l = Math.hypot(dx, dy) || 1;
        b.quad([...o[k], 0], [...o[k], -t], [...o[k + 1], -t], [...o[k + 1], 0], [dy / l, -dx / l, 0], null, trim);
      }
      b.poly(inner, 0, body); b.poly(o, -t, SANDP, { back: true });
    });
  }
  const cornice = (x0, x1, y, z, prof, m) => wide(3.2, () => b.mould(prof.map(([o, h]) => [o, y + h]), [[x1, z], [x0, z]], m));   // faces +Z
  const CYMA = [[0, 0], [0.05, 0.02], [0.07, 0.08], [0.16, 0.15], [0.19, 0.24], [0.19, 0.30], [0, 0.32]];
  const BASE = [[0.16, 0], [0.16, 0.12], [0.11, 0.17], [0.08, 0.26], [0.03, 0.30], [0, 0.34]];

  // Brass finial (kalasha) of height h
  function finial(h, m = BRASS, seg = 10) {
    const k = h / 5; const P = h < 1.6 ? [[0.42, 0], [0.16, 0.32], [0.50, 0.85], [0.14, 1.30], [0.13, 1.56], [0.33, 1.95], [0.10, 2.36], [0.20, 2.95], [0.02, 5]] : [[0.42, 0], [0.20, 0.18], [0.16, 0.32], [0.44, 0.62], [0.50, 0.85], [0.40, 1.12], [0.14, 1.30], [0.26, 1.42], [0.13, 1.56], [0.24, 1.70], [0.33, 1.95], [0.22, 2.22], [0.10, 2.36], [0.20, 2.48], [0.09, 2.62], [0.20, 2.95], [0.17, 3.4], [0.02, 5]];
    b.lathe(P.map(([r, y]) => [r * k, y * k]), h < 1.6 ? 6 : seg, m);
  }

  // Bulbous dome: marble gores parted by black strips, a lotus crown and finial. R = widest radius.
  function dome(R, { ribs = 32, rows = 20, H = R * 1.62, neck = 0.90, strip = 0.16, fin = R * 0.62, smooth = false } = {}) {
    const prof = (t) => {                                   // t 0..1 base → crown
      const K = [[neck, 0], [0.965, 0.10], [1.0, 0.24], [0.985, 0.38], [0.925, 0.53], [0.80, 0.69], [0.62, 0.82], [0.40, 0.925], [0.16, 1.0]];
      const f = t * (K.length - 1), i = Math.min(K.length - 2, Math.floor(f)), u = f - i, g = (k) => K[Math.max(0, Math.min(K.length - 1, k))];
      const c = (d) => { const [p0, p1, p2, p3] = [g(i - 1)[d], g(i)[d], g(i + 1)[d], g(i + 2)[d]]; return 0.5 * ((2 * p1) + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u); };
      return [c(0) * R, c(1) * H * 0.80];
    };
    const sub = 2, da = 2 * PI / ribs;
    for (let k = 0; k < ribs; k++) {
      const w = smooth ? 0 : strip / 2, a0 = k * da, a1 = a0 + da;
      const P = (u, v) => { const [r, y] = prof(v), e = Math.min(0.42 * da, w / r), a = a0 + e + (a1 - a0 - 2 * e) * u, bulge = 1 + 0.008 * sin(u * PI); return [sin(a) * r * bulge, y, cos(a) * r * bulge]; };
      b.tint = 110 + Math.round(hash(k * 7.3 + R) * 36);
      b.surf(P, sub, rows, DOME, { uvm: (i, j) => { const [r, y] = prof(j / rows); return [(k + i / sub) * da * R, y * 1.15]; } });
      b.tint = 128;
      if (!smooth) b.surf((u, v) => { const [r, y] = prof(v), e = Math.min(0.42 * da, w / r), a = a0 - e + 2 * e * u; return [sin(a) * r * 1.001, y, cos(a) * r * 1.001]; }, 1, rows, BLACK);
    }
    const yC = H * 0.755, rC = prof(0.93)[0];
    b.at(mat(0, yC, 0), () => {                             // inverted-lotus crown, petals curling out at the rim
      const n = Math.round(ribs * 0.75);
      b.lathe([[rC * 0.98, -0.02 * R], [rC * 1.16, 0.0], [rC * 1.13, 0.035 * R], [rC * 0.93, 0.06 * R], [rC * 0.66, 0.15 * R], [rC * 0.42, 0.27 * R], [rC * 0.22, 0.38 * R], [rC * 0.15, 0.44 * R]], R > 4 ? n * 4 : n * 2, MARBP,
        { sect: (a, y) => 1 + (y < 0.055 * R ? 0.075 : 0.03) * Math.abs(cos(a * n / 2)) });
      b.at(mat(0, 0.42 * R, 0), () => finial(fin));
    });
  }

  // Octagonal open kiosk (guldasta / minaret head): slender columns, eave, marble cupola
  function kiosk(R, h, { col = MARBP, eave = MARBP, n = 8, body = MARBP } = {}) {
    b.lathe([[R * 1.05, 0], [R * 1.05, 0.10 * h], [R * 0.98, 0.13 * h], [R * 0.98, 0.13 * h], [0, 0.13 * h]], n, body, { flat: true });
    for (let i = 0; i < n; i++) { const a = (i + 0) * 2 * PI / n; b.at(mat(sin(a) * R * 0.88, 0.12 * h, cos(a) * R * 0.88, a), () => {
      b.lathe([[R * 0.10, 0], [R * 0.07, 0.06 * h], [R * 0.055, 0.12 * h], [R * 0.055, 0.44 * h], [R * 0.10, 0.52 * h], [R * 0.12, 0.60 * h]], 6, col); }); }
    for (let i = 0; i < n; i++) { const a = (i + 0.5) * 2 * PI / n, r = R * 0.88 * cos(PI / n), w = R * 0.88 * sin(PI / n);
      const A = cusped(w * 0.86, 0.46 * h, 0.17 * h, 2, { seg: 3 });
      b.at(mat(0, 0, 0, a), () => { b.poly(cutArch(-w, w, 0.46 * h, 0.74 * h, A), r + 0.04 * R, body); b.poly(cutArch(-w, w, 0.46 * h, 0.74 * h, A), r - 0.04 * R, body, { back: true }); soffit(b, A, 0.46 * h, r - 0.04 * R, r + 0.04 * R, body, null, null, 1); }); }
    b.lathe([[R * 0.9, 0.72 * h], [R * 1.42, 0.68 * h], [R * 1.42, 0.68 * h], [R * 1.42, 0.71 * h], [R * 1.42, 0.71 * h], [R * 0.92, 0.80 * h], [R * 0.92, 0.80 * h], [R * 0.92, 0.88 * h], [R * 0.92, 0.88 * h], [0, 0.88 * h]], n, eave, { flat: true });
    b.lathe([[0, 0.76 * h], [R * 0.9, 0.74 * h]], n, body, { flat: true });
    b.at(mat(0, 0.88 * h, 0), () => dome(R * 0.86, { ribs: 8, rows: 7, smooth: true, H: R * 1.35, fin: R * 1.1 }));
  }

  // ── Cartouche panelling ── fills a wall rect with framed niche panels, the hall's signature surface
  // rows from the bottom: niche, niche, star/lozenge … Columns run narrow–wide–narrow.
  function panelling(x0, y0, x1, y1, z, { m = INLAY, plain = SANDP, gap = 0.2, target = 1.15, flipPhase = 0 } = {}) {
    const W = x1 - x0, H = y1 - y0; if (W < 0.5 || H < 0.8) { b.rect(x0, y0, x1, y1, z, plain); return; }
    const nc = Math.max(1, Math.round((W - gap) / (target + gap))), kinds = Array.from({ length: nc }, (_, i) => nc === 1 ? 1 : nc === 2 ? 0.9 : (i + flipPhase) % 2 ? 1.35 : 0.9);
    const ks = kinds.reduce((a, c) => a + c, 0), cw = kinds.map(k => k / ks * (W - gap * (nc + 1)));
    const pat = [1.5, 1.5, 0.78]; let rows = [], s = gap; for (let i = 0; ; i++) { const h = pat[i % 3]; if (s + h + gap > H + 0.35) break; rows.push([h, i % 3 === 2]); s += h + gap; }
    if (!rows.length) { b.rect(x0, y0, x1, y1, z, plain); return; }
    const k = (H - gap * (rows.length + 1)) / rows.reduce((a, r) => a + r[0], 0);
    let y = y0; b.rect(x0, y, x1, y + gap, z, plain); y += gap;
    rows.forEach(([h, small], ri) => {
      h *= k; let x = x0;
      cw.forEach((w, ci) => {
        b.rect(x, y, x + gap, y + h, z, plain); x += gap;
        const wide = kinds[ci] > 1.1; b.tint = 96 + Math.round(hash(x0 * 3.1 + ri * 5.7 + ci * 11.9 + z) * 64);
        cell(x, y, x + w, y + h, z, small ? (wide ? 'lozenge' : (ri + ci) % 4 ? 'star8' : 'starhex') : wide || w > h * 0.8 ? 'archW' : 'archN', m); b.tint = 128; x += w;
      });
      b.rect(x, y, x1, y + h, z, plain); b.rect(x0, y + h, x1, y + h + gap, z, plain); y += h + gap;
    });
  }
  // White marble dado with a black fillet frame
  function dado(x0, x1, y0, h, z, { t = 0.035, inset = 0.16 } = {}) {
    const n = Math.max(1, Math.round((x1 - x0) / 3.4)), w = (x1 - x0) / n;
    for (let i = 0; i < n; i++) { const a = x0 + i * w, c = a + w; if (w < 0.7) { b.rect(a, y0, c, y0 + h, z, MARB); continue; }
      b.ring(a, y0, c, y0 + h, inset, z, MARB); b.ring(a + inset, y0 + inset, c - inset, y0 + h - inset, t, z, BLACK);
      b.rect(a + inset + t, y0 + inset + t, c - inset - t, y0 + h - inset - t, z, MARB); }
    b.box(x0, y0 + h, z - 0.02, x1, y0 + h + 0.07, z + 0.045, MARBP, 'z'); b.box(x0, y0, z - 0.02, x1, y0 + 0.10, z + 0.05, MARBP, 'zy');
  }
  // Spandrels either side of an arch, carrying the arabesque (atlas cell is the LEFT corner; right is mirrored)
  function spandrels(A, x0, x1, y1, z, { m = INLAY, k = 'spandrel', back = false } = {}) {
    const T = offsetArch(A, 0.075); archBand(b, A, T, z, MARBP, back); const o = outline(T), u = uvOf(k), y0 = A.s, R = o.filter(p => p[0] >= -1e-6), W = Math.max(x1, -x0);
    for (const e of [-1, 1]) { const X = e < 0 ? -x0 : x1;
      const pts = [[T.a, y0], [X, y0], [X, y1], [0, y1], ...R.slice().reverse()].filter((p, i, q) => !i || Math.hypot(p[0] - q[i - 1][0], p[1] - q[i - 1][1]) > 1e-4).map(p => [e * p[0], p[1]]);
      b.poly(pts, z, m, { back, uvf: (x, y) => [u[0] + (1 - Math.abs(x) / W) * (u[2] - u[0]), u[1] + (y - y0) / (y1 - y0) * (u[3] - u[1])] }); }
  }
  // Flat horizontal polygon at height y, with holes; pts are [x, z]
  const deck = (pts, holes, y, m) => { const V2 = THREE.Vector2, c = pts.map(p => new V2(...p)), h = holes.map(q => q.map(p => new V2(...p))), all = c.concat(...h); for (const f of THREE.ShapeUtils.triangulateShape(c, h)) b.tri(...f.map(i => [all[i].x, y, all[i].y]), [0, 1, 0], null, null, null, m); };
  const rectXZ = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  // Lotus-bud finial carved over an arch crown, h tall
  const bud = (x, y, z, h, m) => { const P = [[0.10, 0], [0.13, 0.10], [0.06, 0.18], [0.20, 0.34], [0.23, 0.48], [0.16, 0.66], [0.06, 0.84], [0, 1]], o = [...P, ...P.slice(0, -1).reverse().map(p => [-p[0], p[1]])].map(p => [x + p[0] * h, y + p[1] * h]); b.poly(o, z + 0.035, m); for (let i = 0; i < o.length - 1; i++) { const p = o[i], q = o[i + 1], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy); b.quad([...p, z], [...q, z], [...q, z + 0.035], [...p, z + 0.035], [dy / l, -dx / l, 0], null, m); } };
  const netUV = (sc = 1.25) => { const u = uvOf('net', 0), du = u[2] - u[0], dv = u[3] - u[1]; return (s, d) => [u[0] + du * (s / sc), u[1] + dv * (d / sc)]; };   // shader wraps inside the cell

  // A wall pier-and-arch opening of a cloister or aisle: panelled both faces, cusped arch, arabesque spandrels.
  // Local frame: x across, z = 0 front face, thickness t behind. Opening half-width a, spring s, rise r.
  function aisleArch(w, y0, h, a, s, r, t, { foils = 5, dadoH = 1.5, frontP = true, backP = true, net = true, fr = 0.16 } = {}) {
    const A = cusped(a, s, r, foils), top = A.top + 0.42, x1 = a + 0.34;
    for (const back of [false, true]) {
      if (back ? !backP : !frontP) continue;
      b.at(back ? mat(0, 0, -t, PI) : mat(), () => {
        spandrels(A, -x1, x1, top, 0);
        for (const e of [-1, 1]) { const q = [e * a, e * x1].sort((p, q2) => p - q2); b.rect(q[0], y0 + dadoH, q[1], s, 0, SANDP); b.rect(q[0], y0, q[1], y0 + dadoH, 0, MARB); }
        b.box(-x1 - fr, s - 0.1, 0, -x1, top + fr, 0.05, SANDP, 'z'); b.box(x1, s - 0.1, 0, x1 + fr, top + fr, 0.05, SANDP, 'z'); b.box(-x1, top, 0, x1, top + fr, 0.05, SANDP, 'z');
        for (const e of [-1, 1]) {
          const X0 = e < 0 ? -w / 2 : x1, X1 = e < 0 ? -x1 : w / 2; if (X1 - X0 < 0.02) continue;
          dado(X0, X1, y0, dadoH, 0); panelling(X0 + (e < 0 ? 0 : fr), y0 + dadoH, X1 - (e < 0 ? fr : 0), top, 0); b.rect(e < 0 ? -x1 - fr : x1, y0 + dadoH, e < 0 ? -x1 : x1 + fr, s, 0, SANDP);
        }
        const g = y0 + h - top; if (g > 0.02) { const band = Math.min(0.95, g); if (band > 0.6) { const n = Math.round(w / 1.25); b.rect(-w / 2, top, w / 2, top + 0.12, 0, SANDP);
          for (let i = 0; i < n; i++) cell(-w / 2 + i * w / n, top + 0.12, -w / 2 + (i + 1) * w / n, top + 0.12 + 0.62, 0, i % 2 ? 'lozenge' : 'star8'); b.rect(-w / 2, top + 0.74, w / 2, y0 + h, 0, SAND); } else b.rect(-w / 2, top, w / 2, y0 + h, 0, SAND); }
      });
    }
    soffit(b, A, y0, -t, 0, net ? INLAY : SANDP, null, net ? netUV(1.1) : null, 3);
    for (const e of [-1, 1]) b.at(mat(e * a, 0, -t / 2, -e * PI / 2), () => { dado(-t / 2, t / 2, y0, dadoH, 0); if (t > 0.8) panelling(-t / 2, y0 + dadoH, t / 2, s, 0, { gap: 0.13, target: 0.42 }); else b.rect(-t / 2, y0 + dadoH, t / 2, s, 0, SANDP); });
    return A;
  }

  // Vaulted chamber ceiling over x0..x1, z0..z1 springing from y: net-laid pendentives rising to a ribbed dome with a lotus boss
  function chamberVault(x0, x1, z0, z1, y, { ribs = 16, pend = 0.34, H = null, sides = 8 } = {}) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, hx = (x1 - x0) / 2, hz = (z1 - z0) / 2, hm = Math.min(hx, hz), Rc = hm * 0.955, hp = H ? H * pend : hm * 0.62, hd = H ? H * (1 - pend) : hm * 0.86;
    const seg = ribs * 4, rq = (a) => Math.min(hx / Math.max(1e-6, Math.abs(sin(a))), hz / Math.max(1e-6, Math.abs(cos(a))));
    const PN = (a, v) => { const k = 1 - cos(v * PI / 2), r = rq(a) * (1 - k) + Rc * k, e = Math.sqrt(1); return [sin(a) * r * e, hp * sin(v * PI / 2), cos(a) * r]; };
    const RD = (v) => [Rc * cos(v * PI / 2 * 0.985), hp + hd * (0.86 * sin(v * PI / 2) + 0.14 * v)];
    b.at(mat(cx, y, cz), () => {
      const nu = netUV(hm * 0.24), run = [0]; for (let i = 1; i <= seg; i++) { const p = PN((i - 1) / seg * 2 * PI, 0.35), q = PN(i / seg * 2 * PI, 0.35); run.push(run[i - 1] + Math.hypot(q[0] - p[0], q[2] - p[2])); } const per = Math.round(run[seg] / (hm * 0.24)) * hm * 0.24 / run[seg];
      b.surf((u, v) => PN(u * 2 * PI, v), seg, 6, INLAY, { flip: true, closeU: true, uvm: (i, j) => nu(run[i] * per, j / 6 * hp * 1.35) });
      const flute = (a) => 1 + 0.018 * Math.abs(sin(a * ribs / 2));
      b.surf((u, v) => { const [r, yy] = RD(v), a = u * 2 * PI, k = flute(a); return [sin(a) * r * k, yy, cos(a) * r * k]; }, seg, 10, SAND, { flip: true, closeU: true, uvm: (i, j) => [i / seg * 2 * PI * Rc, j / 10 * hm * 1.7] });
      const strip = (path, w, th, mt) => {                    // raised rib following a path of [pos, inward normal, side]
        for (let i = 0; i < path.length - 1; i++) { const [p, n, s] = path[i], [q, n2, s2] = path[i + 1]; const o = (P, N, S, e, h) => [0, 1, 2].map(d => P[d] + S[d] * e * w / 2 + N[d] * h);
          b.quad(o(p, n, s, -1, th), o(p, n, s, 1, th), o(q, n2, s2, 1, th), o(q, n2, s2, -1, th), [n, n, n2, n2], null, mt);
          for (const e of [-1, 1]) { const sn = s.map(x => x * e), sn2 = s2.map(x => x * e); b.quad(o(p, n, s, e, th), o(p, n, s, e, -0.03), o(q, n2, s2, e, -0.03), o(q, n2, s2, e, th), [sn, sn, sn2, sn2], null, mt); } }
      };
      b.tint = 90;
      for (let k = 0; k < ribs; k++) { const a = k * 2 * PI / ribs, path = []; for (let j = 0; j <= 9; j++) { const v = j / 9 * 0.80, [r, yy] = RD(v), c = v * PI / 2; path.push([[sin(a) * r, yy, cos(a) * r], [-sin(a) * cos(c), -sin(c), -cos(a) * cos(c)], [cos(a), 0, -sin(a)]]); }
        strip(path, hm * 0.022, hm * 0.012, MARBP); }
      const [, yt] = RD(1); b.at(mat(0, yt - 0.05 * hm, 0), () => {   // lotus boss
        for (let k = 0; k < 16; k++) { const a = k * PI / 8; b.at(mat(0, 0, 0, a), () => b.surf((u, v) => { const l = hm * 0.27, w = hm * 0.047 * Math.pow(sin(Math.min(1, v * 1.02) * PI * 0.94 + 0.12), 0.7), x = (u * 2 - 1) * w; return [x, -hm * 0.012 * (1 - Math.abs(u * 2 - 1)) - hm * 0.02 * v * v + (hm * 0.0) - 0.0, l * (0.12 + v * 0.95)]; }, 2, 6, MARBP)); }
        b.lathe([[0, -0.05 * hm], [hm * 0.02, -0.045 * hm], [hm * 0.05, -0.03 * hm], [hm * 0.05, 0.03]], 14, MARBP); });
      b.tint = 128;
    });
  }

  // ═════════════════════════ PRAYER HALL ═════════════════════════
  const HX = 32.2, ZB = -22.6, FA = -9.1, WT = 1.3;       // half-length, qibla wall face, back of the front aisle, cross-wall
  const HF = 8.05;                                        // aisle wall height above the platform floor
  const bays = [[6.9, 14.1], [15.5, 25.3], [26.7, 31.0]]; // rear-aisle side bays (positive side)
  const CX = 6.0, CH = 10.4;                              // central chamber half-width, wall height

  // ── Platform ── carved sandstone plinth, projecting in front of the great portal
  b.L = 1.4;
  const ply = [[-36.5, 1.6], [-10.6, 1.6], [-10.6, 4.4], [10.6, 4.4], [10.6, 1.6], [36.5, 1.6]].reverse();
  wide(2.6, () => b.mould([[0.10, 0], [0.10, 0.16], [0.02, 0.24], [0, 0.30], [0, 0.82], [0.05, 0.88], [0.12, 0.96], [0.12, PF - 0.02], [0.10, PF], [-0.02, PF]], [[36.5, -24], ...ply, [-36.5, -24]], SANDP));
  // front terrace paving (marble with musalla outlines lies inside; sandstone-edged outside)
  b.box(-36.5, PF - 0.3, -0.02, 36.5, PF, 1.6, MARB, 'xXyzZ'); b.box(-10.6, PF - 0.3, 1.6, 10.6, PF, 4.4, MARB, 'xXyzZ');
  b.quad([-36.5, PF, -24], [-HX, PF, -24], [-HX, PF, -0.02], [-36.5, PF, -0.02], [0, 1, 0], null, PAVE); b.quad([HX, PF, -24], [36.5, PF, -24], [36.5, PF, -0.02], [HX, PF, -0.02], [0, 1, 0], null, PAVE);
  const steps = (cx, z, w, n = 6) => { for (let i = 0; i < n; i++) { const y = PF * (n - i) / (n + 1), d = 0.36 * (i + 1); b.box(cx - w / 2 - 0.0 - (i + 1) * 0.20, 0, z - 0.1, cx + w / 2 + (i + 1) * 0.20, y, z + d, SANDP, 'yz'); } };
  steps(0, 4.5, 8.4); steps(20.2, 1.7, 3.4); steps(-20.2, 1.7, 3.4);

  // ── Hall floor ── marble inlaid with prayer-mat outlines, kilim runners over it
  b.L = 0.95;
  for (const [x0, z0, x1, z1] of [[-HX, ZB, HX, 0], [-2.7, ZB - 2.62, 2.7, ZB], ...bays.flatMap(([p, q]) => [1, -1].map(e => [e * (p + q) / 2 - 1.76, ZB - 0.71, e * (p + q) / 2 + 1.76, ZB]))]) b.quad([x0, PF, z0], [x1, PF, z0], [x1, PF, z1], [x0, PF, z1], [0, 1, 0], null, FLOOR);
  b.solid = false;
  for (let i = 0; i < 6; i++) { const z = ZB + 1.55 + i * 1.86; if (z + 1.42 > FA - WT - 0.1) break; for (const [x0, x1] of [[-30.8, -15.6], [-15.4, -6.2], [-6.0, 6.0], [6.2, 15.4], [15.6, 30.8]]) {
    b.tint = 104 + Math.round(hash(i * 3 + x0) * 40); b.quad([x0, PF + 0.014, z], [x1, PF + 0.014, z], [x1, PF + 0.014, z + 1.42], [x0, PF + 0.014, z + 1.42], [0, 1, 0], [[x0, 0], [x1, 0], [x1, 1.42], [x0, 1.42]], CARPET); } }
  for (const e of [-1, 1]) for (let i = 0; i < 3; i++) { const z = FA + 1.2 + i * 1.95; b.tint = 100 + i * 14; const x0 = e < 0 ? -30.6 : 10.6, x1 = x0 + 20; b.quad([x0, PF + 0.014, z], [x1, PF + 0.014, z], [x1, PF + 0.014, z + 1.42], [x0, PF + 0.014, z + 1.42], [0, 1, 0], [[x0, 0], [x1, 0], [x1, 1.42], [x0, 1.42]], CARPET); }
  b.tint = 128; b.solid = true;

  // ── Wings: façade ── five bays a side
  const BW = 4.32, X0 = 9.35;
  function wingBay() {                                    // local: x 0..BW, z = 0 façade
    const c = BW / 2, a = 1.66, s = PF + 3.42, A = cusped(a, s, 1.72, 4), pw = (BW - 2 * a) / 2, T = 1.25;
    b.at(mat(c, 0, 0), () => {
      b.L = 0.9;
      // marble spandrel, black fillet along the cusps, red frame
      const A1 = offsetArch(A, 0.09), A2 = offsetArch(A, 0.13), top = PF + 5.62, fx = c - 0.30;
      archBand(b, A, A1, 0, MARB); archBand(b, A1, A2, 0, BLACK);
      b.poly(cutArch(-fx, fx, s, top, A2), 0, MARB);
      for (const e of [-1, 1]) b.rect(e * 1.30 - 0.37, PF + 4.72, e * 1.30 + 0.37, PF + 5.46, 0.006, SCRIPT, uvOf('rosette'));
      b.ring(-fx - 0.21, s - 0.02, fx + 0.21, top + 0.21, 0.21, 0, SANDP, 0.05, true);
      for (const e of [-1, 1]) b.rect(e < 0 ? -c : fx + 0.21, s, e < 0 ? -fx - 0.21 : c, top + 0.21, 0, MARB);
      bud(0, A.top + 0.05, 0, 0.42, SANDP);
      soffit(b, A, PF, -T, 0, INLAY, null, netUV(0.85), 3);
      b.at(mat(0, 0, -T, PI), () => { spandrels(A, -c, c, PF + 5.7, 0); b.rect(-c, PF + 5.7, c, PF + HF, 0, SAND); });
      // inscription storey
      const y0 = top + 0.21, y1 = y0 + 0.40, y2 = y1 + 2.16; b.rect(-c, y0, c, y1, 0, MARB);
      b.ring(-c + 0.07, y1, c - 0.07, y2, 0.20, 0, SANDP, 0.05); for (const e of [-1, 1]) b.rect(e < 0 ? -c : c - 0.07, y1, e < 0 ? -c + 0.07 : c, y2, 0, MARB);
      const px = c - 0.27, sx = 1.46, sy = 0.54, my = (y1 + y2) / 2; b.ring(-px, y1 + 0.2, px, y2 - 0.2, 0.05, 0, BLACK);
      b.poly([[-px + 0.05, y1 + 0.25], [px - 0.05, y1 + 0.25], [px - 0.05, y2 - 0.25], [-px + 0.05, y2 - 0.25]], 0, MARB, { holes: [[[-sx, my - sy], [sx, my - sy], [sx, my + sy], [-sx, my + sy]]] });
      const flip = wingBay.n++ % 2; b.rect(-sx, my - sy, sx, my + sy, 0, SCRIPT, uvOf(flip ? 'script1' : 'script0'));
      b.rect(-c, y2, c, y2 + 0.22, 0, MARB); b.rect(-c, y2 + 0.22, c, y2 + 1.12, 0, SANDP);
    });
    // piers: marble, panelled, with base and cavetto capital
    for (const x of [0, BW]) b.at(mat(x, 0, 0), () => { const e = x ? -1 : 1, w = pw, q = (u) => e * u;
      const X = [q(0), q(w)].sort((p, r) => p - r); b.L = 0.8;
      for (const [z, back] of [[0, 0], [-T, 1]]) { const n = back ? -1 : 1; b.at(back ? mat(0, 0, z, PI) : mat(), () => { const Y = back ? [-X[1], -X[0]] : X; b.rect(Y[0], PF, Y[1], s, 0, MARB); }); }
      b.at(mat(q(w), 0, -T / 2, e * PI / 2), () => { b.rect(-T / 2, PF, T / 2, s, 0, MARB); b.ring(-T / 2 + 0.22, PF + 0.55, T / 2 - 0.22, PF + 1.5, 0.03, 0.004, BLACK); b.ring(-T / 2 + 0.2, PF + 1.75, T / 2 - 0.2, PF + 3.0, 0.05, 0, MARBP, 0.02); });
    });
  }
  wingBay.n = 0;
  function pierTrim(x, w) {                               // full pier centred on x: base + capital mouldings round it, applied panels
    const T = 1.25, h = w / 2, s = PF + 3.42, P = [[x - h, 0], [x - h, -T], [x + h, -T], [x + h, 0]];
    b.L = 1.2; b.mould(BASE.map(([o, y]) => [o * 0.9, PF + y]), P.slice().reverse(), MARBP, true);
    b.mould([[0, -0.36], [0.02, -0.30], [0.03, -0.24], [0.03, -0.2], [0.10, -0.09], [0.13, -0.04], [0.13, 0.03], [0, 0.06]].map(([o, y]) => [o, s + y]), P.slice().reverse(), MARBP, true);
    b.at(mat(x, 0, 0), () => { b.ring(-h + 0.12, PF + 0.55, h - 0.12, PF + 1.45, 0.03, 0.004, BLACK); b.ring(-h + 0.10, PF + 1.65, h - 0.10, PF + 2.95, 0.05, 0, MARBP, 0.02); });
  }
  for (const side of [1, -1]) {
    for (let i = 0; i < 5; i++) b.at(mat(side > 0 ? X0 + i * BW : -X0 - (i + 1) * BW, 0, 0), wingBay);
    for (let i = 1; i < 5; i++) pierTrim(side * (X0 + i * BW), BW - 3.32);
    const xa = side > 0 ? X0 : -X0 - 5 * BW, len = 5 * BW;
    b.L = 1.2;
    const yTop = PF + 5.62 + 0.21 + 0.40 + 2.16 + 1.12;
    cornice(xa, xa + len, yTop - 0.02, 0, CYMA, MARBP); b.at(mat(xa, yTop + 0.3, 0.02), () => merlons(len, 0));
    b.box(xa, yTop + 0.28, -0.5, xa + len, yTop + 0.3, 0.02, SANDP, 'xXyz');
    // ends of the wing against portal
    b.box(side > 0 ? 7.9 : -X0, PF, -1.25, side > 0 ? X0 : -7.9, PF + 9.6, 0, MARB, 'zy');
    b.box(side > 0 ? X0 + len : -X0 - len - 1.6, PF, -1.25, side > 0 ? X0 + len + 1.6 : -X0 - len, PF + 9.6, -0.02, SAND, '');
  }
  const ROOF = PF + 9.51;                                  // wing roof level
  // ── Front aisle interior ── cross-wall to the rear aisle, coved flat vault
  for (const side of [1, -1]) {
    const x0 = X0, x1 = HX - 1.2;
    b.at(side > 0 ? mat(0, 0, FA) : mat(0, 0, FA), () => {
      let x = 9.35 + 0;                                    // three cusped openings through the cross-wall, lined up with the rear bays
      const segs = [[9.35, 14.8, 11.9], [14.8, 26.0, 20.4], [26.0, 31.0, 28.6]];
      for (const [p, q, c] of segs) { const L = Math.min(c - p, q - c) * 2; const big = q - p > 8;
        const lo = side > 0 ? p : -q, hi = side > 0 ? q : -p, cc = side * c;
        b.at(mat(cc, 0, 0), () => aisleArch(L, PF, HF, big ? 2.6 : 1.85, PF + (big ? 3.5 : 3.6), big ? 2.5 : 2.1, WT));
        for (const [u, v] of [[lo, cc - L / 2], [cc + L / 2, hi]]) if (v - u > 0.05) for (const bk of [0, 1]) b.at(bk ? mat(0, 0, -WT, PI) : mat(), () => { const U = bk ? -v : u, V = bk ? -u : v; dado(U, V, PF, 1.5, 0); panelling(U, PF + 1.5, V, PF + HF - 0.9, 0); b.rect(U, PF + HF - 0.9, V, PF + HF, 0, SAND); });
      }
    });
    // iwan flank wall as seen from inside the aisle, and the outer end wall with a window arch
    b.at(mat(side * 9.35, 0, (FA - 1.25) / 2, side * PI / 2), () => { const h = (-1.25 - FA) / 2; dado(-h, h, PF, 1.5, 0); panelling(-h, PF + 1.5, h, PF + HF, 0); });
    b.at(mat(side * 31.0, 0, (FA - 1.25) / 2, -side * PI / 2), () => aisleArch(-1.25 - FA, PF, HF, 1.5, PF + 3.2, 1.7, 1.2));
    // coved vault
    const xa = side > 0 ? 9.35 : -31.0, xb = side > 0 ? 31.0 : -9.35, y = PF + HF, zc = (FA - 1.25) / 2, hz = (-1.25 - FA) / 2;
    b.L = 0.95; b.surf((u, v) => { const t = v * PI; return [xa + (xb - xa) * u, y + 1.36 * Math.pow(sin(t), 0.62), zc + cos(t) * hz]; }, 22, 14, INLAY, { flip: true, uvm: (i, j) => netUV(1.55)(i / 22 * (xb - xa), j / 14 * hz * 2.6) });
    for (const x of [xa, xb]) { const A = Array.from({ length: 15 }, (_, i) => { const t = i / 14 * PI; return [-cos(t) * hz * -1, y + 1.36 * Math.pow(Math.max(0, sin(t)), 0.62)]; }); b.at(mat(x, 0, zc, (x < (xa + xb) / 2 ? 1 : -1) * PI / 2), () => b.poly(A, 0, SAND)); }
  }

  // ── Rear aisle ── seven bays parted by great cusped cross-arches, qibla wall to the west
  const zR0 = ZB, zR1 = FA - WT, zc = (zR0 + zR1) / 2, dz = zR1 - zR0;
  const cross = (x, t, a, s, r, h) => b.at(mat(x + t, 0, zc, PI / 2), () => aisleArch(dz, PF, h, a, s, r, t, { foils: 5 }));
  for (const side of [1, -1]) {
    const f = (x, t) => side > 0 ? x : -x - t;
    b.L = 0.9;
    cross(f(CX, 0.9), 0.9, 3.75, PF + 4.35, 4.1, CH);      // between chamber and first bay: the grand arch
    cross(f(14.1, 1.4), 1.4, 3.05, PF + 3.75, 2.95, HF);
    cross(f(25.3, 1.4), 1.4, 2.85, PF + 3.7, 2.75, HF);
    cross(f(31.0, 1.2), 1.2, 2.3, PF + 3.4, 2.3, HF);      // open end, looking out to the side court
    for (const [p, q] of bays) {
      const lo = side > 0 ? p : -q, hi = side > 0 ? q : -p, w = hi - lo, c = (lo + hi) / 2;
      b.at(mat(c, 0, ZB), () => {                           // side mihrab: shallow cusped niche with inlaid tympanum
        const a = Math.min(1.75, w * 0.27), A = cusped(a, PF + 3.3, 1.9, 4), top = A.top + 0.4, x1 = a + 0.4;
        spandrels(A, -x1, x1, top, 0); soffit(b, A, PF, -0.7, 0, SANDP, MARB, null, 1); b.rect(-a, PF, a, PF + 1.5, -0.7, MARB); 
        const o = outline(A).filter(p => p[0] >= -1e-6); for (const e of [-1, 1]) b.poly([[0, PF + 3.0], [a, PF + 3.0], ...o].map(p => [p[0] * e, p[1]]), -0.7, INLAY, { uvf: (x, y) => { const u = uvOf('spandrel'); return [u[0] + (1 - Math.abs(x) / a) * (u[2] - u[0]) * 0.98, u[1] + (y - PF - 3) / (A.top - PF - 3) * (u[3] - u[1])]; } });
        panelling(-a, PF + 1.5, a, PF + 3.0, -0.7, { gap: 0.12, target: 0.7 });
        for (const e of [-1, 1]) { const u = e < 0 ? -w / 2 : a, v = e < 0 ? -a : w / 2; b.rect(e < 0 ? -x1 : a, PF + 1.5, e < 0 ? -a : x1, A.s, 0, SANDP); b.rect(e < 0 ? -x1 : a, PF, e < 0 ? -a : x1, PF + 1.5, 0, MARB); const U = e < 0 ? -w / 2 : x1, V = e < 0 ? -x1 : w / 2; dado(U, V, PF, 1.5, 0); panelling(U, PF + 1.5, V, top, 0); }
        b.rect(-w / 2, top, w / 2, PF + HF, 0, SAND);
      });
      b.L = 0.8; chamberVault(lo, hi, zR0, zR1, PF + HF, { ribs: w > 8 ? 16 : 12, H: w > 8 ? null : 3.3 });
      cornice(lo, hi, PF + HF - 0.3, ZB, CYMA, SANDP);
    }
  }
  // ── Central chamber ──
  b.L = 0.8;
  b.at(mat(0, 0, ZB), () => {                               // the great mihrab
    const ao = 3.62, so = PF + 5.35, O = cusped(ao, so, 2.95, 4, { seg: 7 }), top = O.top + 0.45, x1 = 4.05;
    const cov = 0.42, a = 2.55, s = PF + 3.75, A = cusped(a, s, 1.95, 4, { seg: 7 }), d = 0.42;     // marble field set back by `cov`
    spandrels(O, -x1, x1, top, 0); soffit(b, O, PF, -cov, 0, SANDP, SANDP, null, 1);
    for (const e of [-1, 1]) { const q = e < 0 ? [-x1, -ao] : [ao, x1]; b.rect(q[0], PF, q[1], so, 0, SANDP); b.at(mat(e * (x1 + 0.12), PF, 0.05), () => b.lathe([[0.16, 0], [0.16, 0.2], [0.09, 0.32], [0.075, 0.6], [0.075, 7.9]], 8, SANDP)); }
    // marble field: script tympanum above, medallions, black fillets
    const yT = so + 0.62, y2 = O.top, uT = uvOf('tympanum'), Out = outline(O).filter(p => p[1] >= yT);
    const lerpAt = (sgn) => { const o = outline(O); for (let i = 1; i < o.length; i++) { const p = o[i - 1], q = o[i]; if (sgn > 0 ? p[1] <= yT && q[1] > yT && p[0] > 0 : p[1] > yT && q[1] <= yT && q[0] < 0) { const t = (yT - p[1]) / (q[1] - p[1]); return [p[0] + (q[0] - p[0]) * t, yT]; } } return [sgn * ao, yT]; };
    const pR = lerpAt(1), pL = lerpAt(-1);
    b.poly([pR, ...Out, pL], -cov, SCRIPT, { uvf: (x, y) => [uT[0] + (x + ao) / (2 * ao) * (uT[2] - uT[0]), uT[1] + (y - yT) / (y2 - yT) * (uT[3] - uT[1])] });
    const lowO = outline(O).filter(p => p[1] < yT);
    const rgt = lowO.filter(p => p[0] > 0), lft = lowO.filter(p => p[0] < 0);
    const A1 = offsetArch(A, 0.10), A2 = offsetArch(A, 0.13);
    b.poly([[A2.a, PF], [ao, PF], ...rgt, pR, pL, ...lft, [-ao, PF], [-A2.a, PF], ...outline(A2).reverse()], -cov, MARB);
    archBand(b, A, A1, -cov, MARBP); archBand(b, A1, A2, -cov, BLACK); for (const e of [-1, 1]) { const q = [e * a, e * (a + 0.1)].sort((p, r) => p - r); b.rect(q[0], PF, q[1], s, -cov, MARBP); const q2 = [e * (a + 0.1), e * (a + 0.13)].sort((p, r) => p - r); b.rect(q2[0], PF, q2[1], s, -cov, BLACK); }
    b.ring(-3.16, PF + 1.62, 3.16, yT - 0.12, 0.028, -cov + 0.004, BLACK, 0, true);
    for (const e of [-1, 1]) b.rect(e * 2.94 - 0.44, s + 1.12, e * 2.94 + 0.44, s + 2.0, -cov + 0.006, SCRIPT, uvOf('medallion'));
    for (const e of [-1, 1]) b.ring(e < 0 ? -3.45 : 2.78, PF + 0.2, e < 0 ? -2.78 : 3.45, PF + 1.45, 0.028, -cov + 0.004, BLACK);
    bud(0, A.top + 0.10, -cov, 0.2, MARBP);
    soffit(b, A, PF, -cov - d, -cov, MARBP, MARB, null, 1);
    // semi-octagonal niche with tracery semi-dome
    const zb = -cov - d, dn = 1.75, ang = [[a, 0], [a * 0.95, -dn * 0.42], [a * 0.42, -dn], [-a * 0.42, -dn], [-a * 0.95, -dn * 0.42], [-a, 0]];
    for (let i = 0; i < 5; i++) { const p = ang[i], q = ang[i + 1], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy), ry = Math.atan2(-(-dy), -dx);
      b.at(mat((p[0] + q[0]) / 2, 0, zb + (p[1] + q[1]) / 2, Math.atan2(-dy, dx) + PI), () => { const h = l / 2; dado(-h, h, PF, 1.5, 0); const nP = Math.max(1, Math.round(l / 0.72));
        b.rect(-h, PF + 1.57, h, PF + 1.7, 0, MARBP); for (let r = 0; r < 2; r++) { const y0 = PF + 1.7 + r * 0.98, y1 = y0 + 0.98; for (let k = 0; k < nP; k++) cell(-h + k * l / nP, y0, -h + (k + 1) * l / nP, y1, 0, 'archN', RELIEF); }
        b.box(-h, s - 0.05, -0.02, h, s + 0.05, 0.05, MARBP, 'z'); b.rect(-h, PF + 3.66, h, s, 0, MARBP); }); }
    const plan = (t) => { const f = t * 5, i = Math.min(4, Math.floor(f)), u = f - i; return [ang[i][0] + (ang[i + 1][0] - ang[i][0]) * u, ang[i][1] + (ang[i + 1][1] - ang[i][1]) * u]; }, rN = A.top - s + 0.02;
    { const h = []; for (let i = 0; i <= 14; i++) { const v = i / 14, t = v * PI / 2; h.push([a * cos(t), s + rN * (0.8 * sin(t) + 0.2 * v)]); } b.poly([[a, s], [a + 0.5, s], [a + 0.5, A.top + 0.4], [-a - 0.5, A.top + 0.4], [-a - 0.5, s], [-a, s], ...h.slice(1, -1).map(p => [-p[0], p[1]]), ...h.slice(1).reverse()], zb, MARBP); }
    b.surf((u, v) => { const [x, z] = plan(u), t = v * PI / 2; return [x * cos(t), s + rN * (0.8 * sin(t) + 0.2 * v), zb + z * cos(t) * 1.0]; }, 25, 12, RELIEF, { flip: true, uvm: (i, j) => netUV(0.78)(i / 25 * 6.4, j / 12 * 3.3) });
  });
  for (const e of [-1, 1]) b.at(mat(0, 0, ZB), () => {      // red panelled flanks
    const u = e < 0 ? -CX : 4.05, v = e < 0 ? -4.05 : CX; dado(u, v, PF, 1.55, 0); panelling(u, PF + 1.62, v, PF + 8.72, 0, { gap: 0.16, target: 0.55 });
  });
  b.at(mat(0, 0, ZB), () => { const y = PF + 8.72, n = 11; b.rect(-CX, y, CX, y + 0.1, 0, SANDP); for (let i = 0; i < n; i++) { const w = 2 * CX / n; cell(-CX + i * w + 0.1, y + 0.1, -CX + (i + 1) * w - 0.1, y + 0.78, 0, i % 2 ? 'lozenge' : 'starhex'); b.rect(-CX + i * w - (i ? 0.1 : 0), y + 0.1, -CX + i * w + 0.1, y + 0.78, 0, SANDP); } b.rect(CX - 0.1, y + 0.1, CX, y + 0.78, 0, SANDP); b.rect(-CX, y + 0.78, CX, PF + CH, 0, SANDP); });
  // wall between chamber and portal (the portal's inner arch), inside face
  const portalA = () => cusped(2.95, PF + 4.1, 2.75, 4, { seg: 6 });
  b.at(mat(0, 0, zR1, PI), () => { const A = portalA(), top = A.top + 0.45, x1 = 3.4; spandrels(A, -x1, x1, top, 0);
    for (const e of [-1, 1]) { const q = e < 0 ? [-x1, -2.95] : [2.95, x1]; b.rect(q[0], PF, q[1], PF + 1.55, 0, MARB); b.rect(q[0], PF + 1.55, q[1], A.s, 0, SANDP); const u = e < 0 ? -CX : x1, v = e < 0 ? -x1 : CX; dado(u, v, PF, 1.55, 0); panelling(u, PF + 1.62, v, top, 0); } b.box(-x1 - 0.14, top, 0, x1 + 0.14, top + 0.14, 0.05, SANDP, 'z'); b.rect(-CX, top, CX, PF + CH, 0, SAND); });
  b.mould(CYMA.map(([o, y]) => [o * 1.4, PF + CH - 0.45 + y * 1.4]), [[-CX, zR0], [-CX, zR1], [CX, zR1], [CX, zR0]], SANDP, true);
  b.L = 0.7; chamberVault(-CX, CX, zR0, zR1, PF + CH, { ribs: 16, H: 7.8, pend: 0.42 });

  // minbar — one block of marble, stairs climbing towards the qibla wall
  b.at(mat(4.55, PF, ZB + 0.1), () => {
    b.L = 0.6; const w = 0.62, n = 4, d = 0.42, r = 0.34;
    for (let i = 0; i < n; i++) b.box(-w, 0, 0.3, w, r * (n - i), 1.0 + d * i + 0.05, MARBP, 'yz');
    b.box(-w - 0.10, r * n - 0.08, 0.0, w + 0.10, r * n + 0.05, 1.12, MARBP); for (const e of [-1, 1]) { b.box(e * w - 0.05, r * n, 0.0, e * w + 0.05, r * n + 0.42, 1.05, MARBP); b.at(mat(e * (w + 0.02), 0, 0.55, e * PI / 2), () => { const A = cusped(0.27, 0.42, 0.34, 2, { seg: 3 }); b.poly([[0.27, 0], ...outline(A), [-0.27, 0]], 0.006, WOOD); b.ring(-0.44, 0.02, 0.44, 1.18, 0.05, 0.004, MARBP, 0.02); }); }
    for (const e of [-1, 1]) b.at(mat(e * w, r * n, 1.08), () => b.lathe([[0.06, 0], [0.045, 0.1], [0.045, 0.45], [0.075, 0.52], [0.05, 0.6], [0, 0.68]], 8, MARBP));
  });
  // rope stanchions along the central approach
  for (const x of [-3.2, -1.6, 1.6, 3.2]) b.at(mat(x, PF, ZB + 2.35), () => b.lathe([[0.15, 0], [0.15, 0.03], [0.03, 0.05], [0.025, 0.9], [0.04, 0.92], [0.0, 0.96]], 8, BRASS));

  // ═════════════════════════ PISHTAQ ═════════════════════════
  const PZ = 1.85, PHW = 7.95, IW = 5.75, ISP = PF + 7.9, IH = 5.75, PTOP = 18.45, PB = 9.3;   // PB: depth of the block behind the façade line
  const GA = cusped(IW, ISP, IH, 6, { seg: 6, sag: 0.26, ogee: 0.12 });
  b.at(mat(0, 0, PZ), () => {
    b.L = 1.1;
    const A1 = offsetArch(GA, 0.16), A2 = offsetArch(GA, 0.23), fx = 6.62, ft = GA.top + 1.75;
    archBand(b, GA, A1, 0, MARBP); archBand(b, A1, A2, 0, BLACK);
    b.poly(cutArch(-fx, fx, ISP, ft, A2), 0, MARB);
    for (const e of [-1, 1]) { const q = (p, r, y0, y1, m) => { const k = [e * p, e * r].sort((s, t) => s - t); b.rect(k[0], y0, k[1], y1, 0, m); };
      q(IW, IW + 0.16, PF + 1.55, ISP, MARBP); q(IW + 0.16, IW + 0.23, PF + 1.55, ISP, BLACK); q(IW + 0.23, fx, PF + 1.55, ISP, MARB); q(IW, PHW, PF, PF + 1.55, MARB);
      q(fx + 0.3, PHW, PF + 1.55, PTOP, MARB);
      b.rect(e * 4.55 - 0.85, GA.top - 0.55, e * 4.55 + 0.85, GA.top + 1.15, 0.006, SCRIPT, uvOf('knot'));
      const k = [e * (IW + 0.16), e * (PHW - 0.12)].sort((s, t) => s - t); b.ring(k[0], PF + 0.2, k[1], PF + 1.35, 0.035, 0.004, BLACK); }
    // red alfiz between two black fillets
    b.box(-fx - 0.3, PF + 1.55, -0.02, -fx, ft + 0.3, 0.07, SANDP, 'zy'); b.box(fx, PF + 1.55, -0.02, fx + 0.3, ft + 0.3, 0.07, SANDP, 'zy'); b.box(-fx, ft, -0.02, fx, ft + 0.3, 0.07, SANDP, 'z');
    b.ring(-fx + 0.12, PF + 1.4, fx - 0.12, ft - 0.12, 0.05, 0.004, BLACK, 0, true);
    b.rect(-fx - 0.3, ft + 0.3, fx + 0.3, PTOP, 0, MARB); b.ring(-PHW + 0.12, PF + 1.7, PHW - 0.12, PTOP - 0.15, 0.05, 0.004, BLACK, 0, true);
    bud(0, GA.top + 0.20, 0, 0.95, SANDP);
    b.box(-IW, PF + 1.5, -0.3, IW, PF + 1.5, -0.3, MARBP);
    b.rect(-PHW, PTOP, PHW, PTOP + 0.55, 0, SANDP); cornice(-PHW - 0.2, PHW + 0.2, PTOP + 0.5, 0, CYMA, MARBP); b.at(mat(-PHW, PTOP + 0.82, 0.02), () => merlons(PHW * 2, 0, { pitch: 0.86, h: 1.18 }));
    for (const e of [-1, 1]) b.box(e < 0 ? -PHW : IW, PF, -0.02, e < 0 ? -IW : PHW, PF + 0.16, 0.10, MARBP, 'yz');
  });
  // iwan interior: panelled flanks, back wall with portal, fluted semi-vault
  const IZ = FA + 0.05;                                    // back wall
  b.L = 0.9; soffit(b, GA, PF, PZ - 0.9, PZ, SANDP, null, null, 2);
  const zi = PZ - 0.9, di = zi - IZ;
  for (const e of [-1, 1]) b.at(mat(e * IW, 0, (PZ + IZ) / 2, -e * PI / 2), () => { const h = (PZ - IZ) / 2; dado(-h, h, PF, 1.5, 0); panelling(-h + 0.25, PF + 1.57, h - 0.25, ISP - 0.35, 0, { target: 1.0, gap: 0.2 }); for (const s of [-1, 1]) b.rect(s < 0 ? -h : h - 0.25, PF + 1.5, s < 0 ? -h + 0.25 : h, ISP - 0.35, 0, MARBP); b.rect(-h, ISP - 0.35, h, ISP, 0, SANDP); });
  b.mould(CYMA.map(([o, y]) => [o, ISP - 0.36 + y]), [[IW, PZ - 0.1], [IW, IZ], [-IW, IZ], [-IW, PZ - 0.1]], MARBP);
  b.at(mat(0, 0, IZ), () => {
    const A = portalA(), A1 = offsetArch(A, 0.10), A2 = offsetArch(A, 0.14), fx = 3.55, top = A.top + 0.62;
    archBand(b, A, A1, 0, SANDP); archBand(b, A1, A2, 0, BLACK); b.poly(cutArch(-fx, fx, A.s, top, A2), 0, MARB);
    for (const e of [-1, 1]) { const q = (p, r, y0, y1, m) => { const k = [e * p, e * r].sort((s, t) => s - t); b.rect(k[0], y0, k[1], y1, 0, m); return k; };
      q(2.95, fx, PF, A.s, MARB); q(2.95, IW, PF, PF, MARB); const d = [e * fx, e * IW].sort((s, t) => s - t); dado(d[0], d[1], PF, 1.5, 0);
      q(fx + 0.24, 4.1, PF + 1.57, ISP - 0.36, MARB); const p = [e * 4.1, e * 5.25].sort((s, t) => s - t); panelling(p[0], PF + 1.57, p[1], ISP - 0.36, 0, { target: 0.8, gap: 0.16 }); q(5.25, IW, PF + 1.57, ISP - 0.36, MARB); }
    b.box(-fx - 0.24, PF + 1.5, 0, -fx, top + 0.24, 0.06, SANDP, 'z'); b.box(fx, PF + 1.5, 0, fx + 0.24, top + 0.24, 0.06, SANDP, 'z'); b.box(-fx, top, 0, fx, top + 0.24, 0.06, SANDP, 'z'); b.rect(-4.1, top + 0.24, 4.1, ISP - 0.36, 0, MARB);
    soffit(b, A, PF, -WT - 0.05, 0, INLAY, null, netUV(1.0), 3); for (const e of [-1, 1]) b.at(mat(e * 2.95, 0, -(WT + 0.05) / 2, -e * PI / 2), () => { const h = (WT + 0.05) / 2; dado(-h, h, PF, 1.5, 0); panelling(-h, PF + 1.57, h, A.s, 0, { gap: 0.13, target: 0.45 }); });
  });
  { // vault: gores from the U-shaped wall line to the crown of the great arch, with white ribs
    const per = [[IW, zi], [IW, IZ], [-IW, IZ], [-IW, zi]], sl = [di, 2 * IW, di], tot = 2 * di + 2 * IW, base = (t) => { let d = t * tot; for (let i = 0; i < 3; i++) { if (d <= sl[i] || i === 2) { const u = Math.min(1, d / sl[i]); return [per[i][0] + (per[i + 1][0] - per[i][0]) * u, per[i][1] + (per[i + 1][1] - per[i][1]) * u]; } d -= sl[i]; } };
    const V = (t, v) => { const [x, z] = base(t), th = v * PI / 2; return [x * cos(th), ISP + (GA.top + 0.12 - ISP) * (0.80 * sin(th) + 0.20 * v), zi + (z - zi) * Math.pow(cos(th), 0.8)]; };
    { const h = []; for (let i = 0; i <= 14; i++) { const p = V(0, i / 14); h.push([p[0], p[1]]); } b.poly([[IW, ISP], [IW + 0.8, ISP], [IW + 0.8, GA.top + 0.5], [-IW - 0.8, GA.top + 0.5], [-IW - 0.8, ISP], [-IW, ISP], ...h.slice(1, -1).map(p => [-p[0], p[1]]), ...h.slice(1).reverse()], zi, SANDP); }
    const n = 34, w = 0.0032; b.L = 1.0;
    for (let k = 0; k < n; k++) { const t0 = k / n + (k ? w : 0), t1 = (k + 1) / n - (k < n - 1 ? w : 0); b.tint = 112 + (k % 3) * 12; b.surf((u, v) => { const p = V(t0 + (t1 - t0) * u, v); return p; }, 2, 14, SANDP, { flip: true, uvm: (i, j) => [(k + i / 2) * 0.9, j * 0.7] }); b.tint = 128; if (k) b.surf((u, v) => V(k / n - w + 2 * w * u, v), 1, 14, MARBP, { flip: true }); }
  }
  // portal block: flanks, back, roof
  b.L = 1.6;
  for (const e of [-1, 1]) { b.at(mat(e * PHW, 0, 0, e * PI / 2), () => { const r = (u, v) => e > 0 ? [u, v] : [-v, -u], p = r(-PZ, 0), q = r(0, PB), t = r(-PZ + 0.2, -0.15); b.rect(p[0], PF, p[1], PTOP + 0.55, 0, MARB); b.rect(q[0], ROOF - 0.4, q[1], PTOP + 0.55, 0, SAND); b.ring(t[0], PF + 1.7, t[1], PTOP - 0.2, 0.2, 0, SANDP, 0.03); });
    b.at(mat(e > 0 ? PHW : -PHW, PTOP + 0.55, e > 0 ? PZ : -PB, e * PI / 2), () => merlons(PZ + PB, 0.27, { h: 1.18 }));
    b.at(mat(e * PHW, 0, (PZ - PB) / 2, e * PI / 2), () => cornice(-(PZ + PB) / 2, (PZ + PB) / 2, PTOP + 0.5, 0, CYMA, MARBP)); }
  b.box(-PHW, ROOF - 0.4, -PB, PHW, PTOP + 0.6, -PB + 0.01, SAND, 'xXyYZ'); b.quad([-PHW, PTOP + 0.6, -PB], [PHW, PTOP + 0.6, -PB], [PHW, PTOP + 0.6, PZ], [-PHW, PTOP + 0.6, PZ], [0, 1, 0], null, SAND);
  // engaged corner shafts: clustered, white-lined, on lotus bases, ending in lotus-and-kiosk guldastas
  for (const e of [-1, 1]) b.at(mat(e * 8.62, 0, PZ - 0.55), () => {
    b.L = 1.4; const R = 0.60, n = 8, star = (a) => { const q = Math.abs(((a * n / (2 * PI)) % 1 + 1) % 1 - 0.5) * 2; return 0.90 + 0.12 * Math.sqrt(Math.max(0, 1 - (1 - q) * (1 - q))); };
    b.lathe([[1.02, PF], [1.02, PF + 0.25], [0.92, PF + 0.32], [0.92, PF + 0.32], [0.96, PF + 0.4], [0.88, PF + 0.75], [0.70, PF + 1.35], [0.74, PF + 1.72], [0.66, PF + 1.8]], 24, MARBP, { sect: (a, y) => y > PF + 0.35 ? 1 + 0.05 * Math.abs(cos(a * 6)) : 1 });
    b.lathe([[R, PF + 1.5], [R, 6], [R, 11], [R, 16], [R, 20.3]], 48, SANDP, { sect: star });
    for (let k = 0; k < n; k++) { const a = k * 2 * PI / n; b.at(mat(sin(a) * R * 0.915, 0, cos(a) * R * 0.915, a), () => b.box(-0.022, PF + 1.7, -0.05, 0.022, 20.3, 0.012, MARBP, 'zyY')); }
    for (const y of [PF + 9.7, 15.2, 19.9]) b.lathe([[R * 0.95, y], [R * 1.22, y + 0.08], [R * 1.26, y + 0.18], [R * 1.05, y + 0.30], [R * 1.12, y + 0.36], [R * 0.95, y + 0.42]], 16, MARBP);
    b.lathe([[R * 0.95, 20.3], [R * 1.0, 20.9], [R * 1.5, 21.7], [R * 1.75, 22.0], [R * 1.4, 22.1], [0, 22.1]], 24, MARBP);
    for (let k = 0; k < 8; k++) b.at(mat(0, 0, 0, k * PI / 4), () => b.surf((u, v) => { const x = (u * 2 - 1) * 0.36 * Math.pow(sin(Math.min(1, 0.18 + v * 0.82) * PI), 0.6), r = 0.62 + 0.42 * v * v + 0.28 * Math.pow(v, 6); return [x, 20.6 + 1.75 * v - 0.22 * Math.pow(v, 6), r - x * x * 0.7]; }, 4, 7, MARBP));
    for (let k = 0; k < 8; k++) b.at(mat(0, 0, 0, k * PI / 4), () => b.surf((u, v) => { const x = (u * 2 - 1) * 0.36 * Math.pow(sin(Math.min(1, 0.18 + v * 0.82) * PI), 0.6), r = 0.60 + 0.42 * v * v + 0.28 * Math.pow(v, 6); return [x, 20.6 + 1.75 * v - 0.22 * Math.pow(v, 6), r - x * x * 0.7]; }, 4, 7, MARBP, { flip: true }));
    b.at(mat(0, 22.0, 0), () => kiosk(0.78, 2.9));
  });

  // dikka — the marble tribune at the head of the stairs
  b.at(mat(0, PF, 3.3), () => { b.L = 0.6; const w = 1.35, d = 0.75, h = 2.25;
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.at(mat(x * (w - 0.16), 0, z * (d - 0.16)), () => b.lathe([[0.19, 0], [0.19, 0.22], [0.12, 0.34], [0.10, 0.45], [0.09, 1.3], [0.15, 1.5], [0.16, 1.56]], 8, MARBP));
    for (const [ry, L, D] of [[0, w, d], [PI, w, d], [PI / 2, d, w], [-PI / 2, d, w]]) b.at(mat(0, 0, 0, ry), () => { const A = cusped(L - 0.32, 1.5, Math.min(0.55, L * 0.7), 3, { seg: 4 }); b.poly(cutArch(-L, L, 1.5, h, A), D, MARBP); b.poly(cutArch(-L, L, 1.5, h, A), D - 0.2, MARBP, { back: true }); soffit(b, A, 1.5, D - 0.2, D, MARBP, null, null, 1); });
    b.box(-w - 0.28, h, -d - 0.28, w + 0.28, h + 0.12, d + 0.28, MARBP); for (const [x0, z0, x1, z1] of [[-w, d - 0.08, -0.45, d], [0.45, d - 0.08, w, d], [-w, -d, w, -d + 0.08], [-w, -d, -w + 0.08, d], [w - 0.08, -d, w, d]]) b.box(x0, h + 0.12, z0, x1, h + 0.55, z1, MARBP, 'y'); });

  // ── Roof, drums, domes ──
  b.L = 2.2;
  for (const e of [-1, 1]) deck(rectXZ(Math.min(e * PHW, e * (HX + 1)), -24, Math.max(e * PHW, e * (HX + 1)), 0), bays.map(([p, q]) => { const l = Math.max(p, PHW + 0.05); return rectXZ(Math.min(e * l, e * q), zR0, Math.max(e * l, e * q), zR1); }), ROOF, SAND);
  deck(rectXZ(-PHW, -24, PHW, -PB), [rectXZ(-CX, zR0, CX, zR1)], ROOF, SAND);
  const drum = (x, R, y0, y1, hx, hz, yb) => b.at(mat(x, 0, zc), () => {
    b.box(-hx, y0, -hz, hx, yb, hz, SAND, 'yY'); deck(rectXZ(-hx, -hz, hx, hz), [Array.from({ length: 48 }, (_, i) => [sin(i * PI / 24) * R * 0.955, cos(i * PI / 24) * R * 0.955])], yb, SAND); y0 = yb - 0.05;
    b.lathe([[R * 0.96, y0], [R * 0.96, y1 - 0.75]], 48, SAND); b.lathe([[R * 0.96, y1 - 0.8], [R * 1.0, y1 - 0.7], [R * 1.03, y1 - 0.45], [R * 1.0, y1 - 0.3], [R * 1.0, y1 - 0.3], [R * 0.94, y1 - 0.2], [R * 0.93, y1]], 64, MARBP);
  });
  drum(0, 7.45, ROOF, 15.1, 7.6, 7.3, 14.2); b.at(mat(0, 15.05, zc), () => dome(8.0, { ribs: 32, rows: 22, H: 17.0, strip: 0.17, fin: 5.2 }));
  for (const e of [-1, 1]) { drum(e * 20.4, 5.5, ROOF, 13.2, 5.45, 6.5, 12.25); b.at(mat(e * 20.4, 13.15, zc), () => dome(5.95, { ribs: 28, rows: 18, H: 12.6, strip: 0.14, fin: 3.9 })); }

  // ── End and west walls ── blind-arched sandstone, merlons, corner turrets
  b.L = 1.8;
  for (const e of [-1, 1]) b.at(mat(e * (HX + 0.02), 0, -12, e * PI / 2), () => {
    // openings must line up with the aisle ends: local x runs along ∓z
    const lx = (z) => e > 0 ? -(z + 12) : (z + 12), ends = [[zc, 2.3, PF + 3.4, 2.3], [(FA - 1.25) / 2, 1.5, PF + 3.2, 1.7]].map(([z, a, s, r]) => ({ x: lx(z), A: cusped(a, s, r, 5) })).sort((p, q) => p.x - q.x);
    const xs = [-12, (ends[0].x + ends[1].x) / 2 + (e > 0 ? -1 : 1) * 0, 12];
    ends.forEach((o, i) => b.at(mat(o.x, 0, 0), () => b.poly(cutArch(xs[i] - o.x, xs[i + 1] - o.x, PF, PF + 6.4, o.A), 0, SAND)));
    b.rect(-12, PF + 6.4, 12, ROOF - 0.05, 0, SAND); for (let i = 0; i < 6; i++) b.ring(-11.6 + i * 3.9, PF + 6.6, -11.6 + i * 3.9 + 3.6, ROOF - 0.5, 0.14, 0, SANDP, 0.05);
    cornice(-12, 12, ROOF - 0.05, 0, CYMA, SANDP); b.at(mat(-12, ROOF + 0.27, 0), () => merlons(24, 0, { trim: SANDP }));
  });
  b.at(mat(0, 0, -24, PI), () => { b.L = 3; b.poly([[-HX, PF - 4], [HX, PF - 4], [HX, ROOF], [-HX, ROOF]], 0, SAND, { holes: [[[-3.1, PF - 0.4], [3.1, PF - 0.4], [3.1, PF + 7.4], [-3.1, PF + 7.4]]] }); b.box(-3.3, PF - 4, 0, 3.3, PF + 7.6, 1.6, SAND, 'zy'); cornice(-HX, HX, ROOF - 0.05, 0, CYMA, SANDP); b.at(mat(-HX, ROOF + 0.27, 0), () => merlons(HX * 2, 0, { trim: SANDP, pitch: 1.3 })); });
  for (const e of [-1, 1]) b.at(mat(e * (HX - 0.3), 0, -23.4), () => { b.L = 2; b.lathe([[1.5, 0], [1.5, ROOF], [1.62, ROOF + 0.3], [1.5, ROOF + 0.6], [1.5, ROOF + 0.6], [1.3, ROOF + 0.6]], 8, SAND, { flat: true }); b.at(mat(0, ROOF + 0.6, 0), () => kiosk(1.35, 4.2, { col: SANDP, eave: SANDP, body: SANDP })); });

  // ═════════════════════════ MINARETS ═════════════════════════
  for (const e of [-1, 1]) b.at(mat(e * 33.6, 0, 0.15), () => {
    b.L = 1.6; const n = 16, RB = 2.62, RT = 1.72, Y0 = 2.1, Y1 = 33.4, R = (y) => RB + (RT - RB) * (y - Y0) / (Y1 - Y0);
    b.lathe([[3.25, 0], [3.25, 0.9], [3.12, 1.0], [3.12, 1.0], [3.12, 1.75], [3.0, 1.85], [2.75, 2.1], [RB, 2.12]], 8, SANDP, { flat: true, u0: PI / 8, u1: PI / 8 + 2 * PI });
    const flute = (a) => { const q = ((a * n / (2 * PI)) % 1 + 1) % 1; return 1 - 0.018 + 0.030 * sin(q * PI); };
    const ys = [Y0, 6, 10.2, 11.6]; const shaft = (y0, y1) => { const k = Math.max(2, Math.round((y1 - y0) / 1.6)); b.lathe(Array.from({ length: k + 1 }, (_, i) => { const y = y0 + (y1 - y0) * i / k; return [R(y), y]; }), n * 4, SAND, { sect: flute });
      for (let j = 0; j < n; j++) { const a = j * 2 * PI / n; b.at(mat(0, 0, 0, a), () => { for (let i = 0; i < k; i++) { const ya = y0 + (y1 - y0) * i / k, yb = y0 + (y1 - y0) * (i + 1) / k, ra = R(ya) * 1.004, rb = R(yb) * 1.004, w = 0.062;
        b.quad([-w, ya, ra], [w, ya, ra], [w, yb, rb], [-w, yb, rb], [0, 0, 1], null, MARBP); b.quad([w, ya, ra], [w, ya, ra - 0.09], [w, yb, rb - 0.09], [w, yb, rb], [1, 0, 0], null, MARBP); b.quad([-w, ya, ra - 0.09], [-w, ya, ra], [-w, yb, rb], [-w, yb, rb - 0.09], [-1, 0, 0], null, MARBP); } }); } };
    const balcony = (y) => { const r = R(y); 
      b.lathe([[r, y - 1.7], [r * 1.05, y - 1.55], [r * 1.05, y - 1.4], [r * 1.02, y - 1.35]], n * 2, MARBP);
      for (let j = 0; j < n; j++) { const a = (j + 0.5) * 2 * PI / n; b.at(mat(0, 0, 0, a), () => b.surf((u, v) => { const w = (r + 0.62 * v * v) * Math.tan(PI / n) * 0.96; return [(u * 2 - 1) * w, y - 1.35 + 1.2 * v, r * 1.0 + 0.70 * Math.pow(v, 1.8) + 0.16 * sin(u * PI) * v]; }, 4, 5, SANDP)); }
      b.lathe([[r + 0.55, y - 0.16], [r + 0.86, y - 0.14], [r + 0.86, y - 0.14], [r + 0.88, y + 0.02], [r + 0.88, y + 0.02], [r - 0.1, y + 0.02]], n, MARBP, { flat: true });
      b.lathe([[r + 0.82, y + 0.02], [r + 0.82, y + 0.72], [r + 0.82, y + 0.72], [r + 0.72, y + 0.72], [r + 0.72, y + 0.72], [r + 0.72, y + 0.02]], n, MARBP, { flat: true }); };
    shaft(Y0, 11.0); shaft(11.0, 21.7); shaft(21.7, Y1); balcony(12.3); balcony(23.1); balcony(34.0);
    for (const [y, a] of [[24.0, 0], [13.2, PI / 2 * -e]]) b.at(mat(0, 0, 0, a), () => { const A = pointed(0.36, 1.2, 0.5, 5); b.poly([[0.36, 0], ...outline(A), [-0.36, 0]].map(p => [p[0], p[1] + y]), R(y) * 1.02 + 0.03, WOOD); });
    b.at(mat(0, 34.0, 0), () => kiosk(1.62, 5.4, { eave: MARBP })); });

  // ═════════════════════════ CLOISTERS ═════════════════════════
  const PITCH = 3.05;
  function column(h, lite = false) { if (lite) { b.lathe([[0.30, 0], [0.30, 0.34], [0.17, 0.56], [0.15, h - 0.6], [0.27, h - 0.22], [0.31, h - 0.1], [0.31, h]], 8, SANDP); return; } b.lathe([[0.30, 0], [0.30, 0.16], [0.26, 0.20], [0.30, 0.34], [0.24, 0.48], [0.17, 0.56], [0.17, 0.56], [0.155, h * 0.5], [0.15, h - 0.62], [0.15, h - 0.62], [0.20, h - 0.55], [0.17, h - 0.5], [0.27, h - 0.22], [0.31, h - 0.12], [0.31, h]], 12, SANDP, { sect: (a, y) => y > 0.6 && y < h - 0.65 ? 1 - 0.05 * Math.abs(sin(a * 6)) : 1 }); }
  // Runs along +X for `n` bays, court face at z = 0 (facing +Z), depth ARC_D behind
  function cloister(len, { solid = () => false, back = true, endL = false, endR = false } = {}) {
    const n = Math.round(len / PITCH), p = len / n, Y = ARC_Y, h = 2.75, s = Y + h, H = Y + 4.55, D = ARC_D;
    b.L = 1.3;
    wide(3, () => b.mould([[0.28, 0], [0.28, 0.14], [0.17, 0.26], [0.17, 0.44], [0.24, 0.5], [0.24, Y], [0, Y]], [[len, 0.25], [0, 0.25]], SANDP));
    b.quad([0, Y, -D], [len, Y, -D], [len, Y, 0.26], [0, Y, 0.26], [0, 1, 0], null, PAVE); b.quad([0, H, -D], [len, H, -D], [len, H, -0.2], [0, H, -0.2], [0, -1, 0], null, SAND);
    const arcade = (z, T, open) => { for (let i = 0; i < n; i++) b.at(mat((i + 0.5) * p, 0, z), () => {
        const w = p / 2, A = cusped(w - 0.24, s, 1.12, 3, { seg: 4 });
        if (open(i)) { b.poly(cutArch(-w, w, s, H, A), 0, SAND); b.poly(cutArch(-w, w, s, H, A), -T, SAND, { back: true }); soffit(b, A, s, -T, 0, SANDP, null, null, 1); }
        else { b.rect(-w, Y, w, H, -T * 0.5 + 0.02, SAND); b.at(mat(0, 0, 0), () => { b.poly(cutArch(-w, w, s, H, A), 0, SAND); soffit(b, A, s, -T * 0.5, 0, SANDP, null, null, 1); for (const e of [-1, 1]) b.box(e < 0 ? -w : w - 0.26, Y, -T * 0.5, e < 0 ? -w + 0.26 : w, s, 0, SANDP, 'yz'); if (i % 4 === 1) { b.rect(-0.55, Y, 0.55, Y + 2.05, -T * 0.5 + 0.05, WOOD); b.ring(-0.68, Y, 0.68, Y + 2.18, 0.13, -T * 0.5 + 0.03, SANDP, 0.05); } }); }
      }); };
    arcade(0, 0.42, (i) => !solid(i)); arcade(-D + 0.42, 0.42, (i) => back && !solid(i));
    for (let i = 0; i <= n; i++) if (!(solid(i) && solid(i - 1))) { b.at(mat(i * p, Y, -0.21), () => column(h)); if (back) b.at(mat(i * p, Y, -D + 0.21), () => column(h, true)); }
    if (back) for (let i = 0; i < n; i++) if (!solid(i)) { b.at(mat(i * p + p / 2, Y, -D + 0.24), () => { const w = p / 2 - 0.2; b.box(-w, 0, -0.05, w, 0.12, 0.05, SANDP, 'y'); b.box(-w, 0.78, -0.06, w, 0.9, 0.06, SANDP, ''); b.rect(-w, 0.12, w, 0.78, 0.02, INLAY, uvOf('jali')); b.rect(-w, 0.12, w, 0.78, -0.02, SANDP, null, true); }); }
    // the closed bays are rooms: walls where they meet the open walk, and across the back
    for (let i = 0; i <= n; i++) { const l = i > 0 && solid(i - 1), r = i < n && solid(i); if (l === r || (i === 0 && !r) || (i === n && !l)) continue; const x = i * p, d = r ? -1 : 1; b.quad([x + d * 0.02, Y, -D], [x + d * 0.02, Y, 0], [x + d * 0.02, H, 0], [x + d * 0.02, H, -D], [d, 0, 0], null, SAND); }
    // architrave band, raking eave, attic and coping
    b.rect(0, H, len, H + 0.55, 0, SANDP); wide(3, () => b.box(0, H + 0.02, 0, len, H + 0.10, 0.05, SANDP, 'z'));
    b.L = 2.6;
    b.quad([0, H + 0.42, 0], [len, H + 0.42, 0], [len, H + 0.10, 0.95], [0, H + 0.10, 0.95], [0, -0.95, -0.32], null, SANDP); b.quad([0, H + 0.62, 0], [len, H + 0.62, 0], [len, H + 0.18, 0.98], [0, H + 0.18, 0.98], [0, 0.95, 0.32], null, SAND); b.quad([0, H + 0.10, 0.95], [len, H + 0.10, 0.95], [len, H + 0.18, 0.98], [0, H + 0.18, 0.98], [0, 0, 1], null, SANDP);
    for (let i = 0; i <= n; i++) b.at(mat(i * p, H, 0), () => b.box(-0.07, -0.18, 0, 0.07, 0.34, 0.42, SANDP, 'z'));
    b.rect(0, H + 0.55, len, H + 1.45, 0, SAND); cornice(0, len, H + 1.35, 0, [[0, 0], [0.08, 0.05], [0.14, 0.12], [0.14, 0.2], [0, 0.22]], SANDP);
    b.quad([0, H + 1.5, -D], [len, H + 1.5, -D], [len, H + 1.5, 0], [0, H + 1.5, 0], [0, 1, 0], null, SAND);
    b.at(mat(len, 0, -D, PI), () => { b.rect(0, H, len, H + 1.5, 0, SAND); b.at(mat(0, H + 1.5, 0), () => wide(2, () => merlons(len, 0, { trim: SANDP, pitch: 1.35, h: 1.05 }))); b.rect(0, -9, len, Y, 0.01, SAND); });
  }
  const { x: CXH, z: CZ, w: CW } = COURT, E_G = 12.4, N_G = 8.6, NZ = 31;
  const every = (k, o = 0) => (i) => (i + o) % k === 0 || (i + o) % k === 1;
  // east range (faces −Z)
  b.at(mat(CXH, 0, CZ, PI), () => cloister(CXH - E_G + 1.2, { solid: (i) => i < 1 })); b.at(mat(-E_G + 1.2, 0, CZ, PI), () => cloister(CXH - E_G + 1.2, { solid: (i) => i > 10 }));
  // north range faces −X, south range faces +X
  for (const e of [-1, 1]) { const run = (z0, z1, o) => b.at(e > 0 ? mat(CXH, 0, z0, -PI / 2) : mat(-CXH, 0, z1, PI / 2), () => cloister(z1 - z0, o)); run(NZ + N_G - 1.1, CZ, { solid: every(7, 2) }); run(CW, NZ - N_G + 1.1, { solid: every(6, 0) }); }
  // west screen walls beside the hall
  for (const e of [-1, 1]) b.at(mat(e > 0 ? HX : -CXH, 0, CW), () => cloister(CXH - HX, { solid: () => false, back: false }));
  // courts' corner pavilions
  const pavilion = (x, z) => b.at(mat(x, ARC_Y + 6.05, z), () => { b.L = 1.2; const R = 2.75, h = 2.6; b.box(-R - 0.3, 0, -R - 0.3, R + 0.3, 0.45, R + 0.3, SANDP, 'y');
    for (let k = 0; k < 4; k++) b.at(mat(0, 0.45, 0, k * PI / 2), () => { for (let i = 0; i < 3; i++) { const w = 2 * R / 3, xm = -R + (i + 0.5) * w; b.at(mat(-R + i * w, 0, R), () => column(h - 0.75)); b.at(mat(xm, 0, R), () => { const A = cusped(w / 2 - 0.16, h - 0.75, 0.6, 2, { seg: 3 }); for (const [zz, bk] of [[0.14, false], [-0.14, true]]) b.poly(cutArch(-w / 2, w / 2, h - 0.75, h + 0.15, A), zz, SANDP, { back: bk }); soffit(b, A, h - 0.75, -0.14, 0.14, SANDP, null, null, 1); }); } });
    const y = 0.45 + h + 0.1; b.lathe([[R * 1.40, y + 0.12], [R * 2.0, y - 0.18], [R * 2.0, y - 0.18], [R * 2.0, y - 0.10], [R * 2.0, y - 0.10], [R * 1.42, y + 0.34], [R * 1.42, y + 0.34], [R * 1.42, y + 0.95], [R * 1.42, y + 0.95], [0, y + 1.0]], 4, SANDP, { flat: true, u0: PI / 4, u1: PI / 4 + 2 * PI }); b.lathe([[0, y + 0.12], [R * 1.40, y + 0.12]], 4, SANDP, { flat: true, u0: PI / 4, u1: PI / 4 + 2 * PI });
    b.at(mat(0, y + 0.95, 0), () => dome(R * 0.92, { ribs: 20, rows: 12, H: R * 1.6, strip: 0.05, fin: 1.9 })); });
  for (const x of [-1, 1]) { pavilion(x * (CXH + ARC_D / 2), CZ + ARC_D / 2); pavilion(x * (CXH + ARC_D / 2), CW - ARC_D / 2 + 3); }
  // fill the cloister corners
  for (const x of [-1, 1]) for (const z of [CZ, CW - ARC_D]) { b.L = 2; const a = x > 0 ? CXH : -CXH - ARC_D; b.box(a, -9, z, a + ARC_D, ARC_Y + 6.05, z + ARC_D, SAND, 'y'); }

  // ═════════════════════════ GATES ═════════════════════════
  // Court face towards +Z, half-width W, depth D behind; canted corners, three storeys of cusped niches, white pinnacles.
  function gate(W, D, H, big) {
    const k = H / 17, c = 2.3 * k, P = [[-W, -c], [-W + c, 0], [W - c, 0], [W, -c], [W, -D], [-W, -D]];
    b.L = 1.5;
    const iw = 5.0 * k, IA = pointed(iw, 8.0 * k, 4.6 * k, 16), pw = 2.15 * k, PA = pointed(pw, 3.6 * k, 1.75 * k, 10), fw = W - c, nx = (iw + 0.75 * k + fw) / 2, na = Math.min(1.3 * k, (fw - iw) / 2 - 0.55 * k);
    const floors = [[0.35, 2.7, 1.2], [5.2, 2.6, 1.2], [10.0, 2.2, 1.2]].map(f => f.map(v => v * k));
    const niche = (x, y, hS, r, a, z, dep) => b.at(mat(x, 0, z), () => { const A = cusped(a, y + hS, r, 3, { seg: 4 }); soffit(b, A, y, -dep, 0, SANDP, SANDP, null, 1); b.rect(-a, y, a, y, 0, SANDP); b.poly([[a, y], ...outline(A), [-a, y]], -dep, SAND); b.quad([-a, y, -dep], [a, y, -dep], [a, y, 0], [-a, y, 0], [0, 1, 0], null, SANDP); b.rect(-a * 0.38, y, a * 0.38, y + hS * 0.8, -dep + 0.02, WOOD); return A; });
    const faceWith = (x0, x1, y0, y1, holes) => b.poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], 0, SAND, { holes });
    const nh = (x, a, f) => [[x + a, f[0]], ...outline(cusped(a, f[0] + f[1], f[2], 3, { seg: 4 })).map(p => [p[0] + x, p[1]]), [x - a, f[0]]];
    // front
    const bigHole = [[iw, 0.02], ...outline(IA), [-iw, 0.02]];
    b.poly([[-fw, 0], [-iw, 0], ...outline(IA).reverse(), [iw, 0], [fw, 0], [fw, H], [-fw, H]], 0, SAND, { holes: floors.flatMap(f => [nh(nx, na, f), nh(-nx, na, f)]) });
    for (const f of floors) for (const e of [-1, 1]) { niche(e * nx, f[0], f[1], f[2], na, 0, 1.3 * k); b.ring(e * nx - na - 0.34 * k, f[0] - 0.2 * k, e * nx + na + 0.34 * k, f[0] + f[1] + f[2] + 0.5 * k, 0.12, 0, SANDP, 0.05); }
    // recessed iwan with balcony and doorway
    const dI = 1.9 * k; soffit(b, IA, 0, -dI, 0, SANDP, SAND, null, 2); const rope = offsetArch(IA, 0.28 * k); archBand(b, IA, rope, 0.05, SANDP);
    b.at(mat(0, 0, -dI), () => { b.poly([[pw, 0], [iw, 0], ...outline(IA), [-iw, 0], [-pw, 0], ...outline(PA).reverse()], 0, SAND); archBand(b, PA, offsetArch(PA, 0.3 * k), 0.05, SANDP); b.ring(-iw + 0.3, 0.1, iw - 0.3, 6.1 * k, 0.16, 0, SANDP, 0.05, true); b.box(-iw, 6.25 * k, 0, iw, 6.45 * k, 0.12, SANDP, 'z');
      soffit(b, PA, 0, -(D - dI), 0, SAND, SAND, null, 5);
      b.at(mat(0, 7.6 * k, 0), () => {                      // jharokha
        const w = 1.75 * k, d = 1.05 * k, h = 1.7 * k; b.box(-w, 0, 0, w, 0.22 * k, d, SANDP, 'z'); for (const x of [-0.92, -0.33, 0.33, 0.92]) b.at(mat(x * w, 0, 0), () => b.box(-0.09 * k, -0.9 * k, 0, 0.09 * k, 0, 0.55 * k, MARBP, 'z')); b.rect(-w * 0.9, 0.2 * k, w * 0.9, 1.9 * k, 0.02, WOOD);
        for (const x of [-0.95, -0.36, 0.36, 0.95]) b.at(mat(x * w, 0.2 * k, d - 0.12 * k), () => b.lathe([[0.10 * k, 0], [0.055 * k, 0.2 * k], [0.05 * k, 1.0 * k], [0.10 * k, 1.15 * k]], 7, SANDP)); b.box(-w, 0.22 * k, d - 0.08, w, 0.55 * k, d - 0.02, MARBP, 'y');
        for (const [x, a] of [[-0.655, 0.255], [0, 0.32], [0.655, 0.255]]) b.at(mat(x * w, 0, d - 0.06 * k), () => { const A = cusped(a * w, 1.35 * k, 0.32 * k, 2, { seg: 3 }); b.poly(cutArch(-a * w - 0.07 * k, a * w + 0.07 * k, 1.35 * k, 1.95 * k, A), 0, MARBP); });
        b.box(-w * 1.18, 1.95 * k, 0, w * 1.18, 2.05 * k, d * 1.35, MARBP, 'z'); for (const [x, r] of [[-0.68, 0.42], [0, 0.62], [0.68, 0.42]]) b.at(mat(x * w, 2.05 * k, d * 0.55), () => { b.lathe([[r * k, 0], [r * k * 1.04, 0.15 * k], [r * k * 0.85, 0.42 * k], [r * k * 0.45, 0.62 * k], [0.05, 0.72 * k]], 12, MARBP); b.at(mat(0, 0.7 * k, 0), () => finial(0.75 * k, MARBP, 6)); }); }); });
    // canted corners + flanks + back
    const cl = Math.hypot(c, c); for (const e of [-1, 1]) { b.at(mat(e * (W - c / 2), 0, -c / 2, e * PI / 4), () => { const a = Math.min(0.95 * k, cl * 0.30); faceWith(-cl / 2, cl / 2, 0, H, floors.map(f => nh(0, a, f))); for (const f of floors) niche(0, f[0], f[1], f[2], a, 0, 0.9 * k); });
      b.at(mat(e * W, 0, -(c + D) / 2, e * PI / 2), () => { const h = (D - c) / 2; b.rect(-h, 0, h, H, 0, SAND); for (let r = 0; r < 3; r++) for (let q = 0; q < 2; q++) b.ring(-h + 0.5 + q * h, 0.6 * k + r * 5.2 * k, -h + 0.2 + (q + 1) * h - 0.4, 5.2 * k + r * 5.2 * k, 0.15, 0, SANDP, 0.05); }); }
    b.at(mat(0, 0, -D, PI), () => { b.poly(cutArch(-W, W, 0, H, PA), 0, SAND); b.rect(-W, -9, W, 0, 0.01, SAND); });
    // corner colonettes, string courses, parapet, pinnacles
    const F = [[-W, -c], [-W + c, 0], [W - c, 0], [W, -c]]; for (const [x, z] of F) b.at(mat(x, 0, z), () => { b.lathe([[0.3 * k, 0], [0.3 * k, 0.5 * k], [0.19 * k, 0.8 * k], [0.19 * k, H + 0.2]], 8, SANDP); for (const y of [4.9 * k, 9.7 * k]) b.lathe([[0.19 * k, y - 0.4 * k], [0.36 * k, y - 0.05 * k], [0.36 * k, y + 0.1 * k], [0.19 * k, y + 0.2 * k]], 8, SANDP);
      b.at(mat(0, H, 0), () => { b.lathe([[0.26 * k, 0], [0.24 * k, 0.4 * k], [0.21 * k, 0.6 * k], [0.19 * k, 2.6 * k], [0.24 * k, 2.8 * k], [0.46 * k, 3.15 * k], [0.46 * k, 3.25 * k], [0.12 * k, 3.35 * k]], 10, MARBP); b.at(mat(0, 3.3 * k, 0), () => { b.lathe([[0.26 * k, 0], [0.30 * k, 0.16 * k], [0.18 * k, 0.4 * k], [0.05 * k, 0.5 * k]], 8, MARBP); b.at(mat(0, 0.45 * k, 0), () => finial(1.1 * k, MARBP, 6)); }); }); });
    const lp = [...P].reverse(); b.mould([[0, H - 0.9 * k], [0.08, H - 0.86 * k], [0.08, H - 0.78 * k], [0, H - 0.74 * k]], F.slice().reverse(), SANDP); b.mould([[0, H - 0.1], [0.12, H], [0.2, H + 0.1], [0.2, H + 0.2], [0, H + 0.22]], lp, MARBP, true);
    for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz); b.at(mat(p[0], H + 0.2, p[1], Math.atan2(-dz, dx)), () => merlons(l, 0, { trim: MARBP, pitch: 0.95 * k + 0.1, h: 1.15 * k })); }
    { const pts = P; const n = pts.length; for (let i = 1; i < n - 1; i++) b.tri([pts[0][0], H + 0.15, pts[0][1]], [pts[i][0], H + 0.15, pts[i][1]], [pts[i + 1][0], H + 0.15, pts[i + 1][1]], [0, 1, 0], null, null, null, SAND); }
    for (const e of [-1, 1]) for (const z of [-D + 1.6, -D * 0.55]) b.at(mat(e * (W - 1.6), H + 0.1, z), () => { b.lathe([[0.34 * k, 0], [0.34 * k, 1.6 * k]], 8, SANDP); b.at(mat(0, 1.6 * k, 0), () => kiosk(0.55 * k, 2.1 * k)); });
    if (big) for (let i = -2; i <= 2; i++) b.at(mat(i * 2.6, H + 1.2, -D + 1.0), () => dome(0.8, { ribs: 8, rows: 6, smooth: true, H: 1.2, fin: 0.7 }));
  }
  b.at(mat(0, 0, CZ - 1.6, PI), () => gate(E_G, 15.5, 17.2, true));
  for (const e of [-1, 1]) b.at(mat(e * (CXH - 1.0), 0, NZ, -e * PI / 2), () => gate(N_G, 12.5, 14.6, false));

  // ═════════════════════════ COURTYARD ═════════════════════════
  b.L = 2.0;
  { const { x, z, hx, hz, rim } = POOL, X = hx + rim, Z = hz + rim; const pave = (x0, z0, x1, z1) => { const nx = Math.ceil((x1 - x0) / 7), nz = Math.ceil((z1 - z0) / 7); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const a = x0 + (x1 - x0) * i / nx, c = x0 + (x1 - x0) * (i + 1) / nx, d = z0 + (z1 - z0) * j / nz, e = z0 + (z1 - z0) * (j + 1) / nz; b.quad([a, 0, d], [c, 0, d], [c, 0, e], [a, 0, e], [0, 1, 0], null, PAVE); } };
    const B = CXH + 0.3; pave(-B, 1.5, B, z - Z); pave(-B, z + Z, B, CZ + 0.3); pave(-B, z - Z, x - X, z + Z); pave(x + X, z - Z, B, z + Z); pave(-B, CW - 0.3, -36.4, 1.5); pave(36.4, CW - 0.3, B, 1.5);
    b.quad([-3, 0, CZ - 1.8], [3, 0, CZ - 1.8], [3, 0, CZ + 14], [-3, 0, CZ + 14], [0, 1, 0], null, PAVE); for (const e of [-1, 1]) b.quad([e * (CXH - 1.2), 0, NZ - 3], [e * (CXH + 11.6), 0, NZ - 3], [e * (CXH + 11.6), 0, NZ + 3], [e * (CXH - 1.2), 0, NZ + 3], [0, 1, 0], null, PAVE);
    // ablution tank: moulded marble kerb, steps to the water
    b.L = 1.0; b.at(mat(x, 0, z), () => { const O = [[-X, -Z], [-X, Z], [X, Z], [X, -Z]], I = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]];
      b.mould([[0.30, 0], [0.30, 0.20], [0.30, 0.22], [0, 0.22], [0, 0.44], [0.05, 0.5], [0.05, POOL.y], [0, POOL.y]], O.slice().reverse(), MARBP, true);
      for (let i = 0; i < 4; i++) { const o = [[-X, -Z], [X, -Z], [X, Z], [-X, Z]], j = (i + 1) % 4; b.quad([o[i][0], POOL.y, o[i][1]], [o[j][0], POOL.y, o[j][1]], [I[j][0], POOL.y, I[j][1]], [I[i][0], POOL.y, I[i][1]], [0, 1, 0], null, MARB); const m = [-(I[i][0] + I[j][0]) / 2, 0, -(I[i][1] + I[j][1]) / 2], l = Math.hypot(...m); b.quad([I[i][0], -0.8, I[i][1]], [I[j][0], -0.8, I[j][1]], [I[j][0], POOL.y, I[j][1]], [I[i][0], POOL.y, I[i][1]], m.map(v => v / l), null, MARB); }
      b.quad([-hx, -0.8, -hz], [hx, -0.8, -hz], [hx, -0.8, hz], [-hx, -0.8, hz], [0, 1, 0], null, GROUND);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.at(mat(sx * (X - 0.55), POOL.y, sz * (Z - 0.55)), () => { b.lathe([[0.46, 0], [0.46, 0.28], [0.34, 0.38], [0.36, 0.5], [0.24, 0.72], [0.20, 0.8], [0.17, 3.4], [0.23, 3.55], [0.30, 3.75], [0.30, 3.85], [0, 3.86]], 8, MARBP, { flat: false }); b.at(mat(0, 3.85, 0), () => kiosk(0.3, 1.0, { n: 6, col: SANDP, eave: SANDP, body: SANDP })); });
      b.at(mat(0, 0.1, 0), () => b.lathe([[0.55, 0], [0.55, 0.22], [0.42, 0.34], [0.46, 0.42], [0.60, 0.62], [0.68, 0.86], [0.76, 0.92], [0.76, 1.0], [0.4, 1.08], [0, 1.1]], 24, MARBP, { sect: (a, y) => y > 0.4 && y < 0.88 ? 1 - 0.05 * Math.abs(sin(a * 8)) : 1 })); });
    // free-standing sandstone frame at the tank's eastern kerb
    b.at(mat(x + 0.3, POOL.y, z + Z - 0.6), () => { b.L = 0.8; const w = 1.35, d = 0.7, h = 3.5; b.tint = 90; for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.at(mat(sx * (w - 0.18), 0, sz * d), () => b.lathe([[0.24, 0], [0.24, 0.25], [0.15, 0.4], [0.14, 0.5], [0.13, 1.9], [0.19, 2.1], [0.2, 2.2]], 8, SANDC));
      for (const [ry, L, D] of [[0, w, d], [PI, w, d], [PI / 2, d, w], [-PI / 2, d, w]]) b.at(mat(0, 0, 0, ry), () => { const A = pointed(L - 0.3, 2.15, Math.min(0.9, L * 0.75), 8); b.poly(cutArch(-L - 0.05, L + 0.05, 2.15, h, A), D + 0.12, SANDC); b.poly(cutArch(-L, L, 2.15, h, A), D - 0.12, SANDC, { back: true }); soffit(b, A, 2.15, D - 0.12, D + 0.12, SANDC, null, null, 1); }); b.box(-w - 0.3, h, -d - 0.4, w + 0.3, h + 0.14, d + 0.4, SANDC); b.tint = 128; });
    // sandstone lantern posts before the portal
    for (const e of [-1, 1]) b.at(mat(e * 8.4, 0, 9.2), () => { b.lathe([[0.42, 0], [0.42, 0.3], [0.28, 0.42], [0.22, 0.55], [0.19, 2.1], [0.24, 2.3], [0.30, 2.5], [0.30, 2.55]], 12, SANDP, { sect: (a, y) => 1 - 0.05 * Math.abs(sin(a * 6 + y * 3)) }); b.at(mat(0, 2.5, 0), () => kiosk(0.36, 1.35, { n: 6, col: SANDP, eave: SANDP, body: SANDP })); });
  }

  // ═════════════════════════ BEYOND ═════════════════════════  the mosque stands on a rock; Old Delhi lies ~9 m below
  b.solid = false; b.L = 400;
  const GY = -9; for (let i = 0; i < 18; i++) for (let r = 0; r < 5; r++) { const a0 = i / 18 * 2 * PI, a1 = (i + 1) / 18 * 2 * PI, R = [70, 110, 180, 320, 620, 1400], p = (a, q) => [sin(a) * q, GY, 30 + cos(a) * q]; b.quad(p(a0, R[r]), p(a1, R[r]), p(a1, R[r + 1]), p(a0, R[r + 1]), [0, 1, 0], null, GROUND); }
  b.quad([-75, GY, -45], [75, GY, -45], [75, GY, 105], [-75, GY, 105], [0, 1, 0], null, GROUND);
  { let k = 0; for (let ring = 0; ring < 9; ring++) { const R = 118 + ring * 34 * (1 + ring * 0.12), n = Math.round(R * 2 * PI / (13 + ring * 2)); for (let i = 0; i < n; i++) { const h1 = hash(k * 1.7 + 3), h2 = hash(k * 3.1 + 9), h3 = hash(k * 5.3 + 1); k++; const a = (i + h1 * 0.5) / n * 2 * PI, x = sin(a) * R + h2 * 9, z = 30 + cos(a) * R + h3 * 9; if (Math.abs(a - 0) < 0.42 || a > 2 * PI - 0.42) { if (ring < 5) continue; }
      if (h2 < 0.10) continue; const w = 5 + h1 * 7, d = 5 + h3 * 7, H = 6.5 + h2 * 5.5 + (h3 > 0.93 ? 6 : 0); b.L = 60; b.tint = Math.round(40 + hash(k * 9.1) * 200); b.at(mat(x, GY, z, a + (h1 - 0.5) * 0.3), () => { b.box(-w / 2, 0, -d / 2, w / 2, H, d / 2, CITY, 'y'); if (h3 > 0.6) b.box(-w / 4, H, -d / 4, w / 8, H + 2.4, d / 6, CITY, 'y'); if (h1 > 0.7) b.box(w / 5, H, 0, w / 5 + 1.3, H + 1.5, 1.3, CITY, 'y'); }); } } b.tint = 128; }
  // Red Fort ramparts across the maidan to the east
  b.L = 40; for (let i = -9; i <= 9; i++) b.at(mat(i * 34 + 60, GY, 560), () => { b.tint = 120; b.box(-17, 0, 0, 17, 17, 4, SAND, 'yZ'); b.at(mat(17, 0, -1), () => { b.lathe([[6, 0], [6, 21]], 8, SAND); b.at(mat(0, 21, 0), () => b.lathe([[4, 0], [4, 5], [5, 5.2], [4.2, 6.5], [2.4, 8.8], [0.1, 10.2]], 8, SAND)); }); }); b.tint = 128;
  // trees: lobed crowns round the plinth
  { let k = 0; const tree = (x, z, s) => b.at(mat(x, GY, z, hash(k) * 6), () => { b.L = 9; b.lathe([[0.35 * s, 0], [0.22 * s, 4.5 * s]], 5, WOOD); const m = 9; for (let i = 0; i < m; i++) { const h1 = hash(k * 2.3 + i), h2 = hash(k * 4.7 + i * 2), h3 = hash(k * 8.9 + i * 3), a = i / m * 2 * PI + h1, r = i ? (1.1 + h2 * 1.5) * s : 0, R = (0.95 + h1 * 0.75) * s; b.tint = Math.round(80 + h3 * 110); b.at(mat(sin(a) * r, (4.7 + h3 * 3.4 + (i ? 0 : 1.2)) * s, cos(a) * r), () => b.surf((u, v) => { const th = v * PI, ph = u * 2 * PI, n = 1 + (0.13 * sin(ph * 3 + th * 5 + k) + 0.13 * sin(ph * 5 - th * 9 + i) + 0.08 * sin(ph * 4 + th * 15 + i * 2)) * sin(th); return [sin(th) * sin(ph) * R * n, -cos(th) * R * 0.78 * n, sin(th) * cos(ph) * R * n]; }, 13, 8, LEAF, { closeU: true })); } k++; });
    for (let i = 0; i < 46; i++) { const h = hash(i * 7.7), g = hash(i * 3.9 + 2), side = i % 3; const [x, z] = side === 0 ? [-80 + 160 * h, 96 + g * 34] : side === 1 ? [68 + g * 22, -30 + h * 120] : [-68 - g * 22, -30 + h * 120]; tree(x, z, 1.05 + g * 0.75); } b.tint = 128; }
  return b;
}

// ── Where a visitor can stand ── [x0,z0,x1,z1,y0,(y1 along +z)] later entries win; walls come from the mesh itself
export const FLOORS = [
  [-49.3, -24, 49.3, 77.3, 0], [-54.4, -24, -49.25, 77, ARC_Y], [49.25, -24, 54.4, 77, ARC_Y], [-49, 76.75, 49, 82.4, ARC_Y], [-49, -29.4, -32.2, -23.75, ARC_Y], [32.2, -29.4, 49, -23.75, ARC_Y],
  [-12.6, 74.8, 12.6, 84.5, 0], [-61, 22.2, -47.6, 39.8, 0], [47.6, 22.2, 61, 39.8, 0],
  [-36.5, -24, 36.5, 1.6, PF], [-10.6, 0, 10.6, 4.4, PF],
  [-4.2, 4.4, 4.2, 7.1, PF, 0], [18.5, 1.6, 21.9, 4.3, PF, 0], [-21.9, 1.6, -18.5, 4.3, PF, 0],
  [-8.6, 23.1, 8.6, 38.9, 0.62], [-7.1, 24.6, 7.1, 37.4, -5],
];

// ── What the baker needs to know ──
const ALB = { 0: [.43, .175, .125], 1: [.43, .175, .125], 2: [.72, .69, .63], 3: [.72, .69, .63], 4: [.46, .23, .17], 5: [.62, .59, .54], 6: [.44, .215, .16], 7: [.66, .63, .57], 8: [.24, .07, .06], 9: [.05, .05, .05],
  10: [.5, .34, .12], 11: [.70, .67, .61], 12: [.10, .06, .04], 13: [.07, .11, .04], 14: [.42, .36, .30], 15: [.70, .68, .63], 16: [.8, .8, .8], 17: [.24, .20, .15], 18: [.46, .34, .22] };
export const spec = { build: buildJama, floors: FLOORS, albedo: (m) => ALB[m], far: (x, z) => Math.abs(x) > 62 || z < -31 || z > 96,
  walk: { from: [0, 66], to: { mihrab: [0, -20], 'mihrab niche': [0, -23.5], 'north bay': [20.5, -16], 'south bay': [-20.5, -16], 'far north': [28.5, -16], 'front aisle N': [20, -5], 'front aisle S': [-20, -5], iwan: [0, -4], 'tank kerb': [8, 31], 'north cloister': [51.5, 50], 'south cloister': [-51.5, 55], 'east cloister': [30, 79.5], 'east gate exit': [0, 81], 'north gate': [52, 31], 'NW court': [42, -10], 'SW court': [-42, -10], 'NW cloister': [51.5, 5] } },
  portal: 'look(0, 1.7, 21.5, 180, 14.5, 66)',
  orb: { paths: [['into the hall', 0, 14, 180, 7000], ['along the bays', 26, -16, 270, 7000], ['past the arcade piers', 27, 1.0, 270, 6000], ['cloister', 51.5, 52, 180, 5000]], box: [-53, 53, -23, 80] }, doorX: -6.22, leave: 'KeyS' };
