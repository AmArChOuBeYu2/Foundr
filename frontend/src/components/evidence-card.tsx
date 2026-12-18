import { SourceLinks } from "./source-links";
import { EvidenceBadge } from "./status-badge";
import type { ResearchFinding } from "@/lib/types";

export function EvidenceCard({ finding }: { finding: ResearchFinding }) {
  const uncertain = finding.evidence_status !== "verified";

  return (
    <article
      className={`rounded-lg border border-border border-l-2 bg-card p-4 sm:p-5 transition-colors ${
        finding.evidence_status === "unverified"
          ? "border-l-rose-500"
          : finding.evidence_status === "partially_verified"
            ? "border-l-amber-500"
            : "border-l-emerald-500"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <h4 className="text-sm font-semibold text-foreground leading-snug">{finding.title}</h4>
        <div className="flex items-center gap-2 shrink-0">
          <span className="rounded border border-border bg-muted/50 px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
            {Math.round(finding.confidence_score * 100)}% conf.
          </span>
          <EvidenceBadge status={finding.evidence_status} />
        </div>
      </div>

      <p className="mt-2.5 text-sm leading-relaxed text-foreground/90">{finding.summary}</p>

      {finding.assumptions.length > 0 && (
        <div
          className={`mt-3 rounded-md border px-3 py-2 text-xs ${
            uncertain
              ? "border-amber-200/80 bg-amber-50/60 text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/25 dark:text-amber-200"
              : "border-border bg-muted/40 text-muted-foreground"
          }`}
        >
          <span className="font-semibold">Assumptions &amp; Missing Information:</span>
          <ul className="mt-1 list-disc pl-4 space-y-0.5">
            {finding.assumptions.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>
      )}

      {finding.founder_note && (
        <div className="mt-3 rounded-md border border-primary/25 bg-accent/60 px-3 py-2 text-xs text-accent-foreground">
          <span className="font-semibold">Founder Note:</span> {finding.founder_note}
        </div>
      )}

      {finding.rationale && (
        <details className="mt-3 text-xs text-muted-foreground">
          <summary className="cursor-pointer font-medium hover:text-foreground select-none">
            Evidence rationale
          </summary>
          <p className="mt-1.5 rounded-md border border-border bg-muted/40 px-3 py-2 leading-relaxed">
            {finding.rationale}
          </p>
        </details>
      )}

      <div className="mt-3">
        <SourceLinks sources={finding.sources} />
      </div>
    </article>
  );
}
