"use client";

import { useEffect, useState } from "react";
import { Cpu, Database, Lock, SearchCheck, ShieldCheck } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { foundrApi } from "@/lib/api";
import type { HealthResponse } from "@/lib/types";

export default function MethodologyPage() {
  const [health, setHealth] = useState<HealthResponse | null>(null);

  useEffect(() => {
    foundrApi
      .getHealth()
      .then(setHealth)
      .catch(() => null);
  }, []);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-8">
      <div>
        <p className="font-mono text-xs font-semibold uppercase tracking-wider text-primary">
          Transparency & Responsible AI
        </p>
        <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
          AI Disclosure & Methodology
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground">
          FOUNDR operates exclusively on eligible free-tier or open-weight models and never falls
          back to paid inference. Every research run enforces citation verification, uncertainty
          labeling, and a mandatory human-in-the-loop approval checkpoint.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Cpu className="h-4 w-4 text-primary" />
            Runtime Models, Search & Persistence Stack
          </CardTitle>
          <CardDescription className="text-xs">
            Live environment telemetry reported by FastAPI <code className="font-mono">/health</code>
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-border text-muted-foreground">
                <th className="py-2 pr-4 font-semibold">Component</th>
                <th className="py-2 pr-4 font-semibold">Provider / Tier</th>
                <th className="py-2 pr-4 font-semibold">Role</th>
                <th className="py-2 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-foreground">
              <tr>
                <td className="py-2.5 pr-4 font-medium">Primary Reasoning LLM</td>
                <td className="py-2.5 pr-4 font-mono">
                  {health
                    ? `${health.llm_provider} (${health.llm_model})`
                    : "Google Gemini Free Tier (gemini-3.1-flash-lite)"}
                </td>
                <td className="py-2.5 pr-4 text-muted-foreground">
                  Structured extraction & post-approval synthesis (~5 calls/run)
                </td>
                <td className="py-2.5 font-mono">
                  {health
                    ? health.gemini_configured || health.llm_provider === "open_weight"
                      ? "configured"
                      : "key missing"
                    : "unknown"}
                </td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-medium">Open-Weight Abstraction</td>
                <td className="py-2.5 pr-4 font-mono">
                  LLM_PROVIDER=open_weight (Ollama / vLLM)
                </td>
                <td className="py-2.5 pr-4 text-muted-foreground">
                  Drop-in local/open-weight replacement without rewriting agents
                </td>
                <td className="py-2.5 font-mono">supported</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-medium">Live Web Research</td>
                <td className="py-2.5 pr-4 font-mono">Tavily Search API (Free Plan)</td>
                <td className="py-2.5 pr-4 text-muted-foreground">
                  Public source discovery & URL/date capture (~10 queries/run)
                </td>
                <td className="py-2.5 font-mono">
                  {health ? (health.tavily_configured ? "configured" : "key missing") : "unknown"}
                </td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-medium">Workflow & Checkpointer</td>
                <td className="py-2.5 pr-4 font-mono">
                  LangGraph + MemorySaver / AsyncPostgresSaver
                </td>
                <td className="py-2.5 pr-4 text-muted-foreground">
                  Parallel orchestration + mandatory interrupt() resume
                </td>
                <td className="py-2.5 font-mono">
                  {health
                    ? health.postgres_configured
                      ? "postgres"
                      : "in-memory dev"
                    : "active"}
                </td>
              </tr>
            </tbody>
          </table>
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <SearchCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              Deterministic Citation Verification
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs leading-relaxed text-muted-foreground space-y-2">
            <p>
              LLMs never control citation truth alone. FOUNDR verifies every URL cited by an agent
              against the exact set of URLs returned by Tavily in that execution.
            </p>
            <ul className="list-disc pl-4 space-y-1">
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
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" />
              Human-in-the-Loop Governance
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs leading-relaxed text-muted-foreground space-y-2">
            <p>
              Strategy Synthesis (Agent 5) is physically gated behind a LangGraph{" "}
              <code className="font-mono text-foreground">interrupt()</code> checkpoint.
            </p>
            <ul className="list-disc pl-4 space-y-1">
              <li>Founders can approve, edit-and-approve, request targeted revisions, or reject.</li>
              <li>Rejected findings are excluded prior to synthesis.</li>
              <li>Rejecting a run terminates the graph without producing any approved report.</li>
              <li>
                Resuming via <code className="font-mono text-foreground">Command(resume=...)</code>{" "}
                uses the same thread ID idempotently.
              </li>
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Lock className="h-4 w-4 text-foreground" />
              Privacy & Contact Protection
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs leading-relaxed text-muted-foreground">
            <p>
              Customer Discovery profiles publicly listed organizations only. Regex and schema
              validators strip any private email addresses or phone numbers from outreach drafts,
              and FOUNDR never sends emails or triggers external actions automatically.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Database className="h-4 w-4 text-foreground" />
              Development AI Coding Assistance Disclosure
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs leading-relaxed text-muted-foreground">
            <p>
              FOUNDR was engineered by Amar using Antigravity AI coding assistance for scaffolding,
              Pydantic/LangGraph implementation, automated testing, and documentation review, with
              all architectural decisions, security rules, and verification tests reviewed and run
              directly against the codebase.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
