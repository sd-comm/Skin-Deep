// ══ WORLD SHADING ══
// Shared uniforms, GLSL and materials for the hall, the orb and the floating pieces.
//
// The room used to be MeshStandardMaterial, evaluating every dynamic light for every pixel of the
// floor and walls. These materials light themselves instead: the static lamps are analytic (their
// positions travel with the geometry) and the only moving light they read is the orb. That buys
// the richer look at a lower fill cost, and exhibits opening/closing lights never recompiles them.
// The scene's real THREE lights still exist — they light the exhibits' own standard materials.
//
// The floor is a real mirror: everything is drawn a second time below y = 0 through a parent with
// scale.y = -1, and the polished floor blends over it. A shader detects the mirrored copy from the
// sign of its matrix determinant and shades it as the original, seen from a mirrored camera.
const THREE = window.THREE;

export const BEAM_N = 9;

export const U = {
  uTime:   { value: 0 },
  uOrbPos: { value: new THREE.Vector3(0, 0.55, 0) },
  uOrbI:   { value: 1 },        // 0..1, dimmed while an exhibit is in focus
  uReveal: { value: 0 },        // room light, 0..1
  uWave:   { value: 0 },        // reveal front travelling out from the centre, 0..1
  uFogD:   { value: 0.032 },
  uBeamP:  { value: Array.from({ length: BEAM_N }, () => new THREE.Vector2()) },
  uBeamC:  { value: Array.from({ length: BEAM_N }, () => new THREE.Vector3()) },
  uBeamI:  { value: new Array(BEAM_N).fill(0) },
  uPattern:{ value: null },
};

// An alternative look registers itself here (world/raw.js); core.start() lets it re-dress the finished hall.
export const skin = { roam: null, dress: null };                  // roam: { reach: how near the walls the orb may come, solids: [[x0, x1, z0, z1]] what stands in its way }

// ── GLSL ──
const VERT_WORLD = /* glsl */`
  vec4 wp4 = modelMatrix * vec4(position, 1.0);
  vec3 wn = mat3(modelMatrix) * normal;
  float flip = determinant(mat3(modelMatrix)) < 0.0 ? -1.0 : 1.0;
  gl_Position = projectionMatrix * viewMatrix * wp4;
  vP = vec3(wp4.x, wp4.y * flip, wp4.z);
  vN = vec3(wn.x, wn.y * flip, wn.z);
  vCam = vec3(cameraPosition.x, cameraPosition.y * flip, cameraPosition.z);
`;

// A dark hall as a reflection source: overhead softbox, a ring of warm lamp strips, a low horizon.
export const STUDIO = /* glsl */`
  vec3 studio(vec3 d) {
    float up = d.y;
    vec3 c = mix(vec3(0.030, 0.019, 0.012), vec3(0.13, 0.095, 0.065), smoothstep(-0.3, 1.0, up));
    c += vec3(1.0, 0.90, 0.74) * 2.3 * smoothstep(0.78, 0.93, up);
    float s = abs(fract(atan(d.z, d.x) * 1.2732395) - 0.5) * 2.0;
    c += vec3(1.0, 0.70, 0.38) * 1.25 * smoothstep(0.55, 0.92, s) * smoothstep(-0.05, 0.12, up) * smoothstep(0.66, 0.36, up);
    c += vec3(0.62, 0.33, 0.13) * 0.45 * exp(-abs(up + 0.05) * 8.0);
    return c;
  }
`;

const OUTPUT = /* glsl */`
  #if defined( TONE_MAPPING )
    gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
  #else
    // Mobile runs with renderer tone mapping off; apply the same filmic shoulder here.
    { vec3 x = gl_FragColor.rgb * 0.69;
      gl_FragColor.rgb = clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
  #endif
`;

const FOG = /* glsl */`
  float fogOf(vec3 p, vec3 cam) { float d = length(p - cam) * uFogD; return exp(-d * d); }
`;

const COMMON = /* glsl */`
  uniform float uTime, uOrbI, uReveal, uWave, uFogD;
  uniform vec3 uOrbPos;
  varying vec3 vP, vN, vCam;
  ${FOG}
  float revealAt(vec3 p) { return uReveal * smoothstep(0.0, 6.0, uWave * 38.0 - length(p.xz)); }
  // Warm pool thrown by the orb. Range-limited so far walls stay dark.
  float orbFalloff(float d) { float k = max(1.0 - d / 9.5, 0.0); return k * k / (0.32 + d * d * 0.20); }
`;
const ORB_COL = 'vec3(1.0, 0.60, 0.25)';

// ══ GIRIH PATTERN ══
// An original eight-fold star lattice (Hankin's polygons-in-contact method on the octagon/square
// tiling), solved as a distance field and rendered ONCE into a mipmapped texture at boot.
//   RG = bevel normal, B = hairline mask (floor inlay), A = strap mask (pierced screens, carving)
export function bakePattern(renderer, size, aniso) {
  const rt = new THREE.WebGLRenderTarget(size, size, {
    wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
    minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
    generateMipmaps: true, depthBuffer: false, stencilBuffer: false,
  });
  rt.texture.anisotropy = aniso;
  const mat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */`
      varying vec2 vUv;
      float seg(vec2 p, vec2 a, vec2 b) {
        vec2 pa = p - a, ba = b - a;
        return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0));
      }
      vec2 fold(vec2 p, float n) {
        float s = 6.2831853 / n, a = atan(p.y, p.x + 1e-7);
        a = abs(a - s * floor(a / s + 0.5));
        return length(p) * vec2(cos(a), sin(a));
      }
      // Distance to the strap centreline
      float girih(vec2 uv) {
        vec2 c = fract(uv) - 0.5, k = 0.5 - abs(c);
        float d;
        if (k.x + k.y < 0.29289) {                       // corner square: four-point star
          vec2 p = fold(vec2(k.x + k.y, k.y - k.x) * 0.70710678, 4.0);
          d = seg(p, vec2(0.20711, 0.0), vec2(0.0607, 0.0607));
        } else {                                         // octagon: eight-point star in a rosette
          vec2 p = fold(c, 8.0), X = vec2(0.25, 0.10355);
          d = min(seg(p, vec2(0.5, 0.0), X), seg(p, X, vec2(0.20711, 0.0)));
        }
        return d;
      }
      float height(vec2 uv) { return smoothstep(0.021, 0.012, girih(uv)); }
      void main() {
        const float e = 0.0016;
        vec2 g = vec2(0.0); float m = 0.0, tone = 0.0;
        for (int i = 0; i < 4; i++) {                    // 2x2 supersample
          vec2 o = (vec2(mod(float(i), 2.0), floor(float(i) * 0.5)) - 0.5) * ${(0.5 / size).toFixed(8)};
          vec2 u = vUv + o; float gi = girih(u);
          m += smoothstep(0.0052, 0.0036, gi); tone += smoothstep(0.0175, 0.0155, gi);
          g += vec2(height(u - vec2(e, 0.0)) - height(u + vec2(e, 0.0)),
                    height(u - vec2(0.0, e)) - height(u + vec2(0.0, e)));
        }
        gl_FragColor = vec4(g * 0.25 * 0.5 + 0.5, m * 0.25, tone * 0.25);
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  const s = new THREE.Scene(); s.add(quad);
  renderer.setRenderTarget(rt);
  renderer.render(s, new THREE.Camera());
  renderer.setRenderTarget(null);
  quad.geometry.dispose(); mat.dispose();
  U.uPattern.value = rt.texture;
  return rt.texture;
}

// ══ FLOOR ══
// Honed limestone with a hairline girih inlay. Alpha is the mirror strength: the reflected hall below y = 0
// shows through where the stone is polished and the view is grazing.
export function makeFloorMaterial(cell, wallAxis, wallDiag) {
  return new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: true,
    vertexShader: `varying vec3 vP, vN, vCam; void main(){ ${VERT_WORLD} }`,
    fragmentShader: /* glsl */`
      ${COMMON} ${STUDIO}
      uniform sampler2D uPattern;
      uniform vec2 uBeamP[${BEAM_N}]; uniform vec3 uBeamC[${BEAM_N}]; uniform float uBeamI[${BEAM_N}];
      float ringLine(float d, float r, float w) {
        float aa = fwidth(d) + 0.001;
        return smoothstep(w + aa, w, abs(d - r)) * min(1.0, w * 3.0 / aa);
      }
      void main() {
        vec4 t = texture2D(uPattern, vP.xz / ${cell.toFixed(3)} + 0.5);
        vec3 V = normalize(vCam - vP);
        vec3 N = vec3(0.0, 1.0, 0.0);

        // Beam pools: one soft falloff, no hard edge.
        vec3 pool = vec3(0.0); float near = 1e3;
        for (int i = 0; i < ${BEAM_N}; i++) {
          vec2 q = vP.xz - uBeamP[i];
          float d = length(q);
          near = min(near, d);
          if (d < 4.6) pool += uBeamC[i] * uBeamI[i] * exp(-d * d * 0.30) * smoothstep(4.6, 2.6, d);
        }

        // Inlay: hairline girih, and a single ring around each station
        float ring = ringLine(near, 2.2, 0.012);
        float strap = max(t.b * smoothstep(2.18, 2.20, near), ring);
        vec3 stone = vec3(0.150, 0.126, 0.104);
        vec3 brass = vec3(0.40, 0.31, 0.21);
        vec3 alb = mix(stone, brass, strap * 0.8);

        float rv = revealAt(vP);

        // Orb
        vec3 L = uOrbPos - vP; float d = length(L); L /= d;
        float ndl = max(dot(N, L), 0.0);
        vec3 orb = ${ORB_COL} * uOrbI * orbFalloff(d);
        vec3 col = alb * orb * (ndl * 0.75 + 0.25) * 6.2;
        vec3 Hv = normalize(L + V);
        float sp = max(dot(N, Hv), 0.0);
        col += orb * pow(sp, 60.0) * mix(0.22, 0.7, strap);

        // Beams (from straight above) + light spilling out of the arcades + ambient
        col += alb * pool * 3.4;
        float edge = min(${wallAxis.toFixed(2)} - max(abs(vP.x), abs(vP.z)), ${wallDiag.toFixed(2)} - (abs(vP.x) + abs(vP.z)) * 0.70710678);
        col += alb * rv * (vec3(1.0, 0.78, 0.56) * 0.95 * exp(-max(edge, 0.0) * 0.30) + vec3(0.30, 0.26, 0.22) * 0.75);

        float fr = pow(1.0 - max(dot(V, vec3(0.0, 1.0, 0.0)), 0.0), 3.0);
        float mirror = mix(0.07, 0.46, fr);
        gl_FragColor = vec4(col * fogOf(vP, vCam) / (1.0 - mirror * 0.5), 1.0);
        ${OUTPUT}
        gl_FragColor.a = 1.0 - mirror;
      }`,
    extensions: { derivatives: true },
  });
}

// ══ ARCHITECTURE ══
// One material for the whole merged hall. Per-part attributes:
//   aLamp = nearest lamp's position, aGlow = its colour x strength,
//   aKind = 0 plaster · 1 dark bronze · 2 backlit lattice · 3 lamp glass · 4 carved star frieze
export function makeHallMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: /* glsl */`
      attribute vec3 aLamp, aGlow; attribute float aKind;
      varying vec3 vP, vN, vCam, vLamp, vGlow; varying float vKind; varying vec2 vUv2;
      void main() { ${VERT_WORLD} vLamp = aLamp; vGlow = aGlow; vKind = aKind; vUv2 = uv; }`,
    fragmentShader: /* glsl */`
      ${COMMON} ${STUDIO}
      uniform sampler2D uPattern; uniform float uBeamI[${BEAM_N}];
      varying vec3 vLamp, vGlow; varying float vKind; varying vec2 vUv2;
      float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      void main() {
        vec3 N = normalize(vN), V = normalize(vCam - vP);
        float rv = revealAt(vP), fog = pow(fogOf(vP, vCam), 0.55);   // the far walls stay just legible
        vec3 col;
        if (vKind > 2.5 && vKind < 3.5) {                              // lamp glass
          float f = max(dot(N, V), 0.0);
          col = vGlow * (0.35 + 1.5 * f * f) * (0.93 + 0.07 * sin(uTime * 2.3 + vLamp.x * 3.0 + vLamp.z));
          gl_FragColor = vec4(col * (rv + 0.02) * fog, 1.0);
        } else {
          // Along-wall coordinate for the plaster grain, whichever way the wall faces
          vec2 hN = normalize(vec2(N.z, -N.x) + 1e-5);
          vec2 q = abs(N.y) > 0.7 ? vP.xz : vec2(dot(vP.xz, hN), vP.y);
          float n = vnoise(q * 1.7) * 0.6 + vnoise(q * 7.0) * 0.4;
          vec3 alb = vec3(0.44, 0.385, 0.325) * (0.90 + 0.18 * n);
          float strap = 0.0;
          if (vKind > 1.5) {
            vec4 t = texture2D(uPattern, vUv2);
            strap = t.a;
            vec3 T = vec3(hN.x, 0.0, hN.y);
            N = normalize(N + (T * (t.r - 0.5) + vec3(0.0, 1.0, 0.0) * (t.g - 0.5)) * 1.3);
          }

          // Nearest lamp: wrapped diffuse so carved edges roll off instead of clipping to black
          vec3 L = vLamp - vP; float d2 = dot(L, L); L *= inversesqrt(d2 + 1e-4);
          vec3 lamp = vGlow * (max(dot(N, L), 0.0) * 0.88 + 0.12) / (0.55 + d2 * 0.085);
          float ao = mix(0.45, 1.0, smoothstep(0.0, 1.6, vP.y));
          vec3 amb = mix(vec3(0.110, 0.084, 0.064), vec3(0.165, 0.138, 0.112), N.y * 0.5 + 0.5) * ao;
          vec3 light = (lamp * 2.3 + amb) * rv;
          // The centre dais is lit by its own beam before the rest of the hall wakes
          light += vec3(1.0, 0.86, 0.66) * uBeamI[0] * max(N.y, 0.12) * smoothstep(3.0, 0.6, length(vP.xz)) * step(vP.y, 1.0) * 0.85;

          vec3 Lo = uOrbPos - vP; float d = length(Lo); Lo /= d;
          vec3 orb = ${ORB_COL} * uOrbI * orbFalloff(d);
          light += orb * (max(dot(N, Lo), 0.0) * 0.85 + 0.15) * 3.2;

          if (vKind > 0.5 && vKind < 1.5) {                            // brass
            vec3 R = reflect(-V, N);
            vec3 b = vec3(0.62, 0.46, 0.30);
            col = b * (studio(R) * (rv * 0.55 + 0.02) + light * 0.25);
            col += b * orb * pow(max(dot(R, Lo), 0.0), 24.0) * 1.5;
          } else if (vKind > 1.5 && vKind < 2.5) {                     // backlit lattice
            float rise = exp(-vP.y * 0.24);
            float m = smoothstep(0.35, 0.65, strap);
            vec3 back = vGlow * (0.22 + 0.95 * rise) * rv;
            col = mix(back * (0.55 + 0.45 * n), alb * 0.55 * light + vGlow * rv * 0.05, m);
          } else if (vKind > 3.5) {                                    // star frieze
            col = alb * light * mix(0.72, 1.0, strap);
          } else {
            col = alb * light;
          }
          gl_FragColor = vec4(col * fog, 1.0);
        }
        ${OUTPUT}
      }`,
    extensions: { derivatives: true },
  });
}

// ══ BRONZE ══ (rings, frames)
export function makeBrassMaterial(vis = 1, opts = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uVis: { value: vis }, uTint: { value: new THREE.Color(0.80, 0.62, 0.43) }, opacity: { value: 1 } },
    ...opts,
    vertexShader: `varying vec3 vP, vN, vCam; void main(){ ${VERT_WORLD} }`,
    fragmentShader: /* glsl */`
      ${COMMON} ${STUDIO}
      uniform float uVis, opacity; uniform vec3 uTint;
      void main() {
        vec3 N = normalize(vN), V = normalize(vCam - vP), R = reflect(-V, N);
        if (dot(N, V) < 0.0) N = -N;
        float f = pow(1.0 - max(dot(N, V), 0.0), 4.0);
        vec3 col = studio(R) * mix(uTint, vec3(1.0), f * 0.6) * 1.05 * uVis;
        vec3 L = uOrbPos - vP; float d = length(L); L /= d;
        vec3 orb = ${ORB_COL} * uOrbI * orbFalloff(d);
        col += uTint * orb * (pow(max(dot(R, L), 0.0), 18.0) * 1.6 + max(dot(N, L), 0.0) * 0.30);
        gl_FragColor = vec4(col * fogOf(vP, vCam), opacity);
        ${OUTPUT}
      }`,
  });
}

// ══ CUT GLASS ══
// Refraction is faked by bending the view ray into the same procedural hall and snapping it to
// coarse internal facets, with a little dispersion; a lamp burns inside (uGlow).
export function makeGemMaterial(tint, deep, vis = 1, glow = 1) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uVis: { value: vis }, uGlow: { value: glow },
      uTint: { value: new THREE.Color(tint) }, uDeep: { value: new THREE.Color(deep) } },
    vertexShader: /* glsl */`
      varying vec3 vP, vN, vCam, vO, vVo;
      void main() { ${VERT_WORLD}
        vO = position;
        vVo = normalize(transpose(mat3(modelMatrix)) * vec3(cameraPosition - wp4.xyz)); }`,
    fragmentShader: /* glsl */`
      ${COMMON} ${STUDIO}
      uniform float uVis, uGlow; uniform vec3 uTint, uDeep;
      varying vec3 vO, vVo;
      vec3 inner(vec3 d) { return studio(normalize(d + 0.55 * normalize(floor(d * 2.6 + 0.5) + 0.01))); }
      void main() {
        vec3 N = normalize(vN), V = normalize(vCam - vP), R = reflect(-V, N);
        float ndv = max(dot(N, V), 0.0);
        float F = 0.05 + 0.95 * pow(1.0 - ndv, 5.0);
        vec3 body = vec3(inner(refract(-V, N, 0.645)).r, inner(refract(-V, N, 0.660)).g, inner(refract(-V, N, 0.675)).b);
        // Path length: thick through the middle, thin at the rim
        vec3 absorb = mix(mix(uTint, vec3(0.92, 0.88, 0.82), 0.35), uDeep, 0.10 + 0.28 * (1.0 - ndv));
        vec3 col = absorb * body * 2.1;
        // The lamp inside, seen through the facets
        float core = exp(-dot(cross(vO, normalize(vVo)), cross(vO, normalize(vVo))) * 42.0);
        col += (uDeep * 0.07 + uTint * (0.05 + core * 0.26)) * uGlow;
        col += studio(R) * F * 1.6 + studio(R) * 0.16;
        vec3 L = uOrbPos - vP; float d = length(L); L /= d;
        col += ${ORB_COL} * uOrbI * orbFalloff(d) * pow(max(dot(R, L), 0.0), 40.0) * 1.8;
        gl_FragColor = vec4(col * uVis * fogOf(vP, vCam), 1.0);
        ${OUTPUT}
      }`,
  });
}

// ══ ORB ══ — a slow-burning ember behind glass
export function makeOrbMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: `varying vec3 vP, vN, vCam, vO; void main(){ ${VERT_WORLD} vO = normal; }`,
    fragmentShader: /* glsl */`
      ${COMMON} ${STUDIO}
      varying vec3 vO;
      float swirl(vec3 p) {
        float a = 0.0, w = 0.55;
        for (int i = 0; i < 3; i++) {
          p += 0.62 * sin(p.yzx * 1.7 + uTime * 0.35);
          a += w * (0.5 + 0.5 * sin(p.x * 1.9) * cos(p.y * 2.1 + p.z)); p *= 1.75; w *= 0.55;
        }
        return a;
      }
      void main() {
        vec3 N = normalize(vN), V = normalize(vCam - vP);
        float ndv = max(dot(N, V), 0.0), s = swirl(vO * 1.6);
        vec3 col = mix(vec3(0.95, 0.40, 0.10), vec3(1.45, 0.98, 0.52), smoothstep(0.25, 1.0, ndv) * (0.45 + 0.75 * s));
        col *= 0.55 + 0.45 * uOrbI;
        gl_FragColor = vec4(col * fogOf(vP, vCam), 1.0);
        ${OUTPUT}
      }`,
  });
}

// ══ LIGHT SHAFTS ══ — soft-edged cone with drifting dust, brightest at the lamp
export function makeBeamMaterial(color) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uColor: { value: new THREE.Color(color) }, uI: { value: 0 } },
    transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec3 vP, vN, vCam; varying float vH; void main(){ ${VERT_WORLD} vH = uv.y; }`,
    fragmentShader: /* glsl */`
      ${COMMON}
      uniform vec3 uColor; uniform float uI; varying float vH;
      void main() {
        vec3 V = normalize(vCam - vP), N = normalize(vN);
        vec2 vh = normalize(V.xz + 1e-5), nh = normalize(N.xz + 1e-5);
        float soft = pow(abs(dot(vh, nh)), 2.4);
        float dust = 0.88 + 0.12 * sin(vP.x * 2.1 + uTime * 0.23 + sin(vP.y * 1.3 - uTime * 0.31) * 1.7) * sin(vP.z * 1.9 - uTime * 0.17 + vP.y * 0.9);
        float a = soft * dust * (0.22 + 0.78 * vH * vH) * smoothstep(0.0, 0.10, vH) * uI;
        gl_FragColor = vec4(uColor * a * fogOf(vP, vCam), 1.0);
      }`,
  });
}
