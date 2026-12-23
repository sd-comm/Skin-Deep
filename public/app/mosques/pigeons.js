// ══ PIGEONS ══ — a living flock for any mosque courtyard: it feeds on scattered grain, parts for the visitor, and on
// launch() bursts up into a wheeling ring; land() brings it down again. Knows nothing about what the ring is for.
//
// Thirty times a second each bird is steered (tick): it always moves by its own velocity, whatever it is doing, so no
// change of mind can make it jump. The GPU blends between the last two ticks and does all the posing (pigeon-model.js).
import { S, COMMON } from './stone.js';
import { sky, LIGHT } from './light.js';
import { pigeonGeometry, pigeonMaterial, pigeonDepth, LIT, POSE, FLOATS } from './pigeon-model.js';
const THREE = window.THREE, TICK = 1 / 30, G = 9.81, TAU = Math.PI * 2;
const { sin, cos, min, max, abs, hypot, atan2, sqrt, floor, exp, PI } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const GROUND = 0, START = 1, BURST = 2, RING = 3, LANDING = 4, HOP = 5;

// How much light arrives from the sky and off the sunlit paving, by which way a surface faces
export function ambient(L, albedo = [0.34, 0.165, 0.12]) {
  const up = [0, 0, 0], side = [0, 0, 0], c = [0, 0, 0], n = 24, m = 48; for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) { const y = (j + 0.5) / n, r = sqrt(1 - y * y), a = i / m * TAU, w = TAU / (n * m); sky(L, cos(a) * r, y, sin(a) * r, c); for (let k = 0; k < 3; k++) { up[k] += c[k] * y * w; side[k] += c[k] * r / PI * w; } }
  const down = albedo.map((q, k) => q * (up[k] + L.E[k] * L.dir[1])); { const g = (down[0] + down[1] + down[2]) / 3; for (let k = 0; k < 3; k++) down[k] += (g - down[k]) * 0.45; }      // the eye balances out much of the red
  return { up: new THREE.Vector3(...up), side: new THREE.Vector3(...side.map((q, k) => q + down[k] * 0.5)), down: new THREE.Vector3(...down) };
}

//   at { x, z }     middle of the grain            spread [rx, rz]   how far the crowd reaches
//   bowls [[x, z]]  terracotta water bowls          avoid [[x, z, r]] posts the birds steer round in the air
//   ring { r0, r1, y0, y1 }  inner and outer radius, bottom and top
export function makeFlock({ renderer, scene, owned, lite, hideInMirror, site }, { at, spread = [1.9, 1.5], count, bowls = [], avoid = [], ring = { r0: 7.75, r1: 9.2, y0: 0.95, y1: 3.65 } }) {
  const n = count || (lite ? 36 : 54), rnd = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(4711), gauss = () => sqrt(-2 * Math.log(1 - rnd() * 0.9999)) * cos(rnd() * TAU), F = (k = 1) => new Float32Array(n * k);
  const amb = ambient(LIGHT[site]);

  // ── State ──
  const px = F(), py = F(), pz = F(), vx = F(), vy = F(), vz = F(), yaw = F(), pitch = F(), bank = F(), open = F(), amp = F(), beat = F(), step = F(), gait = F(), peck = F(), fan = F(), tuck = F(), head = F(), swept = F();
  const mode = new Uint8Array(n), tm = F(), act = new Uint8Array(n), reps = F(), tx = F(), tz = F(), hx = F(), hz = F(), sp = F(), seed = F(), plume = F(), size = F(), shade = F(), ringR = F(), ringY = F(), ringV = F(), lag = F(), team = new Uint8Array(n), glide = F(), dur = F(), age = F(), wx = F(), wz = F();
  const near2 = (x, z, r2, not = -1) => { for (let i = 0; i < n; i++) { const dx = px[i] - x, dz = pz[i] - z; if (i !== not && dx * dx + dz * dz < r2 && py[i] < 0.3) return true; } return false; };
  // A few loose groups round the grain, and some off on their own
  const CL = [[0, 0.1, 0.42, 0.40, 0.28], [-1.35, 0.75, 0.34, 0.34, 0.20], [1.30, -0.75, 0.36, 0.34, 0.20], [0.75, 1.35, 0.26, 0.24, 0.12], [0, 0, 1.75, 1.7, 0.20]], spot = (o) => { let q = rnd(), c = CL[0]; for (const k of CL) { c = k; if ((q -= k[4]) < 0) break; } o[0] = at.x + (c[0] + gauss() * c[2] * 0.92) * spread[0]; o[1] = at.z + (c[1] + gauss() * c[3] * 0.92) * spread[1]; }, tmp = [0, 0];
  px.fill(1e6); const coats = Array.from({ length: n }, (_, i) => { const q = (i + 0.5) / n; return q < 0.44 ? 0 : q < 0.70 ? 1 : q < 0.82 ? 2 : q < 0.91 ? 3 : 4; }); for (let i = n - 1; i > 0; i--) { const j = floor(rnd() * (i + 1)); [coats[i], coats[j]] = [coats[j], coats[i]]; }      // every plumage gets its share, however few they are
  for (let i = 0; i < n; i++) {
    for (let k = 0, r = 0.36; k < 40; k++, r *= 0.985) { spot(tmp); if (!near2(tmp[0], tmp[1], r * r) && !bowls.some(b => hypot(b[0] - tmp[0], b[1] - tmp[1]) < 0.3)) break; }
    px[i] = hx[i] = tmp[0]; pz[i] = hz[i] = tmp[1]; yaw[i] = rnd() * TAU; seed[i] = rnd(); size[i] = 0.91 + 0.17 * rnd(); shade[i] = 0.80 + 0.36 * rnd(); plume[i] = coats[i];
    tm[i] = rnd() * 2; act[i] = rnd() < 0.6 ? 1 : 0; pitch[i] = 0.3; beat[i] = rnd() * TAU; step[i] = rnd() * TAU; ringR[i] = ring.r0 + (ring.r1 - ring.r0) * rnd(); ringY[i] = clamp(gauss(), -2, 2) * 0.24; ringV[i] = 6.0 + 0.5 * rnd(); lag[i] = clamp(gauss(), -2, 2) * 0.15; glide[i] = -rnd() * 3;
  }

  let T = 0, aloft = false, cx = at.x, cz = at.z, vsy = 0, ox = 0, oz = 1e3, osp = 0, ovx = 0, ovz = 0, camx = 0, camy = 99, camz = 0, launched = -99, up = 0;
  const screens = [];                                           // upright things hanging in the air to fly round: { on, x, y, z, ax, az (which way it runs), hw, hh }
  // Up there they fly in small loose groups strung right round the circle, so no side is empty for long
  const TEAMS = lite ? 7 : 9, turn = (a) => a - TAU * Math.round(a / TAU), teamY = (g) => ring.y0 + (ring.y1 - ring.y0) * [0.98, 0.45, 0.86][g % 3];      // two in three skim the top of what they circle, where they can be seen over it
  let lead = 0, led = false;
  const DIR = -1;                                               // everyone wheels the same way round

  // Fly towards a wanted velocity; k is how briskly, cap the strongest pull in m/s². fx, fz: extra pull (holding a circle)
  function fly(i, wvx, wvy, wvz, k, cap, fx, fz, effort, hz_, nose) {
    let ax = (wvx - vx[i]) * k + fx, ay = (wvy - vy[i]) * k, az = (wvz - vz[i]) * k;
    // room for the visitor and for the eye that follows them
    for (let q = 0; q < 2; q++) { const dx = px[i] - (q ? camx : ox), dy = py[i] + 0.1 - (q ? camy : vsy + 0.55), dz = pz[i] - (q ? camz : oz), d2 = dx * dx + dy * dy + dz * dz, R = q ? 2.1 : 1.7; if (d2 < R * R) { const d = sqrt(d2) + 1e-3, s = 46 * (1 - d / R) / d; ax += dx * s; ay += dy * s * 0.5; az += dz * s; } }
    for (const o of avoid) { const dx = px[i] - o[0], dz = pz[i] - o[1], R = o[2] + 1.0, d2 = dx * dx + dz * dz; if (d2 < R * R) { const d = sqrt(d2) + 1e-3, s = 40 * (1 - d / R) / d; ax += dx * s; az += dz * s; } }
    for (const o of screens) if (o.on) { const dy = abs(py[i] + 0.1 - o.y) - o.hh; if (dy > 0.5) continue; const dx = px[i] - o.x, dz = pz[i] - o.z, u = clamp(dx * o.ax + dz * o.az, -o.hw, o.hw), ex = dx - u * o.ax, ez = dz - u * o.az, d = hypot(ex, ez) + 1e-3, R = 1.15; if (d < R) { const s = 95 * (1 - d / R) * (1 - max(0, dy) * 2) / d; cap = max(cap, 21 + 20 * (1 - d / R)); ax += ex * s; az += ez * s; } }
    const m = hypot(ax, ay, az); if (m > cap) { const s = cap / m; ax *= s; ay *= s; az *= s; }
    vx[i] += ax * TICK; vy[i] += ay * TICK; vz[i] += az * TICK; px[i] += vx[i] * TICK; py[i] += vy[i] * TICK; pz[i] += vz[i] * TICK; if (py[i] < 0) { py[i] = 0; if (vy[i] < 0) vy[i] = 0; }
    const hs = hypot(vx[i], vz[i]); if (hs > 0.5) { let d = atan2(vx[i], vz[i]) - yaw[i]; d -= TAU * Math.round(d / TAU); yaw[i] += clamp(d * 0.34, -0.36, 0.36); }
    const lat = ax * cos(yaw[i]) - az * sin(yaw[i]); bank[i] += (clamp(Math.atan(lat / G) * min(1, hs / 3), -1.15, 1.15) - bank[i]) * 0.22;
    pitch[i] += (clamp(nose + 0.62 * (1 - min(1, hs / 4.2)) + vy[i] * 0.075, -0.45, 1.05) - pitch[i]) * 0.2;
    amp[i] += (effort - amp[i]) * 0.24; beat[i] += TAU * hz_ * TICK * (0.93 + 0.14 * seed[i]); open[i] = min(1, open[i] + TICK / 0.13); swept[i] += ((effort < 0.12 ? 0.22 : 0.05) - swept[i]) * 0.2; head[i] *= 0.8; peck[i] *= 0.7; gait[i] *= 0.7;
  }
  const settle = (i, idle) => { mode[i] = GROUND; act[i] = 0; tm[i] = idle; sp[i] = 0; };
  const hop = (i, x, z, d) => { mode[i] = HOP; tx[i] = x; tz[i] = z; dur[i] = tm[i] = d; };

  function onGround(i) {
    const dx = px[i] - ox, dz = pz[i] - oz, d2 = dx * dx + dz * dz, reach = 1.25 + 0.16 * osp; tm[i] -= TICK;
    if (d2 < reach * reach && vsy < 0.4) {                      // someone is coming: step aside, or flutter if they are quick
      const d = sqrt(d2) + 1e-3, side = ovx * dz - ovz * dx > 0 ? -1 : 1; let ax = dx / d, az = dz / d; if (osp > 0.4) { ax += -ovz / osp * side * -0.9; az += ovx / osp * side * -0.9; const q = hypot(ax, az) || 1; ax /= q; az /= q; }
      if (osp > 2.2 && d < 0.75 + 0.13 * osp && rnd() < 0.5) { const L = 1.1 + rnd() * 1.3; hop(i, px[i] + ax * L, pz[i] + az * L, 0.55 + rnd() * 0.35); return; }
      act[i] = 2; tx[i] = px[i] + ax * 1.2; tz[i] = pz[i] + az * 1.2; tm[i] = 0.35 + rnd() * 0.4; sp[i] = min(1.15, 0.35 + (reach - d) * 0.9 + osp * 0.12);
    } else if (tm[i] <= 0) {
      const far = hypot(px[i] - hx[i], pz[i] - hz[i]), q = rnd();
      if (far > 1.6 && q < 0.7) { act[i] = 2; tx[i] = hx[i] + gauss() * 0.4; tz[i] = hz[i] + gauss() * 0.4; tm[i] = 1.5 + rnd() * 2.5; sp[i] = 0.30 + rnd() * 0.22; }
      else if (q < 0.60) { act[i] = 1; reps[i] = 1 + floor(rnd() * 5); tm[i] = reps[i] * 0.42; }
      else if (q < 0.80) { const a = yaw[i] + gauss() * 0.9, L = 0.25 + rnd() * 0.8; act[i] = 2; tx[i] = px[i] + sin(a) * L; tz[i] = pz[i] + cos(a) * L; if (near2(tx[i], tz[i], 0.03, i)) { act[i] = 0; } tm[i] = 0.6 + rnd() * 2; sp[i] = 0.20 + rnd() * 0.24; }
      else if (q < 0.835) { act[i] = 3; tm[i] = 1.8 + rnd() * 3; }
      else if (q < 0.845) { const a = rnd() * TAU, L = 0.7 + rnd() * 1.6; hop(i, px[i] + sin(a) * L, pz[i] + cos(a) * L, 0.6 + rnd() * 0.5); return; }
      else { act[i] = 0; tm[i] = 0.4 + rnd() * 2.2; tx[i] = (rnd() - 0.5) * 1.7; }
    }
    let want = 0, nose = 0.36, pk = 0, hd = 0;
    if (act[i] === 2) { const ex = tx[i] - px[i], ez = tz[i] - pz[i], L = hypot(ex, ez); if (L < 0.06) { act[i] = 0; tm[i] = min(tm[i], 0.3); tx[i] = 0; } else { let d = atan2(ex, ez) - yaw[i]; d -= TAU * Math.round(d / TAU); const w = sp[i] > 0.6 ? 0.34 : 0.17; yaw[i] += clamp(d * 0.3, -w, w); want = sp[i] * max(0.12, cos(d)); nose = 0.20; } }
    else if (act[i] === 1) { nose = -0.10; const f = (tm[i] / 0.42) % 1; pk = 0.62 + 0.38 * sin(f * PI) ** 2; if (tm[i] < 0.12) pk *= max(0, tm[i] / 0.12); }
    else if (act[i] === 3) { pk = -1; nose = 0.26; }
    else hd = abs(tx[i]) < 1 ? tx[i] : 0;
    // after touching down there is still some way on; walking feet carry it off
    const e = 0.24, fx = sin(yaw[i]) * want, fz = cos(yaw[i]) * want; vx[i] += (fx - vx[i]) * e; vz[i] += (fz - vz[i]) * e; vy[i] = 0; py[i] = 0;
    if (act[i] === 2 || (i + floor(T * 30)) % 6 === 0) for (let j = 0, X = px[i], Z = pz[i]; j < n; j++) { const ddx = X - px[j]; if (ddx > 0.2 || ddx < -0.2 || j === i) continue; const ddz = Z - pz[j], q = ddx * ddx + ddz * ddz; if (q < 0.034 && py[j] < 0.2) { const d = sqrt(q) + 1e-3, s = (0.185 - d) * (act[i] === 2 ? 0.9 : 1.6); vx[i] += ddx / d * s; vz[i] += ddz / d * s; } }
    px[i] += vx[i] * TICK; pz[i] += vz[i] * TICK;
    const g = hypot(vx[i], vz[i]); gait[i] += (min(1, g * 5) - gait[i]) * 0.35; step[i] += min(0.9, PI * g / 0.068 * TICK);
    pitch[i] += (nose - pitch[i]) * 0.22; bank[i] *= 0.7; peck[i] += (pk - peck[i]) * (pk > 0 ? 0.55 : 0.25); head[i] += (hd - head[i]) * 0.45; open[i] = max(0, open[i] - TICK / 0.22); amp[i] *= 0.72; fan[i] *= 0.8; tuck[i] = max(0, tuck[i] - TICK / 0.12); swept[i] += (0.7 - swept[i]) * 0.2;
  }

  function tick() {
    T += TICK;
    const gather = smooth(0.2, 1.6, T - launched);
    if (aloft && !led && T - launched > 1.5) { let x = 0, y = 0; for (let i = 0; i < n; i++) { const a = atan2(px[i] - cx, pz[i] - cz) - team[i] / TEAMS * TAU; x += cos(a); y += sin(a); } lead = atan2(y, x); led = true; }      // take the groups from wherever the scatter left them
    lead = turn(lead + DIR * 6.25 / ((ring.r0 + ring.r1) / 2) * TICK); up = 0;
    for (let i = 0; i < n; i++) {
      let m = mode[i]; age[i] += TICK;
      if (m === START) { tm[i] -= TICK; peck[i] *= 0.6; pitch[i] += (0.55 - pitch[i]) * 0.25; vx[i] *= 0.8; vz[i] *= 0.8; px[i] += vx[i] * TICK; pz[i] += vz[i] * TICK; gait[i] *= 0.7; if (tm[i] <= 0) { mode[i] = m = BURST; tm[i] = dur[i]; beat[i] = PI * 0.5 + TAU * floor(beat[i] / TAU); } else continue; }
      if (m === GROUND) { onGround(i); continue; }
      up++;
      if (m === BURST) {                                        // straight up and away, wings clapping overhead
        tm[i] -= TICK; fly(i, wx[i], 3.0 + 1.7 * seed[i], wz[i], 5.5, 24, 0, 0, 1, 9.2, 0.45); fan[i] += (1 - fan[i]) * 0.35; tuck[i] = min(1, tuck[i] + TICK / 0.5); if (tm[i] <= 0) { mode[i] = RING; age[i] = 0; }
      } else if (m === RING) {
        const dx = px[i] - cx, dz = pz[i] - cz, r = hypot(dx, dz) + 1e-3, ux = dx / r, uz = dz / r, th = atan2(dx, dz), s = seed[i] * TAU, g = min(1, age[i] / 1.1);
        const R = max(ring.r0 - 0.1, ringR[i] + 0.28 * sin(0.37 * T + team[i] * 1.7) + 0.25 * sin(0.7 * T + s * 3)), Y = max(0.8, teamY(team[i]) + ringY[i] + 0.16 * sin(0.41 * T + team[i] * 2.9) + 0.18 * sin(0.9 * T + s * 5)), late = led ? turn(lead + team[i] / TEAMS * TAU + lag[i] + 0.10 * sin(0.23 * T + s * 9) + 0.14 * sin(0.31 * T + team[i] * 2.1) - th) * DIR : 0, v = ringV[i] * (1 + 0.10 * sin(0.6 * T + s * 7) + clamp(late * 0.55, -0.26, 0.34)), out = clamp((R - r) * 1.9, -2.6, 5.4), tan = v * (0.35 + 0.65 * g) * smooth(0.5, 5, r);
        glide[i] += TICK; if (glide[i] > 0.35 + seed[i] * 0.9) glide[i] = -(0.9 + rnd() * 3.2); const coast = glide[i] > 0 && Y - py[i] < 0.5 && gather > 0.9, cen = r > 5 ? -v * v / r * smooth(5, 7.4, r) : 0, shut = r < 7.1 && screens.some(o => o.on && o.hw > 0.6), cl = shut ? clamp((4.3 - py[i]) * 4, 0, 5) : clamp((Y - py[i]) * 1.7, -1.9, 3.0);      // caught inside: up and over the top
        let sx = 0, sy = 0, sz = 0; for (let j = 0; j < n; j++) if (j !== i && mode[j] === RING) { const ex = px[i] - px[j], ey = py[i] - py[j], ez = pz[i] - pz[j], q = ex * ex + ey * ey * 1.4 + ez * ez; if (q < 0.64) { const d = sqrt(q) + 0.02, w = (0.8 - d) * 3.2 / d; sx += ex * w; sy += ey * w; sz += ez * w; } }      // elbow room
        fly(i, ux * out + uz * DIR * tan + sx, cl + sy, uz * out - ux * DIR * tan + sz, 1.6 + 1.7 * g, 21, ux * cen, uz * cen, coast ? 0.03 : clamp(0.50 + cl * 0.16 + (1 - g) * 0.4, 0.4, 1), 6.1 + (1 - g) * 2.4 + max(0, cl) * 0.5, 0.05); fan[i] += (0.10 - fan[i]) * 0.1; tuck[i] = min(1, tuck[i] + TICK / 0.4);
        if (!aloft && (tm[i] -= TICK) <= 0) { mode[i] = LANDING; age[i] = 0; pickHome(i); }
      } else if (m === LANDING) {                               // down in a widening-then-tightening spiral, then stall over the spot
        const dx = hx[i] - px[i], dz = hz[i] - pz[i], d = hypot(dx, dz) + 1e-3, w = 1.25 * smooth(1.2, 6.5, d) * DIR * (age[i] < 5 ? 1 : 0.3), c = cos(w), s = sin(w), v = clamp(d * 1.25 + 0.35, 0.35, 5.6), flare = smooth(2.2, 0.5, d) * smooth(2.2, 0.8, py[i]), yT = d > 0.4 ? min(ringY[i], 0.10 + 0.34 * d) : -0.2;
        fly(i, (dx * c + dz * s) / d * v, clamp((yT - py[i]) * 2.0, -2.3 + 1.2 * flare, 1.6), (dz * c - dx * s) / d * v, 3.2 + 1.5 * flare, 17, 0, 0, flare > 0.15 ? 0.55 + 0.4 * flare : py[i] - yT > 0.25 ? 0.06 : 0.45, 6.2 + 2.4 * flare, 0.05 + 0.40 * flare); fan[i] += (flare - fan[i]) * 0.25; if (flare > 0.3) tuck[i] = max(0, tuck[i] - TICK / 0.25);
        if (py[i] < 0.02 && d < 0.5) settle(i, 0.3 + rnd() * 1.4);
      } else {                                                  // HOP: a short flutter to somewhere close
        tm[i] -= TICK; const q = 1 - tm[i] / dur[i], rem = max(tm[i], 0.14), yT = (0.22 + 0.5 * dur[i] * seed[i]) * sin(PI * clamp(q + 0.12, 0, 1)); fly(i, (tx[i] - px[i]) / rem, clamp((yT - py[i]) * 7, -2.2, 2.4), (tz[i] - pz[i]) / rem, 7, 24, 0, 0, 0.95, 9, 0.25); fan[i] += (0.9 - fan[i]) * 0.3; tuck[i] = max(0, tuck[i] - TICK / 0.2);
        if (q > 0.85 && py[i] < 0.02) settle(i, 0.2 + rnd()); else if (tm[i] < -0.6) tm[i] = 0;
      }
    }
  }
  function pickHome(i) {                                        // its old place, unless the visitor or another bird has it now
    for (let k = 0; k < 12; k++) { const x = hx[i], z = hz[i]; if (hypot(x - ox, z - oz) > 1.5 && !near2(x, z, 0.05, i)) return; spot(tmp); hx[i] = tmp[0]; hz[i] = tmp[1]; }
  }

  // ── Drawing ── three levels of detail, each with its own slice of instances rewritten once a tick
  const keyA = F(16), keyB = F(16); let prev = keyA, cur = keyB;
  const snap = (K) => { for (let i = 0, o = 0; i < n; i++, o += 16) { K[o] = px[i]; K[o + 1] = py[i]; K[o + 2] = pz[i]; K[o + 3] = yaw[i]; K[o + 4] = pitch[i]; K[o + 5] = bank[i]; K[o + 6] = open[i]; K[o + 7] = amp[i]; K[o + 8] = beat[i]; K[o + 9] = step[i]; K[o + 10] = gait[i]; K[o + 11] = peck[i]; K[o + 12] = fan[i]; K[o + 13] = tuck[i]; K[o + 14] = head[i]; K[o + 15] = swept[i]; } };
  const NS = lite ? 1024 : 2048, rt = new THREE.WebGLRenderTarget(NS, NS * 3 / 4, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, format: THREE.RedFormat }); rt.texture.internalFormat = 'R8'; rt.depthTexture = new THREE.DepthTexture(NS, NS * 3 / 4, THREE.UnsignedIntType); owned.push(rt);
  const own = { uMix: { value: 0 }, uFlock: { value: rt.depthTexture }, uFlockM: { value: new THREE.Matrix4() }, uFlockPx: { value: new THREE.Vector2(1 / NS, 4 / 3 / NS) }, uEup: { value: amb.up }, uEside: { value: amb.side }, uEdown: { value: amb.down } }, uniforms = { ...S, ...own };
  const shadows = new THREE.Scene(), depth = pigeonDepth(uniforms), solid = new THREE.ShaderMaterial({ side: THREE.DoubleSide, fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }' }); owned.push(depth, solid); shadows.autoUpdate = false;
  const caps = [n, n, n], geos = [2, 1, 0].map(pigeonGeometry), LOD = geos.map((g, k) => {
    const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(caps[k] * FLOATS), FLOATS, 1); buf.setUsage(THREE.DynamicDrawUsage);
    const bind = (q) => { ['iA', 'iB', 'iC', 'iD'].forEach((a, j) => { q.setAttribute(a + '0', new THREE.InterleavedBufferAttribute(buf, 4, j * 4)); q.setAttribute(a + '1', new THREE.InterleavedBufferAttribute(buf, 4, 16 + j * 4)); }); q.setAttribute('iS', new THREE.InterleavedBufferAttribute(buf, 4, 32)); q.instanceCount = 0; owned.push(q); return q; };
    const mat = pigeonMaterial(uniforms, k === 0, lite), mesh = new THREE.Mesh(bind(g), mat); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; owned.push(mat); scene.add(mesh); hideInMirror.push(mesh);      // the pool's ripples show nothing of them
    const sg = new THREE.InstancedBufferGeometry(), src = geos[!lite && k === 0 ? 1 : 2]; sg.index = src.index; for (const a of ['position', 'normal', 'aP2', 'aN2', 'aU']) sg.setAttribute(a, src.attributes[a]); const sm = new THREE.Mesh(bind(sg), depth); sm.frustumCulled = false; shadows.add(sm);
    return { buf, mesh, geo: g, shadow: sg, n: 0 };
  });
  function pack() {
    for (const l of LOD) l.n = 0;
    for (let i = 0; i < n; i++) {
      const dx = px[i] - camx, dy = py[i] - camy, dz = pz[i] - camz, d2 = dx * dx + dy * dy + dz * dz, near = lite ? 60 : 260; let k = d2 < near ? 0 : d2 < 700 ? 1 : 2; if (k === 0 && LOD[0].n >= caps[0]) k = 1; const l = LOD[k], o = l.n++ * FLOATS, a = l.buf.array, s = i * 16;
      for (let j = 0; j < 16; j++) { a[o + j] = prev[s + j]; a[o + 16 + j] = cur[s + j]; } a[o + 32] = seed[i]; a[o + 33] = plume[i]; a[o + 34] = size[i]; a[o + 35] = shade[i];
    }
    for (const l of LOD) { l.geo.instanceCount = l.shadow.instanceCount = l.n; l.mesh.visible = l.n > 0; l.buf.updateRange.count = l.n * FLOATS; if (l.n) l.buf.needsUpdate = true; }
  }

  // ── What lies on the paving ── scattered millet, the birds' moving shadows, the soft dark under each one
  const PAD = 24, floorGeo = new THREE.PlaneGeometry(PAD * 2, PAD * 2).rotateX(-PI / 2), floorMat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, uniforms: { ...uniforms, uAt: { value: new THREE.Vector4(at.x, at.z, spread[0] * 1.5, spread[1] * 1.5) } },
    vertexShader: 'precision highp float; in vec3 position; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; out vec3 vP; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `${COMMON} ${LIT(lite ? 1 : 4)} in vec3 vP; uniform vec3 cameraPosition; uniform vec4 uAt; uniform sampler2D uSand; out vec4 c;
      float h1(vec2 p) { p = fract(p * vec2(0.1031, 0.1030) + 0.017); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 5.31 + p.y); }
      void main() { vec3 up = vec3(0, 1, 0); float bird = flockAt(vP, up), gate = gateAt(vP);
        vec2 q = (vP.xz - uAt.xy) / uAt.zw; float n = texture(uSand, vP.xz * 0.09).a * 0.65 + texture(uSand, vP.xz * 0.31 + 0.4).a * 0.35, d = length(q * vec2(1.0, 1.0 + 0.25 * q.x)), heap = smoothstep(1.12, 0.30, d + (0.45 - n) * 2.6), px = max(fwidth(vP.x), fwidth(vP.z));
        // each grain about 4 mm; from further off they melt into a dusting
        vec2 g = mat2(0.80, 0.60, -0.60, 0.80) * vP.xz / 0.0066, id = floor(g), f = fract(g) - 0.5 - (vec2(h1(id), h1(id + 7.7)) - 0.5) * 0.80; float seed = smoothstep(0.36, 0.22, length(f)) * step(1.0 - heap * 0.62 * smoothstep(0.30, 0.62, texture(uSand, vP.xz * 1.9).a + 0.12), h1(id + 3.3)), far = smoothstep(0.0022, 0.0060, px), cov = mix(seed, heap * 0.50, far) * smoothstep(0.02, 0.12, heap);
        float litp = gate * bird; vec3 pave = vec3(0.34, 0.165, 0.12) * 0.3183, E = uEup, grain = mix(vec3(0.50, 0.335, 0.125), vec3(0.62, 0.47, 0.23), h1(id + 1.1)) * (0.80 + 0.35 * n) * 0.3183;
        vec3 lamp = lampE(vP, up), g0 = film(haze(grain * (E + SUN_E * SUN_DIR.y * litp + lamp), vP, cameraPosition));
        vec3 a = film(pave * (E + SUN_E * SUN_DIR.y * litp + lamp)), b = film(pave * (E + SUN_E * SUN_DIR.y * gate + lamp)); float dim = dot(a, vec3(0.333)) / max(0.02, dot(b, vec3(0.333))); dim = mix(dim, 1.0, 1.0 - exp(-length(vP - cameraPosition) * uHaze));
        if (cov < 0.004 && dim > 0.996) discard; c = vec4(g0 * cov, (1.0 - cov) * dim); }` }), floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.position.set(at.x, 0.004, at.z); floorMesh.renderOrder = 1; scene.add(floorMesh); owned.push(floorGeo, floorMat); hideInMirror.push(floorMesh);
  const blobGeo = new THREE.InstancedBufferGeometry(); blobGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); blobGeo.setIndex([0, 2, 1, 0, 3, 2]);
  const blobMat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -3, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcAlphaFactor, uniforms: { uMix: own.uMix },
    vertexShader: 'precision highp float; in vec3 position; in vec4 iA0, iA1; uniform float uMix; uniform mat4 viewMatrix, projectionMatrix; out vec2 vQ; out float vK; void main() { vec4 A = mix(iA0, iA1, uMix); float s = sin(A.w), c = cos(A.w), h = A.y; vQ = position.xz; vec2 q = position.xz * vec2(0.085, 0.140) * (1.0 + h * 2.0) + vec2(0.0, -0.012); vK = smoothstep(0.45, 0.0, h); gl_Position = projectionMatrix * viewMatrix * vec4(A.x + c * q.x + s * q.y, 0.006, A.z + c * q.y - s * q.x, 1.0); if (vK <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }',
    fragmentShader: 'precision highp float; in vec2 vQ; in float vK; out vec4 c; void main() { float d = dot(vQ, vQ); if (d > 1.0) discard; c = vec4(0.0, 0.0, 0.0, 1.0 - 0.52 * vK * (1.0 - d) * (1.0 - d)); }' });
  owned.push(blobMat); const blobs = LOD.slice(0, 2).map(l => { const g = new THREE.InstancedBufferGeometry(); g.index = blobGeo.index; g.setAttribute('position', blobGeo.attributes.position); g.setAttribute('iA0', l.geo.attributes.iA0); g.setAttribute('iA1', l.geo.attributes.iA1); const m = new THREE.Mesh(g, blobMat); m.frustumCulled = false; m.renderOrder = 2; scene.add(m); hideInMirror.push(m); owned.push(g); return m; });

  // Terracotta water bowls, as they stand in a row beside the grain
  if (bowls.length) {
    const seg = lite ? 14 : 26, lathe = (p) => new THREE.LatheGeometry(p.map(q => new THREE.Vector2(...q)), seg), clay = lathe([[0, 0], [0.085, 0], [0.098, 0.006], [0.150, 0.050], [0.163, 0.066], [0.166, 0.074], [0.161, 0.079], [0.153, 0.076], [0.138, 0.056], [0.085, 0.014], [0, 0.011]]), pool = new THREE.CircleGeometry(0.144, seg).rotateX(-PI / 2).translate(0, 0.062, 0), P = [], N = [], K = [], I = [];
    bowls.forEach(([x, z], b) => { const s = 0.88 + 0.26 * rnd(), a = rnd() * 6; [clay, pool].forEach((g, w) => { const o = P.length / 3, m = new THREE.Matrix4().makeRotationY(a).scale(new THREE.Vector3(s, s * (0.92 + 0.2 * rnd()), s)).setPosition(x, 0.002, z), h = g.clone().applyMatrix4(m), p = h.attributes.position.array, q = h.attributes.normal.array; P.push(...p); N.push(...q); for (let i = 0; i < p.length / 3; i++) K.push(w, b / bowls.length, g.attributes.position.array[i * 3 + 1]); for (const i of h.index.array) I.push(o + i); h.dispose(); }); });
    clay.dispose(); pool.dispose(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 3)); g.setIndex(I);
    const mat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms, vertexShader: 'precision highp float; in vec3 position, normal, aK; uniform mat4 viewMatrix, projectionMatrix; out vec3 vP, vN, vK; void main() { vP = position; vN = normal; vK = aK; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: `${COMMON} ${LIT(1)} in vec3 vP, vN, vK; uniform vec3 cameraPosition; uniform sampler2D uSand; out vec4 c; void main() { vec3 V = normalize(cameraPosition - vP), N = normalize(vN); if (dot(N, V) < 0.0) N = -N; float sh = gateAt(vP) * flockAt(vP, N), t = texture(uSand, vP.xz * 1.3 + vP.y * 2.0).r; vec3 a = mix(vec3(0.34, 0.125, 0.062), vec3(0.42, 0.20, 0.115), t - 0.3 + 0.35 * vK.y) * (0.75 + 0.4 * t), col = a * 0.3183 * (skyE(N) * mix(0.55, 1.0, smoothstep(0.0, 0.07, vK.z)) + SUN_E * max(dot(N, SUN_DIR), 0.0) * sh + lampE(vP, N));
        if (vK.x > 0.5) { N = normalize(vec3(sin(vP.x * 60.0 + uTime * 1.7) * 0.012, 1.0, cos(vP.z * 71.0 - uTime * 1.3) * 0.012)); vec3 R = reflect(-V, N); float f = 0.03 + 0.97 * pow(1.0 - max(dot(N, V), 0.0), 4.6); col = mix(a * 0.18, skyCol(R), f) + SUN_E * 40.0 * pow(max(dot(R, SUN_DIR), 0.0), 1800.0) * sh; }
        c = vec4(film(haze(col, vP, cameraPosition)), 1.0); }` }), m = new THREE.Mesh(g, mat); g.computeBoundingSphere(); scene.add(m); hideInMirror.push(m); owned.push(g, mat); shadows.add(new THREE.Mesh(g, solid));
  }

  // ── The flock's own shadow map ── follows the birds; redrawn every frame because they never hold still
  const sun = new THREE.Vector3(...LIGHT[site].dir), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 90), hold = new THREE.Vector3(), HALF = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1); let bx = at.x, bz = at.z, br = 8, ready = false, parity = 0;
  function drawShadows(dt) {
    const k = dt ? 1 - exp(-dt * 3) : 1, big = aloft || up > n * 0.1; bx += ((big ? cx : at.x) - bx) * k; bz += ((big ? cz : at.z) - bz) * k; br += ((big ? 11.6 : 6.5) - br) * k;
    if (lite && ready && parity++ & 1) return;
    cam.left = -br; cam.right = br; cam.top = br * 0.75; cam.bottom = -br * 0.75; cam.updateProjectionMatrix(); cam.position.set(bx, 1.6, bz).addScaledVector(sun, 45); cam.lookAt(hold.set(bx, 1.6, bz)); cam.updateMatrixWorld(); own.uFlockM.value.copy(HALF).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    const old = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(shadows, cam); renderer.setRenderTarget(old);
    if (!ready) { ready = true; const gl = renderer.getContext(); renderer.state.bindTexture(gl.TEXTURE_2D, renderer.properties.get(rt.depthTexture).__webglTexture); for (const [a, b] of [[gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, a, b); renderer.state.unbindTexture(); }
  }

  let acc = 0, started = false;
  for (let i = 0; i < 90; i++) tick(); snap(cur); snap(prev);     // already mid-meal when the visitor arrives
  return {
    n, uniforms, shadows, solid, ring, at, screens,
    // Everyone up: the fright spreads outward from (x, z), and the ring forms round it
    launch(x, z) {
      cx = x; cz = z; aloft = true; launched = T; led = false;
      const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => atan2(px[a] - x, pz[a] - z) - atan2(px[b] - x, pz[b] - z)), even = F(); order.forEach((i, k) => { even[i] = k / n * TAU - PI; team[i] = floor(k / n * TEAMS); });      // a crowd scatters into whatever room there is
      for (let i = 0; i < n; i++) {
        if (mode[i] === RING || mode[i] === BURST) continue; const dx = px[i] - x, dz = pz[i] - z, d = hypot(dx, dz) + 1e-3;
        if (mode[i] === LANDING || py[i] > 0.05) { mode[i] = RING; age[i] = 0.2; continue; }
        const own = atan2(dx, dz), a = own + clamp(even[i] - own, -1.1, 1.1) + gauss() * 0.3 + 0.5 * DIR, v = 2.2 + 1.9 * rnd() + max(0, 4.5 - d) * 0.45; wx[i] = sin(a) * v; wz[i] = cos(a) * v; mode[i] = START; tm[i] = d / 13 + rnd() * rnd() * 0.45; dur[i] = 0.34 + 0.30 * rnd(); act[i] = 0;
      }
    },
    // …and down again, a few at a time, starting after `wait` seconds
    land(wait = 0.8) { if (!aloft) return; aloft = false; for (let i = 0; i < n; i++) { tm[i] = wait + rnd() * (0.6 + 3.4 * rnd()); if (mode[i] === START) settle(i, 0.4); else if (mode[i] === BURST) { mode[i] = RING; age[i] = 0; } } },
    update(dt, camera) {
      const o = S.uOrb.value; if (dt > 0) { const k = 1 - exp(-dt * 12), dx = abs(o.x - ox) < 5 ? (o.x - ox) / dt : 0, dz = abs(o.z - oz) < 5 ? (o.z - oz) / dt : 0; ovx += (dx - ovx) * k; ovz += (dz - ovz) * k; osp = hypot(ovx, ovz); } ox = o.x; oz = o.z; vsy = o.y - 0.55;      // the visitor is wherever their lamp is
      const p = camera.position; camx = p.x; camy = p.y; camz = p.z; const far = hypot(p.x - at.x, p.z - at.z) > 52 && !up && !aloft;
      for (const m of blobs) m.visible = !far;
      blobs.forEach((m, k) => { m.geometry.instanceCount = LOD[k].n; m.visible = m.visible && LOD[k].n > 0; });
      if (started && far) { own.uMix.value = 1; return; }          // nobody can see a peck from the prayer hall
      acc = min(acc + dt, TICK * 3); let moved = !started; while (acc >= TICK) { acc -= TICK; [prev, cur] = [cur, prev]; tick(); snap(cur); moved = true; } if (moved) pack(); own.uMix.value = acc / TICK; started = true; drawShadows(dt);
      if (!lite) LOD[1].mesh.visible = LOD[1].n > 0;
    },
    get aloft() { return aloft; }, get flying() { return up; }, get centre() { return [cx, cz]; },
    state: { px, py, pz, vx, vy, vz, mode, yaw, bank, pitch, open }, lod: () => LOD.map(l => l.n), get ticks() { return Math.round(T / TICK); },
  };
}
