// Draws the looks' letters → public/images/raw/mashq.webp (needs network for the font):  node tools/look/art.mjs
import { open } from '../mosques/chrome.mjs'; import { writeFileSync, mkdirSync } from 'node:fs';
const out = new URL('../../public/images/raw/', import.meta.url); mkdirSync(out, { recursive: true });
for (const n of ['mashq']) { const c = await open(`tools/look/${n}.html`);
  try { await c.until('window.done', 40000); if (!await c.ev('window.fontOK')) throw new Error('fonts did not load');
    const b = await c.ev(`document.getElementById('c').toDataURL('image/webp', 0.7).split(',')[1]`); writeFileSync(new URL(n + '.webp', out), Buffer.from(b, 'base64')); console.log(n + '.webp', Math.round(b.length * 0.75 / 1024), 'KB');
  } finally { c.close(); } }
process.exit(0);
