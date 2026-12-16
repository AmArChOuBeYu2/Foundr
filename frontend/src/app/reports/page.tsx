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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Reports</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Human-approved venture intelligence reports ready for reading and export.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={refreshReports} disabled={loading}>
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
          <AlertTitle>Unable to load reports</AlertTitle>
          <AlertDescription className="text-xs">{error}</AlertDescription>
        </Alert>
      )}

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[0, 1].map((i) => (
            <div key={i} className="h-32 rounded-lg border border-border bg-muted/40 animate-pulse" />
          ))}
        </div>
      ) : completedRuns.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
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
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {completedRuns.map((run) => (
            <Card key={run.report_id}>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <CardTitle className="text-base truncate">
                      {run.venture?.name || "Approved Strategy Report"}
                    </CardTitle>
                    <CardDescription className="text-xs mt-0.5">
                      {run.venture
                        ? `${run.venture.industry} · ${run.venture.geography}`
                        : "Human-approved report"}
                    </CardDescription>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    Approved
                  </span>
                </div>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 text-xs pt-0">
                <span className="text-muted-foreground">
                  Generated {new Date(run.updated_at).toLocaleDateString()}
                </span>
                <div className="flex items-center gap-3">
                  <a
                    href={foundrApi.reportJsonExportUrl(run.report_id!)}
                    className="inline-flex items-center gap-1 font-medium text-muted-foreground hover:text-foreground hover:underline"
                  >
                    <Download className="h-3.5 w-3.5" />
                    JSON
                  </a>
                  <Link
                    href={`/reports/${run.report_id}`}
                    className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                  >
                    Open Report
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
