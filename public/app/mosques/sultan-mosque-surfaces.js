// ══ SULTAN MOSQUE: FINISHES ══ — painted plaster, glass mosaic, gilding, timber, carpet, and the street outside.
// Spliced into the stone shader (stone.js FRAG). `M` is the material id, `K` the colour index within it; both are
// written by tools/mosques/sultan-mosque.mjs and must match its M / PT / MOS / OR tables.
import { shopSurf } from './record-shop-surfaces.js';
import { stallSurf } from './hawker-stall-surfaces.js';
// On a desktop the far streets get a lite material of their own, built after the full one. The shops are never in it, and leaving
// its finishes out keeps that program quick to compile. A phone has one lite material for everything.
let full = false; const near = (lite) => { if (!lite) full = true; return !lite || !full; };
const cell = (x, y, w, h) => [x / 4096, 1 - (y + h) / 4096, w / 4096, h / 4096].map(v => v.toFixed(7)).join(',');   // tools/mosques/sultan-layout.mjs
export const surf = {
  lib: /* glsl */`
  const vec3 PAL[16] = vec3[16](vec3(.018, .017, .018), vec3(.120, .315, .050), vec3(.68, .51, .13), vec3(.33, .43, .33), vec3(.225, .175, .175), vec3(.022, .085, .30), vec3(.36, .035, .04), vec3(.72, .66, .54), vec3(.50, .62, .56), vec3(.52, .27, .25), vec3(.23, .225, .22), vec3(.40, .50, .36), vec3(.62, .43, .19), vec3(.05, .07, .09), vec3(.21, .048, .040), vec3(.78, .78, .755));
  const vec3 MOZ[6] = vec3[6](vec3(.62, .59, .47), vec3(.60, .51, .235), vec3(.46, .52, .40), vec3(.09, .27, .23), vec3(.33, .43, .37), vec3(.13, .315, .175));
  // small square tesserae in dark grout: x = grout, y = tile hash
  vec2 tess(vec2 p, float s, vec2 fw) { vec2 q = p / s, c = floor(q), f = abs(fract(q) - 0.5), w = fw / s; vec2 a = smoothstep(vec2(0.5 - 0.075) - w, vec2(0.5 - 0.075) + w, f) * min(vec2(1.0), 0.15 / max(w, vec2(0.001))); return vec2(max(a.x, a.y), mix(h1(c), 0.5, smoothstep(0.4, 1.2, max(w.x, w.y)))); }
  float inkAt(vec4 cell, vec2 p, vec2 dx, vec2 dy) { return orn(cell.xy + fract(p) * cell.zw, dx * cell.zw, dy * cell.zw); }
  ${shopSurf.lib}
  ${stallSurf.lib}`,
  paint: (lite) => /* glsl */`
    int K = int(vT * 255.0 / 16.0); vec3 mac = grad(uSand, g * 0.06, gx * 0.06, gy * 0.06) / 0.7, tx = grad(uMarb, g * 0.35, gx * 0.35, gy * 0.35) / 0.7;
    if (M == 0 || M == 1 || M == 15) {                         // ── limewashed render and its grey-brown mouldings ──
      alb = M == 1 ? vec3(0.150, 0.128, 0.118) : vec3(0.765, 0.745, 0.69); alb *= 0.93 + 0.09 * mac.r; rough = 0.78;
      if (Ng.y < 0.7) { float run = textureGrad(uSand, vec2(g.x * 0.5, g.y * 0.03), gx * vec2(0.5, 0.03), gy * vec2(0.5, 0.03)).a; alb *= mix(vec3(1.0), vec3(0.70, 0.68, 0.64), smoothstep(0.49, 0.64, run) * smoothstep(0.35, 0.95, vA) * (M == 1 ? 0.2 : 0.42)); } else if (M == 0) alb *= vec3(0.62, 0.61, 0.58);
      if (M == 15) { float m = orn(u, dx, dy); alb *= 0.80 + 0.24 * m; ${lite ? '' : `float e = 2.0 / 4096.0; bump -= vec2(ornH(u + vec2(e, 0), dx, dy) - ornH(u - vec2(e, 0), dx, dy), ornH(u + vec2(0, e), dx, dy) - ornH(u - vec2(0, e), dx, dy)) * 0.8 / (1.0 + 700.0 * (fw.x + fw.y));`} }
      ${lite ? '' : `bump += (textureGrad(uSandN, g * 0.6, gx * 0.6, gy * 0.6).xy - 0.5) * 0.10;`}
    } else if (M == 2 || M == 3) {                             // ── glass mosaic ──
      vec2 t = tess(g, M == 2 ? 0.036 : 0.027, gf); vec3 c = M == 2 ? vec3(0.74, 0.745, 0.73) : MOZ[min(K, 5)]; alb = c * (0.86 + 0.26 * t.y); alb = mix(alb, M == 2 ? vec3(0.16, 0.155, 0.15) : c * 0.40, t.x); rough = mix(0.24, 0.8, t.x); polish = 0.35; bump += (vec2(t.y, fract(t.y * 7.3)) - 0.5) * 0.10 * (1.0 - t.x);
    } else if (M == 4) {                                       // ── drawn ornament: ground and line change with K ──
      float m = orn(u, dx, dy); vec3 bg, fg; float fgM = 0.0;
      if (K == 0) { bg = vec3(0.016, 0.014, 0.014); fg = vec3(0.72, 0.50, 0.12); fgM = 1.0; } else if (K == 1) { bg = vec3(0.012, 0.075, 0.026); fg = vec3(0.70, 0.60, 0.20); fgM = 1.0; } else if (K == 2) { bg = vec3(0.755, 0.735, 0.68); fg = vec3(0.150, 0.128, 0.118); } else if (K == 4) { bg = vec3(0.765, 0.745, 0.69); fg = vec3(0.62, 0.40, 0.09); } else { bg = vec3(0.10, 0.095, 0.09); fg = vec3(0.70, 0.68, 0.63); }
      alb = mix(bg, fg, m); rough = mix(K < 2 ? 0.30 : 0.75, K < 2 ? 0.42 : 0.75, m); polish = K < 2 ? 0.5 : 0.0; emit += fg * fgM * m * vE * vE * vE * 0.5;
      ${lite ? '' : `float e = 1.6 / 4096.0, h0 = ornH(u, dx, dy); bump -= vec2(ornH(u + vec2(e, 0), dx, dy) - h0, ornH(u + vec2(0, e), dx, dy) - h0) * (K < 2 ? 1.1 : 0.7) / (1.0 + 800.0 * (fw.x + fw.y));`}
    } else if (M == 6) {                                       // ── street paving ──
      vec2 s = K == 0 ? vec2(g.x + g.y, g.x - g.y) * 0.7071 : g; vec2 z = K == 1 ? vec2(0.60, 0.60) : vec2(0.30, 0.30), sf = K == 0 ? vec2(gf.x + gf.y) * 0.71 : gf; vec2 q = s / z, c = floor(q), f = (0.5 - abs(fract(q) - 0.5)) * z; float j = 1.0 - smoothstep(0.004, 0.006 + max(sf.x, sf.y), min(f.x, f.y)); j *= min(1.0, 0.012 / max(sf.x, sf.y)); float h = mix(h1(c), 0.5, smoothstep(0.1, 0.3, max(sf.x, sf.y)));
      alb = K == 1 ? vec3(0.42, 0.40, 0.37) : vec3(0.43, 0.165, 0.115); alb *= (0.80 + 0.34 * h) * (0.72 + 0.34 * mac.g) * (0.86 + 0.16 * tx.r); alb = mix(alb, alb * 0.45, j); rough = 0.75; polish = 0.1;
    } else if (M == 7) { vec2 z = vec2(K == 0 ? 0.60 : 0.33), q = g / z, f = (0.5 - abs(fract(q) - 0.5)) * z; float j = (1.0 - smoothstep(0.002, 0.003 + max(gf.x, gf.y), min(f.x, f.y))) * min(1.0, 0.006 / max(gf.x, gf.y)); alb = (K == 0 ? vec3(0.62, 0.58, 0.50) : vec3(0.44, 0.30, 0.22)) * tx * (0.93 + 0.12 * h1(floor(q))); alb = mix(alb, alb * 0.5, j); rough = 0.22; polish = 0.9;
    } else if (M == 8) {                                       // ── Persian carpet, laid in rows across the hall ──
      vec2 p = vP.xz, px = dFdx(p), py = dFdy(p); float fuzz = clamp(1.0 - max(gf.x, gf.y) * 220.0, 0.0, 1.0); vec3 red = vec3(0.300, 0.014, 0.026), cream = vec3(0.50, 0.42, 0.31), navy = vec3(0.022, 0.026, 0.050), sage = vec3(0.20, 0.22, 0.16);
      const vec4 FLO = vec4(${cell(16, 1960, 1024, 1024)}), BRD = vec4(${cell(1072, 1960, 1024, 320)}), MED = vec4(${cell(2128, 1960, 1000, 1000)});
      if (K == 8) { float row = 1.24, bw = 0.30, v = mod(p.y + 0.2, row), s1 = 1.0 / 1.02; float a = inkAt(FLO, p * s1, px * s1, py * s1), b2 = inkAt(FLO, p.yx * s1 * 1.31 + 0.37, px.yx * s1 * 1.31, py.yx * s1 * 1.31);
        alb = mix(red, navy, b2 * 0.80); alb = mix(alb, cream, a * 0.86); float inb = step(v, bw), br = orn(BRD.xy + vec2(fract(p.x / 0.96), clamp(v / bw, 0.0, 1.0)) * BRD.zw, vec2(px.x / 0.96, px.y / bw) * BRD.zw, vec2(py.x / 0.96, py.y / bw) * BRD.zw); vec3 bc = mix(sage * 1.25 + 0.08, navy, br * 0.85); alb = mix(alb, bc, inb);
        for (int i = 0; i < 2; i++) { vec2 q = p - vec2(0.0, i == 0 ? 11.6 : -5.6); float r = length(q) / 2.15; if (r < 1.0) { vec2 c = q / 4.3 + 0.5; float m = orn(MED.xy + c * MED.zw, px / 4.3 * MED.zw, py / 4.3 * MED.zw); vec3 mc = mix(mix(cream, sage * 1.5, step(0.52, r) * step(r, 0.9)), red * 1.1, m); alb = mix(alb, mc, smoothstep(1.0, 0.985, r)); } } }
      else { alb = K == 1 ? vec3(0.225, 0.020, 0.026) : vec3(0.17, 0.02, 0.022); float m = inkAt(FLO, g * 1.5, gx * 1.5, gy * 1.5); alb = mix(alb, K == 1 ? alb * 2.0 : cream * 0.7, m * (K == 1 ? 0.45 : 0.55)); }
      float yarn = sin(g.x * 1100.0) * sin(g.y * 900.0); alb *= 0.93 + 0.20 * yarn * fuzz; alb *= 0.86 + 0.16 * mac.r; rough = 0.97; f0 = 0.02;
    } else if (M == 9) { alb = PAL[min(K, 15)]; alb *= 0.93 + 0.09 * mac.r; rough = K == 0 ? 0.28 : 0.55; if (K == 0) polish = 0.4; }
    else if (M == 10) { alb = vec3(0.74, 0.50, 0.15); rough = 0.38; f0 = 0.72; }
    else if (M == 11) { alb = vec3(0.94, 0.53, 0.145) * (0.95 + 0.08 * mac.r); rough = 0.42; f0 = 0.80; ${lite ? '' : `bump += (textureGrad(uSandN, g * 0.10, gx * 0.10, gy * 0.10).xy - 0.5) * 0.10;`} }
    else if (M == 12) { float gr = grad(uSand, g.yx * vec2(0.12, 1.4), gx.yx * vec2(0.12, 1.4), gy.yx * vec2(0.12, 1.4)).r / 0.7; alb = (K < 5 ? vec3(0.50, 0.285, 0.145) : K < 9 ? vec3(0.20, 0.105, 0.052) : vec3(0.085, 0.043, 0.030)) * (0.72 + 0.32 * gr); rough = 0.5; }
    else if (M == 13) { vec2 q = vP.xz * 0.9 + vP.y * 1.1; float n = grad(uSand, q * 0.23, dFdx(q) * 0.23, dFdy(q) * 0.23).r, n2 = grad(uSand, q * 0.05, dFdx(q) * 0.05, dFdy(q) * 0.05).r; alb = mix(vec3(0.026, 0.060, 0.012), vec3(0.105, 0.170, 0.035), vT) * (0.35 + 0.8 * n + 0.8 * n2 * n2); rough = 0.75; bump += (n - 0.6) * vec2(1.8, 1.4); }
    else if (M == 14) { alb = vec3(0.020, 0.026, 0.030); rough = 0.07; f0 = 0.05; polish = 1.0;
      if (vP.z > 38.0 && vP.y < 2.6) { vec2 z = vec2(0.11, 0.34), q = g / z, c = floor(q), f = fract(q); float k = clamp(1.2 - max(gf.x, gf.y) * 9.0, 0.0, 1.0), h = h1(c), on = step(0.10, f.x) * step(f.y, 0.35 + 0.5 * h1(c + 7.0)) * step(0.08, f.y); vec3 goods = 0.5 + 0.5 * cos(6.2832 * (h + vec3(0.0, 0.18, 0.42))); emit = mix(vec3(0.10, 0.075, 0.05), mix(vec3(0.05, 0.034, 0.022), mix(vec3(0.6), goods, 0.45) * vec3(0.30, 0.23, 0.16) * (0.5 + 0.5 * h), on), k) * (0.6 + 0.5 * vA) * 0.9; } }
    else if (M == 16 || M == 17) { alb = vec3(0.79, 0.79, 0.775) * (0.97 + 0.04 * mac.r); rough = 0.7; if (M == 17) { vec2 z = vec2(1.055, 1.0), q = vP.xz / z, w = (abs(dFdx(vP.xz)) + abs(dFdy(vP.xz))), f = (0.5 - abs(fract(q) - 0.5)) * z; vec2 l = (1.0 - smoothstep(vec2(0.010), vec2(0.014) + w, f)) * min(vec2(1.0), 0.03 / w); alb *= 1.0 - 0.34 * max(l.x, l.y); } }
    else if (M == 18) {                                        // ── roofs: K 0 pantiles, K 1 ribbed green metal; both follow the fall of the roof ──
      vec2 dn = normalize(Ng.xz + 1e-4), ac = vec2(-dn.y, dn.x); float a = dot(vP.xz, ac), d = dot(vP.xz, dn), wa = fwidth(a), wd = fwidth(d);
      if (K == 0) { float c = fract(a / 0.21), h = h1(vec2(floor(a / 0.21), floor(d / 0.27))), k = clamp(1.0 - wa * 5.0, 0.0, 1.0); alb = mix(vec3(0.40, 0.135, 0.075), vec3(0.30, 0.115, 0.075), smoothstep(0.3, 0.7, mac.g)) * mix(1.0, 0.72 + 0.5 * h, k); alb *= mix(0.80, 0.55 + 0.6 * sin(c * 3.1416), k); alb *= 1.0 - 0.35 * smoothstep(0.82, 1.0, fract(d / 0.27)) * clamp(1.0 - wd * 5.0, 0.0, 1.0); rough = 0.8; }
      else { float c = fract(a / 0.30), k = clamp(1.0 - wa * 3.5, 0.0, 1.0); alb = vec3(0.085, 0.205, 0.130) * (0.85 + 0.2 * mac.r) * mix(1.0, 0.75 + 0.6 * smoothstep(0.72, 0.86, c), k); rough = 0.45; }
    } else if (M == 19) { vec2 q = vec2(atan(vP.x, vP.z - sign(vP.z) * 23.6) * 4.05, vP.y) / vec2(0.115, 0.105); q.x += 0.5 * mod(floor(q.y), 2.0); vec2 f = fract(q) - 0.5; float r = length(f), w = fwidth(q.y), k = clamp(1.0 - w * 1.2, 0.0, 1.0); alb = mix(vec3(0.030, 0.028, 0.030), vec3(0.012, 0.016, 0.014), smoothstep(0.42, 0.36, r)); rough = mix(0.45, 0.12, k); polish = 0.6; bump += f * smoothstep(0.42, 0.3, r) * 1.1 * k; }
    else if (M == 20) { alb = K == 0 ? mix(vec3(0.055, 0.105, 0.022), vec3(0.105, 0.150, 0.045), mac.g) * (0.55 + 0.6 * grad(uSand, g * 0.7, gx * 0.7, gy * 0.7).r) : K == 1 ? mix(vec3(0.10, 0.13, 0.055), vec3(0.24, 0.23, 0.20), smoothstep(0.3, 0.8, mac.g)) : vec3(0.135, 0.135, 0.135) * (0.8 + 0.3 * mac.r) * (0.85 + 0.2 * tx.r); rough = 0.92; }
    else if (M == 21) { vec3 c = K == 8 ? vec3(0.50, 0.285, 0.145) : K == 0 ? vec3(0.115, 0.065, 0.045) : K == 1 ? vec3(0.56, 0.56, 0.54) : K == 2 ? vec3(0.13, 0.30, 0.28) : K == 3 ? vec3(0.08, 0.17, 0.10) : vec3(0.055, 0.060, 0.070); float s = fract(vP.y / 0.055), k = clamp(1.0 - fwidth(vP.y) * 26.0, 0.0, 1.0); alb = c * mix(0.78, 0.42 + 0.72 * smoothstep(0.0, 0.55, s) * smoothstep(1.0, 0.86, s), k); bump.y += (s - 0.5) * 0.5 * k; rough = 0.6; }
    else if (M == 22) { alb = vec3(0.8, 0.76, 0.66); rough = 0.4; if (vP.z < 28.0) emit = vec3(1.0, 0.74, 0.42) * 1.5; else emit = vec3(0.12, 0.11, 0.09); }
    else if (M == 23) { float r = fract(vP.y / 0.31), k = clamp(1.0 - fwidth(vP.y) * 6.0, 0.0, 1.0); alb = (K == 1 ? vec3(0.36, 0.33, 0.285) : vec3(0.12, 0.092, 0.066)) * (0.70 + 0.35 * mac.r) * (1.0 - 0.28 * k * smoothstep(0.86, 0.98, r)); rough = 0.9; }
    else if (M == 24) { alb = PAL[min(K, 15)] * (0.9 + 0.1 * mac.r); if (K == 13) alb = vec3(0.22, 0.32, 0.33); if (abs(Ng.y) < 0.5) { bool tall = K == 10 || K == 11 || K == 13 || K == 15; vec2 z = tall ? vec2(3.2, 3.3) : vec2(1.7, 3.3), q = vec2(u.x, vP.y) / z, f = fract(q); float w = tall ? step(0.06, f.x) * step(0.34, f.y) * step(f.y, 0.86) : step(0.28, f.x) * step(f.x, 0.72) * step(0.28, f.y) * step(f.y, 0.80) * step(vP.y, 7.0); alb = mix(alb, vec3(0.045, 0.055, 0.065), w * 0.85); if (K == 11) alb = mix(alb, vec3(0.5), 0.4); } }
    ${near(lite) ? stallSurf.paint(lite) + shopSurf.paint(lite) : ''}`,
  gloss: (lite) => near(lite) ? shopSurf.gloss(lite) + stallSurf.gloss(lite) : '',
};
