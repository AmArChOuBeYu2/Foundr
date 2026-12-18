"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AlertCircle, ArrowRight, Briefcase, Plus, RefreshCw } from "lucide-react";
import { RunStatusBadge } from "@/components/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { foundrApi } from "@/lib/api";
import type { ProjectResponse } from "@/lib/types";

export default function VenturesPage() {
  const [projects, setProjects] = useState<ProjectResponse[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function refreshProjects() {
    setLoading(true);
    setError(null);
    try {
      setProjects(await foundrApi.listProjects());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load ventures.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    foundrApi
      .listProjects()
      .then((data) => {
        if (!active) return;
        setProjects(data);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load ventures.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = projects.filter((p) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      p.industry.toLowerCase().includes(q) ||
      p.geography.toLowerCase().includes(q)
    );
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-border/70 pb-5">
        <div>
          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-primary">
            Portfolio Directory
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">My Ventures</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Saved venture briefs with quick access to recent research and fresh runs.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={refreshProjects}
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
            New Venture
          </Link>
        </div>
      </div>

      {error && (
        <Alert variant="destructive" className="rounded-2xl">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Unable to load ventures</AlertTitle>
          <AlertDescription className="text-xs">{error}</AlertDescription>
        </Alert>
      )}

      {projects.length > 0 && (
        <div className="max-w-sm">
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by venture, industry, or geography…"
            aria-label="Filter ventures"
            className="h-10 rounded-xl bg-secondary/60"
          />
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="cosmic-card h-24 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="cosmic-card py-12 px-4 text-center">
          <Briefcase className="mx-auto h-7 w-7 text-primary/70" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium text-foreground">
            {projects.length === 0 ? "No ventures created yet" : "No ventures match your filter"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {projects.length === 0
              ? "Create your first venture brief to start evidence-backed market and customer research."
              : "Try clearing your search filter."}
          </p>
          {projects.length === 0 && (
            <Link
              href="/new"
              className="cosmic-btn-primary mt-4 inline-flex h-9 items-center rounded-xl px-4 text-xs font-semibold"
            >
              Start Research
            </Link>
          )}
        </div>
      ) : (
        <div className="grid gap-3">
          {filtered.map((proj) => (
            <div
              key={proj.id}
              className="cosmic-card cosmic-card-interactive p-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between"
            >
              <div className="min-w-0 space-y-1.5 flex-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-base font-semibold text-foreground">{proj.name}</h2>
                  {proj.latest_run_status && <RunStatusBadge status={proj.latest_run_status} />}
                </div>
                <p className="text-xs text-muted-foreground">
                  {proj.industry} · {proj.geography} · {proj.business_stage.replace(/_/g, " ")} ·
                  Budget: {proj.budget}
                </p>
                <p className="text-xs leading-relaxed text-foreground/85 line-clamp-2 max-w-3xl">
                  {proj.idea}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {proj.latest_run_id && (
                  <Button asChild variant="outline" size="sm" className="h-9 rounded-xl">
                    <Link href={`/research/${proj.latest_run_id}`}>
                      Latest Research
                      <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
                    </Link>
                  </Button>
                )}
                <Link
                  href={`/new?projectId=${proj.id}`}
                  className="cosmic-btn-primary inline-flex h-9 items-center rounded-xl px-3.5 text-xs font-semibold"
                >
                  New Run
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
