// ══ LIGHT ══
// The one description of sun and sky, shared by the runtime shaders and the offline light baker
// (tools/mosques/bake.mjs), so baked bounce light and live sunlight always agree.
// A hazy Delhi morning, about 9.45 in early winter: the sun stands south-east, facing the prayer hall.
const az = 124 * Math.PI / 180, el = 33 * Math.PI / 180;   // compass bearing (N = +X, E = +Z), elevation
export const SUN_DIR = [Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)];
export const SUN_E = [6.9, 5.75, 4.25];                    // irradiance on a surface facing the sun
export const SKY = { zenith: [0.27, 0.44, 0.74], horizon: [0.92, 0.90, 0.86], glow: [1.25, 0.92, 0.60], ground: [0.30, 0.25, 0.20] };
export const BAKE_MAX = 6.5;                               // baked irradiance is stored as cbrt(E / BAKE_MAX)

export function sky(x, y, z, out) {                        // radiance along a unit direction
  const h = Math.max(0, y), t = Math.pow(1 - h, 2.6), c = Math.max(0, x * SUN_DIR[0] + y * SUN_DIR[1] + z * SUN_DIR[2]), g = 0.42 * Math.pow(c, 5) + 0.9 * Math.pow(c, 48);
  for (let i = 0; i < 3; i++) out[i] = y < -0.02 ? SKY.ground[i] : SKY.zenith[i] + (SKY.horizon[i] - SKY.zenith[i]) * t + SKY.glow[i] * g;
  return out;
}
export const SKY_GLSL = /* glsl */`
  const vec3 SUN_DIR = vec3(${SUN_DIR.map(v => v.toFixed(5)).join(',')});
  const vec3 SUN_E = vec3(${SUN_E.map(v => v.toFixed(3)).join(',')});
  vec3 skyCol(vec3 d) {
    float h = max(d.y, 0.0), t = pow(1.0 - h, 2.6), c = max(dot(d, SUN_DIR), 0.0);
    vec3 s = mix(vec3(${SKY.zenith.join(',')}), vec3(${SKY.horizon.join(',')}), t);
    return s + vec3(${SKY.glow.join(',')}) * (0.42 * pow(c, 5.0) + 0.9 * pow(c, 48.0));
  }`;
