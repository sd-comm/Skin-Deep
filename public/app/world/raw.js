// ══ THE RAW LOOK ══ (?look=raw)
// The hall as a sun-faded print: warm paper, five worn poster inks printed slightly out of register, sheets pasted over painted walls.
// Inert without the flag. It only swaps materials on the finished hall (`skin.dress`, called once by core.start); the geometry, the mosques,
// the photographs and every control are untouched.
//
//   legible   the room has to read before it feels rough: soft light, dots that only roughen a tone (`toner`). The roughness is in the content: ripped
//             posters over posters, tape, notices, chipped paint, damp.
//   colour    each piece, and the wall behind it, has its own ink. An earlier version, black with one neon green, looked like The Matrix.
//
// Letters are single practice letters (tools/look/mashq.html), never words, and stay on the walls: nothing is written on the floor,
// and the floor is opaque here, so nothing written is reflected in it either.
import { U, skin } from './shading.js';
import { R, INKS, VERT, PRINT, WALLS, loadLook } from './look-kit.js';
const THREE = window.THREE, Q = new URLSearchParams(location.search);

// ── Walls, ceiling, plinths ──
const hallMat = () => new THREE.ShaderMaterial({
  uniforms: { ...U, ...R }, extensions: { derivatives: true },
  vertexShader: `attribute vec3 aLamp, aGlow; attribute float aKind; varying vec3 vP, vN, vLamp; varying float vKind, vG; varying vec2 vUv2;
    void main() { ${VERT} vLamp = aLamp; vG = dot(aGlow, vec3(0.333)); vKind = aKind; vUv2 = uv; }`,
  fragmentShader: /* glsl */`
    ${PRINT} ${WALLS}
    uniform float uBeamI[9];
    varying vec3 vLamp; varying float vKind, vG; varying vec2 vUv2;
    void main() {
      vec3 N = normalize(vN), V = normalize(cameraPosition - vP);
      float rv = revealAt(vP), fog = pow(fogOf(vP), 0.40);
      // which of the eight walls this faces, so prints run flat along it
      float k = floor(atan(N.x, N.z) * 1.2732395 + 0.5) * 0.78539816; vec3 W = vec3(sin(k), 0.0, cos(k));
      bool level = abs(N.y) > 0.7; bool flat_ = dot(N, W) > 0.995;
      vec2 q = level ? vP.xz : vec2(dot(vP.xz, vec2(W.z, -W.x)), vP.y);

      vec3 L = vLamp - vP; float d2 = dot(L, L); L *= inversesqrt(d2 + 1e-4);
      float lit = min(vG * (max(dot(N, L), 0.0) * 0.88 + 0.12) / (0.55 + d2 * 0.085) * 0.95, 0.60) + 0.40 + 0.07 * N.y + 0.06 * dot(N, vec3(0.6, 0.0, 0.8));
      lit *= mix(0.80, 1.0, smoothstep(0.0, 1.6, vP.y)); if (vP.y < 0.2) lit += 0.25 * max(N.y, 0.0);
      lit *= rv;
      lit += orbLight(vP) * (max(dot(N, normalize(uOrbPos - vP)), 0.0) * 0.8 + 0.2) * 0.35;
      lit += uBeamI[0] * max(N.y, 0.10) * smoothstep(3.0, 0.6, length(vP.xz)) * step(vP.y, 1.0) * 1.1 * (1.0 - rv);

      vec3 own = inkOf(k * 1.2732395 + 8.0), c = PAPER * (0.90 + 0.08 * vnoise(q * 1.3));             // this wall's ink, and plain distempered wall
      if (vKind > 2.5 && vKind < 3.5) { c = vec3(1.0, 0.97, 0.90); lit = max(lit, rv); }              // lamps
      else if (vKind > 1.5) {                                                                         // star lattice and carved friezes, printed twice, not quite in register
        vec2 u = vUv2 * (vKind < 2.5 ? 0.5 : 1.0); float eat = vnoise(q * 9.0) * 0.22;
        float s = smoothstep(0.35, 0.60, texture2D(uPattern, u).a - eat);
        if (vKind < 2.5) { float s2 = smoothstep(0.35, 0.60, texture2D(uPattern, u + vec2(0.022, 0.016)).a);
          c = PAPER * mix(vec3(1.0), inkOf(k * 1.2732395 + 10.0), s2 * 0.45) * mix(vec3(1.0), own, s); lit = rv * (0.80 + 0.25 * exp(-vP.y * 0.26)); }
        else c = mix(PAPER * 0.95, own, 0.62 * (1.0 - s));
      } else if (vKind > 0.5) c = INK * 1.6;                                                          // metal
      else if (flat_) {
        // straight on the wall: one star, metres across, in the wall's ink, and letters running down from the ceiling in black
        float scuff = vnoise(q * 1.1) * 0.6 + vnoise(q * 7.0) * 0.4;
        float star = smoothstep(0.42, 0.50, texture2D(uPattern, q / 8.5 + 0.13 * k).a - 0.10 * scuff);
        c = mix(c, own, star * 0.40 * smoothstep(0.75, 0.45, scuff));
        float low = 6.6 + 1.6 * vnoise(vec2(q.x * 0.5, k)), run = 1.0 - texture2D(uMashq, q * vec2(0.105, 0.085)).r;
        if (vP.y > 9.2) c = mix(c, INK * 1.6, run * 0.86 * smoothstep(0.80, 0.55, scuff));
        else c = mix(c, INK * 1.6, run * 0.62 * smoothstep(low, low + 0.7, vP.y));
        float edge = 1.55 + (vnoise(q * vec2(5.0, 1.0)) - 0.5) * 0.05;                                // the painted lower wall, chipped back to plaster
        float chip = smoothstep(0.58, 0.62, vnoise(q * vec2(2.2, 4.0)) * 0.62 + vnoise(q * 13.0) * 0.38);
        if (vP.y < edge) c = mix(mix(own, INK, 0.10 + 0.22 * smoothstep(0.7, 0.0, vP.y)), vec3(0.62, 0.55, 0.47), chip);
        if (vP.y > 0.36 && vP.y < 7.9 && onWall(vP, W, k * 1.2732395)) {
          paste(q + vec2(k * 7.0, 0.9), vec2(3.7, 4.3), 4.0 + k, 0.46, 0.75, 0.0, c);
          paste(q + vec2(k * 3.0, 0.35), vec2(2.0, 2.5), 1.0 + k, 0.42 * smoothstep(7.0, 4.2, vP.y), 0.55, 0.0, c);
          paste(q + vec2(k * 5.0, 0.15), vec2(1.25, 1.45), 9.0 + k, 0.34 * smoothstep(4.4, 3.0, vP.y), 0.18, 1.0, c);
        }
      }
      if (doorLabel(vP)) c = INK;                                                                     // a dark label behind each mosque's name

      float drag = vnoise(vec2(q.x * 7.0, q.y * 0.22));                                               // damp and drips
      float tone = clamp(lit * mix(1.0, fog, 0.35), 0.0, 1.0) * (1.0 - smoothstep(0.62, 0.90, drag) * 0.26) * (1.0 - 0.16 * smoothstep(0.55, 0.75, vnoise(q * 0.45)));
      float p = clamp(toner(q, tone, 0.3) - specks(q, 46.0, 0.008, 0.0) * 0.4 * lit, 0.0, 1.0);
      vec3 col = shade(c, p, rv);
      gl_FragColor = vec4(col, 1.0);
    }`,
});

// ── Floor ── the star pattern far too big, over itself at its proper size
const floorMat = () => new THREE.ShaderMaterial({
  uniforms: { ...U, ...R }, extensions: { derivatives: true },
  vertexShader: `varying vec3 vP, vN; void main() { ${VERT} }`,
  fragmentShader: /* glsl */`
    ${PRINT}
    uniform sampler2D uPattern; uniform vec2 uBeamP[9]; uniform float uBeamI[9];
    void main() {
      vec2 q = vP.xz; float rv = revealAt(vP), fog = pow(fogOf(vP), 0.5);
      float pool = 0.0, near = 1e3;
      for (int i = 0; i < 9; i++) { float d = length(q - uBeamP[i]); near = min(near, d); pool = max(pool, uBeamI[i] * smoothstep(3.3, 1.5, d)); }
      float wear = vnoise(q * 0.9) * 0.6 + vnoise(q * 4.1) * 0.4;
      float big = smoothstep(0.42, 0.52, texture2D(uPattern, q / 13.6 + 0.5).a) * (1.0 - 0.75 * smoothstep(0.48, 0.60, wear));
      float slip = smoothstep(0.42, 0.52, texture2D(uPattern, q / 13.6 + 0.507).a) * 0.55;             // the second ink, a hand's width out of register
      float fine = texture2D(uPattern, q / 1.7 + 0.5).b * smoothstep(1.2, 0.3, (fwidth(q.x) + fwidth(q.y)) * 18.0);
      float ring = smoothstep(0.022 + fwidth(near), 0.022, abs(near - 2.2));
      vec3 c = PAPER * (0.90 + 0.10 * wear) * mix(vec3(1.0), uInks[2], slip * 0.7) * mix(vec3(1.0), uInks[1], big * 0.62);
      c = mix(c, uInks[0], max(fine * 0.55, ring * 0.9));
      float bare = smoothstep(0.71, 0.73, vnoise(q * 0.55 + 4.0) * 0.7 + vnoise(q * 5.0) * 0.3);       // worn through to concrete
      c = mix(c, vec3(0.70, 0.60, 0.50) * (0.90 + 0.2 * vnoise(q * 9.0)), bare * (1.0 - ring));
      float tide = vnoise(q * 0.42 + 9.0) * 0.8 + vnoise(q * 2.6) * 0.2; c *= 1.0 - 0.07 * smoothstep(0.020, 0.0, abs(tide - 0.58)) - 0.06 * step(0.58, tide);   // old damp, with its edge
      vec2 sc = mat2(0.94, 0.34, -0.34, 0.94) * q; c *= 1.0 - 0.26 * smoothstep(0.84, 0.92, vnoise(sc * vec2(0.7, 16.0))) * step(0.55, vnoise(sc * 0.6 + 2.0));   // things dragged across it
      float lit = max(0.78 * rv * mix(1.0, fog, 0.4), 0.0) + orbLight(vP) * mix(0.62, 0.22, rv) + pool * mix(0.42, 0.16, rv);
      float p = clamp(toner(q, min(lit, 1.0), 0.3) - specks(q, 40.0, 0.003, 0.0) * 0.25 * lit, 0.0, 1.0);
      vec3 col = shade(c, p, rv);
      gl_FragColor = vec4(col, 1.0);
    }`,
});

// ── The pieces ── folded paper, each in its own ink
const gemMat = (seed, own, other) => new THREE.ShaderMaterial({
  uniforms: { ...U, ...R, uVis: { value: 0 }, uGlow: { value: 1 }, uSeed: { value: seed }, uOwn: { value: own }, uOther: { value: other } },
  extensions: { derivatives: true },
  vertexShader: `varying vec3 vP, vN, vO; void main() { ${VERT} vO = position; }`,
  fragmentShader: /* glsl */`
    ${PRINT}
    uniform float uVis, uGlow, uSeed; uniform vec3 uOwn, uOther; varying vec3 vO;
    void main() {
      vec3 f = normalize(cross(dFdx(vO), dFdy(vO))), N = normalize(vN), V = normalize(cameraPosition - vP);
      float h = hash(floor(f.xy * 3.0 + 0.5) + uSeed), h2 = hash(floor(f.yz * 3.0 + 0.5) + uSeed * 1.7);
      vec3 c = h2 < 0.62 ? uOwn : h < 0.5 ? PAPER : uOther;                                            // folded from its own ink, bare paper and one other
      float tone = clamp(0.72 + 0.30 * N.y + 0.12 * N.x + 0.12 * (uGlow - 0.8), 0.0, 1.0);
      tone = mix(tone, print(gl_FragCoord.xy * 0.01, tone, 0.12), 0.25) * uVis;
      vec3 col = mix(INK, c, tone);
      col = mix(INK, col, smoothstep(0.06, 0.16, abs(dot(N, V))));
      gl_FragColor = vec4(col, 1.0);
    }`,
});
const ringMat = (own) => new THREE.ShaderMaterial({
  uniforms: { uOwn: { value: own }, uVis: { value: 0 } },
  vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform vec3 uOwn; uniform float uVis; void main() { gl_FragColor = vec4(mix(vec3(0.04), uOwn, clamp(uVis, 0.0, 1.0)), 1.0); }',
});

// ── The orb ── a small brick-red sun
const orbMat = () => new THREE.ShaderMaterial({
  uniforms: { ...U, ...R },
  vertexShader: `varying vec3 vP, vN; void main() { ${VERT} }`,
  extensions: { derivatives: true },
  fragmentShader: /* glsl */`
    ${PRINT}
    void main() {
      float f = max(dot(normalize(vN), normalize(cameraPosition - vP)), 0.0);
      float p = mix(f, print(gl_FragCoord.xy * 0.01, f, 0.1), 0.35);
      gl_FragColor = vec4(mix(uInks[0], vec3(1.0, 0.62, 0.30), p), 1.0);
    }`,
});

// ── Light shafts ── a cone of loose dots
const beamMat = () => new THREE.ShaderMaterial({
  uniforms: { ...U, ...R, uI: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.BackSide, extensions: { derivatives: true },
  vertexShader: `varying vec3 vP, vN; varying float vH; void main() { ${VERT} vH = uv.y; }`,
  fragmentShader: /* glsl */`
    ${PRINT}
    uniform float uI; varying float vH;
    void main() {
      vec2 v = normalize(cameraPosition.xz - vP.xz + 1e-5), n = normalize(vN.xz + 1e-5);
      float a = pow(abs(dot(v, n)), 1.6) * (0.25 + 0.75 * vH) * smoothstep(0.0, 0.12, vH) * uI * 1.9 * fogOf(vP);
      float p = print(gl_FragCoord.xy * 0.01, a, 0.35);
      if (p < 0.02) discard;
      gl_FragColor = vec4(vec3(1.0, 0.96, 0.86), p * 0.40);
    }`,
});

function dress({ scene, mirror, hall, floaters, orb }) {
  loadLook();
  const plain = hall.hall.material, printed = hallMat(), paper = 0xf1e4cc;
  scene.traverse(o => { if (o.material === plain) o.material = printed; });
  hall.floor.material.dispose(); hall.floor.material = floorMat();
  hall.hall.onBeforeRender = (r) => { R.uPx.value = r.getPixelRatio(); };
  mirror.visible = false;                                                             // the floor is paper: nothing to reflect, and nothing to draw
  hall.lampMat.color.set(paper);
  floaters.forEach((f, i) => {
    const own = INKS[i % 5], other = INKS[(i + 2) % 5];
    f.mesh.material.dispose(); f.mesh.material = gemMat(i * 3.1 + 1, own, other); f.metal.dispose(); f.metal = f.ring.material = ringMat(own);
    f.beamCone.material.dispose(); f.beamCone.material = beamMat();
    f.aura.material.color.set(0x000000); f.seenHalo.material.blending = THREE.NormalBlending; f.seenHalo.material.color.copy(INKS[0]);
  });
  orb.material.dispose(); orb.material = orbMat();
  scene.traverse(o => { if (o.isPoints) o.material.color.set(paper); });               // dust and the orb's trail
}

if (Q.get('look') === 'raw') { skin.dress = dress; document.documentElement.classList.add('raw'); }
