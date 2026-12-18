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
  Globe,
  Landmark,
  Loader2,
  ShieldCheck,
  TrendingUp,
  XCircle,
} from "lucide-react";
import { SourceLinks } from "@/components/source-links";
import { RunStatusBadge } from "@/components/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { foundrApi } from "@/lib/api";
import type {
  AgentExecutionStatus,
  AgentType,
  ResearchRunStatus,
  ReviewPayloadResponse,
  SourceReference,
} from "@/lib/types";

const RESEARCH_WORKSTREAMS: Array<{
  key: AgentType;
  code: string;
  title: string;
  purpose: string;
  runningNote: string;
  icon: typeof TrendingUp;
}> = [
  {
    key: "market",
    code: "AGENT 01",
    title: "Market Research",
    purpose: "Buyer pain points, demand drivers & regulatory context.",
    runningNote: "Querying public market reports and industry coverage…",
    icon: TrendingUp,
  },
  {
    key: "competitor",
    code: "AGENT 02",
    title: "Competitor Research",
    purpose: "Public alternatives, positioning & documented pricing.",
    runningNote: "Comparing public competitor pages and product tiers…",
    icon: Compass,
  },
  {
    key: "leads",
    code: "AGENT 03",
    title: "Customer Discovery",
    purpose: "Public organizations scored transparently against your criteria.",
    runningNote: "Discovering public organizations and scoring alignment…",
    icon: Building2,
  },
  {
    key: "investor",
    code: "AGENT 04",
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
  const [reviewSnapshot, setReviewSnapshot] = useState<ReviewPayloadResponse | null>(null);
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
        } else if (data.status === "awaiting_human_review" || data.status === "completed") {
          foundrApi
            .getReviewPayload(researchId)
            .then((rev) => {
              if (active) setReviewSnapshot(rev);
            })
            .catch(() => {
              // Optional enrichment; main workspace functions without it
            });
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
      <div className="mx-auto max-w-4xl space-y-4 py-4">
        <Alert variant="destructive" className="rounded-2xl">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Unable to load research run</AlertTitle>
          <AlertDescription className="text-xs">{error}</AlertDescription>
        </Alert>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => window.location.reload()}>
            Retry
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/dashboard">Back to Dashboard</Link>
          </Button>
        </div>
      </div>
    );
  }

  if (!run) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 py-2">
        <div className="h-8 w-56 rounded-xl bg-secondary animate-pulse" />
        <div className="cosmic-card h-32 animate-pulse" />
        <div className="grid gap-4 sm:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="cosmic-card h-40 animate-pulse" />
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

  function collectAgentSources(agentKey: AgentType): SourceReference[] {
    const res = reviewSnapshot?.agent_results?.[agentKey];
    if (!res) return [];
    const seen = new Set<string>();
    const list: SourceReference[] = [];
    const add = (src: SourceReference) => {
      if (!src.url || seen.has(src.url)) return;
      seen.add(src.url);
      list.push(src);
    };
    res.findings.forEach((f) => f.sources.forEach(add));
    res.leads.forEach((l) => l.sources.forEach(add));
    res.investors.forEach((inv) => inv.sources.forEach(add));
    return list;
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {run.is_demo_fixture && (
        <Alert className="rounded-2xl border-amber-400/40 bg-amber-500/10 text-amber-950 dark:text-amber-200">
          <FlaskConical className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          <AlertTitle>Static Sample Preview — Not Live Research</AlertTitle>
          <AlertDescription className="text-xs">
            This run uses labeled static sample evidence to demonstrate the pipeline and human
            review gate without live external API calls.
          </AlertDescription>
        </Alert>
      )}

      {/* Workspace Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between border-b border-border/70 pb-5">
        <div>
          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-primary">
            Cosmic Agent Pipeline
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
        <div className="flex items-center gap-2.5 shrink-0">
          <RunStatusBadge status={run.status} />
          {run.status === "awaiting_human_review" && (
            <Link
              href={`/research/${run.id}/review`}
              className="cosmic-btn-primary inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Open Review
            </Link>
          )}
        </div>
      </div>

      {/* Pipeline Overview + Connected Milestones */}
      <section className="cosmic-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
            <span>Completed workstreams:</span>
            <strong className="font-mono text-foreground">{completedCount} / 4</strong>
            {runningCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/15 px-2 py-0.5 font-medium text-violet-700 dark:text-violet-300">
                <Loader2 className="h-3 w-3 animate-spin" />
                {runningCount} active
              </span>
            )}
            {failedCount > 0 && (
              <span className="rounded-full bg-rose-500/15 px-2 py-0.5 font-medium text-rose-700 dark:text-rose-300">
                {failedCount} failed
              </span>
            )}
          </div>
          <span className="font-mono text-[11px] text-muted-foreground">
            Revision cycles: {run.revision_count}
          </span>
        </div>

        {/* Connected 4-Stage Milestone Flow */}
        <div className="relative grid grid-cols-2 gap-3 sm:grid-cols-4">
          {pipelineMilestones.map((m, idx) => {
            const isHighlighted =
              m.active || (idx === currentStage && run.status !== "failed" && run.status !== "rejected");
            return (
              <div
                key={m.label}
                className={`relative rounded-xl border px-3.5 py-2.5 text-xs font-medium transition-all ${
                  m.done
                    ? "border-emerald-400/40 bg-emerald-500/12 text-emerald-700 dark:border-lime-400/35 dark:bg-lime-400/15 dark:text-lime-300"
                    : isHighlighted
                      ? "border-violet-400/60 bg-violet-500/15 text-foreground shadow-[0_0_20px_rgba(139,92,246,0.2)]"
                      : "border-border bg-secondary/45 text-muted-foreground"
                }`}
              >
                {m.label}
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4 text-xs text-muted-foreground">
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
              <Link
                href={`/research/${run.id}/review`}
                className="cosmic-btn-primary inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold"
              >
                <ShieldCheck className="h-4 w-4" />
                Review Findings &amp; Decide
                <ArrowRight className="h-4 w-4" />
              </Link>
            )}

            {(run.status === "completed" || run.status === "rejected") && (
              <Button asChild variant="outline" size="sm" className="rounded-xl">
                <Link href={`/research/${run.id}/review`}>Review History</Link>
              </Button>
            )}

            {run.status === "completed" && run.report_id && (
              <Link
                href={`/reports/${run.report_id}`}
                className="cosmic-btn-primary inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold"
              >
                <FileText className="h-4 w-4" />
                Open Strategy Report
                <ArrowRight className="h-4 w-4" />
              </Link>
            )}

            {run.status === "failed" && (
              <Button asChild variant="outline" size="sm" className="rounded-xl">
                <Link href={`/new?projectId=${run.project_id}`}>Edit Brief &amp; Retry</Link>
              </Button>
            )}
          </div>
        </div>
      </section>

      {run.status === "failed" && (
        <Alert variant="destructive" className="rounded-2xl">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Research Needs Attention</AlertTitle>
          <AlertDescription className="text-xs">
            {run.error_message || "One or more research pipelines failed to complete."}
          </AlertDescription>
        </Alert>
      )}

      {run.status === "rejected" && (
        <Alert className="rounded-2xl border-border bg-secondary/60 text-foreground">
          <XCircle className="h-4 w-4 text-muted-foreground" />
          <AlertTitle>Research Run Rejected by Founder</AlertTitle>
          <AlertDescription className="text-xs text-muted-foreground">
            Per FOUNDR governance policy, rejecting a checkpoint stops workflow execution without
            synthesizing a final report.
          </AlertDescription>
        </Alert>
      )}

      {/* Four Visually Connected Research Agents */}
      <div className="relative">
        {/* Visual desktop connector crosshair connecting all 4 parallel agent nodes */}
        <div
          aria-hidden="true"
          className="pointer-events-none hidden lg:block absolute left-1/2 top-8 bottom-8 w-px -translate-x-1/2 bg-gradient-to-b from-violet-500/0 via-violet-500/35 to-violet-500/0"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none hidden lg:block absolute top-1/2 left-10 right-10 h-px -translate-y-1/2 bg-gradient-to-r from-violet-500/0 via-violet-500/35 to-violet-500/0"
        />

        <div className="relative grid gap-4 md:grid-cols-2">
          {RESEARCH_WORKSTREAMS.map((stream) => {
            const agent = run.agents[stream.key];
            if (!agent) return null;
            const Icon = stream.icon;
            const agentSources = collectAgentSources(stream.key);
            const rawResult = reviewSnapshot?.agent_results?.[stream.key];

            return (
              <section
                key={stream.key}
                className={`cosmic-card p-5 flex flex-col justify-between gap-4 ${
                  agent.status === "running"
                    ? "border-violet-400/50 shadow-[0_0_24px_rgba(139,92,246,0.2)]"
                    : agent.status === "completed"
                      ? "cosmic-card-interactive"
                      : ""
                }`}
              >
                <div className="space-y-3.5">
                  {/* Agent Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                          agent.status === "completed"
                            ? "border-emerald-400/35 bg-emerald-500/12 text-emerald-600 dark:border-lime-400/35 dark:bg-lime-400/15 dark:text-lime-400"
                            : agent.status === "running"
                              ? "border-violet-400/45 bg-violet-500/20 text-violet-600 dark:text-violet-300 shadow-[0_0_16px_rgba(139,92,246,0.3)]"
                              : agent.status === "failed"
                                ? "border-rose-400/40 bg-rose-500/15 text-rose-500"
                                : "border-border bg-secondary/70 text-muted-foreground"
                        }`}
                      >
                        <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <div className="font-mono text-[10px] font-semibold text-primary">
                          {stream.code}
                        </div>
                        <h2 className="text-sm font-semibold text-foreground">{stream.title}</h2>
                        <p className="text-xs text-muted-foreground leading-snug mt-0.5">
                          {stream.purpose}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 text-xs font-medium shrink-0">
                      {agent.status === "completed" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 dark:bg-lime-400/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-lime-300">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          {friendlyStatusLabel(agent.status)}
                        </span>
                      ) : agent.status === "running" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-violet-700 dark:text-violet-300">
                          <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                          {friendlyStatusLabel(agent.status)}
                        </span>
                      ) : agent.status === "failed" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                          <XCircle className="h-3 w-3" aria-hidden="true" />
                          {friendlyStatusLabel(agent.status)}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-0.5 text-[11px] text-muted-foreground">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          {friendlyStatusLabel(agent.status)}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Genuine Execution Progress Bar */}
                  <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                    {agent.status === "completed" && (
                      <div className="h-full w-full bg-gradient-to-r from-violet-500 to-lime-400" />
                    )}
                    {agent.status === "running" && (
                      <div className="h-full w-2/5 rounded-full bg-gradient-to-r from-violet-600 via-fuchsia-400 to-violet-600 animate-cosmic-shimmer" />
                    )}
                    {agent.status === "failed" && <div className="h-full w-full bg-rose-500" />}
                  </div>

                  {/* Findings / Verified Breakdown OR Running State */}
                  {agent.status === "completed" ? (
                    <div className="grid grid-cols-3 divide-x divide-border/70 rounded-xl border border-border/70 bg-secondary/45 font-mono text-xs">
                      <div className="px-3 py-2">
                        <div className="text-[10px] text-muted-foreground">FINDINGS</div>
                        <div className="mt-0.5 text-sm font-semibold text-foreground">
                          {agent.findings_count}
                        </div>
                      </div>
                      <div className="px-3 py-2">
                        <div className="text-[10px] text-emerald-700 dark:text-lime-400">
                          VERIFIED
                        </div>
                        <div className="mt-0.5 text-sm font-semibold text-emerald-700 dark:text-lime-300">
                          {agent.verified_count}
                        </div>
                      </div>
                      <div className="px-3 py-2">
                        <div className="text-[10px] text-rose-700 dark:text-rose-400">
                          UNVERIFIED
                        </div>
                        <div className="mt-0.5 text-sm font-semibold text-rose-700 dark:text-rose-300">
                          {agent.unverified_count}
                        </div>
                      </div>
                    </div>
                  ) : agent.error_message ? (
                    <div className="rounded-xl border border-rose-400/35 bg-rose-500/10 p-3 text-xs text-rose-800 dark:text-rose-300">
                      {agent.error_message}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground rounded-xl border border-dashed border-border bg-secondary/30 px-3.5 py-2.5">
                      {agent.status === "running"
                        ? stream.runningNote
                        : "Queued to execute with parallel workstreams…"}
                    </p>
                  )}

                  {/* Retrieved Source Visibility (real Tavily URLs when completed & loaded) */}
                  {agentSources.length > 0 && (
                    <details className="group rounded-xl border border-border/70 bg-secondary/35 px-3 py-2 text-xs">
                      <summary className="flex cursor-pointer items-center justify-between font-medium text-foreground select-none list-none">
                        <span className="inline-flex items-center gap-1.5">
                          <Globe className="h-3.5 w-3.5 text-primary" />
                          Retrieved sources ({agentSources.length} URLs
                          {rawResult ? ` · ${rawResult.queries_executed.length} queries` : ""})
                        </span>
                        <ChevronDown className="h-3.5 w-3.5 text-muted-foreground transition-transform group-open:rotate-180" />
                      </summary>
                      <div className="mt-2.5">
                        <SourceLinks sources={agentSources.slice(0, 5)} />
                      </div>
                    </details>
                  )}
                </div>

                {/* Expandable Agent Execution Diagnostics */}
                <details className="group border-t border-border/60 pt-2.5 text-xs text-muted-foreground">
                  <summary className="flex cursor-pointer items-center justify-between font-medium hover:text-foreground select-none list-none">
                    <span>Execution diagnostics</span>
                    <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
                  </summary>
                  <div className="mt-2 grid grid-cols-2 gap-2 font-mono text-[11px] rounded-xl bg-secondary/50 p-2.5">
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
      </div>

      {/* Run Checkpoint Technical Details */}
      <details className="cosmic-card px-5 py-3.5 text-xs text-muted-foreground">
        <summary className="cursor-pointer font-semibold text-foreground select-none">
          LangGraph checkpoint &amp; provider diagnostics
        </summary>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 font-mono text-[11px] border-t border-border/70 pt-3">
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
