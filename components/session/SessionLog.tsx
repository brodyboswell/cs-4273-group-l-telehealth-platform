import {
  activityName,
  entryBadges,
  speakerLabel,
  toolSummaries,
} from "@/lib/chat/entryDisplay";
import type { Transcript, TranscriptEntry } from "@/lib/chat/types";

export function SessionDate({ value }: { value: string }) {
  return <time dateTime={value}>{new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium", timeStyle: "short", timeZone: "UTC",
  }).format(new Date(value))} UTC</time>;
}

export function SessionStatus({ endedAt }: { endedAt?: string }) {
  return <span className={`inline-flex shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${endedAt ? "bg-sage/20 text-charcoal" : "bg-cream text-charcoal/70"}`}>
    {endedAt ? "Completed" : "Not ended"}
  </span>;
}

function Entry({ entry, clientName }: { entry: TranscriptEntry; clientName: string }) {
  const isEvent = entry.speaker === "system" || entry.speaker === "activity";
  const badges = entryBadges(entry);
  const tools = toolSummaries(entry);
  const activityId = entry.activityEvent?.activityId ?? entry.activity?.activityId;
  return (
    <li id={`entry-${entry.seq}`} className={`scroll-mt-6 rounded-panel border border-charcoal/10 p-4 ${isEvent ? "bg-cream" : "bg-white"}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
          <span>{speakerLabel(entry, clientName)} <span className="font-normal text-charcoal/50">#{entry.seq}</span></span>
          {entry.speaker === "activity" && activityId && <span className="rounded-full bg-sage/20 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-charcoal/70">{activityName(activityId)}</span>}
          {badges.map(badge => <span key={badge} className="rounded-full border border-charcoal/20 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-charcoal/70">{badge}</span>)}
        </p>
        <span className="text-xs text-charcoal/60"><SessionDate value={entry.timestamp} /></span>
      </div>
      <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed">{entry.text}</p>
      {tools.length > 0 && (
        <ul className="mt-2 space-y-1 text-xs text-charcoal/70" aria-label="Tools used">
          {tools.map(line => <li key={line}>Tool: {line}</li>)}
        </ul>
      )}
      {(entry.activity || entry.actions?.length || entry.activityEvent) ? (
        <details className="mt-3 text-xs text-charcoal/70">
          <summary className="cursor-pointer font-medium">Activity details</summary>
          <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-panel bg-cream p-3">{JSON.stringify({
            ...(entry.activity ? { snapshot: entry.activity } : {}),
            ...(entry.actions?.length ? { actions: entry.actions } : {}),
            ...(entry.activityEvent ? { event: entry.activityEvent } : {}),
          }, null, 2)}</pre>
        </details>
      ) : null}
    </li>
  );
}

export function SessionTranscript({ transcript }: { transcript: Transcript }) {
  return <ol aria-label="Session transcript" className="space-y-3">
    {transcript.entries.map(entry => <Entry key={entry.seq} entry={entry} clientName={transcript.personaName} />)}
  </ol>;
}
