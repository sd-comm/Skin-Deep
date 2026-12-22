// Where each drawing lives in ornament.webp (4096², y down, px). Shared by the atlas painter and the modeller.
export const SIZE = 4096;
export const CELL = {
  archN:   [16, 16, 240, 400],     archW:   [288, 16, 400, 400],   lozenge: [720, 16, 480, 240],
  star8:   [1232, 16, 240, 240],   starhex: [1504, 16, 240, 240],  rosette: [1776, 16, 480, 480],
  medallion:[2288, 16, 560, 560],  knot:    [2880, 16, 560, 560],  net:     [3472, 16, 512, 512],
  spandrel:[16, 608, 1320, 960],   tympanum:[1368, 608, 2600, 800],
  script0: [16, 1616, 1400, 520],  script1: [1448, 1616, 1400, 520],
  musalla: [2880, 1616, 520, 1040], vine:   [3440, 1616, 512, 1040],
  jali:    [16, 2176, 512, 512],   lotus:   [560, 2176, 512, 512], bigflower: [1104, 2176, 640, 640], yahadi: [1776, 2176, 1040, 480],
};
// → [u0, v0(bottom), u1, v1(top)] in 0..1 with v up
export const uvOf = (k, inset = 1) => { const [x, y, w, h] = CELL[k]; return [(x + inset) / SIZE, 1 - (y + h - inset) / SIZE, (x + w - inset) / SIZE, 1 - (y + inset) / SIZE]; };
