// ══ MOSQUE ENGINE ══
// Turns a baked model (tools/mosques/bake.mjs) into a walkable place: loads it off-thread, uploads it in slices,
// draws the sun's shadow map once, mirrors the pool, and answers "where can feet go". Knows nothing about any
// particular mosque — that lives in a site file such as jama-masjid.js.
import { S, paintStone, bakeOrnament, stoneMaterial, depthMaterial, skyMaterial, waterMaterial, setLight } from './stone.js';
import { LIGHT } from './light.js';
const THREE = window.THREE;
const frame = () => new Promise(r => { let done = false; const f = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(f); setTimeout(f, 60); });

const fetches = new Map();
export function fetchModel(url) {                              // safe to call early: the hall does, as the visitor nears the door
  if (!fetches.has(url)) fetches.set(url, new Promise((ok, no) => {
    const w = new Worker(new URL('./decode-worker.js', import.meta.url));
    w.onmessage = (e) => { w.terminate(); e.data.error ? no(new Error(e.data.error)) : ok(e.data); };
    w.onerror = (e) => { w.terminate(); no(new Error(e.message || 'worker failed')); };
    w.postMessage(new URL(url, location.href).href);
  }).catch((e) => { fetches.delete(url); throw e; }));
  return fetches.get(url);
}
export const loadImage = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); return createImageBitmap(await r.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); };

export async function buildMosque(renderer, site, { lite = false, onProgress = () => {} } = {}) {
  const image = loadImage(site.ornament); image.catch(() => {});
  const data = await fetchModel(site.model); onProgress(0.45);
  const { head, col, vox, idx } = data, scene = new THREE.Scene(), owned = [];
  const camera = new THREE.PerspectiveCamera(65, 1, 0.08, 900), aniso = Math.min(lite ? 4 : 12, renderer.capabilities.getMaxAnisotropy());
  scene.autoUpdate = true; const light = LIGHT[site.id]; setLight(light);

  // ── Textures ──
  const bmp = await image, tex = bakeOrnament(renderer, bmp, aniso); bmp.close?.(); owned.push(tex); onProgress(0.55); await frame();
  const size = lite ? 512 : 1024;
  const [s, sn] = paintStone(renderer, 'sand', size, aniso, 7), [m, mn] = paintStone(renderer, 'marble', size, aniso, 4); owned.push(s.owner, sn.owner, m.owner, mn.owner);
  Object.assign(S.uSand, { value: s }); S.uSandN.value = sn; S.uMarb.value = m; S.uMarbN.value = mn; S.uOrn.value = tex.texture; S.uNet.value.fromArray(site.net); S.uMus.value.fromArray(site.musalla); S.uHall.value.fromArray(site.hall); await frame();

  // ── Building ──
  const stone = stoneMaterial({ lite, taps: lite ? 1 : 6, surf: site.surf }), stoneFar = lite ? stone : stoneMaterial({ lite: true, taps: 1, surf: site.surf }), depth = depthMaterial(); owned.push(stone, stoneFar, depth);
  const at = (arr, k, off, c, n, norm) => { const a = new THREE.BufferAttribute(arr.subarray(off * k, (off + c) * k), k, norm); a.onUpload(function () { this.array = null; }); return a; };
  const pos = new Int16Array(data.pos.buffer), nrm = new Int8Array(data.nrm.buffer), uv = new Int16Array(data.uv.buffer), chunks = [];
  let up = 0;
  for (const c of head.chunks) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', at(pos, 4, c.v, c.n)); g.setAttribute('aN', at(nrm, 4, c.v, c.n, 0, true)); g.setAttribute('uv', at(uv, 2, c.v, c.n)); g.setAttribute('aBake', at(data.bake, 4, c.v, c.n, 0, true));
    const ix = new THREE.BufferAttribute(idx.subarray(c.i, c.i + c.c), 1); g.setIndex(ix); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), c.r / c.s);
    const mesh = new THREE.Mesh(g, c.far ? stoneFar : stone); mesh.position.fromArray(c.o); mesh.scale.setScalar(c.s); mesh.updateMatrixWorld(); mesh.matrixAutoUpdate = false; mesh.userData.far = c.far; scene.add(mesh); chunks.push(mesh); owned.push(g);
  }

  // ── Sky ──
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), skyMaterial()); sky.frustumCulled = false; sky.renderOrder = 50; scene.add(sky); owned.push(sky.geometry, sky.material);
  sky.onBeforeRender = (r, sc, cam) => { sky.material.uniforms.uInv.value.copy(cam.matrixWorld).multiply(cam.projectionMatrixInverse); sky.material.uniformsNeedUpdate = true; };

  // ── Sun shadow, drawn once ──
  const sun = new THREE.Vector3(...light.dir), N = lite ? 2048 : 4096, B = site.shadow, sc = new THREE.OrthographicCamera(-B.r, B.r, B.r * B.k, -B.r * B.k, 1, 420);
  sc.position.fromArray(B.at).addScaledVector(sun, 200); sc.up.set(0, 1, 0); sc.lookAt(...B.at); sc.updateMatrixWorld();
  const st = new THREE.WebGLRenderTarget(N, N, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, format: THREE.RedFormat }); st.texture.internalFormat = 'R8'; st.depthTexture = new THREE.DepthTexture(N, N, THREE.UnsignedIntType); owned.push(st);
  S.uShadow.value = st.depthTexture; S.uShadowPx.value = 1 / N; S.uShadowM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(sc.projectionMatrix).multiply(sc.matrixWorldInverse);
  // Upload the building and draw its shadow a few chunks at a time, so the veil keeps animating
  const prevT = renderer.getRenderTarget(), auto = renderer.autoClear; sky.visible = false; for (const c of chunks) c.visible = false;
  renderer.setRenderTarget(st); renderer.clear(); scene.overrideMaterial = depth;
  for (let i = 0, t0 = performance.now(); i < chunks.length; i++) {
    if (!chunks[i].userData.far || i % 2 >= 0) { chunks[i].visible = true; const fc = chunks[i].frustumCulled; chunks[i].frustumCulled = false; renderer.autoClear = false; renderer.setRenderTarget(st); renderer.render(scene, sc); chunks[i].frustumCulled = fc; chunks[i].visible = false; }
    up = i; if (performance.now() - t0 > 12) { renderer.setRenderTarget(prevT); renderer.autoClear = auto; onProgress(0.6 + 0.3 * i / chunks.length); await frame(); t0 = performance.now(); }
  }
  scene.overrideMaterial = null; renderer.setRenderTarget(prevT); renderer.autoClear = auto; sky.visible = true; for (const c of chunks) c.visible = true;

  { // Let the GPU compare and filter shadow depths itself: one fetch per tap instead of four
    const gl = renderer.getContext(); renderer.state.bindTexture(gl.TEXTURE_2D, renderer.properties.get(st.depthTexture).__webglTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); renderer.state.unbindTexture(); }

  // ── Pool ── planar mirror, only while the water is on screen
  let water = null, mirror = null; const P = site.pool;
  if (P) {
    const rt = lite ? null : new THREE.WebGLRenderTarget(16, 16, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); if (rt) owned.push(rt);
    const blank = new THREE.DataTexture(new Uint8Array([176, 178, 178, 255]), 1, 1); blank.needsUpdate = true; owned.push(blank);
    const g = new THREE.PlaneGeometry(P.hx * 2, P.hz * 2); g.rotateX(-Math.PI / 2); water = new THREE.Mesh(g, waterMaterial(rt ? rt.texture : blank)); water.position.set(P.x, P.water, P.z); scene.add(water); owned.push(g, water.material);
    if (rt) mirror = { rt, cam: new THREE.PerspectiveCamera(), sphere: new THREE.Sphere(water.position.clone(), Math.hypot(P.hx, P.hz)) };
  }
  const fr = new THREE.Frustum(), M = new THREE.Matrix4(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), q4 = new THREE.Vector4(), pl = new THREE.Plane(), cp = new THREE.Vector4(), hideInMirror = [];
  let tick = 0;
  function drawMirror(w, h) {
    if (api.live && tick++ & 1) return;                          // every other frame: the stored matrix keeps the image in register
    if (!mirror || api.noMirror || camera.position.y <= P.water) return;
    fr.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); if (!fr.intersectsSphere(mirror.sphere)) return;
    const c = mirror.cam, W = Math.max(64, w >> 1), H = Math.max(64, h >> 1); if (mirror.rt.width !== W || mirror.rt.height !== H) mirror.rt.setSize(W, H);
    camera.getWorldDirection(v1); c.position.set(camera.position.x, 2 * P.water - camera.position.y, camera.position.z); v2.set(c.position.x + v1.x, c.position.y - v1.y, c.position.z + v1.z);
    c.up.set(0, 1, 0).applyQuaternion(camera.quaternion); c.up.y *= -1; c.up.negate(); if (c.up.y < 0) c.up.negate(); c.lookAt(v2); c.updateMatrixWorld(); c.projectionMatrix.copy(camera.projectionMatrix); c.matrixWorldInverse.copy(c.matrixWorld).invert();
    water.material.uniforms.uReflM.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    pl.setFromNormalAndCoplanarPoint(v1.set(0, 1, 0), v2.set(P.x, P.water, P.z)).applyMatrix4(c.matrixWorldInverse); cp.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant); const p = c.projectionMatrix.elements;
    q4.set((Math.sign(cp.x) + p[8]) / p[0], (Math.sign(cp.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]); cp.multiplyScalar(2 / cp.dot(q4)); p[2] = cp.x; p[6] = cp.y; p[10] = cp.z + 1 - 0.003; p[14] = cp.w;
    c.projectionMatrixInverse.copy(camera.projectionMatrix).invert();                // the sky wants the unclipped projection
    const old = renderer.getRenderTarget(); water.visible = false; for (const o of hideInMirror) o.visible = false; for (const k of chunks) k.material = stoneFar;
    renderer.setRenderTarget(mirror.rt); renderer.render(scene, c); renderer.setRenderTarget(old);
    water.visible = true; for (const o of hideInMirror) o.visible = true; for (const k of chunks) k.material = k.userData.far ? stoneFar : stone;
  }

  // ── Footing ──
  // Floors are [x0, z0, x1, z1, y] or, for ramps along z, [.., y0, y1, level]. Level 1 (a gallery) has its own wall map; stairs belong to both.
  const C = head.col, two = (C.levels || 1) > 1, plane = C.w * C.h >> 3, solid = (x, z, l = 0) => { const i = Math.floor((x - C.x0) / C.cs), j = Math.floor((z - C.z0) / C.cs); if (i < 0 || j < 0 || i >= C.w || j >= C.h) return true; const k = j * C.w + i; return (col[(k >> 3) + l * plane] >> (k & 7) & 1) === 1; };
  const floorAt = (x, z, l = 0) => { let y = -99; for (const f of head.floors) if (((f[6] || 0) === l || f[6] === 2) && x >= f[0] && x <= f[2] && z >= f[1] && z <= f[3]) y = f.length > 5 ? f[4] + (f[5] - f[4]) * (z - f[1]) / (f[3] - f[1]) : f[4]; return y; };
  const RING = Array.from({ length: 12 }, (_, i) => [Math.cos(i * Math.PI / 6), Math.sin(i * Math.PI / 6)]);
  const clear = (x, z, l = 0, r = 0.3) => { for (const [a, b] of RING) if (solid(x + a * r, z + b * r, l) || solid(x + a * r * 0.5, z + b * r * 0.5, l)) return false; return !solid(x, z, l); };
  const VK = C.vk || 1, air = (x, y, z) => { const i = Math.floor((x - C.x0) / C.vx), j = Math.floor((z - C.z0) / C.vx), k = Math.floor((y - C.vy) / C.vx); return i < 0 || j < 0 || i >= C.vw || j >= C.vw || k < 0 || k >= VK * 32 || (vox[(j * C.vw + i) * VK + (k >> 5)] >>> (k & 31) & 1) === 0; };
  // How far a camera can back off from a → b (0..1). A pier thin enough to see round is let past; a wall is not.
  const boom = (ax, ay, az, bx, by, bz) => {
    const L = Math.hypot(bx - ax, by - ay, bz - az) || 1, n = Math.ceil(L / 0.12), h = Math.hypot(bx - ax, bz - az) || 1, sx = -(bz - az) / h, sz = (bx - ax) / h; let ok = 0;
    const room = (x, y, z) => air(x, y, z) && air(x + sx * 0.24, y, z + sz * 0.24) && air(x - sx * 0.24, y, z - sz * 0.24) && air(x, y + 0.2, z) && air(x, y - 0.2, z);
    for (let i = 1; i <= n; i++) { const t = i / n, x = ax + (bx - ax) * t, y = ay + (by - ay) * t, z = az + (bz - az) * t;
      if (room(x, y, z)) ok = t; else if (!air(x, y, z) && !(air(x + sx * 0.8, y, z + sz * 0.8) && air(x - sx * 0.8, y, z - sz * 0.8))) break; }
    return ok;
  };
  const step = (p, x, z) => { const h = floorAt(p.x, p.z, p.l || 0), can = (l) => { const y = floorAt(x, z, l); return y > -4 && Math.abs(y - h) < 0.68 && clear(x, z, l); };
    if (can(p.l || 0)) return true; if (two && can(1 - (p.l || 0))) { p.l = 1 - (p.l || 0); return true; } return false; };
  const walk = (p, dx, dz) => {                                // slide along whatever is in the way
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.1)); dx /= n; dz /= n;
    for (let i = 0; i < n; i++) { if (step(p, p.x + dx, p.z + dz)) { p.x += dx; p.z += dz; } else if (step(p, p.x + dx, p.z)) p.x += dx; else if (step(p, p.x, p.z + dz)) p.z += dz; else break; }
  };

  const extra = await site.furnish?.({ THREE, renderer, scene, owned, S, lite, hideInMirror, floorAt, clear }); onProgress(0.94); await frame();
  let expo = 0;
  const api = {
    scene, camera, S, floorAt, clear, walk, boom, solid, chunks, spots: extra?.spots || [], trail: extra?.trail,
    update(dt, t) { S.uTime.value = t; const e = site.exposure(camera.position, camera.getWorldDirection(v1)); expo = expo && dt ? expo + (e - expo) * (1 - Math.exp(-dt * 2.2)) : e; S.uExposure.value = expo; extra?.update?.(dt, t, camera); },
    render(target = null, w = 0, h = 0) { const s2 = renderer.getDrawingBufferSize(new THREE.Vector2()); camera.updateMatrixWorld(); drawMirror(w || s2.x, h || s2.y); renderer.setRenderTarget(target); renderer.render(scene, camera); },
    dispose() { for (const o of owned) o.dispose(); S.uShadow.value = S.uOrn.value = null; },
  };
  return api;
}
