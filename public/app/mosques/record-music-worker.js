// Composes a record off the main thread: { id } in, { id, L, R, sr } out as 16-bit samples
import { compose } from './record-music.js';
onmessage = (e) => { const { id } = e.data; try { const { L, R, sr } = compose(id), c = (a) => { const o = new Int16Array(a.length); for (let i = 0; i < o.length; i++) o[i] = Math.max(-1, Math.min(1, a[i])) * 32767; return o; }, l = c(L), r = c(R); postMessage({ id, L: l, R: r, sr }, [l.buffer, r.buffer]); } catch (err) { postMessage({ id, error: String(err) }); } };
