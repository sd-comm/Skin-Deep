// ══ WHITECHAPEL: MEASUREMENTS ══ shared by the model (tools/mosques/whitechapel.mjs, runs in node) and the live street. Nothing here touches THREE.
// The hall stands where the East London Mosque does, and the mosque itself is left out. The streets lie as they really do round that spot (laid out from
// OpenStreetMap, narrowed a little): the mihrab wall faces 119°, so Whitechapel Road passes the +Z / -X corner and Fieldgate Street the other side.
// Street metres: u runs east along Whitechapel Road, y up, v north. The model has x = u, z = -v; `TURN` swings it round into the hall's own axes.
export const TURN = 144 * Math.PI / 180, DROP = -.20;                      // the pavement is a step below the hall's floor
export const toHall = (u, v) => [-.8090 * u - .5878 * v, -.5878 * u + .8090 * v];
export const ROAD = { pave: 28.4, kerb: 33, cycle: 35.4, far: 47.6, front: 53 };          // Whitechapel Road, south to north (v)
export const FIELD = { pave: -28.6, kerb: -31, far: -36.4, front: -38.4 };                // Fieldgate Street, north to south
export const LANES = [{ v: 37.0, dir: -1 }, { v: 40.0, dir: -1 }, { v: 43.1, dir: 1 }, { v: 46.0, dir: 1 }];   // we drive on the left: westbound is the near side
export const LAMP_H = 8.2, LAMP_GAP = 26;
export const lampsU = (n0, n1, off) => Array.from({ length: n1 - n0 + 1 }, (_, i) => (n0 + i) * LAMP_GAP + off);
// Street lamps: [u, v, which way the arm reaches]
export const LAMPS = [...lampsU(-4, 5, 5).map(u => [u, 32.3, 1]), ...lampsU(-4, 5, -8).map(u => [u, 48.4, -1])];
export const OLD_LAMPS = [[-46, -30.4], [-24, -37.2], [-2, -30.4], [20, -37.2], [42, -30.4], [66, -37.2], [88, -30.4]];   // Fieldgate Street still has its sodium
export const PARK_LAMPS = [[-70, -12], [-84, 6], [-98, -16], [-72, 18]];
export const STOP = [58, 49.6];                                            // the bus shelter
export const PUMPS = [13.5, 33];                                           // the petrol station
// Material ids. 4 carries atlas uv (the signs); 5 and 15 are reserved by the bake for the same reason
export const M = { BRICK: 1, STUCCO: 2, WINDOW: 3, SIGN: 4, SHOP: 6, ASPHALT: 7, PAVING: 8, PAINT: 9, BARK: 10, LEAF: 11, SHUTTER: 12, GLOW: 13, CITY: 14, CYCLE: 16, GRASS: 17, SLATE: 18, FRUIT: 19, WHITE: 20 };
export const T = (i) => i * 16 + 8;
export const PAL = {
  BRICK: [[.235, .165, .095], [.215, .068, .042], [.120, .050, .036], [.165, .125, .085], [.330, .255, .165], [.075, .070, .068]],     // London stock, red, dark red, sooty stock, buff, painted dark
  STUCCO: [[.46, .43, .37], [.52, .51, .48], [.40, .32, .20], [.085, .092, .105], [.24, .24, .24], [.17, .19, .20]],                 // cream, white, ochre, slate blue, concrete, metal cladding
  PAINT: [[.030, .032, .034], [.42, .42, .40], [.030, .075, .055], [.050, .090, .250], [.330, .035, .030], [.45, .33, .06], [.10, .055, .030], [.30, .31, .32], [.022, .085, .200], [.075, .045, .100]],   // black, white, green, blue, red, yellow, teak, galvanised, hoarding blue, aubergine
  GLOW: [[1.0, .84, .62], [1.0, .50, .16], [.80, .93, 1.0], [1.0, .16, .06], [.25, 1.0, .45], [1.0, .92, .74], [.20, .45, 1.0]],         // LED, sodium, cold tube, red, green, canopy, blue
};
// Signs: cells of a 2 × 16 atlas, 8:1 each (tools/mosques/signs.html draws them)
export const SIGN = { cols: 2, rows: 16 };
