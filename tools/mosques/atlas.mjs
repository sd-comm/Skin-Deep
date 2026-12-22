// Paint ornament.webp (distance-field ornament atlas) in headless Chrome:  node atlas.mjs
import { open } from './chrome.mjs'; import { writeFileSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
const c = await open('tools/mosques/atlas.html'); try { await c.until('window.done', 30000); console.log('font', await c.ev('window.fontOK'), c.log.join('\n'));
  const b = await c.ev(`new Promise(r => document.getElementById('c').toBlob(b => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(b); }, 'image/webp', 0.9))`); const out = fileURLToPath(new URL('../../public/mosques/jama-masjid/ornament.webp', import.meta.url)); writeFileSync(out, Buffer.from(b, 'base64')); console.log((b.length * .75 / 1e6).toFixed(2), 'MB'); } finally { c.close(); }
process.exit(0);
