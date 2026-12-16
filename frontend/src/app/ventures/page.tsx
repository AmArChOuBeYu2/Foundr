"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AlertCircle, ArrowRight, Briefcase, Plus, RefreshCw } from "lucide-react";
import { RunStatusBadge } from "@/components/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">My Ventures</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Saved venture briefs and quick access to their latest research or a fresh run.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={refreshProjects} disabled={loading}>
            <RefreshCw className={`h-4 w-4 mr-1.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button asChild size="sm">
            <Link href="/new">
              <Plus className="h-4 w-4 mr-1.5" />
              New Venture
            </Link>
          </Button>
        </div>
      </div>

      {error && (
        <Alert variant="destructive">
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
          />
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-36 rounded-lg border border-border bg-muted/40 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Briefcase className="mx-auto h-7 w-7 text-muted-foreground/60" aria-hidden="true" />
            <p className="mt-3 text-sm font-medium text-foreground">
              {projects.length === 0 ? "No ventures created yet" : "No ventures match your filter"}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {projects.length === 0
                ? "Create your first venture brief to start evidence-backed market and customer research."
                : "Try clearing your search filter."}
            </p>
            {projects.length === 0 && (
              <Button asChild size="sm" className="mt-4">
                <Link href="/new">Start Research</Link>
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((proj) => (
            <Card key={proj.id} className="flex flex-col justify-between">
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <CardTitle className="text-base truncate">{proj.name}</CardTitle>
                    <CardDescription className="text-xs mt-0.5">
                      {proj.industry} · {proj.geography} · {proj.business_stage.replace(/_/g, " ")}
                    </CardDescription>
                  </div>
                  {proj.latest_run_status && <RunStatusBadge status={proj.latest_run_status} />}
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-xs leading-relaxed text-muted-foreground line-clamp-3">
                  {proj.idea}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs">
                  <span className="text-muted-foreground">Budget: {proj.budget}</span>
                  <div className="flex items-center gap-3">
                    {proj.latest_run_id && (
                      <Link
                        href={`/research/${proj.latest_run_id}`}
                        className="font-medium text-foreground hover:text-primary hover:underline inline-flex items-center gap-1"
                      >
                        Latest Research
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    )}
                    <Link
                      href={`/new?projectId=${proj.id}`}
                      className="font-semibold text-primary hover:underline"
                    >
                      New Run
                    </Link>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
