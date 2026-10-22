#!/usr/bin/env python3
"""
Export the scripted walkthrough (public/app/tour.js) to a 1080p video file.

    python export_tour.py                       ->  tour-1080p.mp4   (~4:50)
    python export_tour.py --speed 6 --out test.mp4   quick rehearsal export
    python export_tour.py --size 1280x720 --fps 60
    python export_tour.py --headed                   watch it run

Dev-only tooling, like optimize_textures.py — it lives outside public/ and is
never deployed.

No installs: it serves public/ itself, drives the Chrome already on this machine
over the DevTools Protocol, and pipes the captured frames into ffmpeg. Nothing is
screen-recorded — frames come from Chrome's compositor, so other windows, the
cursor and the browser's own UI can never appear in the shot, and the machine is
free to be used while it renders.

Why a real browser and not a headless offline render: the walkthrough plays actual
YouTube and SoundCloud embeds, which only run on wall-clock time in a real page.
So capture is real-time, at the length the tour actually takes.
"""

import argparse
import base64
import functools
import http.server
import json
import os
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


# ── static server ────────────────────────────────────────────────────────────
# Serving public/ ourselves means one command does the whole job, and it also
# keeps the export on 127.0.0.1 where the page is same-origin with its assets.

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


class CDP:
    def __init__(self, url, on_event=None, on_frame=None):
        # Screencast frames are ~0.5 MB of base64 apiece, well over the library's
        # 1 MB default ceiling once a frame is busy — so no limit here.
        self.ws = ws_connect(url, max_size=None, open_timeout=20)
        self.on_event = on_event or (lambda m: None)
        self.on_frame = on_frame or (lambda data, sid: None)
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
        # Screencast frames are ~0.5 MB of base64 each, and json.loads on that —
        # dozens of times a second — costs more than the capture itself. Everything
        # we need is two fields, so lift them out of the raw text and skip the parse.
        if raw.startswith(FRAME_PREFIX):
            i = raw.index('"data":"') + 8
            self.on_frame(raw[i:raw.index('"', i)],
                          int(raw[raw.index('"sessionId":') + 12:].split("}")[0].rstrip(",")))
            return True
        msg = json.loads(raw)
        if "id" in msg:
            self._replies[msg["id"]] = msg
        else:
            self.on_event(msg)
        return True

    def call(self, method, params=None, timeout=30):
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

    def eval(self, expr, timeout=30):
        r = self.call("Runtime.evaluate",
                      {"expression": expr, "returnByValue": True, "awaitPromise": True},
                      timeout=timeout)
        if r.get("exceptionDetails"):
            raise RuntimeError(r["exceptionDetails"].get("text", "evaluate failed"))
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


# ── constant-rate writer ─────────────────────────────────────────────────────
# Chrome emits a screencast frame only when the page actually paints, at whatever
# rate it manages. ffmpeg wants an even cadence. So the newest frame is held, and
# a metronome writes whatever is current on every tick: a repaint-starved moment
# repeats a frame instead of stretching time, and a burst is dropped instead of
# compressing it. The result is exact CFR and a video the same length as the run.

class FrameWriter(threading.Thread):
    def __init__(self, pipe, fps):
        super().__init__(daemon=True)
        self.pipe, self.interval = pipe, 1.0 / fps
        self.latest = None
        self.lock = threading.Lock()
        self.running = True
        self.written = 0

    def set(self, jpeg):
        with self.lock:
            self.latest = jpeg

    def run(self):
        while self.latest is None and self.running:
            time.sleep(0.01)
        next_tick = time.monotonic()
        while self.running:
            with self.lock:
                frame = self.latest
            try:
                self.pipe.write(frame)
                self.written += 1
            except (BrokenPipeError, OSError):
                return
            next_tick += self.interval
            time.sleep(max(0, next_tick - time.monotonic()))

    def stop(self):
        self.running = False
        self.join(timeout=5)


# ── export ───────────────────────────────────────────────────────────────────

def main():
    ap = argparse.ArgumentParser(description="Export the guided tour to a 1080p video.")
    ap.add_argument("--out", default="tour-1080p.mp4", help="output file (default: tour-1080p.mp4)")
    ap.add_argument("--size", default="1920x1080", help="frame size, 16:9 (default: 1920x1080)")
    ap.add_argument("--fps", type=int, default=30, help="output frame rate (default: 30)")
    ap.add_argument("--speed", type=float, default=1.0, help="tour pacing; >1 shortens it (default: 1)")
    ap.add_argument("--crf", type=int, default=16, help="x264 quality, lower is better (default: 16)")
    ap.add_argument("--preset", default="veryfast",
                    help="x264 speed/size trade-off; a slow preset starves Chrome of CPU and "
                         "costs captured frames (default: veryfast)")
    ap.add_argument("--quality", type=int, default=85,
                    help="capture JPEG quality; lower captures faster (default: 85)")
    ap.add_argument("--headless", action="store_true",
                    help="hide the browser window (WARNING: software WebGL, ~11 fps — not for a final export)")
    ap.add_argument("--chrome", help="path to chrome.exe, if it isn't found automatically")
    ap.add_argument("--max-minutes", type=float, default=20, help="safety cut-off (default: 20)")
    args = ap.parse_args()

    width, height = (int(v) for v in args.size.lower().split("x"))
    out_path = Path(args.out).resolve()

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
    flags = [
        chrome,
        f"--remote-debugging-port={dev_port}",
        f"--user-data-dir={profile}",
        f"--window-size={width},{height}",
        "--window-position=0,0",
        # The tour runs on the page's own frame clock, so anything that throttles
        # rAF stretches the capture. These keep it running at full rate even if the
        # window ends up behind something.
        "--disable-background-timer-throttling",
        "--disable-backgrounding-occluded-windows",
        "--disable-renderer-backgrounding",
        # The walkthrough opens video and audio embeds without a human click.
        "--autoplay-policy=no-user-gesture-required",
        "--mute-audio",                      # capture is silent anyway; don't startle anyone
        "--force-device-scale-factor=1",
        "--hide-scrollbars",
        "--no-first-run", "--no-default-browser-check",
        "--disable-features=Translate,MediaRouter",
        "about:blank",
    ]
    if args.headless:
        flags.insert(1, "--headless=new")

    print(f"- serving  {WEB_ROOT}  on :{site_port}")
    print(f"- chrome   {Path(chrome).name} ({'headless' if args.headless else 'headed, GPU'}) at {width}x{height}")
    browser = subprocess.Popen(flags, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    ffmpeg = None
    writer = None
    cdp = None
    state = {"finished": False, "frames": 0, "last_log": ""}

    def on_frame(data_b64, session_id):
        cdp.send("Page.screencastFrameAck", {"sessionId": session_id})
        writer.set(base64.b64decode(data_b64))
        state["frames"] += 1

    def on_event(msg):
        method = msg.get("method")
        if method == "Runtime.consoleAPICalled":
            parts = [a.get("value") for a in msg["params"].get("args", []) if a.get("value") is not None]
            line = " ".join(str(p) for p in parts)
            if line.startswith("[tour"):
                state["last_log"] = line
                print(f"  {line}")
                if "finished" in line:
                    state["finished"] = True

    try:
        # Chrome needs a moment before its DevTools endpoint answers.
        page_ws = None
        for _ in range(100):
            try:
                targets = http_json(dev_port, "/json/list")
                page = next((t for t in targets if t["type"] == "page"), None)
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
        # Pin the viewport to the exact frame size, independent of the window. The
        # app lays its whole HUD out against window.innerWidth/innerHeight, so this
        # is what makes the capture a true 16:9 frame rather than a cropped one.
        cdp.call("Emulation.setDeviceMetricsOverride",
                 {"width": width, "height": height, "deviceScaleFactor": 1, "mobile": False})

        cdp.call("Page.navigate", {"url": url})
        print("- loading the experience...")
        deadline = time.monotonic() + 60
        while time.monotonic() < deadline:
            btn = cdp.eval(
                "(()=>{const b=document.querySelector('#tour-start button');"
                "if(!b)return null;const r=b.getBoundingClientRect();"
                "return [r.left+r.width/2, r.top+r.height/2];})()")
            if btn:
                break
            cdp.pump(0.2)
        else:
            raise RuntimeError("The tour's start button never appeared — is ?tour=1 wired up?")

        ffmpeg_cmd = [
            "ffmpeg", "-y", "-loglevel", "error",
            "-f", "image2pipe", "-framerate", str(args.fps), "-i", "-",
            "-c:v", "libx264", "-preset", args.preset, "-crf", str(args.crf),
            "-pix_fmt", "yuv420p", "-movflags", "+faststart",
            str(out_path),
        ]
        ffmpeg = subprocess.Popen(ffmpeg_cmd, stdin=subprocess.PIPE)
        writer = FrameWriter(ffmpeg.stdin, args.fps)
        writer.start()

        cdp.call("Page.startScreencast", {
            "format": "jpeg", "quality": args.quality,
            "maxWidth": width, "maxHeight": height, "everyNthFrame": 1,
        })

        # A DevTools input event carries real user activation, so this click starts
        # the tour AND unlocks the media embeds exactly as a human click would.
        x, y = btn
        for kind in ("mousePressed", "mouseReleased"):
            cdp.call("Input.dispatchMouseEvent",
                     {"type": kind, "x": x, "y": y, "button": "left", "clickCount": 1})
        print(f"· recording → {out_path.name}   (Ctrl-C to stop early and keep what's done)\n")

        t0 = time.monotonic()
        cutoff = t0 + args.max_minutes * 60
        while not state["finished"] and time.monotonic() < cutoff:
            if browser.poll() is not None:
                raise RuntimeError("Chrome exited mid-export.")
            cdp.pump(0.5)
        if not state["finished"]:
            print("\n! hit the safety cut-off before the tour finished — keeping what was captured.")
        else:
            time.sleep(1.0)        # let the last beat land in the file
        elapsed = time.monotonic() - t0

    except KeyboardInterrupt:
        print("\n· stopped early — finishing the file…")
        elapsed = 0
    finally:
        if cdp:
            try:
                cdp.call("Page.stopScreencast", timeout=5)
            except Exception:
                pass
            cdp.close()
        if writer:
            writer.stop()
        if ffmpeg:
            try:
                ffmpeg.stdin.close()
            except Exception:
                pass
            ffmpeg.wait(timeout=120)
        browser.terminate()
        try:
            browser.wait(timeout=10)
        except subprocess.TimeoutExpired:
            browser.kill()
        httpd.shutdown()
        shutil.rmtree(profile, ignore_errors=True)

    if out_path.exists():
        mb = out_path.stat().st_size / 1e6
        secs = (writer.written / args.fps) if writer else 0
        print(f"\n✓ {out_path}")
        print(f"  {width}x{height} | {args.fps} fps | {int(secs // 60)}m {int(secs % 60)}s | {mb:.1f} MB")
        print(f"  captured {state['frames']} painted frames into {writer.written if writer else 0} video frames")
    else:
        sys.exit("ffmpeg produced no file.")


if __name__ == "__main__":
    main()
