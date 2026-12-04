"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

type TourStep = {
  /** Matches a data-tour attribute; steps without one are centered. */
  target?: string;
  /** Skip the step when its target isn't on screen, such as Voice in browser-only mode. */
  optional?: boolean;
  title: string;
  body: string;
};

function tourSteps(clientName: string): TourStep[] {
  return [
    {
      title: "Welcome to free practice",
      body: `This is the practice room, where you hold a mock telehealth session with ${clientName}, a virtual client. Free practice isn't graded or part of a class. This short tour shows you around.`,
    },
    {
      target: "client-cam",
      title: "Your virtual client",
      body: `This is ${clientName}. Select the picture to read the client's profile: age, background, and what's going on for them. In assignments, your educator chooses the client.`,
    },
    {
      target: "chat",
      title: "Talk with your client",
      body: `The conversation happens here. ${clientName} answers like a real client would, so practice the skills you're learning, such as open questions, reflections, and checking in about feelings.`,
    },
    {
      target: "chat-mode",
      optional: true,
      title: "Voice or text",
      body: "Choose Voice to talk through your microphone, or Text to type. Both are saved in the same conversation, so you can switch anytime.",
    },
    {
      target: "activities",
      title: "Activities",
      body: `In the room, select the whiteboard, the feelings chart, or the chessboard to open an activity. The chat stays beside it, and ${clientName} can see and respond to what you do. You can also drag the objects around the room.`,
    },
    {
      target: "client-control",
      title: "Client control",
      body: `When this is on, ${clientName} can open activities during the conversation. Turn it off if you'd rather choose every activity yourself.`,
    },
    {
      target: "end-session",
      title: "End the session",
      body: "When you're done, select End session. You'll get feedback on your skills, and the transcript is saved in Session logs. In an assignment, ending the session also turns in your attempt.",
    },
    {
      target: "tour-button",
      title: "You're ready",
      body: `Try saying hello to ${clientName} and asking how the week has been. You can replay this tour anytime from the Tour button.`,
    },
  ];
}

const GAP = 12;
const MARGIN = 16;

function findTarget(step: TourStep | undefined): DOMRect | null {
  if (!step?.target) return null;
  const element = document.querySelector(`[data-tour="${step.target}"]`);
  const rect = element?.getBoundingClientRect();
  return rect && rect.width > 0 && rect.height > 0 ? rect : null;
}

function sameRect(a: DOMRect | null, b: DOMRect | null) {
  return a === b || (!!a && !!b && a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height);
}

/** Puts the card beside the target where it fits, otherwise centers it. */
function cardPosition(target: DOMRect | null, card: { width: number; height: number }) {
  const { innerWidth: width, innerHeight: height } = window;
  const clampX = (x: number) => Math.min(Math.max(x, MARGIN), width - card.width - MARGIN);
  const clampY = (y: number) => Math.min(Math.max(y, MARGIN), height - card.height - MARGIN);
  if (!target) return { left: clampX((width - card.width) / 2), top: clampY((height - card.height) / 2) };
  const centeredX = clampX(target.left + target.width / 2 - card.width / 2);
  const centeredY = clampY(target.top + target.height / 2 - card.height / 2);
  if (target.bottom + GAP + card.height + MARGIN <= height) return { left: centeredX, top: target.bottom + GAP };
  if (target.top - GAP - card.height - MARGIN >= 0) return { left: centeredX, top: target.top - GAP - card.height };
  if (target.left - GAP - card.width - MARGIN >= 0) return { left: target.left - GAP - card.width, top: centeredY };
  if (target.right + GAP + card.width + MARGIN <= width) return { left: target.right + GAP, top: centeredY };
  return { left: clampX((width - card.width) / 2), top: clampY((height - card.height) / 2) };
}

export function PracticeTour({ clientName, onClose }: { clientName: string; onClose: () => void }) {
  const steps = tourSteps(clientName);
  const [index, setIndex] = useState(0);
  const [target, setTarget] = useState<DOMRect | null>(null);
  const [cardSize, setCardSize] = useState({ width: 340, height: 220 });
  const cardRef = useRef<HTMLDivElement>(null);
  const step = steps[index];
  const last = index === steps.length - 1;

  const move = useCallback(
    (direction: 1 | -1) => {
      let next = index + direction;
      while (steps[next]?.optional && !findTarget(steps[next])) next += direction;
      if (next >= steps.length) onClose();
      else if (next >= 0) setIndex(next);
    },
    [index, onClose, steps],
  );

  // The room reflows as chat and voice load, so keep re-measuring the highlighted element.
  useLayoutEffect(() => {
    function measure() {
      const rect = findTarget(step);
      setTarget((current) => (sameRect(current, rect) ? current : rect));
      const card = cardRef.current;
      if (card)
        setCardSize((current) =>
          current.width === card.offsetWidth && current.height === card.offsetHeight
            ? current
            : { width: card.offsetWidth, height: card.offsetHeight },
        );
    }
    measure();
    window.addEventListener("resize", measure);
    const timer = window.setInterval(measure, 400);
    return () => {
      window.removeEventListener("resize", measure);
      window.clearInterval(timer);
    };
  }, [step]);

  useEffect(() => {
    cardRef.current?.focus();
  }, [index]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
      else if (event.key === "ArrowRight") move(1);
      else if (event.key === "ArrowLeft") move(-1);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [move, onClose]);

  const position = cardPosition(target, cardSize);
  const pad = 6;

  return (
    <div className="fixed inset-0 z-50" role="presentation">
      {target ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed rounded-xl ring-2 ring-sage transition-all duration-200"
          style={{
            top: target.top - pad,
            left: target.left - pad,
            width: target.width + pad * 2,
            height: target.height + pad * 2,
            boxShadow: "0 0 0 9999px rgba(36, 36, 36, 0.55)",
          }}
        />
      ) : (
        <div aria-hidden="true" className="fixed inset-0 bg-charcoal/55" />
      )}
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="practice-tour-title"
        aria-describedby="practice-tour-body"
        tabIndex={-1}
        className="fixed w-[min(21rem,calc(100vw-2rem))] rounded-2xl bg-cream p-5 text-charcoal shadow-xl outline-none transition-[top,left] duration-200"
        style={position}
      >
        <p className="text-xs font-semibold uppercase tracking-wider text-charcoal/60">
          Tour · {index + 1} of {steps.length}
        </p>
        <h2 id="practice-tour-title" className="mt-1 text-lg font-semibold">
          {step.title}
        </h2>
        <p id="practice-tour-body" className="mt-2 text-sm leading-relaxed text-charcoal/80">
          {step.body}
        </p>
        <div className="mt-5 flex items-center gap-2">
          {!last && (
            <button
              type="button"
              onClick={onClose}
              className="mr-auto text-sm font-medium text-charcoal/70 underline decoration-charcoal/30 underline-offset-4 hover:text-charcoal"
            >
              Skip tour
            </button>
          )}
          {last && <span className="mr-auto" />}
          {index > 0 && (
            <button
              type="button"
              onClick={() => move(-1)}
              className="rounded-full border border-charcoal/25 px-4 py-2 text-sm font-semibold hover:bg-white"
            >
              Back
            </button>
          )}
          <button
            type="button"
            onClick={() => move(1)}
            className="rounded-full bg-charcoal px-4 py-2 text-sm font-semibold text-white hover:bg-charcoal/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sage"
          >
            {last ? "Start practicing" : "Next"}
          </button>
        </div>
      </div>
    </div>
  );
}
