# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project overview

**Digital Exhibition Faith** is a browser-based 3D interactive WebGL experience for [Skin Deep magazine](https://skindeepmag.com). The visitor navigates a dimly lit liminal space as a glowing orb, discovering floating geometric exhibition pieces that trigger individual art pieces when interacted with.

The app is **buildless ES modules** — no bundler, no package manager, no compile step. The entire deployed site lives under **`public/`** (the Cloudflare Pages web root). `public/index.html` holds the markup + CSS and loads Three.js r128 (local `three.min.js`, global) then `app/main.js` as `<script type="module">`. Each exhibition lives in its **own file** under `app/exhibits/` so multiple people (or agents) can work on different exhibitions without touching the same file. (The module graph lives in `app/`, **not** `js/` — it was moved there to dodge a Cloudflare zone Cache Rule that pinned everything under `/js/` to a 4h browser cache, which shadowed deploys.) The browser loads the modules directly over HTTP; deployment is still static files, no build.

## Running locally

```
python serve.py
```

Then open `http://localhost:8080/`.

> Use `serve.py`, not `python -m http.server`: the plain server sends no cache headers, so browsers mix old modules with new ones
> after an edit (a stale `main.js` once left both mosque doorways black).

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
    guide.js       — every on-screen control guide: bars, prompts, key caps, icons (see "The control guide" below)
    tour.js        — scripted autopilot walkthrough; inert unless ?tour=1 (see below)
    core.js        — shared runtime: scene, player, lights, floaters, dust, input, tutorial,
                     minimap, the animation loop, the exhibition REGISTRY, and the carousel engine
    world/         — the built environment (no exhibit logic; imported by core.js)
      shading.js   — self-lit GLSL materials + shared uniforms `U`; bakes the girih star pattern
      geometry.js  — modelling helpers: Merger, archBand/archWall/spandrel, bevelSolid, roundedBox
      hall.js      — the octagonal hall (one merged mesh) + reflective floor
      pieces.js    — the nine cut-glass pieces and the orb
      warm.js      — GPU warm-up: compiles shaders off-thread, uploads models before first use
      parts.js     — product-model kit exposed as `core.parts` (keycap, flutedKnob, loft, studioEnv…)
    mosques/       — walkable mosques, entered through a doorway in the hall (see "Mosques" below)
      door.js      — the doorways, the veil, and the visit: the hall's orb and trailing camera; the only part loaded up front
      mosque.js    — builds any mosque from its baked model: shadows, pool mirror, collision
      stone.js, light.js — stone/ornament/water/sky shaders; sun and sky shared with the offline bake
      record-shop.js, technics-1200.js, record-*.js — the record shop on Bussorah Street (see "The record shop" below)
      hawker-*.js             — the hawker stall across the street (see "The hawker stall" below)
      jama-masjid.js, sultan-mosque.js — one site's data and furnishings (chandeliers, fans, birds)
      pigeons.js, pigeon-model.js — a flock for any courtyard: feeds, parts for the visitor, wheels in a ring, lands
      marker.js — the hall's own pieces floating in a mosque, with a caption, an arrow and a ring on the ground: "there is an exhibition here"
      trail.js — arrows along the ground from the visitor to the nearest marker not opened yet
      signs.js — captions, arrow and halo shared by the markers and the shops' guides
      carousels.js — photo carousels under those markers, with or without birds; jama-masjid-photos.js lists what hangs in the frames
      moving-shade.js — ambient light and a live shadow map for things that weren't there at the bake
      *-surfaces.js — that site's finishes
    photo-worker.js — fetch + decode + flip photos off the main thread
    exhibits/      — one file per exhibition (alim-photographer, masjid-uncles, vinyl-crate,
                     crt-tv, babajis-britain, jummah-aesthetics, mpc-2000, outsaeda):
      alim-photographer.js   — floater 1, photo carousel (data + info card)
      masjid-uncles.js       — floater 2, photo carousel (data + info card)
      vinyl-crate.js         — floater 3, bespoke (records, disc-focus, SoundCloud embed)
      babajis-britain.js     — floater 4, photo carousel (data + info card)
      mpc-2000.js            — floater 5, bespoke (drum machine, pads trigger clips)
      crt-tv.js              — floater 6, bespoke (retro TV)
      outsaeda.js, jummah-aesthetics.js — floaters 7 and 8, photo carousels (data + info card)
  mosques/<id>/    — baked model.bin, ornament.webp, portal.webp (all generated by tools/mosques)
  images/          — exhibition photo assets (per-exhibit subfolders)
  orb_tex.webp, tile.webp — legacy textures, no longer referenced by the app

(dev-only, NOT deployed: tools/mosques/, tools/guides.mjs, optimize_textures.py, orb_tex.png / tile.png source textures)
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
showFocusEscapeHint/hideFocusEscapeHint, initTex, scheduleIdle, showToast`), warm-up (`registerPrebuild, sculpt,
warm, loadPhotoTex` — see Performance rules), the modelling kit (`parts`), input (`keys`), and
shared HUD element refs (`elPrompt, elAimReticle, elIprLabel, elIprIcon, elMmWrap, elUi, jZone`).

**To ADD an exhibition:** create `app/exhibits/<name>.js`, `import { core } from '../core.js'`,
build/cache its model + textures through `core.registerPrebuild`, and `core.registerExhibit({...})`. Then add ONE import line to
`app/main.js`. Nothing in `core.js` or other exhibition files changes. The three bespoke pieces (crate,
crt, mpc) are full self-contained modules; **photo carousels share an engine** — a new photo exhibit is
just a data file calling `registerPhotoExhibit({ id, floater, paths, cardTex })`.

### Internal structure of `core.js`

Logical sections separated by `// ══ SECTION NAME ══` headers:

1. **PROCEDURAL TEXTURES** — the shared carousel texture helpers. (Room surfaces are shader-generated in `world/shading.js`; there are no image textures for the room, orb or pieces.)

2. **SCENE** — scene, renderer (ACES Filmic on desktop; off on mobile), fog, then `buildHall()`. Hall, floor, orb and pieces are **self-lit ShaderMaterials** sharing `U` — THREE lights only affect the exhibits' MeshStandard models. Reflections are real geometry: a `mirror` group (scale.y = -1) under a semi-transparent floor; anything that should reflect is added to it via `_addMirror`.

3. **PLAYER / ORB** — player group with orb mesh + 3 nested point lights + blob shadow.

4. **DUST MOTES** — 3 000 / 600 `BufferGeometry` particles, animated in the vertex shader (the CPU only updates uniforms).

5. **FLOATERS** — 9 cut-glass pieces (gem mesh, one slim bronze ring, plinth, beam), one in front of each of the hall's eight walls plus the centre. Proximity drives the glow; `near.ref` is the floater within interact radius. Floaters with no registered exhibition just show a toast.

6. **INPUT** — WASD + arrows + `Space`/`E` (desktop); joystick + tap (mobile). Touch-look delegates focus-swipe to the active exhibition.

7. **TOAST / TUTORIAL / PARTICLE TRAIL / MINIMAP** — UI systems (5-stage tutorial, 120px GTA-style minimap, etc.).

8. **EXHIBITION REGISTRY** — `registerExhibit`, `registerPhotoExhibit`, `activeExhibit`, the `core` object, exports, `start()` (compiles shaders, builds the bespoke models and picks the resolution, all behind the splash).

9. **LOOP** — `requestAnimationFrame` loop (mobile 60 fps cap): movement, boundary clamp, orb pulse, room reveal, floater bob/proximity, generic interaction dispatch (`activeExhibit.open/dismiss/update`), then `activeExhibit?.update(ctx)`.

The carousel ENGINE (photo orbit, focus slideshow, frame textures) lives in `core.js` as shared
machinery; the bespoke crate/crt/mpc logic lives entirely in their own modules.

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
screen-recorded. It needs `python -m pip install websockets`. It serves `public/` itself, drives the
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

Known issue: Chrome sometimes goes >10 s without painting, and the exporter then reuses the previous frame
(it lists these at the end). It predates the hall redesign and hasn't been investigated.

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

### Mosques

Two lit doorways in the hall's +Z wall lead to **Jama Masjid, Old Delhi** (`jama-masjid`) and **Sultan Mosque, Singapore** (`sultan-mosque`); a third is planned. Inside, `core.setWorld(world)`
hands the whole frame to the mosque (`animate()` returns early) and the hall is not updated or drawn. Escape, the button, or
walking out of the site's `exit` (the east gate; the far end of Bussorah Street) brings the visitor back. The visitor stays the orb, framed as in the hall (`BACK`/`RISE` in `door.js` mirror `_syncCamera`). `?goto=<id>` goes straight in.

Metres; −Z is the qibla, +Z the entrance side; y = 0 is the ground outside. Nothing is modelled in the browser. In `tools/mosques`, pick
the mosque with the `SITE` environment variable (default `jama-masjid`), e.g. `SITE=sultan-mosque node bake.mjs`:

| Command | Does |
|---|---|
| `node bake.mjs [--quick]` | builds the mesh (`<id>.mjs` + `kit.mjs`), path-traces bounced light and lamps per vertex, writes `model.bin` incl. the collision map (~2–4 min; quick ~1 min) |
| `node bake.mjs --map` | geometry untouched: rebuilds only the walking bitmap and the voxels the camera steers by (seconds) |
| `node atlas.mjs` | paints calligraphy and inlay as a distance field → `ornament.webp` (needs ffmpeg + network for the Amiri font) |
| `node portal.mjs` | renders the still behind the hall's doorway |
| `node check.mjs`, `node walk.mjs` | mesh sanity; flood-fill proving every space can be reached on foot |
| `node shots.mjs out name:x,y,z,yaw,pitch[,fov]` | stills (yaw 180 faces the prayer hall; `Q=back` paints inside-out faces magenta) |
| `node orb.mjs out name:x,z,yaw,pitch` | stills of the orb in the live app, plus camera smoothness along the site's walks (level as a 5th value for the gallery) |
| `node visit.mjs out` | 1080p frame times, drag/touch look, leaks across re-entry (`MOBILE=1`) |
| `node hall.mjs out` | end-to-end: hall → door → mosque → back, with frame times (`MOBILE=1`) |
| `node doors.mjs [door] [out]` | walks up to every hall doorway off-centre and at an angle: walking in opens nothing, Space opens the right mosque, nothing pushes the visitor sideways |
| `node trail.mjs outDir [m]` | follows the ground arrows from the gate to all three exhibitions and opens each (`m` for a phone) |
| `PLACE=0\|1\|2 node flock.mjs out [seq] [use] [path] [stone] [perf]` | one carousel of Jama Masjid (0 east court, 1 far court, 2 prayer hall): take-off and landing stills, every control, bird path continuity, distance from frames and camera to the building's mesh, frame times and leaks (`MOBILE=1`) |

- **Re-bake after any change to geometry or `light.js`**; shader-only changes in `stone.js` don't need it.
- Turned profiles (`b.lathe`) run **bottom to top** for an outside and top to bottom for a lining; the wrong way round is inside out and renders black or see-through. Check with `Q=back node shots.mjs`
  (two skins in the same place also show magenta there, harmlessly).
- Sun shadows are a depth map drawn once behind the veil; bounced light is per vertex, so big flat surfaces need subdividing (`b.L`).
- Each site has its own finishes in `<id>-surfaces.js` (GLSL spliced into `stone.js`), light in `LIGHT` (`light.js`), and a `spec` export in its
  model script: floors, lamps, levels, albedos, and the spots the test scripts visit. Material ids 4, 5 and 15 always sample the ornament atlas.
- `floors` rectangles carry a level: 0 ground, 1 gallery, 2 stairs joining both. `clear`, `floorAt` and `go` take that level.
- `spec.keepOut` boxes are walkable but closed to the camera (porch canopies, low arches), so it never ends up behind them.
- **Spots** are places inside a mosque that do something: `furnish()` returns `{ update, spots }`, and `door.js` offers the prompt, runs the open one
  and lends it the camera. The contract is documented above `makeVisit`; no site needs to edit `door.js`.
- In the hall only the **nearest** door is live (`core.js`), and it opens only when triggered (Space, E or a tap, while its prompt shows), never by walking into it (the user's choice). Once the room is lit the
  visitor can walk right up to that whole wall. Never reposition them to fit a doorway; it reads as a glitch.
- Anything lying on the hall floor must sit wholly above y = 0. The hall is drawn again mirrored, so a slab centred on the floor z-fights its reflection.
- Headless frame times read 33 ms when the laptop is on battery saver; compare with a blank page before suspecting the scene.
- **The three carousels** (Jama Masjid: two among pigeons in the court, one alone under the prayer hall's chandelier) are a list of `places` in
  `jama-masjid.js`, handed to `makeCarousels`. Fill a frame by replacing a `null` in that carousel's list in `jama-masjid-photos.js` with
  `{ image, title, caption }`; the frame takes the picture's shape. Photos load as the visitor comes within 24 m and are freed past 34 m.
- A place without `birds` is just marker and frames. Indoors give it `light` (irradiance read off the bake round it) and an `orbit` that fits:
  `size` and `r` for the frames, `roam` so the circle stays near the middle of the bay, `close` to bring the camera in. Then run `flock.mjs stone`.
- Only one carousel is open at a time (`door.js` runs one act), so all places share one set of frames, dressed by `dress(P)`.
- The flocks are a large handful on purpose (54 and 42 birds; 36 and 28 on mobile): several hundred felt like an infestation. In the air they fly as
  small groups spaced round the circle, so the ring stays airy. Keep the paving clean: birdseed was taken for a yellow stain, and the star's own shadow
  looked like one too, so the markers cast none.
- A flock behind the camera or over 52 m off, with every bird down, isn't simulated or redrawn.
- **Markers use the hall's solids and glass** (`pieceGeometry`, `STUDIO`) so visitors recognise them: `octa` blue, `dodeca` violet, `ring` turquoise. Each
  place has its own. No gold, and **no political symbols**: the lotus (BJP), lantern, kite, crescent, hand and bicycle are Indian party symbols.
- `trail.js` finds a route over the collision map (up steps and kerbs, round the tank), redraws it when the visitor strays 3 m, and ends when all are opened.
  What was opened is remembered until the page reloads. The line in the walking bar is `hint` in the site file.
- Frames start 0.9 s after take-off; `birdAt` holds back any frame a bird is about to cross. After changing either, run `flock.mjs path` several times: `frame` must stay over 0.
- The chandelier dissolves when the camera rises into it (`uShow`).
- `marker.js` brightens as the visitor nears, lifts away while its carousel is open and settles again after. It has no collision.
- Birds only ever move by their own velocity (`fly` in `pigeons.js`, 30 ticks a second, blended on the GPU). Never set a position at a change of mode;
  steer instead, or the bird visibly jumps. `flock.screens` are the upright things they fly round.
- **To add a mosque:** a model script + site + surfaces file, an entry in `tools/mosques/sites.mjs`, `LIGHT`, `MOSQUES` (`door.js`), and a bay in `DOORS` (`hall.js`).

### The record shop

"Kedai Bulbul", an invented shop fourth from the mosque on Bussorah Street, walked into like any other part of the site. The room is baked
with the mosque; the pickable records, disc, turntable and fan are live. `tools/mosques/record-shop.mjs` models it in shop metres, and
`record-shop-plan.js` holds the measurements both sides share (`toWorld` / `toShop`). Finishes: `record-shop-surfaces.js` (material ids 25–32, and 5 for signs).

| File in `app/mosques/` | Holds |
|---|---|
| `record-shop.js` | the game: one act (riffle → hand → deck), the queue of timed moves, the deck's physics |
| `technics-1200.js` | the turntable, disc and sleeves, one shared self-lit material |
| `shop-guide.js` | both shops' guides, one table of differences each (`RECORDS`, `COOKING`): the green record, or red pan tossing a roti, floating in the street, which leads the visitor through the door to the thing to do, with an arrow under it and chevrons on the ground |
| `records.js` | the fourteen records on the shelf, and the list of real covers. Names are invented. Sleeves are textured card in one to three flat tones with **no artwork** (the user's choice); titles appear only on spines, the slip on the back and the disc's label |
| `record-music.js`, `-worker.js`, `-groove.js`, `-sound.js` | scores and synthesis, rendered in a worker; the worklet that reads the groove at the disc's speed; volume by distance |

- **Real covers** (supplied by the user) are squared up in `tools/mosques/covers`. They only hang on display: the shelf holds just the
  invented records (the user's choice). Any that carry scripture or sacred names stay up on the walls, out of piles, crates and the floor.
- `node records.mjs [id]` draws the sleeves, spines and labels (needs network for fonts); `node music.mjs outDir [id]` renders the music to WAV and measures it.
- `SITE=sultan-mosque node play.mjs outDir` plays the game end to end, and checks the sound level, or that there is none (`MOBILE=1` for a phone). Run it after any change here.
- **The music is switched off** (`MUSIC` in `record-sound.js`, the user's choice for now): records play in every way except out loud.

### The hawker stall

"Dapur Merbok", an invented stall on the other side of the street, where visitors cook murtabak, roti canai and nasi lemak. Built the same way:
`tools/mosques/hawker-stall.mjs` bakes the room (shared helpers in `shop-parts.mjs`), `hawker-stall-plan.js` holds the measurements,
`hawker-stall-surfaces.js` the finishes (material ids 33–37).

| File | Holds |
|---|---|
| `hawker-stall.js` | the three stations (griddle, board, plate), everything handled, the local shadow map |
| `hawker-food.js` | food shader and makers. The dough is one grid (`sheet`) moved by uniforms: ball → sheet → folds → browned. `loose` 1 is a thin, round roti; .22 a square murtabak parcel |
| `hawker-steps.js` | gestures (`taps, circles, sides, pour, heat, place`) and the steps made of them. Each `begin()` sets its whole scene, so any step can be left and resumed. Nothing can be failed |
| `hawker-game.js` | menu → cook → plate → recipe, camera, input, controls |
| `hawker-dishes.js` | names, origins and recipes |

- Controls stay minimal (the user's choice): one line to do, one line why, one round button whose rim is the progress. No cards, chips or panels.
- `node food.mjs outDir roti:3:0.8 menu:1 result:2` shoots any step at any progress; `node cook.mjs outDir` cooks all three dishes in the live app
  (`KEYS=1` keyboard only, `MOBILE=1` touch). Run the second after any change here.
- The sound follows the disc, never the other way round: stop, pitch, scratching and the run-out all come from the disc's angular speed.
- The game reads raw pointer and key events, not `input.use`: the core turns every touch into a synthetic `E`.

### The control guide

Every instruction on screen, in the hall, the exhibits, the mosques and both shops, comes from `app/guide.js` and the "THE CONTROL GUIDE" CSS block in
`index.html`. Never style a guide anywhere else; that is how they drifted to different sizes.

- **One scale:** `--g-fs` (16–21 px with the window, 16 on touch, 15 on a phone on its side), `--g-sm` for quiet text, `--g-lg` for a title. No other sizes, no capitals.
- `bar.show([[keys, label, { main, go }]], line)` / `bar.hide()` is the exhibits' bar at the bottom; `fill(el, items, line)` puts the same bar in an element of your
  own (the record shop); `prompt(label)` is the "Space · Open" pill beside a thing; `walking()` is the walking bar.
- **Say what happens, not which key:** labels are verbs with a capital ("Take it out"), the next thing to do is `main` (amber), the way out is always last.
- On touch show buttons, never key names: `@tap @drag @joystick @back @close @reload`. Buttons are at least 44 px. Every key drawn on screen can be pressed.
- **A tap that misses does nothing.** Only Close, Back or Escape leaves; closing on a missed tap threw people out of the photos.
- While a bar shows (`body.guide-on`) the walking bar, the joystick and, on touch, the map stand aside.
- **One corner button, top left, always one step back:** exhibit → hall (`#hall-back`), shop or carousel → its mosque, mosque → hall (`#world-back`). The link to the
  magazine (`#sd-return`, "Leave exhibition") shows only in the hall with nothing open, and returns late so a double press on Back can't leave the site.
- `node tools/guides.mjs outDir [hall|exhibits|jama|sultan]` photographs every screen with a guide and fails on an odd size, an overlap, anything off screen, a small
  button or a WebGL error. Run it at 1440x810, `SIZE=390x844` and `SIZE=844x390` after any change to a guide.

### Look and modelling rules

These govern the plain hall and everything modelled; after hours has its own finishes (next section). Tasteful minimalism: pale plaster, near-neutral light with only a hint of each piece's colour, and Islamic
ornament carved **tone on tone** (star lattice, spandrels, muqarnas). No gold trim, columns or cages.

- **The hall is sized by the camera.** It trails the player by 4.6 units and the player clamps at ±15 (up to the wall on the doorway side; up to every wall after hours), so walls
  (`WALL_AXIS` 21.5, `WALL_DIAG` 26.2) can't come closer without the camera passing through them.
- **Bespoke objects are built with `core.parts`**: put each part in a `Kit` bin with its own colour, then `into(group, mats)`
  merges per material, so hundreds of parts stay a handful of draw calls.
- **Light them with `studioEnv`, not the orb.** The orb lights from below, which makes raised keys read as sunken;
  use `dimsRoom()` to knock it back and let the prefiltered reflections do the shaping.

### The hall's looks

Visitors get **after hours**; the other two are behind a flag. A look re-dresses the plain hall once through `skin.dress` (`shading.js`, called by `core.start`). Mosques and photographs keep their own look.

| Flag | File in `app/world/` | Look |
|---|---|---|
| `?look=plain` | none | the pale hall described above: the base the looks are laid over, and what opens if after hours can't be loaded, so keep it working |
| `?look=raw` | `raw.js` | sun-faded print: warm paper, five worn poster inks out of register, the after-hours walls in each wall's own ink |
| none | `hours.js` | **the default** (the user's choice): a warehouse mosque after everyone has left, in the rain: worn carpet, strip lights, street light through the lattices, stained bare walls, mihrab and minbar, a lit wash room, roof steel, things left behind, sound |

- **After hours is baked like a mosque.** `SITE=after-hours node bake.mjs` (in `tools/mosques`, about a minute, `--quick` 16 s) builds the whole room from `after-hours.mjs`
  and path-traces its lamps into `public/mosques/after-hours/model.bin` (2.5 MB). It replaces the hall's own mesh and floor, with the same openings. Re-bake after changing the model,
  `hours-plan.js` or its entry in `light.js`; `hours-surfaces.js` is shader-only.

| File in `app/world/` | Holds |
|---|---|
| `hours-plan.js` | measurements, material ids and colours, shared by the model and the shaders |
| `hours-surfaces.js` | every finish and the light: the baked total, less what the failing tube isn't giving, plus the orb, a passing car and the tubes' reflections. The star lattice is a distance field worked out per pixel (carved, glazed, pierced) |
| `hours-room.js` | loads the model, splits off the glass, hangs the seven window screens, runs the fan and the drip |
| `street-plan.js`, `street-surfaces.js`, `street.js` | Whitechapel outside the windows: measurements; every finish, the wet reflections, halos and rain; what moves, worked out from the clock |
| `hours.js`, `hours-sound.js` | swaps the hall for the room and keeps its clock; rain, tube hum, drips, a cooling urn, all synthesised: no voices, no recitation |

- **Twelve windows** (`WINDOWS`, `WIN` in `hours-plan.js`) look out on Whitechapel Road, Fieldgate Street and Altab Ali Park at about 3 am, laid out from OpenStreetMap as if the hall stood on the
  East London Mosque's plot. **The mosque itself is left out on purpose**, and the street is **eerily quiet, not alive** (both the user's choice): a car a minute, an empty N25, one person with an umbrella, a fox.
  Add nothing that makes it busy. With reduced motion nothing moves; if the street can't be fetched the panes are only dark.
- The street is baked too: `SITE=whitechapel node bake.mjs` (15 s) from `whitechapel.mjs`. Re-bake after changing it, `street-plan.js` or its `LIGHT`.
- **The shop signs are the real shops in their real order** (the user's choice), as hand-drawn takes on their looks, never copied artwork: `node signs.mjs` draws `signs.html`. A front that can't be confirmed has no sign.
  Checked against Street View in December 2026 (pictures from autumn 2026 and, west of Greatorex Street, October 2024).
- `node tools/look/windows.mjs outDir [name:x,z,yaw[,clock] …]` photographs the windows; `clock` holds the street at that second (bus 96, walker 36, fox 183, car 39), `ZOOM`, `DARK=1`, `PERF=1`, `MOBILE=1`.
- **The room's finishes compile as six shaders, not one** (`GROUPS` in `hours-surfaces.js`): the single one took 11 s on a first visit, twice over with the glass. Each chunk has a mesh per group. A new
  material id goes in a group; keep the relief and the carpet apart, and time a first load with a fresh browser profile after adding to them.
- `main.js` waits for the look's models behind the splash; if they can't be fetched the plain hall opens. `skin.roam` lets the visitor walk right
  up to all eight walls and windows; what stands in the way is `SOLIDS` in `hours-plan.js` (keep it in step with the model), and the camera looks past the orb when its back is to a wall.
- In `after-hours.mjs`, parts are placed in wall coordinates. Cut long thin faces with `b.quad` (it grids them) and give neighbours the same rows, or the light bands. Nothing near a wall may
  be taller than 2.9 and stand out from it (the camera is at 3.05).
- Its carpet has **no tape and no pale outlines** (the user's choice: they read as graphics). Book spines stay blank, books stay off the floor, shoes stay on the vinyl.
- Sound starts with the first key or tap, has its own button under the corner one, drops under an open exhibit and stops in the mosques.
- `look-kit.js` holds what they share: print dots, noise and `wornWall` (aged plaster, chipped gloss band; both looks; strong brown stains read as dirty, so keep them barely there).
- Rejected on the way: pure black and white with dots everywhere (hard to look at), and black with one neon green (looked like The Matrix), and posters or notices on the walls (too much, then not wanted at all: **leave the walls bare**).
  **Legible first, gritty second**, and put the grit in the content rather than in effects over the picture.
- `tools/look/art.mjs` draws the letters. They are single practice letters, never words, and leave out those that open surahs or spell the name
  of God. No writing on the floor.
- `LOOK=raw|hours|plain node tools/look/raw.mjs outDir` photographs a look (`MOBILE=1`, `PERF=1` to only time it); `Q='&look=raw' node tools/guides.mjs …` checks the guides on one.

### Key constants

| Constant | Value | Purpose |
|---|---|---|
| `SPEED` | 5.5 | Player movement units/sec |
| `BOUND` | 15 | Player boundary clamp (`DOOR_BOUND` 19.6 on the +Z doorway side) |
| `CAM_TURN` | 2.2 | Camera rotation rad/sec |
| `MOTE_N` | 3000 / 600 | Dust particle count desktop/mobile |
| `MAX_P` | 90 | Particle trail max |
| `MM_SIZE` | 120 | Minimap canvas px |

## Performance rules

These optimisations are already in place — all changes must stay consistent with them.

- **No DOM queries inside the loop** — cache all `getElementById` / `querySelector` refs as `const` at init time (in `core.js` just above `function animate()`, or at the top of an exhibition module for its own elements). Never query the DOM per-frame.
- **Squared distance comparisons** — use `dx*dx + dz*dz < r*r` instead of `Math.sqrt(...) < r` everywhere except when the actual distance value is required.
- **Throttle bulk attribute updates** — animate new particle systems in the vertex shader like the dust motes; if an array must be rewritten, do it every 2nd frame. Ask whether new work can run every 2nd frame or be skipped when the player hasn't moved.
- **Never embed textures as base64** — always save image assets as separate files and load photos with `core.loadPhotoTex(path, onReady)`, which decodes in a worker (`TextureLoader` decodes on the main thread). New textures should be compressed to <2 MB (use `python optimize_textures.py` on the dev branch).
- **Dispose WebGL resources explicitly** — geometries, materials, and textures created dynamically must call `.dispose()` and be set to `null` when no longer needed.
- **Nothing compiles at open.** A new program costs 100–1300 ms in one frame. Bespoke models are built by
  `core.registerPrebuild(floaterIdx, step)`: steps run behind the splash (3 s cap), the rest at idle or on approach.
  Long builds are generators (`core.sculpt`, `yield` between sections). The last step must be `core.warm([model])`, with
  `extraSpots` / `toneMapping` if opening changes the light count or tone mapping, since both are baked into programs.
- **Changing DPR reallocates the framebuffer (60–150 ms).** `_calibrateDPR` picks it behind the splash; `_govern` only
  reacts to a sustained slow median. Don't make it eager, and only switch while the picture is at rest.

## Code style

- Buildless ES modules + vanilla Three.js. Do **not** introduce npm, bundlers, or build tools — the browser loads the modules directly and Cloudflare serves them as static files.
- `THREE` is a global (CDN classic script). Modules read it via `core.THREE` (or the destructured `THREE`).
- Exhibition modules talk to the rest of the app **only** through the imported `core` object — never reach across to another exhibition's internals.
- Section headers: `// ══ SECTION NAME ══` style.
- Prefer `const` over `let` for values that don't change.
