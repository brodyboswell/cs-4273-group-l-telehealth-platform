"use client";

import Link from "next/link";
import { useLocalToday } from "@/components/educator/AssignmentList";
import { PANEL } from "@/components/educator/ui";
import { Icon } from "@/components/ui/Icon";
import { formatDueDate } from "@/lib/educator/validation";
import type { UpcomingAssignment } from "@/lib/student/queries";

const DUE_SOON_DAYS = 7;

function addDays(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/**
 * Unfinished assignments that are overdue or due within a week, across all
 * classes. Waits for the browser's local date so "today" matches the student.
 */
export function DueSoon({ upcoming }: { upcoming: UpcomingAssignment[] }) {
  const today = useLocalToday();
  if (!today) return null;
  const cutoff = addDays(today, DUE_SOON_DAYS);
  const items = upcoming.filter((item) => item.dueDate <= cutoff);
  if (items.length === 0) return null;

  return (
    <section aria-labelledby="due-soon-heading" className={`${PANEL} mt-6 p-5`}>
      <h2 id="due-soon-heading" className="flex items-center gap-2 text-sm font-semibold">
        <Icon name="calendar" className="h-4 w-4" /> Due soon
      </h2>
      <ul className="mt-3 divide-y divide-charcoal/10">
        {items.map((item) => {
          const overdue = item.dueDate < today;
          return (
            <li key={item.id}>
              <Link
                href={`/courses/${item.classId}`}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm hover:underline"
              >
                <span className="min-w-0 flex-1 font-medium">Practice with {item.clientName}</span>
                <span className="text-charcoal/65">{item.className}</span>
                <span className={`tabular-nums ${overdue ? "font-semibold text-terracotta" : "text-charcoal/75"}`}>
                  {overdue ? "Past due · " : item.dueDate === today ? "Due today · " : "Due "}
                  {formatDueDate(item.dueDate)}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
