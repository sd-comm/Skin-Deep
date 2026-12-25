// Draws the shop signs of the street outside → public/mosques/whitechapel/signs.webp (needs network for the fonts):  node signs.mjs
import { open } from './chrome.mjs'; import { writeFileSync, mkdirSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
const dir = fileURLToPath(new URL('../../public/mosques/whitechapel/', import.meta.url)), c = await open('tools/mosques/signs.html'); mkdirSync(dir, { recursive: true });
try { await c.until('window.done', 60000); const b = Buffer.from(await c.ev(`document.getElementById('c').toDataURL('image/webp', .8).split(',')[1]`), 'base64'); writeFileSync(dir + 'signs.webp', b); console.log('signs.webp', Math.round(b.length / 1024), 'kB'); } finally { c.close(); } process.exit(0);
