// ══ THE PIECES ══
// The nine floating objects. Each keeps the elemental solid it always was (the tutorial names the
// octahedron), now cut in bevelled glass and circled by one
// slim bronze ring, plus the visitor's orb.
import { makeGemMaterial, makeBrassMaterial, makeOrbMaterial } from './shading.js';
import { bevelSolid, twistedRing, slimRing } from './geometry.js';
const THREE = window.THREE;

const T = THREE;
const SOLIDS = {
  octa:   { gem: () => bevelSolid(new T.OctahedronGeometry(0.36), 0.13), r: 0.52 },
  crystal:{ gem: () => { const g = new T.OctahedronGeometry(0.27); g.scale(0.86, 1.42, 0.86); return bevelSolid(g, 0.15); }, r: 0.50 },
  tetra:  { gem: () => bevelSolid(new T.TetrahedronGeometry(0.40), 0.15), r: 0.56 },
  ring:   { gem: () => twistedRing(0.25, 0.115, 3), r: 0.47 },
  icosa:  { gem: () => bevelSolid(new T.IcosahedronGeometry(0.29), 0.14), r: 0.45 },
  dodeca: { gem: () => bevelSolid(new T.DodecahedronGeometry(0.29), 0.13), r: 0.45 },
  sphere: { gem: () => bevelSolid(new T.IcosahedronGeometry(0.27, 1), 0.12), r: 0.44 },
  cube:   { gem: () => bevelSolid(new T.BoxGeometry(0.36, 0.36, 0.36), 0.15), r: 0.50 },
  knot:   { gem: () => new T.TorusKnotGeometry(0.19, 0.055, 128, 12), r: 0.44 },
};

export function pieceGeometry(kind) {
  const s = SOLIDS[kind];
  return { gem: s.gem(), ringR: s.r };
}

export { makeGemMaterial, makeBrassMaterial, slimRing };

export const buildOrb = () => new THREE.Mesh(new THREE.SphereGeometry(0.19, 48, 32), makeOrbMaterial());
