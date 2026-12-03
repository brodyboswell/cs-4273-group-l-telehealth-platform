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
  const label = entry.speaker === "learner" ? "You" : entry.speaker === "virtual_client" ? clientName : entry.speaker === "activity" ? "Activity" : "Session event";
  const isEvent = entry.speaker === "system" || entry.speaker === "activity";
  return (
    <li id={`entry-${entry.seq}`} className={`scroll-mt-6 rounded-panel border border-charcoal/10 p-4 ${isEvent ? "bg-cream" : "bg-white"}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-semibold">{label} <span className="font-normal text-charcoal/50">#{entry.seq}</span></p>
        <span className="text-xs text-charcoal/60"><SessionDate value={entry.timestamp} /></span>
      </div>
      <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed">{entry.text}</p>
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
