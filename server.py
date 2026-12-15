"""Serve the dashboard locally with an optional default cluster address."""

import argparse
import http.client
import secrets
import shutil
import threading
from collections import OrderedDict
import json
import re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

parser = argparse.ArgumentParser()
parser.add_argument("--endpoint", help="Default cluster address for browser connections")
parser.add_argument("--allow-endpoint", action="append", default=[], help="Restrict forwarding to this exact endpoint (repeatable)")
parser.add_argument("--port", type=int, default=8765)
parser.add_argument("--bind", default="127.0.0.1", help="Listening address")
parser.add_argument(
    "--frame-origin",
    action="append",
    default=[],
    help="Allowed embedding origin (repeatable)",
)
parser.add_argument(
    "--public-origin", help="External origin when serving behind a reverse proxy"
)
args = parser.parse_args()
for origin in args.frame_origin + ([args.public_origin] if args.public_origin else []):
    if not re.fullmatch(r"https?://[A-Za-z0-9.-]+(?::[0-9]+)?", origin):
        parser.error("frame-origin must be an exact HTTP(S) origin")
ancestors = " ".join(["'self'", *args.frame_origin])

def parse_endpoint(value):
    if not isinstance(value, str) or len(value) > 2048 or re.search(r"[\s\\?#\x00-\x1f]", value):
        raise ValueError("Invalid endpoint")
    target = urlsplit(value)
    if (target.scheme not in {"http", "https"} or not target.hostname
            or target.username is not None or target.password is not None or target.port == 0
            or any(part in {".", ".."} for part in unquote(target.path).split("/"))):
        raise ValueError("Invalid endpoint")
    return target


allowed = set(args.allow_endpoint)
if args.public_origin and not allowed:
    if args.endpoint:
        allowed.add(args.endpoint)
    else:
        parser.error("--public-origin requires --allow-endpoint or --endpoint")
try:
    allowed = {parse_endpoint(value.rstrip("/")) for value in allowed}
    if args.endpoint:
        parse_endpoint(args.endpoint)
except ValueError as error:
    parser.error(str(error))

connections = OrderedDict()
connection_lock = threading.Lock()
root = Path(__file__).resolve().parent
files = {
    "/": ("index.html", "text/html"),
    "/form.js": ("form.js", "text/javascript"),
    "/app.js": ("app.js", "text/javascript"),
    "/style.css": ("style.css", "text/css"),
}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, status, data, mime="application/json"):
        self.send_response(status)
        self.send_header("Content-Type", mime + "; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header(
            "Content-Security-Policy",
            f"default-src 'self'; connect-src 'self' http: https:; frame-ancestors {ancestors}; base-uri 'none'",
        )
        self.end_headers()
        self.wfile.write(data)

    def read_body(self, maximum):
        length = int(self.headers.get("Content-Length", "0"))
        if not 0 <= length <= maximum or self.headers.get("Transfer-Encoding"):
            raise ValueError("Invalid request length")
        return self.rfile.read(length)

    def connect_cluster(self):
        try:
            doc = json.loads(self.read_body(8192))
            target = parse_endpoint(doc["endpoint"].rstrip("/"))
        except (KeyError, TypeError, AttributeError, ValueError):
            return self.reply(400, b'{"error":"Invalid endpoint"}')
        if allowed and target not in allowed:
            return self.reply(403, b'{"error":"Cluster endpoint is not allowed"}')
        key = secrets.token_urlsafe(32)
        with connection_lock:
            connections[key] = target
            if len(connections) > 4096:
                connections.popitem(last=False)
        self.reply(201, json.dumps({"id": key}).encode())

    def forward(self, route):
        key = self.headers.get("X-Panel-Connection", "")
        with connection_lock:
            target = connections.get(key)
            if target:
                connections.move_to_end(key)
        if not target:
            return self.reply(410, b'{"error":"Connection expired. Reconnect to the cluster."}')
        path = unquote(route.partition("?")[0])
        if (not (path == "/openapi/v3" or re.fullmatch(r"/(?:slurm|slurmdb|util)/v[0-9.]+/[A-Za-z0-9_.,:@+ /=\[\]-]*", path))
                or any(part in {".", ".."} for part in path.split("/"))):
            return self.reply(404, b'{"error":"Unknown API route"}')
        token = self.headers.get("X-SLURM-USER-TOKEN")
        if not token and self.command != "GET":
            return self.reply(401, b'{"error":"Missing token"}')
        try:
            body = self.read_body(16 * 1024 * 1024)
        except ValueError:
            return self.reply(400, b'{"error":"Invalid request length"}')
        headers = {"Accept": "application/json"}
        if token:
            headers["X-SLURM-USER-TOKEN"] = token
        if body:
            headers["Content-Type"] = "application/json"
        transport = http.client.HTTPSConnection if target.scheme == "https" else http.client.HTTPConnection
        upstream = transport(target.hostname, target.port, timeout=25)
        try:
            upstream.request(self.command, target.path.rstrip("/") + route, body=body or None, headers=headers)
            response = upstream.getresponse()
            if 300 <= response.status < 400:
                return self.reply(502, b'{"error":"Unexpected cluster redirect"}')
            self.send_response(response.status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self._headers_sent = True
            shutil.copyfileobj(response, self.wfile)
        except (ValueError, OSError, http.client.HTTPException):
            if not self.wfile.closed and not getattr(self, "_headers_sent", False):
                self.reply(502, b'{"error":"Cluster connection failed"}')
        finally:
            upstream.close()

    def handle_request(self):
        host = self.headers.get("Host", "")
        if args.public_origin:
            port = self.server.server_port
            if host not in {urlsplit(args.public_origin).netloc, f"localhost:{port}", f"127.0.0.1:{port}"}:
                return self.reply(403, b'{"error":"Host does not match --public-origin. Use the configured panel URL or check the proxy Host header."}')
        if self.command == "GET" and urlsplit(self.path).path in files:
            filename, mime = files[urlsplit(self.path).path]
            return self.reply(200, (root / filename).read_bytes(), mime)
        if self.command == "GET" and self.path == "/settings":
            return self.reply(
                200, json.dumps({"endpoint": args.endpoint or "", "forwarding": True}).encode()
            )
        if self.path == "/connections" or self.path.startswith("/api/"):
            origin = self.headers.get("Origin")
            origins = {args.public_origin} if args.public_origin else {"http://" + host, "https://" + host}
            if (origin is not None and origin not in origins) or self.headers.get("X-Panel-Request") != "1":
                return self.reply(403, b'{"error":"Panel request required"}')
            if self.command == "POST" and self.path == "/connections":
                return self.connect_cluster()
            if self.path.startswith("/api/"):
                return self.forward(self.path[4:])
        return self.reply(404, b'{"error":"Unknown route"}')

    do_GET = do_POST = do_PUT = do_PATCH = do_DELETE = handle_request


if __name__ == "__main__":
    print(f"Slurm Panel  http://{args.bind}:{args.port}", flush=True)
    ThreadingHTTPServer((args.bind, args.port), Handler).serve_forever()
