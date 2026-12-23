// ══ KEDAI BULBUL ══ — the record shop on Bussorah Street: what is alive in it, and the game of picking a record and playing it.
import { S } from './stone.js';
import { SHOP, toShop } from './record-shop-plan.js';
import { loadImage } from './mosque.js';
const at = (f) => new URL('../../mosques/sultan-mosque/records/' + f, import.meta.url).href;
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
S.uCovers = { value: null };
let sheet = loadImage(at('sleeves.webp')); sheet.catch(() => {});                              // fetched as the visitor nears the door

// How far the eye has adapted to the lamplight, 0 in the street … 1 inside
export function indoors(p) { const [x, z] = toShop(p.x, p.z); return Math.abs(x) < SHOP.half + 0.1 && z > SHOP.back - 0.3 ? smooth(SHOP.front + 1.2, SHOP.front - 1.6, z) : 0; }

export function furnishShop({ THREE, renderer, scene, owned, lite }) {
  const blank = new THREE.DataTexture(new Uint8Array([120, 100, 80, 255]), 1, 1); blank.needsUpdate = true; owned.push(blank); S.uCovers.value = blank;
  let gone = false; owned.push({ dispose() { gone = true; S.uCovers.value = null; } });
  const load = sheet || loadImage(at('sleeves.webp')); sheet = null;
  load.then((bmp) => { if (gone) return bmp.close?.(); const t = new THREE.CanvasTexture(bmp); t.flipY = false; t.anisotropy = lite ? 4 : 8; t.minFilter = THREE.LinearMipmapLinearFilter; t.onUpdate = () => bmp.close?.(); owned.push(t); S.uCovers.value = t; }).catch((e) => console.warn('[records]', e));
  return { spots: [], update() {} };
}
