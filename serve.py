"""Serve one Gullpost release on the booth's private loopback origin."""

from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import argparse
import os
import webbrowser

ORIGIN = "127.0.0.1"
PORT = 8765


class BoothHandler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".wasm": "application/wasm",
        ".pck": "application/octet-stream",
        ".js": "text/javascript",
        ".svg": "image/svg+xml",
    }

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


class BoothServer(ThreadingHTTPServer):
    # Game and board ask for many files at once. The default line of 5 turns some away.
    request_queue_size = 128


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=PORT)
    parser.add_argument("--open", action="store_true", help="Open the game in the default browser")
    args = parser.parse_args()
    folder = Path(__file__).resolve().parent
    if not (folder / "index.wasm").is_file():
        parser.exit(2, "Run this server from the exported booth folder.\n")
    os.chdir(folder)
    url = f"http://{ORIGIN}:{args.port}"
    try:
        server = BoothServer((ORIGIN, args.port), BoothHandler)
    except OSError as error:
        parser.exit(2, f"Could not bind {url}: {error}\n")
    print(f"Game: {url}/", flush=True)
    print(f"Board: {url}/board.html", flush=True)
    print("Press Ctrl+C in this terminal to stop.", flush=True)
    if args.open:
        webbrowser.open(f"{url}/")
    with server:
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print("\nBooth stopped.")


if __name__ == "__main__":
    main()
