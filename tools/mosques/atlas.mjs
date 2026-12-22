// Paint ornament.webp (distance-field ornament atlas) in headless Chrome:  SITE=<id> node atlas.mjs
import { open } from './chrome.mjs'; import { writeFileSync, mkdirSync } from 'node:fs'; import { SITE, outDir } from './sites.mjs';
const page = { 'jama-masjid': 'atlas.html', 'sultan-mosque': 'sultan-atlas.html' }[SITE], c = await open('tools/mosques/' + page); try { await c.until('window.done', 40000); console.log('font', await c.ev('window.fontOK'), c.log.join('\n'));
  const b = await c.ev(`new Promise(r => document.getElementById('c').toBlob(b => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(b); }, 'image/webp', 0.9))`); mkdirSync(outDir, { recursive: true }); writeFileSync(outDir + 'ornament.webp', Buffer.from(b, 'base64')); console.log((b.length * .75 / 1e6).toFixed(2), 'MB'); } finally { c.close(); }
process.exit(0);
