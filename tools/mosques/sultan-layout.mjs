// Where each drawing lives in the Sultan Mosque's ornament.webp (4096², y down, px). Shared by painter and modeller.
export const SIZE = 4096;
export const CELL = {
  tymp: [16, 16, 1560, 1020], spandrel: [1608, 16, 1400, 1180], scroll: [3040, 16, 256, 1024], chain: [3328, 16, 192, 384], relief: [3552, 16, 512, 512], jali: [3552, 560, 512, 512],
  band: [16, 1232, 2600, 190], entr: [16, 1444, 2600, 190], rasul: [2648, 1232, 900, 330], ilaha: [2648, 1584, 900, 330], allah: [3580, 1232, 420, 330], muh: [3580, 1584, 420, 330],
  r0: [16, 1672, 256, 256], r1: [288, 1672, 256, 256], r2: [560, 1672, 256, 256], r3: [832, 1672, 256, 256], r4: [1104, 1672, 256, 256], r5: [1376, 1672, 256, 256], sign: [1648, 1672, 900, 256],
  floral: [16, 1960, 1024, 1024], cborder: [1072, 1960, 1024, 320], medal: [2128, 1960, 1000, 1000], panel: [3160, 1960, 420, 900], crest: [1072, 2312, 512, 512], foil: [1608, 2312, 480, 480],
  // the record shop: painted signs, shelf labels (4 × 10), hand-lettered cards (4 × 3), clock, wireless dial, a print
  shop: [16, 3000, 2592, 412], strip: [16, 3424, 1536, 138], disc: [2640, 3000, 440, 440], clock: [3096, 3000, 440, 440], dial: [3552, 3000, 520, 168], labels: [16, 3576, 1536, 500], cards: [1568, 3456, 1120, 620], print: [2704, 3456, 720, 620],
  // the hawker stall: name board, its strapline, three dishes for the light boxes (stacked), price list, small cards (2 × 2)
  stall: [16, 1064, 1568, 146], strap: [1072, 2844, 1032, 66], order: [1072, 2918, 1032, 66], dishes: [3560, 3192, 528, 896], prices: [3608, 1944, 480, 712], notes: [3608, 2664, 480, 320],
};
export const uvOf = (k, inset = 1) => { const [x, y, w, h] = CELL[k]; return [(x + inset) / SIZE, 1 - (y + h - inset) / SIZE, (x + w - inset) / SIZE, 1 - (y + inset) / SIZE]; };
