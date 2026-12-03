import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import ChatPage from "../app/practice/[sessionId]/chat/page";

const previousReact = (globalThis as { React?: typeof React }).React;
Object.assign(globalThis, { React });
after(() => {
  if (previousReact) Object.assign(globalThis, { React: previousReact });
  else delete (globalThis as { React?: typeof React }).React;
});

async function renderSession() {
  const { SessionShell } = await import("../components/session/SessionShell");
  const router = { back() {}, forward() {}, refresh() {}, push() {}, replace() {}, prefetch() {} };
  const sessionProps = {
    sessionId: "session-test", name: "Practice", userId: "student",
    children: React.createElement("div", null, "Current activity stays visible"),
  };
  return renderToStaticMarkup(
    React.createElement(AppRouterContext.Provider, { value: router },
      React.createElement(PathnameContext.Provider, { value: "/practice/session-test/feelings" },
        React.createElement(SessionShell, sessionProps))),
  );
}

describe("practice conversation navigation", () => {
  it("defaults saved sessions to Voice and opens chat through a panel control", async () => {
    const html = await renderSession();
    assert.match(html, /aria-pressed="true"[^>]*>Voice<\/button>/);
    assert.match(html, /aria-pressed="false"[^>]*>Text<\/button>/);
    assert.match(html, /<button[^>]*aria-label="Open session chat"[^>]*aria-controls="session-chat-content"/);
    assert.doesNotMatch(html, /href="\/practice\/session-test\/chat"/);
    assert.match(html, /Current activity stays visible/);
    assert.match(html, /<input[^>]*aria-label="Client control"[^>]*checked=""/);
    assert.match(html, /class="session-activity-pane min-w-0 flex-1 overflow-hidden"/);
  });

  it("redirects legacy full-screen chat bookmarks to the practice room", async () => {
    await assert.rejects(ChatPage({ params: Promise.resolve({ sessionId: "session-test" }) }),
      (error: unknown) => error instanceof Error && "digest" in error &&
        typeof error.digest === "string" && error.digest.includes("/practice/session-test;"));
  });
});
