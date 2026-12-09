"""Local stand-in for the Lambda + RunPod path, so live mode works against your own machine.

Serves POST /generate with the same request/response shape as the Lambda proxy,
but runs the steering model in-process (MPS on Apple Silicon, CUDA, or CPU).
No rate limit, no secrets: it listens on localhost only.

    cd worker && ../ml/.venv/bin/python local_server.py          # port 8000
    # frontend/.env:  VITE_API_URL=http://localhost:8000
    #                 VITE_ENABLE_LIVE_MODE=true
"""
from __future__ import annotations

import json
import os
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import handler as worker  # loads the model once, at import

PORT = int(os.environ.get("PORT", "8000"))
ALLOWED_ORIGINS = {"http://localhost:5173", "http://127.0.0.1:5173"}
_gpu_lock = threading.Lock()  # one generation at a time; MPS does not like concurrent use


class Handler(BaseHTTPRequestHandler):
    def _send(self, status: int, body: dict | None) -> None:
        origin = self.headers.get("Origin")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Vary", "Origin")
        if origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()
        if body is not None:
            self.wfile.write(json.dumps(body).encode())

    def do_OPTIONS(self) -> None:  # noqa: N802
        self._send(204, None)

    def do_POST(self) -> None:  # noqa: N802
        if self.path.rstrip("/") not in ("", "/generate"):
            return self._send(404, {"error": "not found"})
        try:
            body = json.loads(self.rfile.read(int(self.headers.get("Content-Length") or 0)) or b"")
        except json.JSONDecodeError:
            return self._send(400, {"error": "invalid JSON body"})
        if not isinstance(body, dict):
            return self._send(400, {"error": "body must be a JSON object"})

        t0 = time.perf_counter()
        with _gpu_lock:
            out = worker.handler({"input": body})
        if out.get("client_error"):
            return self._send(400, {"error": out["client_error"]})
        print(f"[local] {time.perf_counter() - t0:.1f}s  sliders={out['sliders']}", flush=True)
        self._send(200, out)


if __name__ == "__main__":
    print(f"[local] live mode API on http://localhost:{PORT}/generate", flush=True)
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
