import { AlertTriangle, CheckCircle2, Clock, HelpCircle, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { EvidenceStatus, RunLifecycleStatus } from "@/lib/types";

export function EvidenceBadge({ status }: { status: EvidenceStatus }) {
  if (status === "verified") {
    return (
      <Badge
        variant="outline"
        className="rounded-full border-emerald-400/40 bg-emerald-500/12 text-emerald-700 dark:border-lime-400/35 dark:bg-lime-400/15 dark:text-lime-300 font-medium gap-1 text-[11px] px-2.5 py-0.5"
      >
        <CheckCircle2 className="h-3 w-3 text-emerald-600 dark:text-lime-400" aria-hidden="true" />
        Verified
      </Badge>
    );
  }
  if (status === "partially_verified") {
    return (
      <Badge
        variant="outline"
        className="rounded-full border-amber-400/45 bg-amber-500/12 text-amber-800 dark:border-amber-400/35 dark:bg-amber-400/15 dark:text-amber-300 font-medium gap-1 text-[11px] px-2.5 py-0.5"
      >
        <AlertTriangle className="h-3 w-3 text-amber-600 dark:text-amber-300" aria-hidden="true" />
        Partially Verified
      </Badge>
    );
  }
  return (
    <Badge
      variant="outline"
      className="rounded-full border-rose-400/45 bg-rose-500/12 text-rose-800 dark:border-rose-400/35 dark:bg-rose-500/15 dark:text-rose-300 font-medium gap-1 text-[11px] px-2.5 py-0.5"
    >
      <HelpCircle className="h-3 w-3 text-rose-600 dark:text-rose-400" aria-hidden="true" />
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
          className="rounded-full border-emerald-400/40 bg-emerald-500/12 text-emerald-700 dark:border-lime-400/35 dark:bg-lime-400/15 dark:text-lime-300 gap-1 text-[11px] px-2.5 py-0.5"
        >
          <CheckCircle2 className="h-3 w-3 text-emerald-600 dark:text-lime-400" aria-hidden="true" />
          Report Ready
        </Badge>
      );
    case "awaiting_human_review":
      return (
        <Badge className="rounded-full bg-gradient-to-r from-violet-600 to-purple-600 text-white border border-violet-300/30 shadow-[0_0_16px_rgba(139,92,246,0.35)] hover:from-violet-600 hover:to-purple-600 gap-1 text-[11px] px-2.5 py-0.5">
          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
          Needs Review
        </Badge>
      );
    case "rejected":
      return (
        <Badge
          variant="outline"
          className="rounded-full border-border bg-muted text-muted-foreground gap-1 text-[11px] px-2.5 py-0.5"
        >
          <XCircle className="h-3 w-3" aria-hidden="true" />
          Rejected
        </Badge>
      );
    case "failed":
      return (
        <Badge
          variant="outline"
          className="rounded-full border-rose-400/45 bg-rose-500/12 text-rose-800 dark:border-rose-400/35 dark:bg-rose-500/15 dark:text-rose-300 gap-1 text-[11px] px-2.5 py-0.5"
        >
          <XCircle className="h-3 w-3 text-rose-600 dark:text-rose-400" aria-hidden="true" />
          Failed
        </Badge>
      );
    case "running":
    case "synthesizing":
      return (
        <Badge
          variant="outline"
          className="rounded-full border-violet-400/45 bg-violet-500/15 text-violet-700 dark:text-violet-300 gap-1.5 text-[11px] px-2.5 py-0.5"
        >
          <Clock className="h-3 w-3 animate-pulse" aria-hidden="true" />
          {status === "synthesizing" ? "Synthesizing" : "In Progress"}
        </Badge>
      );
    default:
      return (
        <Badge
          variant="outline"
          className="rounded-full border-border bg-muted/80 text-muted-foreground gap-1 text-[11px] px-2.5 py-0.5"
        >
          <Clock className="h-3 w-3" aria-hidden="true" />
          Queued
        </Badge>
      );
  }
}
