// ══ THE HALL ══
// A quiet octagonal gallery: one plaster wall behind each of the eight exhibits, each with a
// single deep-stepped portal and a backlit star lattice; the long walls carry shallow blind arches
// either side. Ornament is carved, tone on tone — no applied colour or metal. Everything is merged
// into one mesh (one draw call) and drawn a second time, mirrored, for the floor reflection.
//
// Wall distances are set by the camera, which trails the player by 4.6 units and must never pass
// through a wall: the player clamps at ±15 per axis, so ±19.6 on axis and 25.8 on the diagonal.
import { bakePattern, makeFloorMaterial, makeHallMaterial } from './shading.js';
import { Merger, mat4, archBand, archWall, archRise, spandrel, lathe } from './geometry.js';
const THREE = window.THREE;

export const WALL_AXIS = 21.5, WALL_DIAG = 26.2, HALL_H = 13;
const CORNER = WALL_DIAG * Math.SQRT2 - WALL_AXIS;         // where axis and diagonal walls meet
const AXIS_LEN = CORNER * 2, DIAG_LEN = (WALL_AXIS - CORNER) * Math.SQRT2;
const WALL_H = 8.4;
const WARM = [1.0, 0.77, 0.54];
const PLASTER = 0, BRONZE = 1, LATTICE = 2, LAMP = 3, FRIEZE = 4;
const FLOOR_CELL = 1.7;
// Doorways out of the hall (app/mosques/door.js): the bay beside the +Z portal. x/z = centre of the opening on the wall plane.
export const DOORS = [{ wall: 0, bay: 1, x: -AXIS_LEN / 5, z: WALL_AXIS, half: 1.71, height: 3.4 + archRise(2.2, 1.2) },
  { wall: 0, bay: -1, x: AXIS_LEN / 5, z: WALL_AXIS, half: 1.71, height: 3.4 + archRise(2.2, 1.2) }];

const sat = (hex) => {                                     // piece colour → a breath of it in warm light
  const c = new THREE.Color(hex);
  return mix(WARM, [c.r, c.g, c.b], 0.42);
};
const mul = (c, k) => c.map(v => v * k);
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

export function buildHall({ scene, mirror, renderer, isMobile, aniso, stations }) {
  bakePattern(renderer, isMobile ? 512 : 1024, aniso);
  const seg = isMobile ? 7 : 12;
  const m = new Merger({ aLamp: 3, aGlow: 3, aKind: 1 });
  const fine = new Merger({ aLamp: 3, aGlow: 3, aKind: 1 });   // cornice cells: too high + small to be worth reflecting
  const lampPts = [];

  // ── One bay ── built facing +Z in wall-local space (z = 0 is the wall plane), then placed.
  // `glow` null = a shallow blind arch; otherwise an open portal with a lit lattice behind.
  function bay(M, w, a, s, c, glow, door = false) {
    const at = (x, y, z) => { const v = new THREE.Vector3(x, y, z).applyMatrix4(M); return [v.x, v.y, v.z]; };
    const put = (geo, x, y, z, kind, lamp, g, uvS) =>
      m.add(geo, M.clone().multiply(mat4(x, y, z)), { aLamp: lamp, aGlow: g, aKind: kind }, uvS);
    const front = at(0, 0.6, 3.4), wash = mul(WARM, glow ? 1.0 : 0.85), top = s + archRise(a, c);
    put(archWall(w, WALL_H, a, s, c, 0.3, seg), 0, 0, 0, PLASTER, front, wash);
    const pier = w / 2 - a;                                 // stepped skirting on the piers either side
    for (const e of [-1, 1]) {
      put(new THREE.BoxGeometry(pier, 0.30, 0.09), e * (a + pier / 2), 0.15, 0.02, PLASTER, front, wash);
      put(new THREE.BoxGeometry(pier, 0.05, 0.05), e * (a + pier / 2), 0.325, 0.02, PLASTER, front, wash);
    }
    if (!glow) {
      put(archBand(a + 0.02, a - 0.16, s, c, 0.3, 0.03, seg), 0, 0, -0.12, PLASTER, front, wash);
      put(new THREE.PlaneGeometry(a * 2, top), 0, top / 2, -0.30, PLASTER, front, mul(wash, 0.8));
      return;
    }
    // Alfiz: a fine double fillet squares off the portal, its spandrels carved with the same star lattice.
    const fw = a * 2 + 0.95, fh = top + 0.62, up = at(0, 3.6, 3.6), carve = mul(WARM, 1.2);
    put(spandrel(fw, fh, a + 0.10, s, c, seg), 0, 0, 0.012, FRIEZE, up, carve, [1 / 0.72, 1 / 0.72]);
    for (const [o, t, z] of [[0, 0.075, 0.075], [0.15, 0.03, 0.04]]) {
      for (const e of [-1, 1]) put(new THREE.BoxGeometry(t, fh + o, z), e * (fw / 2 + o), (fh + o) / 2, z / 2, PLASTER, up, carve);
      put(new THREE.BoxGeometry(fw + o * 2 + t, t, z), 0, fh + o, z / 2, PLASTER, up, carve);
    }
    const inside = at(0, 0.8, -0.9), gIn = mul(glow, 0.85), N = isMobile || door ? 3 : 5, step = a * 0.075;
    for (let i = 0; i < N; i++) {                           // fine receding orders
      const o = a - step * i;
      put(archBand(o + 0.02, o - step, s, c, 0.34, 0.03, seg), 0, 0, -0.10 - i * (door ? 0.42 : 0.24), PLASTER, i ? inside : front, i ? gIn : wash);
    }
    if (door) { put(new THREE.BoxGeometry(a * 2, 0.05, 1.5), 0, 0.026, -0.75, PLASTER, inside, gIn); return; }   // wholly above y = 0, or it z-fights its own reflection
    // (an open door stops here: door.js hangs the view behind)
    const lw = (a - step * N) * 2 + 0.1, lh = top + 0.1, cell = 0.62;
    put(new THREE.PlaneGeometry(lw, lh), 0, lh / 2, -1.38, LATTICE, inside, glow, [lw / cell, lh / cell]);
    put(new THREE.BoxGeometry(lw + 0.3, 0.16, 0.5), 0, 0.08, -1.15, PLASTER, inside, gIn);
  }

  // ── Wall head ── a carved star band, a small muqarnas cornice, then plain wall to the ceiling
  const wallHead = (M, len) => {
    const L = new THREE.Vector3(0, 4.6, 6.0).applyMatrix4(M);
    const v = (kind, k = 1) => ({ aLamp: [L.x, L.y, L.z], aGlow: mul(WARM, k), aKind: kind });
    const at = (x, y, z) => M.clone().multiply(mat4(x, y, z));
    m.add(new THREE.PlaneGeometry(len, 0.72), at(0, WALL_H + 0.36, -0.03), v(FRIEZE, 2.6), [len / 0.72, 1]);
    m.add(new THREE.BoxGeometry(len, 0.06, 0.12), at(0, WALL_H + 0.75, 0), v(PLASTER, 2.0));
    if (!isMobile) {
      const cw = 0.46, n = Math.floor(len / cw), x0 = -(n - 1) * cw / 2;
      for (let row = 0; row < 3; row++) for (let i = 0; i < n - (row % 2); i++)
        fine.add(archBand(cw / 2, cw / 2 - 0.06, 0.05, 0.14, 0.17, 0, 3),
          at(x0 + (i + (row % 2) * 0.5) * cw, WALL_H + 0.78 + row * 0.34, 0.12 + row * 0.15), v(PLASTER, 2.4));
    }
    m.add(new THREE.PlaneGeometry(len, 1.2), at(0, WALL_H + 1.35, 0), v(PLASTER, 0.6));   // the wall behind the cornice, which phones don't draw
    m.add(new THREE.BoxGeometry(len + 0.4, 0.10, 0.62), at(0, WALL_H + 1.87, 0.21), v(PLASTER, 2.0));
    m.add(new THREE.PlaneGeometry(len, HALL_H - WALL_H - 1.9), at(0, (HALL_H + WALL_H + 1.9) / 2, 0), v(PLASTER, 1.6));
  };

  // ── Lay out the eight walls ── wall k faces the centre from angle k·45°
  const gel = (x, z) => {                                  // colour of the exhibit in front of this wall
    let best = null, bd = 1e9;
    for (const s of stations.slice(1)) { const d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < bd) { bd = d; best = s; } }
    return sat(best.color);
  };
  for (let k = 0; k < 8; k++) {
    const th = k * Math.PI / 4, diag = k % 2 === 1, dist = diag ? WALL_DIAG : WALL_AXIS;
    const M = mat4(Math.sin(th) * dist, 0, Math.cos(th) * dist, th + Math.PI);
    const tint = gel(Math.sin(th) * 14, Math.cos(th) * 14);
    const on = (x) => M.clone().multiply(mat4(x, 0, 0));
    if (diag) {
      bay(M, DIAG_LEN, 2.5, 3.1, 1.3, tint);
      wallHead(M, DIAG_LEN);
    } else {
      const w = AXIS_LEN / 5;
      for (let i = -2; i <= 2; i++) i === 0 ? bay(M, w, 2.2, 3.4, 1.2, tint) : DOORS.some(d => d.wall === k && d.bay === i) ? bay(on(i * w), w, 2.2, 3.4, 1.2, [1.25, 1.08, 0.88], true) : bay(on(i * w), w, 1.7, 3.4, 0.95, null);
      wallHead(M, AXIS_LEN);
    }
  }

  // ── Ceiling ── octagonal slab, fine ribs converging on a star oculus
  const oct = new THREE.Shape([[WALL_AXIS, CORNER], [CORNER, WALL_AXIS], [-CORNER, WALL_AXIS], [-WALL_AXIS, CORNER],
    [-WALL_AXIS, -CORNER], [-CORNER, -WALL_AXIS], [CORNER, -WALL_AXIS], [WALL_AXIS, -CORNER]].map(p => new THREE.Vector2(...p)));
  const ceilV = { aLamp: [0, 6.0, 0], aGlow: mul(WARM, 2.6), aKind: PLASTER };
  m.add(new THREE.ShapeGeometry(oct), new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, HALL_H, 0), ceilV);
  for (let k = 0; k < 16; k++) {
    const th = k * Math.PI / 8, len = 20, r0 = 2.6;
    m.add(new THREE.BoxGeometry(0.16, 0.30, len), mat4(Math.sin(th) * (r0 + len / 2), HALL_H - 0.15, Math.cos(th) * (r0 + len / 2), th), ceilV);
  }
  for (const [r, h] of [[2.8, 0.5]]) for (let k = 0; k < 16; k++) {
    const th = (k + 0.5) * Math.PI / 8, w = 2 * r * Math.tan(Math.PI / 16) + 0.12;
    m.add(new THREE.BoxGeometry(w, h, 0.34), mat4(Math.sin(th) * r, HALL_H - h / 2, Math.cos(th) * r, th), ceilV);
  }
  const star = new THREE.Shape(Array.from({ length: 16 }, (_, i) => {
    const r = i % 2 ? 1.25 : 2.1, a = i * Math.PI / 8; return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r);
  }));
  m.add(new THREE.ShapeGeometry(star), new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, HALL_H - 0.05, 0), { aLamp: [0, 0, 0], aGlow: [0.9, 0.78, 0.62], aKind: LAMP });

  // ── One slim ring of light over the central court ──
  const RY = 6.2, RR = 4.2, n = 16;
  const chV = { aLamp: [0, RY - 1.2, 0], aGlow: WARM, aKind: BRONZE };
  m.add(lathe([[RR - 0.018, -0.018], [RR + 0.018, -0.018], [RR + 0.018, 0.018], [RR - 0.018, 0.018], [RR - 0.018, -0.018]], 72), mat4(0, RY, 0), chV);
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, x = Math.cos(a) * RR, z = Math.sin(a) * RR;
    m.add(new THREE.SphereGeometry(0.038, 8, 6), mat4(x, RY - 0.06, z), { aLamp: [x, RY, z], aGlow: mul(WARM, 1.7), aKind: LAMP });
    lampPts.push(x, RY - 0.06, z);
    if (i % 4 === 0) m.add(new THREE.CylinderGeometry(0.005, 0.005, HALL_H - RY, 4, 1, true), mat4(x, (HALL_H + RY) / 2, z), chV);
  }

  // ── Stations ── one low octagonal plinth under each piece
  stations.forEach((s, i) => {
    const k = i === 0 ? 1.25 : 1, g = i === 0 ? WARM : sat(s.color);
    const v = (kind, p = 0.55) => ({ aLamp: [s.x, 2.2, s.z], aGlow: mul(g, p), aKind: kind });
    const slab = (r, h, y, kind) => m.add(new THREE.CylinderGeometry(r * k, r * k + 0.02, h, 8), mat4(s.x, y + h / 2, s.z, Math.PI / 8), v(kind));
    slab(1.20, 0.09, 0, PLASTER); slab(1.12, 0.012, 0.09, PLASTER);
    for (let j = 0; j < 8; j++) {                           // khatam: two crossed squares inlaid in the top
      const th = j * Math.PI / 4, R = 0.74 * k, d = R * Math.SQRT1_2;
      m.add(new THREE.BoxGeometry(R * Math.SQRT2, 0.004, 0.011), mat4(s.x + Math.sin(th) * d, 0.104, s.z + Math.cos(th) * d, th), v(BRONZE));
    }
  });

  const geo = m.build(), mat = makeHallMaterial();
  const hall = new THREE.Mesh(geo, mat);
  hall.matrixAutoUpdate = false; hall.frustumCulled = false;
  scene.add(hall);
  const hallM = new THREE.Mesh(geo, mat); hallM.frustumCulled = false;
  mirror.add(hallM);

  // ── Floor ──
  if (fine.n) {
    const cornice = new THREE.Mesh(fine.build(), mat);
    cornice.matrixAutoUpdate = false; cornice.frustumCulled = false;
    scene.add(cornice);
  }
  const floor = new THREE.Mesh(new THREE.ShapeGeometry(oct), makeFloorMaterial(FLOOR_CELL, WALL_AXIS, WALL_DIAG));
  floor.rotation.x = -Math.PI / 2;
  floor.renderOrder = -1;                                  // first of the transparents: over the mirror, under everything else
  scene.add(floor);

  // ── Lamp glow ── one Points cloud for every lamp in the room (plus its reflection)
  const gcv = document.createElement('canvas'); gcv.width = gcv.height = 64;
  const gx = gcv.getContext('2d'), gr = gx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.12, 'rgba(255,255,255,0.55)');
  gr.addColorStop(0.4, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  gx.fillStyle = gr; gx.fillRect(0, 0, 64, 64);
  const glowTex = new THREE.CanvasTexture(gcv);
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.Float32BufferAttribute(lampPts, 3));
  const lampMat = new THREE.PointsMaterial({ map: glowTex, size: 0.55, color: 0xffd9a8, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const lamps = new THREE.Points(pg, lampMat); lamps.frustumCulled = false;
  scene.add(lamps);
  const lampsM = new THREE.Points(pg, lampMat); lampsM.frustumCulled = false; lampsM.renderOrder = -2;
  mirror.add(lampsM);

  return { hall, floor, lampMat, glowTex, tris: geo.index.count / 3 };
}
