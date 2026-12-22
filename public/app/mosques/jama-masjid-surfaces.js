// ══ JAMA MASJID: FINISHES ══ — sandstone, marble, inlay, paving and carpet, told apart by the per-vertex id `M`.
// Spliced into the stone shader (stone.js FRAG), which provides the textures, helpers and the variables set here.
export const surf = {
  lib: /* glsl */`
  vec3 SANDC(float k) { return k < 0.5 ? mix(vec3(0.255, 0.078, 0.054), vec3(0.385, 0.136, 0.090), k * 2.0) : mix(vec3(0.385, 0.136, 0.090), vec3(0.500, 0.232, 0.160), k * 2.0 - 1.0); }
`,
  paint: (lite) => /* glsl */`
    if (M == 0 || M == 1 || M == 4 || M == 6 || M == 18) {    // ── sandstone ──
      vec2 s = g * 0.45 + vec2(vT * 3.7, vT * 1.9); vec3 tx = grad(uSand, s, gx * 0.45, gy * 0.45) / 0.7, mac = grad(uSand, g * 0.043 + 0.31, gx * 0.043, gy * 0.043) / 0.7;
      float k = 0.44 + (vT - 0.5) * 0.9, joint = 0.0;
      if (M == 0) { vec4 b = blocks(g, 0.60, 1.25, 0.0045, gf); joint = b.x; k += (b.y - 0.5) * 0.52; tx *= 0.94 + 0.12 * b.z; bump += (b.zy - 0.5) * 0.035; }
      if (M == 6) { vec4 b = blocks(g, 0.92, 1.42, 0.0075, gf); joint = b.x * 0.9; k += (b.y - 0.5) * 0.66; tx *= 0.90 + 0.18 * b.z; bump += (b.zy - 0.5) * 0.05; if (b.z > 0.955) { tx *= vec3(1.0, 1.28, 1.42); k += 0.25; } rough = 0.62 + 0.2 * b.z; polish = 0.35; }
      if (M == 1) { float w = max(gf.x, gf.y); vec4 b = blocks(g + 0.37, 1.9, 2.3, 0.003, gf); joint = b.x * 0.5; k += (b.y - 0.5) * 0.26; }
      alb = SANDC(clamp(k + (mac.r - 1.0) * 0.9, 0.0, 1.0)) * tx;
      if (M == 18) alb = vec3(0.26, 0.195, 0.135) * tx * mac;
      if (Ng.y < 0.72 && M != 6) { // rain: dark runs below ledges, pale salts creeping up from the ground
        float run = textureGrad(uSand, vec2(g.x * 0.33, g.y * 0.021), gx * vec2(0.33, 0.021), gy * vec2(0.33, 0.021)).a; alb *= mix(1.0, 0.70, smoothstep(0.46, 0.60, run) * (M == 0 ? 0.6 : 0.16) * smoothstep(0.55, 0.95, vA)); if (M == 0) alb = mix(alb, vec3(0.50, 0.36, 0.30), 0.14 * smoothstep(0.50, 0.40, run) * smoothstep(0.55, 0.95, vA)); }
      if (M == 6) { float mott = mac.g * tx.r; alb *= 0.80 + 0.30 * mott; alb = mix(alb, vec3(dot(alb, vec3(0.3, 0.6, 0.1))) * vec3(1.18, 0.98, 0.84), 0.26); }   // dust and feet
      alb = mix(alb, alb * 0.30, joint);
      ${lite ? '' : `bump += (textureGrad(uSandN, s, gx * 0.45, gy * 0.45).xy - 0.5) * (M == 6 ? 0.9 : 0.55);`}
      if (M == 4) {                                           // white marble let into red stone
        vec2 a = u, c = u; if (all(greaterThan(uNet.zw, vec2(0.0))) && u.x > uNet.x - 0.0005 && u.y > uNet.y - 0.0005) { vec2 q = (u - uNet.xy) / uNet.zw; if (q.y >= -0.01) c = uNet.xy + fract(q) * uNet.zw; }
        float m = orn(c, dx, dy); vec3 inl = vec3(0.68, 0.62, 0.53) * (grad(uMarb, g * 0.31, gx * 0.31, gy * 0.31) / 0.7) * (0.80 + 0.3 * mac.r);
        ${lite ? '' : `float e = 1.2 / 4096.0; float h0 = ornH(c, dx, dy); vec2 dm = vec2(ornH(c + vec2(e, 0), dx, dy) - h0, ornH(c + vec2(0, e), dx, dy) - h0); bump -= dm * 0.85 / (1.0 + 900.0 * (fw.x + fw.y));`}
        alb = mix(alb, inl, m * 0.92); rough = mix(rough, 0.5, m); }
    } else if (M == 2 || M == 3 || M == 5 || M == 7 || M == 11 || M == 15) {   // ── marble ──
      vec2 s = g * 0.26 + vec2(vT * 5.3, vT * 2.7); float joint = 0.0; vec3 tint = vec3(1.0);
      if (M == 2 || M == 5) { vec4 b = blocks(g + 0.2, 1.02, 1.55, 0.0022, gf); joint = b.x * 0.6; s += b.yz * 7.0; tint *= 0.90 + 0.13 * b.y; bump += (b.zy - 0.5) * 0.012; }
      if (M == 11) { vec4 b = blocks(vec2(g.x, g.y), 0.86, 1.6, 0.006, gf); joint = b.x * 0.75; s += b.yz * 7.0; tint *= 0.84 + 0.22 * b.y; }
      vec3 tx = grad(uMarb, s, gx * 0.26, gy * 0.26) / 0.7, mac = grad(uMarb, g * 0.05, gx * 0.05, gy * 0.05) / 0.7;
      alb = vec3(0.70, 0.665, 0.60) * tx * tint; rough = 0.42;
      if (M != 7 && Ng.y < 0.8) { float run = textureGrad(uSand, vec2(g.x * 0.42, g.y * 0.026), gx * vec2(0.42, 0.026), gy * vec2(0.42, 0.026)).a; float w = smoothstep(0.455, 0.555, run) * smoothstep(0.30, 0.85, vA); alb *= mix(vec3(1.0), vec3(0.70, 0.62, 0.50), w * (M == 11 ? 0.55 : 0.60)); }
      if (M == 11) { alb *= mix(vec3(0.86, 0.85, 0.83), vec3(1.04), mac.r - 0.2); rough = 0.55; }
      ${lite ? '' : `bump += (textureGrad(uMarbN, s, gx * 0.26, gy * 0.26).xy - 0.5) * 0.30;`}
      if (M == 5) { float m = orn(u, dx, dy); alb = mix(alb, vec3(0.030, 0.029, 0.031), m); }
      if (M == 15) { vec2 c = u, q = (u - uNet.xy) / uNet.zw; if (u.x > uNet.x - 0.0005 && q.y >= -0.01) c = uNet.xy + fract(q) * uNet.zw; float m = orn(c, dx, dy); alb *= 0.74 + 0.32 * m;
        ${lite ? '' : `float e = 2.0 / 4096.0; bump -= vec2(ornH(c + vec2(e, 0), dx, dy) - ornH(c - vec2(e, 0), dx, dy), ornH(c + vec2(0, e), dx, dy) - ornH(c - vec2(0, e), dx, dy)) * 0.75 / (1.0 + 700.0 * (fw.x + fw.y));`} }
      if (M == 7) { vec2 q = vP.xz / vec2(0.72, 1.86) + vec2(0.0, 0.30), f = fract(q); vec2 du = dFdx(vP.xz) / vec2(0.72, 1.86), dv = dFdy(vP.xz) / vec2(0.72, 1.86); float m = orn(uMus.xy + vec2(f.x, 1.0 - f.y) * uMus.zw, du * uMus.zw, dv * uMus.zw); alb = mix(alb * 0.93, vec3(0.05, 0.05, 0.052), m * 0.9); rough = 0.20; polish = 1.0; joint = 0.0; s = q; }
      alb = mix(alb, alb * 0.45, joint);
    } else if (M == 8) {                                      // ── striped kilim runner ──
      float x = u.x, v = u.y, aa = max(fw.x, 0.002), p = mod(x + vT * 9.0, 0.96), yarn = 0.5 + 0.5 * sin(v * 900.0) * sin(x * 700.0) * clamp(1.0 - fw.x * 260.0, 0.0, 1.0);
      vec3 brown = vec3(0.070, 0.050, 0.042), cream = vec3(0.40, 0.34, 0.27), red = vec3(0.42, 0.018, 0.026); alb = brown;
      for (int i = 0; i < 4; i++) { float c = i == 0 ? 0.06 : i == 1 ? 0.13 : i == 2 ? 0.80 : 0.88; alb = mix(alb, cream, line(p - c, 0.011, aa)); }
      alb = mix(alb, red * 0.75, line(p - 0.095, 0.014, aa)); alb = mix(alb, red * 0.75, line(p - 0.84, 0.018, aa));
      float e = min(v, 1.42 - v), saw = abs(fract(x * 24.0) - 0.5) * 0.10, inside = smoothstep(0.0, 0.012 + fw.y, e - 0.09 - saw - 0.07 * smoothstep(0.10, 0.155, abs(p - 0.46)));
      alb = mix(alb, red, inside * (1.0 - smoothstep(0.158, 0.162 + aa, abs(p - 0.46)))); alb = mix(alb, cream * 0.9, smoothstep(0.022, 0.018, e) * 0.5);
      alb *= 0.72 + 0.40 * yarn; alb *= 0.82 + 0.3 * grad(uSand, u * 0.21, dx * 0.21, dy * 0.21).r; rough = 0.97; f0 = 0.02; bump += vec2(cos(x * 700.0), cos(v * 900.0)) * 0.10 * clamp(1.0 - fw.x * 260.0, 0.0, 1.0);
    } else if (M == 9) { alb = vec3(0.028, 0.027, 0.030); rough = 0.38; }
    else if (M == 10) { alb = vec3(0.62, 0.40, 0.14); rough = 0.34; f0 = 0.75; }
    else if (M == 12) { alb = vec3(0.060, 0.034, 0.022) * (0.7 + 0.6 * grad(uSand, g.yx * vec2(0.1, 1.2), gx.yx * vec2(0.1, 1.2), gy.yx * vec2(0.1, 1.2)).r); rough = 0.6; }
    else if (M == 13) { vec2 q = vP.xz * 0.9 + vP.y * 1.1; float n = grad(uSand, q * 0.23, dFdx(q) * 0.23, dFdy(q) * 0.23).r; float n2 = grad(uSand, q * 0.05, dFdx(q) * 0.05, dFdy(q) * 0.05).r; alb = mix(vec3(0.022, 0.034, 0.013), vec3(0.066, 0.080, 0.030), vT) * (0.2 + 0.9 * n + 1.3 * n2 * n2); rough = 0.9; bump += (n - 0.6) * vec2(2.4, 1.8); }
    else if (M == 14) {                                       // the old city: plaster, brick, dark windows
      float t = vT; alb = t < 0.25 ? vec3(0.42, 0.24, 0.17) : t < 0.5 ? vec3(0.50, 0.44, 0.36) : t < 0.7 ? vec3(0.36, 0.42, 0.44) : t < 0.85 ? vec3(0.55, 0.52, 0.48) : vec3(0.52, 0.36, 0.26); alb *= 0.75 + 0.5 * fract(t * 37.0);
      if (abs(Ng.y) < 0.5) { vec2 q = vec2(u.x / 1.9 + t * 9.0, (vP.y + 9.0) / 3.1), f = fract(q); float w = step(0.3, f.x) * step(f.x, 0.7) * step(0.30, f.y) * step(f.y, 0.75) * step(0.22, h1(floor(q))); alb = mix(alb, vec3(0.05), w * 0.85); } else alb *= 0.8; }
    else if (M == 17) alb = vec3(0.23, 0.185, 0.14) * grad(uSand, vP.xz * 0.05, dFdx(vP.xz) * 0.05, dFdy(vP.xz) * 0.05);

`,
  gloss: (lite) => `
    ${lite ? '' : `if (M == 7 && vP.z < -0.2 && R.z > 0.02) {                // polished floor: the bright arcade, mirrored
      float soft = 0.05 + 0.02 * length(bump); float t = (-0.6 - vP.z) / R.z; vec3 q = vP + R * t; float bl = soft * t * 0.8 + 0.03, x = abs(q.x), l = abs(mod(x - 9.35, 4.32) - 2.16);
      float hgt = 4.57 + 1.55 * sqrt(max(0.0, 1.0 - l * l / 2.7)), op = smoothstep(1.66 + bl, 1.66 - bl, l) * smoothstep(hgt + bl * 2.0, hgt - bl * 2.0, q.y) * step(9.35, x) * step(x, 30.95);
      op = max(op, smoothstep(2.95 + bl, 2.95 - bl, x) * smoothstep(7.4 + bl, 7.4 - bl, q.y));
      if (vP.z < -10.3) { float tw = (-9.7 - vP.z) / R.z; vec3 w = vP + R * tw; float xw = abs(w.x), b2 = soft * tw + 0.05; float c = max(smoothstep(1.85 + b2, 1.85 - b2, abs(xw - 11.9)), max(smoothstep(2.6 + b2, 2.6 - b2, abs(xw - 20.4)), max(smoothstep(1.85 + b2, 1.85 - b2, abs(xw - 28.6)), smoothstep(2.95 + b2, 2.95 - b2, xw)))); op *= c * smoothstep(6.6, 5.9, w.y); }
      env = mix(room, vec3(1.05, 0.88, 0.74), op); Fa = 0.05 + 0.75 * pow(1.0 - nv, 4.2); }`}
`,
};
