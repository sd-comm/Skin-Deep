// ══ PIGEON ══ — one rock dove (Columba livia), modelled in metres: 33 cm long, 67 cm across the wings.
// Built once per level of detail. Every wing vertex knows two places, spread and folded against the flank, and the
// vertex shader (POSE) carries it between them; neck, legs and tail are posed there too, so a bird costs the CPU nothing.
// +z is forward, +y up, +x the bird's left; the origin is the middle of the body, H0 above the feet.
import { COMMON } from './stone.js';
const THREE = window.THREE;
export const H0 = 0.112;                                       // body centre above the ground when standing
export const PART = { BODY: 0, NECK: 1, HEAD: 2, BEAK: 3, EYE: 4, WING: 5, TAIL: 6, LEG: 7, FOOT: 8 };
const { sin, cos, PI, min, max, hypot, abs } = Math, lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => max(a, min(b, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// Catmull-Rom through rows of numbers keyed by their first column
const curve = (rows) => (x) => { let i = 0; while (i < rows.length - 2 && x > rows[i + 1][0]) i++; const a = rows[max(0, i - 1)], b = rows[i], c = rows[i + 1], d = rows[min(rows.length - 1, i + 2)], t = clamp((x - b[0]) / (c[0] - b[0]), 0, 1);
  return b.slice(1).map((_, k) => { const [p, q, r, s] = [a, b, c, d].map(v => v[k + 1]); return q + 0.5 * t * (r - p + t * (2 * p - 5 * q + 4 * r - s + t * (3 * (q - r) + s - p))); }); };

// Body sections, tail to breast: z, half width, height above and below the axis, axis height
const body = curve([[-0.145, 0.012, 0.003, 0.004, 0.012], [-0.120, 0.019, 0.007, 0.011, 0.010], [-0.095, 0.028, 0.015, 0.021, 0.008], [-0.065, 0.037, 0.026, 0.035, 0.004], [-0.030, 0.048, 0.036, 0.049, 0], [0.010, 0.054, 0.041, 0.057, 0],
  [0.045, 0.054, 0.042, 0.059, 0.002], [0.072, 0.048, 0.038, 0.052, 0.005], [0.092, 0.037, 0.031, 0.039, 0.009], [0.106, 0.018, 0.018, 0.020, 0.011]]);
const neckR = curve([[0, 0.044], [0.25, 0.0385], [0.55, 0.0290], [0.8, 0.0215], [1, 0.0175]]);
// A folded wing lies on the body like a shield: a runs shoulder → tail, b back → belly
const shield = curve([[0, 52, 92], [0.15, 22, 108], [0.4, 11, 114], [0.65, 11, 98], [0.85, 13, 70], [1, 18, 62], [1.3, 34, 66]]);
function onFlank(a, b, off) {
  const z = 0.066 - a * 0.185, [w, t, u, y] = body(clamp(z, -0.112, 0.1)), [p, q] = shield(clamp(a, 0, 1.3)), an = lerp(p, q, b) * PI / 180, k = smooth(-0.075, -0.125, z);
  return [lerp(sin(an) * (w + off), 0.012 + 0.010 * b + off * 0.4, k), lerp(y + cos(an) * ((cos(an) > 0 ? t : u) + off), 0.017 - 0.008 * b + off, k), z];
}
// Spread wing outline: leading and trailing edge along the span (0 shoulder → 1 tip)
const SPAN = 0.300, WR = 0.42, lead = curve([[0, 0.004], [0.2, 0.020], [WR, 0.036], [0.6, 0.030], [0.8, 0.006], [1, -0.050]]), trail = curve([[0, -0.108], [0.2, -0.112], [WR, -0.112], [0.6, -0.108], [0.8, -0.092], [1, -0.062]]);
const spread = (s, c) => { const l = lead(s)[0], r = trail(s)[0]; return [s * SPAN, 0.013 * sin(PI * min(1, c * 1.15 + 0.12)) * (1 - 0.75 * s), lerp(l, r, c)]; };
const folded = (s, c) => s <= WR ? onFlank(0.02 + c * (0.72 + 0.05 * s / WR), s / WR, 0.0062) : (() => { const v = (s - WR) / (1 - WR); return onFlank(0.10 + v * 0.8 + c * 0.14, 0.92 - v * 0.62, 0.0022); })();

// detail 2: seen from a metre · 1: across the flock · 0: across the court
export function pigeonGeometry(detail) {
  const P = [], N = [], Q = [], M = [], U = [], I = [], hi = detail === 2, lo = detail === 0;
  // A (nu × nv) sheet through f(u, v); g gives the folded place when it has one; tag(u, v) → [u, v, part, w]
  const sheet = (nu, nv, f, tag, { g = null, flip = 1, wrap = false } = {}) => {
    const o = P.length / 3, e = 1e-3, nor = (h, u, v) => { const a = h(clamp(u - e, wrap ? -1 : 0, wrap ? 2 : 1), v), b = h(clamp(u + e, wrap ? -1 : 0, wrap ? 2 : 1), v), c = h(u, max(0, v - e)), d = h(u, min(1, v + e)), x = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], y = [d[0] - c[0], d[1] - c[1], d[2] - c[2]], n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], l = hypot(...n) * flip; return abs(l) < 1e-12 ? [0, 1, 0] : n.map(q => q / l); };
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, p = f(u, v); P.push(...p); N.push(...nor(f, u, clamp(v, 0.02, 0.98))); const q = g ? g(u, v) : p; Q.push(...q); M.push(...(g ? nor(g, u, clamp(v, 0.02, 0.98)) : [0, 1, 0])); U.push(...tag(u, v)); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = o + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; flip > 0 ? I.push(a, b, d, a, d, c) : I.push(a, d, b, a, c, d); }
  };
  const ball = (nu, nv, c, r, tag, flip = 1) => sheet(nu, nv, (u, v) => { const a = u * 2 * PI, b = v * PI; return [c[0] + r[0] * sin(b) * sin(a), c[1] + r[1] * sin(b) * cos(a), c[2] - r[2] * cos(b)]; }, tag, { wrap: true, flip });

  // Body, neck and head
  sheet(hi ? 18 : lo ? 5 : 9, hi ? 13 : lo ? 4 : 7, (u, v) => { const z = -0.145 + 0.251 * v, [w, t, b, y] = body(z), a = u * 2 * PI, c = cos(a); return [sin(a) * w, y + c * (c > 0 ? t : b), z]; }, (u, v) => [u, v, PART.BODY, 0], { wrap: true, flip: 1 });
  sheet(hi ? 16 : lo ? 4 : 8, hi ? 9 : lo ? 2 : 4, (u, v) => { const a = u * 2 * PI, r = neckR(v)[0]; return [sin(a) * r, cos(a) * r, v * 0.1]; }, (u, v) => [u, v, PART.NECK, v], { wrap: true });
  ball(hi ? 14 : lo ? 4 : 7, hi ? 9 : lo ? 3 : 5, [0, 0.003, 0.009], [0.0158, 0.0180, 0.0235], (u, v) => [u, v, PART.HEAD, 0]);
  sheet(hi ? 8 : 3, hi ? 4 : 1, (u, v) => { const a = u * 2 * PI, r = lerp(0.0056, 0.0006, v ** 1.4); return [sin(a) * r * 0.85, 0.0005 - 0.0035 * v * v + cos(a) * r, 0.0275 + 0.0205 * v]; }, (u, v) => [u, v, PART.BEAK, 0], { wrap: true });
  if (hi) for (const e of [-1, 1]) { ball(8, 5, [e * 0.0137, 0.0064, 0.0160], [0.0030, 0.0043, 0.0043], (u, v) => [u, v, PART.EYE, e]); ball(6, 4, [e * 0.0026, 0.0040, 0.0300], [0.0030, 0.0026, 0.0048], () => [1, 0, PART.BEAK, 1]); }   // the white cere

  // Wings
  for (const e of [-1, 1]) {
    const tag = (s, c, k = 0) => [s, c + k, PART.WING, e];
    if (lo) { sheet(4, 1, (u, v) => spread(u, v), (u, v) => tag(u, v), { g: folded }); continue; }
    const cc = hi ? 0.60 : 1, ns = hi ? 12 : 9;                  // up close the sheet is only the coverts; quills finish the wing
    if (hi) sheet(ns, 4, (u, v) => spread(u * 0.93, v * cc), (u, v) => tag(u * 0.93, v * cc), { g: (u, v) => folded(u * 0.93, v * cc) });
    else sheet(ns, 3, (u, v) => { const p = spread(u, v); if (v > 0.99 && u > WR) p[2] += (Math.round(u * ns) & 1) * 0.010; return p; }, (u, v) => tag(u, v), { g: folded });
    if (!hi) continue;
    for (let j = 0; j < 10; j++) {                              // secondaries, laid like slates
      const s0 = 0.02 + j * 0.041, wd = 0.052, f = (u, v) => { const s = s0 + (u - 0.5) * wd * (1 - 0.35 * v * v * (abs(u - 0.5) * 2)), c = 0.42 + 0.58 * v - 0.030 * v * (abs(u - 0.5) * 2) ** 2; return [s, c, j]; };
      sheet(2, 3, (u, v) => { const [s, c] = f(u, v), p = spread(max(0, s), c); p[1] += 0.0010 * (u - 0.5) * 2 - 0.0012; return p; }, (u, v) => { const [s, c] = f(u, v); return tag(max(0, s), c, 2); }, { g: (u, v) => { const [s, c] = f(u, v), p = folded(clamp(s, 0, WR), c); p[0] += 0.0008 * (u - 0.5); return p; } });
    }
    for (let k = 0; k < 10; k++) {                              // primaries, fanned from the hand
      const q = k / 9, root = spread(lerp(0.41, 0.74, q), 0.40), ts = lerp(0.50, 1.0, q ** 0.85), tz = lerp(-0.116, -0.056, q ** 1.7), tip = [ts * SPAN, -0.001, tz], dx = tip[0] - root[0], dz = tip[2] - root[2], L = hypot(dx, dz), nx = -dz / L, nz = dx / L;
      const wide = (v) => lerp(0.0125, lerp(0.0135, 0.0088, q), v) * (v > 0.8 ? Math.sqrt(max(0.03, 1 - ((v - 0.8) / 0.2) ** 2)) : 1);
      sheet(2, 6, (u, v) => { const w = (u - 0.5) * 2 * wide(v); return [root[0] + dx * v + nx * w, 0.004 * (1 - v) + 0.0011 * (0.5 - u) * 2 - 0.0008 + 0.006 * v * v * q, root[2] + dz * v + nz * w]; }, (u, v) => [lerp(lerp(0.41, 0.74, q), ts, v), 0.42 + 0.58 * v + 2, PART.WING, e],
        { g: (u, v) => { const p = onFlank(lerp(0.16, 1.02 + 0.021 * k, v), lerp(0.80, 0.30 + 0.03 * k, v ** 0.8) + (u - 0.5) * lerp(0.16, 0.34, v), 0.0016 + 0.0003 * k); return p; }, flip: 1 });
    }
  }
  // Tail: twelve feathers, x across a feather, z along it; w says which one, −1…1
  const tf = hi ? 12 : lo ? 1 : 5;
  for (let k = 0; k < tf; k++) { const al = tf === 1 ? 0 : (k / (tf - 1)) * 2 - 1, wd = hi ? 0.0098 : lo ? 0.022 : 0.014; sheet(lo ? 1 : 2, hi ? 4 : lo ? 1 : 2, (u, v) => { const x = (u - 0.5) * 2; return [x * wd * (0.72 + 0.28 * v) * (hi && v > 0.9 ? 0.72 : 1), 0.0006 * x, v * 0.122 - 0.004 * x * x * v]; }, (u, v) => [u, v, PART.TAIL, al], { flip: -1 }); }
  // Legs: x, z are the shank's thickness, v runs hip → ankle; toes are placed from the ankle
  for (const e of [-1, 1]) {
    sheet(hi ? 7 : 3, hi ? 6 : lo ? 1 : 3, (u, v) => { const a = u * 2 * PI, r = v < 0.45 ? lerp(0.0135, 0.0040, smooth(0, 0.45, v)) : 0.0027 + 0.0007 * smooth(0.85, 1, v); return [sin(a) * r, 0, cos(a) * r]; }, (u, v) => [v, 0, PART.LEG, e], { wrap: true, flip: -1 });
    if (!lo) for (const [a, L] of hi ? [[0, 0.029], [0.62, 0.025], [-0.62, 0.025], [PI, 0.013]] : [[0.4, 0.026], [-0.4, 0.026]]) sheet(hi ? 5 : 2, hi ? 3 : 1, (u, v) => { const t = u * 2 * PI, r = lerp(0.0030, 0.0012, v), x = sin(t) * r, y = max(-0.001, cos(t) * r * 0.8) + 0.0010; return [x * cos(a) + sin(a) * v * L, y, cos(a) * v * L - x * sin(a)]; }, (u, v) => [u, v, PART.FOOT, e], { wrap: true });
  }
  const g = new THREE.InstancedBufferGeometry(), F = (a, n) => new THREE.Float32BufferAttribute(a, n);
  g.setAttribute('position', F(P, 3)); g.setAttribute('normal', F(N, 3)); g.setAttribute('aP2', F(Q, 3)); g.setAttribute('aN2', F(M, 3)); g.setAttribute('aU', F(U, 4)); g.setIndex(I);
  return g;
}

// ── Pose ── two keyframes per bird (thirty a second), blended here; wings, neck, legs and tail all move in this function.
//   iA xyz, heading · iB pitch, bank, wings open 0…1, stroke 0…1 · iC wingbeat phase, step phase, walking 0…1, pecking (−1 preening)
//   iD tail spread, legs tucked, head turn, hand swept back · iS seed, plumage, size, shade
export const FLOATS = 36;
export const POSE = /* glsl */`
  precision highp float; precision highp int;
  in vec3 position, normal, aP2, aN2; in vec4 aU, iA0, iA1, iB0, iB1, iC0, iC1, iD0, iD1, iS;
  uniform mat4 viewMatrix, projectionMatrix; uniform float uMix;
  vec3 tipX(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x, c * v.y + s * v.z, c * v.z - s * v.y); }      // nose up
  vec3 rollZ(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(c * v.x + s * v.y, c * v.y - s * v.x, v.z); }     // lean to the left
  vec3 turnY(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(c * v.x + s * v.z, v.y, c * v.z - s * v.x); }
  void pose(out vec3 P, out vec3 N, out float open) {
    vec4 A = mix(iA0, iA1, uMix), B = mix(iB0, iB1, uMix), C = mix(iC0, iC1, uMix), D = mix(iD0, iD1, uMix); int part = int(aU.z + 0.5);
    open = smoothstep(0.0, 1.0, B.z); float e = aU.w, st = sin(C.x), amp = B.w; vec3 p = position, n = normal;
    #define BODY(v) rollZ(tipX(v, B.x), B.y)
    if (part == ${PART.BODY}) { p = BODY(p); n = BODY(n); }
    else if (part <= ${PART.EYE}) {
      float peck = max(C.w, 0.0), preen = max(-C.w, 0.0), f = fract(C.y / 3.14159);                     // the head holds still, then darts
      float bob = (f < 0.68 ? 0.013 - 0.026 * f / 0.68 : -0.013 + 0.026 * (f - 0.68) / 0.32) * C.z;
      vec3 H = mix(vec3(0.0, 0.110, 0.088 + bob), vec3(0.0, -0.066, 0.150), peck); H = mix(H, vec3(0.040, 0.078, 0.040), preen); H = mix(H, BODY(vec3(0.0, 0.028, 0.134)), open);
      vec3 S0 = BODY(vec3(0.0, 0.008, 0.066)), T0 = BODY(vec3(0.0, 0.40, 0.92)) * 0.042, T1 = normalize(mix(mix(vec3(0.0, 0.95, 0.30), vec3(0.0, -0.80, 0.60), peck), vec3(0.0, 0.12, 1.0), open)) * 0.036;
      if (part == ${PART.NECK}) { float t = aU.w, s = 1.0 - t; vec3 a = S0, b = S0 + T0, c = H - T1, d = H + T1 * 0.12;
        vec3 q = s * s * s * a + 3.0 * s * s * t * b + 3.0 * s * t * t * c + t * t * t * d, g = normalize(3.0 * s * s * (b - a) + 6.0 * s * t * (c - b) + 3.0 * t * t * (d - c)), X = normalize(mix(BODY(vec3(1, 0, 0)), vec3(1, 0, 0), t)), Y = normalize(cross(g, X));
        p = q + X * p.x + Y * p.y; n = normalize(X * n.x + Y * n.y + g * n.z); }
      else { float dn = mix(mix(0.06, 1.12, peck), 0.10, open), tn = D.z + preen * 2.5; p = turnY(tipX(p, -dn), tn) + H; n = turnY(tipX(n, -dn), tn); p = mix(p, rollZ(p - H, B.y * 0.35) + H, open); }
    } else if (part == ${PART.WING}) {
      float s = p.x / ${SPAN.toFixed(3)}, hand = smoothstep(${(WR - 0.10).toFixed(2)}, ${(WR + 0.12).toFixed(2)}, s), up = max(0.0, cos(C.x)) * amp, down = max(0.0, -cos(C.x)) * amp;
      // the arm beats; the hand follows late, folds back on the way up and presses forward on the way down
      float arm = 0.16 + 0.10 * (1.0 - amp) + amp * (0.12 + 1.08 * st), late = amp * 0.62 * sin(C.x - 1.05) - 0.08 * (1.0 - amp), back = D.w + 0.85 * up - 0.10 * down, twist = 0.42 * up - 0.30 * down;
      p = tipX(p, twist * (0.35 + 0.65 * s)); n = tipX(n, twist);
      vec3 w = vec3(${(WR * SPAN).toFixed(4)}, 0.0, 0.012); p -= w; p = mix(p, turnY(p, back), hand); n = normalize(mix(n, turnY(n, back), hand)); p = mix(p, rollZ(p, -late), hand); n = normalize(mix(n, rollZ(n, -late), hand)); p += w;
      p = rollZ(p, -arm); n = rollZ(n, -arm); p += vec3(0.030, 0.027, 0.050);
      p = mix(aP2, p, open); n = normalize(mix(aN2, n, open)); p.x *= e; n.x *= e; p = BODY(p); n = BODY(n);
    } else if (part == ${PART.TAIL}) {
      float a = e * mix(0.13, 0.80, D.x), c = cos(a), s = sin(a), lift = mix(0.06, -0.05, open) - 0.42 * D.x * open;
      p = vec3(s * p.z + c * p.x + e * 0.004, p.y - e * e * mix(0.0065, 0.004, D.x), -(c * p.z - s * p.x)); n = vec3(-e * 0.10, 1.0, 0.0); p = tipX(p, -lift); n = tipX(n, -lift); p += vec3(0.0, 0.014, -0.090); p = BODY(p); n = BODY(normalize(n));
    } else {
      float ph = mod(C.y + (e > 0.0 ? 0.0 : 3.14159), 6.28318), sw = step(3.14159, ph), k = fract(ph / 3.14159);     // on the ground half the time, then lifted forward
      vec3 hip = BODY(vec3(e * 0.021, -0.036, -0.008)), foot = vec3(e * 0.021, ${(-H0).toFixed(4)} + 0.020 * sin(k * 3.14159) * sw * C.z, -0.004 + 0.034 * C.z * (sw > 0.5 ? 2.0 * k - 1.0 : 1.0 - 2.0 * k)), tuck = BODY(vec3(e * 0.013, -0.052, -0.070)), dang = hip + BODY(vec3(0.0, -0.060, 0.020));
      foot = mix(foot, mix(dang, tuck, D.y), open);
      if (part == ${PART.LEG}) p += mix(hip, foot + vec3(0.0, 0.003, 0.0), aU.x) + vec3(0.0, 0.0, 0.010 * sin(aU.x * 3.14159) * (1.0 - open));
      else { p = mix(p, tipX(p, -1.2) * 0.8, open); p += foot; }
    }
    p.y -= 0.011 * st * amp * open; P = turnY(p * iS.z, A.w) + A.xyz + vec3(0.0, ${H0.toFixed(4)} * iS.z, 0.0); N = turnY(n, A.w);
  }`;

// ── Light ── the mosque's sun, its shadow map and the flock's own moving one, the sky, and what the paving throws back
export const LIT = (taps) => /* glsl */`
  precision highp sampler2DShadow;
  uniform sampler2DShadow uShadow, uFlock; uniform mat4 uShadowM, uFlockM; uniform vec2 uFlockPx; uniform vec3 uEup, uEside, uEdown;
  float flockAt(vec3 p, vec3 n) { vec3 s = (uFlockM * vec4(p + n * 0.012 + SUN_DIR * 0.012, 1.0)).xyz; if (s.x < 0.0 || s.y < 0.0 || s.x > 1.0 || s.y > 1.0 || s.z > 1.0) return 1.0;
    ${taps === 1 ? 'return texture(uFlock, s);' : `float a = 0.0, r = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853; mat2 R = mat2(cos(r), sin(r), -sin(r), cos(r));
    ${Array.from({ length: taps }, (_, i) => { const q = Math.sqrt((i + 0.5) / taps) * 1.5, t = i * 2.399963; return `a += texture(uFlock, vec3(s.xy + R * vec2(${(q * cos(t)).toFixed(3)}, ${(q * sin(t)).toFixed(3)}) * uFlockPx, s.z));`; }).join(' ')} return a / ${taps}.0;`} }
  float gateAt(vec3 p) { vec3 s = (uShadowM * vec4(p + SUN_DIR * 0.06, 1.0)).xyz; return s.x < 0.0 || s.y < 0.0 || s.x > 1.0 || s.y > 1.0 ? 1.0 : texture(uShadow, s); }
  vec3 skyE(vec3 n) { return n.y > 0.0 ? mix(uEside, uEup, n.y) : mix(uEside, uEdown, -n.y); }
  vec3 lampE(vec3 p, vec3 n) { vec3 l = uOrb.xyz - p; float d = dot(l, l); return vec3(1.0, 0.56, 0.24) * uOrb.w * max(0.0, dot(n, l) / sqrt(d + 1e-4) * 0.8 + 0.2) / (0.22 + d) * smoothstep(49.0, 9.0, d); }
  bool thin(float k) { return k < 1.0 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= k; }                                      // dissolve instead of blending
`;

export const pigeonMaterial = (uniforms, hi, lite) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, side: THREE.DoubleSide,
  vertexShader: `${POSE} out vec3 vP, vN; out vec4 vU; out float vO; flat out vec4 vS; void main() { pose(vP, vN, vO); vU = aU; vS = iS; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`,
  fragmentShader: `${COMMON} ${LIT(hi && !lite ? 4 : 1)} in vec3 vP, vN; in vec4 vU; in float vO; flat in vec4 vS; uniform vec3 cameraPosition; out vec4 outC;
    float h1(vec2 p) { p = fract(p * vec2(0.1031, 0.1030) + 0.017); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 5.31 + p.y); }
    float band(float x, float a, float b, float s) { return smoothstep(a - s, a + s, x) * smoothstep(b + s, b - s, x); }
    // Overlapping feather tips: x how far down the feather, y a value per feather
    vec2 scales(vec2 q) { q.x += 0.5 * mod(floor(q.y), 2.0); vec2 c = floor(q), f = fract(q); float r = (f.y - 0.30) + 0.55 * (1.0 - 4.0 * (f.x - 0.5) * (f.x - 0.5)) * 0.6; return vec2(clamp(r, 0.0, 1.0), h1(c)); }
    void main() {
      vec3 V = cameraPosition - vP; float dist = length(V); V /= dist; if (thin(smoothstep(0.45, 1.05, dist))) discard;
      vec3 N = normalize(vN); int part = int(vU.z + 0.5); bool sheet = part == ${PART.WING} || part == ${PART.TAIL}; float under = 0.0;
      if (sheet) { if (part == ${PART.WING} && vO < 0.5) { if (dot(N, V) < -0.2) N = -N; } else if (dot(N, V) < 0.0) { N = -N; under = 1.0; } } else if (!gl_FrontFacing && dot(N, V) < 0.0) N = -N;
      // Plumage: 0 blue-bar · 1 chequer · 2 dark · 3 red-bar · 4 pied
      float k = vS.y, red = step(2.5, k) * step(k, 3.5), pied = step(3.5, k), chq = step(0.5, k) * step(k, 1.5), dark = step(1.5, k) * step(k, 2.5), u = vU.x, v = vU.y, gloss = 0.03;
      vec3 slate = mix(vec3(0.100, 0.112, 0.136), vec3(0.20, 0.098, 0.074), red), pale = mix(vec3(0.205, 0.220, 0.246), vec3(0.36, 0.28, 0.24), red), ink = mix(vec3(0.026, 0.026, 0.030), vec3(0.185, 0.066, 0.040), red), mid = mix(vec3(0.150, 0.166, 0.195), vec3(0.30, 0.21, 0.18), red);
      pale = mix(pale, vec3(0.060, 0.064, 0.074), dark * 0.85); vec3 a = mid; float thinF = 0.0;
      float blot = smoothstep(0.42, 0.58, 0.5 + 0.30 * sin(vS.x * 71.0 + v * 7.0 + 2.3 * sin(u * 6.28 + vS.x * 40.0)) + 0.25 * sin(u * 11.0 + vS.x * 90.0));
      if (part == ${PART.BODY}) {
        float top = 0.5 + 0.5 * cos(u * 6.2831853); a = mix(mix(mid, vec3(0.140, 0.128, 0.148), smoothstep(0.50, 0.85, v)), pale * 1.05, smoothstep(0.42, 0.80, top) * smoothstep(0.92, 0.75, v));
        a = mix(a, vec3(0.56, 0.57, 0.58), smoothstep(0.55, 0.85, top) * band(v, 0.12, 0.40, 0.05) * (1.0 - dark)); a = mix(a, vec3(0.62, 0.60, 0.56), pied * blot);
        ${hi ? 'vec2 f = scales(vec2(u * 26.0, v * 22.0)); a *= 0.82 + 0.20 * f.x + 0.12 * f.y;' : ''}
      } else if (part == ${PART.NECK}) {
        float nv = max(dot(N, V), 0.0), side = v + 0.55 * (nv - 0.55) + 0.10 * sin(u * 6.28);                                     // the sheen slides from green to purple as you pass
        float fleck = 0.5 + 0.5 * sin(u * 43.0 + sin(v * 31.0) * 2.0); vec3 iri = mix(vec3(0.150, 0.080, 0.122), vec3(0.060, 0.104, 0.088), smoothstep(0.34, 0.70, side + 0.12 * fleck)); a = mix(mix(vec3(0.140, 0.128, 0.148), iri, smoothstep(0.10, 0.36, v) * smoothstep(0.98, 0.70, v)), slate, 0.18 + 0.72 * smoothstep(0.66, 0.92, v)); a = mix(a, vec3(0.22, 0.12, 0.10), red * 0.6);
        gloss = 0.16; ${hi ? 'vec2 f = scales(vec2(u * 24.0, v * 13.0)); a *= 0.78 + 0.34 * f.x + 0.16 * f.y;' : ''} a = mix(a, vec3(0.60, 0.58, 0.55), pied * smoothstep(0.35, 0.6, blot + v * 0.4 - 0.2)); if (pied > 0.5) gloss = 0.05;
      } else if (part == ${PART.HEAD}) { a = mix(slate, vec3(0.60, 0.58, 0.55), pied * step(0.4, fract(vS.x * 17.0))); }
      else if (part == ${PART.BEAK}) { a = vU.w > 0.5 ? vec3(0.56, 0.52, 0.49) : vec3(0.085, 0.070, 0.070); gloss = 0.06; }
      else if (part == ${PART.EYE}) { float r = length(vec2(sin(u * 6.2831853) , 1.0)); float c = abs(N.x) ; a = vec3(0.62, 0.17, 0.020); float d = acos(clamp(sin(v * 3.14159) * abs(sin(u * 6.2831853)), 0.0, 1.0)); a = d < 0.62 ? vec3(0.006) : d > 1.15 ? vec3(0.16, 0.15, 0.16) : a; gloss = 0.5; }
      else if (part == ${PART.WING}) {
        float quill = step(1.5, v), c = v - 2.0 * quill, s = u, arm = smoothstep(0.52, 0.44, s); thinF = 0.45 + 0.15 * quill;
        a = mix(pale, mid * 0.9, smoothstep(0.35, 0.75, s) * 0.55); a = mix(vec3(0.140, 0.140, 0.162), a, smoothstep(0.02, 0.20, c + 0.05 * sin(s * 60.0)));
        float aa = fwidth(c) + 0.012, bars = max(band(c - 0.05 * s, 0.525, 0.605, aa) * smoothstep(0.42, 0.34, s), band(c + 0.04 * s, 0.795, 0.880, aa)) * arm * smoothstep(0.0, 0.06, s);
        if (chq > 0.5) { vec2 q = vec2(s * 24.0, c * 9.5); q.x += 0.5 * mod(floor(q.y), 2.0); q += 0.16 * vec2(sin(c * 40.0 + vS.x * 60.0), sin(s * 70.0 + vS.x * 30.0)); vec2 f = fract(q); float spot = smoothstep(0.20, -0.04, abs(f.x - 0.5) * 1.15 - 0.62 * f.y + 0.05) * smoothstep(0.03, 0.16, c) * smoothstep(0.66, 0.48, c); a = mix(a, ink * 1.7, spot * arm * (0.62 + 0.24 * h1(floor(q)))); }
        a = mix(a, ink, bars * (1.0 - dark * 0.6)); float tipd = smoothstep(0.50, 0.95, s) * (0.45 + 0.55 * smoothstep(0.35, 0.95, c)); tipd = max(tipd, smoothstep(0.93, 1.0, c) * 0.75 * smoothstep(0.02, 0.1, s)); a = mix(a, ink * 1.9 + 0.012, tipd * 0.92);
        a = mix(a, vec3(0.60, 0.585, 0.56), pied * smoothstep(0.3, 0.6, blot + 0.25 * sin(s * 23.0 + vS.x * 50.0)) * (1.0 - 0.6 * tipd));
        ${hi ? 'if (quill < 0.5) { vec2 f = scales(vec2(s * 30.0, c * 13.0)); a *= 0.72 + 0.36 * f.x + 0.16 * f.y; } else a *= 0.92 + 0.10 * sin(s * 260.0 + c * 30.0) * smoothstep(0.02, 0.0, fwidth(s) * 40.0 - 0.9);' : ''}
        // below, a pigeon's wing is almost white, edged with grey
        vec3 lin = mix(vec3(0.50, 0.51, 0.53), vec3(0.15, 0.155, 0.17), max(smoothstep(0.78, 1.0, c) * 0.85, smoothstep(0.80, 1.0, s) * 0.8)); lin = mix(lin, vec3(0.13, 0.135, 0.15), dark * 0.7); a = mix(a, lin, under);
      } else if (part == ${PART.TAIL}) { float b = band(v, 0.74, 0.93, 0.03); a = mix(mix(pale * 0.72, vec3(0.32, 0.33, 0.35), under), ink * 1.4, b * (1.0 - pied * 0.7)); a = mix(a, vec3(0.44, 0.45, 0.47), smoothstep(0.16, 0.0, v) * (1.0 - dark)); a = mix(a, vec3(0.60, 0.585, 0.56), pied * 0.7 * (1.0 - b)); a *= (0.94 + 0.06 * sin(u * 6.28)) * mix(0.72, 1.0, max(vO, smoothstep(0.75, 0.2, abs(vU.w)))); thinF = 0.6; }
      else { a = part == ${PART.LEG} && u < 0.36 ? mid : vec3(0.42, 0.085, 0.075); gloss = 0.05; }
      a *= vS.w; vec3 Ng = N; float nl = dot(N, SUN_DIR), sun = max(nl, 0.0), sh = gateAt(vP) * flockAt(vP, nl > 0.0 ? N : -N);
      float low = smoothstep(-0.02, 0.16, vP.y); vec3 E = skyE(N) * mix(0.45, 1.0, max(low, step(0.3, vP.y)));                             // crowded underneath: little sky gets in
      if (vO < 0.5 && !sheet && N.y < 0.2) E *= 0.80;
      vec3 c = a * 0.3183099 * (E + SUN_E * (sun * 0.92 + 0.08 * smoothstep(-0.4, 0.4, nl)) * sh + lampE(vP, N)); c += a * 0.3183099 * SUN_E * max(-nl, 0.0) * thinF * 0.62 * sh * step(0.5, vO);          // light through the feathers
      vec3 H = normalize(V + SUN_DIR); float nh = max(dot(N, H), 0.0), fr = pow(1.0 - max(dot(N, V), 0.0), 4.0); vec3 tint = part == ${PART.NECK} ? normalize(a + 0.02) * 1.3 : vec3(1.0);
      c += tint * SUN_E * sh * sun * gloss * (part == ${PART.EYE} ? 6.0 * pow(nh, 300.0) : pow(nh, 14.0)) + skyCol(reflect(-V, N)) * fr * (0.035 + gloss * 0.35) * tint * smoothstep(-0.3, 0.3, N.y + 0.2);
      outC = vec4(film(haze(c, vP, cameraPosition)), 1.0);
    }` });
export const pigeonDepth = (uniforms) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, side: THREE.DoubleSide,
  vertexShader: `${POSE} void main() { vec3 p, n; float o; pose(p, n, o); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`, fragmentShader: 'precision highp float; out vec4 c; void main() { c = vec4(1.0); }' });
