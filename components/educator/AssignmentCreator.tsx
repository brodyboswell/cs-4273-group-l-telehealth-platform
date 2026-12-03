"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { createAssignmentAction } from "@/lib/educator/actions";
import type { RosterStudent } from "@/lib/educator/validation";
import { INPUT, PANEL, PRIMARY_BUTTON, TestBadge } from "./ui";

export function AssignmentCreator({
  clients,
  students,
  defaultClientId,
  defaultStudentId,
}: {
  clients: { id: string; name: string }[];
  students: RosterStudent[];
  defaultClientId?: string;
  defaultStudentId?: string;
}) {
  const router = useRouter();
  const initialClient = clients.some((client) => client.id === defaultClientId) ? defaultClientId! : "";
  const [clientId, setClientId] = useState(initialClient);
  const [dueDate, setDueDate] = useState("");
  const [selected, setSelected] = useState<Set<string>>(() =>
    students.some((student) => student.id === defaultStudentId)
      ? new Set([defaultStudentId!])
      : new Set(students.map((student) => student.id)),
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const allSelected = students.length > 0 && selected.size === students.length;

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setStatus(null);
    try {
      const result = await createAssignmentAction({ clientId, dueDate, studentIds: [...selected] });
      if (!result.ok) setError(result.message);
      else {
        const name = clients.find((client) => client.id === clientId)?.name ?? "Client";
        setStatus(`Assigned ${name} to ${selected.size} ${selected.size === 1 ? "student" : "students"}.`);
        setClientId("");
        setDueDate("");
        router.refresh();
      }
    } catch {
      setError("Could not create this assignment. Please try again.");
    }
    setPending(false);
  }

  if (clients.length === 0)
    return (
      <section className={`${PANEL} p-5 text-sm leading-relaxed`}>
        <h2 className="font-semibold">Assign a client</h2>
        <p className="mt-1 text-charcoal/70">
          Save a client to My Clients first, then come back to assign it.
        </p>
        <Link href="/sessions/new" className={`${PRIMARY_BUTTON} mt-4`}>
          Create a practice session <span aria-hidden="true">→</span>
        </Link>
      </section>
    );

  return (
    <form onSubmit={submit} noValidate aria-busy={pending} className={`${PANEL} p-5`}>
      <h2 className="text-sm font-semibold">Assign a client</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="assignment-client" className="block text-xs font-semibold uppercase tracking-wider text-charcoal/60">
            Client
          </label>
          <select
            id="assignment-client"
            value={clientId}
            onChange={(event) => setClientId(event.target.value)}
            disabled={pending}
            className={`${INPUT} mt-1.5 ${clientId ? "" : "text-charcoal/45"}`}
          >
            <option value="" disabled>
              Choose from My Clients
            </option>
            {clients.map((client) => (
              <option key={client.id} value={client.id} className="text-charcoal">
                {client.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="assignment-due" className="block text-xs font-semibold uppercase tracking-wider text-charcoal/60">
            Due date
          </label>
          <input
            id="assignment-due"
            type="date"
            value={dueDate}
            onChange={(event) => setDueDate(event.target.value)}
            disabled={pending}
            className={`${INPUT} mt-1.5`}
          />
        </div>
      </div>

      <fieldset className="mt-4">
        <div className="flex items-center justify-between">
          <legend className="text-xs font-semibold uppercase tracking-wider text-charcoal/60">Students</legend>
          <button
            type="button"
            onClick={() => setSelected(allSelected ? new Set() : new Set(students.map((student) => student.id)))}
            className="text-xs font-medium underline decoration-charcoal/30 underline-offset-4 hover:decoration-charcoal"
          >
            {allSelected ? "Clear all" : "Select all"}
          </button>
        </div>
        <div className="mt-2 grid max-h-56 gap-1 overflow-y-auto rounded-panel border border-charcoal/10 p-2 sm:grid-cols-2">
          {students.map((student) => (
            <label key={student.id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-sage/10">
              <input
                type="checkbox"
                checked={selected.has(student.id)}
                onChange={() => toggle(student.id)}
                disabled={pending}
                className="h-4 w-4 accent-charcoal"
              />
              <span className="min-w-0 break-all">{student.email}</span>
              {student.isTest && <TestBadge />}
            </label>
          ))}
        </div>
      </fieldset>

      {error && (
        <p role="alert" className="mt-4 rounded-panel border border-terracotta/40 bg-terracotta/10 p-3 text-sm">
          {error}
        </p>
      )}
      {status && (
        <p role="status" className="mt-4 rounded-panel border border-sage/50 bg-sage/15 p-3 text-sm">
          {status}
        </p>
      )}
      <div className="mt-4 flex justify-end">
        <button type="submit" disabled={pending} className={PRIMARY_BUTTON}>
          {pending ? "Assigning…" : "Assign client"}
        </button>
      </div>
    </form>
  );
}
