"""Serve the dashboard locally with an optional default cluster address."""

import argparse
import http.client
import json
import re
import secrets
import shutil
import threading
from collections import OrderedDict
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit


def parse_endpoint(value):
    if not isinstance(value, str) or len(value) > 2048 or re.search(r"[\s\\?#\x00-\x1f]", value):
        raise ValueError("Invalid endpoint")
    target = urlsplit(value)
    if (target.scheme not in {"http", "https"} or not target.hostname
            or target.username is not None or target.password is not None or target.port == 0
            or any(part in {".", ".."} for part in unquote(target.path).split("/"))):
        raise ValueError("Invalid endpoint")
    return target


UI_ROOT = Path(__file__).resolve().parents[2] / "packages" / "ui"
STATIC_FILES = {
    "/": ("index.html", "text/html"),
    "/app.js": ("app.js", "text/javascript"),
    "/style.css": ("style.css", "text/css"),
    "/form.js": ("components/form.js", "text/javascript"),
    "/components/form.js": ("components/form.js", "text/javascript"),
    "/i18n/index.js": ("i18n/index.js", "text/javascript"),
    "/i18n/locales/zh-CN.js": ("i18n/locales/zh-CN.js", "text/javascript"),
    "/slurm/client.js": ("slurm/client.js", "text/javascript"),
    "/slurm/openapi.js": ("slurm/openapi.js", "text/javascript"),
    "/slurm/resources.js": ("slurm/resources.js", "text/javascript"),
}


class PanelServer(ThreadingHTTPServer):
    def __init__(
        self, host, port, *, endpoint=None, public_origin=None,
        frame_origins=(), allowed_endpoints=(),
    ):
        self.endpoint = endpoint
        self.public_origin = public_origin
        self.ancestors = " ".join(["'self'", *frame_origins])
        self.allowed_endpoints = frozenset(allowed_endpoints)
        self.connections = OrderedDict()
        self.connection_lock = threading.Lock()
        super().__init__((host, port), Handler)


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
            f"default-src 'self'; connect-src 'self' http: https:; frame-ancestors {self.server.ancestors}; base-uri 'none'",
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
        if self.server.allowed_endpoints and target not in self.server.allowed_endpoints:
            return self.reply(403, b'{"error":"Cluster endpoint is not allowed"}')
        key = secrets.token_urlsafe(32)
        connections = self.server.connections
        with self.server.connection_lock:
            connections[key] = target
            if len(connections) > 4096:
                connections.popitem(last=False)
        self.reply(201, json.dumps({"id": key}).encode())

    def forward(self, route):
        key = self.headers.get("X-Panel-Connection", "")
        connections = self.server.connections
        with self.server.connection_lock:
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
        public_origin = self.server.public_origin
        if public_origin:
            port = self.server.server_port
            if host not in {urlsplit(public_origin).netloc, f"localhost:{port}", f"127.0.0.1:{port}"}:
                return self.reply(403, b'{"error":"Host does not match --public-origin. Use the configured panel URL or check the proxy Host header."}')
        if self.command == "GET" and urlsplit(self.path).path in STATIC_FILES:
            filename, mime = STATIC_FILES[urlsplit(self.path).path]
            return self.reply(200, (UI_ROOT / filename).read_bytes(), mime)
        if self.command == "GET" and self.path == "/settings":
            return self.reply(
                200, json.dumps({"endpoint": self.server.endpoint or "", "forwarding": True}).encode()
            )
        if self.path == "/connections" or self.path.startswith("/api/"):
            origin = self.headers.get("Origin")
            origins = {public_origin} if public_origin else {"http://" + host, "https://" + host}
            if (origin is not None and origin not in origins) or self.headers.get("X-Panel-Request") != "1":
                return self.reply(403, b'{"error":"Panel request required"}')
            if self.command == "POST" and self.path == "/connections":
                return self.connect_cluster()
            if self.path.startswith("/api/"):
                return self.forward(self.path[4:])
        return self.reply(404, b'{"error":"Unknown route"}')

    do_GET = do_POST = do_PUT = do_PATCH = do_DELETE = handle_request


def main():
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
            parser.error("Frame and public origins must be exact HTTP(S) origins")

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

    with PanelServer(
        args.bind,
        args.port,
        endpoint=args.endpoint,
        public_origin=args.public_origin,
        frame_origins=args.frame_origin,
        allowed_endpoints=allowed,
    ) as panel:
        print(f"Slurm Panel  http://{args.bind}:{panel.server_port}", flush=True)
        panel.serve_forever()
