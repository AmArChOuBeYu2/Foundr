import { AlertTriangle, CheckCircle2, Clock, HelpCircle, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { EvidenceStatus, RunLifecycleStatus } from "@/lib/types";

export function EvidenceBadge({ status }: { status: EvidenceStatus }) {
  if (status === "verified") {
    return (
      <Badge
        variant="outline"
        className="border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300 font-medium gap-1"
      >
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
        Verified
      </Badge>
    );
  }
  if (status === "partially_verified") {
    return (
      <Badge
        variant="outline"
        className="border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300 font-medium gap-1"
      >
        <AlertTriangle className="h-3.5 w-3.5 text-amber-700 dark:text-amber-400" aria-hidden="true" />
        Partially Verified
      </Badge>
    );
  }
  return (
    <Badge
      variant="outline"
      className="border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-300 font-medium gap-1"
    >
      <HelpCircle className="h-3.5 w-3.5 text-rose-700 dark:text-rose-400" aria-hidden="true" />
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
          className="border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300 gap-1"
        >
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
          Report Ready
        </Badge>
      );
    case "awaiting_human_review":
      return (
        <Badge className="bg-primary text-primary-foreground hover:bg-primary gap-1">
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
          Needs Your Review
        </Badge>
      );
    case "rejected":
      return (
        <Badge
          variant="outline"
          className="border-border bg-muted text-muted-foreground gap-1"
        >
          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
          Rejected
        </Badge>
      );
    case "failed":
      return (
        <Badge
          variant="outline"
          className="border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-300 gap-1"
        >
          <XCircle className="h-3.5 w-3.5 text-rose-700 dark:text-rose-400" aria-hidden="true" />
          Needs Attention
        </Badge>
      );
    case "running":
    case "synthesizing":
      return (
        <Badge
          variant="outline"
          className="border-indigo-300 bg-accent text-accent-foreground gap-1"
        >
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          In Progress
        </Badge>
      );
    default:
      return (
        <Badge
          variant="outline"
          className="border-border bg-muted text-muted-foreground gap-1"
        >
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          Waiting
        </Badge>
      );
  }
}
