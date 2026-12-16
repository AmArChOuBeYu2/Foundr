"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Cpu, Monitor, Moon, ShieldCheck, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { foundrApi } from "@/lib/api";
import type { HealthResponse } from "@/lib/types";

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [health, setHealth] = useState<HealthResponse | null>(null);

  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true));
    foundrApi
      .getHealth()
      .then(setHealth)
      .catch(() => null);
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Settings & Transparency</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage appearance preferences, inspect live backend integration health, and review AI
          methodology disclosures.
        </p>
      </div>

      {/* Appearance */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Appearance</CardTitle>
          <CardDescription className="text-xs">
            Choose light mode, dark mode, or match your operating system preference.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {[
            { key: "light", label: "Light", icon: Sun },
            { key: "dark", label: "Dark", icon: Moon },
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
                className="gap-1.5"
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {opt.label}
              </Button>
            );
          })}
        </CardContent>
      </Card>

      {/* Live Backend & Model Status */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Cpu className="h-4 w-4 text-primary" aria-hidden="true" />
            Runtime Integrations
          </CardTitle>
          <CardDescription className="text-xs">
            Non-secret readiness reported live by <code className="font-mono">/health</code>
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 text-xs">
          <div className="rounded-md border border-border bg-muted/40 p-3">
            <div className="text-muted-foreground">AI Reasoning Model</div>
            <div className="mt-1 font-mono font-semibold text-foreground">
              {health ? `${health.llm_provider} (${health.llm_model})` : "Checking…"}
            </div>
          </div>
          <div className="rounded-md border border-border bg-muted/40 p-3">
            <div className="text-muted-foreground">Web Research (Tavily)</div>
            <div className="mt-1 font-mono font-semibold text-foreground">
              {health ? (health.tavily_configured ? "Configured" : "Not configured") : "Checking…"}
            </div>
          </div>
          <div className="rounded-md border border-border bg-muted/40 p-3">
            <div className="text-muted-foreground">Persistence & Checkpointer</div>
            <div className="mt-1 font-mono font-semibold text-foreground">
              {health
                ? health.postgres_configured
                  ? "PostgreSQL (Persistent)"
                  : "In-Memory (Local Dev)"
                : "Checking…"}
            </div>
          </div>
          <div className="rounded-md border border-border bg-muted/40 p-3">
            <div className="text-muted-foreground">Backend Endpoint</div>
            <div className="mt-1 font-mono font-semibold text-foreground truncate">
              {foundrApi.baseUrl}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Methodology Link */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
            AI Disclosure & Responsible AI Methodology
          </CardTitle>
          <CardDescription className="text-xs">
            View full model disclosures, citation verification rules, and human approval safeguards.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild variant="outline" size="sm">
            <Link href="/methodology">Open Full Methodology & AI Disclosure</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
