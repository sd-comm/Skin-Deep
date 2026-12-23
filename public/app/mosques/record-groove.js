// ══ THE GROOVE ══ — an AudioWorklet that reads a record the way a stylus does: forwards, backwards, at whatever speed the vinyl is moving.
// In: { load: {L, R, sr, side} } · { rate } (1 = 33⅓) · { down } · { seek } (seconds into the side at 33⅓). Out: { pos } now and then.
class Groove extends AudioWorkletProcessor {
  constructor() { super(); this.rate = this.want = 0; this.pos = -2; this.down = 0; this.lift = 0; this.thump = 0; this.a = this.b = this.c = this.d = 0; this.pop = 0; this.popY = 0; this.cell = -1; this.nl = 0; this.n = 0; this.side = 300;
    this.port.onmessage = ({ data: m }) => { if (m.load) { this.L = m.load.L; this.R = m.load.R; this.sr = m.load.sr; this.side = m.load.side; this.n = this.L.length; } if (m.unload) this.n = 0; if (m.rate !== undefined) this.want = m.rate; if (m.seek !== undefined) this.pos = m.seek; if (m.down !== undefined) { if (m.down && !this.down) this.thump = 1; this.down = m.down ? 1 : 0; } }; }
  hash(i) { let x = Math.imul(i ^ 0x9E3779B9, 0x85EBCA6B); x ^= x >>> 13; x = Math.imul(x, 0xC2B2AE35); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; }
  read(ch, p) { const n = this.n, i = Math.floor(p), f = p - i, w = (k) => ch[((k % n) + n) % n], a = w(i - 1), b = w(i), c = w(i + 1), d = w(i + 2); return (b + .5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))) / 32768; }
  process(_, [out]) {
    const l = out[0], r = out[1] || out[0], fs = sampleRate, kr = 1 - Math.exp(-1 / (fs * .007)); if (!this.down && this.lift < 1e-4) { l.fill(0); r.fill(0); this.rate = this.want; return true; }
    for (let i = 0; i < l.length; i++) {
      this.rate += kr * (this.want - this.rate); const v = this.rate, sp = Math.min(1.7, Math.abs(v)); this.lift += ((this.down ? 1 : 0) - this.lift) * .004; if (this.down) this.pos += v / fs;
      if (this.pos > this.side + 1.8) this.pos -= 1.8; if (this.pos < -3) this.pos = -3; const p = this.pos; let x = 0, y = 0;                    // the run-out groove goes round for ever
      if (this.n && p > 0 && p < this.side) { const gap = Math.abs(p - this.side * .5), g = Math.min(1, p / .02, (this.side - p) / 1.5, Math.max(0, (gap - 1) / .8)) * Math.min(1.35, sp); if (g > 0) { const q = p * this.sr; x = this.read(this.L, q) * g; y = this.read(this.R, q) * g; } }
      // the stylus rounds off the top; slower vinyl, duller sound
      const k = 1 - Math.exp(-6.2832 * Math.min(13500, 400 + 13000 * Math.min(1, sp * 1.2)) / fs); this.a += k * (x - this.a); this.b += k * (y - this.b); x = this.a; y = this.b;
      // surface: hiss with the speed, and clicks that belong to places in the groove, so they come round again
      const cell = Math.floor(p * 260); if (cell !== this.cell) { this.cell = cell; const h = this.hash(cell), quiet = p < 0 || p > this.side ? .020 : .0075; if (h < quiet) { this.pop = (h / quiet) * .5 + .12; this.pop *= this.hash(cell + 7) > .9 ? 1.5 : .55; } const turn = p > this.side ? Math.floor((p - this.side) / 1.8 * 260) === 40 : 0; if (turn) this.pop = 1.1; }
      this.popY += .5 * (this.pop - this.popY); const crack = this.popY * (Math.random() < .5 ? -1 : 1) * .11 * Math.min(1.2, sp * 1.2); this.pop *= .90; this.nl += .22 * ((Math.random() * 2 - 1) - this.nl); const hiss = this.nl * .0065 * Math.min(1.5, sp);
      if (this.thump > 1e-4) { this.c += 2 * Math.PI * 62 / fs; x += Math.sin(this.c) * this.thump * .16; y += Math.sin(this.c) * this.thump * .16; this.thump *= 1 - 26 / fs; }
      l[i] = (x + crack + hiss) * this.lift; r[i] = (y + crack * .8 - hiss * .6) * this.lift; }
    if ((this.t = (this.t || 0) + 1) % 24 === 0) this.port.postMessage({ pos: this.pos }); return true; }
}
registerProcessor('groove', Groove);
