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
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-border/70 pb-5">
        <div>
          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-primary">
            Decision Archive
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">
            Strategy Reports
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Human-approved venture strategy documents ready for reading and Markdown or JSON export.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={refreshReports}
            disabled={loading}
            className="h-9 rounded-xl border-border bg-secondary/75"
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Link
            href="/new"
            className="cosmic-btn-primary inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold"
          >
            <Plus className="h-3.5 w-3.5" />
            New Research
          </Link>
        </div>
      </div>

      {error && (
        <Alert variant="destructive" className="rounded-2xl">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Unable to load reports</AlertTitle>
          <AlertDescription className="text-xs">{error}</AlertDescription>
        </Alert>
      )}

      {loading ? (
        <div className="space-y-3">
          {[0, 1].map((i) => (
            <div key={i} className="cosmic-card h-24 animate-pulse" />
          ))}
        </div>
      ) : completedRuns.length === 0 ? (
        <div className="cosmic-card py-12 px-4 text-center">
          <FileBarChart2
            className="mx-auto h-7 w-7 text-primary/70"
            aria-hidden="true"
          />
          <p className="mt-3 text-sm font-medium text-foreground">No strategy reports yet</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Reports are created only after you review and approve research findings.
          </p>
          <Link
            href="/new"
            className="cosmic-btn-primary mt-4 inline-flex h-9 items-center rounded-xl px-4 text-xs font-semibold"
          >
            Start Research
          </Link>
        </div>
      ) : (
        <div className="grid gap-3">
          {completedRuns.map((run) => (
            <div
              key={run.report_id}
              className="cosmic-card cosmic-card-interactive p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-base font-semibold text-foreground truncate">
                    {run.venture?.name || "Approved Strategy Report"}
                  </h2>
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:border-lime-400/35 dark:bg-lime-400/15 dark:text-lime-300">
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    Approved
                  </span>
                  {run.is_demo_fixture && (
                    <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-700 dark:text-amber-300">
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
                <Button asChild variant="outline" size="sm" className="h-9 rounded-xl">
                  <a href={foundrApi.reportJsonExportUrl(run.report_id!)}>
                    <Download className="h-3.5 w-3.5 mr-1.5" />
                    JSON
                  </a>
                </Button>
                <Link
                  href={`/reports/${run.report_id}`}
                  className="cosmic-btn-primary inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold"
                >
                  Open Report
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
