"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Compass,
  FileText,
  Landmark,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import { foundrApi } from "@/lib/api";
import type { HealthResponse } from "@/lib/types";

const RESEARCH_AREAS = [
  {
    name: "Market Research",
    icon: TrendingUp,
    detail:
      "Surfaces buyer pain points, demand signals, and regulatory context from public web sources—without guessing market sizing figures.",
  },
  {
    name: "Competitor Research",
    icon: Compass,
    detail:
      "Compares publicly documented alternatives, positioning, and listed pricing while marking undisclosed tiers clearly.",
  },
  {
    name: "Customer Discovery",
    icon: Building2,
    detail:
      "Finds publicly listed organizations scored transparently against your criteria and drafts outreach for your review only.",
  },
  {
    name: "Investor Discovery",
    icon: Landmark,
    detail:
      "Matches public sector, stage, and geography thesis information while flagging alignment gaps before you pitch.",
  },
];

export default function LandingPage() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    foundrApi
      .getHealth()
      .then((data) => {
        if (active) setHealth(data);
      })
      .catch((err: Error) => {
        if (active) setHealthError(err.message);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="flex flex-col">
      {/* Clean editorial hero respecting both light and dark themes */}
      <section className="border-b border-border bg-card">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
          <div className="max-w-3xl">
            <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-border bg-muted/60 px-3 py-1 text-xs font-medium text-muted-foreground">
              <span
                className={`h-2 w-2 rounded-full ${
                  health ? "bg-emerald-500" : healthError ? "bg-rose-500" : "bg-muted-foreground/50"
                }`}
                aria-hidden="true"
              />
              {health ? (
                <span>
                  API Connected ·{" "}
                  <span className="font-mono text-foreground">{health.llm_model}</span>
                  {" · "}
                  <span>{health.postgres_configured ? "PostgreSQL ready" : "Local memory"}</span>
                </span>
              ) : healthError ? (
                <span className="text-rose-600 dark:text-rose-400">
                  Backend offline — start FastAPI on {foundrApi.baseUrl}
                </span>
              ) : (
                <span>Checking workspace connection…</span>
              )}
            </div>

            <h1 className="mt-5 text-3xl font-bold tracking-tight text-foreground sm:text-4xl lg:text-[2.75rem] lg:leading-[1.15]">
              Build with evidence.
              <br />
              <span className="text-primary">Decide with confidence.</span>
            </h1>

            <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">
              FOUNDR is a venture intelligence workspace for founders. Run parallel market,
              competitor, customer, and investor research grounded in live public sources—then
              review, edit, and approve findings before generating your strategy report.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                href="/new"
                className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Start Research
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/dashboard"
                className="inline-flex h-10 items-center gap-2 rounded-md border border-border bg-background px-5 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
              >
                Open Workspace
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities & Founder Governance */}
      <section className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 space-y-10">
        <div className="max-w-2xl space-y-1.5">
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-primary">
            How FOUNDR Works
          </p>
          <h2 className="text-2xl font-bold tracking-tight text-foreground">
            Research backed by real sources, paused for your judgment
          </h2>
          <p className="text-sm text-muted-foreground">
            Every claim links to retrieved web pages and surfaces uncertainties explicitly so you
            control what enters your strategy.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {RESEARCH_AREAS.map((area) => {
            const Icon = area.icon;
            return (
              <div
                key={area.name}
                className="rounded-lg border border-border bg-card p-5 flex flex-col gap-2.5"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-foreground">{area.name}</h3>
                  <Icon className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">{area.detail}</p>
              </div>
            );
          })}
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-primary/25 bg-accent/50 p-6">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <ShieldCheck className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
              Mandatory Founder Review Gate
            </div>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Research pauses automatically before final synthesis. Inspect citations, edit
              summaries or outreach drafts, exclude weak findings, request targeted follow-ups, or
              reject a run outright.
            </p>
          </div>

          <div className="rounded-lg border border-border bg-card p-6">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <FileText className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
              Executive Report & Clean Exports
            </div>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Approved findings combine into risks, validation experiments, and a 30-day execution
              roadmap—exportable anytime as Markdown or structured JSON.
            </p>
          </div>
        </div>

        <div className="rounded-lg border border-border bg-card p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <CheckCircle2
              className="h-5 w-5 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0"
              aria-hidden="true"
            />
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                Zero fabricated contacts, invented market sizing, or hidden fallbacks
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Uses free-tier Gemini and Tavily web search (or configurable open-weight models) with
                strict citation checks.
              </p>
            </div>
          </div>
          <Link
            href="/new"
            className="inline-flex h-9 shrink-0 items-center justify-center rounded-md bg-primary px-4 text-xs font-semibold text-primary-foreground hover:opacity-90 transition-opacity"
          >
            Start Your First Venture
          </Link>
        </div>
      </section>
    </div>
  );
}
