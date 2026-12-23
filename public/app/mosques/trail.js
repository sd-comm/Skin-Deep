// ══ THE TRAIL ══ — chevrons along the ground, from the visitor's feet to the nearest marker not opened yet. It finds its own way round
// tanks, piers and up steps, and draws itself afresh when the visitor wanders off it.
import { S } from './stone.js';
const THREE = window.THREE, { hypot, min, max, floor, abs, ceil } = Math, clamp = (v, a, b) => max(a, min(b, v));
const GAP = 1.1, MOST = 110, R = 0.55;                          // metres between chevrons; the longest trail; how clear of the walls it keeps

export function makeTrail({ scene, owned, hideInMirror, floorAt, clear }, stops) {
  // ── Finding a way ── A* over a one-metre grid, then pulled straight. A kerb is as high as a visitor can step (mosque.js), and costs a detour
  const pass = (ax, az, bx, bz, rise = 0.67) => { const n = ceil(hypot(bx - ax, bz - az) / 0.25); let y = floorAt(ax, az); for (let i = 1; i <= n; i++) { const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n, h = floorAt(x, z); if (h < -4 || abs(h - y) > rise || !clear(x, z, 0, R)) return false; y = h; } return true; };
  function route(from, to) {
    const x0 = floor(min(from.x, to.x)) - 24, z0 = floor(min(from.z, to.z)) - 24, w = ceil(abs(from.x - to.x)) + 50, h = ceil(abs(from.z - to.z)) + 50, N = w * h, cost = new Float32Array(N).fill(1e9), prev = new Int32Array(N).fill(-1), done = new Uint8Array(N), X = (i) => x0 + i % w + 0.5, Z = (i) => z0 + floor(i / w) + 0.5, near = (i) => hypot(X(i) - to.x, Z(i) - to.z);
    const heap = [], push = (i, k) => { heap.push([k, i]); let c = heap.length - 1; while (c && heap[c][0] < heap[(c - 1) >> 1][0]) { const p = (c - 1) >> 1;[heap[c], heap[p]] = [heap[p], heap[c]]; c = p; } }, pop = () => { const top = heap[0], e = heap.pop(); if (heap.length) { heap[0] = e; for (let c = 0; ;) { let m = c; for (const k of [2 * c + 1, 2 * c + 2]) if (k < heap.length && heap[k][0] < heap[m][0]) m = k; if (m === c) break;[heap[c], heap[m]] = [heap[m], heap[c]]; c = m; } } return top[1]; };
    const s = (floor(from.z) - z0) * w + floor(from.x) - x0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const i = s + dz * w + dx; if (pass(from.x, from.z, X(i), Z(i))) { cost[i] = hypot(X(i) - from.x, Z(i) - from.z); push(i, cost[i] + near(i)); } }
    let end = -1; while (heap.length) { const i = pop(); if (done[i]) continue; done[i] = 1; if (near(i) < 1.5) { end = i; break; }
      const cx = i % w; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dz || cx + dx < 0 || cx + dx >= w) continue; const j = i + dz * w + dx; if (j < 0 || j >= N || done[j]) continue; const c = cost[i] + hypot(dx, dz) + 6 * max(0, abs(floorAt(X(i), Z(i)) - floorAt(X(j), Z(j))) - 0.3); if (c < cost[j] && pass(X(i), Z(i), X(j), Z(j))) { cost[j] = c; prev[j] = i; push(j, c + near(j)); } } }
    if (end < 0) return null; const p = [[to.x, to.z]]; for (let i = end; i >= 0; i = prev[i]) p.push([X(i), Z(i)]); p.push([from.x, from.z]); p.reverse();
    const out = [p[0]]; for (let i = 0; i < p.length - 1;) { let j = min(p.length - 1, i + 48); while (j > i + 1 && !pass(...p[i], ...p[j], 0.24)) j--; out.push(p[j]); i = j; } return out;
  }

  // ── Chevrons ──
  const g = new THREE.InstancedBufferGeometry(), iA = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4), iB = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 2), 2), u = { uTime: S.uTime, uGo: { value: 0 }, uFrom: { value: 0 }, uTo: { value: 0 } };
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); g.setIndex([0, 2, 1, 0, 3, 2]); g.setAttribute('iA', iA); g.setAttribute('iB', iB); g.instanceCount = 0;      // iA: x, y, z, distance along;  iB: heading
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: THREE.DoubleSide, uniforms: u,
    vertexShader: 'attribute vec4 iA; attribute vec2 iB; varying vec2 vQ; varying float vS; void main() { vQ = position.xz; vS = iA.w; vec2 f = iB, r = vec2(-f.y, f.x); vec2 q = r * position.x * 0.50 + f * position.z * 0.50; gl_Position = projectionMatrix * viewMatrix * vec4(iA.x + q.x, iA.y, iA.z + q.y, 1.0); }',
    fragmentShader: `varying vec2 vQ; varying float vS; uniform float uTime, uGo, uFrom, uTo;
      void main() { float x = abs(vQ.x), d = vQ.y + x * 0.78 - 0.18, e = fwidth(d), b = smoothstep(0.24 + e, 0.24 - e, abs(d)) * smoothstep(0.92, 0.92 - fwidth(x) - 0.01, x), rim = smoothstep(0.35 + e, 0.35 - e, abs(d)) * smoothstep(1.0, 0.98 - fwidth(x), x), wave = pow(0.5 + 0.5 * cos((vS * 0.155 - uTime * 0.8) * 6.28318), 3.0);
        float a = uGo * smoothstep(uFrom + 0.9, uFrom + 1.9, vS) * smoothstep(uFrom + 22.0, uFrom + 13.0, vS) * smoothstep(uTo, uTo - 0.8, vS);
        gl_FragColor = vec4(mix(vec3(0.20, 0.09, 0.05), mix(vec3(0.95, 0.87, 0.66), vec3(1.0, 0.98, 0.90), wave), b), a * max(b * (0.62 + 0.38 * wave), rim * 0.40)); }` });      // cream with a dark edge: it has to read on red stone, on white marble and on the carpets
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 2; scene.add(mesh); hideInMirror.push(mesh); owned.push(g, m);

  let path = [], goal = null, show = 0, wait = 0, lost = false;
  function lay(from, stop) {
    const r = route(from, stop); path = []; goal = stop; g.instanceCount = 0; if (!r) return;
    let left = 0, s = 0; for (let i = 0; i < r.length - 1; i++) { const [ax, az] = r[i], [bx, bz] = r[i + 1], L = hypot(bx - ax, bz - az); while (left <= L && path.length < MOST) { path.push([ax + (bx - ax) * left / L, az + (bz - az) * left / L]); left += GAP; } left -= L; }
    const soft = path.map((p, i) => { let x = 0, z = 0, n = 0; for (let k = -2; k <= 2; k++) { const q = path[i + k]; if (q) { x += q[0]; z += q[1]; n++; } } x /= n; z /= n; return i > 1 && i < path.length - 2 && clear(x, z, 0, R) ? [x, z] : p; }); path = soft;       // corners turned, not cut
    path.forEach(([x, z], i) => { const a = path[max(0, i - 1)], b = path[min(path.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = hypot(dx, dz) || 1; iA.setXYZW(i, x, floorAt(x, z) + 0.035, z, s); iB.setXY(i, dx / l, dz / l); s += GAP; }); iA.needsUpdate = iB.needsUpdate = true; g.instanceCount = path.length; u.uTo.value = s - stop.r * 0.72;
  }
  return {
    route, get goal() { return goal; }, get finished() { return stops.every(s => s.marker.done); }, get path() { return path; }, get show() { return show; },
    update(dt, busy) {
      const o = S.uOrb.value; if (o.y < -50) return; wait -= dt;
      let best = null, bd = 1e9; for (const s of stops) if (!s.marker.done) { const d = hypot(o.x - s.x, o.z - s.z) * (s === goal ? 0.7 : 1); if (d < bd) { bd = d; best = s; } }      // it keeps to one goal until another is clearly nearer
      let k = 0, kd = 1e9; path.forEach((p, i) => { const d = hypot(o.x - p[0], o.z - p[1]); if (d < kd) { kd = d; k = i; } });
      if (best !== goal || kd > 3.2) lost = true; const want = best && !busy && !lost && path.length; show = clamp(show + (want ? dt / 0.6 : -dt / 0.3), 0, 1);
      if (lost && best && !busy && show <= 0 && wait <= 0) { lay(o, best); wait = path.length ? 0.9 : 5; lost = false; u.uFrom.value = 0; k = 0; }
      if (path.length && !lost) u.uFrom.value += (k * GAP - u.uFrom.value) * (1 - Math.exp(-dt * 6)); u.uGo.value = show * show * (3 - 2 * show); mesh.visible = show > 0;
    },
  };
}
