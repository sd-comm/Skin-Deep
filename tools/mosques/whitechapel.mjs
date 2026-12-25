// ══ WHITECHAPEL AT THREE IN THE MORNING — geometry ══ (dev-only)   SITE=whitechapel node bake.mjs
// What the after-hours hall's windows look out on (?look=hours): the streets round the East London Mosque, without the mosque, which the hall stands in for.
// Eerily quiet, not dead: shutters down, a lit petrol station with nobody in it, one takeaway still open. What little moves is live: public/app/world/street.js.
// Measurements and colours: public/app/world/street-plan.js. The shops are the real ones, in their real order; signs are drawn by signs.mjs, and a front nobody could make out has none.
import { Builder, THREE, mat } from './kit.mjs';
import { shopParts } from './shop-parts.mjs';
import { ROAD, FIELD, LAMPS as LEDS, OLD_LAMPS, PARK_LAMPS, LAMP_H, STOP, PUMPS, SIGN, M, T, PAL } from '../../public/app/world/street-plan.js';
const PI = Math.PI, V3 = THREE.Vector3;

const SHOPS = [];                                                          // lit shopfronts put light on the pavement: [u, v, towards, strength, colour]
let model = null;
export function buildWhitechapel() {
  const b = new Builder(), { tint, on, euler } = shopParts(b); b.solid = false; b.L = 2.2; SHOPS.length = 0;
  const tri0 = b.tri.bind(b), NIL = [[0, 0], [0, 0], [0, 0]], KEEP = new Set([M.SIGN, M.SHOP, M.WINDOW]); b.tri = (p, q, r, np, nq, nr, uv, mt) => tri0(p, q, r, np, nq, nr, KEEP.has(mt) ? uv : NIL, mt);
  let rs = 4711; const rnd = () => (rs = (rs * 16807) % 2147483647) / 2147483647, rr = (a, c) => a + (c - a) * rnd();
  const K = (k, fn) => tint(T(k), fn), fine = (L, fn) => { const o = b.L; b.L = L; fn(); b.L = o; }, box = (...a) => b.box(...a);
  const flat = (u0, v0, u1, v1, y, mt) => b.quad([u0, y, -v0], [u1, y, -v0], [u1, y, -v1], [u0, y, -v1], [0, 1, 0], null, mt);
  const rod = (p, q, r, seg, mt, r1 = r) => { const a = new V3(...p), d = new V3(...q).sub(a), l = d.length(); d.divideScalar(l); const x = new V3(Math.abs(d.y) > .9 ? 1 : 0, Math.abs(d.y) > .9 ? 0 : 1, 0).cross(d).normalize(), y = d.clone().cross(x); b.surf((u, v) => { const t = u * 2 * PI, R = r + (r1 - r) * v; return [0, 1, 2].map(i => a.getComponent(i) + d.getComponent(i) * l * v + (x.getComponent(i) * Math.cos(t) + y.getComponent(i) * Math.sin(t)) * R); }, seg, 1, mt, { closeU: true }); };
  const sign = (i, x0, y0, x1, y1, z) => { const c = i % SIGN.cols, r = Math.floor(i / SIGN.cols), e = .002; K(0, () => b.rect(x0, y0, x1, y1, z, M.SIGN, [c / SIGN.cols + e, 1 - (r + 1) / SIGN.rows + e, (c + 1) / SIGN.cols - e, 1 - r / SIGN.rows - e])); };

  // ══ A FRONT ══ in its own frame: x along the street from 0 to w, z out towards it
  let pane = 0;
  const windowAt = (x0, y0, x1, y1, wall, wk, deep = .15) => { const id = pane++ % 120, fl = Math.floor(y0 / 3) % 8; K(wk, () => { for (const [x, n] of [[x0, 1], [x1, -1]]) b.quad([x, y0, 0], [x, y0, -deep], [x, y1, -deep], [x, y1, 0], [n, 0, 0], null, wall); b.quad([x0, y1, 0], [x1, y1, 0], [x1, y1, -deep], [x0, y1, -deep], [0, -1, 0], null, wall); });
    K(0, () => b.rect(x0, y0, x1, y1, -deep, M.WINDOW, [id, fl, id + .98, fl + .98])); };
  const shop = (x0, x1, h, o, trim) => { const top = h - .82, k = o.k ?? 5, lit = o.lit, y = lit ? .42 : 0;
    K(trim, () => { for (const x of [x0, x1]) box(x - .13, 0, 0, x + .13, h - .1, .14, M.PAINT, 'yz'); box(x0 - .13, h - .10, 0, x1 + .13, h + .02, .26, M.PAINT, 'z'); box(x0 + .13, top, -.02, x1 - .13, h - .1, .08, M.PAINT, 'z'); });
    if (o.sign !== undefined) sign(o.sign, x0 + .16, top + .04, x1 - .16, h - .14, .085);
    const z = -.22; K(trim, () => { b.quad([x0 + .13, top, 0], [x1 - .13, top, 0], [x1 - .13, top, z], [x0 + .13, top, z], [0, -1, 0], null, M.PAINT); for (const [x, n] of [[x0 + .13, 1], [x1 - .13, -1]]) b.quad([x, 0, 0], [x, 0, z], [x, top, z], [x, top, 0], [n, 0, 0], null, M.PAINT); });
    if (lit || o.dim) { K(trim, () => { box(x0 + .13, 0, z, x1 - .13, y, z + .06, M.PAINT, 'xXz'); const d = x1 - 1.2; for (const x of [d, (x0 + d) / 2]) box(x - .035, y, z - .01, x + .035, top, z + .05, M.PAINT, 'yY'); }); const W = (x1 - x0) / 2; K(k, () => b.rect(x0 + .13, y, x1 - .13, top, z, M.SHOP, [-W + .13, y, W - .13, top]));
      if (lit) SHOPS.push([b.m.clone(), (x0 + x1) / 2, lit, o.c || [1, .80, .55]]); }
    else { K(o.sh ?? 7, () => b.rect(x0 + .13, 0, x1 - .13, top, z, M.SHUTTER)); K(trim, () => box(x0 + .13, top - .30, z, x1 - .13, top, z + .24, M.PAINT, 'xXzY')); } };
  // o: floors, fh, gf (ground floor), bays, win [w, h], wall [M, k], trim [M, k], paint, shops, arch, gable, mansard, deep, pots
  const front = (w, o) => { const { floors: n, fh = 3.1, gf = 3.6, bays, win = [1.05, 1.7], wall: [wm, wk], trim: [tm, tk] = [M.STUCCO, 0], deep = 12, sill = .85 } = o, H = gf + n * fh + (o.parapet ?? .7), st = w / bays, W = (x0, y0, x1, y1) => K(wk, () => b.rect(x0, y0, x1, y1, 0, wm));
    if (o.shops) { const S = o.shops, sw = w / S.length; W(0, gf - .02, w, gf + sill); W(0, 0, .16, gf); W(w - .16, 0, w, gf); K(0, () => b.rect(0, 0, w, gf, -.26, M.PAINT)); S.forEach((s, i) => shop(i * sw + .16, (i + 1) * sw - .16, gf - .05, s, s.paint ?? o.paint ?? 0)); }
    else { const gw = Math.min(win[0], 1.2); W(0, 0, w, .9); W(0, 2.7, w, gf + sill); for (let i = 0; i <= bays; i++) W(i ? (i - .5) * st + gw / 2 : 0, .9, i < bays ? (i + .5) * st - gw / 2 : w, 2.7); for (let i = 0; i < bays; i++) windowAt((i + .5) * st - gw / 2, .9, (i + .5) * st + gw / 2, 2.7, wm, wk); if (o.door) K(o.door, () => { box(st - .55, 0, 0, st + .55, 2.3, .06, M.PAINT, 'yz'); }); }
    for (let f = 0; f < n; f++) { const y0 = gf + f * fh + sill, y1 = y0 + win[1] * (f === n - 1 && o.attic ? .75 : 1), yt = f === n - 1 ? H : gf + (f + 1) * fh + sill; W(0, y1, w, yt); for (let i = 0; i <= bays; i++) W(i ? (i - .5) * st + win[0] / 2 : 0, y0, i < bays ? (i + .5) * st - win[0] / 2 : w, y1);
      for (let i = 0; i < bays; i++) { const c = (i + .5) * st, x0 = c - win[0] / 2, x1 = c + win[0] / 2; windowAt(x0, y0, x1, y1, wm, wk); K(tk, () => { box(x0 - .10, y0 - .11, 0, x1 + .10, y0, .11, tm, 'z'); if (o.arch) { const R = win[0] / 2 + .16; for (let j = 0; j < 6; j++) { const a = PI * j / 6, d = PI * (j + 1) / 6; b.quad([c + Math.cos(a) * R, y1 + Math.sin(a) * R * .6, .06], [c + Math.cos(d) * R, y1 + Math.sin(d) * R * .6, .06], [c + Math.cos(d) * (R - .18), y1 + Math.sin(d) * (R - .18) * .6, .06], [c + Math.cos(a) * (R - .18), y1 + Math.sin(a) * (R - .18) * .6, .06], [0, 0, 1], null, tm); } } else if (!o.plain) box(x0 - .08, y1, 0, x1 + .08, y1 + .20, .05, tm, 'z'); }); }
      if (o.bands) K(tk, () => box(0, yt - sill - .12, 0, w, yt - sill + .10, .07, tm, 'xXz')); if (o.frame) K(tk, () => { for (let i = 0; i <= bays; i++) box(i * st - (i ? .22 : 0), gf + f * fh, 0, i * st + (i < bays ? .22 : 0), gf + (f + 1) * fh, .12, tm, 'yYz'); }); }
    K(tk, () => { box(-.04, H - .55, 0, w + .04, H - .33, .24, tm, 'z'); box(-.02, H - .06, -.30, w + .02, H + .05, .07, tm); });
    if (o.gable) { const g = o.gable, sw = w / g; for (let i = 0; i < g; i++) { const c = (i + .5) * sw; K(wk, () => { b.poly([[c - sw * .42, H], [c + sw * .42, H], [c + sw * .30, H + 1.1], [c + .5, H + 2.5], [c, H + 3.1], [c - .5, H + 2.5], [c - sw * .30, H + 1.1]], -.02, wm); b.poly([[c - sw * .42, H], [c + sw * .42, H], [c + .5, H + 2.5], [c, H + 3.1], [c - .5, H + 2.5]], -.4, wm, { back: true }); }); K(tk, () => { for (const e of [-1, 1]) b.quad([c + e * .5, H + 2.5, .06], [c, H + 3.18, .06], [c, H + 3.18, -.42], [c + e * .5, H + 2.5, -.42], [e * .7, .7, 0], null, tm); }); } }
    if (o.mansard) K(0, () => { b.quad([0, H - .1, -.5], [w, H - .1, -.5], [w, H + 1.9, -1.4], [0, H + 1.9, -1.4], [0, .4, .9], null, M.SLATE); for (let i = 0; i < bays; i += 2) { const c = (i + .5) * st; on(0, 0, -.55, 0, () => { windowAt(c - .55, H + .25, c + .55, H + 1.45, M.SLATE, 0, .05); box(c - .68, H + 1.45, -1.1, c + .68, H + 1.58, .12, M.SLATE); for (const e of [-1, 1]) b.quad([c + e * .6, H + .1, 0], [c + e * .6, H + 1.45, 0], [c + e * .6, H + 1.45, -.9], [c + e * .6, H + .1, -.2], [e, 0, 0], null, M.SLATE); }); } });
    const top = o.mansard ? H + 1.9 : H - .3; K(0, () => b.quad([0, top, o.mansard ? -1.4 : -.3], [w, top, o.mansard ? -1.4 : -.3], [w, top, -deep], [0, top, -deep], [0, 1, 0], null, M.SLATE)); K(o.side ?? wk, () => { for (const [x, n2] of [[0, -1], [w, 1]]) b.quad([x, 0, 0], [x, 0, -deep], [x, top, -deep], [x, top, 0], [n2, 0, 0], null, o.side !== undefined ? M.BRICK : wm); b.rect(0, 0, w, top, -deep, wm, null, true); });
    if (o.pots !== 0) for (const x of o.pots || [.5, w - .5]) K(3, () => { box(x - .35, top - .2, -4.6, x + .35, top + 1.5, -2.8, M.BRICK, 'y'); K(2, () => { for (let j = 0; j < 4; j++) rod([x, top + 1.5, -3.05 - j * .42], [x, top + 1.95, -3.05 - j * .42], .11, 6, M.STUCCO, .09); }); });
    return H; };
  const north = (u, w, o) => b.at(mat(u, 0, -ROAD.front), () => front(w, o)), south = (u, w, o) => b.at(mat(u + w, 0, -FIELD.front, PI), () => front(w, o));   // u is always the western end

  // ══ THE GROUND ══
  fine(2.4, () => { flat(-150, ROAD.cycle, 190, ROAD.far, 0, M.ASPHALT); flat(-150, ROAD.kerb, 190, ROAD.cycle, .03, M.CYCLE); flat(-56, ROAD.pave - 3, 190, ROAD.kerb, .13, M.PAVING); flat(-150, 26, -56, ROAD.kerb, .13, M.PAVING);
    for (const [a, c] of [[-150, -92], [-82, 33], [39.5, 190]]) { flat(a, ROAD.far, c, ROAD.front + .4, .13, M.PAVING); b.quad([a, 0, -ROAD.far], [c, 0, -ROAD.far], [c, .13, -ROAD.far], [a, .13, -ROAD.far], [0, 0, 1], null, M.PAVING); }
    for (const [a, c] of [[-92, -82], [33, 39.5]]) flat(a, ROAD.far, c, ROAD.front + 40, 0, M.ASPHALT); flat(-56, FIELD.far, 150, FIELD.kerb, 0, M.ASPHALT); flat(-56, FIELD.front - .4, 150, FIELD.far, .13, M.PAVING); flat(-56, FIELD.kerb, 150, FIELD.pave + 2, .13, M.PAVING); flat(-56, FIELD.pave + 2, 62, ROAD.pave - 3, .12, M.PAVING); flat(12, ROAD.front, 33, ROAD.front + 26, .10, M.ASPHALT); });
  for (const v of [ROAD.kerb]) b.quad([-150, 0, -v], [190, 0, -v], [190, .13, -v], [-150, .13, -v], [0, 0, -1], null, M.PAVING);

  // ══ WHITECHAPEL ROAD, NORTH SIDE ══ west to east
  const S = (sign, o = {}) => ({ sign, ...o });
  north(-150, 26, { floors: 3, bays: 9, wall: [M.STUCCO, 5], plain: true, shops: [S(5), S(5), S(), S()], pots: 0, win: [1.3, 1.6] });
  north(-124, 32, { floors: 3, bays: 11, wall: [M.STUCCO, 5], plain: true, shops: [S(8), S(8), S(9, { dim: 1, k: 5 }), S(9), S(11)], pots: 0, win: [1.3, 1.6] });
  north(-82, 8, { floors: 3, bays: 3, wall: [M.BRICK, 0], shops: [S(3, { paint: 3 })], side: 0 });
  north(-74, 7.5, { floors: 2, bays: 2, wall: [M.STUCCO, 0], shops: [S(2, { paint: 2 }), S(6, { paint: 0 })], mansard: true });
  north(-66.5, 6, { floors: 2, bays: 2, wall: [M.STUCCO, 3], shops: [S(undefined, { paint: 1 })] });
  north(-60.5, 18, { floors: 2, fh: 2.9, gf: 4.0, bays: 7, wall: [M.STUCCO, 0], shops: [S(0, { paint: 3 }), S(12, { paint: 3 })], mansard: true });
  north(-42.5, 5.8, { floors: 2, bays: 2, wall: [M.STUCCO, 4], shops: [S(1, { paint: 4, dim: 1, k: 3 })] });
  north(-36.7, 6.9, { floors: 2, bays: 3, wall: [M.STUCCO, 4], shops: [S(16, { paint: 0 }), S(15, { paint: 3 })] });
  north(-29.8, 4.9, { floors: 2, bays: 2, wall: [M.STUCCO, 1], shops: [S(7, { paint: 9 })] });
  north(-24.9, 16, { floors: 2, bays: 6, wall: [M.STUCCO, 1], shops: [S(10, { paint: 0 }), S(4, { lit: 1, k: 0, paint: 1, c: [1, .72, .42] }), S(13, { paint: 5 }), S(14, { paint: 3 })] });          // the chicken shop is the one place still open
  north(-8.9, 9, { floors: 3, fh: 3.0, bays: 5, wall: [M.STUCCO, 2], trim: [M.STUCCO, 0], arch: true, bands: true, win: [.85, 1.75], shops: [S(18, { paint: 2 })] });
  north(.1, 11.9, { floors: 3, fh: 3.2, bays: 3, wall: [M.BRICK, 1], trim: [M.STUCCO, 1], frame: true, plain: true, win: [2.3, 2.0], shops: [S(undefined, { paint: 0 }), S(19, { paint: 3, dim: 1, k: 5 })], pots: 0, side: 0 });
  // the petrol station: canopy lights half off, the kiosk shut to all but the night hatch
  b.at(mat(0, 0, 0), () => { const z0 = -(ROAD.front + 2), z1 = -(ROAD.front + 13), u0 = PUMPS[0] + .8, u1 = PUMPS[1] - 1.5; K(1, () => box(u0, 4.7, z1, u1, 5.5, z0, M.PAINT, 'y')); K(7, () => b.quad([u0, 4.7, z0], [u1, 4.7, z0], [u1, 4.7, z1], [u0, 4.7, z1], [0, -1, 0], null, M.PAINT)); K(5, () => box(u0 - .02, 4.86, z1, u1 + .02, 5.02, z0 + .02, M.PAINT, 'yYz')); K(4, () => box(u0 - .02, 4.72, z1, u1 + .02, 4.86, z0 + .02, M.PAINT, 'yYz'));
    for (const x of [u0 + 3, u1 - 3]) { K(1, () => { for (const z of [z0 - 2.6, z1 + 2.6]) box(x - .16, 0, z - .16, x + .16, 4.7, z + .16, M.PAINT, 'yY'); box(x - 1.6, .10, (z0 + z1) / 2 - 1, x + 1.6, .26, (z0 + z1) / 2 + 1, M.PAINT, 'y'); }); for (const e of [-.8, .8]) { K(1, () => box(x + e - .36, .26, (z0 + z1) / 2 - .24, x + e + .36, 1.95, (z0 + z1) / 2 + .24, M.PAINT, 'y')); K(3, () => box(x + e - .37, 1.55, (z0 + z1) / 2 - .25, x + e + .37, 1.98, (z0 + z1) / 2 + .25, M.PAINT, 'y')); K(2, () => b.rect(x + e - .20, 1.15, x + e + .20, 1.42, (z0 + z1) / 2 + .245, M.GLOW)); K(0, () => rod([x + e + .3, 1.4, (z0 + z1) / 2 + .28], [x + e + .34, .5, (z0 + z1) / 2 + .32], .025, 5, M.PAINT)); } }
    for (const x of [u0 + 2.6, u0 + 8.0, u0 + 13.2]) for (const z of [z0 - 2.4, z1 + 2.8]) if (x < u0 + 4 || z > z0 - 4) K(5, () => b.quad([x - .55, 4.69, z + .55], [x + .55, 4.69, z + .55], [x + .55, 4.69, z - .55], [x - .55, 4.69, z - .55], [0, -1, 0], null, M.GLOW));
    b.at(mat(u0 + 3.5, 0, z1 - 5), () => { K(1, () => { box(0, 0, -5, 11, 3.4, 0, M.PAINT, 'yZ'); b.rect(0, 2.8, 11, 3.4, 0, M.PAINT); b.rect(0, 0, 11, .5, 0, M.PAINT); for (const x of [0, 3.6, 7.2]) b.rect(x, .5, x + .2, 2.8, 0, M.PAINT); b.rect(10.8, .5, 11, 2.8, 0, M.PAINT); }); for (const x of [.2, 3.8, 7.4]) K(2, () => b.rect(x, .5, x + 3.4, 2.8, -.05, M.SHOP, [-2.4, .5, 2.4, 2.8])); SHOPS.push([b.m.clone(), 5.5, .8, [.85, .95, 1]]); });
    // price totem by the kerb
    b.at(mat(PUMPS[1] - 1.2, 0, -(ROAD.front - 1.0), -.5), () => { K(1, () => box(-.7, .12, -.12, .7, 5.6, .12, M.PAINT, 'y')); K(4, () => b.rect(-.62, 4.5, .62, 5.45, .125, M.PAINT)); K(5, () => { const n = 9, c = [0, 4.72]; for (let i = 0; i < n; i++) { const p = (j, r) => { const a = PI * (.04 + .92 * j / n); return [c[0] + Math.cos(a) * .40 * r, c[1] + Math.sin(a) * .62 * r, .135]; }; b.tri([c[0], c[1] - .10, .135], p(i, 1), p(i + 1, 1), [0, 0, 1], null, null, null, M.PAINT); } }); for (let i = 0; i < 3; i++) sign(26 + i, -.62, 3.7 - i * .62, .62, 4.12 - i * .62, .13); }); });
  b.at(mat(8, 0, -(ROAD.front + 27)), () => front(28, { floors: 5, bays: 9, wall: [M.BRICK, 4], plain: true, win: [1.8, 1.6], pots: 0 }));
  north(39.5, 9, { floors: 3, fh: 3.0, bays: 3, wall: [M.BRICK, 1], trim: [M.STUCCO, 0], bands: true, gable: 1, win: [1.2, 1.75], shops: [S(undefined, { paint: 9 })], pots: [8.5] });
  north(48.5, 9, { floors: 3, fh: 3.0, bays: 3, wall: [M.BRICK, 1], trim: [M.STUCCO, 0], bands: true, gable: 1, win: [1.2, 1.75], shops: [S(undefined, { paint: 0 })], pots: [8.5] });
  north(57.5, 7, { floors: 3, bays: 2, wall: [M.BRICK, 0], trim: [M.STUCCO, 1], bands: true, win: [1.3, 1.8], shops: [S(undefined, { paint: 3, dim: 1, k: 3 })] });
  north(64.5, 6.5, { floors: 3, bays: 2, wall: [M.BRICK, 2], trim: [M.STUCCO, 1], win: [1.3, 1.8], shops: [S(undefined, { paint: 6, sh: 4 })] });
  north(71, 34, { floors: 4, fh: 2.9, bays: 15, wall: [M.BRICK, 1], trim: [M.STUCCO, 4], plain: true, bands: true, win: [1.5, 1.5], pots: 0, door: 3 });
  north(105, 14, { floors: 2, bays: 5, wall: [M.BRICK, 0], trim: [M.STUCCO, 0], arch: true, gable: 2, door: 4 });
  north(119, 22, { floors: 3, bays: 8, wall: [M.STUCCO, 0], shops: [S(22, { paint: 1 }), S(20, { paint: 0 }), S(21, { paint: 3 })] }); north(141, 26, { floors: 3, bays: 8, wall: [M.BRICK, 1], shops: [S(), S(17, { paint: 3 }), S(undefined, { paint: 3 })] });

  // ══ FIELDGATE STREET ══ its south side, west to east (local x runs the other way, so shops are listed east to west)
  south(-56, 15, { floors: 2, fh: 3.0, bays: 5, wall: [M.BRICK, 3], trim: [M.PAINT, 1], plain: true, attic: true, win: [1.0, 1.7], gf: 3.4, shops: [S(30, { paint: 2 }), S(undefined, { paint: 2, dim: 1, k: 5 })] });        // the old foundry's Georgian front
  south(-41, 19, { floors: 3, fh: 2.9, bays: 7, wall: [M.BRICK, 5], plain: true, win: [1.7, 1.45], pots: 0, shops: [S(undefined, { paint: 0 }), S(25, { paint: 3, dim: 1, k: 3 })] });
  south(-22, 12, { floors: 2, bays: 4, wall: [M.BRICK, 5], shops: [S(undefined, { paint: 0 }), S(undefined, { paint: 0 })], arch: true });
  south(-10, 10, { floors: 3, bays: 4, wall: [M.BRICK, 0], shops: [S(undefined, { paint: 4 }), S(undefined, { paint: 2 })] });
  south(0, 22, { floors: 3, fh: 2.9, bays: 8, wall: [M.BRICK, 1], plain: true, win: [1.7, 1.45], pots: 0, shops: [S(undefined, { paint: 6 }), S(29, { lit: .55, k: 1, paint: 6, c: [1, .55, .30] }), S(undefined, { paint: 0, dim: 1, k: 5 })] });
  south(22, 12, { floors: 2, bays: 4, wall: [M.BRICK, 2], shops: [S(undefined, { paint: 0 }), S(undefined, { paint: 6 })], mansard: true });
  south(34, 11, { floors: 3, bays: 4, wall: [M.BRICK, 1], arch: true, bands: true, shops: [S(undefined, { paint: 2 }), S(undefined, { paint: 1, dim: 1, k: 3 })] });
  for (let i = 0; i < 8; i++) south(45 + i * 9, 9, { floors: 2 + (i * 7 % 3 === 0), bays: 3, wall: [M.BRICK, [0, 1, 3, 2][i % 4]], door: 2 + i % 3, mansard: i % 3 === 1 });
  // Tower House: six floors of red brick and very small windows
  b.at(mat(62, 0, -FIELD.kerb - 3, 0), () => { }); b.at(mat(62, 0, -20, -PI / 2), () => front(46, { floors: 5, fh: 2.75, gf: 3.4, bays: 17, wall: [M.BRICK, 1], trim: [M.BRICK, 2], win: [.62, 1.25], bands: true, gable: 3, deep: 40, pots: 0 }));
  b.at(mat(62, 0, 28), () => { K(1, () => b.lathe([[2.2, 0], [2.2, 19.5], [2.2, 19.5], [2.5, 19.7], [2.5, 20.2]], 12, M.BRICK)); K(2, () => b.lathe([[2.55, 20.2], [1.9, 21.6], [.7, 23.6], [.06, 25.6], [.001, 25.7]], 12, M.PAINT)); });
  // the yard beside the hall: a blue hoarding round a site where nothing is happening
  K(8, () => { for (let i = 0; i < 12; i++) { const z = 22 - i * 2.5; box(50, .12, z - 2.44, 50.05, 2.5, z, M.PAINT, 'y'); } for (let i = 0; i < 5; i++) box(50 + i * 2.5, .12, 22, 50 + i * 2.5 + 2.44, 2.5, 22.05, M.PAINT, 'y'); });
  K(4, () => { for (const [x, z] of [[53, 14], [55.5, 4]]) box(x, .12, z, x + 2.4, 2.7, z + 6, M.PAINT, 'y'); });

  // ══ THE PARK ══ to the west, where the old church of St Mary stood: planes, a path, and the Martyrs' Monument
  fine(3, () => { flat(-150, -44, -57, 26, .10, M.GRASS); }); fine(1.6, () => { flat(-112, -3.4, -57, -.6, .115, M.PAVING); flat(-82, -26, -79.2, 26, .118, M.PAVING); });
  K(3, () => { for (const [z0, z1] of [[-26, -1], [5, 44]]) { box(-57.2, .1, z0, -56.8, .85, z1, M.BRICK, 'y'); } }); K(0, () => { for (let z = -25.8; z < 44; z += .55) if (z < -1.1 || z > 5.1) box(-57.015, .85, z - .012, -56.985, 1.75, z + .012, M.PAINT, 'y'); for (const [z0, z1] of [[-26, -1], [5, 44]]) box(-57.02, 1.55, z0, -56.98, 1.59, z1, M.PAINT); });
  b.at(mat(-88, .12, 12, PI / 2), () => fine(.8, () => { K(4, () => { box(-7, 0, -2.4, 7, .35, 3.4, M.STUCCO, 'y'); box(-6, .35, -2, 6, .70, 2.2, M.STUCCO, 'y'); });
    const arch = (x, w, h, lean) => { for (const e of [-1, 1]) box(x + e * w / 2 - .14, .7, -.2, x + e * w / 2 + .14, h, .2, M.WHITE, 'y'); if (lean) { b.quad([x - w / 2 - .14, h, .2], [x + w / 2 + .14, h, .2], [x + w / 2 + .14, h + 1.5, 1.5], [x - w / 2 - .14, h + 1.5, 1.5], [0, -.6, .8], null, M.WHITE); b.quad([x - w / 2 - .14, h, -.2], [x + w / 2 + .14, h, -.2], [x + w / 2 + .14, h + 1.65, 1.35], [x - w / 2 - .14, h + 1.65, 1.35], [0, .6, -.8], null, M.WHITE); } else box(x - w / 2 - .14, h - .28, -.2, x + w / 2 + .14, h, .2, M.WHITE); for (let i = 1; i < 4; i++) box(x - w / 2 + w * i / 4 - .025, .7, -.03, x - w / 2 + w * i / 4 + .025, h - .1, .03, M.WHITE, 'y'); };
    arch(0, 2.3, 4.6, true); for (const e of [-1, 1]) { arch(e * 2.7, 1.5, 4.2, false); arch(e * 4.8, 1.3, 3.3, false); } K(4, () => { const n = 24, R = 1.55; for (let i = 0; i < n; i++) { const a = i / n * 2 * PI, d = (i + 1) / n * 2 * PI; b.tri([0, 3.6, -.9], [Math.cos(a) * R, 3.6 + Math.sin(a) * R, -.9], [Math.cos(d) * R, 3.6 + Math.sin(d) * R, -.9], [0, 0, 1], null, null, null, M.PAINT); } }); }));

  // ══ TREES ══ London planes in December: bare, a few leaves hanging on
  const tree = (u, v, h, depth = 5) => { on(u, .1, -v, rnd() * 6, () => fine(9, () => { const grow = (p, d, len, r, k) => { const q = p.clone().addScaledVector(d, len); K(0, () => rod(p.toArray(), q.toArray(), r, k > 3 ? 7 : k > 1 ? 5 : 3, M.BARK, r * .72)); if (!k) { if (rnd() < .5) { const s = .05 + rnd() * .04; const o = [rr(-.1, .1), -s, rr(-.1, .1)]; K(rnd() < .5 ? 0 : 1, () => { const c = q.toArray(), n = [rr(-1, 1), .4, rr(-1, 1)]; b.tri(c, [c[0] + s, c[1] + o[1], c[2] + o[0]], [c[0] - s, c[1] + o[1], c[2] + o[2]], n, null, null, null, M.LEAF); b.tri(c, [c[0] + s, c[1] + o[1], c[2] + o[0]], [c[0] - s, c[1] + o[1], c[2] + o[2]], n.map(t => -t), null, null, null, M.LEAF); }); } return; }
        const m = k === depth ? 3 : rnd() < .35 ? 3 : 2, t0 = rnd() * 6.28; for (let i = 0; i < m; i++) { const a = t0 + i / m * 6.28 + rr(-.4, .4), sp = rr(.35, .75), n = new V3(Math.cos(a) * sp, 0, Math.sin(a) * sp).add(d).add(new V3(0, .12, 0)).normalize(); grow(q, n, len * rr(.62, .84), r * (m === 3 ? .56 : .66), k - 1); } };
      grow(new V3(0, 0, 0), new V3(rr(-.05, .05), 1, rr(-.05, .05)).normalize(), h * .30, h * .021, depth); })); };
  for (const [u, h] of [[-52, 12], [-27, 13], [44, 11], [63, 12], [76, 12], [89, 11], [102, 12]]) tree(u, 50.6, h); for (const [u, h] of [[-44, 12], [38, 11], [70, 12]]) tree(u, 30.6, h); tree(29, 16, 11); tree(41, 4, 9, 4);
  for (const [u, v, h] of [[-64, -14, 13], [-66, 14, 14], [-78, 8, 14], [-76, -22, 13], [-96, 16, 15], [-102, -6, 14], [-92, -30, 14], [-118, 6, 14], [-112, -24, 14], [-62, -34, 12]]) tree(u, v, h, v % 4 ? 5 : 4);

  // ══ STREET FURNITURE ══
  fine(3, () => { for (const [u, v, e] of LEDS) { K(0, () => { rod([u, .1, -v], [u, 1.2, -v], .10, 8, M.PAINT, .09); rod([u, 1.2, -v], [u, LAMP_H, -v], .07, 8, M.PAINT, .045); rod([u, LAMP_H, -v], [u, LAMP_H + .25, -(v + e * 1.5)], .035, 6, M.PAINT); box(u - .14, LAMP_H + .19, -(v + e * 1.9) - .35, u + .14, LAMP_H + .28, -(v + e * 1.9) + .35, M.PAINT, 'y'); }); K(0, () => b.quad([u - .11, LAMP_H + .19, -(v + e * 1.9) - .3], [u + .11, LAMP_H + .19, -(v + e * 1.9) - .3], [u + .11, LAMP_H + .19, -(v + e * 1.9) + .3], [u - .11, LAMP_H + .19, -(v + e * 1.9) + .3], [0, -1, 0], null, M.GLOW)); }
    for (const [u, v] of [...OLD_LAMPS, ...PARK_LAMPS]) { const h = OLD_LAMPS.some(l => l[0] === u) ? 5.4 : 4.2; K(0, () => { rod([u, .1, -v], [u, h, -v], .06, 8, M.PAINT, .04); b.at(mat(u, h, -v), () => b.lathe([[.21, .28], [.12, .40], [.001, .43]], 10, M.PAINT)); }); K(1, () => b.at(mat(u, h, -v), () => b.lathe([[.06, 0], [.17, .06], [.20, .28]], 10, M.GLOW))); }
    // the bus shelter, its advert lit for no one
    b.at(mat(STOP[0], .13, -STOP[1]), () => { K(0, () => { for (const x of [-2, 0, 2]) rod([x, 0, -.6], [x, 2.4, -.6], .04, 6, M.PAINT); box(-2.3, 2.38, -.8, 2.3, 2.46, .75, M.PAINT); box(2.05, .15, -.65, 2.2, 2.2, .55, M.PAINT); }); K(4, () => box(-1.6, .55, -.52, 1.4, .62, -.25, M.PAINT)); K(2, () => { b.quad([2.045, .3, -.55], [2.045, .3, .45], [2.045, 2.05, .45], [2.045, 2.05, -.55], [-1, 0, 0], null, M.GLOW); b.quad([2.205, .3, -.55], [2.205, .3, .45], [2.205, 2.05, .45], [2.205, 2.05, -.55], [1, 0, 0], null, M.GLOW); }); });
    // two sets of lights that go on changing for an empty road (tints 8, 9, 10 are the lamps)
    for (const [u, v, ry] of [[31.5, 48.2, PI / 2], [41, 32.6, -PI / 2], [-6, 48.2, PI / 2], [-14, 32.6, -PI / 2]]) b.at(mat(u, .1, -v, ry), () => { K(0, () => { rod([0, 0, 0], [0, 3.1, 0], .055, 6, M.PAINT); box(-.19, 2.25, .05, .19, 3.35, .24, M.PAINT); }); for (let i = 0; i < 3; i++) K(8 + i, () => b.poly(Array.from({ length: 8 }, (_, j) => [Math.cos(j * PI / 4) * .115, 3.14 - i * .33 + Math.sin(j * PI / 4) * .115]), .245, M.GLOW)); });
    // litter bins, bollards, a stack of crates and black sacks put out for the morning
    for (const [u, v] of [[-20, 51.8], [8, 31.4], [49, 51.6], [-34, 31.2], [20, -30]]) b.at(mat(u, .13, -v), () => K(0, () => b.lathe([[.27, 0], [.27, .95], [.27, .95], [.30, 1.0], [.22, 1.16], [.001, 1.2]], 10, M.PAINT)));
    for (let u = -48; u < 60; u += 4.3) if (Math.abs(u - 36) > 5) b.at(mat(u, .13, -33.3), () => { K(0, () => rod([0, 0, 0], [0, .95, 0], .055, 6, M.PAINT)); K(1, () => rod([0, .72, 0], [0, .82, 0], .058, 6, M.PAINT)); });
    for (const [u, v] of [[-33.2, 52.2], [-32.6, 51.9], [-18, 52.3], [-17.3, 52.1], [52, 52.2], [66, 52.3], [-14, -37.6], [-13.4, -37.4], [26, -37.6]]) b.at(mat(u, .13, -v, rnd() * 6), () => K(0, () => fine(.6, () => b.surf((s, t) => { const a = s * 2 * PI, e = t * PI, k = 1 + .12 * Math.sin(a * 5 + t * 4); return [Math.cos(-a) * Math.sin(e) * .34 * k, .28 - Math.cos(e) * .28, Math.sin(-a) * Math.sin(e) * .30 * k]; }, 9, 6, M.PAINT, { closeU: true }))));
    // bicycles nobody came back for: two stands and a frame without its front wheel
    for (let i = 0; i < 5; i++) b.at(mat(14 + i * 1.3, .12, -21), () => K(7, () => { rod([0, 0, -.4], [0, .8, -.4], .025, 6, M.PAINT); rod([0, .8, -.4], [0, .8, .4], .025, 6, M.PAINT); rod([0, .8, .4], [0, 0, .4], .025, 6, M.PAINT); }));
    b.at(mat(16.7, .12, -21, PI / 2), () => K(4, () => { const w = (x) => { for (let i = 0; i < 14; i++) { const a = i / 14 * 2 * PI, d = (i + 1) / 14 * 2 * PI; rod([x + Math.cos(a) * .33, .33 + Math.sin(a) * .33, 0], [x + Math.cos(d) * .33, .33 + Math.sin(d) * .33, 0], .016, 4, M.PAINT); } }; w(-.5); for (const [p, q] of [[[-.5, .33, 0], [-.05, .30, 0]], [[-.05, .30, 0], [-.22, .85, 0]], [[-.22, .75, 0], [.32, .78, 0]], [[-.05, .30, 0], [.36, .70, 0]], [[-.5, .33, 0], [-.22, .75, 0]], [[.32, .9, 0], [.46, .2, 0]]]) rod(p, q, .018, 5, M.PAINT); K(0, () => box(-.34, .85, -.06, -.10, .90, .06, M.PAINT)); }));
  });

  // ══ FARTHER OFF ══ rooftops in the haze, the hospital's glass blocks up the road, the City to the west. Bearings are real; distances are drawn in
  b.L = 60; const far = (bearing, R, fn) => { const a = (65 - bearing) * PI / 180, u = Math.cos(a) * R, v = Math.sin(a) * R; b.at(mat(u, 0, -v, Math.atan2(-u, v)), fn); };
  for (let i = 0; i < 90; i++) { const B = i * 4 + rr(-1.5, 1.5), a = (65 - B) * PI / 180, R = rr(120, 190), v = Math.sin(a) * R, w = rr(12, 26), h = rr(8, 17) * (R / 150); if (Math.abs(v - 40) < 20 || Math.abs(v + 34) < 8) continue; far(B, R, () => K(i % 3, () => box(-w / 2, 0, -8, w / 2, h, 0, M.CITY, 'yz'))); }
  const block = (w, d, h, k = 3) => K(k, () => box(-w / 2, 0, -d / 2, w / 2, h, d / 2, M.CITY, 'y'));
  far(69, 215, () => { block(24, 16, 54, 4); on(27, 0, 4, 0, () => block(20, 16, 44, 4)); on(12, 0, 6, 0, () => block(12, 10, 58, 4)); });
  const C = 1.35, H = (m, km) => 260 * m / km / 1000 * C;
  far(262, 260, () => { block(15, 13, H(278, 1.15)); on(9, 0, 0, 0, () => block(8, 12, H(232, 1.15))); });                                                     // 22 Bishopsgate
  far(268.5, 262, () => { block(9, 11, H(202, 1.25)); on(3, 0, 0, 0, () => block(4, 10, H(230, 1.25))); });                                                    // Heron Tower
  far(274, 255, () => block(10, 10, H(175, 1.1))); far(278, 262, () => block(12, 9, H(140, 1.2)));
  far(256.5, 256, () => K(5, () => b.lathe([0, .1, .25, .4, .55, .7, .82, .91, .97, 1].map(t => [7.4 * [.86, .94, 1, 1, .95, .84, .67, .46, .24, .001][[0, .1, .25, .4, .55, .7, .82, .91, .97, 1].indexOf(t)], t * H(180, 1.08)]), 20, M.CITY)));    // the Gherkin
  far(259.4, 270, () => K(3, () => { const h = H(225, 1.25), w = 6.5; b.quad([-w, 0, 9], [w, 0, 9], [w, h, -5], [-w, h, -5], [0, .2, 1], null, M.CITY); for (const e of [-1, 1]) b.tri([e * w, 0, 9], [e * w, h, -5], [e * w, 0, -5], [e, 0, 0], null, null, null, M.CITY); }));     // the Cheesegrater
  far(251, 262, () => K(3, () => { const h = H(190, 1.2); b.quad([-6, 0, 5], [6, 0, 5], [6, h, 0], [-1, h * .8, 0], [0, 0, 1], null, M.CITY); b.quad([-6, 0, -5], [-6, 0, 5], [-1, h * .8, 0], [6, h, -2], [-1, 0, 0], null, M.CITY); }));               // the Scalpel
  far(243, 268, () => K(3, () => { const h = H(160, 1.42) * 1.15; b.surf((u, v) => { const t = -u * 2 * PI, s = 5.6 + 2.6 * v ** 1.6, sq = (c) => Math.sign(c) * Math.abs(c) ** .5; return [sq(Math.cos(t)) * s, v * h + (v > .99 ? Math.cos(u * 4 * PI) * .8 : 0), sq(Math.sin(t)) * 5]; }, 24, 8, M.CITY, { closeU: true }); }));                 // the Walkie-Talkie
  far(225, 275, () => K(3, () => b.lathe([[7.4, 0], [.5, H(310, 2.05) * 1.1]], 4, M.CITY, { flat: true }))); for (const [B, w, h] of [[247, 9, 26], [238, 12, 20], [233, 10, 24], [254, 8, 28], [265.5, 7, 34], [271, 8, 28], [281, 13, 24], [230, 12, 17]]) far(B, 268, () => block(w, 9, h));
  return model = b;
}

// ── Light ── only what is still on
export const LAMPS = () => { if (!model) buildWhitechapel(); return [
  ...LEDS.map(([u, v, e]) => [u, LAMP_H - .1, -(v + e * 1.9), .15, 44, 37, 27.5]), ...OLD_LAMPS.map(([u, v]) => [u, 5.3, -v, .15, 26, 11.6, 3.2]), ...PARK_LAMPS.map(([u, v]) => [u, 4.1, -v, .15, 20, 9.4, 2.9]),
  ...SHOPS.flatMap(([m, x, k, c]) => [-1.3, 1.3].map(d => { const p = new V3(x + d, 1.9, .55).applyMatrix4(m); return [p.x, p.y, p.z, .3, ...c.map(q => q * 6.5 * k)]; })),
  ...[[17, -57.5], [17, -63], [22.5, -57.5], [28, -57.5]].map(([x, z]) => [x, 4.4, z, .4, 21, 20, 17]), [STOP[0] + 1.6, 1.4, -STOP[1], .3, 2.2, 2.7, 3], [STOP[0] + 2.7, 1.4, -STOP[1], .3, 2.2, 2.7, 3],
  [-84.5, .5, 9, .2, 7, 7, 6.6], [-84.5, .5, 15, .2, 7, 7, 6.6],
]; };
const albedo = (m, t) => { const i = t >> 4, of = (k) => PAL[k][i % PAL[k].length]; switch (m) { case M.BRICK: return of('BRICK'); case M.STUCCO: return of('STUCCO'); case M.PAINT: return of('PAINT'); case M.WINDOW: case M.SHOP: return [.03, .03, .035]; case M.SIGN: return [.2, .2, .2]; case M.ASPHALT: return [.045, .045, .048]; case M.PAVING: return [.17, .16, .15]; case M.BARK: return [.16, .14, .11]; case M.LEAF: return [.20, .11, .035]; case M.SHUTTER: return [.22, .22, .23]; case M.GLOW: return [.5, .5, .5]; case M.CYCLE: return [.03, .07, .13]; case M.GRASS: return [.045, .065, .025]; case M.SLATE: return [.07, .07, .08]; case M.WHITE: return [.66, .65, .62]; } return [.1, .1, .1]; };
buildWhitechapel();
export const spec = { build: () => model, floors: [[-1, -1, 1, 1, 0]], lamps: LAMPS(), albedo, far: (x, z) => x * x + z * z > 1e4, clear: (m) => m === M.GLOW, cap: 6.4, vk: 1 };
