// ══════════════════════════════════════════
//  GUIDED TOUR — scripted autopilot walkthrough
// ══════════════════════════════════════════
// A hands-off, ~5 minute playthrough of the whole exhibition, for recording a
// voice-over walkthrough. Opt-in via ?tour=1 — the module is inert otherwise, so
// the live site is untouched.
//
// It drives the app the way a visitor does: every move is a SYNTHETIC KEY EVENT
// dispatched at the document (the same events a keyboard produces), so the real
// input path runs — on-screen key caps light up, the tutorial advances, prompts
// appear, cooldowns apply. Nothing here reaches into another module's internals;
// it reads only core.getYaw() / core.player / core.floaters / core.getActiveExhibit()
// and probes the two shared HUD elements for "is a prompt up".
//
// Walking is a closed-loop steer (turn toward the target, hold W until inside the
// stop radius) rather than a canned path, so it lands correctly whatever the frame
// rate — a dropped frame stretches the walk, it doesn't desync the script.
//
// Params:  ?tour=1        enable
//          &speed=1.3     compress/stretch every dwell (1 = nominal ~5 min)
//          &autostart=1   skip the start button (NOTE: browsers then block the video
//                         and audio embeds — without a real click the document has no
//                         user activation, so autoplay is refused)
import { core } from './core.js';

const _P = new URLSearchParams(location.search);
const TOUR_ON = ['1', 'true', 'yes', 'on'].includes((_P.get('tour') || '').toLowerCase());

if (TOUR_ON) _initTour();

function _initTour() {

// ══ TIMING ══
// Every dwell in the script is in seconds at speed=1. Tune here, not inline.
const SPEED = Math.max(0.2, Math.min(5, parseFloat(_P.get('speed')) || 1));
const T = {
  bootSettle:   1.8,   // after the splash lifts, before the first input
  lookBeat:     0.7,   // pause between the two tutorial look-sweeps
  welcomeRead: 15.0,   // the welcome card stays up this long
  roomSpin:     3.1,   // one full 360° of the revealed room (CAM_TURN 2.2 rad/s)
  approach:     1.0,   // settle on arrival before interacting
  openSettle:   3.4,   // exhibit open animation + a look at it
  photoRead:    4.6,   // info card / each photo held in focus
  photoSteps:      4,  // how many panels to step through after the card
  crateBrowse:  3.2,   // per record while flicking through the crate
  crateHold:    6.0,   // a sleeve held in focus
  crtWatch:     9.5,   // first channel
  crtWatch2:    7.5,   // after changing channel
  mpcSettle:    2.6,   // pad section in focus before the cursor moves
  mpcStep:      0.85,  // per pad-cursor move
  mpcClip:      9.0,   // the triggered clip plays
  backOut:      1.3,   // between the layered Escapes
  afterClose:   1.2,   // beat after an exhibit has fully closed
  finale:       4.0,   // hold on the finished room
};

// ══ INPUT SYNTHESIS ══
const KEYNAME = {
  KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', Space: ' ', KeyE: 'e',
  Escape: 'Escape', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight',
  ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown',
};
const _held = new Set();
function hold(code) {
  if (_held.has(code)) return;
  _held.add(code);
  document.dispatchEvent(new KeyboardEvent('keydown', { code, key: KEYNAME[code] || code, bubbles: true, cancelable: true }));
}
function release(code) {
  if (!_held.delete(code)) return;
  document.dispatchEvent(new KeyboardEvent('keyup', { code, key: KEYNAME[code] || code, bubbles: true, cancelable: true }));
}
function releaseAll() { for (const c of [..._held]) release(c); }

// ══ DRIVER LOOP ══
// One rAF of our own, and the clock the whole script runs on. Steering writes key
// state from here so it re-evaluates every frame against the live player position;
// the script just awaits the promise.
let _steer = null;
const _waits = [];
const wait = sec => new Promise(res => _waits.push({ left: sec, res }));
let _lastT = performance.now();
let _clock = 0;                                       // seconds of RUNNING time (see log())
(function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, (now - _lastT) / 1000);   // capped: a long stall is one slow frame, not a jump
  _lastT = now;
  _clock += dt;
  for (let i = _waits.length - 1; i >= 0; i--) {
    const w = _waits[i];
    if ((w.left -= dt) <= 0) { _waits.splice(i, 1); w.res(); }
  }
  if (_steer) _steer.step(dt);
})(_lastT);

// Dwells scale with SPEED, but never below MIN_BEAT — the app applies its own
// interaction cooldowns (iCD, 0.15–0.5s) after every press, and a dwell compressed
// under one of those silently swallows the NEXT press. Floored, a fast preview run
// stays a faithful rehearsal of the real one.
const MIN_BEAT = 0.48;
const scaled = s => Math.min(s, Math.max(s / SPEED, MIN_BEAT));

// EVERY dwell is measured on that FRAME CLOCK, never on
// setTimeout. The app only advances inside its own rAF, and a browser freezes rAF
// whenever the page is hidden or backgrounded — so a wall-clock script would march
// on through the freeze and fire presses into a stopped app (which reads exactly
// like a stuck tour). On the frame clock the script stalls with the app and resumes
// with it, so switching tabs mid-recording costs nothing but the pause.
const sleep = s => wait(scaled(s));
// A press is a real press — its hold is NOT scaled, or a fast run would produce
// presses too short for the app's own edge detection to see.
async function tap(code, holdS = 0.12) { hold(code); await wait(holdS); release(code); }

const TAU = Math.PI * 2;
const wrap = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
// core's forward vector is (sin yaw, cos yaw), so the bearing to a point is atan2(dx, dz).
const bearing = (tx, tz) => Math.atan2(tx - core.player.position.x, tz - core.player.position.z);
const distTo  = (tx, tz) => Math.hypot(tx - core.player.position.x, tz - core.player.position.z);

// Turn on the spot until the target is centred. The deadband is wider than one frame
// of turn (CAM_TURN 2.2 rad/s ≈ 0.037 rad @60fps) so it settles instead of hunting.
function face(tx, tz, tol = 0.055, timeout = 8) {
  return new Promise(resolve => {
    let el = 0;
    _steer = { step(dt) {
      el += dt;
      const err = wrap(bearing(tx, tz) - core.getYaw());
      if (Math.abs(err) < tol || el > timeout) { releaseAll(); _steer = null; resolve(); return; }
      if (err > 0) { release('ArrowRight'); hold('ArrowLeft'); }
      else         { release('ArrowLeft');  hold('ArrowRight'); }
    } };
  });
}

// Steer-and-walk. Keeps correcting heading while moving (the slight weave reads as a
// person walking, not a dolly), and only holds W while roughly pointed at the target.
// Resolves true on arrival, false if it stalls — the room has no obstacles, so a stall
// means something is holding movement and the caller should clear it and retry.
function walkTo(tx, tz, stopDist = 2.35, stallAfter = 4) {
  return new Promise(resolve => {
    let best = Infinity, stuck = 0;
    _steer = { step(dt) {
      const d = distTo(tx, tz);
      if (d <= stopDist) { releaseAll(); _steer = null; resolve(true); return; }
      if (d < best - 0.25) { best = d; stuck = 0; } else stuck += dt;
      if (stuck > stallAfter) { releaseAll(); _steer = null; resolve(false); return; }
      const err = wrap(bearing(tx, tz) - core.getYaw());
      if (err > 0.06)       { release('ArrowRight'); hold('ArrowLeft'); }
      else if (err < -0.06) { release('ArrowLeft');  hold('ArrowRight'); }
      else                  { release('ArrowLeft');  release('ArrowRight'); }
      if (Math.abs(err) < 0.6) hold('KeyW'); else release('KeyW');
    } };
  });
}

async function pan(dir, secs) {           // dir -1 = left, +1 = right
  const code = dir < 0 ? 'ArrowLeft' : 'ArrowRight';
  hold(code);
  await sleep(secs);
  release(code);
}

// Same frame clock as sleep(): a timeout here counts rendered frames, so a paused
// tab can never exhaust it while the app is unable to respond.
function waitFor(pred, timeout = 10) {
  return new Promise(resolve => {
    let left = timeout, last = performance.now();
    (function poll(now = last) {
      left -= Math.min(0.05, (now - last) / 1000);
      last = now;
      if (pred() || left <= 0) return resolve();
      requestAnimationFrame(poll);
    })();
  });
}

// ══ HUD PROBES ══
// The two shared elements the core drives. While an exhibit is open, #interact-prompt
// is only up when something focusable sits under the reticle — which is exactly the
// "can I press Space here" signal the script needs.
const elPrompt  = document.getElementById('interact-prompt');
const elWelcome = document.getElementById('welcome-overlay');
const promptUp  = () => !!elPrompt && elPrompt.classList.contains('visible');
const welcomeUp = () => !!elWelcome && !elWelcome.classList.contains('hidden');
const exhibitOn = () => !!core.getActiveExhibit();

// If nothing is aimed, nudge the view until something is — a carousel panel drifts
// past the reticle within a few degrees, so a short sweep always finds one.
async function aimAtSomething(tries = 6) {
  for (let i = 0; i < tries; i++) {
    if (promptUp()) return true;
    await pan(i % 2 ? -1 : 1, 0.22);
    await sleep(0.45);
  }
  return promptUp();
}

// The video exporter (export_tour.py) freezes this page's clock and steps it one frame
// per captured frame, which is what makes the export perfectly smooth. A YouTube or
// SoundCloud embed can't be stepped — it plays on wall-clock time in its own process —
// so while one is on screen the tour raises this flag and the exporter switches to
// real-time capture, keeping the clip at its true speed. Harmless in a normal run.
const liveMedia = on => { window.__tourLive = on; };

// ══ EXHIBIT ROUTINES ══
// One per interaction model. Each assumes the player is already standing at the piece
// and leaves the exhibit fully closed.

async function openPiece() {
  await sleep(T.approach);
  await tap('Space');
  await waitFor(exhibitOn, 6);
  log('opened', core.getActiveExhibit()?.id || 'NOTHING');
  await sleep(T.openSettle);
}

// Escape peels exactly one layer per press (clip → focus → the piece itself), and a
// press inside the cooldown is dropped. So back out by RESULT, not by count: keep
// tapping, with a gap wider than the longest cooldown, until the piece is really gone.
async function escapeUntil(done, tries = 6) {
  for (let i = 0; i < tries; i++) {
    if (done()) return true;
    await tap('Escape');
    await waitFor(done, 1.2);
  }
  return done();
}

async function closePiece() {
  if (!await escapeUntil(() => !exhibitOn())) log('WARN: piece would not close');
  await sleep(T.afterClose);
}

// Photo carousel: panels orbit the visitor, the info card sits dead ahead at open.
// Focus it, read it, then arrow through the photographs.
async function doPhoto() {
  await openPiece();
  if (await aimAtSomething()) {
    await tap('Space');                 // focus the panel under the reticle (the info card)
    await sleep(T.photoRead);
    for (let i = 0; i < T.photoSteps; i++) {
      await tap('ArrowRight');          // slideshow step
      await sleep(T.photoRead);
    }
    await tap('Escape');                // unfocus back to the orbit
    await sleep(T.backOut);
  }
  await closePiece();
}

// Vinyl crate: flick through the sleeves with up/down, then hold one disc in focus.
async function doCrate() {
  await openPiece();
  await tap('ArrowDown'); await sleep(T.crateBrowse);
  await tap('ArrowDown'); await sleep(T.crateBrowse);
  if (await aimAtSomething()) {
    await tap('Space');                 // lift the record into focus — its SoundCloud player comes up
    liveMedia(true);
    await sleep(T.crateHold);
    await tap('Escape');
    liveMedia(false);
    await sleep(T.backOut);
  }
  await closePiece();
}

// CRT: Space brings the video modal up, ← / → change channel, Escape backs out a layer.
async function doCrt() {
  await openPiece();
  await tap('Space');                   // watch
  liveMedia(true);
  await sleep(T.crtWatch);
  // Turn the dial LEFT, onto CH 09. CH 02 (one step right) renders YouTube's "This video
  // is unavailable" inside the player, even though YouTube reports it as embeddable.
  await tap('ArrowLeft');               // change channel
  await sleep(T.crtWatch2);
  await tap('Escape');                  // close the modal
  liveMedia(false);
  await sleep(T.backOut);
  await closePiece();
}

// MPC: Space lifts the pad section into focus, arrows move the cursor across the 4×4
// grid, Space triggers the cursored pad (which brings its clip up).
async function doMpc() {
  await openPiece();
  await tap('Space');                   // focus the pad section
  await sleep(T.mpcSettle);
  await tap('ArrowRight'); await sleep(T.mpcStep);
  await tap('ArrowDown');  await sleep(T.mpcStep);
  await tap('ArrowLeft');  await sleep(T.mpcStep);
  await tap('Space');                   // trigger the pad
  liveMedia(true);
  await sleep(T.mpcClip);
  await tap('Escape');                  // close the clip
  liveMedia(false);
  await sleep(T.backOut);
  await tap('Escape');                  // release focus
  await sleep(T.backOut);
  await closePiece();
}

// ══ ROUTE ══
// An anticlockwise lap of the room, starting with the piece the visitor spawns facing.
// Floater indices match core's floaterData order (see CLAUDE.md).
const ROUTE = [
  { f: 2, go: doPhoto },   // (  0,-12) Masjid Uncles
  { f: 1, go: doPhoto },   // (-11,-11) Alim, Photographer
  { f: 8, go: doPhoto },   // (-12,  0) Jummah Aesthetics
  { f: 7, go: doPhoto },   // (-11, 11) Outsaeda
  { f: 6, go: doCrt   },   // (  0, 12) CRT TV
  { f: 5, go: doMpc   },   // ( 11, 11) MPC 2000
  { f: 4, go: doPhoto },   // ( 12,  0) Babaji's Britain
  { f: 3, go: doCrate },   // ( 11,-11) Vinyl crate
];

// ══ THE WALKTHROUGH ══
// Each beat logs as it starts, so a run can be followed (and timed) from the console
// without instrumenting the app itself.
// Timestamps come off the frame clock, so they measure the tour's own timeline —
// a paused tab adds nothing, and the final number is the length of the recording.
let _startClock = 0;
const log = (...a) => console.log(`[tour ${(_clock - _startClock).toFixed(1)}s]`, ...a);

async function run() {
  _startClock = _clock;
  log('start');

  // ── Intro: the tutorial's own look / move steps, played as a slow look-around ──
  await sleep(T.bootSettle);
  await pan(1, 0.55);                     // look right  (clears tutorial stage 0)
  await sleep(T.lookBeat);
  await pan(-1, 1.1);                     // sweep back through centre to the left (stage 1)
  await sleep(T.lookBeat);
  await pan(1, 0.55);                     // and back to centre (stage 2 waits on movement)

  // ── Walk to the lit object in the middle and interact: welcome card + room reveal ──
  await walkTo(0, 0, 2.4);
  log('at centre', core.player.position.x.toFixed(2), core.player.position.z.toFixed(2));
  await sleep(T.approach);
  await tap('Space');
  await waitFor(welcomeUp, 6);
  log('welcome card', welcomeUp());
  await sleep(T.welcomeRead);
  await tap('Space');                     // dismiss the card
  await waitFor(() => !welcomeUp(), 6);
  await sleep(1.4);

  // ── One slow turn on the spot to take in the room now that it's lit ──
  await pan(-1, T.roomSpin);
  await sleep(1.2);

  // ── The lap ──
  for (const stop of ROUTE) {
    const p = core.floaters[stop.f].mesh.position;
    log('walking to floater', stop.f);
    // Nothing should still be open here, but an exhibit that refused to close would
    // lock movement and strand the walk — so insist on a clean room first.
    await escapeUntil(() => !exhibitOn(), 3);
    if (!await walkTo(p.x, p.z, 2.35)) {       // stalled: clear whatever held us, try once more
      log('WARN: stalled walking to floater', stop.f, '— retrying');
      await escapeUntil(() => !exhibitOn(), 3);
      await walkTo(p.x, p.z, 2.35);
    }
    await face(p.x, p.z);
    await stop.go();
    log('done floater', stop.f);
  }

  // ── Back to the middle, one last look ──
  await walkTo(0, 0, 2.6);
  await pan(-1, T.roomSpin);
  await sleep(T.finale);
  releaseAll();
  log('finished');
}

// ══ START GATE ══
// The run begins on a real click INSIDE this document. That matters: the YouTube and
// SoundCloud embeds further in autoplay, and a browser only permits that once the
// document has user activation — which synthetic events never grant. ?autostart=1
// skips the gate and accepts silent/blocked embeds.
function _startOverlay() {
  const el = document.createElement('div');
  el.id = 'tour-start';
  el.innerHTML = `
    <style>
      #tour-start{position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;
        flex-direction:column;gap:22px;background:#05040a;color:#e8dfc8;cursor:pointer;
        font:400 14px/1.6 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;
        letter-spacing:.14em;text-transform:uppercase;transition:opacity .6s ease}
      #tour-start.out{opacity:0;pointer-events:none}
      #tour-start b{font-weight:400;font-size:11px;opacity:.45;letter-spacing:.3em}
      #tour-start button{appearance:none;background:transparent;color:#ffcc44;cursor:pointer;
        border:1px solid rgba(255,204,68,.45);border-radius:999px;padding:15px 40px;
        font:inherit;letter-spacing:.24em;transition:background .25s,border-color .25s}
      #tour-start button:hover{background:rgba(255,204,68,.09);border-color:rgba(255,204,68,.9)}
      #tour-start small{font-size:10px;opacity:.35;letter-spacing:.18em;text-transform:none}
    </style>
    <b>Digital Exhibition Faith</b>
    <button type="button">Start guided tour</button>
    <small>plays itself — about five minutes — then stops</small>`;
  document.body.appendChild(el);
  const go = () => {
    el.removeEventListener('click', go);
    el.classList.add('out');
    setTimeout(() => el.remove(), 700);
    run();
  };
  el.addEventListener('click', go);
}

if (['1', 'true', 'yes'].includes((_P.get('autostart') || '').toLowerCase())) run();
else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', _startOverlay);
else _startOverlay();

}
