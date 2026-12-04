"use client";

import Image from "next/image";
import Link from "next/link";
import { useLocalToday } from "@/components/educator/AssignmentList";
import { PANEL, PRIMARY_BUTTON, SECONDARY_BUTTON } from "@/components/educator/ui";
import { Icon } from "@/components/ui/Icon";
import {
  ASSIGNMENT_STATUS_LABELS,
  countedAttempt,
  formatDueDate,
  GRADE_POLICY_LABELS,
  gradeTotal,
} from "@/lib/educator/validation";
import { CRITERIA, MAX_SCORE_PER_SKILL } from "@/lib/grading/rubric";
import type { StudentAssignment } from "@/lib/student/queries";
import { StartSessionButton } from "./StartSessionButton";

const STATUS_STYLES = {
  not_started: "bg-charcoal/10",
  in_progress: "bg-sage/35",
  completed: "bg-sage/60",
} as const;

export function AssignmentCard({
  assignment,
  archived,
  historyAvailable,
}: {
  assignment: StudentAssignment;
  /** Archived classes keep their grades visible but accept no new attempts. */
  archived: boolean;
  /** False when sessions live only in the browser tab, so there is no saved log to open. */
  historyAvailable: boolean;
}) {
  const today = useLocalToday();
  const { client, status, attempts, maxAttempts } = assignment;
  const overdue = today !== null && status !== "completed" && assignment.dueDate < today;
  const latest = attempts[attempts.length - 1] ?? null;
  const open = latest && latest.completedAt === null && latest.sessionId ? latest : null;
  const used = attempts.length;
  const canStartNew = !archived && !open && used < maxAttempts;
  const counted = countedAttempt(attempts, assignment.gradePolicy);
  const total = gradeTotal(counted?.scores ?? null);
  const finished = attempts.filter((attempt) => attempt.completedAt !== null || attempt.scores !== null);

  return (
    <article className={`${PANEL} overflow-hidden`}>
      <header className="flex flex-wrap items-start gap-4 px-5 py-4">
        <Image
          src={client.avatar}
          alt=""
          width={56}
          height={56}
          className="h-14 w-14 shrink-0 rounded-full border border-charcoal/15 bg-cream"
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="break-words text-lg font-semibold">Practice with {client.name}</h3>
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${STATUS_STYLES[status]}`}>
              {ASSIGNMENT_STATUS_LABELS[status]}
            </span>
          </div>
          <p className="mt-0.5 text-sm text-charcoal/70">
            Age {client.age}
            {client.gender !== "Prefer not to say" && ` · ${client.gender}`}
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-charcoal/70">
            <Icon name="calendar" className="h-3.5 w-3.5" />
            Due {formatDueDate(assignment.dueDate)}
            {overdue && (
              <span className="rounded-full bg-terracotta/20 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-charcoal">
                Past due
              </span>
            )}
          </p>
          <p className="mt-1 text-sm text-charcoal/70">
            {maxAttempts === 1
              ? "1 attempt"
              : `${used} of ${maxAttempts} attempts used · your ${GRADE_POLICY_LABELS[assignment.gradePolicy].toLowerCase()} counts`}
          </p>
          <p className="mt-2 break-words text-sm leading-relaxed text-charcoal/80">{client.scenario}</p>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-3 border-t border-charcoal/10 px-5 py-3">
        {archived ? (
          <p className="text-sm text-charcoal/70">This class is archived, so no new attempts can be started.</p>
        ) : open ? (
          <>
            <Link href={`/practice/${open.sessionId}`} className={PRIMARY_BUTTON}>
              Continue {maxAttempts > 1 ? `attempt ${open.number}` : "session"} <span aria-hidden="true">→</span>
            </Link>
            <StartSessionButton
              request={{ assignmentId: assignment.id }}
              label="Start over"
              secondary
              confirmMessage={`Start ${maxAttempts > 1 ? `attempt ${open.number}` : "this session"} over with a new conversation? This doesn't use another attempt, but your current conversation will no longer count.`}
            />
          </>
        ) : canStartNew ? (
          <StartSessionButton
            request={{ assignmentId: assignment.id }}
            label={used === 0 ? "Start practice session" : `Start attempt ${used + 1}`}
            secondary={used > 0}
          />
        ) : (
          <p className="text-sm text-charcoal/70">
            {maxAttempts === 1 ? "You completed this practice session." : `You've used all ${maxAttempts} attempts.`}
          </p>
        )}
        {historyAvailable && maxAttempts === 1 && finished[0]?.sessionId && (
          <Link href={`/sessions/${finished[0].sessionId}`} className={SECONDARY_BUTTON}>
            View session and feedback <span aria-hidden="true">→</span>
          </Link>
        )}
      </div>

      {finished.length > 0 && (
        <section aria-label="Grade" className="border-t border-charcoal/10 bg-cream/50 px-5 py-4">
          {total?.complete && counted ? (
            <>
              <p className="text-sm font-semibold">
                Grade: <span className="tabular-nums">{total.total} / {total.max}</span>
                {finished.length > 1 && (
                  <span className="ml-2 font-normal text-charcoal/65">from attempt {counted.number}</span>
                )}
              </p>
              <ul className="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                {CRITERIA.map((criterion) => (
                  <li key={criterion.id} className="flex justify-between gap-3">
                    <span className="text-charcoal/75">{criterion.name}</span>
                    <span className="shrink-0 tabular-nums">
                      {counted.scores?.[criterion.id] ?? "—"} / {MAX_SCORE_PER_SKILL}
                    </span>
                  </li>
                ))}
              </ul>
              {counted.feedback && (
                <div className="mt-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-charcoal/60">Educator feedback</p>
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed">{counted.feedback}</p>
                </div>
              )}
            </>
          ) : (
            <p className="text-sm text-charcoal/70">
              {finished.length > 1
                ? "Your educator hasn't graded the attempt that counts yet."
                : "Your educator hasn't graded this session yet."}
            </p>
          )}

          {maxAttempts > 1 && (
            <div className="mt-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-charcoal/60">Your attempts</p>
              <ul className="mt-2 divide-y divide-charcoal/10 rounded-panel border border-charcoal/10 bg-white text-sm">
                {attempts.map((attempt) => {
                  const attemptTotal = gradeTotal(attempt.scores);
                  return (
                    <li key={attempt.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
                      <span className="flex-1 font-medium">
                        Attempt {attempt.number}
                        {counted?.id === attempt.id && finished.length > 1 && (
                          <span className="ml-2 text-xs font-normal text-charcoal/60">counts toward your grade</span>
                        )}
                      </span>
                      <span className="tabular-nums text-charcoal/75">
                        {attempt.completedAt === null && !attempt.scores
                          ? "In progress"
                          : attemptTotal?.complete
                            ? `${attemptTotal.total} / ${attemptTotal.max}`
                            : "Not graded"}
                      </span>
                      {historyAvailable && attempt.sessionId && attempt.completedAt && (
                        <Link
                          href={`/sessions/${attempt.sessionId}`}
                          className="text-xs font-medium underline decoration-charcoal/30 underline-offset-4 hover:decoration-charcoal"
                        >
                          View session
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </section>
      )}
    </article>
  );
}
