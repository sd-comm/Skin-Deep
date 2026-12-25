// ══ AFTER HOURS: MEASUREMENTS ══ shared by the model (tools/mosques/after-hours.mjs, runs in node) and the live room. Nothing here touches THREE.
// Wall k faces the middle from angle k·45°. In wall coordinates x runs along the wall, y up, z out into the room.
export const AXIS = 21.5, DIAG = 26.2, HIGH = 13, WALL = 8.4;               // must match world/hall.js
export const CORNER = DIAG * Math.SQRT2 - AXIS, BAY = CORNER * 2 / 5, DIAG_LEN = (AXIS - CORNER) * Math.SQRT2;
export const SILL = 18.55;                                                 // carpet stops here and vinyl begins: shoes come off
export const TUBE_Y = 5.2;
export const PIECES = [[0, 0], [-11, -11], [0, -12], [11, -11], [12, 0], [11, 11], [0, 12], [-11, 11], [-12, 0]];
export const FAILING = 5;                                                  // the tube on its way out
export const SPOT = { wash: [23.4, BAY], tea: [-20.9, BAY * 2], bucket: [-17.2, -3.6], fan: [6, 6] };
export const FAN_Y = 7.3;
export const NICHE = { y: 3.02, z: -21.75 };                               // the lamp left on in the mihrab
export const WASH = { half: 2.3, high: 2.75, near: -0.36, far: -4.2, door: 0.80, head: 2.35 };
// Material ids: written by the model, read by world/hours-surfaces.js. 4, 5 and 15 belong to the ornament atlas and stay unused.
export const M = { PLASTER: 1, PAINT: 2, CARPET: 3, VINYL: 6, RELIEF: 7, WOOD: 8, METAL: 9, PLASTIC: 10, CLOTH: 11, TILE: 12, GLOW: 13, BOOK: 14, DECK: 16, FAN: 18, GLASS: 19, LEATHER: 20, WATER: 21, PLINTH: 22, PAPER: 24, HOLE: 25 };
export const T = (i) => i * 16 + 8;
// Colours by index, linear: [r, g, b]. The bake bounces light off the same numbers the shader draws.
export const PAL = {
  WOOD: [[.20, .105, .050], [.34, .215, .115], [.115, .058, .030], [.27, .185, .105]],               // teak, pine, mahogany, ply. +4 = grain runs across
  PAINT: [[.62, .57, .46], [.060, .125, .100], [.50, .50, .47], [.10, .10, .105], [.36, .035, .028], [.30, .29, .26]],   // radiator cream, door green, ceiling white, black, extinguisher red, speaker putty
  METAL: [[.44, .44, .46], [.60, .60, .61], [.085, .085, .092], [.36, .37, .38], [.50, .49, .45]],      // tube steel, chrome, black iron, galvanised, dull nickel
  PLASTIC: [[.42, .085, .030], [.065, .120, .235], [.045, .125, .290], [.030, .030, .032], [.035, .150, .100], [.60, .58, .53], [.055, .210, .400], [.40, .035, .030]],   // chair rust, chair navy, bucket blue, black, sandal green, white, toy blue, red
  CLOTH: [[.050, .105, .085], [.050, .070, .058], [.250, .085, .055], [.58, .55, .48], [.052, .130, .095], [.19, .045, .045], [.045, .100, .085], [.055, .075, .160], [.26, .19, .115], [.026, .030, .045]],   // curtain, coat, scarf, cap, imam's rug, four prayer mats, umbrella
  LEATHER: [[.045, .036, .034], [.185, .090, .042], [.095, .052, .032], [.44, .43, .40], [.060, .080, .160], [.30, .060, .050], [.27, .19, .11]],
  BOOK: [[.045, .120, .075], [.200, .036, .036], [.038, .055, .130], [.050, .042, .042], [.230, .130, .060], [.300, .255, .175], [.040, .130, .145], [.130, .040, .090]],
};
// What stands against the walls, for the orb to stop at: [wall, from, to, how far it comes out]
export const SOLIDS = [[0, -13.85, -10.95, .16], [0, 10.95, 13.85, .16], [0, 2.9, 3.3, .36], [0, -3.25, -3, .24], [2, -12.75, -12, .20], [2, -7.1, -5.4, .42], [4, .5, .75, .33], [4, 3.25, 4.5, 1.42], [6, -13.5, -11.25, .56], [6, -7.3, -4.95, .42], [6, 4.5, 7.5, .30]];      // shoe racks, donation box, extinguisher, tables, chairs, microphone, minbar, tea, chairs, mats
// ── The windows ── steel casements in the blind arches, all but the wash room's and the one behind the curtain. [wall, bay]
export const WINDOWS = [[0, -2], [0, 2], [2, -2], [2, -1], [2, 2], [4, -2], [4, -1], [4, 1], [4, 2], [6, -2], [6, -1], [6, 2]];
export const WIN = { a: 1.55, s: 3.4, c: .95, sill: 1.67, z: -.46, bars: [-.517, .517], rails: [2.535, 3.4, 4.265, 5.02] };   // half width, springing, centres past the middle; z behind the wall face
