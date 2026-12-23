// ══ RECORD SHOP: THE PLAN ══ — measurements shared by the modeller (tools/mosques/record-shop.mjs) and the live shop.
// Shop metres: x across (+x on the right as you walk in), y up, −z deeper. The front of the arcade is z = 0, the shopfront z = FRONT.
// The shophouse stands fourth from the mosque on the left of Bussorah Street, which runs off at 22° to the mosque's axis.
const RY = 68 * Math.PI / 180, C = Math.cos(RY), S = Math.sin(RY), OX = -15.281, OZ = 63.005;
export const SHOP = { index: 3, half: 2.46, front: -2.3, back: -9.85, ceil: 3.75, floor: 0.03, door: 1.5, yaw: RY };
export const toWorld = (x, y, z) => [OX + x * C + z * S, y, OZ - x * S + z * C];
export const toShop = (x, z) => { const a = x - OX, b = z - OZ; return [a * C - b * S, a * S + b * C]; };
// The cubby the pickable records stand in (right wall), and the deck on the listening bench (left wall, facing the aisle)
export const SHELF = { x0: -9.6, col: 0.428, cols: 16, tier: 0.345, tiers: 7, y0: 0.10, depth: 0.345 };
export const PICK = { col: 10, tier: 3, x: SHOP.half - SHELF.depth, y: SHELF.y0 + 3 * SHELF.tier + 0.022, z: SHELF.x0 + 10.5 * SHELF.col, w: SHELF.col - 0.024 };
export const BENCH = { z0: -7.95, z1: -5.6, depth: 0.66, top: 0.90 };
export const DECK = { x: -2.06, y: 0.90, z: -6.52 };                                       // centre of the plinth on the bench
export const STAND = { x: -2.345, y: 0.90, z: -6.965 };                                       // where the sleeve of the playing record leans
// Bare bulbs, a tube over the drawers and a shaded lamp over the deck: [x, y, z, radius, r, g, b]
export const BULBS = [[0.25, 2.98, -3.6, 0.06, 6.2, 4.75, 2.95], [0.35, 2.98, -6.1, 0.06, 5.2, 4.0, 2.5], [-0.1, 2.35, -9.0, 0.06, 2.4, 1.85, 1.15], [-1.62, 1.86, -6.62, 0.07, 1.7, 1.3, 0.8]];
export const TUBE = { x: -2.3, y: 3.25, z0: -5.2, z1: -4.0 };
export const FAN = { x: 0.3, y: 3.28, z: -5.0 };
