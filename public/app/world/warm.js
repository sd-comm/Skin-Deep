// ══ GPU WARM-UP ══
// Two things make a first look at a model drop frames: linking its shader programs (100–1300 ms,
// on the main thread, in one frame) and uploading its buffers + textures. Both happen here instead,
// ahead of time and off to the side.
//
//   warm(roots, opts)  start compiling every program `roots` will need, on the driver's own threads
//                      (KHR_parallel_shader_compile), then draw them once into a 4px target so the
//                      buffers, textures and pipeline state are resident too
//   tick()             once per frame: finish at most one program or one mesh
//   flush()            finish everything now — call before drawing something still in flight
//
// Three r128 asks a program for its uniforms the moment it links it, which blocks until the driver
// is done. So programs are created through throwaway material clones while that query is answered
// with "none"; when the driver reports a program complete its uniform table is filled in. The real
// materials then find finished programs in the renderer's cache. The clones are kept on purpose:
// they hold the reference that stops the cache dropping a program when an exhibit closes.
const THREE = window.THREE;

export function createWarmer(renderer, scene, camera) {
  const gl = renderer.getContext();
  const par = gl.getExtension('KHR_parallel_shader_compile');
  const unlinked = [], linking = [], meshes = [], held = [];
  const rig = new THREE.Scene();                 // stands in for the live scene: same fog + light counts
  const target = new THREE.WebGLRenderTarget(4, 4);
  const eye = new THREE.PerspectiveCamera(60, 1, 0.01, 100);

  // Light COUNTS are baked into lit programs, so the rig needs the same set (plus any an exhibit adds).
  function lights(extraSpots) {
    const out = [];
    scene.traverseVisible(o => { if (o.isLight) out.push(new o.constructor(o.color, 0)); });
    for (let i = 0; i < extraSpots; i++) out.push(new THREE.SpotLight(0xffffff, 0));
    return out;
  }
  function stage(job) {
    rig.fog = scene.fog;
    rig.children.length = 0;
    for (const l of job.lights) rig.children.push(l);
  }

  // Run `fn` with program links left in flight, and queue whatever it created.
  function deferred(fn) {
    const had = new Set(renderer.info.programs), query = gl.getProgramParameter, check = renderer.debug.checkShaderErrors;
    gl.getProgramParameter = (p, name) => name === gl.ACTIVE_UNIFORMS ? 0 : query.call(gl, p, name);
    renderer.debug.checkShaderErrors = false;
    try { fn(); } finally {
      delete gl.getProgramParameter;
      renderer.debug.checkShaderErrors = check;
    }
    for (const p of renderer.info.programs) if (!had.has(p)) linking.push(p);
  }

  // `bare`: no fog or lights, as when a helper renders its own little scene.
  function warm(roots, { extraSpots = 0, toneMapping = renderer.toneMapping, draw = true, bare = false } = {}) {
    const job = { lights: bare ? [] : lights(extraSpots), toneMapping, target: renderer.getRenderTarget() };
    const clones = new Map(), carriers = [];
    const clone = (m) => {
      if (!clones.has(m)) {
        const c = m.clone();
        c.onBeforeCompile = m.onBeforeCompile;
        clones.set(m, c);
      }
      return clones.get(m);
    };
    for (const r of roots) r.traverse(o => {
      if (!o.material) return;
      carriers.push(Object.create(o, { material: { value: Array.isArray(o.material) ? o.material.map(clone) : clone(o.material) } }));
      if (draw && o.isMesh) meshes.push({ o, job });
    });
    // One material per link() so a slow phone can spread them over frames.
    const seen = new Set();
    for (const c of carriers) for (const m of [].concat(c.material)) {
      if (seen.has(m)) continue;
      seen.add(m);
      unlinked.push({ job, bare, o: Object.create(c, { material: { value: m } }) });
    }
    held.push(clones);
  }

  function link({ job, bare, o }) {
    const tone = renderer.toneMapping, prev = renderer.getRenderTarget();
    renderer.toneMapping = job.toneMapping;
    renderer.setRenderTarget(job.target);
    deferred(() => renderer.compile({ isScene: true, fog: bare ? null : scene.fog, environment: null,
      traverseVisible: f => job.lights.forEach(f), traverse: f => f(o) }, camera));
    renderer.setRenderTarget(prev);
    renderer.toneMapping = tone;
  }

  function finish(p) {
    if (!p.program) return;
    if (!gl.getProgramParameter(p.program, gl.LINK_STATUS)) console.error('warm: program failed to link', p.name, gl.getProgramInfoLog(p.program));
    const table = p.getUniforms(), full = new table.constructor(gl, p.program);
    table.seq = full.seq; table.map = full.map;
    p.getAttributes();
  }

  // Draw one mesh, alone, a few pixels wide.
  function touch({ o, job }) {
    stage(job);
    const m = new THREE.Mesh(o.geometry, o.material);
    m.frustumCulled = false;
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    eye.position.copy(o.geometry.boundingSphere.center); eye.position.z += o.geometry.boundingSphere.radius * 2 + 0.1;
    rig.children.push(m);
    const tone = renderer.toneMapping, prev = renderer.getRenderTarget();
    renderer.toneMapping = job.toneMapping;
    renderer.setRenderTarget(target);
    renderer.render(rig, eye);
    renderer.setRenderTarget(prev);
    renderer.toneMapping = tone;
    rig.children.length = 0;
  }

  const done = (p) => !par || !p.program || gl.getProgramParameter(p.program, par.COMPLETION_STATUS_KHR);
  return {
    warm, deferred, hold: (x) => held.push(x),
    pending: () => unlinked.length + linking.length + meshes.length,
    unlinked: () => unlinked.length,
    busy: () => unlinked.length > 0 || (linking.length ? linking.some(done) : meshes.length > 0),   // could tick() do something now?
    tick() {
      if (unlinked.length) link(unlinked.shift());
      else if (linking.length) { const i = linking.findIndex(done); if (i >= 0) finish(linking.splice(i, 1)[0]); }
      else if (meshes.length) touch(meshes.shift());
    },
    // Links must be finished before a real draw; the off-screen draws are only a nicety, so drop them.
    flush() {
      while (unlinked.length) link(unlinked.shift());
      while (linking.length) finish(linking.shift());
      meshes.length = 0;
    },
  };
}
