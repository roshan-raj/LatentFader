"""Offline tests for the proxy: python -m unittest proxy/test_index.py (needs boto3)."""
import json
import os
import unittest
from unittest import mock

os.environ.update(ALLOWED_ORIGINS="http://localhost:5173", MAX_REQUESTS_PER_HOUR="2",
                  RUNPOD_ENDPOINT_ID="ep", RUNPOD_API_KEY="rp_secret", IP_HASH_SALT="salt", AWS_DEFAULT_REGION="us-east-1")
import index  # noqa: E402
from botocore.exceptions import ClientError  # noqa: E402


class FakeTable:
    def __init__(self):
        self.items = {}

    def update_item(self, Key, ExpressionAttributeValues, **_):
        k = Key["ip_hash"]
        if self.items.get(k, 0) >= ExpressionAttributeValues[":max"]:
            raise ClientError({"Error": {"Code": "ConditionalCheckFailedException"}}, "UpdateItem")
        self.items[k] = self.items.get(k, 0) + 1


def event(body, method="POST", origin="http://localhost:5173", ip="1.2.3.4"):
    return {"headers": {"Origin": origin} if origin else {}, "body": json.dumps(body) if isinstance(body, dict) else body,
            "requestContext": {"http": {"method": method, "path": "/generate", "sourceIp": ip}}}


class ProxyTests(unittest.TestCase):
    def setUp(self):
        index._table = FakeTable()
        self.rp = mock.patch.object(index, "call_runpod", return_value=(200, {"steered_output": "x"})).start()

    def tearDown(self):
        mock.patch.stopall()

    def test_preflight(self):
        r = index.handler(event(None, "OPTIONS"), None)
        self.assertEqual(r["statusCode"], 204)
        self.assertEqual(r["headers"]["Access-Control-Allow-Origin"], "http://localhost:5173")

    def test_bad_origin(self):
        self.assertEqual(index.handler(event({"prompt": "hi"}, origin="https://evil.example"), None)["statusCode"], 403)

    def test_validation(self):
        self.assertEqual(index.handler(event("not json"), None)["statusCode"], 400)
        self.assertEqual(index.handler(event({"prompt": " "}), None)["statusCode"], 400)
        self.assertEqual(index.handler(event({"prompt": "x" * 501}), None)["statusCode"], 400)
        self.assertEqual(index.handler(event({"prompt": "hi", "sliders": {"humor": "lots"}}), None)["statusCode"], 400)

    def test_clamp_and_relay(self):
        r = index.handler(event({"prompt": "hi", "sliders": {"humor": 999, "conciseness": -3.5}}), None)
        self.assertEqual(r["statusCode"], 200)
        sent = self.rp.call_args[0][0]
        self.assertEqual(sent["sliders"], {"humor": 60.0, "conciseness": -3.5})
        self.assertNotIn("rp_secret", r["body"])

    def test_rate_limit(self):
        for _ in range(2):
            self.assertEqual(index.handler(event({"prompt": "hi"}), None)["statusCode"], 200)
        r = index.handler(event({"prompt": "hi"}), None)
        self.assertEqual(r["statusCode"], 429)
        self.assertGreater(int(r["headers"]["Retry-After"]), 0)
        self.assertEqual(index.handler(event({"prompt": "hi"}, ip="5.6.7.8"), None)["statusCode"], 200)

    def test_ssm_secrets(self):
        ssm = mock.MagicMock()
        ssm.get_parameters.return_value = {"InvalidParameters": [], "Parameters": [
            {"Name": f"/lf/prod/{n}", "Value": f"v-{n}"} for n in index.SECRET_NAMES]}
        with mock.patch.object(index, "SSM_PREFIX", "/lf/prod/"), mock.patch.object(index, "_secrets", None), \
                mock.patch("boto3.client", return_value=ssm):
            self.assertEqual(index.secrets()["RUNPOD_API_KEY"], "v-RUNPOD_API_KEY")
            self.assertNotIn("WithDecryption", ssm.get_parameters.call_args.kwargs)

    def test_missing_secrets_is_500(self):
        with mock.patch.object(index, "_secrets", None), mock.patch.dict(os.environ, {"RUNPOD_API_KEY": ""}):
            self.assertEqual(index.handler(event({"prompt": "hi"}), None)["statusCode"], 500)

    def test_runpod_unwrap(self):
        mock.patch.stopall()
        resp = mock.MagicMock()
        resp.__enter__.return_value.read.return_value = json.dumps(
            {"status": "COMPLETED", "output": {"steered_output": "ok"}}).encode()
        with mock.patch("urllib.request.urlopen", return_value=resp):
            self.assertEqual(index.call_runpod({"prompt": "hi"}), (200, {"steered_output": "ok"}))
        resp.__enter__.return_value.read.return_value = json.dumps({"status": "IN_QUEUE"}).encode()
        with mock.patch("urllib.request.urlopen", return_value=resp):
            self.assertEqual(index.call_runpod({"prompt": "hi"})[0], 504)
        resp.__enter__.return_value.read.return_value = json.dumps(
            {"status": "COMPLETED", "output": {"client_error": "prompt is required", "status": 400}}).encode()
        with mock.patch("urllib.request.urlopen", return_value=resp):
            self.assertEqual(index.call_runpod({"prompt": "hi"}), (400, {"error": "prompt is required"}))
        resp.__enter__.return_value.read.return_value = json.dumps({"status": "FAILED", "error": "boom"}).encode()
        with mock.patch("urllib.request.urlopen", return_value=resp):
            self.assertEqual(index.call_runpod({"prompt": "hi"})[0], 502)


if __name__ == "__main__":
    unittest.main()
