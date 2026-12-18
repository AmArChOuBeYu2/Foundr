"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Briefcase,
  CheckCircle2,
  Clock,
  Download,
  FileBarChart2,
  FlaskConical,
  Layers,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import { CosmicEvidenceMatrix } from "@/components/research-charts";
import { RunStatusBadge } from "@/components/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { foundrApi } from "@/lib/api";
import type { AgentType, ProjectResponse, ResearchRunStatus } from "@/lib/types";

const AGENT_PIPELINE_ORDER: Array<{ key: AgentType; short: string; label: string }> = [
  { key: "market", short: "MKT", label: "Market Research" },
  { key: "competitor", short: "CMP", label: "Competitor Research" },
  { key: "leads", short: "CST", label: "Customer Discovery" },
  { key: "investor", short: "INV", label: "Investor Discovery" },
];

type RunFilter = "all" | "attention" | "active" | "completed";

function formatRelativeTime(isoDate: string): string {
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(isoDate).toLocaleDateString();
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export default function DashboardPage() {
  const [projects, setProjects] = useState<ProjectResponse[]>([]);
  const [runs, setRuns] = useState<ResearchRunStatus[]>([]);
  const [greeting, setGreeting] = useState("Dashboard");
  const [filter, setFilter] = useState<RunFilter>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const id = requestAnimationFrame(() => setGreeting(getGreeting()));
    return () => cancelAnimationFrame(id);
  }, []);

  async function fetchDashboardData() {
    const [projData, runsData] = await Promise.all([
      foundrApi.listProjects(),
      foundrApi.listRuns(30),
    ]);
    return { projData, runsData };
  }

  async function loadDashboard() {
    setLoading(true);
    setError(null);
    try {
      const { projData, runsData } = await fetchDashboardData();
      setProjects(projData);
      setRuns(runsData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load workspace overview.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetchDashboardData()
      .then(({ projData, runsData }) => {
        if (!active) return;
        setProjects(projData);
        setRuns(runsData);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load workspace overview.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const pendingReviews = useMemo(
    () => runs.filter((r) => r.status === "awaiting_human_review"),
    [runs],
  );
  const inProgressRuns = useMemo(
    () => runs.filter((r) => ["pending", "running", "synthesizing"].includes(r.status)),
    [runs],
  );
  const completedReports = useMemo(
    () => runs.filter((r) => r.status === "completed" && r.report_id),
    [runs],
  );

  // Compute genuine evidence verification stats exclusively from persisted agent run states.
  const evidenceStats = useMemo(() => {
    let totalFindings = 0;
    let totalVerified = 0;
    let totalUnverified = 0;
    let completedAgentSlots = 0;
    let runningAgentSlots = 0;

    runs.forEach((run) => {
      AGENT_PIPELINE_ORDER.forEach(({ key }) => {
        const st = run.agents[key];
        if (!st) return;
        totalFindings += st.findings_count || 0;
        totalVerified += st.verified_count || 0;
        totalUnverified += st.unverified_count || 0;
        if (st.status === "completed") completedAgentSlots += 1;
        if (st.status === "running") runningAgentSlots += 1;
      });
    });

    const verifiedPct =
      totalFindings > 0 ? Math.round((totalVerified / totalFindings) * 100) : null;

    return {
      totalFindings,
      totalVerified,
      totalUnverified,
      completedAgentSlots,
      runningAgentSlots,
      verifiedPct,
    };
  }, [runs]);

  const filteredRuns = useMemo(() => {
    return runs.filter((run) => {
      if (filter === "attention") return run.status === "awaiting_human_review";
      if (filter === "active") {
        return ["pending", "running", "synthesizing"].includes(run.status);
      }
      if (filter === "completed") return run.status === "completed";
      return true;
    });
  }, [runs, filter]);

  function cycleFilter() {
    setFilter((prev) => {
      if (prev === "all") return "attention";
      if (prev === "attention") return "active";
      if (prev === "active") return "completed";
      return "all";
    });
  }

  const filterLabel =
    filter === "attention"
      ? `Needs Review (${pendingReviews.length})`
      : filter === "active"
        ? `In Progress (${inProgressRuns.length})`
        : filter === "completed"
          ? `Completed (${completedReports.length})`
          : `All Runs (${runs.length})`;

  return (
    <div className="space-y-6">
      {/* Command Header Row (matching reference header rhythm) */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="inline-flex h-2 w-2 rounded-full bg-violet-500 shadow-[0_0_8px_rgba(139,92,246,0.8)]" />
            <span>{greeting} · Venture Command Centre</span>
          </div>
          <h1 className="mt-1 text-2xl sm:text-[1.75rem] font-bold tracking-tight text-foreground">
            Dashboard
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={cycleFilter}
            title="Cycle run scope filter"
            className="inline-flex h-9 items-center gap-2 rounded-xl border border-border bg-secondary/75 px-3.5 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-accent/50"
          >
            <Clock className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
            <span>{filterLabel}</span>
          </button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={loadDashboard}
            disabled={loading}
            className="h-9 rounded-xl border-border bg-secondary/75 px-3 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>

          <Link
            href={completedReports[0]?.report_id ? `/reports/${completedReports[0].report_id}` : "/reports"}
            className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-secondary/75 px-3.5 text-xs font-medium text-foreground hover:border-primary/40 transition-colors"
          >
            <FileBarChart2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            View Reports
          </Link>

          <Link
            href="/new"
            className="cosmic-btn-primary inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Start Research
          </Link>
        </div>
      </div>

      {error && (
        <Alert variant="destructive" className="rounded-2xl">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Unable to reach backend</AlertTitle>
          <AlertDescription className="text-xs">{error}</AlertDescription>
        </Alert>
      )}

      {/* 4-Card Cosmic KPI Row (100% real database counts) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: Active Ventures */}
        <Link
          href="/ventures"
          className="cosmic-card cosmic-card-interactive p-5 flex flex-col justify-between gap-4"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">Active Ventures</span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-secondary/70 text-muted-foreground">
              <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono text-2xl sm:text-[1.75rem] font-bold tracking-tight text-foreground">
                {loading ? "—" : projects.length}
              </span>
              {!loading && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 dark:bg-lime-400/20 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-lime-300">
                  <ArrowUpRight className="h-3 w-3" />
                  {runs.length} runs
                </span>
              )}
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground truncate">
              {loading
                ? "Syncing portfolio…"
                : projects[0]
                  ? `Latest: ${projects[0].name}`
                  : "Create your first venture brief"}
            </p>
          </div>
        </Link>

        {/* Card 2: Pending Founder Reviews */}
        <Link
          href={pendingReviews[0] ? `/research/${pendingReviews[0].id}/review` : "/research"}
          className="cosmic-card cosmic-card-interactive p-5 flex flex-col justify-between gap-4"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">Pending Approvals</span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-secondary/70 text-muted-foreground">
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono text-2xl sm:text-[1.75rem] font-bold tracking-tight text-foreground">
                {loading ? "—" : pendingReviews.length}
              </span>
              {!loading && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    pendingReviews.length > 0
                      ? "bg-orange-500/20 text-orange-700 dark:bg-orange-500/25 dark:text-orange-300"
                      : "bg-emerald-500/15 dark:bg-lime-400/20 text-emerald-700 dark:text-lime-300"
                  }`}
                >
                  {pendingReviews.length > 0 ? "Action needed" : "Queue clear"}
                </span>
              )}
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">
              Mandatory human gate before synthesis
            </p>
          </div>
        </Link>

        {/* Card 3: Verified Evidence */}
        <Link
          href="/research"
          className="cosmic-card cosmic-card-interactive p-5 flex flex-col justify-between gap-4"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">Verified Evidence</span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-secondary/70 text-muted-foreground">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono text-2xl sm:text-[1.75rem] font-bold tracking-tight text-foreground">
                {loading ? "—" : evidenceStats.totalVerified}
              </span>
              {!loading && (
                <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/15 px-2 py-0.5 text-[11px] font-semibold text-violet-700 dark:text-violet-300">
                  {evidenceStats.verifiedPct !== null
                    ? `${evidenceStats.verifiedPct}% grounded`
                    : `${evidenceStats.totalFindings} total`}
                </span>
              )}
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">
              {evidenceStats.totalFindings} total claims · {evidenceStats.totalUnverified} unverified
            </p>
          </div>
        </Link>

        {/* Card 4: Agent & Report Execution */}
        <Link
          href="/reports"
          className="cosmic-card cosmic-card-interactive p-5 flex flex-col justify-between gap-4"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">Approved Reports</span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-secondary/70 text-muted-foreground">
              <Activity className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono text-2xl sm:text-[1.75rem] font-bold tracking-tight text-foreground">
                {loading ? "—" : completedReports.length}
              </span>
              {!loading && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 dark:bg-lime-400/20 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-lime-300">
                  {inProgressRuns.length > 0
                    ? `${inProgressRuns.length} running`
                    : `${evidenceStats.completedAgentSlots} agent runs`}
                </span>
              )}
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">
              Exportable strategy &amp; 30-day plans
            </p>
          </div>
        </Link>
      </div>

      {/* Main Cosmic Bento Split (Left: Evidence Matrix Chart | Right: Signature Violet Activity Panel) */}
      <div className="grid gap-5 lg:grid-cols-12 items-stretch">
        {/* Left (~58%): Segmented Evidence & Agent Matrix Card */}
        <section className="cosmic-card lg:col-span-7 p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-primary" aria-hidden="true" />
                <h2 className="text-base font-semibold text-foreground">
                  Evidence &amp; Verification Matrix
                </h2>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Verified vs uncertain claims across recent venture runs (click any column to inspect)
              </p>
            </div>
            <Link
              href="/research"
              aria-label="Open all research runs"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-secondary/70 text-muted-foreground hover:border-primary/40 hover:text-foreground transition-colors"
            >
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {loading ? (
            <div className="h-56 rounded-xl border border-border bg-secondary/40 animate-pulse" />
          ) : (
            <CosmicEvidenceMatrix runs={filteredRuns} />
          )}

          {/* Real 4-Agent Completion Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 border-t border-border/70 pt-4">
            {AGENT_PIPELINE_ORDER.map((agent) => {
              const completed = runs.filter((r) => r.agents[agent.key]?.status === "completed").length;
              const running = runs.filter((r) => r.agents[agent.key]?.status === "running").length;
              return (
                <div
                  key={agent.key}
                  className="rounded-xl border border-border/70 bg-secondary/40 px-3 py-2 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] font-semibold text-primary">
                      {agent.short}
                    </span>
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        running > 0
                          ? "bg-violet-400 animate-pulse"
                          : completed > 0
                            ? "bg-lime-400"
                            : "bg-muted-foreground/40"
                      }`}
                    />
                  </div>
                  <div className="mt-1 font-medium text-foreground truncate">{agent.label}</div>
                  <div className="font-mono text-[10px] text-muted-foreground">
                    {completed} completed{running > 0 ? ` · ${running} live` : ""}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Right (~42%): Vibrant Violet Featured Recent Activity & Action Queue */}
        <section className="cosmic-feature-violet lg:col-span-5 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-white">Recent Activity</h2>
              <p className="mt-0.5 text-xs text-violet-100/80">
                Pending founder checkpoints, live runs &amp; reports
              </p>
            </div>
            <Link
              href="/research"
              aria-label="View all activity"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/15 text-white hover:bg-white/25 transition-colors"
            >
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {loading ? (
            <div className="space-y-2.5 flex-1">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-14 rounded-xl bg-white/12 animate-pulse" />
              ))}
            </div>
          ) : filteredRuns.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center rounded-xl border border-white/20 bg-white/10 p-6 text-center space-y-3">
              <Sparkles className="h-6 w-6 text-white/85" aria-hidden="true" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-white">No research activity yet</p>
                <p className="text-xs text-violet-100/80">
                  Launch a venture brief to activate the four source-grounded research agents.
                </p>
              </div>
              <Link
                href="/new"
                className="inline-flex h-8 items-center rounded-xl bg-white px-3.5 text-xs font-semibold text-violet-900 hover:bg-violet-50 transition-colors"
              >
                Start First Research
              </Link>
            </div>
          ) : (
            <div className="space-y-2.5 flex-1">
              {filteredRuns.slice(0, 5).map((run) => {
                const targetHref =
                  run.status === "awaiting_human_review"
                    ? `/research/${run.id}/review`
                    : run.status === "completed" && run.report_id
                      ? `/reports/${run.report_id}`
                      : `/research/${run.id}`;

                const isCompleted = run.status === "completed";
                const isReview = run.status === "awaiting_human_review";
                const isFailed = run.status === "failed" || run.status === "rejected";
                const statusText = isReview
                  ? "Awaiting founder approval"
                  : isCompleted
                    ? "Approved strategy report ready"
                    : run.status === "synthesizing"
                      ? "Synthesizing approved report"
                      : run.status === "failed"
                        ? "Execution attention required"
                        : run.status === "rejected"
                          ? "Rejected at founder checkpoint"
                          : "Agents gathering public sources";

                return (
                  <Link
                    key={run.id}
                    href={targetHref}
                    className="flex items-center justify-between gap-3 rounded-xl border border-white/18 bg-white/12 px-3.5 py-2.5 backdrop-blur-xs transition-all hover:bg-white/20 hover:border-white/35"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full shadow-inner ${
                          isCompleted
                            ? "bg-lime-400 text-slate-950"
                            : isReview
                              ? "bg-orange-500 text-white"
                              : isFailed
                                ? "bg-rose-500 text-white"
                                : "bg-white/20 text-white"
                        }`}
                      >
                        {isCompleted ? (
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        ) : isFailed ? (
                          <XCircle className="h-4 w-4" aria-hidden="true" />
                        ) : isReview ? (
                          <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Clock className="h-4 w-4 animate-pulse" aria-hidden="true" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-white truncate">
                            {run.venture?.name || "Venture Run"}
                          </span>
                          {run.is_demo_fixture && (
                            <span className="rounded bg-white/20 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-white">
                              Sample
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-violet-100/80 truncate">{statusText}</p>
                      </div>
                    </div>

                    <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 font-mono text-[10px] text-white/95 shrink-0">
                      <Clock className="h-2.5 w-2.5 opacity-80" aria-hidden="true" />
                      {formatRelativeTime(run.updated_at)}
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Bottom Portfolio & Approved Reports Strip */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Saved Ventures */}
        <section className="cosmic-card lg:col-span-6 overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-border/70 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-primary" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-foreground">Saved Ventures</h2>
            </div>
            <Link href="/ventures" className="text-xs font-medium text-primary hover:underline">
              All ({projects.length})
            </Link>
          </div>
          {loading ? (
            <div className="p-4 space-y-2">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-12 rounded-xl bg-secondary/50 animate-pulse" />
              ))}
            </div>
          ) : projects.length === 0 ? (
            <div className="p-6 text-center text-xs text-muted-foreground">
              No saved ventures yet.{" "}
              <Link href="/new" className="font-semibold text-primary hover:underline">
                Create one →
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-border/60">
              {projects.slice(0, 4).map((proj) => (
                <li
                  key={proj.id}
                  className="flex items-center justify-between gap-3 px-5 py-3 text-xs hover:bg-secondary/40 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-foreground truncate text-sm">{proj.name}</p>
                      {proj.latest_run_status && <RunStatusBadge status={proj.latest_run_status} />}
                    </div>
                    <p className="text-muted-foreground truncate mt-0.5">
                      {proj.industry} · {proj.geography}
                    </p>
                  </div>
                  <Link
                    href={`/new?projectId=${proj.id}`}
                    className="shrink-0 rounded-xl border border-border bg-secondary/70 px-3 py-1.5 font-medium text-foreground hover:border-primary/40 transition-colors"
                  >
                    New Run
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Approved Strategy Reports */}
        <section className="cosmic-card lg:col-span-6 overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-border/70 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <FileBarChart2 className="h-4 w-4 text-primary" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-foreground">Strategy Reports</h2>
            </div>
            <Link href="/reports" className="text-xs font-medium text-primary hover:underline">
              All ({completedReports.length})
            </Link>
          </div>
          {loading ? (
            <div className="p-4 space-y-2">
              {[0, 1].map((i) => (
                <div key={i} className="h-12 rounded-xl bg-secondary/50 animate-pulse" />
              ))}
            </div>
          ) : completedReports.length === 0 ? (
            <div className="p-6 text-center text-xs text-muted-foreground">
              Approved reports appear here after founder checkpoint sign-off.
            </div>
          ) : (
            <ul className="divide-y divide-border/60">
              {completedReports.slice(0, 4).map((run) => (
                <li
                  key={run.report_id}
                  className="flex items-center justify-between gap-3 px-5 py-3 text-xs hover:bg-secondary/40 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CheckCircle2
                      className="h-4 w-4 text-emerald-600 dark:text-lime-400 shrink-0"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <span className="font-semibold text-foreground truncate block text-sm">
                        {run.venture?.name || "Approved Strategy Report"}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        {new Date(run.updated_at).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    {run.is_demo_fixture && (
                      <FlaskConical className="h-3.5 w-3.5 text-amber-500" aria-label="Sample" />
                    )}
                    <a
                      href={foundrApi.reportJsonExportUrl(run.report_id!)}
                      title="Download JSON"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-border bg-secondary/60 text-muted-foreground hover:text-foreground"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="sr-only">Download JSON</span>
                    </a>
                    <Link
                      href={`/reports/${run.report_id}`}
                      className="inline-flex h-8 items-center gap-1 rounded-xl bg-primary/15 px-3 font-semibold text-primary hover:bg-primary/25 transition-colors"
                    >
                      Read
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
