// ══ MOVING SHADE ══ — light for things that were not there when the mosque was baked: birds, frames, a floating star.
// A shade holds the ambient they stand in and, out in the sun, a small shadow map of their own that is redrawn as they
// move. The shaders that read it use LIT (pigeon-model.js); its uniforms go beside stone.js's shared `S`.
import { sky } from './light.js';
const THREE = window.THREE, { sin, cos, sqrt, PI } = Math, TAU = PI * 2;

// How much light arrives from the sky and off the sunlit paving, by which way a surface faces
export function outdoors(L, albedo = [0.34, 0.165, 0.12]) {
  const up = [0, 0, 0], side = [0, 0, 0], c = [0, 0, 0], n = 24, m = 48; for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) { const y = (j + 0.5) / n, r = sqrt(1 - y * y), a = i / m * TAU, w = TAU / (n * m); sky(L, cos(a) * r, y, sin(a) * r, c); for (let k = 0; k < 3; k++) { up[k] += c[k] * y * w; side[k] += c[k] * r / PI * w; } }
  const down = albedo.map((q, k) => q * (up[k] + L.E[k] * L.dir[1])); { const g = (down[0] + down[1] + down[2]) / 3; for (let k = 0; k < 3; k++) down[k] += (g - down[k]) * 0.45; }      // the eye balances out much of the red
  return { up, side: side.map((q, k) => q + down[k] * 0.5), down, lean: [0, 0], key: L.dir, open: 1 };
}

//   light { up, side, down }  irradiance on faces turned each way      lean [x, z]  how much more reaches the sides facing +x, +z
//         { key, open }       where most of it comes from; how much open sky polished stone can mirror, 0..1
//   size  of the shadow map; 0 where no sun reaches
export function makeShade({ renderer, owned, S }, light, size = 0) {
  const w = size || 4, h = size ? size * 3 / 4 : 4, rt = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, format: THREE.RedFormat }); rt.texture.internalFormat = 'R8'; rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
  const V = (q) => ({ value: new THREE.Vector3(...q) }), uniforms = { uFlock: { value: rt.depthTexture }, uFlockM: { value: new THREE.Matrix4().makeTranslation(-2, 0, 0) }, uFlockPx: { value: new THREE.Vector2(1 / w, 1 / h) }, uEup: V(light.up), uEside: V(light.side), uEdown: V(light.down), uLean: { value: new THREE.Vector2(...light.lean) }, uKey: V(light.key), uOpen: { value: light.open } };
  const scene = new THREE.Scene(), solid = new THREE.ShaderMaterial({ side: THREE.DoubleSide, fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }' }), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 90), at = new THREE.Vector3(), HALF = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1); scene.autoUpdate = false; owned.push(rt, solid); let ready = false;
  function render() {
    const old = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(old); if (ready) return; ready = true;
    const gl = renderer.getContext(); renderer.state.bindTexture(gl.TEXTURE_2D, renderer.properties.get(rt.depthTexture).__webglTexture); for (const [a, b] of [[gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, a, b); renderer.state.unbindTexture();
  }
  if (!size) render();                                          // blank, and the matrix points off its edge: nothing is ever in its shadow
  return {
    uniforms, scene, solid,
    draw(x, z, r) {                                             // everything within r of (x, z)
      cam.left = -r; cam.right = r; cam.top = r * 0.75; cam.bottom = -r * 0.75; cam.updateProjectionMatrix(); cam.position.set(x, 1.6, z).addScaledVector(S.SUN_DIR.value, 45); cam.lookAt(at.set(x, 1.6, z)); cam.updateMatrixWorld(); uniforms.uFlockM.value.copy(HALF).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse); render();
    },
  };
}
