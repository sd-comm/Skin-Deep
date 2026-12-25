// ══ WHITECHAPEL AT THREE IN THE MORNING ══ what the after-hours hall's windows look out on (?look=hours)
// The streets round the East London Mosque, without the mosque. The buildings are baked (tools/mosques/whitechapel.mjs); this file loads them, puts them round
// the hall and runs the little that still moves. It is meant to be eerily quiet: long stretches of nothing, then one thing.
//   a car every minute or so · the empty night bus, which stops for no one · one person with an umbrella, who stops too · a fox · lights changing for an empty road
// Everything moving is worked out from the clock (`update`), so nothing drifts, and with reduced motion none of it is there.
import { fetchModel, loadImage } from '../mosques/mosque.js';
import { Merger, roundedBox, mat4 } from './geometry.js';
import { TURN, DROP, LANES, LAMPS, OLD_LAMPS, PARK_LAMPS, LAMP_H, STOP, toHall } from './street-plan.js';
import { W, NORTH, SOUTH, streetMaterial, skyMaterial, thingMaterial, glowMaterial, rainMaterial } from './street-surfaces.js';
const THREE = window.THREE, DIR = 'mosques/whitechapel/';

export const street = Promise.all([fetchModel(DIR + 'model.bin'), loadImage(DIR + 'signs.webp')]).catch((e) => { console.error('[street]', e); return null; });      // without it the panes are only dark

// ── Models ── small enough to make here. Forward is +x, metres, wheels on y = 0
const EX = { aCol: 3, aKind: 1, aSw: 3 }, box = (w, h, d) => new THREE.BoxGeometry(w, h, d), v = (aCol, aKind = 0, aSw = [0, 0, 0]) => ({ aCol, aKind, aSw });
const ball = (x, y, z, rx, ry, rz) => { const g = new THREE.SphereGeometry(1, 12, 8), m = new THREE.Matrix4().makeTranslation(x, y, z); m.scale(new THREE.Vector3(rx, ry, rz)); return [g, m]; };
const limb = (a, b, r0, r1) => { const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), l = d.length(), g = new THREE.CylinderGeometry(r1, r0, l, 8, 1); return [g, new THREE.Matrix4().compose(A.clone().addScaledVector(d, .5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1))]; };
function carModel() {
  const m = new Merger(EX), side = (pts, w, taper) => { const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(...p))), { depth: w - .12, bevelEnabled: true, bevelThickness: .06, bevelSize: .05, bevelOffset: -.05, bevelSegments: 2, curveSegments: 4 }); g.translate(0, 0, -(w - .12) / 2); if (taper) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * (1 - taper * Math.max(0, p.getY(i) - .9))); g.computeVertexNormals(); } return g; };
  m.add(side([[-2.05, .26], [-2.12, .5], [-2.08, .86], [-1.9, .97], [.95, .95], [1.6, .84], [2.02, .68], [2.12, .5], [2.06, .24]], 1.76), null, v([1, 1, 1]));
  m.add(side([[-1.98, .93], [-1.62, 1.36], [-1.2, 1.46], [.05, 1.47], [.45, 1.36], [1.14, .93]], 1.62, .34), null, v([0, 0, 0], 1)); m.add(side([[-1.5, 1.41], [-1.2, 1.475], [.05, 1.49], [.38, 1.41]], 1.38), null, v([1, 1, 1]));
  for (const x of [-1.32, 1.30]) for (const z of [-.80, .80]) { const at = new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(x, .32, z); m.add(new THREE.CylinderGeometry(.32, .32, .22, 18), at, v([.02, .02, .02], 5)); m.add(new THREE.CylinderGeometry(.20, .20, .235, 12), at, v([.30, .30, .32], 5)); }
  for (const z of [-.62, .62]) { m.add(box(.10, .13, .34), mat4(2.03, .66, z), v([.5, .5, .5], 2)); m.add(box(.08, .16, .28), mat4(-2.09, .78, z), v([.25, .02, .02], 3)); } return m.build();
}
function busModel() {
  const m = new Merger(EX), red = [.40, .018, .020]; m.add(roundedBox(10.9, 3.95, 2.5, .16, 3), mat4(0, 2.33, 0), v(red, 4)); m.add(box(10.6, .22, 2.4), mat4(0, .30, 0), v([.03, .03, .03], 5));
  for (const x of [-2.6, 3.0]) for (const z of [-1.14, 1.14]) { const at = new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(x, .48, z); m.add(new THREE.CylinderGeometry(.48, .48, .28, 20), at, v([.02, .02, .02], 5)); m.add(new THREE.CylinderGeometry(.26, .26, .29, 14), at, v([.24, .24, .25], 5)); }
  for (const z of [-.95, .95]) { m.add(box(.08, .18, .36), mat4(5.44, .78, z), v([.5, .5, .5], 2)); m.add(box(.08, .42, .14), mat4(-5.44, 1.05, z * 1.12), v([.25, .02, .02], 3)); m.add(box(.10, .38, .16), mat4(5.42, 2.25, z * 1.42), v([.02, .02, .02], 0)); } return m.build();
}
function personModel() {
  const m = new Merger(EX), coat = [.030, .032, .040], dark = [.022, .022, .026], skin = [.22, .13, .085], coatG = new THREE.LatheGeometry([[.001, 1.50], [.09, 1.49], [.19, 1.42], [.215, 1.25], [.185, 1.02], [.205, .80], [.245, .50], [.23, .49]].reverse().map(p => new THREE.Vector2(...p)), 14);
  m.add(coatG, new THREE.Matrix4().makeScale(.72, 1, 1), v(coat, 5)); for (const s of [-1, 1]) { m.add(...limb([0, .86, s * .09], [0, .10, s * .09], .085, .055), v(dark, 5, [0, .86, s * .42])); m.add(...ball(.06, .05, s * .09, .14, .05, .05), v([.02, .018, .016], 5, [0, .86, s * .42])); }
  m.add(...ball(.02, 1.62, 0, .105, .125, .092), v(skin, 5, [0, 1.5, 6.9])); m.add(...ball(-.015, 1.645, 0, .125, .135, .115), v(coat, 5, [0, 1.5, 6.9]));
  m.add(...limb([0, 1.40, -.20], [-.02, .90, -.25], .055, .045), v(coat, 5, [0, 1.4, .30])); m.add(...limb([0, 1.40, .20], [.12, 1.16, .24], .055, .05), v(coat, 5)); m.add(...limb([.12, 1.16, .24], [.24, 1.32, .12], .048, .04), v(coat, 5)); m.add(...ball(.25, 1.34, .11, .045, .05, .04), v(skin, 5));
  m.add(...limb([.25, 1.28, .11], [.10, 2.12, .05], .008, .008), v([.3, .3, .3], 0)); const dome = new THREE.SphereGeometry(.56, 16, 5, 0, Math.PI * 2, 0, 1.12), under = dome.clone(); under.index.array.reverse(); under.attributes.normal.array.forEach((q, i, a) => { a[i] = -q; }); const tilt = new THREE.Matrix4().makeRotationZ(.10).setPosition(.12, 1.60, .05); m.add(dome, tilt, v([.018, .018, .022], 0)); m.add(under, tilt, v([.012, .012, .014], 5)); return m.build();
}
function foxModel() {
  const m = new Merger(EX), fur = [.42, .155, .040], sock = [.035, .025, .022], pale = [.50, .44, .36], H = [.24, .40, 6.9];
  m.add(...ball(0, .36, 0, .30, .095, .080), v(fur, 5)); m.add(...ball(.16, .355, 0, .15, .105, .085), v(fur, 5)); m.add(...ball(.10, .315, 0, .22, .06, .055), v(pale, 5)); m.add(...limb([.22, .39, 0], [.36, .49, 0], .062, .05), v(fur, 5)); m.add(...ball(.41, .515, 0, .080, .058, .060), v(fur, 5, H)); m.add(...limb([.45, .505, 0], [.57, .480, 0], .034, .012), v(fur, 5, H)); m.add(...ball(.485, .482, 0, .055, .020, .028), v(pale, 5, H));
  for (const s of [-1, 1]) { m.add(new THREE.ConeGeometry(.026, .085, 5), mat4(.375, .595, s * .038), v(sock, 5, H)); m.add(...ball(.472, .522, s * .036, .008, .008, .006), v([.9, .8, .4], 5, H)); for (const [x, ph] of [[.20, s], [-.20, -s]]) { m.add(...limb([x, .34, s * .05], [x + (x < 0 ? -.03 : .01), .18, s * .05], .036, .020), v(fur, 5, [x, .34, ph * .55])); m.add(...limb([x + (x < 0 ? -.03 : .01), .18, s * .05], [x + .015, .012, s * .05], .017, .014), v(sock, 5, [x, .34, ph * .55])); } }
  m.add(...limb([-.27, .37, 0], [-.52, .27, 0], .030, .062), v(fur, 5)); m.add(...ball(-.57, .25, 0, .12, .058, .058), v(fur, 5)); m.add(...ball(-.685, .215, 0, .055, .034, .034), v(pale, 5)); return m.build();
}

export function buildStreet({ renderer, lite, data, calm }) {
  const [model, signs] = data, group = new THREE.Group(); group.rotation.y = TURN; group.position.y = DROP; group.updateMatrixWorld(true);
  const tex = new THREE.Texture(signs); tex.flipY = false; tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); tex.needsUpdate = true; W.uSigns.value = tex;
  const { head, idx } = model, pos = new Int16Array(model.pos.buffer), nrm = new Int8Array(model.nrm.buffer), uv = new Int16Array(model.uv.buffer), solid = streetMaterial({ lite }), at = (a, k, c, norm) => new THREE.BufferAttribute(a.subarray(c.v * k, (c.v + c.n) * k), k, norm); let tris = 0;
  for (const c of head.chunks) { const g = new THREE.BufferGeometry(); g.setAttribute('position', at(pos, 4, c)); g.setAttribute('aN', at(nrm, 4, c, true)); g.setAttribute('uv', at(uv, 2, c)); g.setAttribute('aBake', at(model.bake, 4, c, true)); g.setIndex(new THREE.BufferAttribute(idx.subarray(c.i, c.i + c.c), 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), c.r / c.s);
    const m = new THREE.Mesh(g, solid); m.position.fromArray(c.o); m.scale.setScalar(c.s); m.updateMatrix(); m.matrixAutoUpdate = false; m.renderOrder = 1; group.add(m); tris += c.c / 3; }                                    // after the room, so its walls hide most of this before it costs anything
  const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 16), skyMaterial()); sky.renderOrder = 1; sky.frustumCulled = false; group.add(sky);                          // last of the solid things, wherever nothing else is
  // Cars left for the night: [u, v, heading, colour, height]
  const PARKED = [[-30, -32.1, 0, 0], [-22, -32.1, 0, 3], [-6, -32.1, 0, 1], [9, -32.1, 0, 4], [16, -32.1, 0, 2], [30, -32.1, 0, 0], [36.5, 34, Math.PI / 2, 1], [55, -8, Math.PI / 2, 2], [55, -14.5, Math.PI / 2, 0], [36.2, 62, -Math.PI / 2, 4], [36.2, 69, -Math.PI / 2, 3], [44, -35.4, Math.PI, 1], [58, -35.4, Math.PI, 0]].filter(p => p[0] !== 36.5);
  const PAINTS = [[.020, .021, .024], [.36, .37, .38], [.045, .075, .16], [.26, .27, .28], [.20, .022, .024]], carG = carModel(), parked = new THREE.InstancedMesh(carG, thingMaterial({ many: true }), PARKED.length); parked.renderOrder = 1; parked.frustumCulled = false;
  const tint = new Float32Array(PARKED.length * 3); PARKED.forEach(([u, y, a, k], i) => { parked.setMatrixAt(i, mat4(u, 0, -y, a, 1, k === 0 ? 1.06 : 1, 1)); tint.set(PAINTS[k], i * 3); }); carG.setAttribute('iCol', new THREE.InstancedBufferAttribute(tint, 3)); group.add(parked);
  const put = (geo) => { const m = new THREE.Mesh(geo, thingMaterial()); m.renderOrder = 1; m.frustumCulled = false; group.add(m); return m; };
  const car1 = carModel(); { const c = car1.attributes.aCol, k = car1.attributes.aKind; for (let i = 0; i < k.count; i++) if (k.getX(i) === 0) c.setXYZ(i, .10, .11, .13); }
  const car = put(car1), bus = put(busModel()), walker = put(personModel()), fox = put(foxModel()), movers = [car, bus, walker, fox];

  // ── Halos and rain ──
  const spots = [], add = (p, c, size, ride = -1, mode = 0) => { spots.push([p, c, [size, ride, mode, 0]], [p, c, [size, ride, mode, 1]]); }, LED = [1.0, .84, .62], OLD = [1.0, .47, .14];
  for (const [u, y, e] of LAMPS) add([u, LAMP_H, -(y + e * 1.9)], LED, 2.4, -1, u === 31 ? 1 : 0); for (const [u, y] of OLD_LAMPS) add([u, 5.45, -y], OLD, 1.9); for (const [u, y] of PARK_LAMPS) add([u, 4.3, -y], OLD, 1.6);
  for (const [u, y, d] of [[31.5, 48.2, 1], [41, 32.6, -1], [-6, 48.2, 1], [-14, 32.6, -1]]) { add([u + .25 * d, 3.24, -y], [1.0, .10, .04], .8, -1, 2); add([u + .25 * d, 2.58, -y], [.15, 1.0, .40], .8, -1, 3); }
  for (const x of [17, 22.5, 28]) add([x, 4.6, -57.5], [.95, .88, .70], 1.9); add([STOP[0] + 2.3, 1.2, -STOP[1]], [.35, .50, .62], 1.5); add([-18.9, 2.2, -52.4], [1.0, .55, .24], 2.6); add([11, 2.0, 37.6], [1.0, .42, .18], 2.2);
  const beacon = (b, R, h) => { const a = (65 - b) * Math.PI / 180; spots.push([[Math.cos(a) * R, h, -Math.sin(a) * R], [1.0, .06, .03], [2.2, -1, 4, 0]]); }; beacon(262, 252, 86); beacon(268, 256, 66); beacon(225, 274, 60); beacon(69, 206, 60);
  for (const [ride, x, z, y, w] of [[0, 2.1, .62, .66, 1.5], [1, 5.5, .95, .80, 1.9]]) for (const s of [-1, 1]) { add([x, y, s * z], [1.5, 1.45, 1.3], w, ride); add([-x, y + .1, s * z], [1.0, .05, .02], w * .55, ride); }
  const quad = (list, sizes) => { const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2); g.index = q.index; g.setAttribute('position', q.attributes.position); sizes.forEach(([n, k], j) => g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(e => e[j])), k))); g.instanceCount = list.length; return g; };
  const halo = new THREE.Mesh(quad(spots, [['iPos', 3], ['iCol', 3], ['iInf', 4]]), glowMaterial()); halo.frustumCulled = false; halo.renderOrder = 1; group.add(halo);
  const drops = Array.from({ length: calm ? 0 : lite ? 500 : 1500 }, () => { const a = Math.random() * 6.283, r = 27.5 + Math.random() ** 1.4 * 30; return [[Math.cos(a) * r, Math.random() * 13, Math.sin(a) * r]]; }), rainG = quad(drops, [['iPos', 3]]); { const p = rainG.attributes.position = rainG.attributes.position.clone(); for (let i = 0; i < 4; i++) p.setY(i, p.getY(i) * .5 + .5); }
  if (drops.length) { const rain = new THREE.Mesh(rainG, rainMaterial()); rain.frustumCulled = false; rain.renderOrder = 1; group.add(rain); }

  // ── The fronts, for the puddles ── each side of the road photographed once, square on
  const blank = new THREE.DataTexture(new Uint8Array([20, 18, 18, 255]), 1, 1, THREE.RGBAFormat); blank.needsUpdate = true; W.uNorth.value = W.uSouth.value = blank; W.uRaw.value = 1; W.uOut.value = 1;
  const shown = [sky, parked, halo, ...movers]; shown.forEach(m => { m.visible = false; }); const picture = ([u0, u1, h], z, turn) => { const rt = new THREE.WebGLRenderTarget(lite ? 1024 : 2048, lite ? 64 : 128, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), w = (u1 - u0) / 2, cam = new THREE.OrthographicCamera(-w, w, h, 0, .1, 60); cam.position.set((u0 + u1) / 2, 0, z); cam.rotation.y = turn; group.add(cam); group.updateMatrixWorld(true); const was = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(group, cam); renderer.setRenderTarget(was); group.remove(cam); return rt.texture; };
  const n = picture(NORTH, -49, 0), s = picture(SOUTH, 36.6, Math.PI); W.uNorth.value = n; W.uSouth.value = s; W.uRaw.value = 0; shown.forEach(m => { m.visible = true; }); movers.forEach(m => { m.visible = false; });

  // ── The clock ──
  const place = (m, u, y, a, h = 0) => { m.visible = true; m.position.set(u, h, -y); m.rotation.y = a; };
  // A walk along points at a steady pace, standing still for `rest` seconds at one of them → position, heading, how far walked, and how far into the rest
  const walk = (pts, speed, stopAt, rest, t) => { let T = t, gone = 0; for (let i = 0; i < pts.length - 1; i++) { const [a, b] = pts[i], [c, d] = pts[i + 1], l = Math.hypot(c - a, d - b), need = l / speed, head = Math.atan2(d - b, c - a); if (T < need) { const k = T / need; return { u: a + (c - a) * k, v: b + (d - b) * k, a: head, gone: gone + l * k, still: 0 }; } T -= need; gone += l; if (i + 1 === stopAt) { if (T < rest) return { u: c, v: d, a: head, gone, still: Math.min(1, T / .8, (rest - T) / .8) }; T -= rest; } } return null; };
  const FOX = [{ p: [[49, 24.5], [38, 23], [27, 26], [22, 33], [19, 47], [12.6, 57], [10, 76]], s: 2 }, { p: [[60, -33.6], [34, -33.4], [4, -33.8], [-22, -34], [-50, -29], [-58, -20]], s: 2 }, { p: [[-57, -2], [-52, 12], [-40, 24], [-31, 28], [-36, 44], [-45, 50], [-87, 52], [-87, 70]], s: 3 }];
  const mv = W.uMov.value, lead = { bright: 0, angle: 0, bus: 0, busAngle: 0 };
  const update = (t) => { W.uBad.value = 1;
    if (calm) return lead;
    { const p = t % 23; if (p < 2.6) W.uBad.value = Math.sin(p * 31) * Math.sin(p * 47) > .15 ? .12 : 1; }                          // a stutter now and then, mostly it burns
    { const p = (t + 30) % 58, d = Math.floor((t + 30) / 58) % 2 ? 1 : -1, L = LANES[d > 0 ? 2 : 1], u = d * (-150 + p * 17), on = u * d < 170 ? 1 : 0; mv[0].set(u, L.v, d, on); car.visible = !!on; if (on) place(car, u, L.v, d > 0 ? 0 : Math.PI); car.material.uniforms.uLights.value = on;
      const [x, z] = toHall(u, L.v); lead.angle = Math.atan2(x, z); lead.bright = on * Math.exp(-((u / 48) ** 2)); }
    { const p = (t + 62) % 131, V = 10.5, end = STOP[0] - 3, a = 200 / V, stop = a + 4, go = stop + 8; let u = null; if (p < a) u = end - 21 - (a - p) * V; else if (p < stop) { const k = (p - a) / 4; u = end - 21 + 21 * (2 * k - k * k); } else if (p < go) u = end; else { const k = p - go; u = end + (k < 5 ? k * k * V / 10 : V * 2.5 + (k - 5) * V); if (u > 185) u = null; }
      bus.visible = u !== null; mv[1].set(u ?? 0, LANES[3].v, 1, u === null ? 0 : 1); if (u !== null) place(bus, u, LANES[3].v, 0); bus.material.uniforms.uLights.value = 1; const [x, z] = toHall(u ?? 0, LANES[3].v); lead.busAngle = Math.atan2(x, z); lead.bus = u === null ? 0 : Math.exp(-((u / 60) ** 2)); }
    { const w = walk([[92, 30.4], [32.2, 30.2], [-54, 30.4], [-60, 27]], 1.22, 1, 19, (t + 22) % 187); walker.visible = !!w; if (w) { const u = walker.material.uniforms; place(walker, w.u, w.v, w.a, .13); u.uGait.value = w.still ? 0 : w.gone * 4.3; u.uLook.value = w.still * 1.45; } }      // stops under the failing lamp, and looks round at the hall
    { const T = t + 52, w = walk(FOX[Math.floor(T / 74) % 3].p, 2.1, FOX[Math.floor(T / 74) % 3].s, 5.5, T % 74); fox.visible = !!w; if (w) { const u = fox.material.uniforms, toHome = Math.atan2(-w.v, -w.u) - w.a, turn = Math.atan2(Math.sin(toHome), Math.cos(toHome)); place(fox, w.u, w.v, w.a, .06 + (w.still ? 0 : Math.abs(Math.sin(w.gone * 7)) * .012)); u.uGait.value = w.still ? 0 : w.gone * 7; u.uLook.value = w.still * Math.max(-1.3, Math.min(1.3, turn)) / .9; } }
    return lead; };
  return { group, update, tris, movers };
}
