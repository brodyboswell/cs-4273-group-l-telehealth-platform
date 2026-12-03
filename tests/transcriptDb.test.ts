import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { DEFAULT_PERSONA } from "../lib/chat/persona";
import {
  setTranscriptDatabaseForTests,
  type TranscriptDatabase,
} from "../lib/chat/transcriptDb";
import {
  appendEntry,
  createPracticeSession,
  endPracticeSession,
  getOrCreateTranscript,
  getOwnedTranscript,
  listTranscripts,
  readTranscript,
  SessionEndedError,
} from "../lib/chat/transcriptStore";
import { usesBrowserSessions } from "../lib/chat/storageMode";
import type { Transcript, TranscriptEntry } from "../lib/chat/types";
import { POST as postAction } from "../app/api/voice/action/route";
import { VOICE_AGENT_SECRET_HEADER } from "../lib/voice/agentAuth";

/** Mirrors the SQL function's behaviour: seq is assigned by the database. */
function memoryDatabase(): TranscriptDatabase & { rows: Map<string, Transcript> } {
  const rows = new Map<string, Transcript>();
  const copy = <T>(value: T): T => structuredClone(value);
  return {
    rows,
    async read(sessionId) {
      const row = rows.get(sessionId);
      return row ? copy(row) : null;
    },
    async insertIfAbsent(transcript) {
      if (!rows.has(transcript.sessionId)) rows.set(transcript.sessionId, copy(transcript));
    },
    async append(sessionId: string, entry: TranscriptEntry, endedAt?: string) {
      const row = rows.get(sessionId);
      if (!row) throw new Error("not found");
      if (row.endedAt) {
        if (endedAt) return copy(row);
        throw new SessionEndedError("Practice session has ended.");
      }
      row.entries.push({ ...copy(entry), seq: row.entries.length + 1 });
      row.updatedAt = entry.timestamp;
      if (endedAt && !row.endedAt) row.endedAt = endedAt;
      return copy(row);
    },
    async listOwned(ownerId) {
      return [...rows.values()].filter((row) => row.ownerId === ownerId).map(copy);
    },
  };
}

const previous = {
  storage: process.env.PRACTICE_STORAGE,
  secret: process.env.VOICE_AGENT_SECRET,
};
let db: ReturnType<typeof memoryDatabase>;

before(() => {
  process.env.PRACTICE_STORAGE = "supabase";
  process.env.VOICE_AGENT_SECRET = "test-voice-agent-secret-0123456789";
  db = memoryDatabase();
  setTranscriptDatabaseForTests(db);
});
after(() => {
  setTranscriptDatabaseForTests(null);
  for (const [name, value] of [
    ["PRACTICE_STORAGE", previous.storage],
    ["VOICE_AGENT_SECRET", previous.secret],
  ] as const) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

describe("Supabase transcript storage", () => {
  it("is a server store, not browser-only", () => {
    assert.equal(usesBrowserSessions(), false);
  });

  it("creates a session once and keeps owners isolated", async () => {
    const first = await createPracticeSession("owner-a", "Practice", "req-1");
    const retry = await createPracticeSession("owner-a", "Practice", "req-1");
    assert.equal(first.sessionId, retry.sessionId);
    assert.equal(db.rows.size, 1);
    assert.equal(first.entries.length, 2);
    await assert.rejects(getOwnedTranscript(first.sessionId, "owner-b"));
  });

  it("keeps every entry in order when two instances append at once", async () => {
    const created = await getOrCreateTranscript("db-race-1", DEFAULT_PERSONA, "owner-a");
    // Two separate copies, like text chat and the voice agent on two servers.
    const chatCopy = (await readTranscript(created.sessionId))!;
    const voiceCopy = (await readTranscript(created.sessionId))!;
    const [a, b] = await Promise.all([
      appendEntry(chatCopy, "learner", "typed"),
      appendEntry(voiceCopy, "learner", "spoken"),
    ]);
    assert.notEqual(a.seq, b.seq);
    const stored = (await readTranscript(created.sessionId))!;
    assert.deepEqual(
      stored.entries.map((entry) => entry.seq),
      [1, 2, 3, 4],
    );
    assert.deepEqual(
      stored.entries.slice(2).map((entry) => entry.text).sort(),
      ["spoken", "typed"],
    );
    // The in-memory copy adopts the database's version.
    assert.equal(voiceCopy.entries.length >= 3, true);
  });

  it("ends a session in the same write and lists only the owner's sessions", async () => {
    await getOrCreateTranscript("db-end-1", DEFAULT_PERSONA, "owner-c", "Ending");
    const ended = await endPracticeSession("db-end-1", "owner-c");
    assert.ok(ended.endedAt);
    const stored = (await readTranscript("db-end-1"))!;
    assert.equal(stored.endedAt, ended.endedAt);
    assert.equal(stored.entries.at(-1)?.text, "Practice session ended.");

    const listed = await listTranscripts("owner-c");
    assert.deepEqual(listed.map((row) => row.sessionId), ["db-end-1"]);
    assert.deepEqual(await listTranscripts(), []);
  });

  it("rejects stale writers after completion and keeps cross-instance End retries idempotent", async () => {
    const transcript = await getOrCreateTranscript("db-close-race", DEFAULT_PERSONA, "close-owner");
    const staleVoice = structuredClone(transcript);
    const staleEnd = structuredClone(transcript);
    const ended = await endPracticeSession(transcript.sessionId, "close-owner");
    await assert.rejects(appendEntry(staleVoice, "learner", "Late speech"), SessionEndedError);
    staleEnd.endedAt = new Date().toISOString();
    await appendEntry(staleEnd, "system", "Practice session ended.");
    const stored = (await readTranscript(transcript.sessionId))!;
    assert.equal(stored.endedAt, ended.endedAt);
    assert.equal(stored.entries.filter(entry => entry.text === "Practice session ended.").length, 1);
    assert.equal(stored.entries.some(entry => entry.text === "Late speech"), false);
  });

  it("lets the voice agent record a tool action in database mode", async () => {
    await getOrCreateTranscript("db-voice-1", DEFAULT_PERSONA, "owner-d");
    const res = await postAction(
      new Request("http://localhost/api/voice/action", {
        method: "POST",
        headers: { [VOICE_AGENT_SECRET_HEADER]: process.env.VOICE_AGENT_SECRET! },
        body: JSON.stringify({
          sessionId: "db-voice-1",
          activity: { activityId: "feelings", state: { selectedMoodId: null } },
          tool: "select_mood",
          input: { moodId: "sad", rationale: "School has been hard." },
        }),
      }),
    );
    assert.equal(res.status, 200);
    const stored = db.rows.get("db-voice-1")!;
    assert.equal(stored.ownerId, "owner-d");
    assert.equal(stored.entries.at(-1)?.actions?.[0]?.tool, "select_mood");
  });
});
