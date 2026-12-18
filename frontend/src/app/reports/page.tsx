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
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { foundrApi } from "@/lib/api";
import type { ResearchRunStatus } from "@/lib/types";

export default function ReportsIndexPage() {
  const [completedRuns, setCompletedRuns] = useState<ResearchRunStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function refreshReports() {
    setLoading(true);
    setError(null);
    try {
      const runs = await foundrApi.listRuns(50);
      setCompletedRuns(runs.filter((r) => r.status === "completed" && r.report_id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load reports.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    foundrApi
      .listRuns(50)
      .then((runs) => {
        if (!active) return;
        setCompletedRuns(runs.filter((r) => r.status === "completed" && r.report_id));
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load reports.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="mx-auto max-w-6xl px-4 py-7 sm:px-6 space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-border pb-5">
        <div>
          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-primary">
            Decision Archive
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">Reports</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Human-approved venture strategy documents ready for review and Markdown or JSON export.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button variant="outline" size="sm" onClick={refreshReports} disabled={loading}>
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
          <AlertTitle>Unable to load reports</AlertTitle>
          <AlertDescription className="text-xs">{error}</AlertDescription>
        </Alert>
      )}

      {loading ? (
        <div className="space-y-3">
          {[0, 1].map((i) => (
            <div key={i} className="h-24 rounded-xl border border-border bg-card animate-pulse" />
          ))}
        </div>
      ) : completedRuns.length === 0 ? (
        <div className="rounded-xl border border-border bg-card py-12 px-4 text-center">
          <FileBarChart2
            className="mx-auto h-7 w-7 text-muted-foreground/60"
            aria-hidden="true"
          />
          <p className="mt-3 text-sm font-medium text-foreground">No strategy reports yet</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Reports are created only after you review and approve research findings.
          </p>
          <Button asChild size="sm" className="mt-4">
            <Link href="/new">Start Research</Link>
          </Button>
        </div>
      ) : (
        <div className="divide-y divide-border rounded-xl border border-border bg-card overflow-hidden">
          {completedRuns.map((run) => (
            <div
              key={run.report_id}
              className="p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between hover:bg-muted/25 transition-colors"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-base font-semibold text-foreground truncate">
                    {run.venture?.name || "Approved Strategy Report"}
                  </h2>
                  <span className="inline-flex items-center gap-1 rounded-md border border-emerald-300/80 bg-emerald-50/90 px-2 py-0.5 text-[11px] font-medium text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    Approved
                  </span>
                  {run.is_demo_fixture && (
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-900 dark:bg-amber-950/60 dark:text-amber-300">
                      Sample
                    </span>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  {run.venture
                    ? `${run.venture.industry} · ${run.venture.geography}`
                    : "Human-approved strategy document"}{" "}
                  · Generated {new Date(run.updated_at).toLocaleDateString()}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button asChild variant="outline" size="sm">
                  <a href={foundrApi.reportJsonExportUrl(run.report_id!)}>
                    <Download className="h-3.5 w-3.5 mr-1.5" />
                    JSON
                  </a>
                </Button>
                <Button asChild size="sm">
                  <Link href={`/reports/${run.report_id}`}>
                    Open Report
                    <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
                  </Link>
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
