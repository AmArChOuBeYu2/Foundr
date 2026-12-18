"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  Building2,
  Check,
  Compass,
  FileCode2,
  FileText,
  Landmark,
  Layers,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import { EvidenceBadge, RunStatusBadge } from "@/components/status-badge";
import { foundrApi } from "@/lib/api";
import type { HealthResponse } from "@/lib/types";

type PreviewStageId = "agents" | "verification" | "review" | "report";

const WORKFLOW_STAGES: Array<{
  id: PreviewStageId;
  step: string;
  title: string;
  shortDesc: string;
}> = [
  {
    id: "agents",
    step: "01",
    title: "Parallel Agents",
    shortDesc: "Four tracks query live web sources concurrently.",
  },
  {
    id: "verification",
    step: "02",
    title: "Evidence Audit",
    shortDesc: "Citations matched deterministically against retrieved URLs.",
  },
  {
    id: "review",
    step: "03",
    title: "Founder Gate",
    shortDesc: "Execution pauses until you approve, edit, revise, or reject.",
  },
  {
    id: "report",
    step: "04",
    title: "Strategy Report",
    shortDesc: "Synthesizes approved intelligence into a 30-day roadmap.",
  },
];

const AGENT_SPECS = [
  {
    id: "01",
    name: "Market Intelligence",
    purpose: "Customer pain signals, demand shifts & regulatory context",
    guardrail: "Never invents TAM, SAM, or SOM sizing numbers",
    icon: TrendingUp,
  },
  {
    id: "02",
    name: "Competitor Landscape",
    purpose: "Public positioning, product scope & documented tiers",
    guardrail: "Marks undisclosed pricing rather than guessing plans",
    icon: Compass,
  },
  {
    id: "03",
    name: "Customer Discovery",
    purpose: "Public organizations scored against your transparent rubric",
    guardrail: "Strips private emails/phones; drafts outreach for human sending only",
    icon: Building2,
  },
  {
    id: "04",
    name: "Investor Intelligence",
    purpose: "Sector, stage & regional thesis matching with gap flags",
    guardrail: "Separates documented thesis facts from unconfirmed fit claims",
    icon: Landmark,
  },
];

export default function LandingPage() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthState, setHealthState] = useState<"loading" | "connected" | "unavailable">("loading");
  const [activeStage, setActiveStage] = useState<PreviewStageId>("agents");
  const [sampleDecision, setSampleDecision] = useState<"approve" | "edit">("approve");

  useEffect(() => {
    let active = true;
    foundrApi
      .getHealth()
      .then((data) => {
        if (!active) return;
        setHealth(data);
        setHealthState("connected");
      })
      .catch(() => {
        if (!active) return;
        setHealthState("unavailable");
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="flex flex-col">
      {/* Cosmic Hero + Interactive Product Workflow Preview */}
      <section className="relative border-b border-border/70">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:py-16">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
            {/* Hero Copy */}
            <div className="lg:col-span-6 space-y-6">
              <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-border bg-card/85 px-3.5 py-1.5 text-xs font-medium text-muted-foreground backdrop-blur-md">
                <span
                  className={`h-2 w-2 rounded-full ${
                    healthState === "connected"
                      ? "bg-lime-400 shadow-[0_0_8px_rgba(163,230,53,0.8)]"
                      : healthState === "unavailable"
                        ? "bg-rose-500"
                        : "bg-muted-foreground/50 animate-pulse"
                  }`}
                  aria-hidden="true"
                />
                {healthState === "connected" && health ? (
                  <span>
                    API Online · <span className="font-mono text-foreground">{health.llm_model}</span>{" "}
                    · {health.postgres_configured ? "PostgreSQL" : "Local Memory"}
                  </span>
                ) : healthState === "unavailable" ? (
                  <span>Backend offline at {foundrApi.baseUrl}</span>
                ) : (
                  <span>Checking backend connection…</span>
                )}
              </div>

              <div className="space-y-4">
                <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl lg:text-[2.85rem] lg:leading-[1.12]">
                  Build with evidence.
                  <br />
                  <span className="bg-gradient-to-r from-violet-400 via-primary to-fuchsia-400 bg-clip-text text-transparent">
                    Decide with confidence.
                  </span>
                </h1>

                <p className="max-w-xl text-base leading-relaxed text-muted-foreground">
                  FOUNDR is a human-governed venture intelligence platform. Run parallel market,
                  competitor, customer, and investor research verified against real public URLs—then
                  approve, edit, or exclude findings before any strategy is written.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href="/new"
                  className="cosmic-btn-primary inline-flex h-10 items-center gap-2 rounded-xl px-5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Start Research
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/dashboard"
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-border bg-secondary/75 px-5 text-sm font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-accent/60"
                >
                  Explore Workspace
                </Link>
              </div>

              <div className="grid grid-cols-3 gap-4 border-t border-border/70 pt-5 text-xs">
                <div>
                  <div className="font-mono font-semibold text-foreground">4 Agents</div>
                  <div className="mt-0.5 text-muted-foreground">Parallel source discovery</div>
                </div>
                <div>
                  <div className="font-mono font-semibold text-foreground">URL-Grounded</div>
                  <div className="mt-0.5 text-muted-foreground">Invented links stripped</div>
                </div>
                <div>
                  <div className="font-mono font-semibold text-foreground">Human Gate</div>
                  <div className="mt-0.5 text-muted-foreground">Mandatory checkpoint</div>
                </div>
              </div>
            </div>

            {/* Cosmic Interactive Product Preview Frame */}
            <div className="lg:col-span-6 min-w-0">
              <div className="cosmic-shell rounded-2xl overflow-hidden">
                {/* Preview Window Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-secondary/60 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span
                      className="flex h-2 w-2 rounded-full bg-violet-400 shadow-[0_0_8px_rgba(167,139,250,0.85)]"
                      aria-hidden="true"
                    />
                    <span className="font-mono text-[11px] font-medium text-foreground">
                      Workflow Preview
                    </span>
                  </div>
                  <span className="rounded-full border border-border bg-background/70 px-2.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                    Illustrative Sample · Not Live Data
                  </span>
                </div>

                {/* Interactive Stage Selector */}
                <div
                  className="grid grid-cols-2 sm:grid-cols-4 border-b border-border/70 bg-secondary/30"
                  role="tablist"
                  aria-label="FOUNDR workflow preview stages"
                >
                  {WORKFLOW_STAGES.map((stage) => {
                    const selected = activeStage === stage.id;
                    return (
                      <button
                        key={stage.id}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => setActiveStage(stage.id)}
                        className={`px-3 py-2.5 text-left transition-all border-b-2 ${
                          selected
                            ? "border-primary bg-primary/10 text-foreground"
                            : "border-transparent text-muted-foreground hover:text-foreground hover:bg-secondary/50"
                        }`}
                      >
                        <div className="font-mono text-[10px] text-primary">{stage.step}</div>
                        <div className="text-xs font-semibold truncate">{stage.title}</div>
                      </button>
                    );
                  })}
                </div>

                {/* Preview Body */}
                <div className="p-4 sm:p-5 space-y-4 min-h-[296px]">
                  <p className="text-xs text-muted-foreground">
                    {WORKFLOW_STAGES.find((s) => s.id === activeStage)?.shortDesc}
                  </p>

                  {activeStage === "agents" && (
                    <div className="space-y-2">
                      {[
                        {
                          label: "Market Research",
                          note: "Public buyer workflows & industry regulations",
                          badge: <RunStatusBadge status="completed" />,
                        },
                        {
                          label: "Competitor Research",
                          note: "Documented alternatives & public pricing",
                          badge: <RunStatusBadge status="completed" />,
                        },
                        {
                          label: "Customer Discovery",
                          note: "Public organizations scored via founder criteria",
                          badge: <RunStatusBadge status="completed" />,
                        },
                        {
                          label: "Investor Discovery",
                          note: "Regional thesis fit & stated stage alignment",
                          badge: <RunStatusBadge status="awaiting_human_review" />,
                        },
                      ].map((row) => (
                        <div
                          key={row.label}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 bg-secondary/45 px-3.5 py-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-foreground">{row.label}</div>
                            <div className="text-[11px] text-muted-foreground truncate">
                              {row.note}
                            </div>
                          </div>
                          {row.badge}
                        </div>
                      ))}
                    </div>
                  )}

                  {activeStage === "verification" && (
                    <div className="space-y-2.5 text-xs">
                      <div className="rounded-xl border border-border border-l-[3px] border-l-emerald-500 dark:border-l-lime-400 bg-secondary/45 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-foreground">
                            Multi-source claim (2+ retrieved URLs)
                          </span>
                          <EvidenceBadge status="verified" />
                        </div>
                        <p className="mt-1 text-muted-foreground">
                          Cross-checked URLs retained; confidence scored between 65% and 95%.
                        </p>
                      </div>
                      <div className="rounded-xl border border-border border-l-[3px] border-l-amber-400 bg-secondary/45 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-foreground">
                            Single-source claim (1 retrieved URL)
                          </span>
                          <EvidenceBadge status="partially_verified" />
                        </div>
                        <p className="mt-1 text-muted-foreground">
                          Capped at ≤72% confidence with prompt to verify via a second source.
                        </p>
                      </div>
                      <div className="rounded-xl border border-border border-l-[3px] border-l-rose-500 bg-secondary/45 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-foreground">
                            Unsupported claim (0 retrieved URLs)
                          </span>
                          <EvidenceBadge status="unverified" />
                        </div>
                        <p className="mt-1 text-muted-foreground">
                          Invented URLs stripped; confidence capped at ≤35% for manual review.
                        </p>
                      </div>
                    </div>
                  )}

                  {activeStage === "review" && (
                    <div className="space-y-3 text-xs">
                      <div className="rounded-xl border border-border bg-secondary/45 p-3.5 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <EvidenceBadge status="partially_verified" />
                          <span className="font-mono text-[11px] text-muted-foreground">
                            Example Checkpoint · Triage Control
                          </span>
                        </div>
                        <p className="font-semibold text-foreground">
                          Missing competitor pricing page requires founder confirmation
                        </p>
                        <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-950 dark:text-amber-200">
                          Assumption flagged: Public pricing tier unavailable on vendor website.
                        </div>
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => setSampleDecision("approve")}
                            className={`inline-flex items-center gap-1 rounded-xl px-3 py-1 font-medium border text-[11px] transition-all ${
                              sampleDecision === "approve"
                                ? "bg-emerald-600 text-white border-emerald-500"
                                : "border-border bg-card text-foreground"
                            }`}
                          >
                            <Check className="h-3 w-3" />
                            Approve Finding
                          </button>
                          <button
                            type="button"
                            onClick={() => setSampleDecision("edit")}
                            className={`inline-flex items-center gap-1 rounded-xl px-3 py-1 font-medium border text-[11px] transition-all ${
                              sampleDecision === "edit"
                                ? "cosmic-btn-primary"
                                : "border-border bg-card text-foreground"
                            }`}
                          >
                            Edit Summary &amp; Add Note
                          </button>
                        </div>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        Strategy Synthesis stays blocked behind LangGraph{" "}
                        <code className="font-mono text-foreground">interrupt()</code> until you
                        submit your decision.
                      </p>
                    </div>
                  )}

                  {activeStage === "report" && (
                    <div className="space-y-2.5 text-xs">
                      <div className="rounded-xl border border-border bg-secondary/45 p-3.5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-foreground">
                            8-Section Decision Document
                          </span>
                          <div className="flex items-center gap-1.5 font-mono text-[10px] text-muted-foreground">
                            <span className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2 py-0.5">
                              <FileText className="h-3 w-3 text-primary" />
                              Markdown
                            </span>
                            <span className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2 py-0.5">
                              <FileCode2 className="h-3 w-3 text-primary" />
                              JSON
                            </span>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5 pt-1 text-[11px] text-muted-foreground">
                          <div>01. Executive Summary</div>
                          <div>02. Market Analysis</div>
                          <div>03. Competitor Landscape</div>
                          <div>04. Customer Opportunities</div>
                          <div>05. Investor Discovery</div>
                          <div>06. Risks &amp; Assumptions</div>
                          <div>07. Validation Experiments</div>
                          <div>08. 30-Day Roadmap</div>
                        </div>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        Every rejected finding is excluded prior to synthesis; approved drafts
                        remain linked to retrieved sources.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Specialized Agents & Governance Architecture */}
      <section className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 space-y-10">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl space-y-1.5">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-primary">
              Research Architecture
            </p>
            <h2 className="text-2xl font-bold tracking-tight text-foreground">
              Four specialized agents with strict non-fabrication rules
            </h2>
          </div>
          <Link
            href="/methodology"
            className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
          >
            Read Verification Methodology
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {AGENT_SPECS.map((agent) => {
            const Icon = agent.icon;
            return (
              <div
                key={agent.id}
                className="cosmic-card cosmic-card-interactive p-6 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-primary">
                      AGENT {agent.id}
                    </span>
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-secondary/70 text-primary">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </div>
                  <h3 className="text-base font-semibold text-foreground">{agent.name}</h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">{agent.purpose}</p>
                </div>
                <div className="rounded-xl border border-border/80 bg-secondary/50 px-3.5 py-2.5 text-xs text-foreground/90">
                  <span className="font-semibold text-primary">Guardrail:</span> {agent.guardrail}
                </div>
              </div>
            );
          })}
        </div>

        {/* Human Governance & Technical Stack Strip */}
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="cosmic-feature-violet lg:col-span-7 rounded-2xl p-6 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              Mandatory Human Approval Checkpoint
            </div>
            <p className="text-sm leading-relaxed text-violet-100/90">
              Unlike autonomous agent loops that write uninterrupted prose, FOUNDR persists its
              LangGraph execution state and pauses via{" "}
              <code className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-white">
                interrupt()
              </code>
              . You can verify every link, edit wording or outreach emails, exclude weak
              assumptions, trigger a targeted re-run on specific tracks, or reject the run entirely.
            </p>
          </div>

          <div className="cosmic-card lg:col-span-5 p-6 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Layers className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
                Free-Tier &amp; Open-Weight Ready
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Configured for Google Gemini free tier and Tavily web search—or plug in an
                open-weight endpoint via <code className="font-mono text-foreground">LLM_PROVIDER</code>{" "}
                with zero paid fallbacks.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/new"
                className="cosmic-btn-primary inline-flex h-9 items-center justify-center rounded-xl px-4 text-xs font-semibold"
              >
                Launch a Venture Brief
              </Link>
              <Link
                href="/settings"
                className="inline-flex h-9 items-center justify-center rounded-xl border border-border bg-secondary/75 px-4 text-xs font-semibold text-foreground hover:border-primary/40 transition-colors"
              >
                Check System Status
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
