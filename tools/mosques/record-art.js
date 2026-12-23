// ══ SLEEVES ══ (dev-only, runs in records.html) — every sleeve in the shop: coloured card in one, two or three flat tones, no artwork of our own on any of them.
// The real covers (photographs supplied for the shop, squared up in covers/) are drawn as they are.
// What tells them apart is the colours and the stock it is made of (cloth, leatherette, laid paper, board), and how it has worn. Titles
// are only printed where they are useful: the spine, a typed slip on the back, the disc's label. Invented names throughout.
const PI = Math.PI, TAU = PI * 2, rng = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
export const FONTS = ['Bebas Neue', 'Abril Fatface', 'Josefin Sans', 'Space Mono', 'Rozha One', 'Special Elite'];

// ── Drawing helpers, all in a 1000-unit square ──
const kit = (x) => { const o = {
  fill: (c, a = 0, b = 0, w = 1000, h = 1000) => { x.fillStyle = c; x.fillRect(a, b, w, h); },
  circ: (X, Y, r, c) => { x.fillStyle = c; x.beginPath(); x.arc(X, Y, r, 0, TAU); x.fill(); },
  ring: (X, Y, r, w, c) => { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.arc(X, Y, r, 0, TAU); x.stroke(); },
  text: (s, X, Y, size, font, c, { al = 'left', w = 0, tr = 0, wt = '', stroke = null, sw = 0, rtl = false } = {}) => { x.save(); x.direction = rtl ? 'rtl' : 'ltr'; x.font = `${wt} ${size}px "${font.replace(/"/g, '')}"`; x.letterSpacing = tr + 'px'; x.textAlign = al; x.textBaseline = 'alphabetic'; const m = x.measureText(s).width; x.translate(X, Y); if (w && m > w) x.scale(w / m, 1); if (stroke) { x.strokeStyle = stroke; x.lineWidth = sw; x.lineJoin = 'round'; x.strokeText(s, 0, 0); } if (c) { x.fillStyle = c; x.fillText(s, 0, 0); } x.restore(); },
  para: (s, X, Y, size, lh, w, font, c, al = 'left', wt = '') => { x.save(); x.font = `${wt} ${size}px "${font.replace(/"/g, '')}"`; x.textAlign = al; x.fillStyle = c; let l = '', y = Y; for (const q of s.split(' ')) { const t = l ? l + ' ' + q : q; if (x.measureText(t).width > w && l) { x.fillText(l, X, y); y += lh; l = q; } else l = t; } x.fillText(l, X, y); x.restore(); return y + lh; },
}; return o; };

// ── The card ── a height field for the stock, lit from the top left, then wear: rubbed edges, the ring the disc leaves, a softened corner
const hash = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const noise = (x, y, s) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), a = hash(i, j, s), b = hash(i + 1, j, s), c = hash(i, j + 1, s), d = hash(i + 1, j + 1, s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
const fbm = (x, y, s) => noise(x, y, s) * .5 + noise(x * 2.1, y * 2.1, s + 1) * .3 + noise(x * 4.3, y * 4.3, s + 2) * .2, step = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const STOCK = {   // height at (x, y) in thousandths of the sleeve
  cloth: (x, y, s) => { const p = 5.2, i = Math.floor(x / p), j = Math.floor(y / p), u = Math.sin((x / p % 1) * PI), v = Math.sin((y / p % 1) * PI); return ((i + j) % 2 ? u * (.55 + .45 * v) : v * (.55 + .45 * u)) * (.75 + .5 * noise(i * .9, y * .012, s)) * (.75 + .5 * noise(x * .012, j * .9, s + 9)); },
  leather: (x, y, s) => { let a = 9, b = 9; const q = 11, X = x / q, Y = y / q, I = Math.floor(X), J = Math.floor(Y); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const dx = I + i + hash(I + i, J + j, s) - X, dy = J + j + hash(I + i, J + j, s + 5) - Y, d = dx * dx + dy * dy; if (d < a) { b = a; a = d; } else if (d < b) b = d; } return step(0, .32, Math.sqrt(b) - Math.sqrt(a)) * .95; },
  laid: (x, y, s) => .5 + .34 * Math.sin(y * TAU / 6.4 + noise(x * .02, y * .02, s) * 1.2) + .30 * (fbm(x * .12, y * .5, s) - .5),
  board: (x, y, s) => .9 * fbm(x * .30, y * .11, s) + .35 * noise(x * .9, y * .9, s + 4),
};
const KINDS = ['cloth', 'leather', 'laid', 'board'], rgb = (h) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
// Where each tone goes: (u, v) in thousandths → tone 0, 1 or 2
const BLOCKS = {
  plain: () => 0, foot: (u, v) => v > 690 ? 1 : 0, band: (u, v) => v > 560 && v < 760 ? 1 : 0, split: (u, v) => v > 500 ? 1 : 0, side: (u) => u < 250 ? 1 : 0, slant: (u, v) => u + v > 1130 ? 1 : 0, frame: (u, v) => Math.min(u, v, 1000 - u, 1000 - v) < 72 ? 1 : 0,
  thirds: (u, v) => v > 667 ? 2 : v > 333 ? 1 : 0, stripes: (u, v) => v > 700 && v < 780 ? 1 : v > 806 && v < 846 ? 2 : 0, corner: (u, v) => u + v > 1380 ? 2 : u + v > 1130 ? 1 : 0, sideband: (u, v) => u < 180 ? 1 : v > 760 ? 2 : 0, horizon: (u, v) => v > 640 ? 1 : v > 596 ? 2 : 0,
};
export function card(x, S, tones, block, kind, seed) {
  const X0 = Math.round(x.getTransform().e), Y0 = Math.round(x.getTransform().f), im = x.createImageData(S, S), D = im.data, T = tones.map(rgb), B = BLOCKS[block], H = STOCK[KINDS[kind]], q = 1000 / S, e = Math.max(q, 1.3), core = [206, 190, 160], cx = seed % 2 ? 0 : 1000, cy = seed % 3 ? 1000 : 0, depth = [.30, .26, .16, .15][kind];
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const u = (i + .5) * q, v = (j + .5) * q, h = H(u, v, seed), l = H(u - e, v - e, seed), big = fbm(u * .004, v * .004, seed + 20), fine = fbm(u * .05, v * .05, seed + 30), ed = Math.min(u, v, 1000 - u, 1000 - v), r = Math.hypot(u - 500, v - 500), wob = 1.6 * (fine - .5), C = T[B(u + wob, v + wob)];
    let k = 1 + (h - l) * depth * 1.5 + (h - .6) * depth * .55 + (big - .5) * .22 + (fine - .5) * .07;
    const ring = Math.exp(-(((r - 462) / 7) ** 2)) * step(.42, .66, fbm(u * .008, v * .008, seed + 40)); k += Math.exp(-(((r - 455) / 9) ** 2)) * -.05 + ring * .06;   // the disc pressing through
    const cd = Math.abs((u - cx) * (cx ? -1 : 1) + (v - cy) * (cy ? -1 : 1) - 118 - 14 * noise(u * .02, v * .02, seed)), crease = Math.exp(-cd * cd / 5) * step(.35, .6, noise(u * .03, v * .03, seed + 6)) * (seed % 4 === 0 ? 1 : 0), corner = Math.hypot(Math.max(0, 34 - Math.min(u, 1000 - u)), Math.max(0, 34 - Math.min(v, 1000 - v))) / 34;
    const w = Math.min(1,   .75 * step(10, 1, ed + 15 * (fine - .45)) + .8 * step(.80, 1.25, corner + .7 * (fine - .5)) + ring * .30 + crease * .7 + .35 * step(.76, .90, fbm(u * .016, v * .016, seed + 50)) * step(.5, .75, h)), n = (j * S + i) * 4;
    for (let c = 0; c < 3; c++) { const a = C[c] + (150 - C[c]) * .06 + (c === 2 ? -5 : 2) * (big - .3), t = a * k; D[n + c] = t + (core[c] * (.9 + .16 * (h - .5)) - t) * w; } D[n + 3] = 255; }
  x.putImageData(im, X0, Y0);
}
const kindOf = (r) => ({ telephone: 0, baraat: 1, aanch: 0, lantern: 1, telegraph: 3, pelikat: 2, bulan: 0, fivefoot: 3, ferry: 2, drain: 3, rickshaw: 1, dhow: 0, ceiling: 2, boatman: 3 })[r.id] ?? 3, seedOf = (r) => (r.year || 1970) * 3 + r.title.length;
const TONES = { telephone: ['foot', '#1d4f8f', '#e2b04a'], baraat: ['stripes', '#2a0f4a', '#d8437f', '#eaa53a'], aanch: ['frame', '#3b2618', '#a8703a'], lantern: ['side', '#0e4a3c', '#d9b25c'], telegraph: ['thirds', '#d9561e', '#e9a43a', '#24616b'], pelikat: ['split', '#e8b81e', '#1f7a78'], bulan: ['horizon', '#1b3350', '#6f93a8', '#e8ddc0'],
  fivefoot: ['sideband', '#14191e', '#4f9cbf', '#e6dfcd'], ferry: ['band', '#17324a', '#dfa945'], drain: ['thirds', '#1f5b2d', '#e6bf2c', '#b5322a'], rickshaw: ['slant', '#c9356e', '#f0b7a4'], dhow: ['horizon', '#a8763a', '#1f5560', '#ecd9ac'], ceiling: ['stripes', '#e9e4d6', '#d0452b', '#2b2a28'], boatman: ['corner', '#7a2a1c', '#d79a4e', '#ead6a8'] };
const sleeve = (x, S, r, seed) => { const [b, ...t] = TONES[r.id]; card(x, S, t, b, kindOf(r), seed); };
export const REAL = {}; const photo = (x, S, id) => { x.imageSmoothingQuality = 'high'; x.drawImage(REAL[id], 0, 0, S, S); };
export const front = (x, S, r) => r.real ? photo(x, S, r.id) : sleeve(x, S, r, seedOf(r)), hung = photo;
// The back: the same card with a typed slip pasted on, a little crooked
export function back(x, S, r) {
  card(x, S, [r.spine[0]], 'plain', kindOf(r), seedOf(r) + 1); x.save(); x.scale(S / 1000, S / 1000); const k = kit(x), ink = '#2a2622', T = 'Special Elite'; x.translate(500, 480); x.rotate((r.title.length % 5 - 2) * .004); x.translate(-300, -270);
  x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 10; x.shadowOffsetY = 3; k.fill('#e6dcc3', 0, 0, 600, 540); x.shadowColor = 'transparent'; const q = rng(seedOf(r)); for (let i = 0; i < 1400; i++) k.fill(`rgba(120,95,60,${q() * .10})`, q() * 596, q() * 538, 1 + q() * 3, 1);
  k.text(r.title, 40, 76, 44, T, ink, { w: 520 }); k.text(r.artist, 40, 116, 26, T, ink, { w: 520 }); k.text([r.style, r.year].filter(Boolean).join(', '), 40, 150, 22, T, '#6a6052'); k.text(r.cat, 560, 150, 22, T, '#6a6052', { al: 'right' }); k.fill('rgba(42,38,34,.5)', 40, 170, 520, 1.6);
  if (r.real) { k.para('Shop copy. For looking at, not for playing. Please hold it by the edges and put it back where it was.', 40, 236, 26, 38, 520, T, ink); x.restore(); return; }
  r.tracks.forEach((t, i) => { const y = 214 + i * 38 + (i > 1 ? 22 : 0); k.text(`${i < 2 ? 'A' : 'B'}${i % 2 + 1}`, 40, y, 24, T, '#6a6052'); k.text(t, 92, y, 26, T, ink, { w: 460 }); }); k.para(r.line, 40, 424, 23, 32, 520, T, ink); x.restore();
}
// The disc's label: one flat paper colour, printed in one ink
export function label(x, S, r, side) { x.save(); x.scale(S / 1000, S / 1000); x.beginPath(); x.rect(0, 0, 1000, 1000); x.clip(); const k = kit(x), [P, I] = r.label, q = rng(seedOf(r) + side), J = 'Josefin Sans'; k.fill(P); for (let i = 0; i < 5000; i++) k.fill(`rgba(${q() < .5 ? '255,255,255' : '0,0,0'},${q() * .05})`, q() * 1000, q() * 1000, 2 + q() * 5, 2);
  k.ring(500, 500, 168, 2, 'rgba(0,0,0,.14)'); k.text(r.imprint, 500, 280, 104, 'Rozha One', I, { al: 'center', w: 560 }); k.text(r.cat, 150, 512, 38, J, I, { wt: '700', w: 200 }); k.text(side ? 'SIDE 2' : 'SIDE 1', 850, 500, 40, J, I, { al: 'right', wt: '700' }); k.text('33⅓', 850, 544, 34, J, I, { al: 'right', wt: '600' });
  k.text(r.title, 500, 740, 52, J, I, { al: 'center', wt: '700', w: 660 }); k.text(r.artist, 500, 790, 34, J, I, { al: 'center', wt: '600', w: 560 }); r.tracks.slice(side * 2, side * 2 + 2).forEach((t, i) => k.text(t, 500, 840 + i * 38, 30, J, I, { al: 'center', wt: '600', w: 440 - i * 90 })); x.restore(); }
// What is printed on the spines of everything else on the shelves: white on black, tinted by the shader
const SHELVED = `Evening at the Jetty|Tuah Osman & His Combo;Raag for a Slow Fan|Pt. Madhav Sorle;Seven Umbrellas|The Rain Clerks;Mehfil-e-Shab|Naheed Barni;Tiffin Time|The Lunch Hour Seven;Lorong Lullabies|Seroja Quartet;Kites over the Maidan|Studio Orchestra;Pearl Divers|Saeed al-Mina;Harmonium Hours|Barkat & Brothers;Slow Boat, Fast Tabla|Ustad Nizam Talpur;Neon Kopitiam|Electric Batik;Letters from Lyallpur|Shabnam Ara;Dub from the Drainpipe|Echo Wallah;Tea Estate Waltzes|Hill Station Strings;Monsoon Wedding March|Band of the Third Rain;Bougainvillea|Las Hermanas del Puerto;The Clock at Chowk|Farid Lala;Songs of the Salt Road|Anon.;Cardamom|Trio Malabar;Nine Moons|Orkes Bintang Timur;Telephone Exchange|The Operators;Qissa|Haji Sharafat Party;Railway Platform No. 6|Asha & the Porters;Sandalwood Soul|Mysore Revue;Midnight Bazaar|The Arcade Quintet;Two Annas Change|Conductor Babu;Kebaya Cha-Cha|Zul & the Pelikat Twisters;Night Watchman|Bashir Chowkidar;River Stage|Noor Majhi;Lantern Song|Children of Lane Four;Second Class Return|The Lamplight Trio;Long Player|Various`.split(';').map(s => s.split('|'));
export function titles(x, W, H) { const n = SHELVED.length, h = H / n, k = kit(x), F = ['Bebas Neue', 'Josefin Sans', 'Space Mono', 'Bebas Neue', 'Abril Fatface']; k.fill('#000'); x.fillStyle = '#000'; x.fillRect(0, 0, W, H); SHELVED.forEach(([t, a], i) => { x.save(); x.beginPath(); x.rect(0, i * h, W, h); x.clip(); x.translate(0, i * h); const f = F[i % 5], u = f === 'Bebas Neue' || i % 3 === 0, s = f === 'Bebas Neue' ? .72 : .54, swap = i % 4 === 1; k.text(u ? t.toUpperCase() : t, swap ? W * .46 : 36, h * .72, h * s, f, '#fff', { w: W * .42, tr: u ? 2 : 0, wt: '700' }); k.text(a, swap ? 36 : W * .47, h * .71, h * .50, 'Josefin Sans', '#fff', { wt: '600', w: W * .36 }); k.text(['SHM', 'BBL', 'KMB', 'NGT', 'TFN'][i * 3 % 5] + ' ' + (103 + i * 37 % 890), W - 36, h * .70, h * .44, 'Space Mono', '#fff', { al: 'right' }); x.restore(); }); }
export function spine(x, W, H, r) { x.fillStyle = r.spine[0]; x.fillRect(0, 0, W, H); const k = kit(x); k.text(r.title.toUpperCase(), 40, H * .73, H * .66, 'Bebas Neue', r.spine[1], { w: W * .40, tr: 2 }); k.text(r.artist, W * .46, H * .71, H * .54, 'Josefin Sans', r.spine[1], { wt: '700', w: W * .36 }); k.text(r.cat, W - 40, H * .71, H * .50, 'Space Mono', r.spine[1], { al: 'right' }); }

// ── Everything else on show ── fifty more, a third of them one flat colour
const COLOURS = ['#7a2a22', '#c4502e', '#d98a2b', '#e0b93f', '#e6dcc2', '#8a8f4e', '#3f6a48', '#1f4a43', '#2f7780', '#7fa6ad', '#2f5488', '#1c2c4a', '#54396b', '#a8506e', '#dba79b', '#6b4a32', '#b08a5c', '#26231f', '#8b8579', '#b9342c'];
const MIX = Object.keys(BLOCKS);
export const dressing = (x, S, n) => card(x, S, [n * 7, n * 7 + 4 + n % 5, n * 7 + 11 + n % 3].map(i => COLOURS[i % COLOURS.length]), n % 3 ? MIX[1 + n * 5 % (MIX.length - 1)] : 'plain', (n * 5 + Math.floor(n / 8)) % 4, n * 37 + 11);
