import { Builder } from './kit.mjs';
const acc = {}; const orig = Builder.prototype.tri;
Builder.prototype.tri = function (a, b, c, ...r) { orig.call(this, a, b, c, ...r); const t = this.t[this.t.length - 1]; if (!t || t.tag) return; t.tag = 1;
  const l = [t.P[0].distanceTo(t.P[1]), t.P[1].distanceTo(t.P[2]), t.P[2].distanceTo(t.P[0])].map(x => Math.max(1, Math.ceil(x / t.L * 0.8))); const n = Math.max(1, l.sort((p, q) => q - p)[0] * l[1]);
  const s = new Error().stack.split('\n').filter(x => x.includes('jama-masjid')).map(x => x.match(/at (?:async )?(\S+ )?.*?:(\d+):\d+/)).map(m => (m[1] || '').trim().replace('buildJama', '') + ':' + m[2]); const k = s[0] + (s[0].includes('merlons') || s[0].includes('column') || s[0].includes('kiosk') || s[0].includes('dome') || s[0].includes('panelling') || s[0].includes('dado') ? '' : ''); acc[k] = (acc[k] || 0) + n; };
Error.stackTraceLimit = 40;
const { buildJama } = await import('./jama-masjid.mjs'); buildJama();
console.log(Object.entries(acc).sort((a, b) => b[1] - a[1]).slice(0, 34).map(([k, v]) => `${String(Math.round(v)).padStart(7)} ${k}`).join('\n'));
