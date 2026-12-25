// ══ LIGHT ══
// The one description of sun and sky, shared by the runtime shaders and the offline light baker
// (tools/mosques/bake.mjs), so baked bounce light and live sunlight always agree. One entry per mosque.
const sun = (az, el) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)]; };   // az: 0 = +X, 90 = +Z
export const LIGHT = {
  // A hazy Delhi morning, about 9.45 in early winter: the sun stands south-east, facing the prayer hall.
  'jama-masjid': { dir: sun(124, 33), E: [6.9, 5.75, 4.25], zenith: [0.27, 0.44, 0.74], horizon: [0.92, 0.90, 0.86], glow: [1.25, 0.92, 0.60], ground: [0.30, 0.25, 0.20], air: [0.70, 0.71, 0.72], airSun: [1.0, 0.86, 0.66], haze: 0.0036, cloud: 0.11 },
  // Singapore, mid-morning in June: a high, clear sun over the visitor's right shoulder, raking the entrance front.
  'sultan-mosque': { dir: sun(43, 43), E: [7.4, 6.75, 5.7], zenith: [0.20, 0.42, 0.86], horizon: [0.80, 0.90, 1.02], glow: [1.0, 0.86, 0.66], ground: [0.30, 0.26, 0.23], air: [0.66, 0.76, 0.88], airSun: [1.0, 0.93, 0.82], haze: 0.0013, cloud: 0.75 },
  // The hall after hours: no sun. What comes through the open windows is a sodium street lamp on wet brick, already dimmed by the lattice.
  'after-hours': { dir: [0, 1, 0], E: [0, 0, 0], zenith: [0.50, 0.22, 0.060], horizon: [0.95, 0.42, 0.115], glow: [0, 0, 0], ground: [0.42, 0.19, 0.055], air: [0, 0, 0], airSun: [0, 0, 0], haze: 0, cloud: 0 },
  // Whitechapel under rain cloud: the sky is only the city's own glow. All the rest comes from street lamps, shops and signs.
  whitechapel: { dir: [0, 1, 0], E: [0, 0, 0], zenith: [0.016, 0.014, 0.018], horizon: [0.060, 0.040, 0.034], glow: [0, 0, 0], ground: [0.02, 0.016, 0.014], air: [0, 0, 0], airSun: [0, 0, 0], haze: 0, cloud: 0 },
};
export const BAKE_MAX = 6.5;                               // baked irradiance is stored as cbrt(E / BAKE_MAX)

export function sky(L, x, y, z, out) {                     // radiance along a unit direction
  const h = Math.min(1, Math.max(0, y)), t = Math.pow(1 - h, 2.6), c = Math.max(0, x * L.dir[0] + y * L.dir[1] + z * L.dir[2]), g = 0.42 * Math.pow(c, 5) + 0.9 * Math.pow(c, 48);
  for (let i = 0; i < 3; i++) out[i] = y < -0.02 ? L.ground[i] : L.zenith[i] + (L.horizon[i] - L.zenith[i]) * t + L.glow[i] * g;
  return out;
}
export const SKY_GLSL = /* glsl */`
  uniform vec3 SUN_DIR, SUN_E, uZenith, uHorizon, uGlow, uAir, uAirSun; uniform float uHaze, uCloud;
  vec3 skyCol(vec3 d) {
    float h = max(d.y, 0.0), t = pow(1.0 - h, 2.6), c = max(dot(d, SUN_DIR), 0.0);
    return mix(uZenith, uHorizon, t) + uGlow * (0.42 * pow(c, 5.0) + 0.9 * pow(c, 48.0));
  }`;
