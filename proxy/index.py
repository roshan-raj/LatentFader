"""AWS Lambda Function URL proxy: CORS, validation, per-IP hourly rate limit, RunPod relay.

CORS is handled here, so the Function URL is deployed with `cors: false`
(otherwise AWS would emit duplicate Access-Control-* headers).

Secrets (RUNPOD_API_KEY, RUNPOD_ENDPOINT_ID, IP_HASH_SALT) are read once per
container from SSM Parameter Store under SSM_PREFIX. They are plain `String`
parameters: no SecureString, no KMS. Without SSM_PREFIX (local tests) they fall
back to environment variables.
"""
from __future__ import annotations

import base64
import hashlib
import json
import math
import os
import socket
import time
import urllib.error
import urllib.request

import boto3
from botocore.exceptions import ClientError

SECRET_NAMES = ("RUNPOD_API_KEY", "RUNPOD_ENDPOINT_ID", "IP_HASH_SALT")
SSM_PREFIX = os.environ.get("SSM_PREFIX", "")
RATE_LIMIT_TABLE = os.environ.get("RATE_LIMIT_TABLE", "LatentFaderRateLimits")
MAX_REQUESTS_PER_HOUR = int(os.environ.get("MAX_REQUESTS_PER_HOUR", "15"))
ALLOWED_ORIGINS = {o.strip().rstrip("/") for o in os.environ.get("ALLOWED_ORIGINS", "").split(",") if o.strip()}
SLIDER_LIMIT = float(os.environ.get("SLIDER_LIMIT", "60"))
RUNPOD_TIMEOUT_S = float(os.environ.get("RUNPOD_TIMEOUT_S", "90"))
MAX_PROMPT_CHARS = 500
WINDOW_S = 3600

_table = None
_secrets: dict[str, str] | None = None


def secrets() -> dict[str, str]:
    global _secrets
    if _secrets is None:
        vals = {n: os.environ.get(n, "") for n in SECRET_NAMES}
        if SSM_PREFIX:
            r = boto3.client("ssm").get_parameters(Names=[SSM_PREFIX + n for n in SECRET_NAMES])
            if r.get("InvalidParameters"):
                raise RuntimeError(f"missing SSM parameters: {r['InvalidParameters']}")
            for p in r["Parameters"]:
                vals[p["Name"][len(SSM_PREFIX):]] = p["Value"]
        missing = [n for n, v in vals.items() if not v]
        if missing:
            raise RuntimeError(f"secrets not configured: {missing}")
        _secrets = vals
    return _secrets


def table():
    global _table
    if _table is None:
        _table = boto3.resource("dynamodb").Table(RATE_LIMIT_TABLE)
    return _table


# ---- HTTP helpers ---------------------------------------------------------
def cors_headers(origin: str | None) -> dict:
    h = {"Vary": "Origin"}
    if origin and origin.rstrip("/") in ALLOWED_ORIGINS:
        h.update({
            "Access-Control-Allow-Origin": origin,
            "Access-Control-Allow-Methods": "POST, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type",
            "Access-Control-Expose-Headers": "Retry-After",
            "Access-Control-Max-Age": "600",
        })
    return h


def respond(status: int, body: dict | None, origin: str | None, extra: dict | None = None) -> dict:
    headers = {"Content-Type": "application/json", **cors_headers(origin), **(extra or {})}
    return {"statusCode": status, "headers": headers, "body": json.dumps(body) if body is not None else ""}


# ---- validation -----------------------------------------------------------
def validate(raw: str | None) -> tuple[dict | None, str | None]:
    try:
        body = json.loads(raw or "")
    except (json.JSONDecodeError, TypeError):
        return None, "invalid JSON body"
    if not isinstance(body, dict):
        return None, "body must be a JSON object"
    prompt = body.get("prompt")
    if not isinstance(prompt, str) or not prompt.strip():
        return None, "prompt is required"
    prompt = prompt.strip()
    if len(prompt) > MAX_PROMPT_CHARS:
        return None, f"prompt exceeds {MAX_PROMPT_CHARS} characters"
    sliders_in = body.get("sliders") or {}
    if not isinstance(sliders_in, dict):
        return None, "sliders must be an object"
    sliders = {}
    for k, v in sliders_in.items():
        if not isinstance(k, str) or len(k) > 40:
            continue
        if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v):
            return None, f"slider {k!r} must be a finite number"
        sliders[k] = max(-SLIDER_LIMIT, min(SLIDER_LIMIT, float(v)))
    return {"prompt": prompt, "sliders": sliders, "compare_baseline": bool(body.get("compare_baseline", True))}, None


# ---- rate limiting ----------------------------------------------------------
def check_rate_limit(ip: str) -> int | None:
    """Returns None if allowed, else seconds until the current window resets."""
    now = int(time.time())
    bucket = now // WINDOW_S
    reset_at = (bucket + 1) * WINDOW_S
    ip_hash = hashlib.sha256(f"{secrets()['IP_HASH_SALT']}:{ip}".encode()).hexdigest()
    try:
        table().update_item(
            Key={"ip_hash": f"{ip_hash}#{bucket}"},
            UpdateExpression="ADD request_count :one SET expires_at = :exp",
            ConditionExpression="attribute_not_exists(request_count) OR request_count < :max",
            ExpressionAttributeValues={":one": 1, ":max": MAX_REQUESTS_PER_HOUR, ":exp": reset_at + WINDOW_S},
        )
        return None
    except ClientError as e:
        if e.response["Error"]["Code"] == "ConditionalCheckFailedException":
            return max(1, reset_at - now)
        raise


# ---- RunPod relay -----------------------------------------------------------
def call_runpod(payload: dict) -> tuple[int, dict]:
    sec = secrets()
    req = urllib.request.Request(
        f"https://api.runpod.ai/v2/{sec['RUNPOD_ENDPOINT_ID']}/runsync",
        data=json.dumps({"input": payload}).encode(),
        headers={"Authorization": f"Bearer {sec['RUNPOD_API_KEY']}", "Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=RUNPOD_TIMEOUT_S) as r:
            data = json.loads(r.read())
    except (socket.timeout, TimeoutError):
        return 504, {"error": "inference timed out"}
    except urllib.error.HTTPError as e:
        print(f"runpod http {e.code}: {e.read()[:500]!r}")
        return 502, {"error": "inference backend error"}
    except (urllib.error.URLError, json.JSONDecodeError) as e:
        print(f"runpod error: {e!r}")
        return 502, {"error": "inference backend unreachable"}

    status = data.get("status")
    if status == "COMPLETED":
        out = data.get("output") or {}
        # The worker reports bad input as `client_error`: the RunPod SDK would hoist
        # a plain `error` key out of the output and mark the job FAILED.
        if isinstance(out, dict) and out.get("client_error"):
            return 400, {"error": out["client_error"]}
        return 200, out
    if status in ("IN_QUEUE", "IN_PROGRESS"):
        return 504, {"error": "inference still running (cold start?) - try again shortly"}
    print(f"runpod status {status}: {json.dumps(data)[:500]}")
    return 502, {"error": "inference failed"}


# ---- entrypoint -------------------------------------------------------------
def handler(event, _context):
    headers = {k.lower(): v for k, v in (event.get("headers") or {}).items()}
    origin = headers.get("origin")
    http = event.get("requestContext", {}).get("http", {})
    method = http.get("method", "POST")

    if origin and origin.rstrip("/") not in ALLOWED_ORIGINS:
        return respond(403, {"error": "origin not allowed"}, None)
    if method == "OPTIONS":
        return respond(204, None, origin)
    if method != "POST" or http.get("path", "/generate").rstrip("/") not in ("", "/generate"):
        return respond(404, {"error": "not found"}, origin)

    raw = event.get("body")
    if raw and event.get("isBase64Encoded"):
        raw = base64.b64decode(raw).decode("utf-8", "replace")
    payload, err = validate(raw)
    if err:
        return respond(400, {"error": err}, origin)

    try:
        secrets()
    except Exception as e:  # noqa: BLE001 - surface misconfiguration as a clean 500
        print(f"config error: {e}")
        return respond(500, {"error": "server misconfigured"}, origin)

    retry = check_rate_limit(http.get("sourceIp", "unknown"))
    if retry is not None:
        return respond(429, {"error": "hourly quota exceeded", "retry_after": retry}, origin, {"Retry-After": str(retry)})

    status, body = call_runpod(payload)
    return respond(status, body, origin)
