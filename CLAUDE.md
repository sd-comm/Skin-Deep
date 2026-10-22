# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project overview

**Digital Exhibition Faith** is a browser-based 3D interactive WebGL experience for [Skin Deep magazine](https://skindeepmag.com). The visitor navigates a dimly lit liminal space as a glowing orb, discovering floating geometric exhibition pieces that trigger individual art pieces when interacted with.

The app is **buildless ES modules** — no bundler, no package manager, no compile step. The entire deployed site lives under **`public/`** (the Cloudflare Pages web root). `public/index.html` holds the markup + CSS and loads Three.js r128 (local `three.min.js`, global) then `app/main.js` as `<script type="module">`. Each exhibition lives in its **own file** under `app/exhibits/` so multiple people (or agents) can work on different exhibitions without touching the same file. (The module graph lives in `app/`, **not** `js/` — it was moved there to dodge a Cloudflare zone Cache Rule that pinned everything under `/js/` to a 4h browser cache, which shadowed deploys.) The browser loads the modules directly over HTTP; deployment is still static files, no build.

## Running locally

```
python -m http.server 8080 --directory public
```

Then open `http://localhost:8080/`.

> Must be served over HTTP — not `file://` — because textures and modules load as separate files.

## Deployment

Push to `main` → Cloudflare Pages auto-deploys via `.github/workflows/deploy.yml` (`pages deploy public`). No build step. The `public/` directory is the web root; everything outside it (this file, `optimize_textures.py`, the `.png` source textures) is dev-only and not deployed. The experience is embedded as an `<iframe>` on the Skin Deep site.

## Architecture

### File layout

```
public/                          — Cloudflare Pages web root (the deployed site)
  index.html       — markup + CSS; loads local three.min.js then app/main.js (module)
  tour.html        — recording stage: runs index.html?tour=1 in a 16:9 HD iframe (see below)
  three.min.js     — Three.js r128
  _headers         — Cloudflare cache rules (HTML+JS revalidate; webp cached a day)
  app/             — module graph (was js/; moved to dodge a /js/* zone Cache Rule)
    main.js        — manifest: imports the core + each exhibition module, then core.start()
    tour.js        — scripted autopilot walkthrough; inert unless ?tour=1 (see below)
    core.js        — shared runtime: scene, player, lights, floaters, dust, input, tutorial,
                     minimap, the animation loop, the exhibition REGISTRY, and the carousel engine
    exhibits/      — one file per exhibition (alim-photographer, masjid-uncles, vinyl-crate,
                     crt-tv, babajis-britain, jummah-aesthetics, mpc-2000, outsaeda):
      alim-photographer.js   — floater 1, photo carousel (data + info card)
      masjid-uncles.js       — floater 2, photo carousel (data + info card)
      vinyl-crate.js         — floater 3, bespoke (records, disc-focus, SoundCloud embed)
      crt-tv.js              — floater 6, bespoke (retro TV)
  images/          — exhibition photo assets (per-exhibit subfolders)
  orb_tex.webp     — Player orb texture
  tile.webp        — Floor and wall tile texture

(dev-only, NOT deployed: optimize_textures.py, orb_tex.png / tile.png source textures)
```

### Exhibition module system

`core.js` owns everything that is **not** specific to one exhibition and exposes it as a single
exported `core` object plus `registerExhibit` / `registerPhotoExhibit`. An exhibition module
imports `core`, manages its **own** private state, and registers itself — the core loop and
input dispatch drive every exhibition generically (no exhibition is named in `core.js`).

**The registry / lifecycle contract** (`core.registerExhibit(def)`): the core tracks one
`activeExhibit` for arbitration. A def is:

```js
registerExhibit({
  id, floater,                 // unique id + floater index it attaches to
  open(px, pz, yaw),           // begin opening; core sets activeExhibit
  isActive(),                  // truthy while any phase != null
  dismiss(),                   // begin closing (Escape / walk-away / mobile tap)
  update(ctx),                 // per-frame while active. ctx = { dt, t, eEdge, escEdge, iCD, setCD }
  locksMovement?(), dimsRoom?(), wantsHint?(),   // optional generic hooks the core loop reads
})
```

`core` exposes: `THREE, scene, camera, renderer, player, isMobile, floaters`, timing/positioning
(`CRATE_DIST, OPEN_DUR, CLOSE_DUR`), services (`setFloaterVisible, restoreFloater, setTriggerFloater,
disposeObject3D, beginExhibitDPR/endExhibitDPR, setCD, hidePrompt, computeFocusTarget, syncCamera,
showFocusEscapeHint/hideFocusEscapeHint, initTex, scheduleIdle, showToast`), input (`keys`), and
shared HUD element refs (`elPrompt, elAimReticle, elIprLabel, elIprIcon, elMmWrap, elUi, jZone`).

**To ADD an exhibition:** create `app/exhibits/<name>.js`, `import { core } from '../core.js'`,
build/cache its model + textures, and `core.registerExhibit({...})`. Then add ONE import line to
`app/main.js`. Nothing in `core.js` or other exhibition files changes. Two bespoke pieces (crate,
crt) are full self-contained modules; **photo carousels share an engine** — a new photo exhibit is
just a data file calling `registerPhotoExhibit({ id, floater, paths, cardTex })`.

### Internal structure of `core.js`

Logical sections separated by `// ══ SECTION NAME ══` headers:

1. **PROCEDURAL TEXTURES** — `makeOrbTexture()` loads `orb_tex.png`; `makeFloaterTex(type)` generates emissive maps for 8 floater types; `makeExhibitFrameTex` + the carousel texture helpers (shared engine).

2. **SCENE** — scene, renderer (ACES Filmic on desktop; off on mobile), fog, floor/walls/ceiling.

3. **PLAYER / ORB** — player group with orb mesh + 3 nested point lights + blob shadow.

4. **DUST MOTES** — 3 000 / 600 `BufferGeometry` particles. **Throttled to every 2nd frame.**

5. **FLOATERS** — 9 geometric objects (mesh, aura shell, orbit ring, shadow, light). Proximity drives emissive glow; `near.ref` is the floater within interact radius. Floaters with no registered exhibition just show a toast.

6. **INPUT** — WASD + arrows + `Space`/`E` (desktop); joystick + tap (mobile). Touch-look delegates focus-swipe to the active exhibition.

7. **TOAST / TUTORIAL / PARTICLE TRAIL / MINIMAP** — UI systems (5-stage tutorial, 120px GTA-style minimap, etc.).

8. **EXHIBITION REGISTRY** — `registerExhibit`, `registerPhotoExhibit`, `activeExhibit`, the `core` object, exports, `start()`.

9. **LOOP** — `requestAnimationFrame` loop (mobile 60 fps cap): movement, boundary clamp, orb pulse, room reveal, floater bob/proximity, generic interaction dispatch (`activeExhibit.open/dismiss/update`), then `activeExhibit?.update(ctx)`.

The carousel ENGINE (photo orbit, focus slideshow, frame textures) lives in `core.js` as shared
machinery; the bespoke crate/crt logic lives entirely in their own modules.

### Guided tour (voice-over recording)

`app/tour.js` plays a hands-off ~4:50 walkthrough of the whole exhibition — the intro,
the welcome card, then a lap of all eight pieces — for screen-recording a narrated
walkthrough. It is **inert unless the page is loaded with `?tour=1`**, so the live site
is unaffected; `public/tour.html` is the recording stage, which runs it inside an iframe
locked to a true 16:9 HD viewport (`?size=1280x720`, default 1920×1080) and scales that
down to fit the window — never up, so the capture is never softened.

It drives the app exactly as a visitor does, by dispatching **synthetic key events** at
the document, so the real input path runs (key caps light up, the tutorial advances,
cooldowns apply). It reaches into nothing: it reads only `core.getYaw()`, `core.player`,
`core.floaters`, `core.getActiveExhibit()` and the two shared HUD elements. Walking is a
closed-loop steer (turn toward the target, hold W until inside the stop radius), so it
lands correctly at any frame rate.

Two rules keep it honest, and both are easy to break:

- **Every dwell runs on the FRAME CLOCK**, not `setTimeout`. The app only advances inside
  its own rAF, which browsers freeze when the page is hidden — a wall-clock script marches
  on through the freeze and fires presses into a stopped app.
- **Back out by RESULT, not by count** (`escapeUntil`). Escape peels one layer per press
  and a press inside the app's cooldown (`iCD`, 0.15–0.5s) is silently dropped, so a fixed
  number of Escapes leaves an exhibit open — which then locks movement and strands the walk.

Pacing lives in the `T` table at the top of `tour.js`. `&speed=N` compresses every dwell
for a quick rehearsal (floored at `MIN_BEAT` so presses stay clear of the cooldowns).
Adding an exhibit = one line in `ROUTE` plus a routine for its interaction model.

#### Exporting it to video

`python export_tour.py` renders the whole walkthrough to `tour-1080p.mp4` — nothing is
screen-recorded and nothing needs installing. It serves `public/` itself, drives the
local Chrome over the DevTools Protocol, and pipes frames into ffmpeg. Frames come from
Chrome's compositor (`Page.startScreencast`), so other windows, the cursor and the
browser's own UI can never appear in the shot. `--fps 60` for smoother still (~2x the
export time); `--speed 6` for a quick rehearsal export.

**It is frame-stepped, not recorded in real time.** A shim injected before the app loads
replaces `performance.now` / `Date.now` / `requestAnimationFrame` / `setTimeout` /
`setInterval` with a virtual clock and holds every CSS transition/animation paused; the
exporter advances that clock one frame at a time and takes the frame Chrome paints after
each step. So a render hitch only makes the export slower — it never reaches the video.
Real-time capture was tried first and measured badly: on a plain camera pan 57% of its
frames were duplicates (effectively ~13 fps with judder), versus none stepped.

Constraints, all measured — easy to undo by accident:

- **YouTube/SoundCloud embeds can't be stepped** (they're other origins on wall-clock time).
  `tour.js` raises `window.__tourLive` while one plays, and for those beats the exporter
  lets the page clock run in real time and samples frames by paint timestamp. A new
  exhibit with an embed must call `liveMedia(true/false)` around it, or its clip will
  play at the wrong speed in the export.
- **Each step must end in a guaranteed fresh paint.** After stepping, the shim waits two
  real animation frames, then flips one near-black pixel in the corner so Chrome always
  paints a new frame; the exporter waits for that frame however long it takes. A short
  timeout here reused stale frames whenever the GPU was busy uploading a piece's
  textures — that was most of the residual stutter.
- **The app must not busy-wait on `performance.now()`** — under the frozen clock that loop
  never ends and the export hangs. Wait on rAF or a timer instead.
- **It runs headless, and should stay that way.** Headless Chrome still renders WebGL on
  the real GPU (Iris Xe via ANGLE/D3D11, 60 fps measured). A visible window is a liability:
  minimise it and Chrome stops painting, freezing stretches of the export. (`--headed` exists
  for debugging.) The viewport is pinned with `setDeviceMetricsOverride`, so the display's
  own resolution and scaling never matter.

The capture carries no audio (the embeds are muted), which is what a voice-over wants.

### Key constants

| Constant | Value | Purpose |
|---|---|---|
| `SPEED` | 4.2 | Player movement units/sec |
| `BOUND` | 15 | Player boundary clamp |
| `CAM_TURN` | 2.2 | Camera rotation rad/sec |
| `MOTE_N` | 3000 / 600 | Dust particle count desktop/mobile |
| `MAX_P` | 90 | Particle trail max |
| `MM_SIZE` | 120 | Minimap canvas px |

## Performance rules

These optimisations are already in place — all changes must stay consistent with them.

- **No DOM queries inside the loop** — cache all `getElementById` / `querySelector` refs as `const` at init time (in `core.js` just above `function animate()`, or at the top of an exhibition module for its own elements). Never query the DOM per-frame.
- **Squared distance comparisons** — use `dx*dx + dz*dz < r*r` instead of `Math.sqrt(...) < r` everywhere except when the actual distance value is required.
- **Throttle bulk attribute updates** — follow the `_moteFrame % 2 === 0` pattern for any new particle systems or per-frame array writes. Ask whether new work can run every 2nd frame or be skipped when the player hasn't moved.
- **Never embed textures as base64** — always save image assets as separate files and load with `new THREE.TextureLoader().load('filename.png')`. New textures should be compressed to <2 MB (use `python optimize_textures.py` on the dev branch).
- **Dispose WebGL resources explicitly** — geometries, materials, and textures created dynamically must call `.dispose()` and be set to `null` when no longer needed.

## Code style

- Buildless ES modules + vanilla Three.js. Do **not** introduce npm, bundlers, or build tools — the browser loads the modules directly and Cloudflare serves them as static files.
- `THREE` is a global (CDN classic script). Modules read it via `core.THREE` (or the destructured `THREE`).
- Exhibition modules talk to the rest of the app **only** through the imported `core` object — never reach across to another exhibition's internals.
- Section headers: `// ══ SECTION NAME ══` style.
- Prefer `const` over `let` for values that don't change.
