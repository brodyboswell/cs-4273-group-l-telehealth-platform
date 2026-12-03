import assert from "node:assert/strict";
import { it } from "node:test";
import { createBrowserOpening } from "../lib/activities/browserOpening";

it("cancels a pending client opening when control is turned off", () => {
  const source = "/practice/control-session";
  let screen = source;
  let queuedNavigation: string | null = null;
  const navigations: Array<{ path: string; replace: boolean }> = [];
  const opening = createBrowserOpening(
    "control-session",
    () => screen,
    (path, options) => {
      const replace = options?.replace ?? false;
      navigations.push({ path, replace });
      queuedNavigation = path;
    },
  );
  const command = {
    requestId: "cancel-open-1",
    activityId: "whiteboard",
    status: "requested" as const,
    followUp: {
      requestId: "opening-followup-cancel-open-1",
      activityId: "whiteboard",
      openingRequestId: "cancel-open-1",
    },
  };

  opening.open(command);
  assert.equal(queuedNavigation, "/practice/control-session/whiteboard");
  opening.setEnabled(false);

  assert.deepEqual(navigations, [
    { path: "/practice/control-session/whiteboard", replace: false },
    { path: source, replace: true },
  ]);
  screen = queuedNavigation ?? screen;
  opening.observeScreen("whiteboard");
  assert.equal(screen, source);
  assert.equal(opening.successfulOpenings().length, 0);
  assert.ok(
    opening.capture().events.some(
      (event) =>
        event.type === "opening_result" &&
        event.requestId === command.requestId &&
        event.outcome === "refused" &&
        event.reason === "control_disabled",
    ),
  );
  opening.dispose();
});

it("reports success only when the requested activity is registered and visible", () => {
  let screen = "/practice/ready-session/chat";
  const opening = createBrowserOpening("ready-session", () => screen, () => {});
  const command = {
    requestId: "ready-open-1",
    activityId: "feelings",
    status: "requested" as const,
    followUp: {
      requestId: "opening-followup-ready-open-1",
      activityId: "feelings",
      openingRequestId: "ready-open-1",
    },
  };

  opening.open(command);
  screen = "/practice/ready-session/feelings";
  opening.observeScreen(null);
  assert.equal(opening.successfulOpenings().length, 0);
  opening.observeScreen("feelings");
  opening.observeScreen("feelings");

  assert.equal(opening.successfulOpenings().length, 1);
  assert.equal(
    opening.successfulOpenings()[0]?.command.followUp?.requestId,
    command.followUp.requestId,
  );
  assert.equal(
    opening.capture().events.filter(
      (event) => event.type === "opening_result" && event.outcome === "opened",
    ).length,
    1,
  );
  opening.dispose();
});
