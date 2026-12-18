import { ChevronDown } from "lucide-react";
import { SourceLinks } from "./source-links";
import { EvidenceBadge } from "./status-badge";
import type { ResearchFinding } from "@/lib/types";

export function EvidenceCard({ finding }: { finding: ResearchFinding }) {
  const uncertain = finding.evidence_status !== "verified";

  return (
    <article
      className={`cosmic-card cosmic-card-interactive border-l-[3px] p-4 sm:p-5 ${
        finding.evidence_status === "unverified"
          ? "border-l-rose-500"
          : finding.evidence_status === "partially_verified"
            ? "border-l-amber-400"
            : "border-l-emerald-500 dark:border-l-lime-400"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <h4 className="text-sm font-semibold text-foreground leading-snug">{finding.title}</h4>
        <div className="flex items-center gap-2 shrink-0">
          <span className="rounded-full border border-border bg-secondary/70 px-2.5 py-0.5 font-mono text-[11px] font-medium text-muted-foreground">
            {Math.round(finding.confidence_score * 100)}% conf.
          </span>
          <EvidenceBadge status={finding.evidence_status} />
        </div>
      </div>

      <p className="mt-2.5 text-sm leading-relaxed text-foreground/90">{finding.summary}</p>

      {finding.assumptions.length > 0 && (
        <div
          className={`mt-3 rounded-xl border px-3.5 py-2.5 text-xs ${
            uncertain
              ? "border-amber-400/35 bg-amber-500/10 text-amber-950 dark:text-amber-200"
              : "border-border bg-secondary/45 text-muted-foreground"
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
        <div className="mt-3 rounded-xl border border-primary/30 bg-primary/10 px-3.5 py-2.5 text-xs text-foreground">
          <span className="font-semibold text-primary">Founder Note:</span> {finding.founder_note}
        </div>
      )}

      <details className="group mt-3">
        <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground select-none">
          <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180 text-primary" />
          <span>
            Sources ({finding.sources.length}){finding.rationale ? " & evidence rationale" : ""}
          </span>
        </summary>
        <div className="mt-2.5 space-y-2.5">
          {finding.rationale && (
            <p className="rounded-xl border border-border bg-secondary/50 px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground">
              {finding.rationale}
            </p>
          )}
          <SourceLinks sources={finding.sources} />
        </div>
      </details>
    </article>
  );
}
