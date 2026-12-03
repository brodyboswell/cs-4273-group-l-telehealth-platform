"""Run with:  python -m unittest test_transcript_client   (inside voice-agent/)"""
import json
import os
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer

import transcript_client
from transcript_client import append_entry, read_transcript

SECRET = "test-secret-0123456789abcdef"


class FakeNext(BaseHTTPRequestHandler):
    sessions: dict = {}
    seen_headers: list = []

    def log_message(self, *args):  # keep test output quiet
        pass

    def _reply(self, status, body):
        data = json.dumps(body).encode("utf8")
        self.send_response(status)
        self.send_header("content-type", "application/json")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        FakeNext.seen_headers.append(self.headers.get("x-voice-agent-secret"))
        session_id = self.path.split("sessionId=")[-1]
        if session_id not in self.sessions:
            return self._reply(404, {"error": "Practice session not found."})
        return self._reply(200, {"transcript": self.sessions[session_id]})

    def do_POST(self):
        FakeNext.seen_headers.append(self.headers.get("x-voice-agent-secret"))
        body = json.loads(self.rfile.read(int(self.headers["content-length"])))
        t = self.sessions.get(body["sessionId"])
        if t is None:
            return self._reply(404, {"error": "missing"})
        if t.get("endedAt"):
            return self._reply(409, {"error": "This practice session has ended."})
        entry = {"seq": len(t["entries"]) + 1, **body}
        t["entries"].append(entry)
        return self._reply(200, {"entry": entry})


class TranscriptClientTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = HTTPServer(("127.0.0.1", 0), FakeNext)
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        os.environ["NEXTJS_BASE_URL"] = f"http://127.0.0.1:{cls.server.server_port}"
        os.environ["VOICE_AGENT_SECRET"] = SECRET

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()

    def setUp(self):
        FakeNext.sessions = {
            "s-open-123": {"entries": [], "ownerId": "u1"},
            "s-ended-123": {"entries": [], "endedAt": "2026-12-01T00:00:00Z"},
        }
        FakeNext.seen_headers = []

    def test_reads_and_appends_with_the_agent_secret(self):
        self.assertTrue(append_entry("s-open-123", "learner", "  hi  "))
        self.assertTrue(
            append_entry("s-open-123", "virtual_client", "hey", model="m", latency_ms=12.6)
        )
        t = read_transcript("s-open-123")
        self.assertFalse(t.ended)
        self.assertEqual([e["text"] for e in t.entries], ["hi", "hey"])
        self.assertEqual(t.entries[1]["latencyMs"], 13)
        self.assertEqual(set(FakeNext.seen_headers), {SECRET})

    def test_missing_and_ended_sessions(self):
        self.assertIsNone(read_transcript("s-missing-123"))
        self.assertTrue(read_transcript("s-ended-123").ended)
        self.assertFalse(append_entry("s-ended-123", "learner", "late"))
        with self.assertRaises(transcript_client.TranscriptError):
            append_entry("s-missing-123", "learner", "x")

    def test_long_text_is_trimmed_to_the_server_limit(self):
        append_entry("s-open-123", "learner", "x" * 5000)
        self.assertEqual(len(FakeNext.sessions["s-open-123"]["entries"][0]["text"]), 2000)


if __name__ == "__main__":
    unittest.main()
