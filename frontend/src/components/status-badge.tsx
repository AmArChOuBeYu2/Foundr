import { AlertTriangle, CheckCircle2, Clock, HelpCircle, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { EvidenceStatus, RunLifecycleStatus } from "@/lib/types";

export function EvidenceBadge({ status }: { status: EvidenceStatus }) {
  if (status === "verified") {
    return (
      <Badge
        variant="outline"
        className="border-emerald-300/80 bg-emerald-50/90 text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300 font-medium gap-1 text-[11px]"
      >
        <CheckCircle2 className="h-3 w-3 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
        Verified
      </Badge>
    );
  }
  if (status === "partially_verified") {
    return (
      <Badge
        variant="outline"
        className="border-amber-300/80 bg-amber-50/90 text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300 font-medium gap-1 text-[11px]"
      >
        <AlertTriangle className="h-3 w-3 text-amber-700 dark:text-amber-400" aria-hidden="true" />
        Partially Verified
      </Badge>
    );
  }
  return (
    <Badge
      variant="outline"
      className="border-rose-300/80 bg-rose-50/90 text-rose-900 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-300 font-medium gap-1 text-[11px]"
    >
      <HelpCircle className="h-3 w-3 text-rose-700 dark:text-rose-400" aria-hidden="true" />
      Unverified
    </Badge>
  );
}

export function RunStatusBadge({ status }: { status: RunLifecycleStatus | string }) {
  switch (status) {
    case "completed":
      return (
        <Badge
          variant="outline"
          className="border-emerald-300/80 bg-emerald-50/90 text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300 gap-1 text-[11px]"
        >
          <CheckCircle2 className="h-3 w-3 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
          Report Ready
        </Badge>
      );
    case "awaiting_human_review":
      return (
        <Badge className="bg-primary text-primary-foreground hover:bg-primary gap-1 text-[11px]">
          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
          Needs Review
        </Badge>
      );
    case "rejected":
      return (
        <Badge
          variant="outline"
          className="border-border bg-muted text-muted-foreground gap-1 text-[11px]"
        >
          <XCircle className="h-3 w-3" aria-hidden="true" />
          Rejected
        </Badge>
      );
    case "failed":
      return (
        <Badge
          variant="outline"
          className="border-rose-300/80 bg-rose-50/90 text-rose-900 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-300 gap-1 text-[11px]"
        >
          <XCircle className="h-3 w-3 text-rose-700 dark:text-rose-400" aria-hidden="true" />
          Failed
        </Badge>
      );
    case "running":
    case "synthesizing":
      return (
        <Badge
          variant="outline"
          className="border-primary/35 bg-accent text-accent-foreground gap-1 text-[11px]"
        >
          <Clock className="h-3 w-3" aria-hidden="true" />
          {status === "synthesizing" ? "Synthesizing" : "In Progress"}
        </Badge>
      );
    default:
      return (
        <Badge
          variant="outline"
          className="border-border bg-muted text-muted-foreground gap-1 text-[11px]"
        >
          <Clock className="h-3 w-3" aria-hidden="true" />
          Queued
        </Badge>
      );
  }
}
