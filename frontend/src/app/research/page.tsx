"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AlertCircle, ArrowRight, FlaskConical, Plus, RefreshCw } from "lucide-react";
import { RunStatusBadge } from "@/components/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { foundrApi } from "@/lib/api";
import type { ResearchRunStatus } from "@/lib/types";

export default function ResearchListPage() {
  const [runs, setRuns] = useState<ResearchRunStatus[]>([]);
  const [filter, setFilter] = useState<"all" | "attention" | "active" | "completed">("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function refreshRuns() {
    setLoading(true);
    setError(null);
    try {
      setRuns(await foundrApi.listRuns(50));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load research runs.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    foundrApi
      .listRuns(50)
      .then((data) => {
        if (!active) return;
        setRuns(data);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load research runs.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = runs.filter((run) => {
    if (filter === "attention") return run.status === "awaiting_human_review";
    if (filter === "active") {
      return run.status === "pending" || run.status === "running" || run.status === "synthesizing";
    }
    if (filter === "completed") return run.status === "completed";
    return true;
  });

  return (
    <div className="mx-auto max-w-6xl px-4 py-7 sm:px-6 space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-border pb-5">
        <div>
          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-primary">
            Workflow Runs
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">Research</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Track live research pipelines, paused approval checkpoints, and completed runs.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button variant="outline" size="sm" onClick={refreshRuns} disabled={loading}>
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
          <AlertTitle>Unable to load research runs</AlertTitle>
          <AlertDescription className="text-xs">{error}</AlertDescription>
        </Alert>
      )}

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter research runs">
        {[
          { key: "all", label: `All (${runs.length})` },
          {
            key: "attention",
            label: `Needs Review (${runs.filter((r) => r.status === "awaiting_human_review").length})`,
          },
          {
            key: "active",
            label: `In Progress (${runs.filter((r) => ["pending", "running", "synthesizing"].includes(r.status)).length})`,
          },
          {
            key: "completed",
            label: `Completed (${runs.filter((r) => r.status === "completed").length})`,
          },
        ].map((tab) => (
          <Button
            key={tab.key}
            type="button"
            size="sm"
            variant={filter === tab.key ? "default" : "outline"}
            onClick={() => setFilter(tab.key as typeof filter)}
            className="text-xs"
          >
            {tab.label}
          </Button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-20 rounded-xl border border-border bg-card animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-border bg-card py-12 px-4 text-center">
          <FlaskConical className="mx-auto h-7 w-7 text-muted-foreground/60" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium text-foreground">No matching research runs</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Start a new research brief to gather live evidence for your venture.
          </p>
          <Button asChild size="sm" className="mt-4">
            <Link href="/new">New Research</Link>
          </Button>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-muted/40 text-muted-foreground">
              <tr className="border-b border-border">
                <th className="py-3 px-4 font-semibold">Venture</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold hidden sm:table-cell">Updated</th>
                <th className="py-3 px-4 font-semibold text-right">Next Step</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-foreground">
              {filtered.map((run) => (
                <tr key={run.id} className="hover:bg-muted/25 transition-colors">
                  <td className="py-3.5 px-4">
                    <div className="font-semibold text-sm flex flex-wrap items-center gap-2">
                      <span>{run.venture?.name || "Venture Run"}</span>
                      {run.is_demo_fixture && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-900 dark:bg-amber-950/60 dark:text-amber-300">
                          Sample
                        </span>
                      )}
                    </div>
                    <div className="text-muted-foreground mt-0.5">
                      {run.venture
                        ? `${run.venture.industry} · ${run.venture.geography}`
                        : run.thread_id}
                    </div>
                  </td>
                  <td className="py-3.5 px-4">
                    <RunStatusBadge status={run.status} />
                  </td>
                  <td className="py-3.5 px-4 text-muted-foreground hidden sm:table-cell font-mono">
                    {new Date(run.updated_at).toLocaleDateString()}
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-3">
                      <Link
                        href={`/research/${run.id}`}
                        className="font-medium text-muted-foreground hover:text-foreground hover:underline"
                      >
                        Progress
                      </Link>
                      {run.status === "awaiting_human_review" && (
                        <Link
                          href={`/research/${run.id}/review`}
                          className="font-semibold text-primary hover:underline inline-flex items-center gap-1"
                        >
                          Review
                          <ArrowRight className="h-3 w-3" />
                        </Link>
                      )}
                      {run.report_id && (
                        <Link
                          href={`/reports/${run.report_id}`}
                          className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                        >
                          Report
                        </Link>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
