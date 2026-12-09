#!/usr/bin/env python3
# Copyright 2026 HemalTharakaeEranga
# SPDX-License-Identifier: Apache-2.0
"""Hardened local static HTTP server for testing the GitHub Pages deployment.

Enforces production-grade HTTP security headers, strict MIME types, read-only GET/HEAD
methods, and canonical path containment inside the repository root.
"""

from __future__ import annotations

import argparse
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import urllib.parse

PROJECT_ROOT = Path(__file__).resolve().parent.parent

CSP_POLICY = (
    "default-src 'self'; "
    "script-src 'self' 'wasm-unsafe-eval' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net; "
    "style-src 'self'; "
    "img-src 'self' data: blob:; "
    "media-src 'self'; "
    "connect-src 'self' https://cdn.jsdelivr.net; "
    "worker-src 'self' blob:; "
    "object-src 'none'; "
    "base-uri 'self'; "
    "frame-ancestors 'none'; "
    "form-action 'none'"
)


class SecureStaticHandler(SimpleHTTPRequestHandler):
    """Static file handler restricted to PROJECT_ROOT with strict security headers."""

    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".html": "text/html; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".js": "text/javascript; charset=utf-8",
        ".mjs": "text/javascript; charset=utf-8",
        ".py": "text/x-python; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".wasm": "application/wasm",
        ".png": "image/png",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".svg": "image/svg+xml",
        ".mp4": "video/mp4",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(PROJECT_ROOT), **kwargs)

    def end_headers(self) -> None:
        self.send_header("Content-Security-Policy", CSP_POLICY)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        self.send_header("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
        self.send_header("Cross-Origin-Opener-Policy", "same-origin")
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def _is_safe_path(self) -> bool:
        parsed = urllib.parse.urlsplit(self.path)
        rel = urllib.parse.unquote(parsed.path).lstrip("/")
        # Block hidden dot-directories like .git or .github from local HTTP serving
        parts = Path(rel).parts
        if any(part.startswith(".") for part in parts):
            return False
        resolved = (PROJECT_ROOT / rel).resolve()
        return resolved == PROJECT_ROOT or PROJECT_ROOT in resolved.parents

    def do_GET(self) -> None:
        if not self._is_safe_path():
            self.send_error(HTTPStatus.FORBIDDEN, "Access denied")
            return
        super().do_GET()

    def do_HEAD(self) -> None:
        if not self._is_safe_path():
            self.send_error(HTTPStatus.FORBIDDEN, "Access denied")
            return
        super().do_HEAD()

    def do_POST(self) -> None:
        self.send_error(HTTPStatus.METHOD_NOT_ALLOWED, "Read-only static server")


def main() -> None:
    parser = argparse.ArgumentParser(description="Run hardened local dev server for Shadow Blade.")
    parser.add_argument("--host", default="127.0.0.1", help="Bind address (default: 127.0.0.1)")
    parser.add_argument("--port", type=int, default=8080, help="TCP port (default: 8080)")
    args = parser.parse_args()

    server = ThreadingHTTPServer((args.host, args.port), SecureStaticHandler)
    print(f"Shadow Blade secure dev server listening on http://{args.host}:{args.port}/")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down server.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
