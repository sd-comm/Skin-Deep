// Photographs the raw look (?look=raw) and times it against the others.   node tools/look/raw.mjs outDir   (MOBILE=1 for a phone, PERF=1 to only time it, LOOK=hours or LOOK=plain for the others, Q=&spot=ff4f1f for another ink)
import { open } from '../mosques/chrome.mjs'; import { mkdirSync } from 'node:fs';
const dir = process.argv[2], mob = !!process.env.MOBILE, look = process.env.LOOK ?? 'raw', sl = (ms) => new Promise(r => setTimeout(r, ms)); mkdirSync(dir, { recursive: true });
const c = await open(`public/index.html?look=${look}${process.env.Q || ''}${process.env.PERF ? '&goto=crate' : ''}`, mob ? { w: 390, h: 844, dpr: 2, mobile: true } : { w: 1600, h: 900 });
const key = async (code) => { for (const type of ['keyDown', 'keyUp']) { await c.cdp('Input.dispatchKeyEvent', { type, code, key: code === 'Space' ? ' ' : code, windowsVirtualKeyCode: { Space: 32, Escape: 27, ArrowRight: 39, ArrowLeft: 37, KeyW: 87 }[code] }); await sl(130); } };
const at = async (x, z, face) => { await c.ev(`K.player.position.set(${x}, 0, ${z}), 0`); if (face !== undefined) await turn(face); await sl(1500); };
const turn = async (want) => { await c.ev(`new Promise(r => { const f = () => { let d = (${want} - K.getYaw()) % 6.2832; if (d > 3.1416) d -= 6.2832; if (d < -3.1416) d += 6.2832; K.keys.ArrowLeft = d > 0.04; K.keys.ArrowRight = d < -0.04; Math.abs(d) <= 0.04 ? r(0) : requestAnimationFrame(f); }; f(); })`); };
const fps = (ms) => c.ev(`new Promise(r => { K.keys.ArrowLeft = true; const a = []; let l = performance.now(); const e = l + ${ms}, f = (n) => { a.push(n - l); l = n; if (n < e) return requestAnimationFrame(f); K.keys.ArrowLeft = false; a.splice(0, 3); a.sort((x, y) => x - y); r('median ' + a[a.length >> 1].toFixed(1) + ' ms, 95th ' + a[Math.floor(a.length * .95)].toFixed(1) + ' ms, dpr ' + K.renderer.getPixelRatio()); }; requestAnimationFrame(f); })`);
try { if (mob) await c.cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
  await c.until("document.readyState === 'complete' && !document.getElementById('splash')", 30000); await c.ev("import('/public/app/core.js').then(m => { window.K = m.core; }), 0"); await c.until('!!window.K');
  if (process.env.PERF) { await sl(9000); await at(4, 3); console.log(`look=${look || 'usual'} turning:`, await fps(5000)); c.close(); process.exit(0); }
  await sl(1800); await c.shot(dir + '/1-dark.jpg');
  if (!mob) { for (const k of ['ArrowRight', 'ArrowLeft']) { await key(k); await sl(700); } await key('KeyW'); await sl(900); }
  await at(0, -2.2); await c.shot(dir + '/2-centre.jpg'); await key('Space'); await sl(1500); await c.shot(dir + '/3-welcome.jpg'); await key('Space'); await sl(1400); await c.shot(dir + '/4-reveal.jpg'); await sl(5000);
  await at(3, 2, 0.6); await c.shot(dir + '/5-hall.jpg'); await at(0, 8, Math.PI); await c.shot(dir + '/6-across.jpg'); await at(-7, -8.5, -2.36); await c.shot(dir + '/7-piece.jpg'); await at(0, 13, 0); await c.shot(dir + '/8-doors.jpg'); await at(11.4, 17.2, 0.25); await c.shot(dir + '/8b-corner.jpg'); await at(-15, 6, -1.57); await c.shot(dir + '/8c-side.jpg');
  await at(-9.5, -9.5, -2.36); await key('Space'); await sl(3500); await c.shot(dir + '/9-photos.jpg'); await key('Escape'); await sl(2500);
  console.log('WebGL error', await c.ev('K.renderer.getContext().getError()')); console.log(c.log.filter(l => /error|EXC|warn/i.test(l)).slice(0, 12).join('\n').slice(0, 3000));
} finally { c.close(); } process.exit(0);
