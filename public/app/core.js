import { U, makeBeamMaterial } from './world/shading.js';
import { buildHall, WALL_AXIS, WALL_DIAG } from './world/hall.js';
import { pieceGeometry, makeGemMaterial, makeBrassMaterial, slimRing, buildOrb } from './world/pieces.js';
import { frameMoulding } from './world/geometry.js';
import * as parts from './world/parts.js';
import { createWarmer } from './world/warm.js';

// Boot timestamp (≈ page parse) — start() holds the splash to a minimum on-screen time from here.
const _bootT0 = performance.now();

// ══════════════════════════════════════════
//  PROCEDURAL TEXTURES
// ══════════════════════════════════════════



// ── CRATE WOOD TEXTURES ──












const _texLoader = new THREE.TextureLoader();

// Photos are viewed near head-on, so skip mipmaps (no generation cost / memory) and
// clamp wrapping — makes the now-NPOT images valid in WebGL1 without a runtime POT resize.
function _configExhibitTex(tex) {
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

// Load a photo with its fetch, decode and flip in a worker (photo-worker.js), so all that is left here is
// a plain upload. Two at a time: thirty finishing together is a burst the compositor feels. Falls back
// to an <img> texture where workers or bitmaps aren't available, or the fetch fails.
let _photoWorker = null, _photoId = 0;
const _photoReplies = new Map();
try {
  if (typeof createImageBitmap === 'function' && typeof OffscreenCanvas !== 'undefined') {
    _photoWorker = new Worker(new URL('./photo-worker.js', import.meta.url));
    const reply = (id, bmp) => { const f = _photoReplies.get(id); _photoReplies.delete(id); f?.(bmp); };
    _photoWorker.onmessage = ({ data }) => reply(data.id, data.bmp);
    _photoWorker.onerror = () => { _photoWorker = null; for (const id of [..._photoReplies.keys()]) reply(id); };
  }
} catch (e) { _photoWorker = null; }
const _photoJobs = [];
let _photoBusy = 0;
function _loadPhotoTex(path, onReady) {
  const tex = new THREE.Texture();
  _photoJobs.push({ path, tex, onReady });
  _nextPhoto();
  return tex;
}
function _nextPhoto() {
  if (_photoBusy >= 2 || !_photoJobs.length) return;
  const { path, tex, onReady } = _photoJobs.shift();
  _photoBusy++;
  const settle = () => { _photoBusy--; _nextPhoto(); };
  const use = (img) => { tex.image = img; tex.needsUpdate = true; onReady(tex); };
  const viaImage = () => new THREE.ImageLoader().load(path, img => { use(img); settle(); }, undefined, settle);
  if (!_photoWorker) { viaImage(); return; }
  _photoReplies.set(++_photoId, bmp => {
    if (!bmp) { viaImage(); return; }
    tex.flipY = false; use(bmp); settle();
  });
  _photoWorker.postMessage({ id: _photoId, url: new URL(path, document.baseURI).href });
}
// An exhibit whose photos are still queued in the background is wanted now: pull them forward.
function _promotePhotos(textures) {
  _photoJobs.sort((a, b) => textures.includes(b.tex) - textures.includes(a.tex));
}

function _texAspect(tex) {
  const ud = tex.userData || {};
  if (ud.aspect) return ud.aspect;
  if (tex.image && tex.image.width) return tex.image.width / tex.image.height;
  return 4 / 3;
}

function _setTexAspect(tex, aspect) {
  if (!tex.userData) tex.userData = {};
  tex.userData.aspect = aspect;
}

// Compute the UV rectangle covering a line of canvas text on an info-card texture, so the
// carousel click handler can detect a click/tap on it (see the card-link listeners below).
// `ctx` must already have the final font set; `cx` is the text's centre X and `baselineY`
// its alphabetic baseline; W,H are the card's LOGICAL canvas size. CanvasTextures default to
// flipY=true, so canvas (x,y) maps to UV (x/W, 1 - y/H). Returns { u0,v0,u1,v1 } in [0,1],
// padded so the tap target is a touch larger than the glyphs.
function _cardTextHotspot(ctx, text, cx, baselineY, W, H) {
  const tw = ctx.measureText(text).width;
  const PADX = 9, PADT = 15, PADB = 7;
  const x0 = cx - tw / 2 - PADX, x1 = cx + tw / 2 + PADX;
  const yTop = baselineY - PADT, yBot = baselineY + PADB;
  return { u0: x0 / W, u1: x1 / W, v0: 1 - yBot / H, v1: 1 - yTop / H };
}

// Draw the Instagram camera glyph (rounded square + lens circle + top-right dot) centred at
// (cx,cy) within a square of side `s`. Pure canvas — no external SVG to load (the buildless
// site can't fetch one). Used beside an info-card @handle so it reads unmistakably as Instagram.
function _drawInstagramGlyph(ctx, cx, cy, s, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1, s * 0.11);
  ctx.lineJoin = 'round';
  const r = s * 0.28, x = cx - s / 2, y = cy - s / 2;
  ctx.beginPath();                                   // rounded square body
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + s, y,     x + s, y + s, r);
  ctx.arcTo(x + s, y + s, x,     y + s, r);
  ctx.arcTo(x,     y + s, x,     y,     r);
  ctx.arcTo(x,     y,     x + s, y,     r);
  ctx.closePath();
  ctx.stroke();
  ctx.beginPath();                                   // lens
  ctx.arc(cx, cy, s * 0.26, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();                                   // top-right dot
  ctx.arc(x + s * 0.74, y + s * 0.26, s * 0.065, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Draw a globe glyph (outline + equator + meridian + one parallel) centred at (cx,cy) within a
// square of side `s`. Pure canvas — denotes a website/reference link beside an info-card label,
// the website counterpart to the Instagram glyph above.
function _drawGlobeGlyph(ctx, cx, cy, s, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1, s * 0.09);
  ctx.lineJoin = 'round';
  const r = s * 0.46;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();                  // outline
  ctx.beginPath(); ctx.moveTo(cx - r, cy); ctx.lineTo(cx + r, cy); ctx.stroke();      // equator
  ctx.beginPath(); ctx.ellipse(cx, cy, r * 0.46, r, 0, 0, Math.PI * 2); ctx.stroke(); // meridian
  ctx.beginPath();                                                                    // upper parallel
  ctx.moveTo(cx - r * 0.86, cy - r * 0.5); ctx.lineTo(cx + r * 0.86, cy - r * 0.5); ctx.stroke();
  ctx.restore();
}

// Draw an Instagram link row on an info card: the IG glyph, then the @handle (link-bright +
// underlined), centred as one block at baseline `y`, with a small "open profile" prompt beneath.
// Returns the hotspot { u0,v0,u1,v1,url } spanning the glyph + handle so a click/tap anywhere on
// the row opens the profile. `ctx` font is set internally; W,H are the card's logical size.
// Pass noPrompt to suppress the per-row prompt (when several link rows share one prompt beneath).
function _instagramLink(ctx, { handle, url, cx, y, W, H, hint, noPrompt }) {
  const GS = 13, GAP = 7;                            // glyph side + glyph→text gap
  ctx.font = '400 12px Georgia, serif';
  const tw = ctx.measureText(handle).width;
  const blockW = GS + GAP + tw;
  const left = cx - blockW / 2;
  _drawInstagramGlyph(ctx, left + GS / 2, y - 4, GS, 'rgba(255,214,130,0.82)');
  const textLeft = left + GS + GAP;
  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,214,130,0.72)';         // brighter than body text so it reads as a link
  ctx.fillText(handle, textLeft, y);
  ctx.strokeStyle = 'rgba(255,200,100,0.4)';        // underline cues it's tappable (no hover on mobile)
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(textLeft, y + 4); ctx.lineTo(textLeft + tw, y + 4); ctx.stroke();
  ctx.textAlign = 'center';
  if (!noPrompt) {
    const prompt = hint || (window.matchMedia('(pointer: coarse)').matches
      ? 'Tap to open profile' : 'Click to open profile');
    ctx.fillStyle = 'rgba(255,200,100,0.4)';
    ctx.font = '400 9px Georgia, serif';
    ctx.fillText(prompt, cx, y + 16);
  }
  ctx.textAlign = prevAlign;
  const PADX = 9, PADT = 15, PADB = 7;
  return {
    u0: (left - PADX) / W, u1: (left + blockW + PADX) / W,
    v0: 1 - (y + PADB) / H, v1: 1 - (y - PADT) / H, url,
  };
}

// Draw a website/reference link row on an info card: the globe glyph, then `label` (link-bright +
// underlined), centred as one block at baseline `y`, with an optional "open" prompt beneath. The
// website counterpart to _instagramLink — same geometry + hotspot, so a click/tap anywhere on the
// row opens `url`. Pass noPrompt when several link rows share one prompt beneath.
function _websiteLink(ctx, { label, url, cx, y, W, H, hint, noPrompt }) {
  const GS = 13, GAP = 7;                            // glyph side + glyph→text gap
  ctx.font = '400 12px Georgia, serif';
  const tw = ctx.measureText(label).width;
  const blockW = GS + GAP + tw;
  const left = cx - blockW / 2;
  _drawGlobeGlyph(ctx, left + GS / 2, y - 4, GS, 'rgba(255,214,130,0.82)');
  const textLeft = left + GS + GAP;
  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,214,130,0.72)';         // brighter than body text so it reads as a link
  ctx.fillText(label, textLeft, y);
  ctx.strokeStyle = 'rgba(255,200,100,0.4)';        // underline cues it's tappable (no hover on mobile)
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(textLeft, y + 4); ctx.lineTo(textLeft + tw, y + 4); ctx.stroke();
  ctx.textAlign = 'center';
  if (!noPrompt) {
    const prompt = hint || (window.matchMedia('(pointer: coarse)').matches
      ? 'Tap to open' : 'Click to open');
    ctx.fillStyle = 'rgba(255,200,100,0.4)';
    ctx.font = '400 9px Georgia, serif';
    ctx.fillText(prompt, cx, y + 16);
  }
  ctx.textAlign = prevAlign;
  const PADX = 9, PADT = 15, PADB = 7;
  return {
    u0: (left - PADX) / W, u1: (left + blockW + PADX) / W,
    v0: 1 - (y + PADB) / H, v1: 1 - (y - PADT) / H, url,
  };
}

// Build an info card in a tall PORTRAIT layout for mobile. All five photo exhibits share one
// landscape card template (kicker → title → optional tagline → byline → body → credits → IG
// handles) baked at 512×384; fit to a phone screen at focus, that landscape card fills only the
// width and reads tiny (it's short on a 9:16+ viewport). On mobile each exhibit instead calls this
// with a small content spec, producing a 9:16 card that fills the portrait viewport with large
// type. Same warm border/vignette/corner treatment as the landscape card, scaled up. The engine's
// outer frame + focus fill come for free via the texture's portrait aspect (set on userData).
// spec: { kicker?, title:[lines], titleSize?, tagline?, byline?, body?:[lines], credits?,
//         handles?:[{handle,url}], links?:[{label,url}] }. Returns a CanvasTexture with
//         userData.{aspect,hotspots}. handles render with the IG glyph, links with the globe glyph.
function _buildInfoCardPortrait(spec) {
  const W = 600, H = 1066;          // 9:16 — fills a phone screen at focus
  const SS = 2;                     // 1200×2132 backing — crisp at full-screen focus
  const cv = document.createElement('canvas');
  cv.width = W * SS; cv.height = H * SS;
  const ctx = cv.getContext('2d');
  ctx.scale(SS, SS);

  // ── backing + vignette ──
  ctx.fillStyle = 'rgb(4,2,1)';
  ctx.fillRect(0, 0, W, H);
  const vg = ctx.createRadialGradient(W/2, H/2, 60, W/2, H/2, H * 0.62);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);

  // ── borders + corner accents ──
  const BM = 22;
  ctx.strokeStyle = 'rgba(255,200,100,0.32)';
  ctx.lineWidth = 2;
  ctx.strokeRect(BM, BM, W - BM*2, H - BM*2);
  ctx.strokeStyle = 'rgba(255,200,100,0.1)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(BM+6, BM+6, W-BM*2-12, H-BM*2-12);

  const CL = 44, F = BM;
  ctx.shadowColor = 'rgba(255,220,120,1)';
  ctx.shadowBlur = 14;
  ctx.strokeStyle = 'rgba(255,240,160,0.9)';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(F+CL,F);     ctx.lineTo(F,F);     ctx.lineTo(F,F+CL);     ctx.stroke();
  ctx.beginPath(); ctx.moveTo(W-F-CL,F);   ctx.lineTo(W-F,F);   ctx.lineTo(W-F,F+CL);   ctx.stroke();
  ctx.beginPath(); ctx.moveTo(W-F,H-F-CL); ctx.lineTo(W-F,H-F); ctx.lineTo(W-F-CL,H-F); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(F+CL,H-F);   ctx.lineTo(F,H-F);   ctx.lineTo(F,H-F-CL);   ctx.stroke();
  ctx.shadowBlur = 0;

  const cx = W / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  // ── flowing vertical layout: collect blocks (gapBefore = px from the previous baseline to this
  // one + a render fn taking the final baseline y), measure the total, then centre the block ──
  const TITLE = spec.titleSize || 42;
  const hotspots = [];
  const items = [];
  const push = (gap, render) => items.push({ gap, render });

  if (spec.kicker) push(0, (y) => {
    ctx.fillStyle = 'rgba(255,200,100,0.42)';
    ctx.font = '400 19px Georgia, serif';
    ctx.fillText(spec.kicker, cx, y);
  });

  spec.title.forEach((t, i) => push(i === 0 ? (spec.kicker ? 56 : 0) : Math.round(TITLE * 1.2), (y) => {
    ctx.fillStyle = 'rgba(255,238,175,0.98)';
    ctx.font = `400 ${TITLE}px Georgia, serif`;
    ctx.shadowColor = 'rgba(255,200,80,0.18)';
    ctx.shadowBlur = 18;
    ctx.fillText(t, cx, y);
    ctx.shadowBlur = 0;
  }));

  if (spec.tagline) push(40, (y) => {
    ctx.fillStyle = 'rgba(255,220,150,0.62)';
    ctx.font = 'italic 400 20px Georgia, serif';
    ctx.fillText(spec.tagline, cx, y);
  });

  push(46, (y) => {                                   // title divider
    ctx.strokeStyle = 'rgba(255,200,100,0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(cx - 170, y); ctx.lineTo(cx + 170, y); ctx.stroke();
  });

  if (spec.byline) push(46, (y) => {
    ctx.fillStyle = 'rgba(255,220,150,0.82)';
    ctx.font = '400 23px Georgia, serif';
    ctx.fillText(spec.byline, cx, y);
  });

  (spec.body || []).forEach((t, i) => push(i === 0 ? 56 : 38, (y) => {
    ctx.fillStyle = 'rgba(255,210,135,0.7)';
    ctx.font = '400 24px Georgia, serif';
    ctx.fillText(t, cx, y);
  }));

  if (spec.credits) push(62, (y) => {
    ctx.fillStyle = 'rgba(255,200,100,0.52)';
    ctx.font = '400 18px Georgia, serif';
    ctx.fillText(spec.credits, cx, y);
  });

  push(42, (y) => {                                   // lower divider
    ctx.strokeStyle = 'rgba(255,200,100,0.14)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(cx - 150, y); ctx.lineTo(cx + 150, y); ctx.stroke();
  });

  // Link row(s) — IG handles + website links, stacked vertically (one per line) so each is a
  // comfortable tap target on a phone; a single prompt sits beneath the last. Larger glyph/text
  // than the landscape helpers. Hotspots are recorded at the FINAL (centred) baseline.
  const GS = 22, GAP = 11;
  const drawRow = (row, y) => {
    ctx.font = '400 22px Georgia, serif';
    const tw = ctx.measureText(row.label).width;
    const blockW = GS + GAP + tw;
    const left = cx - blockW / 2;
    if (row.kind === 'web') _drawGlobeGlyph(ctx, left + GS / 2, y - 7, GS, 'rgba(255,214,130,0.82)');
    else _drawInstagramGlyph(ctx, left + GS / 2, y - 7, GS, 'rgba(255,214,130,0.82)');
    const textLeft = left + GS + GAP;
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,214,130,0.74)';
    ctx.fillText(row.label, textLeft, y);
    ctx.strokeStyle = 'rgba(255,200,100,0.4)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(textLeft, y + 7); ctx.lineTo(textLeft + tw, y + 7); ctx.stroke();
    ctx.textAlign = 'center';
    const PADX = 16, PADT = 28, PADB = 16;            // generous — finger-sized tap target
    hotspots.push({
      u0: (left - PADX) / W, u1: (left + blockW + PADX) / W,
      v0: 1 - (y + PADB) / H, v1: 1 - (y - PADT) / H, url: row.url,
    });
  };
  const rows = [
    ...(spec.handles || []).map((h) => ({ kind: 'ig', label: h.handle, url: h.url })),
    ...(spec.links || []).map((l) => ({ kind: 'web', label: l.label, url: l.url })),
  ];
  rows.forEach((r, i) => push(i === 0 ? 58 : 52, (y) => drawRow(r, y)));

  if (rows.length) push(32, (y) => {
    ctx.fillStyle = 'rgba(255,200,100,0.4)';
    ctx.font = '400 15px Georgia, serif';
    ctx.fillText(rows.length > 1 ? 'Tap a link to open' : 'Tap to open', cx, y);
  });

  let total = 0;
  for (const it of items) total += it.gap;            // first baseline → last baseline
  let y = (H - total) / 2;                             // centre the block vertically
  for (const it of items) { y += it.gap; it.render(y); }

  const tex = new THREE.CanvasTexture(cv);
  // Trilinear mipmaps + anisotropy. In the carousel (pre-focus) the card is displayed only ~275 CSS
  // px wide, so its 1200px texture is minified ~2x; plain LinearFilter samples just two texels and
  // smears the small body type into an unreadable blur. Mipmaps give a properly downsampled chain so
  // the text stays legible at any size/angle, and anisotropy keeps it crisp on the tilted orbit cards.
  // WebGL2 (every target device) mipmaps this NPOT canvas in place — no power-of-two resize, no
  // softening; only the legacy WebGL1 fallback would rescale it (still better than the aliased blur).
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = MAX_ANISO;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.userData = tex.userData || {};                  // fresh textures can have undefined userData here
  tex.userData.aspect = W / H;                        // portrait — _ensureCardTex defers to this
  tex.userData.hotspots = hotspots;
  return tex;
}

function _fitExhibitSize(aspect) {
  let w = EXHIBIT_W, h = w / aspect;
  if (h > EXHIBIT_H) { h = EXHIBIT_H; w = h * aspect; }
  return { w, h };
}

// Photo-carousel exhibitions register themselves from their own data files
// (js/exhibits/*.js) via the exported registerPhotoExhibit(); each spec is pushed
// here so the proximity preloader + background drain (_loadExhibitTexturesFor /
// _startExhibitPreloadDrain) can warm them. The carousel ENGINE (open / focus / orbit
// tick) is the shared machinery below + in animate().
const _photoSpecs = [];





// Force a texture's GPU upload now instead of on the first frame it's rendered.
// Pre-warming during idle keeps the crate's first open from stalling on ~70 MB
// of disc/wood texture uploads.
function _initTex(t) {
  if (t && renderer.initTexture) { try { renderer.initTexture(t); } catch (e) {} }
}

const _scheduleIdle = (fn) =>
  (window.requestIdleCallback ? requestIdleCallback(() => fn(), { timeout: 1000 }) : setTimeout(fn, 60));

// Exhibit warm-up work — supersampled canvas builds + synchronous GPU uploads
// (renderer.initTexture) — is queued and drained from animate() instead of firing whenever it
// finishes decoding, so several completing at once can't stack into one long frame. Two tiers:
//   • _warmQueue (photos/frames, ~light): drained ONE unit/frame, but skipped entirely on any
//     frame that just ran long (see the frameDt check below) so the backlog can never stack onto
//     a frame that's already struggling.
//   • _warmHeavy (the 2048px info-card build, ~400ms): drained only once the visitor has been
//     truly idle — no WASD/joystick movement AND no camera pan (arrow keys / touch-look drag) —
//     for _HEAVY_IDLE_S, and only after the recovery cooldown from the previous heavy unit has
//     expired, so consecutive ~400ms builds can't land back-to-back. While the welcome card is
//     open the idle requirement is waived (the visitor is reading it, so input state doesn't
//     matter) but the cooldown still applies. If an exhibit is opened before its card warms, the
//     panel builder (_ensureCardTex at open) still produces it on demand.
//     Urgency promotion: a player who walks straight at an exhibit never accrues _HEAVY_IDLE_S of
//     stillness, so their card would otherwise still be unbuilt at open. The proximity pass (see
//     EXHIBIT_PRELOAD_R2 in the floater loop) flags a loaded spec's entry with spec._cardUrgent
//     once the player is close; the drain below looks for an urgent entry FIRST and, if found,
//     runs it regardless of the idle gate (the frame-budget backpressure + _heavyCD cooldown
//     still apply), instead of only ever draining the head of the queue.
// This changes only WHEN warm-up runs, never what gets warmed — the look is unaffected.
const _warmQueue = [];
const _warmHeavy = []; // entries: { spec, fn } — spec is null for non-card heavy units, if any
const _enqueueWarm      = (fn) => { _warmQueue.push(fn); };
const _enqueueWarmHeavy = (spec, fn) => { _warmHeavy.push({ spec, fn }); };

// Idle tracking for the heavy tier — reset to 0 by any movement/camera-pan input in animate();
// counts dt upward otherwise. _heavyCD is a post-drain recovery cooldown (dt-counted, like iCD).
const _HEAVY_IDLE_S = 1.25;
const _HEAVY_COOLDOWN_S = 0.5;
let _idleT = 0;
let _heavyCD = 0;
let _drainSkip = 0;

// Bespoke models (crate, TV, drum machine) are built in small steps registered by their modules.
// start() runs as many as fit behind the splash; the rest drain here under the same rules as the cards.
const _prebuilds = [];
let _prebuildUrgent = false;       // set when the visitor walks up to a piece that isn't built yet
// step() → true while work remains. Approaching the floater moves its model to the front.
function registerPrebuild(floaterIdx, step) {
  _prebuilds.push(step);
  if (floaters[floaterIdx]) floaters[floaterIdx]._preload = () => {
    const i = _prebuilds.indexOf(step);
    if (i < 0) return;
    _prebuilds.splice(i, 1); _prebuilds.unshift(step); _prebuildUrgent = true;
  };
}
// Turn a generator that builds a model into one such step.
function sculpt(build, done) {
  let it = null;
  return () => {
    it = it || build();
    const r = it.next();
    if (r.done) { it = null; done(r.value); }
    return !r.done;
  };
}
function _runPrebuildStep() {
  if (!_prebuilds.length) return false;
  let more = false;
  try { more = _prebuilds[0](); } catch (e) { console.error(e); }
  if (!more) { _prebuilds.shift(); _prebuildUrgent = false; }
  return true;
}

function _runWarm() {
  if (!_warmQueue.length) return false;
  try { _warmQueue.shift()(); } catch (e) {}
  return true;
}

// frameDt is the just-measured frame length (rawDt desktop, dt mobile — see the call site) so a
// frame that already ran long can't have more work piled onto it. welcomeOpen waives the idle
// requirement (not the cooldown) for the pre-drain-behind-the-card policy above.
function _drainWarmQueue(frameDt, welcomeOpen) {
  // Back off when the frame just ran long — but never starve: a device that sits chronically
  // over budget (steady sub-45fps) still drains one unit every ~15 frames, otherwise the queue
  // would wait forever and the whole backlog would land at first exhibit open instead.
  if (frameDt > 0.022 && ++_drainSkip < 15) return;
  _drainSkip = 0;
  if (_runWarm()) return;
  if (_warmer.pending()) { _warmer.tick(); return; }
  if (_prebuildUrgent && _runPrebuildStep()) return;
  if (_heavyCD > 0 || !(_warmHeavy.length || _prebuilds.length)) return;
  // Urgency promotion: an approaching player's exhibit jumps the queue (still gated by the
  // backpressure check above and the cooldown below) instead of waiting for the idle gate.
  const urgentIdx = _warmHeavy.findIndex(e => e.spec && e.spec._cardUrgent);
  if (urgentIdx !== -1) {
    const { fn } = _warmHeavy[urgentIdx];
    _warmHeavy.splice(urgentIdx, 1);
    try { fn(); } finally { _heavyCD = _HEAVY_COOLDOWN_S; }
    return;
  }
  if (!welcomeOpen && _idleT < _HEAVY_IDLE_S) return;
  if (_runPrebuildStep()) { _heavyCD = welcomeOpen ? 0 : 0.1; return; }
  const { fn } = _warmHeavy.shift();
  try { fn(); } finally { _heavyCD = _HEAVY_COOLDOWN_S; }
}



// Build a photo exhibit's info-card texture on first need and cache it on the spec.
// The card is a large supersampled canvas (up to 2048×1536); deferring it off the
// import path — built during idle warm-up or at first open — keeps ~0.5-1s of canvas
// work out of the initial load. spec.cardTex arrives as a factory function from the
// exhibit module (see js/exhibits/*.js); the aspect is fixed so layout never waits.
function _ensureCardTex(spec) {
  if (!spec.cardTex && spec._cardFactory) {
    spec.cardTex = spec._cardFactory();
    // The factory may already set its own aspect (the mobile portrait card does); only fall back
    // to the spec/landscape default when it hasn't, so the portrait card's frame + focus fill fit.
    if (!(spec.cardTex.userData && spec.cardTex.userData.aspect)) {
      _setTexAspect(spec.cardTex, spec.cardAspect || 512 / 384);
    }
    const tex = spec.cardTex;
    _enqueueWarm(() => _initTex(tex));   // drawing it was enough for one frame; upload on the next
  }
  return spec.cardTex;
}

// Load ONE exhibit's photos + warm its card. Idempotent. Proximity (in the floater loop)
// preloads the exhibit the player is approaching so it's decoded by open; the background
// drain trickles in the rest. Replaces the old all-at-once burst (~29 loads + 5 card builds).
function _loadExhibitTexturesFor(ex) {
  if (!ex || ex._loaded) return;
  ex._loaded = true;
  _enqueueWarmHeavy(ex, () => _ensureCardTex(ex));
  ex.textures = ex.paths.map(path => _configExhibitTex(_loadPhotoTex(path, tex => {
    _setTexAspect(tex, tex.image.width / tex.image.height);
    _enqueueWarm(() => _initTex(tex));
  })));
}

// Background preload: trickle the remaining exhibits in, one per idle tick, so the whole
// gallery warms without a burst. Proximity/open just jump a spec's queue (the _loaded guard
// makes the drain skip anything already loaded).
let _bgDrainStarted = false;
function _startExhibitPreloadDrain() {
  if (_bgDrainStarted) return;
  _bgDrainStarted = true;
  const step = () => {
    const next = _photoSpecs.find(s => !s._loaded);
    if (!next) return;
    _loadExhibitTexturesFor(next);
    _scheduleIdle(step);
  };
  _scheduleIdle(step);
}

// ══════════════════════════════════════════
//  SCENE
// ══════════════════════════════════════════
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);
scene.fog = new THREE.FogExp2(0x000000, 0.032);

// Mobile = coarse primary pointer AND no fine pointer anywhere. The `any-pointer: fine`
// guard keeps touchscreen desktops/laptops (mouse + touch) on the full-quality path.
// `?mobile=1` / `?desktop=1` force a mode for local testing.
const _qp = new URLSearchParams(location.search);
const _qpMode = _qp.get('mobile') === '1' ? true : _qp.get('desktop') === '1' ? false : null;
const isMobile = _qpMode != null ? _qpMode
  : window.matchMedia('(pointer: coarse)').matches
    && !window.matchMedia('(any-pointer: fine)').matches;
// powerPreference: pick the discrete GPU on dual-GPU laptops (no visual change, pure throughput).
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
// Adaptive resolution scaling — DPR is tuned at runtime to hold ~60fps (see animate()).
// Mobile floor is held at 1.5 so a transient FPS dip never drops to a blurry 1.0.
const MIN_DPR = isMobile ? 1.5 : 1.0;
const MAX_DPR = Math.min(window.devicePixelRatio, isMobile ? 2.0 : 2);
// Starts at full resolution; start() times a few frames behind the splash and lowers it there if the
// GPU can't hold 60, because every later change reallocates the framebuffer (a 60–150 ms hitch).
let curDPR = MAX_DPR;
let _dprCeil = MAX_DPR;          // lowered once a resolution has proved too heavy for this device
// While an exhibit card is open the viewer studies the photos head-on, so we push
// the framebuffer to full resolution and pause the adaptive downscaler (see animate()).
const EXHIBIT_DPR = MAX_DPR;
// At FOCUS (one card pulled up 1:1) the scene is near-static — a single quad over a dimmed,
// frozen room with DRS paused — so we can afford the device's NATIVE pixel ratio even on mobile,
// where the roaming cap (MAX_DPR=2) would otherwise minify the ~1200px card texture into a ~740px
// region and let the browser upscale it back (jagged text + blur). Capped at 3 so a 4x-DPR panel
// can't allocate a runaway framebuffer. Desktop keeps the cap at 2.
const EXHIBIT_FOCUS_DPR = Math.min(window.devicePixelRatio || 1, isMobile ? 3 : 2);
let _savedDPR = curDPR;
renderer.setPixelRatio(curDPR);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = false;
renderer.toneMapping = isMobile ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
if (!isMobile) renderer.toneMappingExposure = 1.15;
document.body.appendChild(renderer.domElement);

// Anisotropy sharpens the tiled floor at grazing angles; near-free on modern GPUs so match desktop
const MAX_ANISO = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);

const camera = new THREE.PerspectiveCamera(65, window.innerWidth/window.innerHeight, 0.1, 80);

// Everything reflected in the polished floor lives under this group: a second copy of the hall, the
// orb, the pieces and any open photographs, flipped through y = 0 (see world/shading.js).
const mirror = new THREE.Group();
mirror.scale.y = -1;
scene.add(mirror);
// [source, reflection] pairs whose transforms are copied each frame.
const _mirrorPairs = [];
function _addMirror(src, dst) { mirror.add(dst); _mirrorPairs.push([src, dst]); return dst; }
function _syncMirror() {
  for (let i = 0; i < _mirrorPairs.length; i++) {
    const s = _mirrorPairs[i][0], d = _mirrorPairs[i][1];
    d.visible = s.visible;
    if (!s.visible) continue;
    d.position.copy(s.position); d.quaternion.copy(s.quaternion); d.scale.copy(s.scale);
  }
}

// ── LIGHTS ──
// Ambient starts dark — fades in after the player interacts with the first object
const ambientLight = new THREE.AmbientLight(0xffffff, 0.0);
scene.add(ambientLight);

// ══════════════════════════════════════════
//  PLAYER / ORB
// ══════════════════════════════════════════
const player = new THREE.Group();
player.position.set(0, 0, -8.5);
scene.add(player);

// Core — a plain glowing orb
const orbMesh = buildOrb();
orbMesh.position.y = 0.55;
player.add(orbMesh);
const _orbMirror = orbMesh.clone();
mirror.add(_orbMirror);

// Main orb light — inverse-square decay, no hard distance cutoff
const orbLight = new THREE.PointLight(0xffa040, 12.0, 8, 1.2);
orbLight.position.y = 0.55;
player.add(orbLight);

// Secondary soft fill — capped range so it only warms the immediate vicinity of the player
const fillLight = new THREE.PointLight(0xff8844, 0.45, 6, 2);
fillLight.position.y = 0.8;
player.add(fillLight);

// Distant feather fill — slightly wider but still bounded so distant walls stay dark
const featherLight = new THREE.PointLight(0xff6622, 0.15, 9, 2);
featherLight.position.y = 1.2;
player.add(featherLight);

// ── BLOB SHADOW ──
const _shadowCanvas = document.createElement('canvas');
_shadowCanvas.width = _shadowCanvas.height = 128;
const _shadowCtx = _shadowCanvas.getContext('2d');
const _shadowGrad = _shadowCtx.createRadialGradient(64, 64, 0, 64, 64, 64);
_shadowGrad.addColorStop(0,   'rgba(0,0,0,0.6)');
_shadowGrad.addColorStop(0.45,'rgba(0,0,0,0.38)');
_shadowGrad.addColorStop(0.75,'rgba(0,0,0,0.10)');
_shadowGrad.addColorStop(1,   'rgba(0,0,0,0)');
_shadowCtx.fillStyle = _shadowGrad;
_shadowCtx.fillRect(0, 0, 128, 128);
const blobShadow = new THREE.Mesh(
  new THREE.CircleGeometry(0.46, 40),
  new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(_shadowCanvas),
    transparent: true, depthWrite: false, depthTest: false,
    blending: THREE.NormalBlending,
  })
);
blobShadow.renderOrder = 1;
blobShadow.rotation.x = -Math.PI / 2;
blobShadow.position.y = 0.001;
scene.add(blobShadow);

// ══════════════════════════════════════════
//  DUST MOTES
// ══════════════════════════════════════════
// Soft circular sprite so particles look like dust, not square pixels
const _moteCanvas = document.createElement('canvas');
_moteCanvas.width = _moteCanvas.height = 32;
const _moteCtx = _moteCanvas.getContext('2d');
const _moteGrad = _moteCtx.createRadialGradient(16,16,0, 16,16,16);
_moteGrad.addColorStop(0,   'rgba(255,235,180,1)');
_moteGrad.addColorStop(0.4, 'rgba(255,210,130,0.6)');
_moteGrad.addColorStop(1,   'rgba(0,0,0,0)');
_moteCtx.fillStyle = _moteGrad;
_moteCtx.fillRect(0,0,32,32);
const _moteTex = new THREE.CanvasTexture(_moteCanvas);

const MOTE_N = isMobile ? 600 : 3000;
const motePos = new Float32Array(MOTE_N * 3);
const motePhase = new Float32Array(MOTE_N);
for (let i = 0; i < MOTE_N; i++) {
  motePos[i*3]   = (Math.random()-0.5)*22;
  motePos[i*3+1] = Math.random()*4;
  motePos[i*3+2] = (Math.random()-0.5)*22;
  motePhase[i]   = Math.random()*Math.PI*2;
}
// Per-particle constant fed to the GPU animation (its original loop index).
const moteIndex = new Float32Array(MOTE_N);
for (let i = 0; i < MOTE_N; i++) moteIndex[i] = i;

const moteGeo = new THREE.BufferGeometry();
moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3)); // bind only — overwritten in the vertex shader
moteGeo.setAttribute('aPhase', new THREE.BufferAttribute(motePhase, 1));
moteGeo.setAttribute('aIndex', new THREE.BufferAttribute(moteIndex, 1));

const _moteMat = new THREE.PointsMaterial({
  map: _moteTex, color:0xffe8b0, size:0.014, transparent:true, opacity:0.55,
  sizeAttenuation:true, depthWrite:false, alphaTest:0.01
});
// Animate the motes entirely on the GPU — same drift + player-follow as before, but the
// position is computed in the vertex shader from a time uniform + per-particle phase/index.
// This removes the per-frame 3000-iteration JS loop and the 36KB buffer upload; the loop
// just advances three uniforms. PointsMaterial is kept so the sprite map / sizeAttenuation
// / fog all stay intact; onBeforeCompile only rewrites where `transformed` comes from.
const _moteUniforms = { uTime: { value: 0 }, uPlayerX: { value: 0 }, uPlayerZ: { value: 0 } };
_moteMat.onBeforeCompile = (shader) => {
  shader.uniforms.uTime    = _moteUniforms.uTime;
  shader.uniforms.uPlayerX = _moteUniforms.uPlayerX;
  shader.uniforms.uPlayerZ = _moteUniforms.uPlayerZ;
  shader.vertexShader =
    'attribute float aPhase;\nattribute float aIndex;\nuniform float uTime;\nuniform float uPlayerX;\nuniform float uPlayerZ;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      [
        '#include <begin_vertex>',
        'float _moteP = aPhase + uTime;',
        'transformed.x = uPlayerX + sin(_moteP * 1.1 + aIndex * 0.7) * 10.0;',
        'transformed.y = 0.25 + abs(sin(_moteP * 0.6 + aIndex * 0.4)) * 3.5;',
        'transformed.z = uPlayerZ + cos(_moteP * 0.9 + aIndex * 0.3) * 10.0;'
      ].join('\n')
    );
};
const moteMesh = new THREE.Points(moteGeo, _moteMat);
moteMesh.frustumCulled = false; // positions are computed in the shader, so the CPU bounding sphere is stale
scene.add(moteMesh);

// ══════════════════════════════════════════
//  FLOATERS
// ══════════════════════════════════════════
// Shared shadow texture for floater ground discs
const _fShadowCanvas = document.createElement('canvas');
_fShadowCanvas.width = _fShadowCanvas.height = 64;
const _fShadowCtx = _fShadowCanvas.getContext('2d');
const _fShadowGrad = _fShadowCtx.createRadialGradient(32,32,0, 32,32,32);
_fShadowGrad.addColorStop(0,   'rgba(0,0,0,0.6)');
_fShadowGrad.addColorStop(0.5, 'rgba(0,0,0,0.24)');
_fShadowGrad.addColorStop(1,   'rgba(0,0,0,0)');
_fShadowCtx.fillStyle = _fShadowGrad;
_fShadowCtx.fillRect(0,0,64,64);
const _floaterShadowTex = new THREE.CanvasTexture(_fShadowCanvas);

// `solid` picks the cut-glass solid (world/pieces.js); `deep` is its colour in thick glass.
const floaterData = [
  { pos:[   0,1.25,   0], solid:'octa',    color:0xffcc44, deep:0xe06a00, msg:"[ROOM OPENED]" },
  { pos:[ -11,1.3,  -11], solid:'crystal', color:0x88ddff, deep:0x0a63b0, msg:"[EXHIBIT PIECE TRIGGERED]" },
  { pos:[   0,1.2,  -12], solid:'tetra',   color:0xffb648, deep:0xc24a00, msg:"[EXHIBIT PIECE TRIGGERED]" },
  { pos:[  11,1.4,  -11], solid:'ring',    color:0xff88aa, deep:0xb80a3c, msg:"[EXHIBIT PIECE TRIGGERED]" },
  { pos:[  12,1.25,   0], solid:'icosa',   color:0x8cffc0, deep:0x048048, msg:"[EXHIBIT PIECE TRIGGERED]" },
  { pos:[  11,1.2,   11], solid:'dodeca',  color:0xcc99ff, deep:0x5a18c0, msg:"[EXHIBIT PIECE TRIGGERED]" },
  { pos:[   0,1.3,   12], solid:'sphere',  color:0xe4e8ff, deep:0x5a68b8, msg:"[EXHIBIT PIECE TRIGGERED]" },
  { pos:[ -11,1.2,   11], solid:'cube',    color:0xffe08a, deep:0xb87400, msg:"[EXHIBIT PIECE TRIGGERED]" },
  { pos:[ -12,1.25,   0], solid:'knot',    color:0xff99cc, deep:0xb0147a, msg:"[EXHIBIT PIECE TRIGGERED]" },
];
floaterData.forEach(fd => Object.assign(fd, pieceGeometry(fd.solid)));

// ── THE HALL ── (built here because each wall is lit in the colour of the piece in front of it)
const _hall = buildHall({
  scene, mirror, renderer, isMobile, aniso: MAX_ANISO,
  stations: floaterData.map(fd => ({ x: fd.pos[0], z: fd.pos[2], color: fd.color })),
});
floaterData.forEach((fd, i) => {
  U.uBeamP.value[i].set(fd.pos[0], fd.pos[2]);
  const c = new THREE.Color(i ? fd.color : 0xffe9bd), m = (c.r + c.g + c.b) / 3;   // only a hint of the piece's colour
  U.uBeamC.value[i].set(...[c.r, c.g, c.b].map(v => m + (v - m) * 0.55));
});

// ── SEEN MARKER (EYE) ──
// A small glowing eye — a circle (iris) inside a wide oval — that hovers above an exhibit
// the visitor has already opened, so completed pieces can be spotted from across the room
// ("seen this"). A Sprite (always camera-facing) keeps it legible from any angle; one shared
// texture, per-floater material so each can fade in on its own. Built for every floater but
// only ever shown for visited exhibits (floater 0 / the welcome piece is never "seen").
const _seenHaloTex = (() => {
  const W = 128, H = 72, cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const c = cv.getContext('2d'), cx = W / 2, cy = H / 2;
  c.shadowColor = 'rgba(255,210,120,0.9)';
  // Eye outline — a wide oval
  c.shadowBlur = 8;
  c.strokeStyle = 'rgba(255,228,150,0.92)';
  c.lineWidth = 3;
  c.beginPath();
  c.ellipse(cx, cy, W * 0.42, H * 0.36, 0, 0, Math.PI * 2);
  c.stroke();
  // Iris — a circle inside, with a soft fill
  c.shadowBlur = 6;
  c.lineWidth = 2.5;
  c.beginPath();
  c.arc(cx, cy, H * 0.22, 0, Math.PI * 2);
  c.stroke();
  c.shadowBlur = 0;
  c.fillStyle = 'rgba(255,225,150,0.22)';
  c.fill();
  // Pupil — bright centre dot
  c.beginPath();
  c.arc(cx, cy, H * 0.08, 0, Math.PI * 2);
  c.fillStyle = 'rgba(255,242,185,0.95)';
  c.fill();
  return new THREE.CanvasTexture(cv);
})();

const floaters = [];
floaterData.forEach(fd => {
  const mesh = new THREE.Mesh(fd.gem, makeGemMaterial(fd.color, fd.deep, 0, 1));
  const metal = makeBrassMaterial(0);
  mesh.position.set(...fd.pos);
  scene.add(mesh);

  // Soft halo — a camera-facing glow, so it reads as light rather than as an outline
  const aura = new THREE.Sprite(new THREE.SpriteMaterial({
    map: _hall.glowTex, color: fd.color, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false
  }));
  aura.scale.setScalar(1.6);
  aura.position.copy(mesh.position);
  scene.add(aura);

  // One slim bronze ring turning on its own tilted axis
  const ring = new THREE.Mesh(slimRing(fd.ringR), metal);
  ring.position.copy(mesh.position);
  ring.rotation.x = (Math.random()*0.6 + 0.4) * Math.PI;
  ring.rotation.z = Math.random() * Math.PI;
  scene.add(ring);
  _addMirror(mesh, mesh.clone());
  _addMirror(ring, ring.clone());

  // Shadow disc — fades as floater rises
  const fShadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.6, 32),
    new THREE.MeshBasicMaterial({
      map:_floaterShadowTex, transparent:true,
      depthWrite:false, blending:THREE.NormalBlending
    })
  );
  fShadow.rotation.x = -Math.PI/2;
  fShadow.position.set(fd.pos[0], 0.17, fd.pos[2]);
  fShadow.renderOrder = 2;
  scene.add(fShadow);

  // Floater dynamic lights are POOLED on every platform now (see the shared pools below): a fixed
  // handful of lights repositioned each frame to the nearest floaters, instead of one light per
  // object. Floaters sit 11+ units apart while a floater light reaches only ~4.5 units, so the
  // nearest few read identically to one-per-floater — at a fraction of the per-pixel shading cost
  // and a far shorter renderer.compile().
  // Seen-marker eye — hovers above the piece; hidden until the exhibit is visited (toggled
  // in the floater loop from f._seen). Own material so it can fade in independently. Scale
  // keeps the texture's wide-oval aspect (128:72) so the eye isn't squashed.
  const seenHalo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: _seenHaloTex, color: 0xffe6a0, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true
  }));
  seenHalo.scale.set(0.34, 0.19, 1.0);
  seenHalo.position.set(fd.pos[0], fd.pos[1] + 0.85, fd.pos[2]);
  seenHalo.visible = false;
  scene.add(seenHalo);

  floaters.push({ mesh, metal, aura, ring, fShadow, seenHalo, color:fd.color, message:fd.msg, baseY:fd.pos[1], phase:Math.random()*Math.PI*2, rotSpeed:(Math.random()-0.5)*0.02+0.015 });
});

// Shared floater light pools — a fixed handful of lights repositioned each frame to the nearest
// floaters (see the loop), instead of one light per object. This keeps NUM_*_LIGHTS — and so the
// per-pixel shading cost (the dominant cost when panning) and the renderer.compile() time — low.
// Sizing is visually safe: floaters are 11+ units apart and a floater light reaches only ~4.5
// units, so the nearest few read identically to per-floater lights. Desktop also pools real
// SpotLights for the beam floor-splash; mobile keeps its cheaper textured floor discs (spot pool
// stays empty there). These are the one tuning knob if more GPU headroom is ever needed.
const FLOATER_POINT_POOL = isMobile ? 3 : 4;
const FLOATER_SPOT_POOL  = isMobile ? 0 : 4;
const _poolLights = [];
for (let i = 0; i < FLOATER_POINT_POOL; i++) {
  const pl = new THREE.PointLight(0xffffff, 0, 4.5, 2);
  scene.add(pl);
  _poolLights.push(pl);
}
const _poolSpots = [];
for (let i = 0; i < FLOATER_SPOT_POOL; i++) {
  const sp = new THREE.SpotLight(0xffffff, 0, 18, Math.PI / 11, 0.25, 1.5);
  sp.position.set(0, 13, 0);
  scene.add(sp); scene.add(sp.target);
  _poolSpots.push(sp);
}
// Reusable nearest-floater list for the pools — refilled allocation-free each frame.
const _poolNearest = new Array(Math.max(_poolLights.length, _poolSpots.length)).fill(null);

// ── DARK ROOM INITIAL STATE ──
// All floaters start invisible; the beam + reveal animation will bring them in
// (gem, brass and halo materials are all created at zero; the loop drives them up.)

// Peak brightness of a visible light shaft.
const BEAM_CONE_I = 0.20;

// ── LIGHT SHAFTS ── one per piece, falling from the lamp housing above it. The pool each throws on
// the floor is drawn by the floor material itself (U.uBeamI), so no extra lights are needed.
floaters.forEach((f, i) => {
  const cone = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 2.3, 12.2, isMobile ? 24 : 40, 1, true),
    makeBeamMaterial(new THREE.Color(0xffe6c4).lerp(new THREE.Color(f.color), i ? 0.3 : 0))
  );
  cone.position.set(floaterData[i].pos[0], 6.1, floaterData[i].pos[2]);
  scene.add(cone);
  f.beamCone = cone;
});

// On load only the central welcome object (floater 0) is visible and interactable — every other
// exhibition floater starts fully hidden (mesh/aura/ring/shadow/beam off, and _hidden excludes it
// from trigger targeting + the light pool). Interacting with floater 0 reveals the rest of the
// room (see _revealFloaters). Floater 0 itself is never hidden — it's spotlit by the central beam.
for (let i = 1; i < floaters.length; i++) _setFloaterVisible(floaters[i], false);

// ══════════════════════════════════════════
//  WAYPOINT ARROW (tutorial guidance)
// ══════════════════════════════════════════
// A glowing compass arrow that hovers above the orb during the "move towards the centre object"
// step (tutorial stage 3) and rotates to point at the central welcome object — a video-game-style
// waypoint so the visitor knows which way to head. Amber emissive + additive aura + gentle bob and
// pulse keep it in the room's palette (it borrows floater 0's exact colours). Built once here;
// faded in/out and disposed from the loop once the visitor arrives (see the _wayArrow block below).
const _wayShape = new THREE.Shape();
_wayShape.moveTo(0, 0.30);       // tip
_wayShape.lineTo(0.26, 0.02);    // right barb
_wayShape.lineTo(0.11, 0.02);    // right shoulder
_wayShape.lineTo(0.11, -0.28);   // right tail
_wayShape.lineTo(-0.11, -0.28);  // left tail
_wayShape.lineTo(-0.11, 0.02);   // left shoulder
_wayShape.lineTo(-0.26, 0.02);   // left barb
_wayShape.closePath();           // back to tip
const _wayGeo = new THREE.ExtrudeGeometry(_wayShape, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.018, bevelSegments: 2 });
_wayGeo.center();
const _wayTilt = Math.PI / 2 - 0.18;   // lie nearly flat, pointing group-forward (+Z), tip only slightly raised
const _wayArrowMat = new THREE.MeshStandardMaterial({
  color: 0xd9b98a, emissive: 0xc77a30, emissiveIntensity: 1.5,
  roughness: 0.2, metalness: 0.5, transparent: true, opacity: 0
});
let _wayArrow = new THREE.Mesh(_wayGeo, _wayArrowMat);
_wayArrow.rotation.x = _wayTilt;
const _wayAuraMat = new THREE.MeshBasicMaterial({   // additive glow shell, like the floaters' auras
  color: 0xffcc44, transparent: true, opacity: 0,
  side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false
});
const _wayAura = new THREE.Mesh(_wayGeo, _wayAuraMat);
_wayAura.rotation.x = _wayTilt;
_wayAura.scale.setScalar(1.3);
const _wayArrowGroup = new THREE.Group();   // outer transform: position above orb + Y-bearing to target
_wayArrowGroup.add(_wayArrow, _wayAura);
_wayArrowGroup.visible = false;
scene.add(_wayArrowGroup);
let _wayOpacity = 0;
function _disposeWayArrow() {
  if (!_wayArrow) return;
  scene.remove(_wayArrowGroup);
  _wayGeo.dispose();          // shared by core + aura — dispose once
  _wayArrowMat.dispose();
  _wayAuraMat.dispose();
  _wayArrow = null;
}

let roomRevealed = false;
let revealT = 0; // 0 = fully dark, 1 = fully lit

// Exhibition state
let exhibitOpen   = false;
let exhibitPhase  = null;    // 'opening' | 'open' | 'closing' | null
let exhibitT      = 0;
let exhibitPlanes = null;
let exhibitPanelN = 0;       // photo count + info card
let exhibitAngle  = 0;       // current orbit angle (radians)
let exhibitCX     = 0;       // orbit centre X (player pos at trigger)
let exhibitCZ     = 0;       // orbit centre Z

const EXHIBIT_OPEN_DUR  = 0.55;
const EXHIBIT_CLOSE_DUR = 0.35;
const EXHIBIT_W         = 3.6;   // landscape 4:3
const EXHIBIT_H         = 2.7;
const FRAME_BORDER      = 0.04;  // world-unit overhang of frame plane beyond image edges
// Frame cross-section, inner edge → outer: [outward, forward]
const FRAME_PROFILE = [[0, -0.02], [0, 0.014], [0.010, 0.022], [0.034, 0.022], [0.040, 0.016], [0.040, -0.05]];
// Sleek reveal: panels fade in (opacity 0→1) with a subtle scale SETTLE from this start
// scale, instead of ballooning up from near-zero. Cheap (opacity+scale writes only) and
// reads far smoother. Gentle per-panel stagger gives an elegant cascade.
const EXHIBIT_OPEN_SCALE0 = 0.9;
const EXHIBIT_STAGGER   = [0.0, 0.05, 0.10, 0.15, 0.20, 0.25];
const EXHIBIT_ORBIT_R    = 4.5;   // radius of the orbit circle
const EXHIBIT_ORBIT_R2   = EXHIBIT_ORBIT_R * EXHIBIT_ORBIT_R;
const EXHIBIT_ORBIT_SPD  = 0.04;  // radians/second (one lap ≈ 157 s)
const EXHIBIT_FOCUS_DUR  = 0.62;
const EXHIBIT_FOCUS_SWITCH_DUR = 0.48;
const EXHIBIT_FOCUS_CAM_DIST = isMobile ? 1.18 : 1.32; // distance from camera — fills the viewport
const EXHIBIT_FOCUS_FILL = 0.94;
// Bottom band a focused view must stay clear of: the #focus-escape-hint pill sits 28px
// off the bottom and is ~36px tall (index.html), plus breathing room. Reserved top AND
// bottom so the piece stays centred on the reticle — fitting into 94% of the height
// alone put every focused panel under the pill (and, at 16:9, against the frame edge).
const EXHIBIT_FOCUS_HUD_PX = 74;
let _focusVFill = EXHIBIT_FOCUS_FILL;   // vertical fill after the HUD reserve; set on resize
function _updateFocusVFill() {
  _focusVFill = Math.min(EXHIBIT_FOCUS_FILL, 1 - (EXHIBIT_FOCUS_HUD_PX * 2) / window.innerHeight);
}
_updateFocusVFill();
const EXHIBIT_TRIGGER_R  = 2.8;
const EXHIBIT_TRIGGER_R2 = EXHIBIT_TRIGGER_R * EXHIBIT_TRIGGER_R;
const EXHIBIT_LEAVE_R    = 6;  // auto-close only — must walk further out than interact radius
const EXHIBIT_LEAVE_R2   = EXHIBIT_LEAVE_R * EXHIBIT_LEAVE_R;
const EXHIBIT_PRELOAD_R  = 9;  // start loading an exhibit's photos when the player gets this close
const EXHIBIT_PRELOAD_R2 = EXHIBIT_PRELOAD_R * EXHIBIT_PRELOAD_R;
const FOG_BASE           = 0.032;
let exhibitTriggerFloater = null;
let exhibitFocusIdx    = -1;
let exhibitFocusPhase  = null;   // 'focusing' | 'focused' | 'switching' | 'unfocusing'
let exhibitFocusSwitchTo = -1;
let exhibitFocusT      = 0;
let focusDimT          = 0;
let _exhibitNavLWas    = false;
let _exhibitNavRWas    = false;
let _crateNavUpWas     = false;
let _crateNavDnWas     = false;
let _exhibitSwipeAcc   = 0;

// Shared exhibition timing/positioning (used by core + multiple exhibition modules
// via core.OPEN_DUR / core.CLOSE_DUR / core.CRATE_DIST). Crate-specific constants,
// state, and scratch live in js/exhibits/vinyl-crate.js.
const CRATE_OPEN_DUR     = 0.5;
const CRATE_CLOSE_DUR    = 0.35;
const CRATE_DIST         = 3.2;   // distance in front of player an exhibition opens

// ══════════════════════════════════════════
//  INPUT
// ══════════════════════════════════════════
const keys = {};
const keyUIMap = { KeyW:'key-w', KeyA:'key-a', KeyS:'key-s', KeyD:'key-d', ArrowLeft:'key-left', ArrowRight:'key-right', Space:'key-space' };
// Cache the on-screen key-cap elements once instead of re-querying the DOM on every keydown/keyup
// — OS auto-repeat can fire keydown dozens of times/sec while a key is held.
const keyUIEl = {};
for (const k in keyUIMap) keyUIEl[k] = document.getElementById(keyUIMap[k]);
document.addEventListener('keydown', e => {
  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'ArrowDown') e.preventDefault();
  if (!isMobile && e.code === 'Escape' && activeExhibit) e.preventDefault();
  keys[e.code] = true;
  keyUIEl[e.code]?.classList.add('active');
});
document.addEventListener('keyup', e => {
  keys[e.code] = false;
  keyUIEl[e.code]?.classList.remove('active');
});

let yaw = 0;
const CAM_TURN = 2.2; // radians per second

let tX = 0, tLookId = -1;
const _tutTX = {}; // separate touch-X tracking for tutorial (before main listener mutates tX)
renderer.domElement.addEventListener('touchstart', e => {
  for (const t of e.changedTouches)
    if (t.clientX > window.innerWidth * 0.4 && tLookId === -1) {
      tX = t.clientX; tLookId = t.identifier;
      _tutTX[t.identifier] = t.clientX;
      _exhibitSwipeAcc = 0;
    }
});
renderer.domElement.addEventListener('touchmove', e => {
  if (activeWorld) return;
  if (exhibitPhase === 'open') {
    if (exhibitFocusPhase === 'focused') {
      for (const t of e.changedTouches) {
        if (t.identifier === tLookId) {
          _exhibitSwipeAcc += (t.clientX - tX);
          tX = t.clientX;
          if (_exhibitSwipeAcc < -55) { _exhibitFocusStep(1); _exhibitSwipeAcc = 0; }
          else if (_exhibitSwipeAcc > 55) { _exhibitFocusStep(-1); _exhibitSwipeAcc = 0; }
        }
      }
      return;
    }
    if (exhibitFocusPhase) return;
  }
  for (const t of e.changedTouches)
    if (t.identifier === tLookId) { yaw -= (t.clientX - tX) * 0.003; tX = t.clientX; }
});
renderer.domElement.addEventListener('touchend',    e => { for (const t of e.changedTouches) if (t.identifier === tLookId) tLookId = -1; });
renderer.domElement.addEventListener('touchcancel', e => { for (const t of e.changedTouches) if (t.identifier === tLookId) tLookId = -1; });

// Virtual joystick
const _joy = { active: false, id: -1, dx: 0, dy: 0 };
const JR = 60;
const _jZone  = document.getElementById('joystick-zone');
const _jKnob  = document.getElementById('joystick-knob');

_jZone.addEventListener('touchstart', e => {
  e.preventDefault(); e.stopPropagation();
  const t = e.changedTouches[0];
  _joy.active = true; _joy.id = t.identifier; _joy.dx = 0; _joy.dy = 0;
  _joy.rect = _jZone.getBoundingClientRect(); // cache once per gesture
}, { passive: false });

_jZone.addEventListener('touchmove', e => {
  e.preventDefault();
  const r = _joy.rect || _jZone.getBoundingClientRect();
  for (const t of e.changedTouches) {
    if (t.identifier !== _joy.id) continue;
    let dx = t.clientX - (r.left + r.width  / 2);
    let dy = t.clientY - (r.top  + r.height / 2);
    const len = Math.sqrt(dx*dx + dy*dy);
    if (len > JR) { dx = dx/len*JR; dy = dy/len*JR; }
    _joy.dx = dx; _joy.dy = dy;
    _jKnob.style.transform = `translate(${dx}px,${dy}px)`;
  }
}, { passive: false });

const _endJoy = e => {
  for (const t of e.changedTouches) if (t.identifier === _joy.id) {
    _joy.active = false; _joy.dx = 0; _joy.dy = 0; _jKnob.style.transform = '';
  }
};
_jZone.addEventListener('touchend',    _endJoy);
_jZone.addEventListener('touchcancel', _endJoy);

// Tap to interact — quick touch with minimal movement fires KeyE
const _tapStarts = {};
renderer.domElement.addEventListener('touchstart', e => {
  for (const t of e.changedTouches)
    _tapStarts[t.identifier] = { x: t.clientX, y: t.clientY, t: Date.now() };
});
renderer.domElement.addEventListener('touchend', e => {
  for (const t of e.changedTouches) {
    const s = _tapStarts[t.identifier];
    if (!s) continue;
    delete _tapStarts[t.identifier];
    const dx = t.clientX - s.x, dy = t.clientY - s.y;
    if (Date.now() - s.t < 280 && dx*dx + dy*dy < 225) {
      // A tap on the focused info-card's @handle opens the profile instead of unfocusing.
      if (exhibitFocusPhase === 'focused' && _tryOpenExhibitLink(t.clientX, t.clientY)) continue;
      keys['KeyE'] = true;
      setTimeout(() => { keys['KeyE'] = false; }, 120);
    }
  }
});
renderer.domElement.addEventListener('touchcancel', e => {
  for (const t of e.changedTouches) delete _tapStarts[t.identifier];
});

// ══════════════════════════════════════════
//  TOAST
// ══════════════════════════════════════════
let toastTimer = null;
let _toastSwapTimer = null;
function showToast(msg) {
  const el = document.getElementById('toast');
  clearTimeout(toastTimer);
  clearTimeout(_toastSwapTimer);
  const wasVisible = el.classList.contains('visible');
  el.classList.remove('visible');
  _toastSwapTimer = setTimeout(() => {
    el.textContent = msg;
    // Double rAF: first frame commits layout at new text height,
    // second frame begins the opacity transition from a stable position.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      el.classList.add('visible');
      toastTimer = setTimeout(() => el.classList.remove('visible'), 3800);
    }));
  }, wasVisible ? 460 : 20);
}

// ══════════════════════════════════════════
//  TUTORIAL
// ══════════════════════════════════════════
const _tutOverlay  = document.getElementById('tut-overlay');
const _tutStep     = document.getElementById('tut-step');
const _tutMsg      = document.getElementById('tut-msg');
const _tutHint     = document.getElementById('tut-hint');
const _tutGuideDot = document.getElementById('tut-guide-dot');

let tutStage = 0; // 0=swipe-right, 1=swipe-left, 2=move, 3=walk-to-shape, 4=interact, 5=done

function _tutDismiss() {
  _tutOverlay.classList.add('hidden');
  setTimeout(() => {
    _tutOverlay.style.display = 'none';
    _tutOverlay.classList.remove('tut-top');
  }, 550);
  document.getElementById('key-space')?.classList.remove('tut-highlight');
  _tutGuideDot.classList.remove('visible');
  tutStage = 5;
  // Free the preview renderer and all scene resources
  if (_tutPreview) {
    _tutPreview.scene.traverse(obj => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (obj.material.map) obj.material.map.dispose();
        if (obj.material.emissiveMap) obj.material.emissiveMap.dispose();
        obj.material.dispose();
      }
    });
    _tutPreview.renderer.dispose();
    _tutPreview = null;
  }
  // The preview owns its canvas element now (created in _initTutPreview, parked in document.body
  // until stage 3 mounts it) — drop it from wherever it currently lives along with the renderer.
  if (_tutPreviewCanvas) {
    _tutPreviewCanvas.remove();
    _tutPreviewCanvas = null;
  }
}

function _tutShow(stage) {
  tutStage = stage;
  _tutStep.textContent = `Step ${stage + 1} of 5`;
  document.getElementById('key-space')?.classList.remove('tut-highlight');
  _tutGuideDot.classList.remove('visible');
  _tutOverlay.classList.remove('tut-top');

  const _gdotBall = _tutGuideDot.querySelector('.tut-gdot-ball');
  // Force reflow so removing+re-adding 'visible' actually restarts child animations
  void _tutGuideDot.offsetWidth;
  if (stage === 0) {
    _tutMsg.textContent = isMobile ? 'Swipe the orb right to rotate your view' : 'Press the → arrow key on your keyboard to rotate your view';
    // Desktop: show the ← / → arrow keys as physical keycaps (the one to press pulses, the other is
    // dimmed) with an "on your keyboard" caption — testers were trying to click the on-screen hint
    // instead of reaching for the keyboard, so make it unmistakably a key press, like the WASD step.
    _tutHint.innerHTML = isMobile
      ? `<div style="display:flex;align-items:center;gap:10px;color:rgba(255,200,100,0.8)">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" width="22" height="22"><path d="M15 10l4.553-2.069A1 1 0 0121 8.87v6.258a1 1 0 01-1.447.894L15 14"/><rect x="3" y="6" width="12" height="12" rx="2"/></svg>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M5 12h14M14 7l5 5-5 5"/></svg>
        </div>`
      : `<div style="display:flex;flex-direction:column;align-items:center;gap:9px;color:rgba(255,200,100,0.8)">
          <div style="display:flex;gap:6px">
            <div class="tut-k" style="width:34px;height:34px;font-size:15px;opacity:0.35">←</div>
            <div class="tut-k" style="width:34px;height:34px;font-size:15px;animation:tut-pulse 1.3s ease-in-out infinite">→</div>
          </div>
          <div style="font-size:10px;letter-spacing:0.18em;text-transform:uppercase;color:rgba(255,200,100,0.55)">on your keyboard</div>
        </div>`;
    if (isMobile) { _gdotBall.classList.remove('swipe-left'); void _tutGuideDot.offsetWidth; _tutGuideDot.classList.add('visible'); }
  } else if (stage === 1) {
    _tutMsg.textContent = isMobile ? 'Now swipe left to rotate the other way' : 'Now press the ← arrow key to rotate the other way';
    _tutHint.innerHTML = isMobile
      ? `<div style="display:flex;align-items:center;gap:10px;color:rgba(255,200,100,0.8)">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M19 12H5M10 17l-5-5 5-5"/></svg>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" width="22" height="22"><path d="M15 10l4.553-2.069A1 1 0 0121 8.87v6.258a1 1 0 01-1.447.894L15 14"/><rect x="3" y="6" width="12" height="12" rx="2"/></svg>
        </div>`
      : `<div style="display:flex;flex-direction:column;align-items:center;gap:9px;color:rgba(255,200,100,0.8)">
          <div style="display:flex;gap:6px">
            <div class="tut-k" style="width:34px;height:34px;font-size:15px;animation:tut-pulse 1.3s ease-in-out infinite">←</div>
            <div class="tut-k" style="width:34px;height:34px;font-size:15px;opacity:0.35">→</div>
          </div>
          <div style="font-size:10px;letter-spacing:0.18em;text-transform:uppercase;color:rgba(255,200,100,0.55)">on your keyboard</div>
        </div>`;
    if (isMobile) { _gdotBall.classList.add('swipe-left'); void _tutGuideDot.offsetWidth; _tutGuideDot.classList.add('visible'); }
  } else if (stage === 2) {
    _tutMsg.textContent = isMobile ? 'Use the joystick to walk' : 'Use WASD to move';
    if (isMobile) _jZone.classList.add('visible');
    _tutHint.innerHTML = isMobile
      ? `<div class="tut-joy"><div class="tut-joy-knob"></div></div>`
      : `<div class="tut-wasd"><div class="tut-wasd-row"><div class="tut-k">W</div></div><div class="tut-wasd-row"><div class="tut-k">A</div><div class="tut-k">S</div><div class="tut-k">D</div></div></div>`;
    // Build the stage-3 preview renderer now, while the player is stationary reading this hint —
    // a second WebGL context + one-time clearcoat shader compile is a free frame here. Left any
    // later, it lands the instant WASD/joystick movement fires stage 3 (see `moving` in animate()),
    // i.e. at the exact moment the player starts moving. _initTutPreview() builds its own
    // (initially hidden) canvas since #tut-shape-canvas isn't in the DOM until stage 3 stamps it.
    _initTutPreview();
  } else if (stage === 3) {
    _tutMsg.textContent = 'Move towards the Octahedron ahead of you';
    _tutOverlay.classList.add('tut-top');
    // Normally already built at stage 2 above (idempotent no-op here); called again only as a
    // fallback for any path that could reach stage 3 without passing through stage 2.
    _initTutPreview();
    // Mount the SAME canvas/GL-context/renderer built at stage 2 rather than stamping fresh
    // <canvas> markup — an innerHTML swap would create a new element while the live renderer kept
    // painting into the old, now-detached one, breaking the visible preview.
    _tutHint.innerHTML = '';
    // Keep the explicit 72px display size — setSize() wrote it into style at build time, and
    // replacing cssText without it would let the canvas display at its DPR-scaled buffer size.
    _tutPreviewCanvas.style.cssText = 'border-radius:10px;width:72px;height:72px;';
    _tutHint.appendChild(_tutPreviewCanvas);
  } else if (stage === 4) {
    _tutMsg.textContent = isMobile ? 'Tap the object to interact' : 'Press Space to interact';
    _tutHint.innerHTML = isMobile
      ? ``
      : `<div class="tut-k" style="width:auto;height:36px;padding:0 12px;font-size:12px;animation:tut-interact-anim 1.3s ease-in-out infinite;box-shadow:0 0 0 0 rgba(255,180,60,0.55),0 0 18px rgba(255,180,60,0.4)">space</div>`;
    if (!isMobile) document.getElementById('key-space')?.classList.add('tut-highlight');
    _tutOverlay.classList.add('tut-top');
  }
}

// Track look direction — stage 0: arrow right, stage 1: arrow left (desktop)
document.addEventListener('keydown', e => {
  if (tutStage === 0 && e.code === 'ArrowRight') _tutShow(1);
  if (tutStage === 1 && e.code === 'ArrowLeft')  _tutShow(2);
});
// Tutorial touch tracking uses _tutTX (independent of main listener's tX)
renderer.domElement.addEventListener('touchmove', e => {
  if (tutStage === 0 || tutStage === 1) {
    for (const t of e.changedTouches) {
      if (t.identifier === tLookId && _tutTX[t.identifier] !== undefined) {
        const dx = t.clientX - _tutTX[t.identifier];
        if (tutStage === 0 && dx >  8) _tutShow(1);
        if (tutStage === 1 && dx < -8) _tutShow(2);
        _tutTX[t.identifier] = t.clientX;
      }
    }
  }
}, { passive: true });

// Mini preview renderer for tutorial step 3 (octahedron). Built as early as tutorial stage 2 (see
// _tutShow) — before #tut-hint's markup ever contains a <canvas> — so we create + own the canvas
// element here instead of reading one out of the DOM; _tutShow(3) later moves this same element
// into #tut-hint (see there) rather than letting a fresh stage-3 innerHTML stamp a new one.
let _tutPreview = null;
let _tutPreviewCanvas = null;
function _initTutPreview() {
  if (_tutPreview) return;
  const canvas = document.createElement('canvas');
  canvas.id = 'tut-shape-canvas';
  canvas.width = 72;
  canvas.height = 72;
  // Sized 72x72 via setSize() below, not read from clientWidth — so no layout dependency on
  // being visible/mounted. Kept off-screen (not display:none — that can starve WebGL context
  // creation in some browsers) until _tutShow(3) mounts + reveals it in #tut-hint.
  canvas.style.cssText = 'position:absolute;top:0;left:0;opacity:0;pointer-events:none;';
  document.body.appendChild(canvas);
  _tutPreviewCanvas = canvas;
  const pr = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  pr.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  pr.setSize(72, 72);
  const ps = new THREE.Scene();
  const pc = new THREE.PerspectiveCamera(42, 1, 0.1, 10);
  pc.position.set(0, 0.15, 2.2);
  pc.lookAt(0, 0, 0);
  // Same geometry + materials as the in-room piece
  const pm = new THREE.Mesh(floaterData[0].gem, makeGemMaterial(floaterData[0].color, floaterData[0].deep, 1.1, 1.5));
  const metal = makeBrassMaterial(1.2);
  pm.scale.setScalar(1.45);
  ps.add(pm);
  const ring = new THREE.Mesh(floaters[0].ring.geometry, metal);
  ring.scale.setScalar(1.35);
  ring.rotation.x = 1.1;
  ring.rotation.z = 0.4;
  ps.add(ring);
  _tutPreview = { renderer: pr, scene: ps, camera: pc, mesh: pm, ring };
  // Compile now, off-thread and while the canvas is still hidden; _tickTutPreview finishes the job.
  _tutPreview.warmer = createWarmer(pr, ps, pc);
  _tutPreview.warmer.warm([ps]);
}
function _tickTutPreview() {
  if (!_tutPreview) return;
  if (tutStage !== 3) { _tutPreview.warmer.tick(); return; }
  _tutPreview.warmer.flush();
  _tutPreview.mesh.rotation.y += 0.022;
  _tutPreview.mesh.rotation.x += 0.009;
  _tutPreview.ring.rotation.y += 0.015;
  _tutPreview.ring.rotation.z += 0.009;
  _tutPreview.renderer.render(_tutPreview.scene, _tutPreview.camera);
}

// Direct-link shortcut: ?goto=crate skips tutorial and teleports to the vinyl crate
const _PARAMS = new URLSearchParams(location.search);
if (_PARAMS.get('goto')) {                       // 'crate', or a mosque id (see mosques/door.js)
  _tutOverlay.style.opacity = '0';
  tutStage = 5;
  _tutGuideDot.classList.remove('visible');
  roomRevealed = true;
  _revealFloaters();            // direct link skips the welcome interaction, so reveal the room now
  if (_PARAMS.get('goto') === 'crate') {
    const _cf = floaterData[3];   // the vinyl crate's floater (see app/exhibits/vinyl-crate.js)
    player.position.set(_cf.pos[0], 0, _cf.pos[2] + 3);
    yaw = Math.PI;
  }
} else {
  setTimeout(() => _tutShow(0), 900);
}

// ══════════════════════════════════════════
//  WELCOME CARD (first room open)
// ══════════════════════════════════════════
const _welcomeOverlay = document.getElementById('welcome-overlay');
const _welcomeBody     = document.getElementById('welcome-body');
const _welcomeDismiss   = document.getElementById('welcome-dismiss');
let _welcomeOpen = false;

function _onWelcomeKey(e) {
  if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') _dismissWelcome();
}
function _onWelcomeTap() { _dismissWelcome(); }

function _dismissWelcome() {
  if (!_welcomeOpen) return;
  _welcomeOpen = false;
  // Re-arm the DPR governor's settle window (it was paused while the card was open) so it judges
  // fresh post-dismiss frames rather than the residual reveal burst.
  _warmupUntil = performance.now() + 700;
  _welcomeOverlay.classList.add('hidden');
  document.removeEventListener('keydown', _onWelcomeKey);
  renderer.domElement.removeEventListener('pointerdown', _onWelcomeTap);
  renderer.domElement.removeEventListener('touchend', _onWelcomeTap);
  _disposeWelcomeFloaters();
  // Absorb the dismissing Space/Esc/tap so the loop's interaction dispatch
  // doesn't read the same press as a re-open of the central floater.
  iCD = 0.5;
  // Idle time accrued while READING the card doesn't count as post-dismiss stillness — reset it
  // so any heavy card builds still queued wait a real idle beat instead of firing the instant
  // the visitor starts using the room again.
  _idleT = 0;
}

function showWelcomeCard() {
  const _divider = `<canvas id="welcome-floaters-canvas"></canvas>`;
  _welcomeBody.innerHTML = isMobile
    ? `<p>You're inside the Yaqeen digital exhibition, commissioned by Skin Deep: a quiet, explorable gallery.</p>
       <p><b>Swipe</b> across the screen to pan the camera and look around.</p>
       <p>Drift up to any glowing object or spotlight and <b>tap</b> it to open its exhibit.</p>
       ${_divider}
       <p>Inside, <b>swipe</b> to move between pieces and play any media.</p>
       <p><b>Tap away</b> or drift off to step back into the room.</p>`
    : `<p>You're inside the Yaqeen digital exhibition, commissioned by Skin Deep: a quiet, explorable gallery.</p>
       <p>Press the <b>← →</b> arrow keys to pan the camera and look around.</p>
       <p>Drift up to any glowing object or spotlight, then <b>click</b> it or press <b>Space</b> to open its exhibit.</p>
       ${_divider}
       <p>Inside, <b>read the on screen instructions</b> for how to view pieces and play any media.</p>
       <p>Press <b>Esc</b> or simply drift away to step back into the room.</p>`;
  _welcomeDismiss.textContent = isMobile ? 'Tap to begin' : 'Click or press Space to begin';
  _welcomeOverlay.classList.remove('hidden');
  _welcomeOpen = true;
  // Attach dismissal listeners after a beat so the same Space/tap that opened the card doesn't
  // immediately close it. The mini-floater divider's GL context is also built here, not on the
  // very next rAF: this same click that opens the card is the one that fires _revealFloaters()
  // (see the interaction dispatch in animate()), so a context creation one rAF later would stack
  // straight onto that reveal burst. Waiting ~400ms lets the card's fade-in and the reveal settle
  // first; the divider canvas renders blank for that window, which reads fine mid-fade. The canvas
  // already has its layout width by then regardless (it was set synchronously in the innerHTML
  // above), so _initWelcomeFloaters()'s clientWidth read is unaffected by the later timing.
  setTimeout(() => {
    if (!_welcomeOpen) return;
    _initWelcomeFloaters();
    document.addEventListener('keydown', _onWelcomeKey);
    renderer.domElement.addEventListener('pointerdown', _onWelcomeTap);
    renderer.domElement.addEventListener('touchend', _onWelcomeTap);
  }, 400);
}

// Mini live renders of the 9 floater geometries, laid out in a row as a divider strip
// inside the welcome card. Reuses the shared floaterData geometries (NOT disposed here) and
// builds its own disposable emissive materials/textures — mirrors _initTutPreview.
let _welcomeFloaters = null;
function _initWelcomeFloaters() {
  if (_welcomeFloaters) return;
  const canvas = document.getElementById('welcome-floaters-canvas');
  if (!canvas) return;
  const w = canvas.clientWidth || 280, h = 46;
  const pr = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  pr.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  pr.setSize(w, h, false); // CSS controls display size; only the drawing buffer is set
  const ps = new THREE.Scene();
  const aspect = w / h;
  const halfH = 0.62, halfW = halfH * aspect;
  const pc = new THREE.OrthographicCamera(-halfW, halfW, halfH, -halfH, 0.1, 10);
  pc.position.set(0, 0, 4);
  const n = floaterData.length;
  const spacing = (halfW * 2) / n;
  const targetR = spacing * 0.38;
  const meshes = [], mats = [];
  floaterData.forEach((fd, i) => {
    fd.gem.computeBoundingSphere();
    const r = (fd.gem.boundingSphere && fd.gem.boundingSphere.radius) || 0.3;
    const mat = makeGemMaterial(fd.color, fd.deep, 1.15, 1.6);
    const mesh = new THREE.Mesh(fd.gem, mat);
    mesh.scale.setScalar(targetR / r);
    mesh.position.x = -halfW + spacing * (i + 0.5);
    mesh.rotation.set(i * 0.7, i, 0); // varied start angles
    ps.add(mesh);
    meshes.push(mesh); mats.push(mat);
  });
  _welcomeFloaters = { renderer: pr, scene: ps, camera: pc, meshes, mats };
}
function _tickWelcomeFloaters() {
  if (!_welcomeFloaters || !_welcomeOpen) return;
  for (const m of _welcomeFloaters.meshes) { m.rotation.y += 0.012; m.rotation.x += 0.005; }
  _welcomeFloaters.renderer.render(_welcomeFloaters.scene, _welcomeFloaters.camera);
}
function _disposeWelcomeFloaters() {
  if (!_welcomeFloaters) return;
  // Geometries belong to floaterData / the main scene — never dispose them here.
  _welcomeFloaters.mats.forEach(m => { m.dispose(); });
  _welcomeFloaters.renderer.dispose();
  _welcomeFloaters = null;
}

// ══════════════════════════════════════════
//  PARTICLE TRAIL
// ══════════════════════════════════════════
const MAX_P = 90;
const pPos = new Float32Array(MAX_P*3);
const pBuf = new THREE.BufferGeometry();
pBuf.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
scene.add(new THREE.Points(pBuf, new THREE.PointsMaterial({ color:0xff9933, size:0.09, transparent:true, opacity:0.42, sizeAttenuation:true, depthWrite:false })));
const pData = Array.from({length:MAX_P}, () => ({x:0,y:0,z:0,life:0}));
let pIdx=0, spawnAcc=0, _pAny=false;

function spawnP(x,z) {
  const p = pData[pIdx++%MAX_P];
  p.x=x+(Math.random()-0.5)*0.3; p.y=0.05+Math.random()*0.18; p.z=z+(Math.random()-0.5)*0.3; p.life=1;
  _pAny=true;
}
function tickP(dt) {
  if (!_pAny) return; // nothing alive — skip the 90-iter loop + buffer upload while standing still
  let anyActive = false;
  for(let i=0;i<MAX_P;i++){
    const p=pData[i];
    if(p.life>0){anyActive=true;p.life-=dt*0.72;p.y+=dt*0.07;}
    pPos[i*3]=p.life>0?p.x:9999; pPos[i*3+1]=p.y; pPos[i*3+2]=p.z;
  }
  pBuf.attributes.position.needsUpdate=true; // ran this frame (decay or the final fade-out write)
  _pAny=anyActive;
}

// ══════════════════════════════════════════
//  LOOP
// ══════════════════════════════════════════
const clock = new THREE.Clock();
const SPEED=4.2, BOUND=15;
let eWas=false, escWas=false, iCD=0;
const near={ref:null,dist:Infinity};
const _fwd = new THREE.Vector3();
const _rgt = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _ndcCenter = new THREE.Vector2(0, 0);
const _panelWp = new THREE.Vector3();
const _focusFromPos = new THREE.Vector3();
const _focusToPos = new THREE.Vector3();
const _focusFromQuat = new THREE.Quaternion();
const _focusToQuat = new THREE.Quaternion();
const _focusLerpQuat = new THREE.Quaternion();
const _focusHelper = new THREE.Object3D();
const _focusBasis = new THREE.Matrix4();
const _camLookDir = new THREE.Vector3();
let _focusFromScale = 1;
let _focusToScale = 1;
const _slideCenterPos = new THREE.Vector3();
const _slideCenterQuat = new THREE.Quaternion();
const _slideToQuat = new THREE.Quaternion();
const _slideOff = new THREE.Vector3();
let _slideFromScale = 1;
let _slideToScale = 1;
const _exhibitRayMeshes = [];
// Shared scratch for per-frame world→screen projections (prompt + guide dot) — avoids
// allocating a Vector3 every frame.
const _projTmp = new THREE.Vector3();

function _syncCamera() {
  const camX = player.position.x - Math.sin(yaw) * 4.6;
  const camZ = player.position.z - Math.cos(yaw) * 4.6;
  camera.position.lerp(_camTarget.set(camX, player.position.y + 3.05, Math.min(camZ, WALL_AXIS - 0.3)), 0.1);
  camera.lookAt(player.position.x, player.position.y + 1.9, player.position.z);
  camera.updateMatrixWorld();
}

function _exhibitPanelAngle(i) {
  return exhibitAngle + i * (Math.PI * 2 / exhibitPanelN);
}

function _exhibitFocusScale(panelW, panelH) {
  const dist = EXHIBIT_FOCUS_CAM_DIST;
  const vFov = (camera.fov * Math.PI) / 180;
  const visibleH = 2 * dist * Math.tan(vFov / 2);
  const visibleW = visibleH * camera.aspect;
  return Math.min(
    (visibleW * EXHIBIT_FOCUS_FILL) / panelW,
    (visibleH * _focusVFill) / panelH
  );
}

// Carousel panels carry a gold frame plane FRAME_BORDER beyond the photo on every side
// (a child of the image mesh, so it scales with it — see _openExhibit). Fit the FRAMED
// size: fitting the bare photo let the frame overhang the fill margin by ~9% and clip
// at the viewport edge.
const _framed = (d) => d + FRAME_BORDER * 2;

function _computeExhibitFocusTarget(outPos, outQuat, panelW, panelH) {
  camera.getWorldDirection(_camLookDir);
  outPos.copy(camera.position).addScaledVector(_camLookDir, EXHIBIT_FOCUS_CAM_DIST);
  // Build a proper right-handed basis matching the camera's own axes so the panel
  // sits flush with the viewport. right × up = backward (det=+1); negating right
  // would flip the handedness to -1, breaking setFromRotationMatrix.
  _rgt.setFromMatrixColumn(camera.matrixWorld, 0);
  _fwd.setFromMatrixColumn(camera.matrixWorld, 1);
  _panelWp.copy(_camLookDir).negate();
  _focusBasis.makeBasis(_rgt, _fwd, _panelWp);
  outQuat.setFromRotationMatrix(_focusBasis);
  return _exhibitFocusScale(panelW, panelH);
}


function _applyExhibitFocusView(mesh) {
  mesh.position.copy(_focusToPos);
  mesh.quaternion.copy(_focusToQuat);
  mesh.scale.setScalar(_focusToScale);
  mesh.renderOrder = 200;
}

function _captureExhibitFocusFrom(mesh) {
  mesh.getWorldPosition(_focusFromPos);
  _focusFromQuat.copy(mesh.quaternion);
  _focusFromScale = mesh.scale.x;
}

function _refreshExhibitFocusTarget(mesh) {
  const geo = mesh.geometry.parameters;
  _focusToScale = _computeExhibitFocusTarget(_focusToPos, _focusToQuat, _framed(geo.width), _framed(geo.height));
}

function _applyExhibitPanelTransform(p, i, orbitAngle) {
  const a = orbitAngle + i * (Math.PI * 2 / exhibitPanelN);
  p.mesh.position.x = exhibitCX + Math.sin(a) * EXHIBIT_ORBIT_R;
  p.mesh.position.y = 2.0;
  p.mesh.position.z = exhibitCZ + Math.cos(a) * EXHIBIT_ORBIT_R;
  // Use rotation.set to explicitly zero X and Z axes so no residual tilt from
  // the focus slerp animation carries over into the orbit state.
  p.mesh.rotation.set(0, a + Math.PI, 0);
}

function _exhibitStep(dir) {
  if (!exhibitPlanes || exhibitPhase !== 'open' || exhibitFocusPhase || exhibitPanelN < 2) return;
  exhibitAngle += dir * (Math.PI * 2 / exhibitPanelN);
}

function _exhibitFocusStep(dir) {
  if (!exhibitPlanes || exhibitFocusPhase !== 'focused' || exhibitPanelN < 2) return;
  const toIdx = (exhibitFocusIdx + dir + exhibitPanelN) % exhibitPanelN;
  exhibitFocusSwitchTo = toIdx;
  exhibitFocusPhase = 'switching';
  exhibitFocusT = 0;
  exhibitAngle += dir * (Math.PI * 2 / exhibitPanelN);

  const fromMesh = exhibitPlanes[exhibitFocusIdx].mesh;
  const toMesh = exhibitPlanes[toIdx].mesh;
  _syncCamera();
  const fromGeo = fromMesh.geometry.parameters;
  _computeExhibitFocusTarget(_slideCenterPos, _slideCenterQuat, _framed(fromGeo.width), _framed(fromGeo.height));
  _slideFromScale = fromMesh.scale.x;
  const toGeo = toMesh.geometry.parameters;
  _slideToScale = _exhibitFocusScale(_framed(toGeo.width), _framed(toGeo.height));
  _slideToQuat.copy(_slideCenterQuat);
  _rgt.setFromMatrixColumn(camera.matrixWorld, 0);
  _slideOff.copy(_rgt).multiplyScalar(2.6 * dir);

  fromMesh.visible = true;
  toMesh.visible = true;
  fromMesh.renderOrder = 200;
  toMesh.renderOrder = 201;
  exhibitPlanes.forEach((p, i) => {
    if (i !== exhibitFocusIdx && i !== toIdx) p.mesh.visible = false;
  });
}

function _hideExhibitNav() {
  _elExhibitPrev?.classList.remove('visible');
  _elExhibitNext?.classList.remove('visible');
}

function _showExhibitFocusNav() {
  if (exhibitPanelN < 2) return;
  _elExhibitPrev?.classList.add('visible');
  _elExhibitNext?.classList.add('visible');
}

const _exhPanWrap  = document.getElementById('exh-pan-wrap');
const _exhPanGuide = document.getElementById('exh-pan-guide');
let _exhPanGuideOn = false;
let _exhPanGuideYaw0 = 0;
let _exhPanGuideTimer = null;
let _exhPanGuideAltTimer = null;

function _hideExhibitPanGuide() {
  clearTimeout(_exhPanGuideTimer);
  clearInterval(_exhPanGuideAltTimer);
  _exhPanGuideTimer = null;
  _exhPanGuideAltTimer = null;
  _exhPanWrap.classList.remove('visible');
  _exhPanGuideOn = false;
}

function _showExhibitPanGuide() {
  if (!isMobile || exhibitPanelN < 2 || exhibitFocusPhase) return;
  clearTimeout(_exhPanGuideTimer);
  clearInterval(_exhPanGuideAltTimer);
  const ball = _exhPanGuide.querySelector('.tut-gdot-ball');
  ball.classList.remove('swipe-left');
  void _exhPanWrap.offsetWidth;
  _exhPanWrap.classList.add('visible');
  _exhPanGuideOn = true;
  _exhPanGuideYaw0 = yaw;
  _exhPanGuideAltTimer = setInterval(() => {
    ball.classList.toggle('swipe-left');
    void _exhPanWrap.offsetWidth;
  }, 3500);
  _exhPanGuideTimer = setTimeout(_hideExhibitPanGuide, 12000);
}

function _showExhibitHint() {
  _showExhibitGuide();   // fuller dismissable guidance alongside the button pill
  _elFocusEscapeHint.innerHTML = isMobile
    ? `<span class="feh-label">tap to focus</span>`
    : `<span class="feh-key">spc</span><span class="feh-label">focus</span><span class="feh-key">esc</span><span class="feh-label">close</span>`;
  _elFocusEscapeHint.classList.remove('dim');
  _elFocusEscapeHint.classList.add('visible');
  clearTimeout(_focusEscapeTimer);
  _focusEscapeTimer = setTimeout(() => _elFocusEscapeHint.classList.add('dim'), 7000);
  if (exhibitPanelN >= 2) {
    _elExhibitPrev?.classList.add('visible');
    _elExhibitNext?.classList.add('visible');
    _showExhibitPanGuide();
  } else {
    _hideExhibitNav();
    _hideExhibitPanGuide();
  }
}

function _playerInExhibitOrbit() {
  const dx = player.position.x - exhibitCX;
  const dz = player.position.z - exhibitCZ;
  return dx * dx + dz * dz <= EXHIBIT_ORBIT_R2;
}

function _getAimedExhibitPanelIdx() {
  if (!exhibitPlanes || exhibitPhase !== 'open' || exhibitFocusPhase) return -1;
  if (!_playerInExhibitOrbit()) return -1;

  // Raycast first when a panel crosses the exact reticle. Indexed loop, no closures — this runs
  // every frame while a carousel is open.
  _exhibitRayMeshes.length = 0;
  for (let i = 0; i < exhibitPlanes.length; i++) {
    const p = exhibitPlanes[i];
    if (p.mesh.visible) _exhibitRayMeshes.push(p.mesh);
  }
  if (_exhibitRayMeshes.length) {
    _raycaster.setFromCamera(_ndcCenter, camera);
    const hits = _raycaster.intersectObjects(_exhibitRayMeshes, false);
    if (hits.length) return hits[0].object.userData.exhibitIdx;
  }

  // Inside the orbit: pick the visible panel nearest the screen centre
  const cx = window.innerWidth * 0.5;
  const cy = window.innerHeight * 0.5;
  let bestIdx = -1;
  let bestD2 = Infinity;
  for (let i = 0; i < exhibitPlanes.length; i++) {
    const p = exhibitPlanes[i];
    if (!p.mesh.visible) continue;
    p.mesh.getWorldPosition(_panelWp);
    _panelWp.project(camera);
    if (_panelWp.z > 1) continue;
    const sx = (_panelWp.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-_panelWp.y * 0.5 + 0.5) * window.innerHeight;
    const dx = sx - cx, dy = sy - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) { bestD2 = d2; bestIdx = i; }
  }
  return bestIdx;
}

function _startExhibitFocus(idx) {
  if (!exhibitPlanes || idx < 0 || exhibitFocusPhase) return;
  const p = exhibitPlanes[idx];
  exhibitFocusIdx = idx;
  exhibitFocusPhase = 'focusing';
  exhibitFocusSwitchTo = -1;
  exhibitFocusT = 0;
  _hideFocusEscapeHint();
  _hideExhibitNav();
  _hideExhibitPanGuide();
  _captureExhibitFocusFrom(p.mesh);
}

function _startExhibitUnfocus() {
  if (exhibitFocusPhase !== 'focused') return;
  _hideFocusEscapeHint();
  _hideExhibitNav();
  const p = exhibitPlanes[exhibitFocusIdx];
  _syncCamera();
  _refreshExhibitFocusTarget(p.mesh);
  _focusFromPos.copy(_focusToPos);
  _focusFromQuat.copy(_focusToQuat);
  _focusFromScale = _focusToScale;
  exhibitFocusPhase = 'unfocusing';
  exhibitFocusT = 0;
}

function _resetExhibitFocus() {
  _hideFocusEscapeHint();
  exhibitFocusIdx = -1;
  exhibitFocusPhase = null;
  exhibitFocusSwitchTo = -1;
  exhibitFocusT = 0;
  focusDimT = 0;
  if (exhibitPlanes) {
    exhibitPlanes.forEach(p => { p.mesh.renderOrder = 0; });
  }
}

function _setFloaterVisible(f, visible) {
  if (!f) return;
  f._hidden = !visible;
  f.mesh.visible = visible;
  f.aura.visible = visible;
  f.ring.visible = visible;
  f.fShadow.visible = visible;
  // Pooled floater lights need no per-object toggle: the _hidden flag (set above) excludes this
  // floater from the nearest-light pools, so its share of the pool goes dark on its own.
  if (f.beamCone) f.beamCone.visible = visible;
}

function _restoreExhibitFloater() {
  if (exhibitTriggerFloater) {
    _setFloaterVisible(exhibitTriggerFloater, true);
    exhibitTriggerFloater = null;
  }
}

// Open the room: reveal the exhibition floaters that started hidden (floaters 1+). Until now only
// the central welcome object (floater 0) was visible/interactable; they now fade in with the room
// light (the reveal-driven beam fade in the floater loop drives their cones up from opacity 0).
function _revealFloaters() {
  for (let i = 1; i < floaters.length; i++) _setFloaterVisible(floaters[i], true);
}

function _dismissExhibit() {
  if (!exhibitPhase || exhibitPhase === 'closing') return;
  if (exhibitFocusPhase) {
    _resetExhibitFocus();
    if (exhibitPlanes) exhibitPlanes.forEach(p => { p.mesh.visible = true; p.mesh.material.opacity = 1; });
  }
  exhibitPhase = 'closing';
  _hideExhibitNav();
  _hideFocusEscapeHint();
  _hideExhibitPanGuide();
  _restoreExhibitFloater();
}


function _leaveExhibitRadius() {
  if (!exhibitTriggerFloater || !activeExhibit) return;
  const fp = exhibitTriggerFloater.mesh.position;
  const ldx = player.position.x - fp.x;
  const ldz = player.position.z - fp.z;
  if (ldx * ldx + ldz * ldz <= EXHIBIT_LEAVE_R2) return;
  // Generic auto-close — the active exhibition supplies its own dismiss().
  activeExhibit.dismiss?.();
}

function _openExhibit(ex, px, pz, openYaw) {
  if (exhibitPhase) return;
  _resetExhibitFocus();
  _loadExhibitTexturesFor(ex); // safety: ensure this exhibit's textures exist if opened early
  // Remember the roaming DPR. The full-resolution boost is applied at FOCUS (where 1:1
  // pixels matter), not here — so the open spin-in doesn't pay a framebuffer realloc, and
  // the orbiting cards (in motion, at distance) render at the cheaper roaming DPR.
  _savedDPR = curDPR;
  exhibitOpen  = true;
  exhibitPhase = 'opening';
  exhibitT     = 0;
  exhibitPanelN = ex.textures.length + 1;
  exhibitAngle = openYaw - (exhibitPanelN - 1) * (Math.PI * 2 / exhibitPanelN);
  exhibitCX    = px;
  exhibitCZ    = pz;
  exhibitTriggerFloater = floaters[ex.floaterIdx];
  _setFloaterVisible(exhibitTriggerFloater, false);
  exhibitPlanes = Array.from({ length: exhibitPanelN }, (_, i) => {
    const a   = exhibitAngle + i * (Math.PI * 2 / exhibitPanelN);
    const tex = i < ex.textures.length ? ex.textures[i] : _ensureCardTex(ex);
    const { w: panelW, h: panelH } = _fitExhibitSize(_texAspect(tex));
    const geo = new THREE.PlaneGeometry(panelW, panelH);
    // toneMapped:false — skip the room's ACES Filmic curve + exposure boost so the
    // photo renders 1:1 with its source pixels (no highlight roll-off / desaturation).
    // Start invisible (opacity 0) + at the settle scale — the 'opening' tick fades them in.
    const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, toneMapped: false, transparent: true, opacity: 0 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.userData.exhibitIdx = i;
    mesh.position.set(px + Math.sin(a) * EXHIBIT_ORBIT_R, 2.0, pz + Math.cos(a) * EXHIBIT_ORBIT_R);
    mesh.rotation.y = a + Math.PI;
    mesh.scale.setScalar(EXHIBIT_OPEN_SCALE0);
    scene.add(mesh);

    // Frame: a slim mitred bronze edge FRAME_BORDER wide, standing proud of the picture
    const frameGeo = frameMoulding(panelW, panelH, FRAME_PROFILE);
    const frameMat = makeBrassMaterial(0.6, { transparent: true });
    frameMat.uniforms.opacity.value = 0;
    mesh.add(new THREE.Mesh(frameGeo, frameMat));

    // Its reflection in the floor. Shares geometry + materials, so fades come for free; drawn
    // before the floor even while fading (renderOrder), or the floor's depth would reject it.
    const refl = mesh.clone();
    refl.traverse(o => { o.renderOrder = -2; });
    _addMirror(mesh, refl);

    return { mesh, geo, mat, frameGeo, frameMat, refl };
  });
}

function _closeExhibit() {
  _resetExhibitFocus();
  _hideExhibitNav();
  _hideFocusEscapeHint();
  _hideExhibitPanGuide();
  if (exhibitPlanes) {
    exhibitPlanes.forEach(p => {
      scene.remove(p.mesh);
      mirror.remove(p.refl);
      _mirrorPairs.splice(_mirrorPairs.findIndex(m => m[1] === p.refl), 1);
      p.geo.dispose();
      p.mat.dispose();
      p.frameGeo.dispose();
      p.frameMat.dispose();
      // photo textures and frame texture are shared; don't dispose
    });
    exhibitPlanes = null;
  }
  // Restore the pre-exhibit resolution; the adaptive loop re-tunes from here
  curDPR = _savedDPR;
  _applyDPR();
  exhibitOpen  = false;
  exhibitPhase = null;
  exhibitT     = 0;
  _restoreExhibitFloater();
  iCD = 0.6;
}

// ══════════════════════════════════════════
//  VINYL CRATE
// ══════════════════════════════════════════









function _disposeCrateObject(obj) {
  obj.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach(m => m.dispose());
    }
  });
}











// Mobile frame-rate governor (caps to 60fps on high-refresh devices)
let _mobileAcc = 0;
const _MOBILE_TARGET = 1 / 60;
// Per-frame counter for the throttled minimap redraw
let _mmFrame   = 0;
// Cached per-frame DOM state — only touch the DOM when the value actually changes.
let _promptLastX = -1, _promptLastY = -1;
let _promptDoor = null;            // the door the prompt is currently written for
let _keySpaceActive = false;

// ── ADAPTIVE RESOLUTION SCALING ──
// Resolution is a last resort, not a dial: changing it reallocates the framebuffer, which is itself a
// dropped-frame burst. So the governor judges the MEDIAN of a window (one hitch can't trigger it),
// wants two slow windows in a row, jumps straight to a resolution that should fit, and remembers it.
// It climbs back only while the visitor is standing still.
let _lastFrameTs = performance.now();
const _GOV_N = 40;
const _govMs = new Float32Array(_GOV_N);
let _govI = 0, _govSlow = 0, _govFast = 0;
let _dprRetryAt = 0;
let _warmupUntil = 0;             // no judgement before this (boot, welcome card dismissal)
let _firstLoopFrame = true;
function _govern(ms, now) {
  _govMs[_govI++] = ms;
  if (_govI < _GOV_N) return;
  _govI = 0;
  const med = _govMs.sort()[_GOV_N >> 1];
  if (med > 20) {
    _govFast = 0;
    if (++_govSlow < 2 || curDPR <= MIN_DPR) return;
    _govSlow = 0;
    curDPR = _dprCeil = Math.max(MIN_DPR, Math.min(curDPR - 0.15, curDPR * Math.sqrt(15 / med)));
    _dprRetryAt = now + 60000;
    _applyDPR();
  } else {
    _govSlow = 0;
    if (curDPR >= MAX_DPR || now < _dprRetryAt || ++_govFast < 6 || _idleT < 1) return;
    _govFast = 0;
    curDPR = Math.min(MAX_DPR, curDPR + 0.25);
    _dprRetryAt = now + 20000;
    if (curDPR >= MAX_DPR) _dprCeil = MAX_DPR;
    _applyDPR();
  }
}
// Behind the splash: time real frames to the GPU's last pixel and pick a resolution that fits.
function _calibrateDPR() {
  const gl = renderer.getContext(), px = new Uint8Array(4);
  const done = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  renderer.render(scene, camera); done();                 // first draw uploads the geometry
  const t0 = performance.now();
  for (let i = 0; i < 4; i++) renderer.render(scene, camera);
  done();
  const ms = (performance.now() - t0) / 4;
  if (ms > 13 && curDPR > MIN_DPR) {
    curDPR = _dprCeil = Math.max(MIN_DPR, curDPR * Math.sqrt(11 / ms));
    _dprRetryAt = performance.now() + 30000;
    _applyDPR();
  }
}
// Re-applying the same pixel ratio + size still reallocates the WebGL drawing
// buffer in most browsers, which shows up as a one-frame hitch. Opening/closing
// an exhibit calls this every time, so skip the resize when nothing actually
// changed (the common case on machines already holding full DPR) to keep the
// spin-in animation smooth.
let _lastAppliedDPR = curDPR;
let _lastAppliedW = window.innerWidth;
let _lastAppliedH = window.innerHeight;
function _applyDPR(force) {
  const w = window.innerWidth, h = window.innerHeight;
  if (!force && curDPR === _lastAppliedDPR && w === _lastAppliedW && h === _lastAppliedH) return;
  _lastAppliedDPR = curDPR;
  _lastAppliedW = w;
  _lastAppliedH = h;
  // One call = one reallocation; setPixelRatio() + setSize() would each resize the canvas.
  renderer.setDrawingBufferSize(w, h, curDPR);
  renderer.domElement.style.width = w + 'px';
  renderer.domElement.style.height = h + 'px';
}

// (tutorial handles initial guidance)

// Cached DOM references — queried once instead of every frame
const _elKeySpace    = document.getElementById('key-space');
const _elPrompt      = document.getElementById('interact-prompt');
const _elToast       = document.getElementById('toast');
const _elIprLabel    = document.getElementById('ipr-label');
const _elIprIcon     = document.getElementById('ipr-icon');
const _elAimReticle  = document.getElementById('aim-reticle');
const _elUi               = document.getElementById('ui');
const _elMmWrap           = document.getElementById('minimap-wrap');
const _elFocusEscapeHint  = document.getElementById('focus-escape-hint');






const _elExhibitPrev = document.getElementById('exhibit-prev');
const _elExhibitNext = document.getElementById('exhibit-next');
let   _focusEscapeTimer = null;

function _showFocusEscapeHint() {
  _elFocusEscapeHint.innerHTML = isMobile
    ? `<span class="feh-label">tap to return</span>`
    : `<span class="feh-key">esc</span><span class="feh-label">back</span>`;
  _elFocusEscapeHint.classList.remove('dim');
  _elFocusEscapeHint.classList.add('visible');
  clearTimeout(_focusEscapeTimer);
  _focusEscapeTimer = setTimeout(() => _elFocusEscapeHint.classList.add('dim'), 6500);
}

function _showExhibitFocusHints() {
  _hideExhibitGuide();   // focused on one photo now — the orbit guidance no longer applies
  // Each chunk is wrapped in .feh-seg so mobile stacks whole segments as centred rows (desktop keeps
  // them inline, dot-separated — .feh-seg is display:contents there).
  const seg = inner => `<span class="feh-seg">${inner}</span>`;
  const sep = `<span class="feh-label feh-sep">&middot;</span>`;
  if (isMobile) {
    _elFocusEscapeHint.innerHTML = exhibitPanelN >= 2
      ? seg(`<span class="feh-label">tap sides to browse</span>`) + sep + seg(`<span class="feh-label">tap to return</span>`)
      : seg(`<span class="feh-label">tap to return</span>`);
  } else {
    const browse = exhibitPanelN >= 2
      ? seg(`<span style="display:inline-flex;gap:4px"><span class="feh-key">&larr;</span><span class="feh-key">&rarr;</span></span><span class="feh-label">browse</span>`) + sep
      : '';
    _elFocusEscapeHint.innerHTML = browse + seg(`<span class="feh-key">esc</span><span class="feh-label">back</span>`);
  }
  _elFocusEscapeHint.classList.remove('dim');
  _elFocusEscapeHint.classList.add('visible');
  clearTimeout(_focusEscapeTimer);
  _focusEscapeTimer = setTimeout(() => _elFocusEscapeHint.classList.add('dim'), 7000);
  _showExhibitFocusNav();
}

function _hideFocusEscapeHint() {
  clearTimeout(_focusEscapeTimer);
  _elFocusEscapeHint.classList.remove('visible', 'dim');
  _hideExhibitGuide();   // the guide card is part of the same guidance — tear it down together
}

// ── Dismissable photo-carousel guidance card ─────────────────────────────────
// Fuller "what is this / how to use it" copy shown ALONGSIDE the open-state button pill,
// reminding the visitor they can pan around the orbiting photos and focus one to step
// through the set like a slideshow. Stays until closed (one-time per session).
const _elExhibitGuide      = document.getElementById('exhibit-guide');
const _elExhibitGuideBody  = document.getElementById('exhibit-guide-body');
const _elExhibitGuideClose = document.getElementById('exhibit-guide-close');
let _exhibitGuideDismissed = false;

function _showExhibitGuide() {
  if (!_elExhibitGuide || _exhibitGuideDismissed) return;
  const multi = exhibitPanelN >= 2;
  if (_elExhibitGuideBody) {
    if (isMobile) {
      _elExhibitGuideBody.innerHTML =
        `These photos orbit around you. <b>Drag to look around</b> them, then <b>tap a photo</b> to focus it` +
        (multi ? ` and swipe through the rest like a slideshow.` : `.`) +
        ` Tap away to close.`;
    } else {
      _elExhibitGuideBody.innerHTML =
        `These photos orbit around you. Turn to look around them, then <b>click a photo</b> (or press <span class="feh-key">spc</span>) to focus it` +
        (multi ? ` and step through the rest like a slideshow with <span class="feh-key">&larr;</span><span class="feh-key">&rarr;</span>.` : `.`) +
        ` <span class="feh-key">esc</span> closes.`;
    }
  }
  _elExhibitGuide.classList.add('visible');
}

function _hideExhibitGuide() {
  if (_elExhibitGuide) _elExhibitGuide.classList.remove('visible');
}

// Closing the card dismisses it for the session; the button pill stays put.
if (_elExhibitGuideClose) _elExhibitGuideClose.addEventListener('click', () => {
  _exhibitGuideDismissed = true;
  _hideExhibitGuide();
});


const _exhibitNavFire = (dir, e) => {
  e.preventDefault();
  e.stopPropagation();
  _hideExhibitPanGuide();
  if (exhibitFocusPhase === 'focused') _exhibitFocusStep(dir);
  else if (exhibitPhase === 'open' && !exhibitFocusPhase) _exhibitStep(dir);
};
if (_elExhibitPrev) {
  _elExhibitPrev.addEventListener('click', e => _exhibitNavFire(-1, e));
  _elExhibitPrev.addEventListener('touchstart', e => _exhibitNavFire(-1, e), { passive: false });
  _elExhibitPrev.addEventListener('touchmove', e => { e.stopPropagation(); }, { passive: false });
}
if (_elExhibitNext) {
  _elExhibitNext.addEventListener('click', e => _exhibitNavFire(1, e));
  _elExhibitNext.addEventListener('touchstart', e => _exhibitNavFire(1, e), { passive: false });
  _elExhibitNext.addEventListener('touchmove', e => { e.stopPropagation(); }, { passive: false });
}

// ── Carousel info-card links ──
// An info card's @handle is drawn into the card canvas with a UV hotspot recorded on its
// texture (tex.userData.hotspots = [{ u0,v0,u1,v1, url }], built by the exhibit module via
// core.cardTextHotspot). While that card is held in focus, a click (desktop) or tap (mobile)
// that raycasts onto a hotspot opens that profile in a new tab. Only the focused panel is
// tested, and only the card carries hotspots — photos return null and behave as before.
const _linkRay = new THREE.Raycaster();
const _linkNdc = new THREE.Vector2();
function _exhibitHotspotAtClient(clientX, clientY) {
  if (exhibitFocusPhase !== 'focused' || !exhibitPlanes) return null;
  const p = exhibitPlanes[exhibitFocusIdx];
  const hs = p && p.mat.map && p.mat.map.userData && p.mat.map.userData.hotspots;
  if (!hs || !hs.length) return null;
  _linkNdc.x = (clientX / window.innerWidth) * 2 - 1;
  _linkNdc.y = -(clientY / window.innerHeight) * 2 + 1;
  _linkRay.setFromCamera(_linkNdc, camera);
  const hit = _linkRay.intersectObject(p.mesh, false)[0];
  if (!hit || !hit.uv) return null;
  const u = hit.uv.x, v = hit.uv.y;
  for (const h of hs) if (u >= h.u0 && u <= h.u1 && v >= h.v0 && v <= h.v1) return h;
  return null;
}
// Open the profile in a NEW TAB. window.open('_blank') always spawns a separate browsing
// context — it can never replace this frame (the experience runs inside an <iframe> on the
// Skin Deep site, so an in-place navigation would blank the app). If a popup blocker stops
// it, it simply no-ops rather than navigating away. noopener keeps the new tab detached.
// Returns true if a link was hit (so the caller can swallow the gesture).
function _tryOpenExhibitLink(clientX, clientY) {
  const h = _exhibitHotspotAtClient(clientX, clientY);
  if (!h) return false;
  window.open(h.url, '_blank', 'noopener,noreferrer');
  return true;
}
// Shared content for the circular FOCUS prompt (photo panels + crate discs). Desktop mirrors the
// proximity prompt — a click glyph with "click to focus / or press space", so clicking the aimed
// panel/disc focuses it just like Space (see the click handler). Mobile keeps the tap-target circle.
// Set once when the prompt becomes visible (callers guard on the visibility transition).
function _renderFocusPrompt() {
  if (isMobile) {
    _elIprLabel.textContent = 'tap to focus';
    _elIprIcon.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="rgba(255,210,120,0.95)" stroke-width="1.5" width="28" height="28"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2" fill="rgba(255,180,60,0.35)"/></svg>`;
  } else {
    _elIprLabel.innerHTML = `<span>click to focus</span><span class="ipr-alt">or press <kbd>space</kbd></span>`;
    _elIprIcon.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="rgba(255,220,140,0.95)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" width="26" height="26"><path d="M14 4.1 12 6"/><path d="m5.1 8-2.9-.8"/><path d="m6 12-1.9 2"/><path d="M7.2 2.2 8 5.1"/><path d="M9.037 9.69a.498.498 0 0 1 .653-.653l11 4.5a.5.5 0 0 1-.074.949l-4.349 1.041a1 1 0 0 0-.74.739l-1.04 4.35a.5.5 0 0 1-.95.074z"/></svg>`;
  }
}
// Desktop helper: is an interact/focus prompt on screen right now? When it is, a click acts as a
// Space press — opening the nearby object, or focusing the aimed panel/disc. (The prompt is only
// shown when one of those is valid; the loop / the active exhibition then arbitrates, honouring iCD.)
function _promptClickArmed() {
  return _elPrompt.classList.contains('visible');
}
if (renderer && renderer.domElement && !isMobile) {
  renderer.domElement.addEventListener('click', e => {
    if (activeWorld) return;
    // A focused exhibit card: a click may open a link hotspot — handle it and stop.
    if (exhibitFocusPhase === 'focused') { _tryOpenExhibitLink(e.clientX, e.clientY); return; }
    // Dual interaction: while any interact/focus prompt is up, a click behaves like Space. Mirrors
    // the mobile tap — synthesise a brief KeyE so the generic dispatch (open / revisit / focus the
    // aimed panel-or-disc) runs and honours the interaction cooldown (iCD).
    if (_promptClickArmed()) {
      keys['KeyE'] = true;
      setTimeout(() => { keys['KeyE'] = false; }, 120);
    }
  });
  // Cursor affordance — a pointer over a live exhibit-card link, or whenever an interact/focus
  // prompt is showing (so the click-to-interact / click-to-focus affordance reads).
  renderer.domElement.addEventListener('pointermove', e => {
    if (activeWorld) return;
    let want = '';
    if (exhibitFocusPhase === 'focused') want = _exhibitHotspotAtClient(e.clientX, e.clientY) ? 'pointer' : '';
    else if (_promptClickArmed()) want = 'pointer';
    if (renderer.domElement.style.cursor !== want) renderer.domElement.style.cursor = want;
  });
}

// ══════════════════════════════════════════
//  EXHIBITION REGISTRY
// ══════════════════════════════════════════
// Each exhibition (photo carousel, vinyl crate, CRT TV) registers a definition so
// the core loop/dispatch drive it generically — no hard-coded names in animate().
// Adding a new exhibition = register one more def (and, once split out, one file).
//
// A def is { id, floater (index), open(px,pz,yaw), isActive() } and may add an
// optional update(dt,t,eDown,escDown) hook (populated as each exhibition is moved
// into its own module). `activeExhibit` is the single open-arbitration reference.
// ── Doors and worlds ── a door leads out of the hall into a world of its own (app/mosques/door.js).
// While a world is active it owns the frame; the hall is simply not updated or drawn.
//   door:  { x, z (wall plane, +Z wall), half, label, enter(), approach() }      world: { frame(dt, t) }
const _doors = [];
let activeWorld = null, _nearDoor = null, _passage = null, _hallDPR = null;
function registerDoor(d) { _doors.push(d); }
function setWorld(w, back) {
  activeWorld = w;
  for (const k in keys) keys[k] = false;
  _warmupUntil = performance.now() + 1500; _govI = _govSlow = _govFast = 0;
  if (w) { _hallDPR = [curDPR, _dprCeil]; return; }
  if (_hallDPR) { [curDPR, _dprCeil] = _hallDPR; _hallDPR = null; _applyDPR(); }   // the hall's own resolution
  if (back) { player.position.set(back.x, 0, back.z); yaw = back.yaw; iCD = 0.6; camera.position.set(back.x - Math.sin(yaw) * 4.6, 3.05, Math.min(back.z - Math.cos(yaw) * 4.6, WALL_AXIS - 0.3)); }
}

const _exhibitDefs = [];
const _exhibitByFloaterRef = new Map();   // floater object -> def
let activeExhibit = null;
function registerExhibit(def) {
  const fl = floaters[def.floater];
  if (!fl) { console.warn('registerExhibit: no floater at index', def.floater); return; }
  if (_exhibitByFloaterRef.has(fl)) console.warn('registerExhibit: floater already claimed:', def.floater);
  def._floater = fl;
  _exhibitDefs.push(def);
  _exhibitByFloaterRef.set(fl, def);
}

// ── SEEN-EXHIBIT TRACKING ──
// Which exhibitions the visitor has OPENED, so the HUD can show overall progress
// (n / total under the minimap), recede visited floaters on the minimap, label an
// approach as a "revisit", and toast once the last one is found. Persisted to
// localStorage under a versioned key so the state survives reloads / return visits;
// any storage failure (private mode, partitioned third-party storage in the iframe)
// degrades silently to session-only.
const _SEEN_KEY = 'sd_seen_exhibits_v1';
const _seenExhibits = new Set();
try {
  const raw = localStorage.getItem(_SEEN_KEY);
  if (raw) for (const id of JSON.parse(raw)) _seenExhibits.add(id);
} catch (e) {}

const _elMmProgress = document.getElementById('minimap-progress');
let _mmSeenDirty = false;        // force a minimap redraw when seen-state changes while standing still
let _completionPending = false;  // fire the "all seen" toast once the last exhibit closes

const _isExhibitSeen = (def) => !!def && _seenExhibits.has(def.id);

// Count only ids that map to a still-registered exhibit, so a stale stored id (a renamed
// exhibit) can never push the tally past the real total (no "9 / 8").
function _seenCount() {
  let n = 0;
  for (const d of _exhibitDefs) if (_seenExhibits.has(d.id)) n++;
  return n;
}

function _updateProgressLabel() {
  if (!_elMmProgress) return;
  const total = _exhibitDefs.length, seen = _seenCount();
  _elMmProgress.textContent = total ? `${seen} / ${total}` : '';
  _elMmProgress.classList.toggle('complete', total > 0 && seen >= total);
}

function _markExhibitSeen(def) {
  if (!def || _seenExhibits.has(def.id)) return;
  _seenExhibits.add(def.id);
  if (def._floater) def._floater._seen = true;  // drives the floating seen-halo in the loop
  try { localStorage.setItem(_SEEN_KEY, JSON.stringify([..._seenExhibits])); } catch (e) {}
  _mmSeenDirty = true;
  _updateProgressLabel();
  // Defer the completion toast to dismissal (see the animate() close hook) so it never
  // surfaces over the exhibit that's still on screen.
  if (_exhibitDefs.length && _seenCount() >= _exhibitDefs.length) _completionPending = true;
}

// ── Register the still-inline exhibitions (photo carousel + vinyl crate) ──
// Photo-carousel exhibitions register from their own data files (js/exhibits/
// alim-photographer.js, masjid-uncles.js, …) by calling registerPhotoExhibit().
// The vinyl crate and CRT TV register from their own modules too. Adding a photo
// exhibit = a new data file + one import in js/main.js; nothing here changes.
export function registerPhotoExhibit(spec) {
  // spec: { id, floater, paths: [...], cardTex, cardAspect? }
  // cardTex is a FACTORY function — its texture is built lazily via _ensureCardTex()
  // so the heavy supersampled canvas stays off the import path. The card aspect is
  // fixed (512/384) and stored on the spec so panel layout never waits on the build.
  spec._cardFactory = (typeof spec.cardTex === 'function') ? spec.cardTex : null;
  spec.cardTex = null;
  spec.floaterIdx = spec.floater;
  spec.textures = [];
  spec._loaded = false;
  _photoSpecs.push(spec);
  // Link the floater to its spec so the loop can proximity-preload this exhibit's photos as
  // the player approaches (floaters are built at module-eval, before exhibits register).
  if (floaters[spec.floater]) floaters[spec.floater]._photoSpec = spec;
  registerExhibit({
    id: spec.id,
    floater: spec.floater,
    open: (px, pz, yaw) => _openExhibit(spec, px, pz, yaw),
    isActive: () => !!exhibitPhase,
    dismiss: () => _dismissExhibit(),
  });
}

// ══════════════════════════════════════════
//  CORE API — the surface exhibition modules import
// ══════════════════════════════════════════
// A single object that exhibition modules (js/exhibits/*.js) destructure from.
// Exposes shared scene/runtime, helpers, constants, and lifecycle services so an
// exhibition file references only `core` + its own private state. Per-frame
// transient state (dt, t, input edges, cooldown) is delivered via the ctx passed
// to each def.update(ctx) instead.
const core = {
  THREE, scene, camera, renderer, player, isMobile, MAX_ANISO, MAX_DPR,
  floaters,
  // shared positioning / timing
  CRATE_DIST, OPEN_DUR: CRATE_OPEN_DUR, CLOSE_DUR: CRATE_CLOSE_DUR, EXHIBIT_DPR,
  // registry
  registerExhibit, registerDoor, setWorld, getWorld: () => activeWorld, addMirror: _addMirror, joystick: _joy,
  // geometry helper — BoxGeometry with softened edges
  parts,
  // texture / scheduling helpers
  initTex: _initTex,
  cardTextHotspot: _cardTextHotspot,
  instagramLink: _instagramLink,
  websiteLink: _websiteLink,
  drawInstagramGlyph: _drawInstagramGlyph,
  drawGlobeGlyph: _drawGlobeGlyph,
  buildInfoCardPortrait: _buildInfoCardPortrait,
  scheduleIdle: _scheduleIdle, registerPrebuild, sculpt, loadPhotoTex: _loadPhotoTex,
  // Compile + upload a detached model ahead of its first showing (see world/warm.js).
  warm: (roots, opts) => _warmer.warm(roots, opts),
  showToast,
  // floater + exhibition lifecycle services
  setFloaterVisible: _setFloaterVisible,
  restoreFloater: _restoreExhibitFloater,
  setTriggerFloater(fl) { exhibitTriggerFloater = fl; },
  disposeObject3D: _disposeCrateObject,
  // resolution boost while an exhibition is on screen
  beginExhibitDPR() { _savedDPR = curDPR; curDPR = Math.min(EXHIBIT_DPR, _dprCeil); _applyDPR(); },
  endExhibitDPR()   { curDPR = _savedDPR; _applyDPR(); },
  // shared interaction cooldown + HUD
  setCD(v) { iCD = v; },
  getCD()  { return iCD; },
  hidePrompt() { _elPrompt.classList.remove('visible'); },
  renderFocusPrompt: _renderFocusPrompt,
  // shared focus-mode services (carousel + crate disc focus)
  computeFocusTarget: _computeExhibitFocusTarget,
  syncCamera: _syncCamera,
  showFocusEscapeHint: _showFocusEscapeHint,
  hideFocusEscapeHint: _hideFocusEscapeHint,
  // raw input + texture loader + shared HUD element refs (for exhibition reticles)
  keys,
  // Read-only runtime peeks. Nothing in the app needs these — they exist so an external
  // driver (js/tour.js, the scripted walkthrough) can steer with the same information a
  // visitor has on screen, without any module reaching into core's private state.
  getYaw: () => yaw,
  getActiveExhibit: () => activeExhibit,
  texLoader: _texLoader,
  elAimReticle: _elAimReticle, elPrompt: _elPrompt, elIprLabel: _elIprLabel, elIprIcon: _elIprIcon,
  elMmWrap: _elMmWrap, elUi: _elUi, jZone: _jZone,
};

// Reused per-frame context handed to the active exhibition's update(ctx).
const _exhibitCtx = { dt: 0, t: 0, eEdge: false, escEdge: false, iCD: 0, setCD: (v) => { iCD = v; } };

export { core, registerExhibit };

// ── BOOT WARM-UP ── compiles everything in the scene plus the photo-panel material, which has no
// mesh until the first gallery opens. The warmer keeps the programs alive between openings.
const _warmer = createWarmer(renderer, scene, camera);
function _bootWarm() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 1;
  // Matches _openExhibit's `mat` (map / side / toneMapped all change the compiled program).
  const photo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(cv), side: THREE.DoubleSide, toneMapped: false, transparent: true }));
  _warmer.warm([scene, photo], { draw: false });
  parts.warmStudio(renderer, _warmer);
}

// Called by js/main.js after every exhibition module has registered itself.
export function start() {
  // Seed the progress counter now that every exhibition has registered (at module-eval it was
  // empty), so it shows the right "n / total" the moment the minimap fades in.
  _updateProgressLabel();
  // Reflect any localStorage-restored seen-state onto the floaters so their halos appear.
  for (const d of _exhibitDefs) if (_seenExhibits.has(d.id) && d._floater) d._floater._seen = true;
  // A ~1s splash (loading bar) veils the cold-start entirely: the one-time shader compile, the
  // first GPU-warmed frames, and the camera's settle. Behind it the loop runs normally; when the
  // splash fades we snap the camera to a clean wide pose so the follow-cam glide plays a smooth
  // "settle onto the orb" intro AFTER the splash — rather than leaking the jittery swoop the
  // camera does from its default (0,0,0) origin during those first uneven-dt frames.
  const _elSplash = document.getElementById('splash');
  let _revealed = false;
  const _reveal = () => {
    if (_revealed) return;
    _revealed = true;
    // Reset to a wide pose along the current view axis (works for the tutorial spawn and the
    // ?goto debug spawn alike). _syncCamera then lerps from here onto the orb — the intro glide.
    const camX = player.position.x - Math.sin(yaw) * 7.5;
    const camZ = player.position.z - Math.cos(yaw) * 7.5;
    camera.position.set(camX, 6.0, camZ);
    if (_elSplash) {
      _elSplash.classList.add('hidden');
      setTimeout(() => _elSplash.remove(), 500); // after the 0.45s opacity fade
    }
  };
  // Everything slow happens here, while the splash is up anyway (1–2 s): compile the
  // room, then build as many of the bespoke models as fit. Each stage yields a frame so the splash
  // keeps painting; whatever doesn't fit drains later from animate().
  const _spent = () => performance.now() - _bootT0;
  const _nextFrame = () => new Promise(r => requestAnimationFrame(r));
  (async () => {
    await _nextFrame(); await _nextFrame();
    _bootWarm();
    _initTutPreview();                                       // its own GL context, so it can overlap
    // The canvas-drawing steps run while the driver compiles; the first one to need the renderer waits.
    const _tut = _tutPreview.warmer;
    let _slice = performance.now(), _more = true;
    while (_spent() < 3000 && (_more || _warmQueue.length || _warmer.pending() || _tut.pending())) {
      if (_warmer.unlinked()) _warmer.tick();                // get the driver's threads busy first
      else if (_tut.unlinked()) _tut.tick();
      else if (!_runWarm() && !(_more = _more && _runPrebuildStep())) { _warmer.tick(); _tut.tick(); }
      if (performance.now() - _slice > 24 || (!_more && !_warmQueue.length && !_warmer.busy() && !_tut.busy())) { await _nextFrame(); _slice = performance.now(); }
    }
    _warmer.flush();
    _calibrateDPR();
    animate();
    // Lift the splash only once a few frames in a row have landed on time.
    for (let good = 0, last = performance.now(), end = last + 400; (good < 4 && last < end) || _spent() < 1050;) {
      await _nextFrame();
      const now = performance.now();
      good = now - last < 21 ? good + 1 : 0;
      last = now;
    }
    _reveal();
  })();
  // Safety: never let the splash stick even if the warm-up stalls.
  setTimeout(_reveal, 7000);
}

function animate() {
  requestAnimationFrame(animate);
  const rawDt = clock.getDelta();
  // On mobile: accumulate time and only update/render at ~60fps
  if (isMobile) {
    _mobileAcc += rawDt;
    // 0.9x tolerance, not a strict >= target: native refresh rates rarely divide evenly into 60,
    // and a strict threshold rounds DOWN to the next multiple of the target that fits, so 120Hz
    // (16.7ms steps) needs ~3 steps (~50ms, ~40fps) to clear a 16.7ms target and 90Hz (~11.1ms
    // steps) needs 2 (~22ms, ~45fps) — both well under the 60fps this cap is supposed to allow.
    // A true 60Hz panel can also skip-stutter here: its own rawDt jitters a hair under/over target
    // frame to frame, and a strict >= drops the just-under frames. Loosening the gate to 90% of
    // target lets the "close enough" frame through on all three cases while still capping ~60fps
    // overall. Deliberately NOT a leaky/carry accumulator (considered + rejected: that risks
    // judder and a death-spiral under sustained load) — this only changes the comparison.
    if (_mobileAcc < _MOBILE_TARGET * 0.9) return;
  }
  const dt = Math.min(isMobile ? _mobileAcc : rawDt, 0.05);
  if (isMobile) _mobileAcc = 0;
  const t  = clock.elapsedTime;

  // Adaptive resolution: track the processed-frame interval and retune DPR periodically.
  const _nowTs = performance.now();
  if (_firstLoopFrame) {
    _firstLoopFrame = false;
    _lastFrameTs = _nowTs;
    _warmupUntil = _nowTs + 1500;   // let the frame rate settle before judging the device
  }
  const _frameMs = _nowTs - _lastFrameTs;
  _lastFrameTs = _nowTs;
  // Paused while an exhibit or the welcome card is open, and through the settle windows around them.
  if (_nowTs >= _warmupUntil && !exhibitPhase && !activeExhibit && !_welcomeOpen) _govern(_frameMs, _nowTs);
  else _govI = _govSlow = 0;

  if (activeWorld) { activeWorld.frame(dt, t); return; }

  _fwd.set(Math.sin(yaw), 0, Math.cos(yaw));
  _rgt.set(-Math.cos(yaw), 0, Math.sin(yaw));
  let moving = false;
  const _exhibitLocked = exhibitFocusPhase === 'focusing' || exhibitFocusPhase === 'focused' || exhibitFocusPhase === 'switching';
  // Generic: the active exhibition may freeze movement (e.g. while a disc/panel is
  // held in focus so it stays centred). The visitor otherwise roams freely.
  const _inputLocked = _exhibitLocked || !!activeExhibit?.locksMovement?.();

  // Arrow keys rotate camera — frozen while reading a focused panel / crate
  if (!_inputLocked) {
    if(keys['ArrowLeft'])  yaw += CAM_TURN * dt;
    if(keys['ArrowRight']) yaw -= CAM_TURN * dt;
  }

  // WASD moves
  if (!_inputLocked) {
    if(keys['KeyW']) { player.position.addScaledVector(_fwd, SPEED*dt); moving=true; }
    if(keys['KeyS']) { player.position.addScaledVector(_fwd,-SPEED*dt); moving=true; }
    if(keys['KeyA']) { player.position.addScaledVector(_rgt,-SPEED*dt); moving=true; }
    if(keys['KeyD']) { player.position.addScaledVector(_rgt, SPEED*dt); moving=true; }
  }

  // Virtual joystick movement
  if (!_inputLocked && _joy.active && (Math.abs(_joy.dx) > 8 || Math.abs(_joy.dy) > 8)) {
    player.position.addScaledVector(_rgt,  (_joy.dx / JR) * SPEED * dt);
    player.position.addScaledVector(_fwd, -(_joy.dy / JR) * SPEED * dt);
    moving = true;
  }

  // A revealed door opens a short passage through the +Z boundary; reaching the threshold walks you in
  _nearDoor = null;
  let _zMax = BOUND, _xMin = -BOUND, _xMax = BOUND;
  if (roomRevealed && !activeExhibit && !exhibitPhase && !_PARAMS.has('tour')) {
    let d = null, d2 = 130;                                        // only the nearest door counts: its neighbour is within range too
    for (let i = 0; i < _doors.length; i++) { const ex = player.position.x - _doors[i].x, ez = player.position.z - _doors[i].z, e2 = ex * ex + ez * ez; if (e2 < d2) { d2 = e2; d = _doors[i]; } }
    if (d) {
      d.approach();
      // You can only step into the passage through its opening; once inside, its sides stop you like a wall. Neither ever moves you.
      if (_passage === d && player.position.z > BOUND) { _xMin = d.x - d.half; _xMax = d.x + d.half; _zMax = d.z - 1.2; }
      else if (Math.abs(player.position.x - d.x) <= d.half) _zMax = d.z - 1.2;
      _passage = _zMax > BOUND && player.position.z > BOUND ? d : null;
      if (d2 < 49 && player.position.z - d.z > -7) _nearDoor = d;
    }
  }
  player.position.x = Math.max(_xMin, Math.min(_xMax, player.position.x));
  player.position.z = Math.max(-BOUND, Math.min(_zMax, player.position.z));
  if (_nearDoor && player.position.z > _nearDoor.z - 2.4 && iCD <= 0) _nearDoor.enter();
  player.position.y = 0;

  // Heavy warm-up idle gate: true stillness includes camera pan, not just movement — WASD/joystick
  // already fold into `moving` above, but arrow-key look and a mobile touch-look drag (tLookId set)
  // don't, so check them explicitly. _heavyCD counts down like iCD (dt-based, not wall-clock).
  if (moving || keys['ArrowLeft'] || keys['ArrowRight'] || _joy.active || tLookId !== -1) _idleT = 0;
  else _idleT += dt;
  if (_heavyCD > 0) _heavyCD -= dt;

  // Orb pulse
  const pulse = 1 + Math.sin(t*2.7)*0.06;
  orbMesh.scale.setScalar(pulse);

  // Room reveal — progress from 0 (dark) to 1 (fully lit) after first interaction
  if (roomRevealed && revealT < 1) revealT = Math.min(1, revealT + dt * 0.32);
  const _rSmooth = revealT * revealT * (3 - 2 * revealT); // smoothstep
  // Focus mode forces a full dim. An exhibit's dimsRoom() may instead return a number
  // in 0..1 to request a *partial* dim (e.g. a light-coloured device that only needs the
  // orb knocked back a bit, not the room blacked out); a bare truthy still means full.
  const _exhibitDim = activeExhibit?.dimsRoom?.();
  const _wantFocusDim = (exhibitFocusPhase === 'focusing' || exhibitFocusPhase === 'focused' || exhibitFocusPhase === 'switching') ? 1
                      : (typeof _exhibitDim === 'number' ? _exhibitDim : (_exhibitDim ? 1 : 0));
  focusDimT += (_wantFocusDim - focusDimT) * Math.min(1, dt * 5.5);
  const _roomLight = _rSmooth * (1 - focusDimT * 0.94);
  ambientLight.intensity    = _roomLight * 0.15;
  scene.fog.density         = FOG_BASE + focusDimT * 0.11;

  U.uTime.value   = t;
  U.uReveal.value = _roomLight;
  U.uWave.value   = roomRevealed ? revealT : 0;
  U.uFogD.value   = scene.fog.density;
  U.uOrbPos.value.set(player.position.x, 0.55, player.position.z);
  _hall.lampMat.opacity = _roomLight * 0.55;


  const _orbDim = 1 - focusDimT * 0.82;
  orbLight.intensity    = (12.0 + Math.sin(t*2.4)*1.2) * _orbDim;
  fillLight.intensity   = (0.45 + Math.sin(t*1.8+1)*0.06) * _orbDim;
  featherLight.intensity= (0.15 + Math.sin(t*1.3+2)*0.02) * _orbDim;

  U.uOrbI.value = _orbDim * (1 + Math.sin(t*2.4) * 0.06);
  _orbMirror.position.set(player.position.x, orbMesh.position.y, player.position.z);
  _orbMirror.scale.copy(orbMesh.scale);

  // Blob shadow follows orb
  blobShadow.position.x = player.position.x;
  blobShadow.position.z = player.position.z;
  blobShadow.material.opacity = 0.22 - Math.sin(t*2.7)*0.03;

  // Waypoint arrow — hovers above the orb during tutorial stage 3, pointing at the central welcome
  // object (floater 0) so the visitor knows where to head. Fades in while that step is active, out
  // once they arrive (tutStage advances), then frees itself.
  if (_wayArrow) {
    const _wayWant = tutStage === 3 ? 1 : 0;
    _wayOpacity += (_wayWant - _wayOpacity) * Math.min(1, dt * 6);
    if (_wayOpacity <= 0.002 && tutStage >= 4) {
      _disposeWayArrow();
    } else {
      const _wayVis = _wayOpacity > 0.002;
      _wayArrowGroup.visible = _wayVis;
      if (_wayVis) {
        const _wtx = floaters[0].mesh.position.x, _wtz = floaters[0].mesh.position.z;
        _wayArrowGroup.position.set(player.position.x, 1.32 + Math.sin(t * 2.2) * 0.06, player.position.z);
        _wayArrowGroup.rotation.y = Math.atan2(_wtx - player.position.x, _wtz - player.position.z);
        _wayArrowMat.emissiveIntensity = (0.7 + Math.sin(t * 3.4) * 0.2) * _wayOpacity;
        _wayArrowMat.opacity = _wayOpacity;
        _wayAuraMat.opacity = 0.12 * _wayOpacity;
      }
    }
  }

  // Dust motes — animated on the GPU (see moteMesh onBeforeCompile). No CPU loop / upload:
  // just advance time and feed the player position as uniforms.
  _moteUniforms.uTime.value   += dt * 0.04;
  _moteUniforms.uPlayerX.value = player.position.x;
  _moteUniforms.uPlayerZ.value = player.position.z;

  // Particle trail
  if(moving){ spawnAcc+=dt; if(spawnAcc>0.055){spawnP(player.position.x,player.position.z);spawnAcc=0;} }
  tickP(dt);

  // Tutorial step advancement
  if (tutStage === 2 && moving) _tutShow(3);

  // Floaters — one indexed pass: bob/spin/track, beam fade-in, proximity glow, nearest trigger,
  // and (mobile only) maintain the N nearest for the shared light pool.
  near.ref=null; near.dist=Infinity;
  for (let k = 0; k < _poolNearest.length; k++) _poolNearest[k] = null; // no-op on desktop (empty)
  for (let fi = 0; fi < floaters.length; fi++) {
    const f = floaters[fi];
    f.phase += dt;
    const floatY = Math.sin(f.phase*1.3)*0.14;
    f.mesh.position.y = f.baseY + floatY;
    f.mesh.rotation.x += f.rotSpeed;
    f.mesh.rotation.y += f.rotSpeed*1.4;

    // Aura tracks main mesh exactly
    f.aura.position.copy(f.mesh.position);
    f.aura.rotation.copy(f.mesh.rotation);

    // Orbit ring spins on its own tilted axes
    f.ring.position.copy(f.mesh.position);
    f.ring.rotation.y += f.rotSpeed * 0.75;
    f.ring.rotation.z += f.rotSpeed * 0.45;

    // Shadow disc: tracks X/Z, opacity deepens as floater descends
    f.fShadow.position.x = f.mesh.position.x;
    f.fShadow.position.z = f.mesh.position.z;
    f.fShadow.material.opacity = 0.4 - floatY * 0.8;
    // Seen-marker eye: hovers above visited exhibits so they're spottable from across the room.
    // Hidden until the piece is opened (f._seen) — and hidden again while ANY exhibition is open
    // (activeExhibit), so an eye never floats over the dimmed room behind an open exhibit.
    if (f._seen) {
      const h = f.seenHalo;
      if (activeExhibit) {
        h.visible = false;
      } else {
        f._haloFade = Math.min(1, (f._haloFade || 0) + dt * 1.6);
        h.visible = true;
        h.position.set(f.mesh.position.x, f.mesh.position.y + 0.85, f.mesh.position.z);
        const pulse = 0.6 + Math.sin(t * 1.6 + f.phase) * 0.18;
        h.material.opacity = f._haloFade * pulse * _rSmooth;
      }
    }

    // Light shaft + the pool it throws on the floor. The centre beam burns before the room is
    // revealed, then settles; the pool stays up (softer) under an exhibit opened at that station.
    const _beam = fi === 0 ? Math.max(0.45, 1 - _rSmooth * 0.55) * (1 - focusDimT) : _roomLight;
    f.beamCone.material.uniforms.uI.value = _beam * BEAM_CONE_I;
    U.uBeamI.value[fi] = fi !== 0 && f._hidden ? (roomRevealed ? _rSmooth * 0.9 : 0) : _beam;

    const dx=player.position.x-f.mesh.position.x, dz=player.position.z-f.mesh.position.z;
    const dist2=dx*dx+dz*dz;
    // Only sqrt when within influence radius (dist < 5 → dist2 < 25); saves 9 sqrts/frame when far
    const prox=dist2<25 ? Math.max(0,1-Math.sqrt(dist2)/5) : 0;
    const _lit = fi === 0 ? Math.max(0.7, _rSmooth) : _rSmooth;   // the centre piece is spotlit from the start
    f.mesh.material.uniforms.uVis.value  = _lit;
    f.mesh.material.uniforms.uGlow.value = 0.8 + prox * 1.1;
    f.metal.uniforms.uVis.value = _lit * (0.8 + prox * 0.4);
    f.aura.material.opacity = (0.07 + prox * 0.12) * _lit;
    f._lightI = (0.9 + prox * 2.2) * _rSmooth;  // consumed by the shared point-light pool (all platforms)
    f._dist2  = dist2;

    if(!f._hidden && dist2<near.dist){ near.dist=dist2; if(dist2<EXHIBIT_TRIGGER_R2)near.ref=f; }
    // Proximity preload: warm this exhibit's photos + card as the player approaches, so the
    // carousel is decoded by the time they open it (the _loaded guard makes this a no-op once done).
    // Gated on roomRevealed: the start position already sits inside an exhibit's preload radius
    // (masjid is ~3.5 units away), so without this the heavy card/frame canvas builds + GPU uploads
    // fire during the tutorial and stutter it. Exhibits can't be opened until the room is revealed
    // anyway, so warming them only once the tutorial ends loses nothing and keeps startup smooth.
    if (roomRevealed) {
      if (f._photoSpec && dist2 < EXHIBIT_PRELOAD_R2) {
        if (!f._photoSpec._loaded) _loadExhibitTexturesFor(f._photoSpec);
        // Promote this spec's queued info-card build to the front of _warmHeavy's drain (see
        // _drainWarmQueue) so a player walking straight at an exhibit still gets it pre-built
        // instead of paying the ~400ms synchronously at open. Guarded so it's a one-time flag
        // write, not a per-frame one, once the player is within range.
        else if (!f._photoSpec._cardUrgent) { f._photoSpec._cardUrgent = true; _promotePhotos(f._photoSpec.textures); }
      }
      // Generic one-shot preload hook any exhibit can attach to its floater (e.g. the CRT
      // pre-builds its model + textures on approach so its first open is hitch-free).
      if (f._preload && dist2 < EXHIBIT_PRELOAD_R2) { const fn = f._preload; f._preload = null; fn(); }
    }
    // Advance tutorial when player reaches the octahedron
    if (tutStage === 3 && f === floaters[0] && dist2 < 7.84) _tutShow(4);

    // Insertion into the fixed-size nearest list (ascending _dist2), no allocation. Feeds the
    // shared light pools below on every platform; hidden floaters are skipped so they stay dark.
    if (_poolNearest.length && !f._hidden) {
      for (let k = 0; k < _poolNearest.length; k++) {
        const cur = _poolNearest[k];
        if (cur === null || dist2 < cur._dist2) {
          for (let m = _poolNearest.length - 1; m > k; m--) _poolNearest[m] = _poolNearest[m-1];
          _poolNearest[k] = f;
          break;
        }
      }
    }
  }

  // Drive the shared light pools from the nearest floaters collected above (all platforms). The
  // point pool gives each nearby floater its proximity glow; the desktop spot pool adds the beam
  // floor-splash for the nearest few (floater 0 has no exhibit to light, so it's skipped).
  for (let i = 0; i < _poolLights.length; i++) {
    const pl = _poolLights[i];
    const f  = _poolNearest[i];
    if (f) { pl.position.copy(f.mesh.position); pl.color.setHex(f.color); pl.intensity = f._lightI; }
    else pl.intensity = 0;
  }
  for (let i = 0; i < _poolSpots.length; i++) {
    const sp = _poolSpots[i];
    const f  = _poolNearest[i];
    if (f && f !== floaters[0]) {
      sp.position.set(f.mesh.position.x, 13, f.mesh.position.z);
      sp.target.position.set(f.mesh.position.x, 0.5, f.mesh.position.z);
      sp.color.setHex(f.color);
      sp.intensity = _roomLight * 6.0;
    } else {
      sp.intensity = 0;
    }
  }

  // Auto-close exhibit/crate when player walks away from the trigger floater
  _leaveExhibitRadius();

  // Spread queued exhibit warm-up work across frames. Paused entirely while an exhibit is
  // opening/closing/open (its spin-in animation keeps the full frame budget), and while the
  // welcome card's reveal is still animating (revealT < 1) — that fade-in is its own load-in burst,
  // so judging idleness during it would be premature. Once the reveal settles, though, keep
  // draining even with the card still up: it's a static DOM overlay, so hitches behind it are
  // invisible, and visitors spend several seconds reading it — pre-draining the backlog there means
  // it doesn't all dump the instant they dismiss the card (which is what used to cause the
  // post-dismiss hitching: every queued unit, including the ~400ms info-card builds, firing on the
  // first few frames after dismissal). _drainWarmQueue gets the just-measured frame length so it
  // can back off on a frame that already ran long, and whether the card is open so it can waive the
  // heavy tier's idle requirement (but not its cooldown) while the visitor is just reading.
  if (!exhibitPhase && !activeExhibit && (!_welcomeOpen || revealT >= 1)) {
    _drainWarmQueue(isMobile ? dt : rawDt, _welcomeOpen);
  }

  // Interact (Space / E) and dismiss (Escape — desktop only)
  const eDown = keys['KeyE'] || keys['Space'];
  const escDown = !isMobile && keys['Escape'];

  // Camera — sync early so raycasts and screen projections match the rendered view
  _syncCamera();

  const exhibitAimable = exhibitPhase === 'open' && !exhibitFocusPhase;
  const exhibitAimedIdx = exhibitAimable ? _getAimedExhibitPanelIdx() : -1;
  let exhibitCanFocus = exhibitAimedIdx >= 0;

  // Proximity prompt — project above the near object (hidden while any exhibition is open)
  if (near.ref && tutStage >= 3 && iCD <= 0 && !exhibitOpen && !activeExhibit && !_elToast.classList.contains('visible')) {
    near.ref.mesh.getWorldPosition(_projTmp);
    _projTmp.y += 0.55; // offset just above object
    _projTmp.project(camera);
    const px = ( _projTmp.x * 0.5 + 0.5) * window.innerWidth;
    const py = (-_projTmp.y * 0.5 + 0.5) * window.innerHeight;
    if (Math.abs(px - _promptLastX) > 0.5 || Math.abs(py - _promptLastY) > 0.5) {
      _elPrompt.style.left = px + 'px';
      _elPrompt.style.top  = py + 'px';
      _promptLastX = px; _promptLastY = py;
    }
    if (!_elPrompt.classList.contains('visible') || _promptDoor) {
      _promptDoor = null; _elPrompt.classList.remove('door');
      const _seenHere = _isExhibitSeen(_exhibitByFloaterRef.get(near.ref));
      if (isMobile) {
        _elIprLabel.textContent = _seenHere ? 'tap to revisit' : 'tap';
        _elIprIcon.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="rgba(255,210,120,0.95)" stroke-width="1.5" width="28" height="28"><path d="M12 3v2M12 19v2M3 12H1M23 12h-2M18.36 5.64l-1.41 1.41M7.05 16.95l-1.41 1.41M18.36 18.36l-1.41-1.41M7.05 7.05L5.64 5.64"/><circle cx="12" cy="12" r="4" fill="rgba(255,180,60,0.15)"/></svg>`;
      } else {
        // Desktop dual interaction: clicking the object (or pressing Space) opens it. Spell both out
        // — the bare "spc" circle read as a clickable button, so testers clicked it expecting that —
        // and show a mouse-pointer-click glyph so the click affordance is unmistakable. The hint
        // lives INSIDE the label so any other prompt's textContent= overwrites it cleanly (no stale).
        _elIprLabel.innerHTML = `<span>${_seenHere ? 'click to revisit' : 'click to interact'}</span>`
          + `<span class="ipr-alt">or press <kbd>space</kbd></span>`;
        _elIprIcon.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="rgba(255,220,140,0.95)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" width="26" height="26"><path d="M14 4.1 12 6"/><path d="m5.1 8-2.9-.8"/><path d="m6 12-1.9 2"/><path d="M7.2 2.2 8 5.1"/><path d="M9.037 9.69a.498.498 0 0 1 .653-.653l11 4.5a.5.5 0 0 1-.074.949l-4.349 1.041a1 1 0 0 0-.74.739l-1.04 4.35a.5.5 0 0 1-.95.074z"/></svg>`;
      }
      _elPrompt.classList.add('visible');
    }
  } else if (_nearDoor && !near.ref && iCD <= 0 && !exhibitOpen && !activeExhibit && !_welcomeOpen) {
    _projTmp.set(_nearDoor.x, 2.1, _nearDoor.z).project(camera);
    const vis = _projTmp.z < 1 && Math.abs(_projTmp.x) < 0.95;
    _elPrompt.style.left = (_projTmp.x * 0.5 + 0.5) * window.innerWidth + 'px';
    _elPrompt.style.top  = (-_projTmp.y * 0.5 + 0.5) * window.innerHeight + 'px';
    _promptLastX = _promptLastY = -1;
    if (_promptDoor !== _nearDoor) {
      _promptDoor = _nearDoor;
      _elIprLabel.innerHTML = `<span>${_nearDoor.label}</span>` + (isMobile ? '<span class="ipr-alt">tap, or walk through</span>' : '<span class="ipr-alt">walk through, or press <kbd>space</kbd></span>');
      _elIprIcon.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="rgba(255,220,140,0.95)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" width="26" height="26"><path d="M5 21V11c0-4 4-5.5 7-8 3 2.5 7 4 7 8v10"/><path d="M3 21h18"/></svg>`;
    }
    _elPrompt.classList.toggle('visible', vis); _elPrompt.classList.add('door');
  } else {
    _elPrompt.classList.remove('visible');
  }

  // Exhibit focus prompt — projected above the aimed panel. No aim reticle: the focus
  // prompt alone does the job (the carousel never shows _elAimReticle).
  if (exhibitPhase === 'open' && !exhibitFocusPhase) {
    if (exhibitCanFocus) {
      const tp = exhibitPlanes[exhibitAimedIdx].mesh;
      tp.getWorldPosition(_panelWp);
      _panelWp.project(camera);
      const rx = (_panelWp.x * 0.5 + 0.5) * window.innerWidth;
      const ry = (-_panelWp.y * 0.5 + 0.5) * window.innerHeight;
      _elPrompt.style.left = rx + 'px';
      _elPrompt.style.top  = (ry - 36) + 'px';
      // Set content once on the show transition (position keeps updating every frame). Desktop now
      // reads "click to focus / or press space" with a click glyph — clicking the aimed panel focuses
      // it just like Space (see the click handler), matching the proximity prompt.
      if (!_elPrompt.classList.contains('visible')) {
        _renderFocusPrompt();
        _elPrompt.classList.add('visible');
      }
    } else {
      _elPrompt.classList.remove('visible');
    }
  }

  // ── EXHIBIT FOCUSED SLIDESHOW (arrows / WASD only while an image is in focus) ──
  if (exhibitFocusPhase === 'focused' && exhibitPanelN >= 2 && iCD <= 0) {
    const navL = keys['ArrowLeft'] || keys['KeyA'];
    const navR = keys['ArrowRight'] || keys['KeyD'];
    if (navL && !_exhibitNavLWas) { _exhibitFocusStep(-1); iCD = 0.28; }
    if (navR && !_exhibitNavRWas) { _exhibitFocusStep(1); iCD = 0.28; }
    _exhibitNavLWas = navL; _exhibitNavRWas = navR;
  } else {
    _exhibitNavLWas = false; _exhibitNavRWas = false;
  }

  // Desktop Escape — unfocus when zoomed in, otherwise dismiss (same as walking out of radius)
  if (escDown && !escWas && iCD <= 0) {
    if (exhibitFocusPhase === 'focused') {
      _startExhibitUnfocus();
      _elPrompt.classList.remove('visible');
      iCD = 0.35;
    } else if (exhibitPhase && exhibitPhase !== 'closing') {
      _dismissExhibit();
      _elPrompt.classList.remove('visible');
      iCD = 0.3;
    }
  // Mobile tap to dismiss when nothing is aimed (desktop uses Escape above)
  } else if (eDown && !eWas && isMobile && iCD <= 0 &&
    (exhibitPhase === 'open' && !exhibitFocusPhase && !exhibitCanFocus)
  ) {
    _dismissExhibit();
    _elPrompt.classList.remove('visible');
    iCD = 0.3;
  // Focus the panel under the reticle
  } else if (eDown && !eWas && exhibitCanFocus && iCD <= 0) {
    _startExhibitFocus(exhibitAimedIdx);
    _elPrompt.classList.remove('visible');
    iCD = 0.35;
  // Mobile tap to return from focused view (desktop Escape unfocuses above)
  } else if (eDown && !eWas && isMobile && exhibitFocusPhase === 'focused' && iCD <= 0) {
    _startExhibitUnfocus();
    _elPrompt.classList.remove('visible');
    iCD = 0.35;
  } else if (eDown && !eWas && _nearDoor && !near.ref && iCD <= 0) {
    _nearDoor.enter();
    iCD = 1.5;
  // Normal floater interaction — open via the registry (generic; no hard-coded names)
  } else if(eDown&&!eWas&&near.ref&&iCD<=0){
    const f=near.ref;
    const def = !activeExhibit ? _exhibitByFloaterRef.get(f) : null;
    if (def) {
      _warmer.flush();   // anything still compiling must be complete before it is drawn
      def.open(player.position.x, player.position.z, yaw);
      _warmer.flush();   // …including anything open() had to build on the spot
      activeExhibit = def;
      _markExhibitSeen(def);
      iCD = 0.5;
    } else if (!_exhibitByFloaterRef.has(f)) {
      if (f === floaters[0]) {
        showWelcomeCard();
        if (!roomRevealed) {
          roomRevealed = true;
          _revealFloaters();           // bring the rest of the room's pieces into view + reach
          _startExhibitPreloadDrain(); // trickle the gallery in; proximity prioritises the nearest
        }
      } else {
        showToast(f.message);
      }
      if (tutStage === 4) _tutDismiss();
      iCD=1.0;
      let b=0;
      const burst=()=>{b+=0.04;f.mesh.scale.setScalar(1+Math.sin(b*Math.PI)*0.7);if(b<1)requestAnimationFrame(burst);else f.mesh.scale.setScalar(1);};
      burst();
      for(let i=0;i<14;i++){
        const a=(i/14)*Math.PI*2, p=pData[pIdx++%MAX_P];
        p.x=f.mesh.position.x+Math.cos(a)*0.6; p.y=f.mesh.position.y; p.z=f.mesh.position.z+Math.sin(a)*0.6; p.life=1;
      }
    }
  }
  // Capture press edges before eWas/escWas update — the active exhibition's
  // update(ctx) reads these to handle its own focus/dismiss interactions.
  const eEdge = eDown && !eWas;
  const escEdge = escDown && !escWas;
  eWas=eDown;
  escWas=escDown;
  if(iCD>0)iCD-=dt;

  // Active exhibition per-frame hook. Clears the arbitration ref once it closes.
  if (activeExhibit) {
    _exhibitCtx.dt = dt; _exhibitCtx.t = t;
    _exhibitCtx.eEdge = eEdge; _exhibitCtx.escEdge = escEdge; _exhibitCtx.iCD = iCD;
    activeExhibit.update?.(_exhibitCtx);
    if (!activeExhibit.isActive()) activeExhibit = null;
  }
  // Once the last unseen exhibit has been opened and then closed, congratulate once.
  if (_completionPending && !activeExhibit) {
    _completionPending = false;
    showToast("✦ You've explored every exhibit ✦");
  }

  // Exhibition animation tick
  if (exhibitPhase) {
    const _exhibitFocusUIHidden = exhibitFocusPhase === 'focusing' || exhibitFocusPhase === 'focused' || exhibitFocusPhase === 'switching';
    _elMmWrap.classList.toggle('focus-hidden', _exhibitFocusUIHidden);
    _elUi?.classList.toggle('focus-hidden', _exhibitFocusUIHidden);
    _jZone.classList.toggle('focus-hidden', _exhibitFocusUIHidden);
    if (!exhibitFocusPhase) exhibitAngle += dt * EXHIBIT_ORBIT_SPD;

    if (exhibitFocusPhase === 'focusing') {
      const fp = exhibitPlanes[exhibitFocusIdx];
      _refreshExhibitFocusTarget(fp.mesh);
      exhibitFocusT = Math.min(1, exhibitFocusT + dt / EXHIBIT_FOCUS_DUR);
      const s = exhibitFocusT * exhibitFocusT * (3 - 2 * exhibitFocusT);
      fp.mesh.visible = true;
      fp.mesh.position.lerpVectors(_focusFromPos, _focusToPos, s);
      _focusLerpQuat.slerpQuaternions(_focusFromQuat, _focusToQuat, s);
      fp.mesh.quaternion.copy(_focusLerpQuat);
      fp.mesh.scale.setScalar(_focusFromScale + (_focusToScale - _focusFromScale) * s);
      fp.mesh.renderOrder = 200;
      fp.mesh.material.opacity = 1;
      fp.mesh.material.transparent = false;
      exhibitPlanes.forEach((p, i) => {
        if (i === exhibitFocusIdx) return;
        p.mesh.material.transparent = true;
        p.mesh.material.opacity = Math.max(0, 1 - s * 1.2);
        p.mesh.visible = p.mesh.material.opacity > 0.04;
      });
      if (exhibitFocusT >= 1) {
        exhibitFocusPhase = 'focused'; _showExhibitFocusHints();
        // Native resolution for the 1:1 reading view, set once the picture has come to rest: the
        // reallocation would otherwise land in the middle of the zoom.
        if (curDPR !== EXHIBIT_FOCUS_DPR) { curDPR = EXHIBIT_FOCUS_DPR; _applyDPR(); }
      }
    } else if (exhibitFocusPhase === 'switching') {
      const fromMesh = exhibitPlanes[exhibitFocusIdx].mesh;
      const toMesh = exhibitPlanes[exhibitFocusSwitchTo].mesh;
      exhibitFocusT = Math.min(1, exhibitFocusT + dt / EXHIBIT_FOCUS_SWITCH_DUR);
      const s = exhibitFocusT * exhibitFocusT * (3 - 2 * exhibitFocusT);

      fromMesh.position.copy(_slideCenterPos).addScaledVector(_slideOff, -s);
      fromMesh.quaternion.copy(_slideCenterQuat);
      fromMesh.scale.setScalar(_slideFromScale);
      fromMesh.visible = true;
      fromMesh.renderOrder = 200;

      toMesh.position.copy(_slideCenterPos).addScaledVector(_slideOff, 1 - s);
      toMesh.quaternion.copy(_slideToQuat);
      toMesh.scale.setScalar(_slideToScale);
      toMesh.visible = true;
      toMesh.renderOrder = 201;
      toMesh.material.opacity = 1;
      toMesh.material.transparent = false;

      if (exhibitFocusT >= 1) {
        exhibitFocusIdx = exhibitFocusSwitchTo;
        exhibitFocusPhase = 'focused';
        exhibitFocusSwitchTo = -1;
        exhibitFocusT = 0;
        _refreshExhibitFocusTarget(toMesh);
        _applyExhibitFocusView(toMesh);
        fromMesh.visible = false;
        exhibitPlanes.forEach((p, i) => {
          if (i !== exhibitFocusIdx) p.mesh.visible = false;
        });
        _showExhibitFocusHints();
      }
    } else if (exhibitFocusPhase === 'focused') {
      const fp = exhibitPlanes[exhibitFocusIdx];
      _refreshExhibitFocusTarget(fp.mesh);
      _applyExhibitFocusView(fp.mesh);
      fp.mesh.visible = true;
      fp.mesh.material.opacity = 1;
      fp.mesh.material.transparent = false;
      exhibitPlanes.forEach((p, i) => {
        if (i !== exhibitFocusIdx) p.mesh.visible = false;
      });
    } else if (exhibitFocusPhase === 'unfocusing') {
      const tp = exhibitPlanes[exhibitFocusIdx];
      exhibitFocusT = Math.min(1, exhibitFocusT + dt / EXHIBIT_FOCUS_DUR);
      const s = exhibitFocusT * exhibitFocusT * (3 - 2 * exhibitFocusT);
      const a = _exhibitPanelAngle(exhibitFocusIdx);
      _focusToPos.set(
        exhibitCX + Math.sin(a) * EXHIBIT_ORBIT_R,
        2.0,
        exhibitCZ + Math.cos(a) * EXHIBIT_ORBIT_R
      );
      _focusHelper.position.copy(_focusToPos);
      _focusHelper.rotation.set(0, a + Math.PI, 0);
      _focusToQuat.copy(_focusHelper.quaternion);
      tp.mesh.position.lerpVectors(_focusFromPos, _focusToPos, s);
      _focusLerpQuat.slerpQuaternions(_focusFromQuat, _focusToQuat, s);
      tp.mesh.quaternion.copy(_focusLerpQuat);
      tp.mesh.scale.setScalar(_focusFromScale + (1 - _focusFromScale) * s);
      tp.mesh.renderOrder = Math.round(200 * (1 - s));
      tp.mesh.visible = true;
      tp.mesh.material.transparent = false;
      tp.mesh.material.opacity = 1;
      exhibitPlanes.forEach((p, i) => {
        if (i === exhibitFocusIdx) return;
        p.mesh.material.transparent = true;
        p.mesh.material.opacity = Math.min(1, s * 1.15);
        p.mesh.visible = p.mesh.material.opacity > 0.04;
        _applyExhibitPanelTransform(p, i, exhibitAngle);
        p.mesh.scale.setScalar(0.05 + s * 0.95);
      });
      if (exhibitFocusT >= 1) {
        tp.mesh.renderOrder = 0;
        exhibitFocusIdx = -1;
        exhibitFocusPhase = null;
        exhibitFocusT = 0;
        // Back to the roaming DPR — the boost was only for the focused 1:1 view.
        if (curDPR !== _savedDPR) { curDPR = _savedDPR; _applyDPR(); }
        for (let i = 0; i < exhibitPlanes.length; i++) {
          const p = exhibitPlanes[i];
          p.mesh.material.transparent = false;
          p.mesh.material.opacity = 1;
          p.mesh.renderOrder = 0;
        }
        _showExhibitHint();
      }
    } else {
      // Steady orbit (runs every frame while browsing) — indexed loop, no closures. The
      // panels' transparent/opacity stay false/1 from creation + the unfocus restore, so
      // they're NOT rewritten each frame (which would otherwise force transparency re-sorts).
      for (let i = 0; i < exhibitPlanes.length; i++) {
        const p = exhibitPlanes[i];
        const a = _exhibitPanelAngle(i);
        p.mesh.position.x = exhibitCX + Math.sin(a) * EXHIBIT_ORBIT_R;
        p.mesh.position.y = 2.0;
        p.mesh.position.z = exhibitCZ + Math.cos(a) * EXHIBIT_ORBIT_R;
        // Explicitly zero X/Z so no residual tilt from focus slerp survives.
        p.mesh.rotation.set(0, a + Math.PI, 0);
        p.mesh.scale.setScalar(1);
        // Cull the cards that sit behind the camera (it trails the player by 4.6
        // units, just past the 4.5-unit orbit). Apply this during 'opening' too,
        // not only 'open', so the rear card never scales up through the camera as
        // the exhibit spins in — it simply stays hidden until the player turns.
        if (exhibitPhase === 'open' || exhibitPhase === 'opening') p.mesh.visible = Math.cos(a - yaw) > -0.6;
      }
    }

    if (exhibitPhase === 'opening') {
      exhibitT = Math.min(1, exhibitT + dt / EXHIBIT_OPEN_DUR);
      for (let i = 0; i < exhibitPlanes.length; i++) {
        const p = exhibitPlanes[i];
        const stagger = EXHIBIT_STAGGER[i] || EXHIBIT_STAGGER[EXHIBIT_STAGGER.length - 1];
        const elapsed = exhibitT * EXHIBIT_OPEN_DUR - stagger;
        const rem     = EXHIBIT_OPEN_DUR - stagger;
        const lt      = Math.max(0, Math.min(1, elapsed / rem));
        const s       = lt * lt * (3 - 2 * lt);
        p.mesh.scale.setScalar(EXHIBIT_OPEN_SCALE0 + s * (1 - EXHIBIT_OPEN_SCALE0));
        p.mat.opacity = s;       // fade the photo in
        p.frameMat.uniforms.opacity.value = s;  // and its frame
      }
      if (exhibitT >= 1) {
        exhibitPhase = 'open';
        // Restore the steady-orbit invariant: photo fully opaque & non-transparent (so the
        // orbit tick needn't touch it), frame fully shown.
        for (let i = 0; i < exhibitPlanes.length; i++) {
          exhibitPlanes[i].mat.transparent = false;
          exhibitPlanes[i].mat.opacity = 1;
          exhibitPlanes[i].frameMat.uniforms.opacity.value = 1;
        }
        _showExhibitHint();
      }
    } else if (exhibitPhase === 'closing') {
      exhibitT = Math.max(0, exhibitT - dt / EXHIBIT_CLOSE_DUR);
      const s = exhibitT * exhibitT * (3 - 2 * exhibitT); // 1 → 0
      for (let i = 0; i < exhibitPlanes.length; i++) {
        const p = exhibitPlanes[i];
        p.mesh.scale.setScalar(EXHIBIT_OPEN_SCALE0 + s * (1 - EXHIBIT_OPEN_SCALE0));
        p.mat.transparent = true; // fade the photo out to match the open
        p.mat.opacity = s;
        p.frameMat.uniforms.opacity.value = s;
      }
      if (exhibitT <= 0) _closeExhibit();
    }
  }

  const _wantKeyHint = !!(near.ref && !activeExhibit) || exhibitCanFocus || !!activeExhibit?.wantsHint?.();
  if (_wantKeyHint !== _keySpaceActive) { _elKeySpace.classList.toggle('active', _wantKeyHint); _keySpaceActive = _wantKeyHint; }

  _syncMirror();
  renderer.render(scene, camera);
  _tickTutPreview();
  _tickWelcomeFloaters();
  _mmFrame++;
  if (_mmFrame % (isMobile ? 3 : 2) === 0) drawMinimap();

  // Position guide dots at the orb's screen projection
  if ((tutStage <= 1 && _tutGuideDot.classList.contains('visible')) || _exhPanGuideOn) {
    orbMesh.getWorldPosition(_projTmp);
    _projTmp.project(camera);
    const sx = ( _projTmp.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-_projTmp.y * 0.5 + 0.5) * window.innerHeight;
    if (tutStage <= 1 && _tutGuideDot.classList.contains('visible')) {
      _tutGuideDot.style.left = (sx - 10) + 'px';
      _tutGuideDot.style.top  = (sy - 10) + 'px';
    }
    if (_exhPanGuideOn) {
      if (Math.abs(yaw - _exhPanGuideYaw0) > 0.12) _hideExhibitPanGuide();
      else {
        _exhPanWrap.style.left = sx + 'px';
        _exhPanWrap.style.top  = sy + 'px';
      }
    }
  }
}

window.addEventListener('resize', () => {
  camera.aspect=window.innerWidth/window.innerHeight;
  camera.updateProjectionMatrix();
  _updateFocusVFill();
  _applyDPR(true); // force: viewport genuinely changed, and keep the resize-skip cache in sync
});

// The render loop + idle preload are launched by start(), which js/main.js calls
// after all exhibition modules have registered themselves.

// ══════════════════════════════════════════
//  MINIMAP
// ══════════════════════════════════════════
const _mm     = document.getElementById('minimap');
const _mmCtx  = _mm.getContext('2d');
const _mmWrap = document.getElementById('minimap-wrap');
const MM_SIZE  = 120;  // canvas px
const MM_WORLD = 36;   // world units across the map
const MM_SCALE = MM_SIZE / MM_WORLD;
const MM_CX    = MM_SIZE / 2;
const MM_CY    = MM_SIZE / 2;
const MM_R     = MM_SIZE / 2 - 1;
const _MM_C     = WALL_DIAG * Math.SQRT2 - WALL_AXIS;
const _MM_WALLS = [[WALL_AXIS, _MM_C], [_MM_C, WALL_AXIS], [-_MM_C, WALL_AXIS], [-WALL_AXIS, _MM_C],
                   [-WALL_AXIS, -_MM_C], [-_MM_C, -WALL_AXIS], [_MM_C, -WALL_AXIS], [WALL_AXIS, -_MM_C]];

// Per-floater dot colours are constant — build the rgba strings once instead of
// allocating 18 template strings every redraw.
const _mmDotFill = floaterData.map(fd => `rgba(${(fd.color>>16)&0xff},${(fd.color>>8)&0xff},${fd.color&0xff},0.18)`);
const _mmDotCore = floaterData.map(fd => `rgba(${(fd.color>>16)&0xff},${(fd.color>>8)&0xff},${fd.color&0xff},0.9)`);
// Dimmer variants for VISITED exhibits — a ringed, recessed dot so unvisited pieces draw the eye.
const _mmDotSeenFill = floaterData.map(fd => `rgba(${(fd.color>>16)&0xff},${(fd.color>>8)&0xff},${fd.color&0xff},0.07)`);
const _mmDotSeenCore = floaterData.map(fd => `rgba(${(fd.color>>16)&0xff},${(fd.color>>8)&0xff},${fd.color&0xff},0.4)`);

// Pre-bake the player marker (triangle + glow) once, so the per-frame redraw avoids
// canvas shadowBlur — one of the most expensive 2d ops — and just drawImage's it.
const _mmMarker = document.createElement('canvas');
_mmMarker.width = _mmMarker.height = 32;
(() => {
  const c = _mmMarker.getContext('2d');
  c.translate(16, 16);
  c.beginPath(); c.moveTo(0, -7); c.lineTo(4, 4); c.lineTo(-4, 4); c.closePath();
  c.fillStyle = 'rgba(255,235,160,0.97)';
  c.shadowColor = 'rgba(255,180,60,0.9)'; c.shadowBlur = 7;
  c.fill();
})();

// Dirty-check state — the map only changes when the player moves or turns (floater bob is
// sub-pixel at this scale), so we skip the redraw entirely while stationary. Seeded to
// Infinity so the first post-reveal draw always runs (and makes the wrapper visible).
let _mmLastX = Infinity, _mmLastZ = Infinity, _mmLastYaw = Infinity;

function _mmPt(wx, wz) {
  return [ MM_CX + wx * MM_SCALE, MM_CY + wz * MM_SCALE ];
}

function drawMinimap() {
  if (!roomRevealed) return;
  if (!_mmWrap.classList.contains('visible')) _mmWrap.classList.add('visible');

  // Skip the whole redraw when the player hasn't moved or turned since last time — unless
  // seen-state just changed (a piece opened while standing still alters its marker in place).
  if (!_mmSeenDirty &&
      Math.abs(player.position.x - _mmLastX) < 1e-3 &&
      Math.abs(player.position.z - _mmLastZ) < 1e-3 &&
      Math.abs(yaw - _mmLastYaw) < 1e-3) return;
  _mmSeenDirty = false;
  _mmLastX = player.position.x; _mmLastZ = player.position.z; _mmLastYaw = yaw;

  const ctx = _mmCtx;
  ctx.clearRect(0, 0, MM_SIZE, MM_SIZE);
  ctx.save();

  // Circular clip
  ctx.beginPath();
  ctx.arc(MM_CX, MM_CY, MM_R, 0, Math.PI * 2);
  ctx.clip();

  // Background
  ctx.fillStyle = 'rgba(4,2,1,0.82)';
  ctx.fillRect(0, 0, MM_SIZE, MM_SIZE);

  // Rotate entire world around canvas centre by player yaw
  // so "forward" is always up, GTA-style
  ctx.save();
  ctx.translate(MM_CX, MM_CY);
  ctx.rotate(yaw - Math.PI);   // forward (+Z) maps to canvas-down, so offset by π to flip it up
  ctx.translate(-MM_CX, -MM_CY);

  // Helper: world pos → canvas pos, relative to player (player = canvas centre)
  const toMM = (wx, wz) => [
    MM_CX + (wx - player.position.x) * MM_SCALE,
    MM_CY + (wz - player.position.z) * MM_SCALE
  ];

  // Room boundary
  ctx.strokeStyle = 'rgba(255,200,100,0.12)';
  ctx.lineWidth = 1;
  ctx.beginPath();                                   // the octagonal hall
  for (let i = 0; i < 8; i++) { const p = _MM_WALLS[i]; ctx.lineTo(...toMM(p[0], p[1])); }
  ctx.closePath(); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,240,215,0.9)'; ctx.lineWidth = 2.5;      // doorways
  for (const d of _doors) { ctx.beginPath(); ctx.moveTo(...toMM(d.x - 1.7, d.z)); ctx.lineTo(...toMM(d.x + 1.7, d.z)); ctx.stroke(); }

  // Floater dots — colours precomputed once (see _mmDotFill/_mmDotCore)
  floaters.forEach((f, i) => {
    const [fx, fz] = toMM(f.mesh.position.x, f.mesh.position.z);
    if (_isExhibitSeen(_exhibitByFloaterRef.get(f))) {
      // Visited: recessed core inside a thin gold ring — reads as "done".
      ctx.beginPath();
      ctx.arc(fx, fz, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = _mmDotSeenFill[i];
      ctx.fill();
      ctx.beginPath();
      ctx.arc(fx, fz, 3.4, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,225,150,0.85)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(fx, fz, 1.5, 0, Math.PI * 2);
      ctx.fillStyle = _mmDotSeenCore[i];
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(fx, fz, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = _mmDotFill[i];
      ctx.fill();
      ctx.beginPath();
      ctx.arc(fx, fz, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = _mmDotCore[i];
      ctx.fill();
    }
  });

  ctx.restore(); // end world rotation

  // Player — pre-baked marker (triangle + glow) drawn at canvas centre
  ctx.drawImage(_mmMarker, MM_CX - 16, MM_CY - 16);

  ctx.restore(); // end clip

  // Outer border ring
  ctx.beginPath();
  ctx.arc(MM_CX, MM_CY, MM_R, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,200,100,0.28)';
  ctx.lineWidth = 1;
  ctx.stroke();
}