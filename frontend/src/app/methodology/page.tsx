"use client";

import { useEffect, useState } from "react";
import { Cpu, Database, Lock, SearchCheck, ShieldCheck } from "lucide-react";
import { foundrApi } from "@/lib/api";
import type { HealthResponse } from "@/lib/types";

export default function MethodologyPage() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [statusState, setStatusState] = useState<"loading" | "connected" | "unavailable">(
    "loading",
  );

  useEffect(() => {
    let active = true;
    foundrApi
      .getHealth()
      .then((data) => {
        if (!active) return;
        setHealth(data);
        setStatusState("connected");
      })
      .catch(() => {
        if (!active) return;
        setStatusState("unavailable");
      });
    return () => {
      active = false;
    };
  }, []);

  const llmStatusText =
    statusState === "loading"
      ? "checking"
      : statusState === "unavailable"
        ? "backend offline"
        : health && (health.gemini_configured || health.llm_provider === "open_weight")
          ? "configured"
          : "key missing";

  const tavilyStatusText =
    statusState === "loading"
      ? "checking"
      : statusState === "unavailable"
        ? "backend offline"
        : health?.tavily_configured
          ? "configured"
          : "key missing";

  const persistenceStatusText =
    statusState === "loading"
      ? "checking"
      : statusState === "unavailable"
        ? "backend offline"
        : health?.postgres_configured
          ? "postgres"
          : "in-memory dev";

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <div className="border-b border-border/70 pb-5">
        <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-primary">
          Transparency &amp; Responsible AI
        </p>
        <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
          AI Disclosure &amp; Methodology
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground">
          FOUNDR operates exclusively on eligible free-tier or open-weight models and never falls
          back to paid inference. Every research run enforces citation verification, uncertainty
          labeling, and a mandatory human-in-the-loop approval checkpoint.
        </p>
      </div>

      <section className="cosmic-card overflow-hidden">
        <div className="border-b border-border/70 px-5 py-4">
          <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
            <Cpu className="h-4 w-4 text-primary" />
            Runtime Models, Search &amp; Persistence Stack
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Live environment telemetry reported by FastAPI <code className="font-mono">/health</code>
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-border/70 bg-secondary/50 text-muted-foreground">
                <th className="py-2.5 px-5 font-semibold">Component</th>
                <th className="py-2.5 px-4 font-semibold">Provider / Tier</th>
                <th className="py-2.5 px-4 font-semibold">Role</th>
                <th className="py-2.5 px-5 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60 text-foreground">
              <tr>
                <td className="py-3.5 px-5 font-medium">Primary Reasoning LLM</td>
                <td className="py-3.5 px-4 font-mono">
                  {health
                    ? `${health.llm_provider} (${health.llm_model})`
                    : "Google Gemini Free Tier (gemini-3.1-flash-lite)"}
                </td>
                <td className="py-3.5 px-4 text-muted-foreground">
                  Structured extraction &amp; post-approval synthesis (~5 calls/run)
                </td>
                <td className="py-3.5 px-5 font-mono text-primary">{llmStatusText}</td>
              </tr>
              <tr>
                <td className="py-3.5 px-5 font-medium">Open-Weight Abstraction</td>
                <td className="py-3.5 px-4 font-mono">LLM_PROVIDER=open_weight (Ollama / vLLM)</td>
                <td className="py-3.5 px-4 text-muted-foreground">
                  Drop-in local/open-weight replacement without rewriting agents
                </td>
                <td className="py-3.5 px-5 font-mono text-primary">supported</td>
              </tr>
              <tr>
                <td className="py-3.5 px-5 font-medium">Live Web Research</td>
                <td className="py-3.5 px-4 font-mono">Tavily Search API (Free Plan)</td>
                <td className="py-3.5 px-4 text-muted-foreground">
                  Public source discovery &amp; URL/date capture (~10 queries/run)
                </td>
                <td className="py-3.5 px-5 font-mono text-primary">{tavilyStatusText}</td>
              </tr>
              <tr>
                <td className="py-3.5 px-5 font-medium">Workflow &amp; Checkpointer</td>
                <td className="py-3.5 px-4 font-mono">LangGraph + MemorySaver / AsyncPostgresSaver</td>
                <td className="py-3.5 px-4 text-muted-foreground">
                  Parallel orchestration + mandatory interrupt() resume
                </td>
                <td className="py-3.5 px-5 font-mono text-primary">{persistenceStatusText}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="cosmic-card p-6 space-y-2.5">
          <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
            <SearchCheck className="h-4 w-4 text-emerald-600 dark:text-lime-400" />
            Deterministic Citation Verification
          </h3>
          <p className="text-xs leading-relaxed text-muted-foreground">
            LLMs never control citation truth alone. FOUNDR verifies every URL cited by an agent
            against the exact set of URLs returned by Tavily in that execution.
          </p>
          <ul className="list-disc pl-4 space-y-1 text-xs text-muted-foreground">
            <li>Unretrieved or malformed URLs are automatically stripped.</li>
            <li>
              0 verified sources forces <code className="font-mono text-foreground">unverified</code>{" "}
              status and caps confidence at 35%.
            </li>
            <li>
              1 verified source caps status at{" "}
              <code className="font-mono text-foreground">partially_verified</code> (max 72%).
            </li>
            <li>Market sizing (TAM/SAM/SOM) and undisclosed pricing are never guessed.</li>
          </ul>
        </div>

        <div className="cosmic-card p-6 space-y-2.5">
          <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            Human-in-the-Loop Governance
          </h3>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Strategy Synthesis (Agent 5) is gated behind a LangGraph{" "}
            <code className="font-mono text-foreground">interrupt()</code> checkpoint.
          </p>
          <ul className="list-disc pl-4 space-y-1 text-xs text-muted-foreground">
            <li>Founders can approve, edit-and-approve, request targeted revisions, or reject.</li>
            <li>Rejected findings are excluded prior to synthesis.</li>
            <li>Rejecting a run terminates the graph without producing any approved report.</li>
            <li>
              Resuming via <code className="font-mono text-foreground">Command(resume=...)</code>{" "}
              uses the same thread ID idempotently.
            </li>
          </ul>
        </div>

        <div className="cosmic-card p-6 space-y-2">
          <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
            <Lock className="h-4 w-4 text-primary" />
            Privacy &amp; Contact Protection
          </h3>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Customer Discovery profiles publicly listed organizations only. Regex and schema
            validators strip private email addresses or phone numbers from outreach drafts, and
            FOUNDR never sends emails or triggers external actions automatically.
          </p>
        </div>

        <div className="cosmic-card p-6 space-y-2">
          <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
            <Database className="h-4 w-4 text-primary" />
            Development AI Coding Assistance Disclosure
          </h3>
          <p className="text-xs leading-relaxed text-muted-foreground">
            FOUNDR was engineered by Amar using Antigravity AI coding assistance for scaffolding,
            Pydantic/LangGraph implementation, automated testing, and documentation review, with all
            architectural decisions, security rules, and verification tests reviewed and run
            directly against the codebase.
          </p>
        </div>
      </div>
    </div>
  );
}
