// Fetches a baked mosque model and unpacks it off the main thread (format: tools/mosques/bake.mjs).
self.onmessage = async (e) => {
  try {
    const res = await fetch(e.data);
    if (!res.ok) throw new Error('model ' + res.status);
    const B = new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    const hl = new DataView(B.buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(B.subarray(4, 4 + hl)));
    const n = head.verts, m = head.idx, P = B.subarray(4 + hl, 4 + hl + n * 20), I = B.subarray(4 + hl + n * 20, 4 + hl + n * 20 + m * 2);
    const out = [8, 4, 4, 4].map(k => new Uint8Array(n * k));           // position+material · normal+light direction · uv · baked light
    let k = 0;
    for (const o of out) for (let c = 0, w = o.length / n; c < w; c++, k++) for (let i = 0, p = 0, q = k * n, j = c; i < n; i++, j += w) o[j] = p = (p + P[q + i]) & 255;
    const idx = new Uint16Array(m);
    for (const c of head.chunks) for (let i = c.i, p = 0; i < c.i + c.c; i++) idx[i] = p = (p + (I[i] | I[m + i] << 8)) & 65535;
    const co = 4 + hl + n * 20 + m * 2, cl = head.col.w * head.col.h / 8 * (head.col.levels || 1), col = B.slice(co, co + cl), vox = new Uint32Array(B.slice(co + cl).buffer);
    self.postMessage({ head, pos: out[0], nrm: out[1], uv: out[2], bake: out[3], idx, col, vox }, [...out.map(o => o.buffer), idx.buffer, col.buffer, vox.buffer]);
  } catch (err) { self.postMessage({ error: String(err) }); }
};
