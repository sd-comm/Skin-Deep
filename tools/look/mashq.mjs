// Draws the raw look's practice-sheet texture → public/images/raw/mashq.webp (needs network for the Gulzar font):  node tools/look/mashq.mjs
import { open } from '../mosques/chrome.mjs'; import { writeFileSync, mkdirSync } from 'node:fs';
const out = new URL('../../public/images/raw/', import.meta.url), c = await open('tools/look/mashq.html');
try { await c.until('window.done', 40000); if (!await c.ev('window.fontOK')) throw new Error('Gulzar did not load');
  const b = await c.ev(`document.getElementById('c').toDataURL('image/webp', 0.8).split(',')[1]`); mkdirSync(out, { recursive: true }); writeFileSync(new URL('mashq.webp', out), Buffer.from(b, 'base64')); console.log('mashq.webp', Math.round(b.length * 0.75 / 1024), 'KB');
} finally { c.close(); } process.exit(0);
