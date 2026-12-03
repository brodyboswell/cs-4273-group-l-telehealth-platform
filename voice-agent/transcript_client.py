"""
transcript_client.py

The voice agent's access to the practice session transcript, through the
Next.js server's /api/voice/transcript route (app/api/voice/transcript/route.ts)
instead of reading and writing transcript files itself. The server stores the
transcript in files locally or in Supabase when hosted, so the agent works the
same on a laptop and on LiveKit Cloud, and it never sees or drops fields it
does not use (ownerId, client, endedAt, ...).

Plain stdlib HTTP, blocking: call these with asyncio.to_thread from the agent.
"""
from __future__ import annotations

import json
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass
from typing import Any, Literal

from next_api import agent_headers, base_url

Speaker = Literal["learner", "virtual_client"]

# Must not exceed MAX_MESSAGE_LENGTH in lib/chat/validation.ts.
MAX_TEXT_LENGTH = 2000


class TranscriptError(Exception):
    pass


@dataclass
class Transcript:
    entries: list[dict[str, Any]]
    ended: bool


def _request(request: urllib.request.Request, timeout: float) -> tuple[int, Any]:
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return response.status, json.loads(response.read().decode("utf8"))
    except urllib.error.HTTPError as err:
        detail = err.read().decode("utf8", errors="replace")
        try:
            detail = json.loads(detail).get("error", detail)
        except (json.JSONDecodeError, AttributeError):
            pass
        return err.code, {"error": str(detail)}
    except Exception as err:  # noqa: BLE001 - surfaced in the agent log
        raise TranscriptError(f"Could not reach {request.full_url}: {err}") from err


def read_transcript(session_id: str, *, timeout: float = 10.0) -> Transcript | None:
    """The session's transcript, or None if the session does not exist."""
    query = urllib.parse.urlencode({"sessionId": session_id})
    url = f"{base_url()}/api/voice/transcript?{query}"
    status, data = _request(urllib.request.Request(url, headers=agent_headers()), timeout)
    if status == 404:
        return None
    if status != 200:
        raise TranscriptError(f"{url} returned {status}: {data.get('error')}")
    transcript = data["transcript"]
    return Transcript(
        entries=list(transcript.get("entries", [])),
        ended=bool(transcript.get("endedAt")),
    )


def append_entry(
    session_id: str,
    speaker: Speaker,
    text: str,
    *,
    model: str | None = None,
    latency_ms: float | None = None,
    timeout: float = 10.0,
) -> bool:
    """Appends one spoken turn. Returns False once the session has ended."""
    body: dict[str, Any] = {
        "sessionId": session_id,
        "speaker": speaker,
        "text": text.strip()[:MAX_TEXT_LENGTH],
    }
    if model is not None:
        body["model"] = model
    if latency_ms is not None:
        body["latencyMs"] = round(latency_ms)
    request = urllib.request.Request(
        f"{base_url()}/api/voice/transcript",
        data=json.dumps(body).encode("utf8"),
        headers=agent_headers(json_body=True),
        method="POST",
    )
    status, data = _request(request, timeout)
    if status == 409:
        return False
    if status != 200:
        raise TranscriptError(f"Saving a turn failed ({status}): {data.get('error')}")
    return True
