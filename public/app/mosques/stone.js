// ══ STONE ══
// One physically based material for a whole mosque. Vertices carry baked sky + bounce light and its dominant
// direction (path-traced offline); the sun is live, through a shadow map drawn once. Red sandstone, marble,
// inlay, paving and carpet are told apart by a per-vertex id, so a chunk of building is a single draw call.
import { SKY_GLSL, BAKE_MAX } from './light.js';
const THREE = window.THREE;

// ── Tileable stone textures, painted once on the GPU ── rgb = colour variation, a = height; normals in a second pass
const NOISE = /* glsl */`
  float h2(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13 + p.y); }
  float vn(vec2 p, float per) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    #define W(o) h2(mod(i + o, per) + 0.5)
    return mix(mix(W(vec2(0, 0)), W(vec2(1, 0)), f.x), mix(W(vec2(0, 1)), W(vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 u, float per) { float a = 0.5, s = 0.0; for (int i = 0; i < 6; i++) { s += a * vn(u * per, per); per *= 2.0; a *= 0.5; } return s / 0.984; }`;
const PAINT = {
  sand: /* glsl */`vec4 paint(vec2 u) {
    vec2 w = vec2(fbm(u + 0.13, 4.0), fbm(u + 0.57, 4.0)) - 0.5;
    float bed = fbm(vec2(u.x, u.y) + w * 0.16, 5.0), grain = vn(u * 256.0, 256.0), fine = vn(u * 512.0, 512.0), pit = smoothstep(0.80, 0.93, vn(u * 128.0 + 9.0, 128.0)) * smoothstep(0.45, 0.65, fbm(u + 0.3, 8.0));
    float band = 0.5 + 0.5 * sin((u.y * 6.0 + w.x * 3.4 + w.y * 1.5) * 6.2831853);
    vec3 c = mix(vec3(0.84, 0.77, 0.74), vec3(1.14, 1.20, 1.22), smoothstep(0.25, 0.75, bed));
    c *= 0.95 + 0.10 * band * smoothstep(0.4, 0.7, fbm(u + 0.7, 3.0)); c *= 0.90 + 0.13 * grain + 0.07 * fine; c *= 1.0 - 0.35 * pit;
    return vec4(c, 0.45 + 0.20 * (bed - 0.5) + 0.16 * (grain - 0.5) + 0.10 * (fine - 0.5) - 0.30 * pit); }`,
  marble: /* glsl */`vec4 paint(vec2 u) {
    vec2 w = vec2(fbm(u + 0.21, 3.0), fbm(u + 0.83, 3.0)) - 0.5; vec2 q = u + w * 0.34;
    float cloud = fbm(q, 3.0), v1 = abs(fbm(q + w * 0.4, 4.0) - 0.5), v2 = abs(fbm(q.yx + 0.4 + w * 0.3, 7.0) - 0.5);
    float vein = smoothstep(0.055, 0.0, v1) * smoothstep(0.35, 0.65, fbm(u + 0.5, 4.0)) * 0.9 + smoothstep(0.03, 0.0, v2) * 0.35;
    vec3 c = mix(vec3(0.90, 0.905, 0.92), vec3(1.05, 1.035, 1.0), smoothstep(0.3, 0.7, cloud)); c = mix(c, vec3(0.60, 0.62, 0.65), vein * 0.6);
    c = mix(c, vec3(1.02, 0.93, 0.78), 0.35 * smoothstep(0.55, 0.8, fbm(u + 0.9, 5.0))); c *= 0.97 + 0.05 * vn(u * 256.0, 256.0);
    return vec4(c, 0.5 + 0.10 * (cloud - 0.5) - 0.05 * vein + 0.05 * (vn(u * 200.0, 200.0) - 0.5)); }`,
};
export function paintStone(renderer, kind, size, aniso, bump) {
  const mk = () => { const t = new THREE.WebGLRenderTarget(size, size, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false, stencilBuffer: false }); t.texture.anisotropy = aniso; return t; };
  const a = mk(), b = mk(), vs = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const m1 = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: vs, fragmentShader: `varying vec2 vUv; ${NOISE} ${PAINT[kind]} void main() { vec4 c = paint(vUv); gl_FragColor = vec4(c.rgb * 0.7, c.a); }` });
  const m2 = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: a.texture } }, vertexShader: vs, fragmentShader: `varying vec2 vUv; uniform sampler2D t;
    float H(vec2 o) { return texture2DLodEXT(t, vUv + o / ${size}.0, 0.0).a; }
    void main() { float s = ${bump.toFixed(2)}; vec2 g = vec2(H(vec2(-1, 0)) - H(vec2(1, 0)), H(vec2(0, -1)) - H(vec2(0, 1))) * s; gl_FragColor = vec4(g * 0.5 + 0.5, H(vec2(0)), 1.0); }`, extensions: { shaderTextureLOD: true } });
  const s = new THREE.Scene(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m1), cam = new THREE.Camera(), prev = renderer.getRenderTarget(); q.frustumCulled = false; s.add(q);
  renderer.setRenderTarget(a); renderer.render(s, cam); q.material = m2; renderer.setRenderTarget(b); renderer.render(s, cam); renderer.setRenderTarget(prev);
  q.geometry.dispose(); m1.dispose(); m2.dispose();
  a.texture.owner = a; b.texture.owner = b;                    // only the render target frees the memory
  return [a.texture, b.texture];
}

// Distance-field atlas → R distance, G coverage, with mipmaps (coverage is what survives minification)
export function bakeOrnament(renderer, bmp, aniso) {
  const src = new THREE.CanvasTexture(bmp), rt = new THREE.WebGLRenderTarget(bmp.width, bmp.height, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false, stencilBuffer: false, format: THREE.RGFormat });
  src.flipY = false; src.generateMipmaps = false; src.minFilter = src.magFilter = THREE.NearestFilter; src.format = THREE.RedFormat; src.internalFormat = 'R8'; rt.texture.internalFormat = 'RG8'; rt.texture.anisotropy = aniso;
  const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: src } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'varying vec2 vUv; uniform sampler2D t; void main() { float d = texture2D(t, vUv).r; gl_FragColor = vec4(d, clamp((d - 0.5) * 12.0 + 0.5, 0.0, 1.0), 0.0, 1.0); }' });
  const s = new THREE.Scene(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), prev = renderer.getRenderTarget(); q.frustumCulled = false; s.add(q);
  renderer.setRenderTarget(rt); renderer.render(s, new THREE.Camera()); renderer.setRenderTarget(prev); q.geometry.dispose(); m.dispose(); src.dispose(); return rt;
}

export const S = {                                            // shared by everything drawn in a mosque
  uSand: { value: null }, uSandN: { value: null }, uMarb: { value: null }, uMarbN: { value: null }, uOrn: { value: null },
  uShadow: { value: null }, uShadowM: { value: new THREE.Matrix4() }, uShadowPx: { value: 1 / 4096 },
  uOrb: { value: new THREE.Vector4(0, -99, 0, 0) },                    // the visitor: xyz, brightness
  uExposure: { value: 1 }, uTime: { value: 0 }, uFade: { value: 1 }, uHall: { value: new THREE.Vector2() }, uNet: { value: new THREE.Vector4() }, uMus: { value: new THREE.Vector4() },
  SUN_DIR: { value: new THREE.Vector3() }, SUN_E: { value: new THREE.Vector3() }, uZenith: { value: new THREE.Vector3() }, uHorizon: { value: new THREE.Vector3() }, uGlow: { value: new THREE.Vector3() }, uAir: { value: new THREE.Vector3() }, uAirSun: { value: new THREE.Vector3() }, uHaze: { value: 0 }, uCloud: { value: 0 },
};
export function setLight(L) { for (const [u, k] of [['SUN_DIR', 'dir'], ['SUN_E', 'E'], ['uZenith', 'zenith'], ['uHorizon', 'horizon'], ['uGlow', 'glow'], ['uAir', 'air'], ['uAirSun', 'airSun']]) S[u].value.fromArray(L[k]); S.uHaze.value = L.haze; S.uCloud.value = L.cloud; }

export const COMMON = /* glsl */`
  precision highp float; precision highp int;
  uniform vec4 uOrb; uniform float uExposure, uTime, uFade; uniform vec2 uHall;
  ${SKY_GLSL}
  vec3 haze(vec3 c, vec3 p, vec3 cam) {                       // thin over the court, thick over the city
    vec3 v = p - cam; float d = length(v); v /= d;
    vec2 q = vec2(p.z, cam.z); bool a = abs(p.x) < uHall.x && q.x < uHall.y, b = abs(cam.x) < uHall.x && q.y < uHall.y;   // the air indoors is clear
    if (a && b) d *= 0.15; else if (a || b) d *= clamp((max(q.x, q.y) - uHall.y) / (abs(q.x - q.y) + 0.001), 0.15, 1.0);
    float f = 1.0 - exp(-pow(d * uHaze, 1.25));
    float s = max(dot(v, SUN_DIR), 0.0);
    vec3 air = mix(uAir, uAirSun, 0.65 * pow(s, 4.0));
    return mix(c, air, f);
  }
  vec3 film(vec3 x) {                                         // filmic shoulder with a gentle desaturation of the brights
    x *= uExposure; float l = dot(x, vec3(0.2126, 0.7152, 0.0722)); x = mix(x, vec3(l), 0.16 * smoothstep(0.7, 4.0, l));
    x = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
    x = pow(clamp(x, 0.0, 1.0), vec3(1.0 / 2.2));
    return mix(x, x * x * (3.0 - 2.0 * x), 0.38) * uFade;                    // a little print contrast
  }`;

const SHADOW = (taps) => /* glsl */`
  precision highp sampler2DShadow;
  uniform sampler2DShadow uShadow; uniform mat4 uShadowM; uniform float uShadowPx;
  float tapS(vec3 s, vec2 o) { return texture(uShadow, vec3(s.xy + o * uShadowPx, s.z)); }
  float shadowAt(vec3 p, vec3 n) {
    vec3 s = (uShadowM * vec4(p + n * 0.07 + SUN_DIR * 0.03, 1.0)).xyz;
    if (s.x < 0.0 || s.y < 0.0 || s.x > 1.0 || s.y > 1.0) return 1.0;
    float a = 0.0; ${taps === 1 ? 'a = tapS(s, vec2(0.0));' : `
    float r = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853; mat2 R = mat2(cos(r), sin(r), -sin(r), cos(r));
    ${Array.from({ length: taps }, (_, i) => { const q = Math.sqrt((i + 0.5) / taps) * 1.9, t = i * 2.399963; return `a += tapS(s, R * vec2(${(q * Math.cos(t)).toFixed(3)}, ${(q * Math.sin(t)).toFixed(3)}));`; }).join(' ')} a /= ${taps}.0;`}
    return a;
  }`;

const VERT = /* glsl */`
  precision highp float; precision highp int;
  in vec4 position, aN, aBake; in vec2 uv;
  uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
  out vec3 vP, vN, vD, vE; out vec2 vUv; out float vA; flat out float vM, vT;
  vec3 oct(vec2 e) { vec3 v = vec3(e, 1.0 - abs(e.x) - abs(e.y)); if (v.z < 0.0) v.xy = (1.0 - abs(v.yx)) * vec2(v.x >= 0.0 ? 1.0 : -1.0, v.y >= 0.0 ? 1.0 : -1.0); return normalize(v); }
  void main() {
    float w = position.w < 0.0 ? position.w + 65536.0 : position.w; vT = floor(w / 256.0); vM = w - vT * 256.0; vT /= 255.0;
    vec4 p = modelMatrix * vec4(position.xyz, 1.0); vP = p.xyz; vN = oct(aN.xy); vD = oct(aN.zw); vE = aBake.rgb; vA = aBake.a;
    vUv = uv * ((vM > 3.5 && vM < 5.5) || (vM > 14.5 && vM < 15.5) ? 1.0 / 16384.0 : 1.0 / 256.0);
    gl_Position = projectionMatrix * viewMatrix * p;
  }`;

const FRAG = (lite, taps, surf) => /* glsl */`
  ${COMMON} ${SHADOW(taps)}
  in vec3 vP, vN, vD, vE; in vec2 vUv; in float vA; flat in float vM, vT;
  uniform vec3 cameraPosition; uniform sampler2D uSand, uSandN, uMarb, uMarbN, uOrn; uniform vec4 uNet, uMus;
  out vec4 outC;
  // Ornament is a distance field: razor-sharp at any closeness, falling back to plain coverage once it is minified
  float ornPx(vec2 dx, vec2 dy) { return max(length(dx), length(dy)) * 4096.0; }
  float orn(vec2 c, vec2 dx, vec2 dy) { vec2 t = textureGrad(uOrn, c, dx, dy).rg; float px = ornPx(dx, dy); return mix(clamp((t.r - 0.5) * 12.0 / max(px, 0.02) + 0.5, 0.0, 1.0), t.g, smoothstep(0.7, 1.6, px)); }
  float ornH(vec2 c, vec2 dx, vec2 dy) { return clamp((textureGrad(uOrn, c, dx, dy).r - 0.5) * 4.0 + 0.5, 0.0, 1.0); }          // chamfered relief
  float h1(vec2 p) { p = fract(p * vec2(0.1031, 0.1030) + 0.017); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 5.31 + p.y); }
  // Coursed masonry with irregular block lengths. x: joint mask, yz: block hashes, w: distance to the joint
  vec4 blocks(vec2 p, float h, float l, float jw, vec2 fw) {
    float r = floor(p.y / h), o = h1(vec2(r, 7.0)) * l, x = p.x + o, c = floor(x / l), b0 = c * l + (h1(vec2(c, r)) - 0.5) * l * 0.55, b1 = (c + 1.0) * l + (h1(vec2(c + 1.0, r)) - 0.5) * l * 0.55;
    if (x < b0) { b1 = b0; c -= 1.0; b0 = c * l + (h1(vec2(c, r)) - 0.5) * l * 0.55; } else if (x > b1) { b0 = b1; c += 1.0; b1 = (c + 1.0) * l + (h1(vec2(c + 1.0, r)) - 0.5) * l * 0.55; }
    vec2 d = vec2(min(x - b0, b1 - x), min(p.y - r * h, (r + 1.0) * h - p.y)), a = 1.0 - smoothstep(vec2(jw) - fw * 0.5, vec2(jw) + fw, d); a *= min(vec2(1.0), jw * 2.2 / fw);
    return vec4(max(a.x, a.y), h1(vec2(c, r) + 3.1), h1(vec2(c, r) + 17.7), min(d.x, d.y));
  }
  vec3 grad(sampler2D t, vec2 u, vec2 dx, vec2 dy) { return textureGrad(t, u, dx, dy).rgb; }
  float line(float d, float w, float aa) { return (1.0 - smoothstep(w - aa * 0.5, w + aa, abs(d))) * min(1.0, 2.0 * w / aa); }
  ${surf.lib || ''}
  void main() {
    vec3 Ng = normalize(vN), V = cameraPosition - vP; float dist = length(V); V /= dist;
    vec2 u = vUv, dx = dFdx(u), dy = dFdy(u), fw = abs(dx) + abs(dy) + 1e-5;
    vec3 T = abs(Ng.y) > 0.72 ? vec3(1, 0, 0) : normalize(vec3(Ng.z, 0.0, -Ng.x)), B = abs(Ng.y) > 0.72 ? vec3(0, 0, 1) : normalize(cross(Ng, T)); if (abs(Ng.y) <= 0.72 && B.y < 0.0) B = -B;
    vec3 alb = vec3(0.4); float rough = 0.85, f0 = 0.04, polish = 0.0, wet = 0.0; vec2 bump = vec2(0.0); vec3 emit = vec3(0.0); int M = int(vM + 0.5);
    bool atlas = M == 4 || M == 5 || M == 15;
    // stone coordinates in metres, also for parts whose uv points into the ornament atlas
    vec2 g = atlas ? (abs(Ng.y) > 0.72 ? vP.xz : vec2(dot(vP, T), vP.y)) : u, gx = atlas ? dFdx(g) : dx, gy = atlas ? dFdy(g) : dy; vec2 gf = abs(gx) + abs(gy) + 1e-5;
    ${surf.paint(lite)}
    vec3 N = normalize(Ng - (T * bump.x + B * bump.y) * -1.0);
    vec3 E = vE * vE * vE * ${BAKE_MAX.toFixed(2)}; E *= 1.0 + 3.4 * exp(-5.0 * dot(E, vec3(0.3, 0.6, 0.1)));   // the eye (and every phone camera) opens up the shadows
    { float l = dot(E, vec3(0.25, 0.6, 0.15)); E = mix(E, vec3(l) * vec3(1.06, 0.98, 0.93), 0.62 * exp(-1.6 * l)); }                  // …and white-balances the red bounce light
    vec3 D = normalize(vD);
    float dir = clamp(1.0 + 1.15 * (dot(N, D) - dot(Ng, D)), 0.35, 1.8);
    float nl = max(dot(N, SUN_DIR), 0.0), sh = dot(Ng, SUN_DIR) > 0.0 ? shadowAt(vP, Ng) : 0.0;
    if (M == 13) { nl = 0.35 + 0.65 * nl; E *= 1.3; }
    // the visitor's orb: a warm lamp a hand above the ground, and the small shadow it casts in the sun
    vec3 oL = uOrb.xyz - vP; float od = dot(oL, oL), oa = dot(oL, SUN_DIR); sh *= 1.0 - 0.8 * smoothstep(0.26, 0.10, sqrt(max(0.0, od - oa * oa))) * step(0.0, oa) * smoothstep(3.0, 0.5, oa);
    vec3 glow = vec3(1.0, 0.56, 0.24) * uOrb.w * max(0.0, dot(N, oL) / sqrt(od + 1e-4) * 0.8 + 0.2) / (0.22 + od) * smoothstep(49.0, 9.0, od);
    vec3 col = alb * 0.3183099 * (E * dir + SUN_E * nl * sh + glow);
    // specular: sun (GGX), then what the surface mirrors — open sky where it can see it, the baked room where it can't
    vec3 H = normalize(V + SUN_DIR); float nh = max(dot(N, H), 0.0), nv = max(dot(N, V), 0.02), a2 = rough * rough * rough * rough, dd = nh * nh * (a2 - 1.0) + 1.0;
    float F = f0 + (1.0 - f0) * pow(1.0 - max(dot(V, H), 0.0), 5.0); vec3 sc = f0 > 0.5 ? alb : vec3(1.0);
    col += SUN_E * sc * nl * sh * min(8.0, a2 / (3.14159 * dd * dd) * F * 0.25 / max(0.12, nv * 0.7 + 0.3));
    vec3 R = reflect(-V, N); float Fa = f0 + (max(1.0 - rough, f0) - f0) * pow(1.0 - nv, 5.0);
    vec3 room = E * 0.3183099 * mix(1.0, 1.0 + 0.8 * dot(R, D), 0.7), env = room;
    float open = smoothstep(0.55, 1.0, vA) * smoothstep(-0.15, 0.25, R.y) * smoothstep(0.35, 1.6, dot(E, vec3(0.333))); env = mix(room, skyCol(R), open);
    ${surf.gloss?.(lite) || ''}
    col = mix(col, env * sc, f0 > 0.5 ? 0.85 : 0.0) + (f0 > 0.5 ? vec3(0.0) : env * Fa * (0.35 + 0.65 * polish));
    outC = vec4(film(haze(col + emit, vP, cameraPosition)), 1.0);
  }`;

// `surf` is the site's own table of finishes: { lib, paint(lite), gloss(lite) } — see jama-masjid-surfaces.js
export const stoneMaterial = ({ lite = false, taps = 6, surf }) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: S, vertexShader: VERT, fragmentShader: FRAG(lite, taps, surf) });
export const depthMaterial = () => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: {},
  vertexShader: 'precision highp float; in vec4 position; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; void main() { gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position.xyz, 1.0); }',
  fragmentShader: 'precision highp float; out vec4 c; void main() { c = vec4(1.0); }' });

// ── Sky ── drawn last, at the far plane
export const skyMaterial = () => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...S, uInv: { value: new THREE.Matrix4() } }, depthWrite: false,
  vertexShader: 'precision highp float; in vec3 position; uniform mat4 uInv; out vec3 vR; void main() { vec4 a = uInv * vec4(position.xy, 1.0, 1.0), b = uInv * vec4(position.xy, -1.0, 1.0); vR = a.xyz / a.w - b.xyz / b.w; gl_Position = vec4(position.xy, 0.999999, 1.0); }',
  fragmentShader: `${COMMON} in vec3 vR; uniform sampler2D uSand; out vec4 c;
    void main() { vec3 d = normalize(vR), s = skyCol(d); float mu = dot(d, SUN_DIR);
      if (d.y > 0.0) { vec2 q = d.xz / (d.y + 0.16) * 0.055; float n = texture(uSand, q + uTime * 0.00025).a * 0.6 + texture(uSand, q * 2.7 - uTime * 0.0004).a * 0.4; s += vec3(1.0, 0.96, 0.9) * smoothstep(0.44, 0.62, n) * uCloud * smoothstep(0.02, 0.35, d.y); }
      s = mix(s, mix(uAir, uAirSun, 0.65 * pow(max(mu, 0.0), 4.0)), smoothstep(0.16, 0.0, d.y));
      s += vec3(1.0, 0.88, 0.70) * (14.0 * smoothstep(0.99985, 0.99996, mu) + 1.6 * pow(max(mu, 0.0), 900.0)); c = vec4(film(s), 1.0); }` });

// ── Water ── planar reflection broken up by small ripples, over a dark green tank
export const waterMaterial = (tex) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...S, uRefl: { value: tex }, uReflM: { value: new THREE.Matrix4() } },
  vertexShader: 'precision highp float; in vec3 position; uniform mat4 modelMatrix, viewMatrix, projectionMatrix, uReflM; out vec3 vP; out vec4 vR; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; vR = uReflM * p; gl_Position = projectionMatrix * viewMatrix * p; }',
  fragmentShader: `${COMMON} ${SHADOW(1)} in vec3 vP; in vec4 vR; uniform vec3 cameraPosition; uniform sampler2D uRefl, uSandN; out vec4 c;
    void main() { vec2 p = vP.xz; float t = uTime; vec2 n = (texture(uSandN, p * 0.055 + vec2(t * 0.010, t * 0.007)).xy - 0.5) * 0.5 + (texture(uSandN, p * 0.021 - vec2(t * 0.006, -t * 0.004)).xy - 0.5) * 0.5;
      n += 0.010 * vec2(sin(p.x * 3.1 + p.y * 1.3 + t * 1.1) + 0.6 * sin(p.x * 6.3 - p.y * 2.9 - t * 1.7), sin(p.y * 4.7 + p.x * 0.9 - t * 1.3) + 0.6 * sin(p.y * 9.1 + p.x * 2.3 + t * 2.1));
      vec3 V = cameraPosition - vP; float d = length(V); V /= d; vec3 N = normalize(vec3(n.x * 0.55, 1.0, n.y * 0.55)); float nv = max(dot(N, V), 0.0), F = 0.03 + 0.97 * pow(1.0 - nv, 4.4);
      vec2 r = vR.xy / vR.w * 0.5 + 0.5; r += n * vec2(0.10, 0.22) * (0.35 + 1.0 / (1.0 + d * 0.18)); vec3 refl = texture(uRefl, clamp(r, 0.002, 0.998)).rgb;
      float sh = shadowAt(vP, vec3(0, 1, 0)); vec3 deep = vec3(0.012, 0.024, 0.017) * (0.8 + 1.8 * sh); vec3 H = normalize(V + SUN_DIR); float g = pow(max(dot(normalize(vec3(n.x * 1.6, 1.0, n.y * 1.6)), H), 0.0), 420.0) * sh;
      vec3 a = film(deep + vec3(6.0, 5.2, 4.2) * g); c = vec4(a * (1.0 - F) + refl * F + film(vec3(6.0, 5.2, 4.2) * g) * 0.5, 1.0); }` });

// ── Crystal and brass ── instanced beads for the chandeliers (lit by the chamber's own baked light, passed as uE)
export const beadMaterial = (E) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...S, uE: { value: E }, uShow: { value: 1 } },      // uShow < 1 dissolves it
  vertexShader: 'precision highp float; in vec3 position, normal; in vec4 iPos; in vec2 iKind; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; out vec3 vP, vN; out vec2 vK; void main() { float a = iKind.x * 6.283, c = cos(a), s = sin(a); mat3 R = mat3(c, 0, -s, 0, 1, 0, s, 0, c); vec4 p = modelMatrix * vec4(R * position * iPos.w + iPos.xyz, 1.0); vP = p.xyz; vN = R * normal; vK = iKind; gl_Position = projectionMatrix * viewMatrix * p; }',
  fragmentShader: `${COMMON} in vec3 vP, vN; in vec2 vK; uniform vec3 cameraPosition, uE; uniform float uShow; out vec4 c;
    void main() { if (uShow < 1.0 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= uShow) discard; vec3 N = normalize(vN), V = normalize(cameraPosition - vP), R = reflect(-V, N); float f = pow(1.0 - max(dot(N, V), 0.0), 3.0), e = smoothstep(0.35, 0.95, R.z) * smoothstep(0.7, -0.1, abs(R.y - 0.05)); vec3 E = uE * 0.32, col;
      if (vK.y < 0.5) { float g = fract(sin(dot(floor(R * 5.0) + vK.x * 40.0, vec3(12.9, 78.2, 37.7))) * 43758.5); col = E * vec3(0.95, 0.90, 0.78) * (0.42 + 0.5 * N.z) + vec3(1.0, 0.92, 0.80) * (0.08 + 0.85 * f) * e * 0.8 + vec3(1.2, 1.05, 0.85) * step(0.955, g) * 0.9; }
      else { col = vec3(0.60, 0.40, 0.16) * (E * 1.3 + vec3(1.0, 0.9, 0.75) * e * 0.9 + 0.25 * E * max(R.y, 0.0)); }
      c = vec4(film(haze(col, vP, cameraPosition)), 1.0); }` });

// ── Birds ── wings beat in the vertex shader; each instance has its own orbit
export const birdMaterial = () => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: S, side: THREE.DoubleSide,
  vertexShader: `precision highp float; in vec3 position; in vec4 iA, iB; uniform float uTime; uniform mat4 viewMatrix, projectionMatrix; out vec3 vP; out float vS;
    vec3 path(float t) { float a = iA.w + t * iB.x; return iA.xyz + vec3(cos(a) * iB.y + 2.0 * sin(a * 2.3 + iA.w), 1.6 * sin(a * 1.7 + iA.w * 3.0), sin(a) * iB.y * 0.72 + 1.6 * cos(a * 1.9)); }
    void main() { vec3 p = path(uTime), q = path(uTime + 0.05), f = normalize(q - p), r = normalize(cross(vec3(0, 1, 0), f)), u = cross(f, r); float kite = step(1.0, iB.z), fl = sin(uTime * mix(19.0, 2.0, kite) + iA.w * 40.0) * mix(0.9, 0.12, kite) * smoothstep(-0.55, 0.1, sin(uTime * 0.6 + iA.w * 9.0) + kite);
      vec3 l = position * iB.z; float w = abs(l.x); l.y += w * fl; l.x *= 1.0 - 0.25 * abs(fl); r = normalize(r - vec3(0, 0.45, 0) * sign(iB.x) * 0.7); vP = p + r * l.x + u * l.y + f * l.z; vS = 0.6 + 0.4 * u.y; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`,
  fragmentShader: `${COMMON} in vec3 vP; in float vS; uniform vec3 cameraPosition; out vec4 c; void main() { c = vec4(film(haze(vec3(0.075, 0.075, 0.085) * vS, vP, cameraPosition)), 1.0); }` });
