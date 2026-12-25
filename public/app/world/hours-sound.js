// ══ AFTER HOURS: THE SOUND ══ rain on a metal roof and an empty building under it (?look=hours)
// All of it is made here from noise and sine waves: there are no recordings, no voices and no recitation.
// It starts with the visitor's first key or tap (browsers allow nothing earlier), drops away while an exhibit is open and stops inside the mosques.
import { core } from '../core.js';
import { SPOT, FAILING, WINDOWS, BAY, AXIS } from './hours-plan.js';

const ICON = ['<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/>', '<path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/>', '<path d="M16 9.5l5 5M21 9.5l-5 5"/>'];
const KEEP = 'hours-sound';

export function makeSound() {
  let on = true, ctx = null, master, dry, wet, gone = false, level = 0; try { on = localStorage.getItem(KEEP) !== 'off'; } catch {}
  const beds = {}, tubes = core.floaters.map(f => [f.mesh.position.x, f.mesh.position.z]), panes = WINDOWS.map(([k, i]) => { const a = k * Math.PI / 4; return [Math.sin(a) * AXIS - Math.cos(a) * i * BAY, Math.cos(a) * AXIS + Math.sin(a) * i * BAY]; });

  // ── The button ──
  const btn = document.createElement('button'); btn.id = 'hours-sound'; btn.className = 'g-round'; btn.type = 'button';
  const face = () => { btn.innerHTML = `<svg class="g-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[0]}${on ? ICON[1] : ICON[2]}</svg>`; btn.setAttribute('aria-label', on ? 'Turn the sound off' : 'Turn the sound on'); btn.title = on ? 'Sound on' : 'Sound off'; };
  const flip = () => { on = !on; try { localStorage.setItem(KEEP, on ? 'on' : 'off'); } catch {} face(); if (on) wake(); };
  btn.addEventListener('click', (e) => { e.stopPropagation(); btn.blur(); flip(); }); for (const t of ['pointerdown', 'touchstart']) btn.addEventListener(t, (e) => e.stopPropagation());
  face(); document.body.appendChild(btn);

  // ── Making it ──
  function noise(sec) { const b = ctx.createBuffer(1, sec * ctx.sampleRate | 0, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }
  // Drops hitting sheet metal: short high rings scattered over a loop
  function patter(sec, n) { const R = ctx.sampleRate, b = ctx.createBuffer(2, sec * R | 0, R); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let k = 0; k < n; k++) { const at = Math.random() * d.length | 0, f = 900 + Math.random() ** 2 * 3800, a = 0.05 + Math.random() ** 4 * 0.6, L = R * 0.03 | 0; for (let i = 0; i < L; i++) d[(at + i) % d.length] += Math.sin(i / R * f * 6.283) * a * Math.exp(-i / R * 190); } } return b; }
  const node = (n, ...to) => { let a = n; for (const b of to) { a.connect(b); a = b; } return a; };
  const filt = (type, f, q = 0.7) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; };
  const gain = (v = 0) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const loop = (buf, rate = 1) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; s.start(0, Math.random() * buf.duration); return s; };

  function build() {
    const A = window.AudioContext || window.webkitAudioContext; if (!A) { gone = true; btn.remove(); return; }
    ctx = new A(); master = gain(0); const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -14; node(master, lim, ctx.destination);
    dry = gain(1); dry.connect(master); wet = ctx.createConvolver(); const R = ctx.sampleRate, ir = ctx.createBuffer(2, R * 2.1 | 0, R); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let y = 0; for (let i = 0; i < d.length; i++) { y += ((Math.random() * 2 - 1) - y) * 0.45; d[i] = y * Math.exp(-i / R * 3.3); } } wet.buffer = ir; const back = gain(0.55); node(wet, back, master);
    const N = noise(5), bed = (name, ...chain) => { const g = gain(0), p = ctx.createStereoPanner ? ctx.createStereoPanner() : null; node(...chain, g, ...(p ? [p] : []), dry); beds[name] = { g, p }; return g; };
    bed('rain', loop(N), filt('bandpass', 760, 0.35)); bed('hiss', loop(N, 1.31), filt('highpass', 3200)); bed('patter', loop(patter(7, 520)));
    const hum = gain(1); for (const [f, a] of [[100, 1], [200, 0.45], [300, 0.28], [500, 0.10]]) { const o = ctx.createOscillator(), g = gain(a); o.frequency.value = f; node(o, g, hum); o.start(); } bed('hum', hum);
    const buzz = ctx.createOscillator(); buzz.type = 'sawtooth'; buzz.frequency.value = 100; buzz.start(); bed('buzz', buzz, filt('bandpass', 1900, 0.8));
    bed('fan', loop(N, 0.6), filt('lowpass', 210)); bed('car', loop(N, 0.8), filt('bandpass', 420, 0.5)); bed('air', loop(N, 0.3), filt('lowpass', 95));
    const diesel = gain(1); for (const [f, a] of [[41, 1], [82.6, 0.5], [124, 0.22]]) { const o = ctx.createOscillator(), g = gain(a); o.type = 'triangle'; o.frequency.value = f; node(o, g, diesel); o.start(); } bed('bus', diesel, filt('lowpass', 210)); bed('far', loop(N, 0.45), filt('bandpass', 170, 0.6)); bed('glass', loop(N, 1.1), filt('bandpass', 2100, 0.5));
  }
  function wake() { if (gone || !on) return; if (!ctx) build(); if (ctx && ctx.state === 'suspended') ctx.resume(); }
  for (const t of ['pointerdown', 'keydown', 'touchend']) document.addEventListener(t, wake, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (!ctx) return; document.hidden ? ctx.suspend() : on && ctx.resume(); });

  // ── Hearing it from where the visitor stands ──
  const ear = { x: 0, z: 0, s: 0, c: 1 }, from = (x, z) => { const dx = x - ear.x, dz = z - ear.z, d = Math.hypot(dx, dz) + 0.001; return { d, pan: Math.max(-0.8, Math.min(0.8, (-dx * ear.c + dz * ear.s) / d * Math.min(1, d / 3))) }; };
  const set = (name, v, pan) => { const b = beds[name], t = ctx.currentTime; b.g.gain.setTargetAtTime(v, t, 0.15); if (pan !== undefined && b.p) b.p.pan.setTargetAtTime(pan, t, 0.1); };
  const ready = () => ctx && ctx.state === 'running' && level > 0;
  // One drop: the pitch jumps up as the bubble closes
  function plink(x, z, f, loud, len = 0.09) { if (!ready()) return; const t = ctx.currentTime, { d, pan } = from(x, z), o = ctx.createOscillator(), g = gain(0), p = ctx.createStereoPanner ? ctx.createStereoPanner() : gain(1), a = loud / (1 + d * 0.16); if (p.pan) p.pan.value = pan;
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.9, t + len); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(a, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + len * 1.6); node(o, g, p); p.connect(dry); p.connect(wet); o.start(t); o.stop(t + len * 2); }
  // The urn's metal ticking as it cools
  function tick() { const f = 2300 + Math.random() * 900; plink(SPOT.tea[0], SPOT.tea[1], f, 0.035, 0.012); }

  let nextTap = 0, nextTick = 0, last = 0;
  // Called every frame the hall is drawn
  function update(t, yaw, flick, car, street) {
    last = performance.now(); if (!ctx || ctx.state !== 'running') return;
    const P = core.player.position; ear.x = P.x; ear.z = P.z; ear.s = Math.sin(yaw); ear.c = Math.cos(yaw);
    if (t > nextTap) { nextTap = t + 1.5 + Math.random() * 0.7; plink(...SPOT.wash, 620 + Math.random() * 90, 0.12, 0.07); }
    if (t > nextTick) { nextTick = t + 1.2 + Math.random() ** 2 * 6; tick(); }
    if ((update.n = (update.n | 0) + 1) % 8) return;                                                 // the beds only need nudging a few times a second
    let near = 1e3, np = 0; for (const [x, z] of tubes) { const h = from(x, z); if (h.d < near) { near = h.d; np = h.pan; } }
    const gust = 1 + 0.30 * Math.sin(t * 0.21) + 0.16 * Math.sin(t * 0.53 + 2), f = from(...SPOT.fan), b = from(...tubes[FAILING]);
    set('rain', 0.085 * gust); set('hiss', 0.010 * gust); set('patter', 0.085 * gust); set('air', 0.10);
    set('hum', 0.016 / (1 + near * near * 0.10), np * 0.6); set('buzz', (0.004 + (0.9 - flick) * 0.05) / (1 + b.d * b.d * 0.10), b.pan); set('fan', 0.16 / (1 + f.d * f.d * 0.07), f.pan); set('car', car.x * 0.11, from(Math.sin(car.y) * 26, Math.cos(car.y) * 26).pan);
    // The street, through the glass: the night bus, rain on the nearest pane, and a long way off something on a main road that never arrives
    let pd = 1e3, pp = 0; for (const [x, z] of panes) { const h = from(x, z); if (h.d < pd) { pd = h.d; pp = h.pan; } }
    set('glass', 0.030 * gust / (1 + pd * pd * 0.06), pp); set('far', 0.05 * Math.max(0, Math.sin(t * 0.047) * Math.sin(t * 0.019 + 1)) ** 2); if (street) set('bus', street.bus * 0.10, from(Math.sin(street.busAngle) * 26, Math.cos(street.busAngle) * 26).pan);
  }
  // The level follows what is going on, whether or not the hall is being drawn
  setInterval(() => { if (!ctx) return; const want = !on || core.getWorld() || performance.now() - last > 700 ? 0 : core.getActiveExhibit() ? 0.10 : 0.9; if (want !== level) { level = want; master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setTargetAtTime(want, ctx.currentTime, want > 0.5 ? 0.9 : 0.25); } }, 200);

  return { update, drip: () => plink(...SPOT.bucket, 430 + Math.random() * 60, 0.22, 0.10), get state() { return { on, ctx: ctx?.state || 'none', level, master }; } };
}
