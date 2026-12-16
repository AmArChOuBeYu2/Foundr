"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Clock,
  FileBarChart2,
  Plus,
  RefreshCw,
} from "lucide-react";
import { RunStatusBadge } from "@/components/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { foundrApi } from "@/lib/api";
import type { ProjectResponse, ResearchRunStatus } from "@/lib/types";

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export default function DashboardPage() {
  const [projects, setProjects] = useState<ProjectResponse[]>([]);
  const [runs, setRuns] = useState<ResearchRunStatus[]>([]);
  const [greeting, setGreeting] = useState("Welcome back");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const id = requestAnimationFrame(() => setGreeting(getGreeting()));
    return () => cancelAnimationFrame(id);
  }, []);

  async function fetchDashboardData() {
    const [projData, runsData] = await Promise.all([
      foundrApi.listProjects(),
      foundrApi.listRuns(25),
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
  const recentReports = runs.filter((r) => r.status === "completed" && r.report_id).slice(0, 5);
  const recentActivity = runs.slice(0, 6);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">{greeting}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Track your ventures, follow live research progress, and sign off on pending evidence.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={loadDashboard} disabled={loading}>
            <RefreshCw className={`h-4 w-4 mr-1.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button asChild size="sm">
            <Link href="/new">
              <Plus className="h-4 w-4 mr-1.5" />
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

      {/* 1. Needs Your Attention — Pending Founder Reviews */}
      {!loading && pendingReviews.length > 0 && (
        <section aria-label="Pending founder reviews">
          <Card className="border-primary/40 bg-accent/40">
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base text-foreground">
                    Needs Your Attention ({pendingReviews.length})
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Research finished and is paused waiting for your approval before creating a
                    report.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {pendingReviews.map((run) => (
                <div
                  key={run.id}
                  className="flex flex-col gap-3 rounded-lg border border-border bg-card p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-foreground truncate">
                        {run.venture?.name || "Venture Research"}
                      </p>
                      {run.is_demo_fixture && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-900 dark:bg-amber-950/60 dark:text-amber-300">
                          Static Sample
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground truncate">
                      {run.venture
                        ? `${run.venture.industry} · ${run.venture.geography}`
                        : "Ready for founder evidence review"}
                    </p>
                  </div>
                  <Button asChild size="sm" className="shrink-0">
                    <Link href={`/research/${run.id}/review`}>
                      Review & Decide
                      <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
                    </Link>
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        </section>
      )}

      {/* 2. Active Ventures & 3. Research Activity + Recent Reports */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Active Ventures */}
        <Card className="lg:col-span-5">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Briefcase className="h-4 w-4 text-primary" aria-hidden="true" />
                Active Ventures
              </CardTitle>
              <CardDescription className="text-xs mt-1">
                Ventures you are evaluating
              </CardDescription>
            </div>
            {projects.length > 0 && (
              <Link href="/ventures" className="text-xs font-medium text-primary hover:underline">
                View all
              </Link>
            )}
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-2.5" aria-label="Loading ventures">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-16 rounded-md border border-border bg-muted/50 animate-pulse"
                  />
                ))}
              </div>
            ) : projects.length === 0 ? (
              <div className="rounded-md border border-dashed border-border p-6 text-center">
                <p className="text-sm font-medium text-foreground">No ventures yet</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Start by describing your product idea, market, and ideal customer.
                </p>
                <Button asChild size="sm" className="mt-4">
                  <Link href="/new">Start Research</Link>
                </Button>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {projects.slice(0, 5).map((proj) => (
                  <li
                    key={proj.id}
                    className="rounded-md border border-border bg-muted/35 p-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground truncate">{proj.name}</p>
                      <p className="text-xs text-muted-foreground truncate">
                        {proj.industry} · {proj.geography}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {proj.latest_run_status && <RunStatusBadge status={proj.latest_run_status} />}
                      <Link
                        href={`/new?projectId=${proj.id}`}
                        className="text-xs font-medium text-primary hover:underline"
                      >
                        Run again
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Right column: Recent Research Activity & Recent Reports */}
        <div className="space-y-6 lg:col-span-7">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <Clock className="h-4 w-4 text-primary" aria-hidden="true" />
                  Recent Research Activity
                </CardTitle>
                <CardDescription className="text-xs mt-1">
                  Live status of recent venture evaluations
                </CardDescription>
              </div>
              {runs.length > 0 && (
                <Link href="/research" className="text-xs font-medium text-primary hover:underline">
                  All research
                </Link>
              )}
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="space-y-2.5" aria-label="Loading activity">
                  {[0, 1, 2].map((i) => (
                    <div
                      key={i}
                      className="h-14 rounded-md border border-border bg-muted/50 animate-pulse"
                    />
                  ))}
                </div>
              ) : recentActivity.length === 0 ? (
                <div className="rounded-md border border-dashed border-border p-6 text-center">
                  <p className="text-sm font-medium text-foreground">No research runs yet</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Launch a research run to monitor market, competitor, customer, and investor
                    progress here.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-border rounded-md border border-border bg-card">
                  {recentActivity.map((run) => (
                    <li
                      key={run.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3 text-xs"
                    >
                      <div className="min-w-0">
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
                        <p className="mt-0.5 text-muted-foreground">
                          Updated {new Date(run.updated_at).toLocaleString()}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <RunStatusBadge status={run.status} />
                        <Link
                          href={
                            run.status === "awaiting_human_review"
                              ? `/research/${run.id}/review`
                              : `/research/${run.id}`
                          }
                          className="font-medium text-primary hover:underline inline-flex items-center gap-1"
                        >
                          {run.status === "awaiting_human_review" ? "Review" : "Open"}
                          <ArrowRight className="h-3 w-3" />
                        </Link>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <FileBarChart2 className="h-4 w-4 text-primary" aria-hidden="true" />
                  Recently Generated Reports
                </CardTitle>
                <CardDescription className="text-xs mt-1">
                  Strategy reports synthesized after your approval
                </CardDescription>
              </div>
              {recentReports.length > 0 && (
                <Link href="/reports" className="text-xs font-medium text-primary hover:underline">
                  All reports
                </Link>
              )}
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="h-16 rounded-md border border-border bg-muted/50 animate-pulse" />
              ) : recentReports.length === 0 ? (
                <div className="rounded-md border border-dashed border-border p-5 text-center">
                  <p className="text-xs text-muted-foreground">
                    Approved strategy reports appear here once you complete a founder review.
                  </p>
                </div>
              ) : (
                <ul className="space-y-2">
                  {recentReports.map((run) => (
                    <li
                      key={run.report_id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/35 px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <CheckCircle2
                          className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                          aria-hidden="true"
                        />
                        <span className="text-sm font-medium text-foreground truncate">
                          {run.venture?.name || "Approved Strategy Report"}
                        </span>
                      </div>
                      <Link
                        href={`/reports/${run.report_id}`}
                        className="font-semibold text-primary hover:underline inline-flex items-center gap-1 shrink-0"
                      >
                        Read Report
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
