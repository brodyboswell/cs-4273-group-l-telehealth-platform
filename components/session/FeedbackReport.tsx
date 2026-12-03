import type { GradeReport } from "@/lib/grading/types";

export function FeedbackReport({ report }: { report: GradeReport }) {
  return (
    <div className="space-y-6">
      {report.model === "mock:offline" && (
        <p className="rounded-panel border border-terracotta/40 bg-white px-3 py-2 text-sm text-charcoal">
          No AI provider is configured, so this session was not scored.
        </p>
      )}

      {report.ratedCount === 0 ? (
        <p className="text-2xl font-semibold">No score available</p>
      ) : (
        <div>
          <p className="text-3xl font-semibold">
            {report.pointsEarned}
            <span className="text-lg font-normal text-charcoal/60">
              {" "}
              / {report.pointsPossible} points
            </span>
          </p>
          <p className="mt-1 text-sm text-charcoal/70">
            {report.ratedCount} of {report.totalSkills} skills rated
          </p>
        </div>
      )}

      {report.strengths.length > 0 && (
        <section>
          <h3 className="text-sm font-semibold uppercase tracking-widest text-charcoal/60">
            What went well
          </h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            {report.strengths.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </section>
      )}

      {report.nextSteps.length > 0 && (
        <section>
          <h3 className="text-sm font-semibold uppercase tracking-widest text-charcoal/60">
            Try next time
          </h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            {report.nextSteps.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h3 className="text-sm font-semibold uppercase tracking-widest text-charcoal/60">
          By skill
        </h3>
        <ul className="mt-2 space-y-4">
          {report.criteria.map((criterion) => (
            <li
              key={criterion.criterionId}
              className="rounded-panel border border-charcoal/15 bg-white p-3"
            >
              <p className="flex justify-between gap-3 text-sm font-semibold">
                <span>
                  {criterion.criterionId} {criterion.name}
                </span>
                <span>
                  {criterion.status === "rated"
                    ? `${criterion.score} / 5`
                    : "N/A"}
                </span>
              </p>
              {criterion.moment && (
                <p className="mt-0.5 text-xs text-charcoal/50">
                  {criterion.moment}
                </p>
              )}
              {criterion.cue && (
                <p className="mt-1 text-sm text-charcoal/70">
                  Prompted by: {criterion.cue}
                </p>
              )}
              <p className="mt-1 text-sm text-charcoal/80">
                {criterion.rationale}
              </p>
              {criterion.evidence.map((item) => (
                <blockquote
                  key={`${item.seq}-${item.quote}`}
                  className="mt-2 border-l-2 border-sage pl-3 text-sm italic text-charcoal/70"
                >
                  “{item.quote}”
                </blockquote>
              ))}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
