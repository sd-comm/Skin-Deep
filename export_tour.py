#!/usr/bin/env python3
"""
Export the scripted walkthrough (public/app/tour.js) to a 1080p video file.

    python export_tour.py                            ->  tour-1080p.mp4   (~5 min of video)
    python export_tour.py --fps 60                       smoother still; takes ~2x as long
    python export_tour.py --speed 6 --out test.mp4       quick rehearsal export

Dev-only tooling, like optimize_textures.py — it lives outside public/ and is never
deployed. No installs: it serves public/ itself, drives the Chrome already on this
machine over the DevTools Protocol, and pipes frames into ffmpeg. Chrome runs headless —
no window — so the machine is free to use while it works.

HOW IT STAYS SMOOTH
The page's clock is frozen. A small shim, injected before the app loads, replaces
performance.now / Date.now / requestAnimationFrame / setTimeout / setInterval with a
virtual clock, and holds every CSS transition and animation paused. The exporter then
advances that clock by exactly one frame, waits for Chrome to paint the result, takes
that frame, and repeats. However long a frame takes to render or capture — a model
build, a texture upload, the encoder busy — it never shows in the video: the export
just runs a little slower. (Recording in real time captured every one of those hitches;
that was the stutter.)

The one thing that can't be stepped is a YouTube or SoundCloud embed: it plays on
wall-clock time in its own process. The tour raises window.__tourLive while one is on
screen, and for those beats the exporter lets the page's clock run in real time and
samples frames by their paint timestamps instead, so the clip plays at its true speed.
"""

import argparse
import base64
import collections
import functools
import http.server
import json
import os
import re
import shutil
import socket
import socketserver
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

try:
    from websockets.sync.client import connect as ws_connect
except ImportError:
    sys.exit("This needs the 'websockets' package:  python -m pip install websockets")

# Windows consoles still default to cp1252, which can't encode the tour's own log
# lines (they contain an em dash) — without this the export dies on a print().
for stream in (sys.stdout, sys.stderr):
    try:
        stream.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

ROOT = Path(__file__).resolve().parent
WEB_ROOT = ROOT / "public"

CHROME_CANDIDATES = [
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    os.path.expandvars(r"%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"),
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
]

APP_HZ = 60      # the app always runs at a virtual 60 fps, whatever the output rate


# ── virtual clock (injected into the page before any of its scripts run) ─────
# Everything the app and the tour time themselves by is routed through `vt`, which
# only moves when __vt.step(ms) is called. CSS transitions/animations run on the
# compositor's own clock, so they're caught the moment they're created, paused, and
# advanced by hand each step — otherwise a fade would finish in a blink of video time.
# Top frame only: the YouTube/SoundCloud embeds are other origins and keep real time.
VIRTUAL_CLOCK_JS = r"""
(() => {
  if (window.top !== window || window.__vt) return;
  const realNow = performance.now.bind(performance);
  const realDateNow = Date.now;
  const realRAF = window.requestAnimationFrame.bind(window);
  const realCAF = window.cancelAnimationFrame.bind(window);

  let vt = realNow();
  const dateOffset = realDateNow() - vt;
  performance.now = () => vt;
  Date.now = () => Math.floor(dateOffset + vt);

  let rafSeq = 0, rafQ = new Map();
  window.requestAnimationFrame = cb => { rafQ.set(++rafSeq, cb); return rafSeq; };
  window.cancelAnimationFrame = id => { rafQ.delete(id); };

  let tSeq = 0;
  const timers = new Map();
  const addTimer = (fn, ms, args, every) => {
    timers.set(++tSeq, { at: vt + Math.max(0, +ms || 0), fn, args, every });
    return tSeq;
  };
  window.setTimeout  = (fn, ms, ...args) => addTimer(fn, ms, args, 0);
  window.setInterval = (fn, ms, ...args) => addTimer(fn, ms, args, Math.max(1, +ms || 0));
  window.clearTimeout = window.clearInterval = id => { timers.delete(id); };

  const run = (fn, args) => {
    try { typeof fn === 'function' ? fn(...args) : (0, eval)(String(fn)); }
    catch (e) { console.error(e); }
  };

  const held = new Set();
  const step = ms => {
    const target = vt + ms;
    // Timers due inside this frame, in time order (an interval can fire more than once).
    for (;;) {
      let id = 0, t = null;
      for (const [k, v] of timers) if (v.at <= target && (!t || v.at < t.at)) { id = k; t = v; }
      if (!t) break;
      if (t.at > vt) vt = t.at;
      if (t.every) t.at += t.every; else timers.delete(id);
      run(t.fn, t.args || []);
    }
    vt = target;
    // Advance the CSS/Web animations already held by exactly this frame.
    for (const a of held) {
      if (a.playState === 'idle' || !a.effect) { held.delete(a); continue; }
      const end = a.effect.getComputedTiming().endTime;
      const ct = (a.currentTime || 0) + ms;
      if (Number.isFinite(end) && ct >= end) { held.delete(a); try { a.finish(); } catch (e) {} }
      else a.currentTime = ct;
    }
    // The frame itself.
    const q = rafQ; rafQ = new Map();
    for (const cb of q.values()) run(cb, [vt]);
    // Flush style so transitions this frame started exist now, then hold them at t=0.
    getComputedStyle(document.documentElement).opacity;
    for (const a of document.getAnimations()) {
      if (held.has(a)) continue;
      held.add(a);
      a.pause();
      if (a.currentTime == null) a.currentTime = 0;
    }
    return realDateNow();
  };

  // Real-time mode, for while a media embed is playing: the page drives its own clock
  // from the real rAF, so it stays in sync with the clip.
  let liveId = 0, liveLast = 0;
  const live = on => {
    if (on && !liveId) {
      liveLast = realNow();
      const tick = () => {
        liveId = realRAF(tick);
        const n = realNow();
        step(Math.min(50, n - liveLast));
        liveLast = n;
      };
      liveId = realRAF(tick);
    } else if (!on && liveId) {
      realCAF(liveId);
      liveId = 0;
    }
  };

  // Resolves with a time after which any frame Chrome paints contains every step so far:
  // two real animation frames, so a full main-frame cycle has committed since the last step.
  // It then flips one near-black pixel in the corner — invisible, but it guarantees Chrome
  // paints a NEW frame after that time even if nothing else on screen moved, so the
  // exporter can wait for it without a timeout racing a busy GPU (texture uploads while a
  // piece is built can delay a paint by over a second).
  let beat = null, beatOn = false;
  const settle = () => new Promise(res => realRAF(() => realRAF(() => {
    const t = realDateNow();
    if (!beat && document.body) {
      beat = document.createElement('div');
      beat.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;' +
                           'pointer-events:none;z-index:2147483647;background:#000';
      document.body.appendChild(beat);
    }
    if (beat) beat.style.background = (beatOn = !beatOn) ? '#010101' : '#000';
    res(t);
  })));

  window.__vt = { step, live, settle };
})();
"""


# ── static server ────────────────────────────────────────────────────────────

def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def serve(directory, port):
    handler = functools.partial(QuietHandler, directory=str(directory))
    httpd = socketserver.ThreadingTCPServer(("127.0.0.1", port), handler)
    httpd.daemon_threads = True
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


# ── DevTools Protocol ────────────────────────────────────────────────────────
# A tiny synchronous CDP client. One socket, one reader: commands block on their
# own reply while every event that arrives meanwhile is handed to a callback, so
# screencast frames keep flowing even while we're waiting on something else.

FRAME_PREFIX = '{"method":"Page.screencastFrame"'
RE_TS = re.compile(r'"timestamp":([0-9.eE+-]+)')
RE_SID = re.compile(r'"sessionId":(\d+)')


class CDP:
    def __init__(self, url, on_event=None, on_frame=None):
        # Screencast frames are ~0.5 MB of base64 apiece — no message size limit.
        self.ws = ws_connect(url, max_size=None, open_timeout=20)
        self.on_event = on_event or (lambda m: None)
        self.on_frame = on_frame or (lambda data, sid, ts: None)
        self._next = 0
        self._replies = {}

    def send(self, method, params=None):
        self._next += 1
        self.ws.send(json.dumps({"id": self._next, "method": method, "params": params or {}}))
        return self._next

    def pump(self, timeout=1.0):
        """Read one message; dispatch it. Returns False on timeout."""
        try:
            raw = self.ws.recv(timeout=timeout)
        except TimeoutError:
            return False
        # json.loads on half a megabyte of base64, dozens of times a second, costs more
        # than the capture itself. Everything needed is three fields, and base64 can't
        # contain a quote, so they're lifted straight out of the raw text.
        if raw.startswith(FRAME_PREFIX):
            i = raw.index('"data":"') + 8
            self.on_frame(raw[i:raw.index('"', i)],
                          int(RE_SID.search(raw).group(1)),
                          float(RE_TS.search(raw).group(1)))
            return True
        msg = json.loads(raw)
        if "id" in msg:
            self._replies[msg["id"]] = msg
        else:
            self.on_event(msg)
        return True

    def call(self, method, params=None, timeout=60):
        mid = self.send(method, params)
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            if mid in self._replies:
                msg = self._replies.pop(mid)
                if "error" in msg:
                    raise RuntimeError(f"{method}: {msg['error']}")
                return msg.get("result", {})
            self.pump(0.25)
        raise TimeoutError(f"{method} timed out")

    def eval(self, expr, timeout=60):
        r = self.call("Runtime.evaluate",
                      {"expression": expr, "returnByValue": True, "awaitPromise": True},
                      timeout=timeout)
        if r.get("exceptionDetails"):
            d = r["exceptionDetails"]
            raise RuntimeError(d.get("exception", {}).get("description") or d.get("text", "evaluate failed"))
        return r.get("result", {}).get("value")

    def close(self):
        try:
            self.ws.close()
        except Exception:
            pass


def http_json(port, path):
    import urllib.request
    with urllib.request.urlopen(f"http://127.0.0.1:{port}{path}", timeout=2) as r:
        return json.loads(r.read())


# ── export ───────────────────────────────────────────────────────────────────

def main():
    ap = argparse.ArgumentParser(description="Export the guided tour to a 1080p video.")
    ap.add_argument("--out", default="tour-1080p.mp4", help="output file (default: tour-1080p.mp4)")
    ap.add_argument("--size", default="1920x1080", help="frame size, 16:9 (default: 1920x1080)")
    ap.add_argument("--fps", type=int, default=30, choices=(24, 25, 30, 60),
                    help="output frame rate (default: 30)")
    ap.add_argument("--speed", type=float, default=1.0, help="tour pacing; >1 shortens it (default: 1)")
    ap.add_argument("--crf", type=int, default=16, help="x264 quality, lower is better (default: 16)")
    ap.add_argument("--quality", type=int, default=90, help="capture JPEG quality (default: 90)")
    ap.add_argument("--headed", action="store_true",
                    help="show the Chrome window while it works (debugging only — don't minimise it)")
    ap.add_argument("--chrome", help="path to chrome.exe, if it isn't found automatically")
    ap.add_argument("--max-minutes", type=float, default=60, help="safety cut-off, wall clock (default: 60)")
    args = ap.parse_args()

    width, height = (int(v) for v in args.size.lower().split("x"))
    out_path = Path(args.out).resolve()
    fps = args.fps
    frame_ms = 1000.0 / fps
    substeps = max(1, round(APP_HZ / fps))       # app frames per video frame
    sub_ms = frame_ms / substeps

    chrome = args.chrome or next((p for p in CHROME_CANDIDATES if Path(p).exists()), None)
    if not chrome:
        sys.exit("Couldn't find Chrome — pass --chrome <path to chrome.exe>.")
    if not shutil.which("ffmpeg"):
        sys.exit("ffmpeg isn't on PATH.")
    if not (WEB_ROOT / "index.html").exists():
        sys.exit(f"No site at {WEB_ROOT} — run this from the repo root.")

    site_port, dev_port = free_port(), free_port()
    httpd = serve(WEB_ROOT, site_port)
    url = f"http://127.0.0.1:{site_port}/index.html?tour=1&speed={args.speed:g}"

    profile = tempfile.mkdtemp(prefix="tour-profile-")
    # Headless by default. It still renders WebGL on the real GPU (measured: Intel Iris
    # Xe via ANGLE/Direct3D 11, 60 fps), and with no window there is nothing to minimise:
    # a minimised window stops painting, which froze whole stretches of an export.
    browser = subprocess.Popen([
        chrome,
        *([] if args.headed else ["--headless=new"]),
        f"--remote-debugging-port={dev_port}",
        f"--user-data-dir={profile}",
        f"--window-size={width},{height}",
        "--window-position=0,0",
        "--disable-background-timer-throttling",
        "--disable-backgrounding-occluded-windows",
        "--disable-renderer-backgrounding",
        "--autoplay-policy=no-user-gesture-required",
        "--mute-audio",
        "--force-device-scale-factor=1",
        "--hide-scrollbars",
        "--no-first-run", "--no-default-browser-check",
        "--disable-features=Translate,MediaRouter",
        "about:blank",
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    print(f"- serving  {WEB_ROOT}  on :{site_port}")
    print(f"- chrome   {Path(chrome).name} ({'headed' if args.headed else 'headless'}), "
          f"{width}x{height} @ {fps} fps (app stepped at {APP_HZ} Hz)")

    ffmpeg = None
    cdp = None
    shot = {"ts": 0.0, "b64": None}             # newest painted frame
    recent = collections.deque(maxlen=180)      # (ts, b64) — sampled in live mode
    state = {"finished": False, "written": 0, "stale": 0, "stale_at": [], "live_s": 0.0, "live": False,
             "live_spans": []}

    def on_frame(b64, session_id, ts):
        cdp.send("Page.screencastFrameAck", {"sessionId": session_id})
        shot["ts"], shot["b64"] = ts, b64
        if state["live"]:
            recent.append((ts, b64))

    def on_event(msg):
        if msg.get("method") == "Runtime.consoleAPICalled":
            parts = [a.get("value") for a in msg["params"].get("args", []) if a.get("value") is not None]
            line = " ".join(str(p) for p in parts)
            if line.startswith("[tour"):
                print(f"  {line}", flush=True)
                if "finished" in line:
                    state["finished"] = True

    def write(b64):
        ffmpeg.stdin.write(base64.b64decode(b64))
        state["written"] += 1

    def step(n=1):
        """Advance the page n video frames; returns (real ms after which a paint is fresh, live flag)."""
        return cdp.eval(
            f"(async()=>{{for(let i=0;i<{n * substeps};i++)__vt.step({sub_ms});"
            f"return [await __vt.settle(), !!window.__tourLive];}})()")

    def take_after(t_ms):
        """The first frame Chrome painted after real time t_ms. One is always coming (see
        settle() in the shim), so wait for it — only a stalled Chrome hits the timeout."""
        deadline = time.monotonic() + 10
        while shot["ts"] * 1000 <= t_ms and time.monotonic() < deadline:
            cdp.pump(0.02)
        if shot["ts"] * 1000 <= t_ms:
            state["stale"] += 1
            state["stale_at"].append(state["written"] / fps)
        write(shot["b64"])

    def run_live():
        """Real-time capture while a media embed plays; returns when the tour lowers the flag."""
        cdp.eval("__vt.live(true)")
        recent.clear()
        state["live"] = True
        first = state["written"]
        t0, n = time.time(), 0
        while True:
            slot = t0 + n / fps
            # Frames reach us a few tens of ms after they're painted; wait that long
            # before choosing, then take the newest one painted at or before the slot.
            while time.time() < slot + 0.08:
                cdp.pump(0.01)
            pick = shot["b64"]
            for ts, b64 in reversed(recent):
                if ts <= slot:
                    pick = b64
                    break
            write(pick)
            n += 1
            if not cdp.eval("!!window.__tourLive"):
                break
        cdp.eval("__vt.live(false)")
        state["live"] = False
        state["live_s"] += n / fps
        state["live_spans"].append((first / fps, state["written"] / fps))

    try:
        page_ws = None
        for _ in range(100):
            try:
                page = next((t for t in http_json(dev_port, "/json/list") if t["type"] == "page"), None)
                if page:
                    page_ws = page["webSocketDebuggerUrl"]
                    break
            except Exception:
                pass
            time.sleep(0.2)
        if not page_ws:
            raise RuntimeError("Chrome never opened its DevTools endpoint.")

        cdp = CDP(page_ws, on_event, on_frame)
        cdp.call("Page.enable")
        cdp.call("Runtime.enable")
        # Headless Chrome announces itself as "HeadlessChrome", which YouTube treats as a
        # bot and won't play for. Present the ordinary Chrome identity instead.
        ua = cdp.call("Browser.getVersion")["userAgent"]
        if "HeadlessChrome" in ua:
            cdp.call("Network.setUserAgentOverride", {"userAgent": ua.replace("HeadlessChrome", "Chrome")})
        cdp.call("Page.addScriptToEvaluateOnNewDocument", {"source": VIRTUAL_CLOCK_JS})
        # Pin the viewport to the exact frame size, independent of the window and of
        # the display's own scaling. The app lays its HUD out against innerWidth/
        # innerHeight, so this is what makes it a true 16:9 frame, not a cropped one.
        cdp.call("Emulation.setDeviceMetricsOverride",
                 {"width": width, "height": height, "deviceScaleFactor": 1, "mobile": False})
        cdp.call("Page.navigate", {"url": url})

        # Boot. Nothing moves unless stepped now, so step through the splash until the
        # tour's start button is up (modules still load in real time meanwhile).
        print("- loading the experience...")
        deadline = time.monotonic() + 90
        btn = None
        while time.monotonic() < deadline:
            try:
                btn = cdp.eval(
                    "(()=>{if(!window.__vt)return null;__vt.step(16.667);"
                    "const b=document.querySelector('#tour-start button');if(!b)return null;"
                    "const r=b.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2];})()")
            except RuntimeError:
                btn = None                                # page mid-load; try again
            if btn:
                break
            time.sleep(0.01)
        if not btn:
            raise RuntimeError("The tour's start button never appeared — is ?tour=1 wired up?")
        for _ in range(60):                               # a second of settled splash
            step()

        cdp.call("Page.startScreencast", {
            "format": "jpeg", "quality": args.quality,
            "maxWidth": width, "maxHeight": height, "everyNthFrame": 1,
        })
        # A DevTools input event carries real user activation, like a human click.
        x, y = btn
        for kind in ("mousePressed", "mouseReleased"):
            cdp.call("Input.dispatchMouseEvent",
                     {"type": kind, "x": x, "y": y, "button": "left", "clickCount": 1})
        # Step through the start card's fade before recording — it's tooling, not the
        # experience, so the video opens on the room itself.
        step(round(0.75 * fps))

        ffmpeg = subprocess.Popen([
            "ffmpeg", "-y", "-loglevel", "error",
            "-f", "image2pipe", "-framerate", str(fps), "-c:v", "mjpeg", "-i", "-",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", str(args.crf),
            "-pix_fmt", "yuv420p", "-movflags", "+faststart",
            str(out_path),
        ], stdin=subprocess.PIPE)
        print(f"- recording -> {out_path.name}   (Ctrl-C stops early and keeps what's done)\n")

        t_start = time.monotonic()
        cutoff = t_start + args.max_minutes * 60
        tail = None
        while time.monotonic() < cutoff:
            if browser.poll() is not None:
                raise RuntimeError("Chrome exited mid-export.")
            t_frame = time.monotonic()
            done_ms, live = step()
            take_after(done_ms)
            if live:
                run_live()
            if state["finished"]:
                tail = fps if tail is None else tail - 1    # a final second on the room
                if tail <= 0:
                    break
            # Never outrun real time: page assets still load on the wall clock, and
            # running ahead would have pieces open before their textures arrive.
            time.sleep(max(0.0, t_frame + 1.0 / fps - time.monotonic()))
        else:
            print("\n! hit the safety cut-off before the tour finished — keeping what was captured.")
        wall = time.monotonic() - t_start

    except KeyboardInterrupt:
        print("\n- stopped early - finishing the file...")
        wall = None
    finally:
        if cdp:
            try:
                cdp.call("Page.stopScreencast", timeout=5)
            except Exception:
                pass
            cdp.close()
        if ffmpeg:
            try:
                ffmpeg.stdin.close()
            except Exception:
                pass
            ffmpeg.wait(timeout=300)
        browser.terminate()
        try:
            browser.wait(timeout=10)
        except subprocess.TimeoutExpired:
            browser.kill()
        httpd.shutdown()
        shutil.rmtree(profile, ignore_errors=True)

    if not out_path.exists():
        sys.exit("ffmpeg produced no file.")
    secs = state["written"] / fps
    print(f"\nDONE  {out_path}")
    print(f"  {width}x{height} | {fps} fps | {int(secs // 60)}m {int(secs % 60):02d}s "
          f"| {out_path.stat().st_size / 1e6:.1f} MB")
    note = f"  {state['written']} frames, {state['live_s']:.0f}s of it real-time (media embeds)"
    if wall:
        note += f"; took {int(wall // 60)}m {int(wall % 60):02d}s"
    print(note)
    if state["live_spans"]:
        print("  real-time spans: " + ", ".join(f"{a:.1f}-{b:.1f}s" for a, b in state["live_spans"]))
    if state["stale"]:
        at = ", ".join(f"{t:.1f}s" for t in state["stale_at"][:20])
        print(f"  {state['stale']} frames reused the previous paint (Chrome stalled >10s) at: {at}")


if __name__ == "__main__":
    main()
