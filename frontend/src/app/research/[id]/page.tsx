"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileText,
  FlaskConical,
  Loader2,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { RunStatusBadge } from "@/components/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { foundrApi } from "@/lib/api";
import type { AgentExecutionStatus, AgentType, ResearchRunStatus } from "@/lib/types";

const RESEARCH_WORKSTREAMS: Array<{
  key: AgentType;
  title: string;
  description: string;
  runningNote: string;
}> = [
  {
    key: "market",
    title: "Market Research",
    description: "Buyer pain points, market demand signals, and regulatory trends.",
    runningNote: "Searching public market reports and industry coverage…",
  },
  {
    key: "competitor",
    title: "Competitor Research",
    description: "Public alternatives, positioning, and documented pricing.",
    runningNote: "Comparing competitor product pages and public pricing…",
  },
  {
    key: "leads",
    title: "Customer Discovery",
    description: "Publicly listed target organizations scored against your criteria.",
    runningNote: "Discovering public organizations and scoring alignment…",
  },
  {
    key: "investor",
    title: "Investor Discovery",
    description: "Funds and accelerators matched by sector, stage, and region.",
    runningNote: "Checking public investor theses and regional alignment…",
  },
];

function friendlyStatusLabel(status: AgentExecutionStatus): string {
  switch (status) {
    case "completed":
      return "Completed";
    case "running":
      return "In progress";
    case "failed":
      return "Needs attention";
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
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 space-y-4">
        <div className="h-8 w-56 rounded bg-muted animate-pulse" />
        <div className="h-32 rounded-lg border border-border bg-muted/40 animate-pulse" />
        <div className="grid gap-4 sm:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-32 rounded-lg border border-border bg-muted/40 animate-pulse" />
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

  const stageIndex =
    run.status === "completed"
      ? 4
      : run.status === "synthesizing"
        ? 3
        : run.status === "awaiting_human_review" || run.status === "rejected"
          ? 2
          : run.status === "running" && completedCount === 4
            ? 1
            : 0;

  const progressValue =
    run.status === "completed"
      ? 100
      : run.status === "synthesizing"
        ? 92
        : run.status === "awaiting_human_review" || run.status === "rejected"
          ? 75
          : run.status === "failed"
            ? Math.round((completedCount / 4) * 75)
            : Math.max(12, Math.round((completedCount / 4) * 70));

  const stages = [
    "1. Gathering Research",
    "2. Checking Sources",
    "3. Founder Review",
    "4. Strategy Report",
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-6">
      {run.is_demo_fixture && (
        <Alert className="border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/30 dark:text-amber-200">
          <FlaskConical className="h-4 w-4 text-amber-700 dark:text-amber-400" />
          <AlertTitle>Static Sample Preview — Not Live Research</AlertTitle>
          <AlertDescription className="text-xs">
            This preview run uses static sample evidence so you can test the review workflow without
            external API calls.
          </AlertDescription>
        </Alert>
      )}

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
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

      {/* Overall workflow progress */}
      <Card>
        <CardHeader className="pb-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>
              Research workstreams finished:{" "}
              <strong className="font-mono text-foreground">{completedCount}/4</strong>
              {failedCount > 0 ? ` (${failedCount} need attention)` : ""}
            </span>
            <span className="font-mono">{progressValue}%</span>
          </div>
          <Progress value={progressValue} className="h-2" />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 pt-1">
            {stages.map((label, idx) => {
              const done = stageIndex > idx || (run.status === "completed" && idx === 3);
              const active =
                stageIndex === idx && run.status !== "failed" && run.status !== "rejected";
              return (
                <div
                  key={label}
                  className={`rounded-md border px-2.5 py-1.5 text-[11px] font-medium ${
                    done
                      ? "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-300"
                      : active
                        ? "border-primary/40 bg-accent text-accent-foreground"
                        : "border-border bg-muted/40 text-muted-foreground"
                  }`}
                >
                  {label}
                </div>
              );
            })}
          </div>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
          <span>
            {run.status === "awaiting_human_review"
              ? "All 4 research areas are complete and waiting for your review."
              : run.status === "completed"
                ? "Your approved strategy report is ready."
                : run.status === "rejected"
                  ? "This research run was stopped at founder review."
                  : run.status === "failed"
                    ? "One or more research activities encountered an error."
                    : "Gathering live web evidence across four parallel workstreams…"}
          </span>

          <div className="flex flex-wrap items-center gap-2">
            {run.status === "awaiting_human_review" && (
              <Button asChild size="sm">
                <Link href={`/research/${run.id}/review`}>
                  <ShieldCheck className="h-4 w-4 mr-1.5" />
                  Review Findings & Decide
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
                <Link href={`/new?projectId=${run.project_id}`}>Edit Brief & Retry</Link>
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {run.status === "failed" && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Research Needs Attention</AlertTitle>
          <AlertDescription className="text-xs">
            {run.error_message || "One or more research workstreams failed to complete."}
          </AlertDescription>
        </Alert>
      )}

      {run.status === "rejected" && (
        <Alert className="border-border bg-muted text-foreground">
          <XCircle className="h-4 w-4 text-muted-foreground" />
          <AlertTitle>Research Run Rejected by Founder</AlertTitle>
          <AlertDescription className="text-xs text-muted-foreground">
            Per FOUNDR governance rules, no final strategy report was generated from this run.
          </AlertDescription>
        </Alert>
      )}

      {/* Understandable research activity cards */}
      <div className="grid gap-4 sm:grid-cols-2">
        {RESEARCH_WORKSTREAMS.map((stream) => {
          const agent = run.agents[stream.key];
          if (!agent) return null;
          return (
            <Card key={stream.key}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-base">{stream.title}</CardTitle>
                  <div className="flex items-center gap-1.5 text-xs font-medium">
                    {agent.status === "completed" ? (
                      <>
                        <CheckCircle2
                          className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                          aria-hidden="true"
                        />
                        <span className="text-emerald-700 dark:text-emerald-400">
                          {friendlyStatusLabel(agent.status)}
                        </span>
                      </>
                    ) : agent.status === "running" ? (
                      <>
                        <Loader2
                          className="h-4 w-4 animate-spin text-primary"
                          aria-hidden="true"
                        />
                        <span className="text-primary">{friendlyStatusLabel(agent.status)}</span>
                      </>
                    ) : agent.status === "failed" ? (
                      <>
                        <XCircle
                          className="h-4 w-4 text-rose-600 dark:text-rose-400"
                          aria-hidden="true"
                        />
                        <span className="text-rose-700 dark:text-rose-400">
                          {friendlyStatusLabel(agent.status)}
                        </span>
                      </>
                    ) : (
                      <>
                        <Clock className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                        <span className="text-muted-foreground">
                          {friendlyStatusLabel(agent.status)}
                        </span>
                      </>
                    )}
                  </div>
                </div>
                <CardDescription className="text-xs">{stream.description}</CardDescription>
              </CardHeader>
              <CardContent className="text-xs space-y-2">
                {agent.status === "completed" ? (
                  <div className="grid grid-cols-3 gap-2 rounded-md border border-border bg-muted/40 p-2.5 font-mono">
                    <div>
                      <div className="text-[10px] text-muted-foreground">FINDINGS</div>
                      <div className="text-sm font-semibold text-foreground">
                        {agent.findings_count}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-emerald-700 dark:text-emerald-400">
                        VERIFIED
                      </div>
                      <div className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                        {agent.verified_count}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-rose-700 dark:text-rose-400">
                        UNVERIFIED
                      </div>
                      <div className="text-sm font-semibold text-rose-700 dark:text-rose-400">
                        {agent.unverified_count}
                      </div>
                    </div>
                  </div>
                ) : agent.error_message ? (
                  <p className="rounded border border-rose-200 bg-rose-50 p-2 text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
                    {agent.error_message}
                  </p>
                ) : (
                  <p className="text-muted-foreground">
                    {agent.status === "running" ? stream.runningNote : "Waiting to start…"}
                  </p>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Optional technical execution details */}
      <details className="rounded-lg border border-border bg-card px-4 py-3 text-xs text-muted-foreground">
        <summary className="cursor-pointer font-semibold text-foreground select-none">
          Technical details
        </summary>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 font-mono text-[11px]">
          <div>Thread ID: {run.thread_id}</div>
          <div>
            Model: {run.provider || "—"} / {run.model || "—"}
          </div>
          <div>Revision Count: {run.revision_count}</div>
          <div>Error Code: {run.error_code || "None"}</div>
          {RESEARCH_WORKSTREAMS.map((w) => {
            const ag = run.agents[w.key];
            return ag ? (
              <div key={w.key}>
                {ag.label}: {ag.status}
                {ag.duration_ms > 0 ? ` (${ag.duration_ms}ms)` : ""}
              </div>
            ) : null;
          })}
        </div>
      </details>
    </div>
  );
}
