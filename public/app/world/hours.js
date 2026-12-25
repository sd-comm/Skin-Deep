// ══ AFTER HOURS ══ the hall as visitors see it
// The hall as a mosque in a converted warehouse, late, in the rain, after everyone has gone: worn carpet, strip lights, gloss-painted walls
// with nothing on them, and the street lamps coming orange through the lattices. Loaded by main.js unless the address asks for another look.
// This file swaps the hall for the baked room and runs its clock: hours-room.js loads it, hours-surfaces.js is what it is made of, hours-sound.js what it
// sounds like. The glass pieces and the orb stay as they are: they are the only precious things in the room.
import { U, skin } from './shading.js';
import { loadLook } from './look-kit.js';
import { core } from '../core.js';
import { buildRoom, model } from './hours-room.js';
import { H } from './hours-surfaces.js';
import { AXIS, SOLIDS } from './hours-plan.js';
import { makeSound } from './hours-sound.js';
import { street, buildStreet } from './street.js';
import { W } from './street-surfaces.js';
const THREE = window.THREE;

// ── The red digital clock every mosque has ── showing the visitor's own time
function clock() {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 192; const x = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv), SEG = ['1110111', '0010010', '1011101', '1011011', '0111010', '1101011', '1101111', '1010010', '1111111', '1111011'];
  let shown = '';
  const seg = (ox, w, h, on) => { const t = 15; x.fillStyle = on ? '#ff3a22' : '#240806'; x.fillRect(ox, w, h[0] || t, h[1] || t); };
  const draw = () => { const d = new Date(), s = String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0'); if (s === shown) return; shown = s;
    x.fillStyle = '#0b0606'; x.fillRect(0, 0, 512, 192); [...s].forEach((c, i) => { const o = 42 + i * 106 + (i > 1 ? 24 : 0), b = SEG[+c];
      [[o + 12, 24, [50, 0]], [o, 36, [0, 50]], [o + 60, 36, [0, 50]], [o + 12, 86, [50, 0]], [o, 98, [0, 50]], [o + 60, 98, [0, 50]], [o + 12, 148, [50, 0]]].forEach(([a, y, h], j) => seg(a, y, h, b[j] === '1')); });
    x.fillStyle = '#ff3a22'; x.fillRect(249, 62, 14, 14); x.fillRect(249, 112, 14, 14); tex.needsUpdate = true; };
  draw();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.64), new THREE.ShaderMaterial({ uniforms: { t: { value: tex }, uReveal: U.uReveal }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 vUv; uniform sampler2D t; uniform float uReveal; void main() { gl_FragColor = vec4(texture2D(t, vUv).rgb * (0.05 + 0.95 * uReveal), 1.0); }' }));
  mesh.position.set(0, 7.35, 21.405); mesh.rotation.y = Math.PI; return { mesh, draw };
}

const QS = new URLSearchParams(location.search);
function dress({ scene, mirror, hall, floaters }) {
  loadLook();
  const plain = hall.hall.material, c = clock(), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  scene.traverse(o => { if (o.material === plain) o.visible = false; }); hall.floor.visible = false;
  const room = buildRoom({ renderer: core.renderer, lite: core.isMobile, data }), sound = QS.has('tour') ? null : makeSound();
  scene.add(...room.objects, c.mesh);
  const out = town && buildStreet({ renderer: core.renderer, lite: core.isMobile, data: town, calm: still }); if (out) { scene.add(out.group); core.camera.far = 700; core.camera.updateProjectionMatrix(); }      // the City is a long way off
  window.__hours = { sound, uniforms: H, street: out, tris: room.tris };
  let next = 0, last = 0;
  c.mesh.frustumCulled = false; c.mesh.onBeforeRender = () => { const t = U.uTime.value; if (t > next) { next = t + 5; c.draw(); }
    const p = t % 19; H.uFlick.value = still || p > 1.6 ? 0.9 : 0.9 - 0.45 * Math.sin(p / 1.6 * Math.PI) ** 2;         // a slow sag every so often, never a strobe
    H.uOut.value = W.uOut.value = Math.min(1, U.uOrbI.value * U.uOrbI.value) * (0.90 + 0.10 * U.uReveal.value);                 // the view is there before the lights come up, and stands back while an exhibit is open
    const seen = out?.update(t); H.uCar.value.set(seen ? seen.bright : 0, seen ? seen.angle : 0);                               // the car outside, swinging its headlights through the lattices
    room.update(t, Math.min(0.1, t - last), still, () => sound?.drip()); last = t; sound?.update(t, core.getYaw(), H.uFlick.value, H.uCar.value, seen); };
  skin.roam = { reach: 0.3, solids: SOLIDS.map(([k, a, b, out]) => { const n = AXIS - out, w = AXIS + 1; return k === 0 ? [-b, -a, n, w] : k === 2 ? [n, w, a, b] : k === 4 ? [a, b, -w, -n] : [-w, -n, -b, -a]; }) };
                                                                                      // the walls have things on them here: let people come up to them
  mirror.visible = false;                                                             // carpet doesn't reflect
  hall.lampMat.visible = false;
  floaters.forEach(f => { f.beamCone.material.uniforms.uColor.value.set(0x26292e); });
}

const [data, town] = await Promise.all([model, street]);                                                              // if the room can't be fetched this file fails, and the plain hall opens instead
skin.dress = dress; document.documentElement.classList.add('hours');
