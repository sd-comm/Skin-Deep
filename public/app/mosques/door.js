// ══ DOORS ══
// One daylit doorway in the hall per mosque, and the journey through it. The hall (core.js) only knows it has
// doors and that a "world" can take over the frame loop; everything heavy loads when a visitor walks up.
// To add a mosque: write a site file like jama-masjid.js, add an entry to MOSQUES, and give hall.js its bay.
import { core } from '../core.js';
import { U } from '../world/shading.js';
import { buildOrb } from '../world/pieces.js';
import { DOORS } from '../world/hall.js';
const { THREE, scene, player, renderer, keys, isMobile } = core;

const MOSQUES = [{ id: 'jama-masjid', door: DOORS[0], title: 'Jama Masjid', place: 'Old Delhi', built: '1650 – 1656', site: () => import('./jama-masjid.js'), portal: 'mosques/jama-masjid/portal.webp' },
  { id: 'sultan-mosque', door: DOORS[1], title: 'Sultan Mosque', place: 'Singapore', built: '1924 – 1928', site: () => import('./sultan-mosque.js'), portal: 'mosques/sultan-mosque/portal.webp' }];

const $ = (id) => document.getElementById(id);
const elVeil = $('world-veil'), elTitle = $('world-title'), elPlace = $('world-place'), elBar = $('world-bar-fill'), elBack = $('world-back'), elHint = $('world-hint');
const wait = (ms) => new Promise(r => setTimeout(r, ms));
let busy = false, leave = null;

// ── The doorway ── a view that sits a few metres beyond the opening, so it slides as you pass
function buildDoor(q) {
  const { x, z, half, height } = q.door, tex = new THREE.Texture(); tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter;
  core.scheduleIdle(() => fetch(q.portal).then(r => r.blob()).then(b => createImageBitmap(b, { imageOrientation: 'flipY' })).then(b => { tex.image = b; tex.flipY = false; tex.needsUpdate = true; core.initTex(tex); mat.uniforms.uOn.value = 1; }).catch(() => {}));
  const geo = new THREE.PlaneGeometry(half * 2 + 0.1, height); geo.rotateY(Math.PI);
  const mat = new THREE.ShaderMaterial({ uniforms: { t: { value: tex }, uOn: { value: 0 }, uReveal: U.uReveal, uC: { value: new THREE.Vector3(x, 0, z) } }, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vP; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `varying vec3 vP; uniform sampler2D t; uniform float uOn, uReveal; uniform vec3 uC;
      void main() { vec3 c = cameraPosition, d = vP - c; if (vP.y < 0.0) { c.y = -c.y; d.y = -d.y; }
        vec3 q = c + d * ((uC.z + 4.2 - c.z) / d.z); vec2 uv = vec2(0.5 - (q.x - uC.x) / 11.2, (q.y + 0.75) / 7.6);
        vec3 col = mix(vec3(0.80, 0.82, 0.84), texture2D(t, clamp(uv, 0.003, 0.997)).rgb, uOn); col = mix(col, vec3(1.0, 0.97, 0.92), 0.06);
        gl_FragColor = vec4(col * uReveal, 1.0); }` });
  const m = new THREE.Mesh(geo, mat); m.position.set(x, height / 2, z + 1.36); scene.add(m); core.addMirror(m, new THREE.Mesh(geo, mat));
  // daylight lying on the floor
  const spill = new THREE.Mesh(new THREE.PlaneGeometry(half * 5, 9), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uReveal: U.uReveal },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vUv; uniform float uReveal; void main() { float k = vUv.y, w = mix(0.44, 0.205, k), s = mix(0.16, 0.012, k); float a = smoothstep(w + s, w - s, abs(vUv.x - 0.5)) * pow(k, 1.6); gl_FragColor = vec4(vec3(1.0, 0.86, 0.68) * a * 0.34 * uReveal, 1.0); }` }));
  spill.rotation.x = -Math.PI / 2; spill.rotation.z = Math.PI; spill.position.set(x, 0.012, z - 3.2); spill.rotation.set(-Math.PI / 2, 0, Math.PI); spill.renderOrder = 1; scene.add(spill);
  // name carved over the arch, tone on tone
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 160; const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '400 62px Georgia, serif'; const word = (s, y) => { let w = 0; const tr = 12, cs = [...s]; for (const c of cs) w += g.measureText(c).width + tr; let px = 512 - w / 2; g.textAlign = 'left'; for (const c of cs) { g.fillText(c, px, y); px += g.measureText(c).width + tr; } };
  word(q.title.toUpperCase(), 66); g.font = 'italic 400 40px Georgia, serif'; word(q.place, 128);
  const nt = new THREE.CanvasTexture(cv); nt.anisotropy = core.MAX_ANISO; const name = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.5625), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: nt }, uReveal: U.uReveal }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 vUv; uniform sampler2D t; uniform float uReveal; void main() { gl_FragColor = vec4(vec3(1.0, 0.86, 0.68), texture2D(t, vUv).a * 0.72 * uReveal); }' }));
  name.rotation.y = Math.PI; name.position.set(x, height + 1.12, z - 0.05); scene.add(name);
}

// ── Going in ──
async function enter(q) {
  if (busy) return; busy = true;
  const bar = (v) => { elBar.style.transform = `scaleX(${v})`; };
  elTitle.textContent = q.title; elPlace.textContent = `${q.place}  ·  ${q.built}`; bar(0.04); elVeil.classList.add('visible'); core.hidePrompt();
  await wait(620); document.body.classList.add('in-world');
  let m = null;
  try {
    const [{ buildMosque }, { site }] = await Promise.all([import('./mosque.js'), q.site()]);
    m = await buildMosque(renderer, site, { lite: isMobile, onProgress: bar });
    const visit = makeVisit(m, site); visit.frame(0, 0); m.live = true; bar(1);
    core.setWorld(visit); leave = async () => {
      if (busy) return; busy = true; elVeil.classList.add('visible'); await wait(620);
      visit.end(); core.setWorld(null, { x: q.door.x, z: q.door.z - 5.5, yaw: Math.PI }); m.dispose(); document.body.classList.remove('in-world'); await wait(180); elVeil.classList.remove('visible'); leave = null; busy = false;
    };
    await wait(420); elVeil.classList.remove('visible'); busy = false; visit.greet();
  } catch (e) {
    console.error('[mosque]', e); try { m?.dispose(); } catch {}
    core.setWorld(null, { x: q.door.x, z: q.door.z - 6.5, yaw: 0 }); document.body.classList.remove('in-world'); elVeil.classList.remove('visible'); busy = false; core.showToast('The mosque could not be loaded.\nPlease try the door again.');
  }
}

// ── A visit ── the same orb, the same trailing camera as in the hall, plus looking up; leave by the gate, Escape or the button
const BACK = 4.6, RISE = 3.05, TILT = 0.245, FLOAT = 0.55;                    // core.js _syncCamera's framing
function makeOrb(m) {
  const orb = buildOrb(), N = 90, pos = new Float32Array(N * 3).fill(-999), life = new Float32Array(N), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color: 0xff9933, size: 0.09, transparent: true, opacity: 0.6, sizeAttenuation: true, depthWrite: false }), sparks = new THREE.Points(g, mat); sparks.frustumCulled = false; m.scene.add(orb, sparks);
  let k = 0, acc = 0, any = false;
  return { orb,
    tick(dt, t, x, y, z, speed) {
      orb.position.set(x, y + FLOAT, z); orb.scale.setScalar(1 + Math.sin(t * 2.7) * 0.06); U.uTime.value = t; U.uOrbI.value = 1 + Math.sin(t * 2.4) * 0.06; U.uFogD.value = 0;
      m.S.uOrb.value.set(x, y + FLOAT, z, (3.4 + Math.sin(t * 2.4) * 0.3) * Math.min(1, 0.62 / Math.max(0.1, m.S.uExposure.value)));   // the eye opens up indoors; the lamp shouldn't flare
      if (speed > 0.6 && (acc += dt) > 0.055) { acc = 0; const i = k++ % N; pos[i * 3] = x + (Math.random() - 0.5) * 0.3; pos[i * 3 + 1] = y + 0.05 + Math.random() * 0.18; pos[i * 3 + 2] = z + (Math.random() - 0.5) * 0.3; life[i] = 1; any = true; }
      if (!any) return; any = false; for (let i = 0; i < N; i++) if (life[i] > 0) { any = true; life[i] -= dt * 0.72; pos[i * 3 + 1] = life[i] > 0 ? pos[i * 3 + 1] + dt * 0.07 : -999; } g.attributes.position.needsUpdate = true;
    },
    dispose() { orb.geometry.dispose(); orb.material.dispose(); g.dispose(); mat.dispose(); m.S.uOrb.value.set(0, -99, 0, 0); } };
}
function makeVisit(m, site) {
  const p = { x: site.spawn.x, z: site.spawn.z, l: 0 }, cam = m.camera, el = renderer.domElement, ac = new AbortController(), on = { signal: ac.signal, passive: true }, body = makeOrb(m); cam.rotation.order = 'YXZ';
  let yaw = site.spawn.yaw, pitch = site.spawn.pitch, tyaw = yaw, tpitch = pitch, vx = 0, vz = 0, y = m.floorAt(p.x, p.z, 0), drag = null, W = 0, H = 0, moved = false, escWas = true, reach = 1, dip = 1, lx = p.x, lz = p.z, ly = y;
  const LOW = -0.75, HIGH = 1.25, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const look = (dx, dy, k) => { tyaw -= dx * k; tpitch = clamp(tpitch - dy * k, LOW, HIGH); hush(); };
  el.addEventListener('pointerdown', (e) => { if (!drag) drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; }, on);
  window.addEventListener('pointermove', (e) => { if (!drag || e.pointerId !== drag.id) return; look(e.clientX - drag.x, e.clientY - drag.y, isMobile ? 0.0042 : 0.0030); drag.x = e.clientX; drag.y = e.clientY; }, on);
  for (const n of ['pointerup', 'pointercancel']) window.addEventListener(n, (e) => { if (drag && e.pointerId === drag.id) drag = null; }, on);
  const touch = el.style.touchAction; el.style.touchAction = 'none'; el.style.cursor = 'grab';
  let hintT = 0; const hush = () => { if (moved) return; moved = true; clearTimeout(hintT); hintT = setTimeout(() => elHint.classList.remove('visible'), 5000); };
  return {
    greet() { elHint.innerHTML = isMobile ? 'joystick to move &nbsp;·&nbsp; drag to look around' : '<kbd>W A S D</kbd> move &nbsp;·&nbsp; drag or <kbd>&larr; &uarr; &rarr; &darr;</kbd> look &nbsp;·&nbsp; <kbd>Shift</kbd> hurry &nbsp;·&nbsp; <kbd>Esc</kbd> return'; elHint.classList.add('visible'); },
    end() { ac.abort(); body.dispose(); clearTimeout(hintT); elHint.classList.remove('visible'); el.style.touchAction = touch; el.style.cursor = ''; },
    frame(dt, t) {
      const w = window.innerWidth, h = window.innerHeight; if (w !== W || h !== H) { W = w; H = h; cam.aspect = w / h; cam.fov = w < h ? 74 : 65; cam.updateProjectionMatrix(); }
      if (keys.ArrowLeft) tyaw += 2.2 * dt; if (keys.ArrowRight) tyaw -= 2.2 * dt; if (keys.ArrowUp) tpitch = Math.min(HIGH, tpitch + 1.2 * dt); if (keys.ArrowDown) tpitch = Math.max(LOW, tpitch - 1.2 * dt);
      const e = 1 - Math.exp(-dt * 12); yaw += (tyaw - yaw) * e; pitch += (tpitch - pitch) * e;
      let f = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), s = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0); const j = core.joystick; if (j.active) { f -= j.dy / 60; s += j.dx / 60; }
      const l = Math.hypot(f, s), sp = (keys.ShiftLeft || keys.ShiftRight ? 9.0 : 5.5) / Math.max(1, l), sn = Math.sin(yaw), cs = Math.cos(yaw), a = 1 - Math.exp(-dt * 9); if (l > 0.1) hush();
      vx += ((sn * f - cs * s) * sp - vx) * a; vz += ((cs * f + sn * s) * sp - vz) * a;
      const ox = p.x, oz = p.z; if (vx * vx + vz * vz > 1e-4) m.walk(p, vx * dt, vz * dt); if (dt > 0) { const ax = (p.x - ox) / dt, az = (p.z - oz) / dt; if (Math.abs(ax) < Math.abs(vx) * 0.5) vx *= 0.6; if (Math.abs(az) < Math.abs(vz) * 0.5) vz *= 0.6; }
      y += (m.floorAt(p.x, p.z, p.l) - y) * (1 - Math.exp(-dt * 9)); body.tick(dt, t, p.x, y, p.z, Math.hypot(vx, vz));
      // Camera: trails a little when moving; sinks towards the ground as you look up, so the orb stays with you under the domes
      const c = 1 - Math.exp(-dt * 7); lx += (p.x - lx) * c; lz += (p.z - lz) * c; ly += (y - ly) * c;
      const up = clamp(pitch / 0.8, 0, 1), dn = clamp(-pitch / 0.75, 0, 1), back = BACK * (1 - 0.35 * dn - 0.25 * up), rise = RISE + 1.6 * dn - 2.35 * up * (2 - up), head = y + 1.0;
      // Stone overhead or behind? Look a moment ahead, and either dip under it or close in — gliding, never snapping
      const cx = lx - sn * back, cz = lz - cs * back, ax = vx * 0.45, az = vz * 0.45, ahead = m.clear(p.x + ax, p.z + az, p.l), test = (q) => Math.min(m.boom(p.x, head, p.z, cx, ly + rise * q, cz), !ahead ? 1 : m.boom(p.x + ax, head, p.z + az, cx + ax, ly + rise * q, cz + az));
      let q = 1, free = test(1); if (free < 0.95 && !up) for (const k of [0.72, 0.45]) { const v = test(k); if (v > free + 0.15) { q = k; free = v; } }
      dip += (q - dip) * (dt ? 1 - Math.exp(-dt * 6) : 1); const cy = ly + rise * dip;
      if (!dt) reach = free; else reach += clamp((free - reach) * (1 - Math.exp(-dt * (free < reach ? 9 : 3))), -2.6 * dt, 1.2 * dt);
      cam.position.set(p.x + (cx - p.x) * reach, head + (cy - head) * reach, p.z + (cz - p.z) * reach); cam.rotation.set(pitch - TILT, yaw + Math.PI, 0); body.orb.visible = reach * back > 0.55;
      m.update(dt, t); m.render();
      const esc = !!keys.Escape; if (leave && !busy && ((esc && !escWas) || site.exit(p.x, p.z, p.l))) leave(); escWas = esc;
    },
    p, get yaw() { return yaw; }, m, look: (a, b) => { tyaw = yaw = a; tpitch = pitch = b; }, go(x, z, l = 0) { p.x = lx = x; p.z = lz = z; p.l = l; y = ly = m.floorAt(x, z, l); }, get reach() { return reach; },
  };
}
elBack.addEventListener('click', () => leave?.());

for (const q of MOSQUES) {
  buildDoor(q); let warm = false;
  core.registerDoor({ x: q.door.x, z: q.door.z, half: q.door.half - 0.45, label: `enter ${q.title}`, enter: () => enter(q),
    approach() { if (warm) return; warm = true; Promise.all([import('./mosque.js'), q.site()]).then(([m, s]) => m.fetchModel(s.site.model)).catch(() => { warm = false; }); } });
  if (new URLSearchParams(location.search).get('goto') === q.id) setTimeout(() => enter(q), 0);   // direct link
}
