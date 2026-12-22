"""Local dev server:  python serve.py [port]   (default 8080, serves public/)

Like `python -m http.server`, but every file is revalidated on load. The plain server sends no cache
headers, so browsers guess a lifetime and mix old modules with new ones after an edit.
"""
import functools
import http.server
import pathlib
import sys


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
    root = pathlib.Path(__file__).resolve().parent / 'public'
    print(f'http://localhost:{port}/', flush=True)
    http.server.test(functools.partial(Handler, directory=str(root)), http.server.ThreadingHTTPServer, port=port)
