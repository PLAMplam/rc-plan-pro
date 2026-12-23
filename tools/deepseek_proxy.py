#!/usr/bin/env python3
"""
Local CORS Proxy for RC Plan Pro <-> DeepSeek API (default model: deepseek-flash / V4.1-Flash-1214)

Zero external dependencies (Python 3 standard library only).

Usage:
    export DEEPSEEK_API_KEY="sk-your-deepseek-api-key"
    python3 tools/deepseek_proxy.py

Then in RC Plan Pro -> AI Agent -> DeepSeek AI -> Settings:
    Click "Local Proxy" (sets Base URL to http://127.0.0.1:8787)
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

UPSTREAM_BASE = os.environ.get("DEEPSEEK_BASE_URL", "https://api.deepseek.com").rstrip("/")
DEFAULT_MODEL = os.environ.get("DEEPSEEK_DEFAULT_MODEL", "deepseek-flash")


class DeepSeekProxyHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def _send_cors_headers(self) -> None:
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")

    def _send_json(self, status: int, payload: dict) -> None:
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self._send_cors_headers()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self._send_cors_headers()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self) -> None:
        if self.path.rstrip("/") in ("", "/health"):
            self._send_json(
                200,
                {
                    "ok": True,
                    "service": "rc-plan-pro-deepseek-proxy",
                    "upstream": f"{UPSTREAM_BASE}/chat/completions",
                    "default_model": DEFAULT_MODEL,
                    "env_key_configured": bool(os.environ.get("DEEPSEEK_API_KEY")),
                },
            )
            return
        self._send_json(404, {"error": {"message": f"Unknown path: {self.path}"}})

    def do_POST(self) -> None:
        path = self.path.rstrip("/")
        if path not in ("/chat/completions", "/v1/chat/completions"):
            self._send_json(404, {"error": {"message": f"Unsupported endpoint: {self.path}"}})
            return

        content_len = int(self.headers.get("Content-Length", "0") or "0")
        raw_body = self.rfile.read(content_len) if content_len > 0 else b"{}"
        try:
            body_obj = json.loads(raw_body.decode("utf-8"))
        except json.JSONDecodeError as exc:
            self._send_json(400, {"error": {"message": f"Invalid JSON body: {exc}"}})
            return

        if not body_obj.get("model"):
            body_obj["model"] = DEFAULT_MODEL  # ใช้ชื่อนี้เพื่อเข้าถึง V4.1-Flash-1214 อัตโนมัติ

        auth_header = self.headers.get("Authorization", "").strip()
        env_key = os.environ.get("DEEPSEEK_API_KEY", "").strip()
        if not auth_header and env_key:
            auth_header = f"Bearer {env_key}"

        if not auth_header:
            self._send_json(
                401,
                {
                    "error": {
                        "message": "Missing DeepSeek API Key. Set DEEPSEEK_API_KEY env var or enter key in RC Plan Pro."
                    }
                },
            )
            return

        upstream_url = f"{UPSTREAM_BASE}/chat/completions"
        is_stream = bool(body_obj.get("stream", False))
        encoded_payload = json.dumps(body_obj, ensure_ascii=False).encode("utf-8")

        req = urllib.request.Request(
            upstream_url,
            data=encoded_payload,
            method="POST",
            headers={
                "Content-Type": "application/json",
                "Authorization": auth_header,
                "Accept": "text/event-stream" if is_stream else "application/json",
            },
        )

        try:
            with urllib.request.urlopen(req, timeout=180) as resp:
                status = resp.status
                ctype = resp.headers.get("Content-Type", "application/json; charset=utf-8")
                if is_stream and "text/event-stream" in ctype.lower():
                    self.send_response(status)
                    self._send_cors_headers()
                    self.send_header("Content-Type", "text/event-stream; charset=utf-8")
                    self.send_header("Cache-Control", "no-cache")
                    self.send_header("Connection", "close")
                    self.end_headers()
                    self.close_connection = True
                    while True:
                        chunk = resp.read(1024)
                        if not chunk:
                            break
                        self.wfile.write(chunk)
                        self.wfile.flush()
                else:
                    data = resp.read()
                    self.send_response(status)
                    self._send_cors_headers()
                    self.send_header("Content-Type", ctype)
                    self.send_header("Content-Length", str(len(data)))
                    self.end_headers()
                    self.wfile.write(data)
        except urllib.error.HTTPError as err:
            err_body = err.read()
            self.send_response(err.code)
            self._send_cors_headers()
            self.send_header("Content-Type", err.headers.get("Content-Type", "application/json; charset=utf-8"))
            self.send_header("Content-Length", str(len(err_body)))
            self.end_headers()
            self.wfile.write(err_body)
        except Exception as exc:
            self._send_json(502, {"error": {"message": f"Upstream connection failed: {exc}"}})


def main() -> None:
    parser = argparse.ArgumentParser(description="Local DeepSeek API CORS Proxy for RC Plan Pro")
    parser.add_argument("--host", default="127.0.0.1", help="Bind host (default: 127.0.0.1)")
    parser.add_argument("--port", type=int, default=8787, help="Bind port (default: 8787)")
    args = parser.parse_args()

    server = ThreadingHTTPServer((args.host, args.port), DeepSeekProxyHandler)
    key_status = "SET (env)" if os.environ.get("DEEPSEEK_API_KEY") else "NOT SET (will use browser key)"
    print(f"RC Plan Pro DeepSeek Proxy listening on http://{args.host}:{args.port}")
    print(f"  Upstream     : {UPSTREAM_BASE}/chat/completions")
    print(f"  Default Model: {DEFAULT_MODEL}")
    print(f"  API Key      : {key_status}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down DeepSeek proxy...")
        server.server_close()


if __name__ == "__main__":
    main()
