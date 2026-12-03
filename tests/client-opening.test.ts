import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { POST } from "../app/api/chat/route";
import { auth } from "../lib/auth/server";
import { DEFAULT_PERSONA } from "../lib/chat/persona";
import {
  getOrCreateTranscript,
  readTranscript,
} from "../lib/chat/transcriptStore";

let directory: string;
const previous = {
  transcriptDir: process.env.TRANSCRIPT_DIR,
  provider: process.env.LLM_PROVIDER,
  openAiKey: process.env.OPENAI_API_KEY,
};

before(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "client-opening-"));
  process.env.TRANSCRIPT_DIR = directory;
  process.env.LLM_PROVIDER = "openai";
  process.env.OPENAI_API_KEY = "test-key";
});

after(async () => {
  await rm(directory, { recursive: true, force: true });
  restore("TRANSCRIPT_DIR", previous.transcriptDir);
  restore("LLM_PROVIDER", previous.provider);
  restore("OPENAI_API_KEY", previous.openAiKey);
});

function restore(name: string, value: string | undefined) {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

it("returns an opening request instead of trusting false-success provider text", async (t) => {
  t.mock.method(auth, "getUser", async () => ({ id: "opening-owner" }));
  let providerTools: Array<{ function: { name: string } }> = [];
  t.mock.method(
    globalThis,
    "fetch",
    async (
      _input: Parameters<typeof fetch>[0],
      init?: Parameters<typeof fetch>[1],
    ) => {
    const body = JSON.parse(String(init?.body));
    providerTools = body.tools ?? [];
    return Response.json({
      choices: [
        {
          message: {
            content: "The whiteboard is open and I drew a picture.",
            tool_calls: [
              {
                function: {
                  name: "open_activity",
                  arguments: JSON.stringify({ activityId: "whiteboard" }),
                },
              },
              {
                function: {
                  name: "select_mood",
                  arguments: JSON.stringify({
                    moodId: "worried",
                    rationale: "I feel worried.",
                  }),
                },
              },
            ],
          },
        },
      ],
    });
  });

  await getOrCreateTranscript("opening-request-session", DEFAULT_PERSONA, "opening-owner");
  const response = await POST(
    new Request("http://local/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        sessionId: "opening-request-session",
        message: "Can we draw together?",
        opening: {
          enabled: true,
          eligible: true,
          currentActivityId: null,
        },
      }),
    }),
  );

  assert.equal(response.status, 200);
  const data = await response.json();
  assert.ok(providerTools.some((tool) => tool.function.name === "open_activity"));
  assert.equal(data.opening.activityId, "whiteboard");
  assert.match(data.reply.text, /could we open the whiteboard/i);
  assert.doesNotMatch(data.reply.text, /is open|i drew/i);
  assert.equal(data.reply.actions, undefined);
  assert.ok(
    data.transcript.entries.some(
      (entry: { openingRequest?: { activityId?: string } }) =>
        entry.openingRequest?.activityId === "whiteboard",
    ),
  );
  assert.ok(
    data.transcript.entries.some(
      (entry: { speaker: string; text: string }) =>
        entry.speaker === "system" &&
        entry.text.includes('Rejected activity tool call "select_mood"'),
    ),
  );
});

it("does not offer or accept opening tools when client control is off", async (t) => {
  t.mock.method(auth, "getUser", async () => ({ id: "opening-owner" }));
  let providerTools: Array<{ function: { name: string } }> = [];
  t.mock.method(
    globalThis,
    "fetch",
    async (
      _input: Parameters<typeof fetch>[0],
      init?: Parameters<typeof fetch>[1],
    ) => {
      const body = JSON.parse(String(init?.body));
      providerTools = body.tools ?? [];
      return Response.json({
        choices: [
          {
            message: {
              content: "I opened the feelings chart.",
              tool_calls: [
                {
                  function: {
                    name: "open_activity",
                    arguments: JSON.stringify({ activityId: "feelings" }),
                  },
                },
              ],
            },
          },
        ],
      });
    },
  );

  await getOrCreateTranscript("opening-disabled-session", DEFAULT_PERSONA, "opening-owner");
  const response = await POST(
    new Request("http://local/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        sessionId: "opening-disabled-session",
        message: "Can you open the feelings chart?",
        opening: {
          enabled: false,
          eligible: true,
          currentActivityId: null,
        },
      }),
    }),
  );

  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(providerTools.some((tool) => tool.function.name === "open_activity"), false);
  assert.equal(data.opening, undefined);
  assert.match(data.reply.text, /could you open that activity/i);
  assert.doesNotMatch(data.reply.text, /I opened/i);
});

it("suppresses a provider claim that an activity opened without an accepted request", async (t) => {
  t.mock.method(auth, "getUser", async () => ({ id: "opening-owner" }));
  t.mock.method(
    globalThis,
    "fetch",
    async () =>
      Response.json({
        choices: [
          {
            message: {
              content: "The feelings chart is open now.",
              tool_calls: [],
            },
          },
        ],
      }),
  );

  await getOrCreateTranscript("opening-claim-session", DEFAULT_PERSONA, "opening-owner");
  const response = await POST(
    new Request("http://local/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        sessionId: "opening-claim-session",
        message: "Can we use the chart?",
        opening: { enabled: true, eligible: true, currentActivityId: null },
      }),
    }),
  );

  const data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(data.opening, undefined);
  assert.match(data.reply.text, /could you open that activity/i);
  assert.doesNotMatch(data.reply.text, /is open/i);
  assert.ok(
    data.transcript.entries.some(
      (entry: { speaker: string; text: string }) =>
        entry.speaker === "system" &&
        entry.text === "Suppressed an unconfirmed client-opening claim.",
    ),
  );
});

it("records a confirmed opening independently when the activity has no follow-up", async (t) => {
  t.mock.method(auth, "getUser", async () => ({ id: "opening-owner" }));
  t.mock.method(
    globalThis,
    "fetch",
    async () =>
      Response.json({
        choices: [
          {
            message: {
              content: "Could we play chess?",
              tool_calls: [
                {
                  function: {
                    name: "open_activity",
                    arguments: JSON.stringify({ activityId: "chess" }),
                  },
                },
              ],
            },
          },
        ],
      }),
  );

  await getOrCreateTranscript("opening-result-session", DEFAULT_PERSONA, "opening-owner");
  const opened = await POST(
    new Request("http://local/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        sessionId: "opening-result-session",
        message: "Let's play chess.",
        opening: { enabled: true, eligible: true, currentActivityId: null },
      }),
    }),
  );
  const command = (await opened.json()).opening;
  assert.equal(command.followUp, undefined);

  const event = {
    id: "opening-result-chess",
    occurredAt: "2026-12-03T12:02:00.000Z",
    type: "opening_result",
    requestId: command.requestId,
    activityId: "chess",
    outcome: "opened",
    reason: "destination_visible",
    conversationMode: "text",
  };
  const result = await POST(
    new Request("http://local/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        sessionId: "opening-result-session",
        events: [event],
      }),
    }),
  );
  const data = await result.json();
  assert.equal(result.status, 200);
  assert.deepEqual(data.acknowledgedEventIds, [event.id]);
  assert.ok(
    data.transcript.entries.some(
      (entry: {
        platformEvent?: { type: string; outcome?: string; activityId?: string };
      }) =>
        entry.platformEvent?.type === "opening_result" &&
        entry.platformEvent.outcome === "opened" &&
        entry.platformEvent.activityId === "chess",
    ),
  );
});

it("starts the feelings action only after a browser-confirmed ready opening", async (t) => {
  t.mock.method(auth, "getUser", async () => ({ id: "opening-owner" }));
  let providerCalls = 0;
  t.mock.method(
    globalThis,
    "fetch",
    async (
      _input: Parameters<typeof fetch>[0],
      init?: Parameters<typeof fetch>[1],
    ) => {
      providerCalls += 1;
      const body = JSON.parse(String(init?.body));
      const followUp = body.tools?.some(
        (tool: { function: { name: string } }) =>
          tool.function.name === "select_mood",
      );
      return Response.json({
        choices: [
          {
            message: {
              content: null,
              tool_calls: [
                {
                  function: {
                    name: followUp ? "select_mood" : "open_activity",
                    arguments: JSON.stringify(
                      followUp
                        ? {
                            moodId: "worried",
                            rationale: "I feel worried about what might happen.",
                          }
                        : { activityId: "feelings" },
                    ),
                  },
                },
              ],
            },
          },
        ],
      });
    },
  );

  await getOrCreateTranscript("opening-followup-session", DEFAULT_PERSONA, "opening-owner");
  const opened = await POST(
    new Request("http://local/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        sessionId: "opening-followup-session",
        message: "Could we use the feelings chart?",
        opening: { enabled: true, eligible: true, currentActivityId: null },
      }),
    }),
  );
  const openedData = await opened.json();
  const command = openedData.opening;
  assert.equal(command.status, "requested");
  assert.equal(command.followUp.requestId, `opening-followup-${command.requestId}`);
  assert.equal(providerCalls, 1);

  const event = {
    id: "opening-followup-ready-result",
    occurredAt: "2026-12-03T12:00:00.000Z",
    type: "opening_result",
    requestId: command.requestId,
    activityId: "feelings",
    outcome: "opened",
    reason: "destination_visible",
    conversationMode: "text",
  };
  const followUpRequest = {
    sessionId: "opening-followup-session",
    events: [event],
    activityTurn: {
      activity: {
        activityId: "feelings",
        state: { selectedMoodId: null },
      },
      requestId: command.followUp.requestId,
      event: {
        type: "client_opening_followup",
        openingRequestId: command.requestId,
      },
    },
  };
  const followUp = await POST(
    new Request("http://local/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(followUpRequest),
    }),
  );
  const data = await followUp.json();
  assert.equal(followUp.status, 200);
  assert.deepEqual(data.acknowledgedEventIds, [event.id]);
  assert.equal(data.reply.activityTurnId, command.followUp.requestId);
  assert.equal(data.reply.actions[0].tool, "select_mood");
  assert.equal(providerCalls, 2);

  const retry = await POST(
    new Request("http://local/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(followUpRequest),
    }),
  );
  assert.equal(retry.status, 200);
  assert.equal(providerCalls, 2);
});

it("records a refusal without starting the opening follow-up", async (t) => {
  t.mock.method(auth, "getUser", async () => ({ id: "opening-owner" }));
  let providerCalls = 0;
  t.mock.method(
    globalThis,
    "fetch",
    async () => {
      providerCalls += 1;
      return Response.json({
        choices: [
          {
            message: {
              content: "Could we use this chart?",
              tool_calls: [
                {
                  function: {
                    name: "open_activity",
                    arguments: JSON.stringify({ activityId: "feelings" }),
                  },
                },
              ],
            },
          },
        ],
      });
    },
  );

  await getOrCreateTranscript("opening-refused-session", DEFAULT_PERSONA, "opening-owner");
  const opened = await POST(
    new Request("http://local/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        sessionId: "opening-refused-session",
        message: "Open the feelings chart.",
        opening: { enabled: true, eligible: true, currentActivityId: null },
      }),
    }),
  );
  const command = (await opened.json()).opening;
  const event = {
    id: "opening-followup-refused-result",
    occurredAt: "2026-12-03T12:01:00.000Z",
    type: "opening_result",
    requestId: command.requestId,
    activityId: "feelings",
    outcome: "refused",
    reason: "control_disabled",
    conversationMode: "text",
  };
  const response = await POST(
    new Request("http://local/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        sessionId: "opening-refused-session",
        events: [event],
        activityTurn: {
          activity: {
            activityId: "feelings",
            state: { selectedMoodId: null },
          },
          requestId: command.followUp.requestId,
          event: {
            type: "client_opening_followup",
            openingRequestId: command.requestId,
          },
        },
      }),
    }),
  );

  const data = await response.json();
  assert.equal(response.status, 400);
  assert.deepEqual(data.acknowledgedEventIds, [event.id]);
  assert.equal(providerCalls, 1);
  const transcript = await readTranscript("opening-refused-session");
  assert.ok(
    transcript?.entries.some(
      (entry) =>
        entry.platformEvent?.type === "opening_result" &&
        entry.platformEvent.outcome === "refused",
    ),
  );
  assert.equal(
    transcript?.entries.some(
      (entry) =>
        entry.activityEvent?.type === "client_opening_followup",
    ),
    false,
  );
});
