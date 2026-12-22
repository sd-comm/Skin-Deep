// Render the still that hangs in the hall's doorway:  node portal.mjs   (needs ffmpeg)
import { open } from './chrome.mjs'; import { execFileSync } from 'node:child_process'; import { unlinkSync } from 'node:fs'; import { fileURLToPath } from 'node:url'; import os from 'node:os'; import path from 'node:path';
import { SITE, LOAD, outDir } from './sites.mjs';
const { spec } = await LOAD[SITE](), out = outDir + 'portal.webp', tmp = path.join(os.tmpdir(), 'mosque-portal.png'), c = await open('tools/mosques/view.html?site=' + SITE, { w: 1650, h: 1120 });
try { await c.until('window.ready', 60000); await c.ev(spec.portal); await new Promise(r => setTimeout(r, 300)); await c.shot(tmp); execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', tmp, '-quality', '86', out]); unlinkSync(tmp); } finally { c.close(); } process.exit(0);
