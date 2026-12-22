import { SITE, LOAD } from './sites.mjs'; const { spec } = await LOAD[SITE]();
console.time('build'); const b = spec.build(); console.timeEnd('build'); console.log('raw tris', b.t.length);
console.time('weld'); const g = b.build(); console.timeEnd('weld'); console.log('verts', g.pos.length / 3, 'tris', g.idx.length / 3);
const c = {}; for (let i = 0; i < g.idx.length; i += 3) c[g.mat[g.idx[i]]] = (c[g.mat[g.idx[i]]] || 0) + 1; console.log(c);
let bad = 0; for (const v of g.pos) if (!isFinite(v)) bad++; for (const v of g.nor) if (!isFinite(v)) bad++; console.log('nan', bad);
