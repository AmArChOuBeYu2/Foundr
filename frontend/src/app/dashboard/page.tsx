"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Download,
  FileBarChart2,
  Plus,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { RunStatusBadge } from "@/components/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { foundrApi } from "@/lib/api";
import type { AgentType, ProjectResponse, ResearchRunStatus } from "@/lib/types";

const AGENT_PIPELINE_ORDER: Array<{ key: AgentType; short: string; label: string }> = [
  { key: "market", short: "M", label: "Market" },
  { key: "competitor", short: "C", label: "Competitor" },
  { key: "leads", short: "L", label: "Customer" },
  { key: "investor", short: "I", label: "Investor" },
];

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function agentDotClass(status: string | undefined): string {
  if (status === "completed") return "bg-emerald-500";
  if (status === "running") return "bg-primary animate-pulse";
  if (status === "failed") return "bg-rose-500";
  return "bg-muted-foreground/30";
}

export default function DashboardPage() {
  const [projects, setProjects] = useState<ProjectResponse[]>([]);
  const [runs, setRuns] = useState<ResearchRunStatus[]>([]);
  const [greeting, setGreeting] = useState("Command Centre");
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

  const pendingReviews = runs.filter((r) => r.status === "awaiting_human_review");
  const inProgressRuns = runs.filter((r) =>
    ["pending", "running", "synthesizing"].includes(r.status),
  );
  const recentReports = runs.filter((r) => r.status === "completed" && r.report_id).slice(0, 6);

  return (
    <div className="mx-auto max-w-6xl px-4 py-7 sm:px-6 space-y-6">
      {/* Command Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-border pb-5">
        <div>
          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-primary">
            Founder Command Centre
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">{greeting}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Monitor active research pipelines, clear pending founder approvals, and open strategic
            reports.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button variant="outline" size="sm" onClick={loadDashboard} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button asChild size="sm">
            <Link href="/new">
              <Plus className="h-3.5 w-3.5 mr-1.5" />
              New Research
            </Link>
          </Button>
        </div>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Unable to reach backend</AlertTitle>
          <AlertDescription className="text-xs">{error}</AlertDescription>
        </Alert>
      )}

      {/* Real Workspace Summary Strip (Actual counts only — never synthetic analytics) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-px rounded-lg border border-border bg-border overflow-hidden">
        {[
          {
            label: "Active Ventures",
            value: loading ? "—" : projects.length,
            href: "/ventures",
          },
          {
            label: "Research In Progress",
            value: loading ? "—" : inProgressRuns.length,
            href: "/research",
          },
          {
            label: "Pending Reviews",
            value: loading ? "—" : pendingReviews.length,
            href: pendingReviews[0] ? `/research/${pendingReviews[0].id}/review` : "/research",
            highlight: !loading && pendingReviews.length > 0,
          },
          {
            label: "Approved Reports",
            value: loading ? "—" : runs.filter((r) => r.status === "completed" && r.report_id).length,
            href: "/reports",
          },
        ].map((metric) => (
          <Link
            key={metric.label}
            href={metric.href}
            className="bg-card px-4 py-3.5 hover:bg-muted/40 transition-colors"
          >
            <div className="text-xs text-muted-foreground">{metric.label}</div>
            <div
              className={`mt-1 text-xl font-mono font-semibold ${
                metric.highlight ? "text-primary" : "text-foreground"
              }`}
            >
              {metric.value}
            </div>
          </Link>
        ))}
      </div>

      {/* Priority Queue: Pending Founder Reviews */}
      {!loading && pendingReviews.length > 0 && (
        <section
          aria-label="Pending founder reviews"
          className="rounded-xl border border-primary/35 bg-accent/40 overflow-hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-primary/20 px-4 py-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-primary" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-foreground">
                Pending Founder Reviews ({pendingReviews.length})
              </h2>
            </div>
            <span className="text-xs text-muted-foreground">
              Paused at human approval gate prior to report synthesis
            </span>
          </div>
          <div className="divide-y divide-border bg-card/85">
            {pendingReviews.map((run) => (
              <div
                key={run.id}
                className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-foreground truncate">
                      {run.venture?.name || "Venture Research"}
                    </span>
                    {run.is_demo_fixture && (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-900 dark:bg-amber-950/60 dark:text-amber-300">
                        Static Sample
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground truncate">
                    {run.venture
                      ? `${run.venture.industry} · ${run.venture.geography}`
                      : "All workstreams ready for evidence inspection"}
                  </p>
                </div>
                <Button asChild size="sm" className="shrink-0">
                  <Link href={`/research/${run.id}/review`}>
                    Open Review Workspace
                    <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
                  </Link>
                </Button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Asymmetric Command Centre Columns */}
      <div className="grid gap-6 lg:grid-cols-12 items-start">
        {/* Left (7 cols): Pipeline & Research Activity */}
        <section className="lg:col-span-7 rounded-xl border border-border bg-card overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3.5">
            <div>
              <h2 className="text-sm font-semibold text-foreground">Research Pipeline</h2>
              <p className="text-xs text-muted-foreground">
                Live execution across Market, Competitor, Customer, and Investor tracks
              </p>
            </div>
            {runs.length > 0 && (
              <Link href="/research" className="text-xs font-medium text-primary hover:underline">
                View all
              </Link>
            )}
          </div>

          {loading ? (
            <div className="p-4 space-y-2.5" aria-label="Loading overview">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-14 rounded-md border border-border bg-muted/40 animate-pulse"
                />
              ))}
            </div>
          ) : runs.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-sm font-medium text-foreground">No research runs yet</p>
              <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                Start a venture research brief to launch the four evidence-gathering pipelines.
              </p>
              <Button asChild size="sm">
                <Link href="/new">Start First Research</Link>
              </Button>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {runs.slice(0, 7).map((run) => (
                <div
                  key={run.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-muted/30 transition-colors text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-foreground truncate">
                        {run.venture?.name || "Venture Run"}
                      </span>
                      {run.is_demo_fixture && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-900 dark:bg-amber-950/60 dark:text-amber-300">
                          Sample
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5" aria-label="Workstream status">
                        {AGENT_PIPELINE_ORDER.map((a) => {
                          const st = run.agents[a.key]?.status;
                          return (
                            <span
                              key={a.key}
                              title={`${a.label}: ${st || "pending"}`}
                              className="inline-flex items-center gap-1 font-mono text-[10px]"
                            >
                              <span className={`h-1.5 w-1.5 rounded-full ${agentDotClass(st)}`} />
                              {a.short}
                            </span>
                          );
                        })}
                      </span>
                      <span>Updated {new Date(run.updated_at).toLocaleDateString()}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <RunStatusBadge status={run.status} />
                    <Link
                      href={
                        run.status === "awaiting_human_review"
                          ? `/research/${run.id}/review`
                          : run.status === "completed" && run.report_id
                            ? `/reports/${run.report_id}`
                            : `/research/${run.id}`
                      }
                      className="font-semibold text-primary hover:underline inline-flex items-center gap-1"
                    >
                      {run.status === "awaiting_human_review"
                        ? "Review"
                        : run.status === "completed" && run.report_id
                          ? "Report"
                          : "Open"}
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Right (5 cols): Active Ventures & Recent Reports */}
        <div className="lg:col-span-5 space-y-6">
          {/* Active Ventures */}
          <section className="rounded-xl border border-border bg-card overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3.5">
              <h2 className="text-sm font-semibold text-foreground">Active Ventures</h2>
              {projects.length > 0 && (
                <Link href="/ventures" className="text-xs font-medium text-primary hover:underline">
                  All ({projects.length})
                </Link>
              )}
            </div>

            {loading ? (
              <div className="p-4 space-y-2">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-12 rounded bg-muted/40 animate-pulse" />
                ))}
              </div>
            ) : projects.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground">
                No ventures saved yet.{" "}
                <Link href="/new" className="font-semibold text-primary hover:underline">
                  Create one
                </Link>
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {projects.slice(0, 5).map((proj) => (
                  <li
                    key={proj.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-xs hover:bg-muted/30 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-foreground truncate text-sm">{proj.name}</p>
                      <p className="text-muted-foreground truncate mt-0.5">
                        {proj.industry} · {proj.geography}
                      </p>
                    </div>
                    <Link
                      href={`/new?projectId=${proj.id}`}
                      className="shrink-0 rounded-md border border-border bg-background px-2.5 py-1 font-medium text-foreground hover:bg-muted transition-colors"
                    >
                      New Run
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Recently Generated Reports */}
          <section className="rounded-xl border border-border bg-card overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3.5">
              <div className="flex items-center gap-2">
                <FileBarChart2 className="h-4 w-4 text-primary" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-foreground">Generated Reports</h2>
              </div>
              {recentReports.length > 0 && (
                <Link href="/reports" className="text-xs font-medium text-primary hover:underline">
                  All
                </Link>
              )}
            </div>

            {loading ? (
              <div className="p-4">
                <div className="h-12 rounded bg-muted/40 animate-pulse" />
              </div>
            ) : recentReports.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground">
                Approved strategy reports appear here after founder sign-off.
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {recentReports.map((run) => (
                  <li
                    key={run.report_id}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-xs hover:bg-muted/30 transition-colors"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <CheckCircle2
                        className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="font-medium text-foreground truncate text-sm">
                        {run.venture?.name || "Approved Strategy Report"}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <a
                        href={foundrApi.reportJsonExportUrl(run.report_id!)}
                        title="Download JSON"
                        className="text-muted-foreground hover:text-foreground"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="sr-only">Download JSON</span>
                      </a>
                      <Link
                        href={`/reports/${run.report_id}`}
                        className="font-semibold text-primary hover:underline inline-flex items-center gap-1"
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
    </div>
  );
}
