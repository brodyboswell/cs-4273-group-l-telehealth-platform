import { activityRegistry } from "./catalog";
import type {
  OpeningCommand,
  OpeningContext,
  OpeningResultReason,
  PlatformEvent,
} from "./opening";

export interface SuccessfulOpening {
  command: OpeningCommand;
  conversationMode: "text" | "voice";
}

type Navigate = (path: string, options?: { replace?: boolean }) => void;

const NAVIGATION_TIMEOUT_MS = 15_000;

/** One session-level controller owns client control, navigation and outcomes. */
export function createBrowserOpening(
  sessionId: string,
  pathname: () => string,
  navigate: Navigate,
  conversationMode: () => "text" | "voice" = () => "text",
) {
  const basePath = `/practice/${sessionId}`;
  const activityRoutes = activityRegistry.listActivities();
  let enabled = true;
  let events: PlatformEvent[] = [];
  let pending:
    | {
        command: OpeningCommand;
        sourcePath: string;
        timeout: ReturnType<typeof setTimeout>;
      }
    | null = null;
  const delivered = new Set<string>();
  const completed: SuccessfulOpening[] = [];
  const listeners = new Set<() => void>();

  function notify() {
    listeners.forEach((listener) => listener());
  }

  function context(): OpeningContext {
    const currentPath = pathname();
    const suffix =
      currentPath === basePath
        ? ""
        : currentPath.startsWith(`${basePath}/`)
          ? currentPath.slice(basePath.length)
          : null;
    const currentActivityId =
      activityRoutes.find(({ activityId }) => suffix === `/${activityId}`)
        ?.activityId ?? null;
    const eligible =
      suffix === "" ||
      suffix === "/chat" ||
      activityRoutes.some(({ activityId }) => suffix === `/${activityId}`);

    return { enabled, eligible, currentActivityId };
  }

  function recordOpeningOutcome(
    command: OpeningCommand,
    outcome: "opened" | "refused",
    reason: OpeningResultReason,
  ) {
    events.push({
      id: crypto.randomUUID(),
      occurredAt: new Date().toISOString(),
      type: "opening_result",
      requestId: command.requestId,
      activityId: command.activityId,
      outcome,
      reason,
      conversationMode: conversationMode(),
    });
    if (outcome === "opened")
      completed.push({ command, conversationMode: conversationMode() });
    notify();
  }

  function clearPending() {
    if (!pending) return null;
    const previous = pending;
    clearTimeout(previous.timeout);
    pending = null;
    return previous;
  }

  function refusePending(reason: OpeningResultReason, restoreSource: boolean) {
    const previous = clearPending();
    if (!previous) return;
    if (restoreSource) {
      try {
        // A newer replace navigation supersedes the still-loading client open.
        navigate(previous.sourcePath, { replace: true });
      } catch {
        // The refusal remains visible and recorded even if restoration also fails.
      }
    }
    recordOpeningOutcome(previous.command, "refused", reason);
  }

  return {
    capture() {
      return { opening: context(), events: events.slice(0, 200) };
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setEnabled(value: boolean) {
      if (enabled === value) return;
      enabled = value;
      events.push({
        id: crypto.randomUUID(),
        occurredAt: new Date().toISOString(),
        type: "client_control",
        enabled: value,
      });
      if (!value && pending) refusePending("control_disabled", true);
      else notify();
    },
    acknowledge(ids: readonly string[]) {
      const acknowledged = new Set(ids);
      const remaining = events.filter((event) => !acknowledged.has(event.id));
      if (remaining.length !== events.length) {
        events = remaining;
        notify();
      }
    },
    open(command: OpeningCommand) {
      if (delivered.has(command.requestId)) return;
      delivered.add(command.requestId);

      const current = context();
      if (command.status === "noop") return;
      if (command.activityId === current.currentActivityId) {
        recordOpeningOutcome(command, "refused", "destination_changed");
        return;
      }
      if (!current.enabled || !current.eligible) {
        recordOpeningOutcome(
          command,
          "refused",
          !current.enabled ? "control_disabled" : "screen_ineligible",
        );
        return;
      }
      if (!activityRoutes.some(({ activityId }) => activityId === command.activityId)) {
        recordOpeningOutcome(command, "refused", "invalid_target");
        return;
      }
      if (pending) {
        recordOpeningOutcome(command, "refused", "navigation_pending");
        return;
      }

      const sourcePath = pathname();
      const timeout = setTimeout(() => {
        if (pending?.command.requestId === command.requestId)
          refusePending("navigation_failed", true);
      }, NAVIGATION_TIMEOUT_MS);
      (timeout as ReturnType<typeof setTimeout> & { unref?: () => void }).unref?.();
      pending = { command, sourcePath, timeout };

      try {
        navigate(`${basePath}/${command.activityId}`);
      } catch {
        refusePending("navigation_failed", false);
      }
    },
    observeScreen(readyActivityId: string | null = null) {
      if (!pending) return;
      const current = context();
      if (!current.enabled || !current.eligible) {
        refusePending(
          !current.enabled ? "control_disabled" : "screen_ineligible",
          true,
        );
      } else if (
        current.currentActivityId === pending.command.activityId &&
        readyActivityId === pending.command.activityId
      ) {
        const { command } = clearPending()!;
        recordOpeningOutcome(command, "opened", "destination_visible");
      } else if (
        pathname() !== pending.sourcePath &&
        current.currentActivityId !== pending.command.activityId
      ) {
        refusePending("destination_changed", false);
      }
    },
    successfulOpenings() {
      return completed.map((opening) => ({ ...opening }));
    },
    dispose() {
      clearPending();
      listeners.clear();
    },
  };
}

export type BrowserOpening = ReturnType<typeof createBrowserOpening>;
