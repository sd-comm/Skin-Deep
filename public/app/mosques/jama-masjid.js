// ══ JAMA MASJID, OLD DELHI (1650–56) ══ — what this mosque adds to the engine: where you arrive, how bright it
// feels, and the moving things — the crystal chandelier under the central dome, and the kites and pigeons.
import { beadMaterial, birdMaterial } from './stone.js';
import { surf } from './jama-masjid-surfaces.js';
import { makeCarousels } from './carousels.js';
import { COURT, FAR_COURT, PRAYER_HALL } from './jama-masjid-photos.js';
const at = (f) => new URL('../../mosques/jama-masjid/' + f, import.meta.url).href;
const cell = (x, y, w, h) => [x / 4096, 1 - (y + h) / 4096, w / 4096, h / 4096];          // tools/mosques/atlas-layout.mjs
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const site = {
  id: 'jama-masjid', title: 'Jama Masjid', place: 'Old Delhi', built: '1650–1656',
  model: at('model.bin'), ornament: at('ornament.webp'), net: cell(3472, 16, 512, 512), musalla: cell(2880, 1616, 520, 1040),
  hint: 'Follow the arrows to a floating shape, then open its photos.',
  pool: { x: 0, z: 31, hx: 7.1, hz: 6.4, water: 0.40 }, shadow: { at: [0, 6, 30], r: 76, k: 0.80 },
  surf, hall: [33, 0],                                                                                // half-width and front of the roofed hall
  spawn: { x: 0, z: 70, yaw: Math.PI, pitch: 0.16 },
  exit: (x, z) => z > 80.5 && Math.abs(x) < 5,                                              // back out through the east gate
  // Eyes adapt: brighter under the vaults, and brighter still when looking away from the arcade
  exposure(p, d) { const deep = smooth(1.5, -5, p.z) * (Math.abs(p.x) < 36 ? 1 : 0), clo = Math.max(smooth(49, 51.5, Math.abs(p.x)), smooth(77, 80, p.z)) * 0.45, look = 0.5 - 0.5 * d.z; return 0.56 + deep * (1.6 + 1.7 * look) + clo; },

  async furnish(kit) {
    const { THREE, scene, owned, lite } = kit;
    // ── Chandelier ── strings of crystal draped between brass hoops, as it hangs before the mihrab
    const beads = [], brass = [], rnd = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(7), Y = 6.15, tier = (n, r0, y0, r1, y1, sag, size, step) => {
      for (let i = 0; i < n; i++) { const a = (i + 0.5 * (step > .2)) / n * 6.28318, L = Math.hypot(r1 - r0, y1 - y0) * 1.12, m = Math.ceil(L / (size * 1.75)); for (let k = 0; k <= m; k++) { const t = k / m, r = r0 + (r1 - r0) * t, y = y0 + (y1 - y0) * t - sag * 4 * t * (1 - t) * 0.5, b = r + sag * 0.55 * Math.sin(t * Math.PI); beads.push([Math.cos(a) * b, Y + y, Math.sin(a) * b, size * (0.9 + 0.2 * rnd()), rnd(), 0]); } } };
    const q = lite ? 0.45 : 1;
    tier(Math.round(150 * q), 0.16, 1.55, 1.74, 0.12, 0.42, 0.017 / Math.sqrt(q), 0); tier(Math.round(170 * q), 1.74, 0.05, 0.80, -0.62, 0.34, 0.017 / Math.sqrt(q), 0);
    tier(Math.round(90 * q), 0.80, -0.62, 0.36, -1.12, 0.22, 0.017 / Math.sqrt(q), 0); tier(Math.round(44 * q), 0.36, -1.10, 0.07, -1.42, 0.12, 0.018, 0);
    for (const [r, y, n, s] of [[1.75, 0.10, 190, 0.028], [1.75, 0.03, 190, 0.028], [0.81, -0.62, 90, 0.026], [0.81, -0.68, 90, 0.022], [0.37, -1.12, 44, 0.024]]) for (let i = 0; i < n * (lite ? .6 : 1); i++) { const a = i / (n * (lite ? .6 : 1)) * 6.28318; beads.push([Math.cos(a) * r, Y + y, Math.sin(a) * r, s, rnd(), 0]); }
    beads.push([0, Y - 1.52, 0, 0.085, 0, 0]);
    const inst = (g, list, E) => { const ig = new THREE.InstancedBufferGeometry(); ig.index = g.index; ig.attributes = { position: g.attributes.position, normal: g.attributes.normal }; const A = new Float32Array(list.length * 4), K = new Float32Array(list.length * 2); list.forEach((b, i) => { A.set(b.slice(0, 4), i * 4); K.set(b.slice(4, 6), i * 2); }); ig.setAttribute('iPos', new THREE.InstancedBufferAttribute(A, 4)); ig.setAttribute('iKind', new THREE.InstancedBufferAttribute(K, 2)); ig.instanceCount = list.length; const m = new THREE.Mesh(ig, mat); m.frustumCulled = false; m.position.set(0, 0, -16.5); m.updateMatrixWorld(); owned.push(ig); group.add(m); return m; };
    const mat = beadMaterial(new THREE.Vector3(0.62, 0.47, 0.38)), group = new THREE.Group(); owned.push(mat); scene.add(group);
    const oct = new THREE.OctahedronGeometry(1, 0); inst(oct, beads);
    const one = (g, y) => inst(g, [[0, Y + y, 0, 1, 0, 1]]);
    for (const [r, y, t] of [[1.75, 0.07, 0.022], [0.80, -0.65, 0.018], [0.36, -1.12, 0.014], [0.17, 1.55, 0.03]]) { const g = new THREE.TorusGeometry(r, t, 6, lite ? 40 : 72); g.rotateX(Math.PI / 2); one(g, y); }
    one(new THREE.CylinderGeometry(0.018, 0.018, 3.6, 6), 3.3); one(new THREE.SphereGeometry(0.13, 12, 8), 1.7);
    // thirty lamp arms with flower cups round the rim
    const arms = [], cups = [], tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[1.72, 0.06, 0], [1.86, -0.05, 0], [2.00, 0.02, 0], [2.05, 0.18, 0]].map(p => new THREE.Vector3(...p))), 8, 0.011, 5), cup = new THREE.LatheGeometry([[0.0, 0], [0.03, 0.005], [0.075, 0.035], [0.088, 0.075], [0.07, 0.07], [0.02, 0.03], [0.026, 0.12], [0.0, 0.17]].map(p => new THREE.Vector2(...p)), 8); cup.translate(2.05, 0.18, 0);
    for (let i = 0; i < 30; i++) { arms.push([0, Y, 0, 1, i / 30, 1]); cups.push([0, Y, 0, 1, i / 30, 1]); } inst(tube, arms); inst(cup, cups);
    group.traverse(o => { o.userData.chand = true; });

    // ── Birds ──
    const V = [[0, 0, .30], [-.055, 0, 0], [.055, 0, 0], [0, 0, -.30], [-.09, 0, -.36], [.09, 0, -.36], [-.27, .02, .10], [-.50, 0, -.05], [-.24, 0, -.10], [.27, .02, .10], [.50, 0, -.05], [.24, 0, -.10], [-.04, 0, .13], [.04, 0, .13], [-.04, 0, -.09], [.04, 0, -.09]], I = [0, 1, 2, 1, 3, 2, 3, 4, 5, 12, 6, 14, 6, 8, 14, 6, 7, 8, 13, 15, 9, 9, 15, 11, 9, 11, 10];
    const bg = new THREE.InstancedBufferGeometry(), n = lite ? 34 : 70, a = new Float32Array(n * 4), b = new Float32Array(n * 4); bg.setAttribute('position', new THREE.Float32BufferAttribute(V.flat(), 3)); bg.setIndex(I);
    for (let i = 0; i < n; i++) { const kite = i % 5 === 0, s = rnd() < .5 ? -1 : 1, flock = i % 3; if (kite) { a.set([(rnd() - .5) * 90, 34 + rnd() * 34, (rnd() - .3) * 90, rnd() * 6.28], i * 4); b.set([s * (0.10 + rnd() * .08), 14 + rnd() * 26, 1.5, 0], i * 4); } else { a.set([[-6, 14, -24][flock] + rnd() * 7, [15, 22, 9][flock] + rnd() * 4, [34, 12, 52][flock] + rnd() * 6, flock * 2 + rnd() * 1.3], i * 4); b.set([[0.42, -0.34, 0.5][flock] * (.95 + .1 * rnd()), [22, 26, 15][flock] + rnd() * 4, 0.62, 0], i * 4); } }
    bg.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4)); bg.setAttribute('iB', new THREE.InstancedBufferAttribute(b, 4)); bg.instanceCount = n; const bm = birdMaterial(), birds = new THREE.Mesh(bg, bm); birds.frustumCulled = false; scene.add(birds); owned.push(bg, bm);
    // ── Carousels ── two among pigeons in the court, one alone in the prayer hall
    const rings = await makeCarousels(kit, { site: 'jama-masjid', surf, atlas: { net: cell(3472, 16, 512, 512), star: cell(1232, 16, 240, 240), rose: cell(1776, 16, 480, 480) }, places: [
      // where they are fed: open paving short of the tank, just clear of the east gate's shadow
      { name: 'court', photos: COURT, at: { x: -2.6, z: 53.4 }, marker: { solid: 'octa', title: 'Photos: the courtyard' }, birds: { bowls: [[-4.7, 56.5], [-3.4, 56.9], [-1.9, 56.6]], avoid: [[-7.8, 38.2, 0.4], [7.8, 38.2, 0.4], [0, 37.5, 1.4]] } },
      // past the tank on the way to the north steps: a smaller, looser party, strung out in the sun, paler, wheeling the other way
      { name: 'far court', photos: FAR_COURT, at: { x: 26, z: 21 }, marker: { solid: 'dodeca', title: 'Photos: the north court' }, birds: { count: lite ? 28 : 42, seed: 9176, dir: 1, teams: lite ? 6 : 7, coats: [0.30, 0.22, 0.08, 0.16, 0.24], spread: [1.8, 1.6], groups: [[-1.75, 0.95, 0.34, 0.26, 0.24], [-0.85, -0.65, 0.36, 0.24, 0.18], [0.70, -1.00, 0.30, 0.26, 0.20], [1.75, 0.15, 0.30, 0.38, 0.22], [0.2, 0.5, 1.8, 1.3, 0.16]] } },
      // the middle of the prayer hall, right under the chandelier (its tip is 3.4 m up): the crystal hovers below it, frames circle clear of it and over the rope posts.
      // light: what the bake left on the walls, floor and vault of this bay
      { name: 'prayer hall', photos: PRAYER_HALL, at: { x: 0, y: 1.15, z: -16.5 }, r: 2.4, marker: { solid: 'ring', size: 0.92, y: 1.85, under: true, title: 'Photos: the prayer hall' }, orbit: { r: 4.0, y: 2.05, size: 0.7, from: 0.2, roam: 0.5, leave: 2.7, close: 0.5 },
        light: { up: [0.190, 0.155, 0.145], side: [0.165, 0.120, 0.105], down: [0.110, 0.075, 0.064], lean: [0.26, 0.34], key: [0.45, 0.25, 0.85], open: 0.5, steady: 6.5 } },
    ] });
    return { spots: rings.spots, trail: rings.trail, update(dt, t, cam) {       // the visitor's camera can rise into it, looking down on the exhibition below: it clears out of the way
      const c = cam.position, y = c.y - Y, r = y > 1.7 ? 0.1 : y > 0.1 ? 1.95 - 1.05 * (y - 0.1) : y > -1.5 ? Math.max(0.1, 1.95 + 1.3 * (y - 0.1)) : 0.1, d = Math.max(Math.hypot(c.x, c.z + 16.5) - r, -1.55 - y, y - 1.9), show = Math.min(1, Math.max(0, (d - 0.25) / 0.6));
      mat.uniforms.uShow.value = show; group.visible = c.z < 45 && show > 0; rings.update(dt, cam); } };
  },
};
