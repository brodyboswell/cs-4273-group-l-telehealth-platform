export const MIN_CLIENT_TURN_THINK_MS = 400;

export function remainingThinkTime(
  startedAt: number,
  now: number,
  minimumMs = MIN_CLIENT_TURN_THINK_MS,
): number {
  return Math.max(0, minimumMs - (now - startedAt));
}

export function waitForMinimumThinkTime(
  startedAt: number,
  minimumMs = MIN_CLIENT_TURN_THINK_MS,
): Promise<void> {
  return new Promise((resolve) => {
    const waitForRemainingTime = () => {
      const remaining = remainingThinkTime(
        startedAt,
        performance.now(),
        minimumMs,
      );
      if (remaining === 0) {
        resolve();
        return;
      }

      // Recheck after waking because browser timers and performance clocks can
      // round at different boundaries and otherwise resolve fractionally early.
      setTimeout(waitForRemainingTime, remaining + 1);
    };
    waitForRemainingTime();
  });
}

/**
 * Human-like pacing for typed replies. The virtual client "reads" the message,
 * then "types" for a time that grows with the length of its answer. The delay
 * only changes when the reply is shown on screen: transcript timestamps and
 * grading are unaffected.
 */
export const READ_PAUSE_MIN_MS = 500;
export const READ_PAUSE_MAX_MS = 1_200;
export const REPLY_BASE_MS = 1_000;
export const REPLY_PER_CHAR_MS = 80;
/** At least this long, so the typing indicator is visible after the read pause. */
export const REPLY_MIN_MS = 1_500;
export const REPLY_MAX_MS = 7_500;
/** Delays vary by up to this fraction either way (0.2 = plus or minus 20%). */
export const REPLY_JITTER = 0.2;

type RandomSource = () => number;

/** How long the client waits before "Jacob is typing…" appears. */
export function readPauseMs(random: RandomSource = Math.random): number {
  return Math.round(
    READ_PAUSE_MIN_MS + random() * (READ_PAUSE_MAX_MS - READ_PAUSE_MIN_MS),
  );
}

/**
 * Total time, from when the learner sent the message, before the reply
 * appears. Count it from the start of the request (see waitForMinimumThinkTime)
 * so it includes the model's own response time instead of adding to it.
 */
export function replyDelayMs(
  replyText: string,
  random: RandomSource = Math.random,
): number {
  const base = REPLY_BASE_MS + REPLY_PER_CHAR_MS * replyText.trim().length;
  const jitter = 1 + (random() * 2 - 1) * REPLY_JITTER;
  return Math.round(
    Math.min(REPLY_MAX_MS, Math.max(REPLY_MIN_MS, base * jitter)),
  );
}