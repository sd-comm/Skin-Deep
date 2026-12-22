// ── Signed distance field ── grey = distance to the drawn edge (±6 px); the runtime derives plain coverage from it.
// Edge pixels use their antialiased coverage for sub-pixel accuracy; exact Euclidean transform (Felzenszwalb).
export function sdf(x, N) { const SP = 6, img = x.getImageData(0, 0, N, N), px = img.data, INF = 1e10, out = new Float32Array(N * N), inn = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) { const a = px[i * 4] / 255; if (a <= 0.002) { out[i] = INF; inn[i] = 0; } else if (a >= 0.998) { out[i] = 0; inn[i] = INF; } else { const d = 0.5 - a; out[i] = d > 0 ? d * d : 0; inn[i] = d < 0 ? d * d : 0; } }
  const f = new Float64Array(N), v = new Uint16Array(N), z = new Float64Array(N + 1);
  const line = (g, o, st) => { for (let q = 0; q < N; q++) f[q] = g[o + q * st]; let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF; for (let q = 1; q < N; q++) { let s; do { const r = v[k]; s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = INF; } k = 0; for (let q = 0; q < N; q++) { while (z[k + 1] < q) k++; const r = v[k]; g[o + q * st] = f[r] + (q - r) * (q - r); } };
  for (const g of [out, inn]) { for (let i = 0; i < N; i++) line(g, i, N); for (let j = 0; j < N; j++) line(g, j * N, 1); }
  for (let i = 0; i < N * N; i++) { const d = Math.sqrt(inn[i]) - Math.sqrt(out[i]); px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = Math.max(0, Math.min(255, Math.round(127.5 + d / SP * 127.5))); }
  x.putImageData(img, 0, 0); }
