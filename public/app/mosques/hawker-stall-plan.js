// ══ HAWKER STALL: THE PLAN ══ — measurements shared by the modeller (tools/mosques/hawker-stall.mjs) and the live stall.
// Stall metres: x across (+x on the right as you walk in), y up, −z deeper. The front of the arcade is z = 0, the shopfront z = FRONT.
// The shophouse stands fourth from the mosque on the right of Bussorah Street, a few steps nearer the mosque than the record shop opposite.
const RY = -112 * Math.PI / 180, C = Math.cos(RY), S = Math.sin(RY), OX = -2.587, OZ = 65.222;
export const STALL = { index: 3, half: 2.46, front: -2.3, back: -9.85, ceil: 3.75, floor: 0.03, yaw: RY };
export const toWorld = (x, y, z) => [OX + x * C + z * S, y, OZ - x * S + z * C];
export const toStall = (x, z) => { const a = x - OX, b = z - OZ; return [a * C - b * S, a * S + b * C]; };
// The cooking line runs down the left wall. Its three stations, from the street inwards; a station's own space has x to the cook's
// right (deeper into the shop), y up from the worktop and z towards the cook.
export const LINE = { x0: -2.46, x1: -1.72, z0: -2.78, z1: -7.10, top: 0.88 };
export const STATION = { griddle: -3.42, board: -4.55, plate: -6.12 };
export const stationAt = (k) => [-2.09, LINE.top, STATION[k]];
export const PLATE_R = 0.335;                                                                  // the griddle
export const TABLES = [[1.42, -3.95], [1.42, -5.95]];
// Enamel shades over the line, two tubes under the ceiling, a bulb over the tea counter: [x, y, z, radius, r, g, b]
export const BULBS = [[-2.20, 1.98, -3.42, 0.07, 1.75, 1.42, 0.96], [-2.20, 1.98, -4.55, 0.07, 1.75, 1.42, 0.96], [-2.20, 1.98, -6.12, 0.07, 1.75, 1.42, 0.96], [1.0, 2.62, -8.9, 0.07, 2.0, 1.55, 0.95]];
export const TUBES = [{ x: 0.35, y: 3.38, z0: -4.6, z1: -3.4 }, { x: 0.35, y: 3.38, z0: -7.5, z1: -6.3 }];
export const FAN = { x: 0.45, y: 3.15, z: -5.45 };
