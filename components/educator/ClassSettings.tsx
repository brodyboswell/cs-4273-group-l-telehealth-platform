"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import {
  deleteClassAction,
  regenerateClassCodeAction,
  removeClassMemberAction,
  renameClassAction,
  setClassArchivedAction,
  setClassJoiningAction,
} from "@/lib/educator/classActions";
import { MAX_CLASS_NAME_LENGTH, studentLabel, type ClassMember, type EducatorClass } from "@/lib/educator/validation";
import { DANGER_SMALL_BUTTON, INPUT, PANEL, SMALL_BUTTON, TestBadge } from "./ui";

type ActionResult = { ok: true } | { ok: false; message: string };

function useClassAction() {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  async function run(key: string, action: () => Promise<ActionResult>, success: string, fallback: string) {
    setBusy(key);
    setError(null);
    setStatus(null);
    let ok = false;
    try {
      const result = await action();
      if (!result.ok) setError(result.message);
      else {
        ok = true;
        setStatus(success);
        router.refresh();
      }
    } catch {
      setError(fallback);
    }
    setBusy(null);
    return ok;
  }

  return { busy, error, status, run };
}

export function ClassSettings({ details }: { details: EducatorClass }) {
  const router = useRouter();
  const { busy, error, status, run } = useClassAction();
  const [name, setName] = useState(details.name);

  async function rename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await run("rename", () => renameClassAction(details.id, name), "Class renamed.", "Could not rename this class. Please try again.");
  }

  function newCode() {
    if (!window.confirm("Make a new code? The current code will stop working, but students who already joined stay in the class.")) return;
    run("code", () => regenerateClassCodeAction(details.id), "New code ready. Share it with students who haven't joined yet.", "Could not make a new code. Please try again.");
  }

  function toggleJoining() {
    const open = !details.joiningOpen;
    run(
      "joining",
      () => setClassJoiningAction(details.id, open),
      open ? "Students can join with the code again." : "Joining is closed. The code no longer adds students.",
      "Could not change joining for this class. Please try again.",
    );
  }

  function toggleArchived() {
    const archive = !details.archived;
    if (
      archive &&
      !window.confirm(
        "Archive this class? Students keep seeing its grades, but no one can join, start attempts, or receive new assignments until you restore it.",
      )
    )
      return;
    run(
      "archive",
      () => setClassArchivedAction(details.id, archive),
      archive ? "Class archived." : "Class restored. Turn joining back on if new students need the code.",
      "Could not update this class. Please try again.",
    );
  }

  async function remove() {
    if (!window.confirm(`Delete ${details.name}? Students will no longer see it. This can't be undone.`)) return;
    const ok = await run("delete", () => deleteClassAction(details.id), "Class deleted.", "Could not delete this class. Please try again.");
    if (ok) router.replace("/classes");
  }

  return (
    <section aria-labelledby="class-settings-heading" className={`${PANEL} mt-6 p-5`}>
      <h2 id="class-settings-heading" className="text-sm font-semibold">Class settings</h2>
      <form onSubmit={rename} noValidate className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label htmlFor="class-name" className="block text-xs font-semibold uppercase tracking-wider text-charcoal/60">
            Name
          </label>
          <input
            id="class-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={MAX_CLASS_NAME_LENGTH}
            disabled={busy !== null}
            className={`${INPUT} mt-1.5`}
          />
        </div>
        <button type="submit" disabled={busy !== null || name.trim() === details.name} className={`${SMALL_BUTTON} sm:mb-1`}>
          {busy === "rename" ? "Saving…" : "Rename"}
        </button>
      </form>

      <div className="mt-5 flex flex-wrap gap-2">
        {!details.archived && (
          <>
            <button type="button" onClick={toggleJoining} disabled={busy !== null} className={SMALL_BUTTON}>
              {busy === "joining" ? "Saving…" : details.joiningOpen ? "Close joining" : "Open joining"}
            </button>
            <button type="button" onClick={newCode} disabled={busy !== null} className={SMALL_BUTTON}>
              {busy === "code" ? "Making a code…" : "Make a new code"}
            </button>
          </>
        )}
        <button type="button" onClick={toggleArchived} disabled={busy !== null} className={SMALL_BUTTON}>
          {busy === "archive" ? "Saving…" : details.archived ? "Restore class" : "Archive class"}
        </button>
        <button type="button" onClick={remove} disabled={busy !== null} className={DANGER_SMALL_BUTTON}>
          <Icon name="trash" className="h-3.5 w-3.5" /> {busy === "delete" ? "Deleting…" : "Delete class"}
        </button>
      </div>
      <p className="mt-3 text-xs leading-relaxed text-charcoal/60">
        A class with assignments can&apos;t be deleted, so its grades aren&apos;t lost. Archive it instead.
      </p>
      {error && (
        <p role="alert" className="mt-3 rounded-panel border border-terracotta/40 bg-terracotta/10 p-3 text-sm">
          {error}
        </p>
      )}
      {status && (
        <p role="status" className="mt-3 rounded-panel border border-sage/50 bg-sage/15 p-3 text-sm">
          {status}
        </p>
      )}
    </section>
  );
}

export function ClassMemberList({
  classId,
  members,
  studentCount,
}: {
  classId: string;
  members: ClassMember[];
  studentCount: number;
}) {
  const { busy, error, run } = useClassAction();

  function remove(member: ClassMember) {
    const label = studentLabel(member);
    if (
      !window.confirm(
        `Remove ${label} from this class? They'll stop seeing it on their Courses page. Their attempts and grades are kept, and they can rejoin with the code.`,
      )
    )
      return;
    run(
      member.studentId,
      () => removeClassMemberAction(classId, member.studentId),
      `Removed ${label}.`,
      "Could not remove this student from the class. Please try again.",
    );
  }

  return (
    <section aria-labelledby="members-heading" className={`${PANEL} mt-6 overflow-hidden`}>
      <div className="flex items-center justify-between border-b border-charcoal/10 px-5 py-3">
        <h2 id="members-heading" className="text-sm font-semibold">Students</h2>
        <p className="text-xs text-charcoal/60">{studentCount} joined + test student</p>
      </div>
      <ul className="divide-y divide-charcoal/10">
        {members.map((member) => (
          <li key={member.studentId} className="flex flex-wrap items-center gap-3 px-5 py-2.5 text-sm">
            <span className="min-w-0 flex-1 break-all">
              {studentLabel(member)}
              {member.isTest && <TestBadge />}
              {member.gender && <span className="block text-xs text-charcoal/60">{member.gender}</span>}
            </span>
            {!member.isTest && member.joinedAt && (
              <span className="text-xs text-charcoal/60">
                Joined {new Date(member.joinedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
              </span>
            )}
            {!member.isTest && (
              <button
                type="button"
                onClick={() => remove(member)}
                disabled={busy !== null}
                className={DANGER_SMALL_BUTTON}
                aria-label={`Remove ${studentLabel(member)} from this class`}
              >
                {busy === member.studentId ? "Removing…" : "Remove"}
              </button>
            )}
          </li>
        ))}
      </ul>
      {studentCount === 0 && (
        <p className="border-t border-charcoal/10 px-5 py-4 text-sm text-charcoal/65">
          No students have joined yet. Students appear here after they enter the class code.
        </p>
      )}
      {error && (
        <p role="alert" className="border-t border-charcoal/10 px-5 py-2 text-xs text-terracotta">
          {error}
        </p>
      )}
    </section>
  );
}
