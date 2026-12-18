"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useTheme } from "next-themes";
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  Loader2,
  Monitor,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  WifiOff,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ApiClientError, foundrApi } from "@/lib/api";
import type { HealthResponse } from "@/lib/types";

type ConnectionState =
  | { kind: "loading" }
  | { kind: "connected"; data: HealthResponse }
  | { kind: "unavailable"; message: string }
  | { kind: "error"; message: string };

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [connection, setConnection] = useState<ConnectionState>({ kind: "loading" });

  const checkConnection = useCallback(async () => {
    setConnection({ kind: "loading" });
    try {
      const data = await foundrApi.getHealth();
      if (data && data.status === "ok") {
        setConnection({ kind: "connected", data });
      } else {
        setConnection({
          kind: "error",
          message: "Backend health check returned an unexpected status payload.",
        });
      }
    } catch (err) {
      if (err instanceof ApiClientError && err.code === "NETWORK_UNAVAILABLE") {
        setConnection({ kind: "unavailable", message: err.message });
      } else {
        setConnection({
          kind: "error",
          message: err instanceof Error ? err.message : "Failed to query backend /health endpoint.",
        });
      }
    }
  }, []);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setMounted(true);
      void checkConnection();
    });
    return () => cancelAnimationFrame(id);
  }, [checkConnection]);

  const healthData = connection.kind === "connected" ? connection.data : null;
  const llmReady = Boolean(
    healthData &&
      ((healthData.llm_provider === "gemini" && healthData.gemini_configured) ||
        healthData.llm_provider === "open_weight"),
  );

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="border-b border-border/70 pb-5">
        <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-primary">
          Workspace Configuration
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Configure appearance, inspect verified runtime connectivity, and review AI methodology
          disclosures.
        </p>
      </div>

      {/* 1. Appearance */}
      <section className="cosmic-card overflow-hidden">
        <div className="border-b border-border/70 px-5 py-4">
          <h2 className="text-sm font-semibold text-foreground">Appearance</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Cosmic Dark is the default workspace theme. Switch to Light or System anytime—your
            preference persists across refreshes.
          </p>
        </div>
        <div className="p-5 flex flex-wrap gap-2.5">
          {[
            { key: "dark", label: "Cosmic Dark", icon: Moon },
            { key: "light", label: "Light", icon: Sun },
            { key: "system", label: "System", icon: Monitor },
          ].map((opt) => {
            const Icon = opt.icon;
            const active = mounted && theme === opt.key;
            return (
              <Button
                key={opt.key}
                type="button"
                size="sm"
                variant={active ? "default" : "outline"}
                onClick={() => setTheme(opt.key)}
                className={`h-9 rounded-xl gap-1.5 px-3.5 text-xs ${
                  active ? "cosmic-btn-primary" : ""
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {opt.label}
              </Button>
            );
          })}
        </div>
      </section>

      {/* 2. Runtime Connection Status */}
      <section className="cosmic-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
              <Cpu className="h-4 w-4 text-primary" aria-hidden="true" />
              Runtime Connection Status
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Verified live from <code className="font-mono">/health</code> at{" "}
              <code className="font-mono text-foreground">{foundrApi.baseUrl}</code>
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={checkConnection}
            disabled={connection.kind === "loading"}
            className="h-9 rounded-xl border-border bg-secondary/75"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 mr-1.5 ${
                connection.kind === "loading" ? "animate-spin" : ""
              }`}
            />
            Check Now
          </Button>
        </div>

        <div className="p-5 space-y-4">
          {connection.kind === "loading" && (
            <div className="flex items-center gap-2.5 rounded-xl border border-border bg-secondary/50 px-4 py-3 text-xs text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin text-primary shrink-0" />
              Contacting backend readiness endpoint…
            </div>
          )}

          {connection.kind === "unavailable" && (
            <Alert variant="destructive" className="rounded-xl">
              <WifiOff className="h-4 w-4" />
              <AlertTitle>Backend API Unavailable</AlertTitle>
              <AlertDescription className="text-xs">
                {connection.message} Integrations cannot be marked connected until{" "}
                <code className="font-mono">/health</code> responds.
              </AlertDescription>
            </Alert>
          )}

          {connection.kind === "error" && (
            <Alert variant="destructive" className="rounded-xl">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Health Check Error</AlertTitle>
              <AlertDescription className="text-xs">{connection.message}</AlertDescription>
            </Alert>
          )}

          {connection.kind === "connected" && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/12 dark:border-lime-400/35 dark:bg-lime-400/12 px-4 py-3 text-xs text-emerald-800 dark:text-lime-300">
              <span className="inline-flex items-center gap-2 font-medium">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                Connected to {connection.data.service} v{connection.data.version} (
                {connection.data.environment})
              </span>
              <span className="font-mono text-[11px] opacity-85">
                {new Date(connection.data.timestamp).toLocaleTimeString()}
              </span>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2 text-xs">
            <div className="rounded-xl border border-border/80 bg-secondary/45 p-3.5">
              <div className="text-muted-foreground">Reasoning LLM</div>
              <div className="mt-1 font-mono font-semibold text-foreground">
                {connection.kind === "loading"
                  ? "Checking…"
                  : healthData
                    ? `${healthData.llm_provider} (${healthData.llm_model}) · ${
                        llmReady ? "Configured" : "Key Missing"
                      }`
                    : "Unverified (backend offline)"}
              </div>
            </div>

            <div className="rounded-xl border border-border/80 bg-secondary/45 p-3.5">
              <div className="text-muted-foreground">Web Search (Tavily)</div>
              <div className="mt-1 font-mono font-semibold text-foreground">
                {connection.kind === "loading"
                  ? "Checking…"
                  : healthData
                    ? healthData.tavily_configured
                      ? "Configured"
                      : "Key Missing"
                    : "Unverified (backend offline)"}
              </div>
            </div>

            <div className="rounded-xl border border-border/80 bg-secondary/45 p-3.5">
              <div className="text-muted-foreground">Persistence &amp; Checkpointer</div>
              <div className="mt-1 font-mono font-semibold text-foreground">
                {connection.kind === "loading"
                  ? "Checking…"
                  : healthData
                    ? healthData.postgres_configured
                      ? "Supabase PostgreSQL"
                      : "In-Memory (Local Dev)"
                    : "Unverified (backend offline)"}
              </div>
            </div>

            <div className="rounded-xl border border-border/80 bg-secondary/45 p-3.5">
              <div className="text-muted-foreground">API Endpoint</div>
              <div className="mt-1 font-mono font-semibold text-foreground truncate">
                {foundrApi.baseUrl}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. AI Disclosure & Methodology */}
      <section className="cosmic-card overflow-hidden">
        <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
              AI Disclosure &amp; Methodology
            </h2>
            <p className="text-xs text-muted-foreground">
              Review free-tier/open-weight model disclosures, deterministic URL checks, and human
              governance safeguards.
            </p>
          </div>
          <Button asChild variant="outline" size="sm" className="h-9 rounded-xl shrink-0">
            <Link href="/methodology">Open Methodology</Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
