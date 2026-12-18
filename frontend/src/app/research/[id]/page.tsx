"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronDown,
  Clock,
  Compass,
  FileText,
  FlaskConical,
  Landmark,
  Loader2,
  ShieldCheck,
  TrendingUp,
  XCircle,
} from "lucide-react";
import { RunStatusBadge } from "@/components/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { foundrApi } from "@/lib/api";
import type { AgentExecutionStatus, AgentType, ResearchRunStatus } from "@/lib/types";

const RESEARCH_WORKSTREAMS: Array<{
  key: AgentType;
  title: string;
  purpose: string;
  runningNote: string;
  icon: typeof TrendingUp;
}> = [
  {
    key: "market",
    title: "Market Research",
    purpose: "Buyer pain points, demand drivers & regulatory context.",
    runningNote: "Querying public market reports and industry coverage…",
    icon: TrendingUp,
  },
  {
    key: "competitor",
    title: "Competitor Research",
    purpose: "Public alternatives, positioning & documented pricing.",
    runningNote: "Comparing public competitor pages and product tiers…",
    icon: Compass,
  },
  {
    key: "leads",
    title: "Customer Discovery",
    purpose: "Public organizations scored transparently against your criteria.",
    runningNote: "Discovering public organizations and scoring alignment…",
    icon: Building2,
  },
  {
    key: "investor",
    title: "Investor Discovery",
    purpose: "Funds and accelerators aligned by sector, stage & geography.",
    runningNote: "Reviewing public investor theses and regional focus…",
    icon: Landmark,
  },
];

function friendlyStatusLabel(status: AgentExecutionStatus): string {
  switch (status) {
    case "completed":
      return "Completed";
    case "running":
      return "Running";
    case "failed":
      return "Failed";
    default:
      return "Waiting";
  }
}

export default function ResearchWorkspacePage() {
  const params = useParams<{ id: string }>();
  const researchId = params?.id || "";

  const [run, setRun] = useState<ResearchRunStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!researchId) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | null = null;

    async function poll() {
      try {
        const data = await foundrApi.getResearchStatus(researchId);
        if (!active) return;
        setRun(data);
        setError(null);
        if (data.status === "pending" || data.status === "running" || data.status === "synthesizing") {
          timer = setTimeout(poll, 1400);
        }
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load research status.");
      }
    }

    poll();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [researchId]);

  if (error) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 space-y-4">
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Unable to load research run</AlertTitle>
          <AlertDescription className="text-xs">{error}</AlertDescription>
        </Alert>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => window.location.reload()}>
            Retry
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/dashboard">Back to Overview</Link>
          </Button>
        </div>
      </div>
    );
  }

  if (!run) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 space-y-4">
        <div className="h-8 w-56 rounded bg-muted animate-pulse" />
        <div className="h-28 rounded-xl border border-border bg-card animate-pulse" />
        <div className="grid gap-4 sm:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-36 rounded-xl border border-border bg-card animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const completedCount = RESEARCH_WORKSTREAMS.filter(
    (w) => run.agents[w.key]?.status === "completed",
  ).length;
  const failedCount = RESEARCH_WORKSTREAMS.filter(
    (w) => run.agents[w.key]?.status === "failed",
  ).length;
  const runningCount = RESEARCH_WORKSTREAMS.filter(
    (w) => run.agents[w.key]?.status === "running",
  ).length;

  const currentStage =
    run.status === "completed"
      ? 3
      : run.status === "synthesizing"
        ? 2
        : run.status === "awaiting_human_review"
          ? 1
          : 0;

  const pipelineMilestones = [
    { label: "01. Parallel Evidence", done: completedCount === 4 && run.status !== "failed" },
    {
      label: "02. Founder Review Gate",
      done: run.status === "synthesizing" || run.status === "completed",
      active: run.status === "awaiting_human_review",
    },
    {
      label: "03. Strategy Synthesis",
      done: run.status === "completed",
      active: run.status === "synthesizing",
    },
    {
      label: "04. Approved Report",
      done: run.status === "completed" && Boolean(run.report_id),
      active: false,
    },
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 py-7 sm:px-6 space-y-6">
      {run.is_demo_fixture && (
        <Alert className="border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/30 dark:text-amber-200">
          <FlaskConical className="h-4 w-4 text-amber-700 dark:text-amber-400" />
          <AlertTitle>Static Sample Preview — Not Live Research</AlertTitle>
          <AlertDescription className="text-xs">
            This run uses labeled static sample evidence to demonstrate the pipeline and human
            review gate without live external API calls.
          </AlertDescription>
        </Alert>
      )}

      {/* Workspace Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between border-b border-border pb-5">
        <div>
          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-primary">
            Research Pipeline
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">
            {run.venture?.name || "Research Workspace"}
          </h1>
          {run.venture && (
            <p className="mt-1 text-sm text-muted-foreground">
              {run.venture.industry} · {run.venture.geography} ·{" "}
              {run.venture.business_stage.replace(/_/g, " ")}
            </p>
          )}
        </div>
        <RunStatusBadge status={run.status} />
      </div>

      {/* Genuine Track-Based Progress Panel (No Fabricated Percentages) */}
      <section className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-muted-foreground">
            Completed pipelines:{" "}
            <strong className="font-mono text-foreground">{completedCount} / 4</strong>
            {runningCount > 0 ? ` · ${runningCount} running` : ""}
            {failedCount > 0 ? ` · ${failedCount} failed` : ""}
          </span>
          <span className="font-mono text-[11px] text-muted-foreground">
            Revisions: {run.revision_count}
          </span>
        </div>

        {/* 4 Discrete Track Segments Driven Exclusively by Agent Statuses */}
        <div
          className="grid grid-cols-4 gap-2"
          role="group"
          aria-label="Agent pipeline track completion"
        >
          {RESEARCH_WORKSTREAMS.map((w) => {
            const st = run.agents[w.key]?.status;
            return (
              <div
                key={w.key}
                title={`${w.title}: ${friendlyStatusLabel(st || "pending")}`}
                className={`h-2 rounded-full transition-colors ${
                  st === "completed"
                    ? "bg-emerald-500"
                    : st === "running"
                      ? "bg-primary animate-pulse"
                      : st === "failed"
                        ? "bg-rose-500"
                        : "bg-muted"
                }`}
              />
            );
          })}
        </div>

        {/* 4 Workflow Stage Milestones */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 pt-1">
          {pipelineMilestones.map((m, idx) => {
            const isHighlighted = m.active || (idx === currentStage && run.status !== "failed" && run.status !== "rejected");
            return (
              <div
                key={m.label}
                className={`rounded-md border px-3 py-2 text-[11px] font-medium ${
                  m.done
                    ? "border-emerald-300/80 bg-emerald-50/80 text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/35 dark:text-emerald-300"
                    : isHighlighted
                      ? "border-primary/40 bg-accent text-accent-foreground"
                      : "border-border bg-muted/30 text-muted-foreground"
                }`}
              >
                {m.label}
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-xs text-muted-foreground">
          <span>
            {run.status === "awaiting_human_review"
              ? "All four research agents completed and paused at the mandatory founder review gate."
              : run.status === "completed"
                ? "Founder review completed and approved strategy report is ready."
                : run.status === "rejected"
                  ? "This research run was rejected at founder review. No report was generated."
                  : run.status === "failed"
                    ? "One or more research pipelines encountered an error."
                    : run.status === "synthesizing"
                      ? "Combining founder-approved findings into your final strategy report…"
                      : "Polling live agent execution across four parallel workstreams…"}
          </span>

          <div className="flex flex-wrap items-center gap-2">
            {run.status === "awaiting_human_review" && (
              <Button asChild size="sm">
                <Link href={`/research/${run.id}/review`}>
                  <ShieldCheck className="h-4 w-4 mr-1.5" />
                  Review Findings &amp; Decide
                  <ArrowRight className="h-4 w-4 ml-1.5" />
                </Link>
              </Button>
            )}

            {(run.status === "completed" || run.status === "rejected") && (
              <Button asChild variant="outline" size="sm">
                <Link href={`/research/${run.id}/review`}>Review History</Link>
              </Button>
            )}

            {run.status === "completed" && run.report_id && (
              <Button asChild size="sm">
                <Link href={`/reports/${run.report_id}`}>
                  <FileText className="h-4 w-4 mr-1.5" />
                  Open Strategy Report
                  <ArrowRight className="h-4 w-4 ml-1.5" />
                </Link>
              </Button>
            )}

            {run.status === "failed" && (
              <Button asChild variant="outline" size="sm">
                <Link href={`/new?projectId=${run.project_id}`}>Edit Brief &amp; Retry</Link>
              </Button>
            )}
          </div>
        </div>
      </section>

      {run.status === "failed" && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Research Needs Attention</AlertTitle>
          <AlertDescription className="text-xs">
            {run.error_message || "One or more research pipelines failed to complete."}
          </AlertDescription>
        </Alert>
      )}

      {run.status === "rejected" && (
        <Alert className="border-border bg-muted text-foreground">
          <XCircle className="h-4 w-4 text-muted-foreground" />
          <AlertTitle>Research Run Rejected by Founder</AlertTitle>
          <AlertDescription className="text-xs text-muted-foreground">
            Per FOUNDR governance policy, rejecting a checkpoint stops workflow execution without
            synthesizing a final report.
          </AlertDescription>
        </Alert>
      )}

      {/* 4 Analytical Agent Pipeline Cards with Expandable Details */}
      <div className="grid gap-4 sm:grid-cols-2">
        {RESEARCH_WORKSTREAMS.map((stream) => {
          const agent = run.agents[stream.key];
          if (!agent) return null;
          const Icon = stream.icon;

          return (
            <section
              key={stream.key}
              className="rounded-xl border border-border bg-card p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-muted/40 text-primary">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-sm font-semibold text-foreground">{stream.title}</h2>
                      <p className="text-xs text-muted-foreground leading-snug mt-0.5">
                        {stream.purpose}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 text-xs font-medium shrink-0">
                    {agent.status === "completed" ? (
                      <>
                        <CheckCircle2
                          className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
                          aria-hidden="true"
                        />
                        <span className="text-emerald-700 dark:text-emerald-400">
                          {friendlyStatusLabel(agent.status)}
                        </span>
                      </>
                    ) : agent.status === "running" ? (
                      <>
                        <Loader2
                          className="h-3.5 w-3.5 animate-spin text-primary"
                          aria-hidden="true"
                        />
                        <span className="text-primary">{friendlyStatusLabel(agent.status)}</span>
                      </>
                    ) : agent.status === "failed" ? (
                      <>
                        <XCircle
                          className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400"
                          aria-hidden="true"
                        />
                        <span className="text-rose-700 dark:text-rose-400">
                          {friendlyStatusLabel(agent.status)}
                        </span>
                      </>
                    ) : (
                      <>
                        <Clock className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                        <span className="text-muted-foreground">
                          {friendlyStatusLabel(agent.status)}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {agent.status === "completed" ? (
                  <div className="grid grid-cols-3 divide-x divide-border rounded-md border border-border bg-muted/30 font-mono text-xs">
                    <div className="px-3 py-2">
                      <div className="text-[10px] text-muted-foreground">FINDINGS</div>
                      <div className="mt-0.5 text-sm font-semibold text-foreground">
                        {agent.findings_count}
                      </div>
                    </div>
                    <div className="px-3 py-2">
                      <div className="text-[10px] text-emerald-700 dark:text-emerald-400">
                        VERIFIED
                      </div>
                      <div className="mt-0.5 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                        {agent.verified_count}
                      </div>
                    </div>
                    <div className="px-3 py-2">
                      <div className="text-[10px] text-rose-700 dark:text-rose-400">
                        UNVERIFIED
                      </div>
                      <div className="mt-0.5 text-sm font-semibold text-rose-700 dark:text-rose-400">
                        {agent.unverified_count}
                      </div>
                    </div>
                  </div>
                ) : agent.error_message ? (
                  <div className="rounded-md border border-rose-200 bg-rose-50/70 p-2.5 text-xs text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
                    {agent.error_message}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground rounded-md border border-dashed border-border px-3 py-2">
                    {agent.status === "running"
                      ? stream.runningNote
                      : "Queued to execute with parallel workstreams…"}
                  </p>
                )}
              </div>

              {/* Expandable Agent Execution Details */}
              <details className="group border-t border-border pt-2.5 text-xs text-muted-foreground">
                <summary className="flex cursor-pointer items-center justify-between font-medium hover:text-foreground select-none list-none">
                  <span>Execution details</span>
                  <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
                </summary>
                <div className="mt-2 grid grid-cols-2 gap-2 font-mono text-[11px] rounded-md bg-muted/40 p-2.5">
                  <div>Status: {agent.status}</div>
                  <div>
                    Duration: {agent.duration_ms > 0 ? `${agent.duration_ms} ms` : "Pending"}
                  </div>
                  <div className="col-span-2 truncate">
                    Updated: {new Date(agent.updated_at).toLocaleString()}
                  </div>
                </div>
              </details>
            </section>
          );
        })}
      </div>

      {/* Run Checkpoint Technical Details */}
      <details className="rounded-xl border border-border bg-card px-5 py-3.5 text-xs text-muted-foreground">
        <summary className="cursor-pointer font-semibold text-foreground select-none">
          LangGraph checkpoint &amp; provider diagnostics
        </summary>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 font-mono text-[11px] border-t border-border pt-3">
          <div>Thread ID: {run.thread_id}</div>
          <div>
            Model: {run.provider || "—"} / {run.model || "—"}
          </div>
          <div>Revision Count: {run.revision_count}</div>
          <div>Error Code: {run.error_code || "None"}</div>
        </div>
      </details>
    </div>
  );
}
