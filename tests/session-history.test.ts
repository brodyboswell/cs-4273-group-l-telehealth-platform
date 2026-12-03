import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { mkdtemp, rm, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { auth } from "../lib/auth/server";
import { appendEntry, createPracticeSession, endPracticeSession, listTranscripts } from "../lib/chat/transcriptStore";
import { setTranscriptDatabaseForTests } from "../lib/chat/transcriptDb";
import { gradeTranscript } from "../lib/grading/grader";
import { feedbackHash, readSavedFeedback, saveFeedback, setFeedbackDatabaseForTests, type FeedbackDatabase } from "../lib/grading/feedbackStore";
import { isGradeReport } from "../lib/grading/validation";
import { POST as gradeSession } from "../app/api/sessions/[sessionId]/grade/route";
import SessionLogsPage from "../app/sessions/page";
import SessionLogPage from "../app/sessions/[sessionId]/page";

// tsx preserves the project’s classic JSX transform outside the Next compiler.
const previousReact = (globalThis as { React?: typeof React }).React;
Object.assign(globalThis, { React });

const previous = { mode: process.env.PRACTICE_STORAGE, dir: process.env.TRANSCRIPT_DIR, provider: process.env.LLM_PROVIDER };
let directory: string;
before(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "session-history-"));
  process.env.PRACTICE_STORAGE = "file";
  process.env.TRANSCRIPT_DIR = directory;
  process.env.LLM_PROVIDER = "mock";
});
after(async () => {
  if (previousReact) Object.assign(globalThis, { React: previousReact });
  else delete (globalThis as { React?: typeof React }).React;
  setFeedbackDatabaseForTests(null);
  await rm(directory, { recursive: true, force: true });
  for (const [key, value] of [["PRACTICE_STORAGE", previous.mode], ["TRANSCRIPT_DIR", previous.dir], ["LLM_PROVIDER", previous.provider]]) {
    if (value === undefined) delete process.env[key!]; else process.env[key!] = value;
  }
});
const grade = (sessionId: string) => gradeSession(new Request(`http://localhost/api/sessions/${sessionId}/grade`, { method: "POST" }), { params: Promise.resolve({ sessionId }) });

describe("saved session history", () => {
  it("saves the displayed grade, returns it unchanged on retry, and preserves it after ending", async context => {
    context.mock.method(auth, "getUser", async () => ({ id: "history-owner" }));
    const transcript = await createPracticeSession("history-owner", "Saved practice", "save-grade");
    const response = await grade(transcript.sessionId);
    assert.equal(response.status, 200);
    const first = (await response.json()).report;
    assert.ok(isGradeReport(first));
    assert.deepEqual((await (await grade(transcript.sessionId)).json()).report, first);
    await endPracticeSession(transcript.sessionId, "history-owner");
    const saved = await readSavedFeedback(transcript.sessionId, "history-owner");
    assert.deepEqual(saved?.report, first);
    assert.equal(saved?.transcriptEntryCount, transcript.entries.length);
    assert.equal(await readSavedFeedback(transcript.sessionId, "another-owner"), null);
    const html = renderToStaticMarkup(await SessionLogPage({ params: Promise.resolve({ sessionId: transcript.sessionId }) }));
    assert.match(html, /Saved feedback/);
    assert.match(html, /Completed/);
    assert.match(html, /Download transcript/);
    assert.match(html, /Practice session ended/);
  });

  it("preserves separate snapshots and returns the first result on concurrent saves", async () => {
    const transcript = await createPracticeSession("snapshots-owner", "Snapshot practice", "snapshots");
    const report = await gradeTranscript(transcript);
    const [first, retry] = await Promise.all([
      saveFeedback(transcript, report),
      saveFeedback(transcript, { ...report, strengths: ["Different concurrent output"] }),
    ]);
    assert.deepEqual(first, retry);
    const oldHash = feedbackHash(transcript);
    await appendEntry(transcript, "learner", "A later turn");
    assert.equal(await readSavedFeedback(transcript.sessionId, "snapshots-owner", feedbackHash(transcript)), null);
    const later = await saveFeedback(transcript, await gradeTranscript(transcript));
    assert.notEqual(later.transcriptHash, oldHash);
    assert.deepEqual(await readSavedFeedback(transcript.sessionId, "snapshots-owner", oldHash), first);
    assert.deepEqual(await readSavedFeedback(transcript.sessionId, "snapshots-owner"), later);
  });

  it("does not reveal foreign or ownerless sessions through pages or grading", async context => {
    const transcript = await createPracticeSession("private-owner", "Private practice", "private");
    context.mock.method(auth, "getUser", async () => ({ id: "other-owner" }));
    assert.equal((await grade(transcript.sessionId)).status, 404);
    await assert.rejects(SessionLogPage({ params: Promise.resolve({ sessionId: transcript.sessionId }) }), /NEXT_HTTP_ERROR_FALLBACK;404/);
    const html = renderToStaticMarkup(await SessionLogsPage({ searchParams: Promise.resolve({}) }));
    assert.doesNotMatch(html, /Private practice/);
    assert.match(html, /No saved sessions yet/);
  });

  it("lists paginated history without losing older sessions, and renders legacy feedback absence", async context => {
    context.mock.method(auth, "getUser", async () => ({ id: "pages-owner" }));
    const ids: string[] = [];
    for (let i = 0; i < 22; i++) ids.push((await createPracticeSession("pages-owner", `History ${i}`, `page-${i}`)).sessionId);
    const first = await listTranscripts("pages-owner", { offset: 0, limit: 20 });
    const second = await listTranscripts("pages-owner", { offset: 20, limit: 20 });
    assert.equal(first.length, 20);
    assert.equal(second.length, 2);
    assert.equal(new Set([...first, ...second].map(row => row.sessionId)).size, 22);
    const html = renderToStaticMarkup(await SessionLogsPage({ searchParams: Promise.resolve({}) }));
    assert.match(html, /Older sessions/);
    const detail = renderToStaticMarkup(await SessionLogPage({ params: Promise.resolve({ sessionId: ids[0] }) }));
    assert.match(detail, /No feedback was saved/);
    assert.match(detail, /Not ended/);
    assert.doesNotMatch(detail, /Resume session/);
  });

  it("requires login for history pages and grading", async context => {
    context.mock.method(auth, "getUser", async () => null);
    assert.equal((await grade("signed-out-session")).status, 401);
    await assert.rejects(SessionLogsPage({ searchParams: Promise.resolve({}) }), /NEXT_REDIRECT/);
    await assert.rejects(SessionLogPage({ params: Promise.resolve({ sessionId: "signed-out-session" }) }), /NEXT_REDIRECT/);
  });

  it("escapes transcript markup instead of executing it", async context => {
    context.mock.method(auth, "getUser", async () => ({ id: "escape-owner" }));
    const transcript = await createPracticeSession("escape-owner", "Safe viewing", "escape");
    await appendEntry(transcript, "learner", '<script>alert("hello")</script>');
    const html = renderToStaticMarkup(await SessionLogPage({ params: Promise.resolve({ sessionId: transcript.sessionId }) }));
    assert.match(html, /&lt;script&gt;/);
    assert.doesNotMatch(html, /<script>alert/);
  });

  it("reports a feedback write failure and still renders the owned transcript", async context => {
    context.mock.method(auth, "getUser", async () => ({ id: "failed-save-owner" }));
    const transcript = await createPracticeSession("failed-save-owner", "Save failure", "save-failure");
    process.env.PRACTICE_STORAGE = "supabase";
    setTranscriptDatabaseForTests({
      read: async () => transcript,
      insertIfAbsent: async () => {}, append: async () => transcript, listOwned: async () => [transcript],
    });
    setFeedbackDatabaseForTests({ read: async () => null, insert: async () => { throw new Error("Unavailable"); } });
    context.mock.method(console, "error", () => {});
    try {
      const response = await grade(transcript.sessionId);
      assert.equal(response.status, 500);
      assert.match((await response.json()).error, /save feedback/);
      setFeedbackDatabaseForTests({ read: async () => { throw new Error("Unavailable"); }, insert: async () => {} });
      const html = renderToStaticMarkup(await SessionLogPage({ params: Promise.resolve({ sessionId: transcript.sessionId }) }));
      assert.match(html, /Saved feedback could not be loaded/);
      assert.match(html, /Conversation transcript/);
    } finally {
      process.env.PRACTICE_STORAGE = "file";
      setTranscriptDatabaseForTests(null);
      setFeedbackDatabaseForTests(null);
    }
  });

  it("rejects malformed saved reports before displaying them", async () => {
    const transcript = await createPracticeSession("validate-owner", "Validation", "validate");
    const report = await gradeTranscript(transcript);
    assert.ok(isGradeReport(report));
    assert.equal(isGradeReport({ ...report, pointsEarned: 500 }), false);
    assert.equal(isGradeReport({ ...report, criteria: [{ rationale: "incomplete" }] }), false);
    await assert.rejects(saveFeedback(transcript, { ...report, sessionId: "foreign-session" }));
  });

  it("filters database feedback by owner and snapshot and keeps the transcript available on feedback storage failure", async context => {
    const transcript = await createPracticeSession("db-feedback-owner", "Database feedback", "db-feedback");
    const rows = new Map<string, { owner: string; data: unknown }>();
    const fake: FeedbackDatabase = {
      async insert(id, owner, feedback) {
        const key = `${id}:${feedback.transcriptHash}`;
        if (!rows.has(key)) rows.set(key, { owner, data: structuredClone(feedback) });
      },
      async read(id, owner, hash) {
        const row = rows.get(`${id}:${hash}`);
        return row?.owner === owner ? row.data : null;
      },
    };
    setFeedbackDatabaseForTests(fake);
    process.env.PRACTICE_STORAGE = "supabase";
    try {
      const saved = await saveFeedback(transcript, await gradeTranscript(transcript));
      assert.deepEqual(await readSavedFeedback(transcript.sessionId, transcript.ownerId!, saved.transcriptHash), saved);
      assert.equal(await readSavedFeedback(transcript.sessionId, "foreign", saved.transcriptHash), null);
      fake.read = async () => { throw new Error("Storage unavailable"); };
      await assert.rejects(readSavedFeedback(transcript.sessionId, transcript.ownerId!), /Storage unavailable/);
    } finally {
      process.env.PRACTICE_STORAGE = "file";
      setFeedbackDatabaseForTests(null);
    }
    context.mock.method(auth, "getUser", async () => ({ id: "db-feedback-owner" }));
    // Corrupt feedback must not prevent the learner from reviewing their transcript.
    const folder = path.join(directory, "feedback", transcript.sessionId);
    await mkdir(folder, { recursive: true });
    await writeFile(path.join(folder, `${feedbackHash(transcript)}.json`), "corrupt");
    const html = renderToStaticMarkup(await SessionLogPage({ params: Promise.resolve({ sessionId: transcript.sessionId }) }));
    assert.match(html, /Conversation transcript/);
    assert.match(html, /Saved feedback could not be loaded/);
  });
});
