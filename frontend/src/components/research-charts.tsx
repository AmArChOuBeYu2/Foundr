"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { AgentType, LeadRecord, ResearchRunStatus } from "@/lib/types";

const AGENT_KEYS: AgentType[] = ["market", "competitor", "leads", "investor"];

export function CosmicEvidenceMatrix({ runs }: { runs: ResearchRunStatus[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  // Ordered oldest -> newest on left-to-right timeline using only real persisted runs (max 12)
  const timelineRuns = [...runs].slice(0, 12).reverse();
  const maxRows = 10;

  const columns = timelineRuns.map((run) => {
    let totalFindings = 0;
    let verifiedCount = 0;
    let unverifiedCount = 0;
    let completedAgents = 0;

    AGENT_KEYS.forEach((key) => {
      const st = run.agents[key];
      if (!st) return;
      totalFindings += st.findings_count || 0;
      verifiedCount += st.verified_count || 0;
      unverifiedCount += st.unverified_count || 0;
      if (st.status === "completed") completedAgents += 1;
    });

    const partialCount = Math.max(0, totalFindings - verifiedCount - unverifiedCount);
    return {
      run,
      name: run.venture?.name || "Research Run",
      shortName:
        (run.venture?.name || "Run").length > 10
          ? `${(run.venture?.name || "Run").slice(0, 9)}…`
          : run.venture?.name || "Run",
      totalFindings,
      verifiedCount,
      partialCount,
      unverifiedCount,
      completedAgents,
    };
  });

  const maxFindings = Math.max(1, ...columns.map((c) => c.totalFindings));
  const activeColumn = hoveredIdx !== null ? columns[hoveredIdx] : columns[columns.length - 1];

  if (columns.length === 0) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-8 gap-1.5 opacity-45" aria-hidden="true">
          {Array.from({ length: 48 }).map((_, idx) => (
            <div
              key={idx}
              className="h-3.5 rounded-[3px] border border-border/60 bg-secondary/70"
            />
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-muted-foreground">
            Launch a research run to see live agent findings and verification coverage per run.
          </p>
          <Link
            href="/new"
            className="text-xs font-semibold text-primary hover:underline"
          >
            Start Research →
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Segmented Cosmic Matrix Columns */}
      <div className="relative rounded-xl border border-border/70 bg-background/50 dark:bg-[#0c0e18]/80 p-3 sm:p-4">
        <div
          className="grid items-end gap-2 sm:gap-2.5"
          style={{
            gridTemplateColumns: `repeat(${Math.max(columns.length, 6)}, minmax(0, 1fr))`,
          }}
        >
          {columns.map((col, colIdx) => {
            const totalBlocks =
              col.totalFindings > 0
                ? Math.max(2, Math.round((col.totalFindings / maxFindings) * maxRows))
                : col.completedAgents;
            const verifiedBlocks =
              col.totalFindings > 0
                ? Math.round((col.verifiedCount / col.totalFindings) * totalBlocks)
                : 0;
            const isActive = hoveredIdx === colIdx || (hoveredIdx === null && colIdx === columns.length - 1);

            const targetHref =
              col.run.status === "awaiting_human_review"
                ? `/research/${col.run.id}/review`
                : col.run.status === "completed" && col.run.report_id
                  ? `/reports/${col.run.report_id}`
                  : `/research/${col.run.id}`;

            return (
              <Link
                key={col.run.id}
                href={targetHref}
                onMouseEnter={() => setHoveredIdx(colIdx)}
                onFocus={() => setHoveredIdx(colIdx)}
                onMouseLeave={() => setHoveredIdx(null)}
                aria-label={`${col.name}: ${col.totalFindings} findings, ${col.verifiedCount} verified, ${col.completedAgents} of 4 agents completed`}
                className="group flex flex-col items-center gap-1.5 focus-visible:outline-none"
              >
                <div className="flex w-full flex-col-reverse gap-1">
                  {Array.from({ length: maxRows }).map((_, rowIdx) => {
                    const isFilled = rowIdx < totalBlocks;
                    const isVerifiedSegment = rowIdx < verifiedBlocks;
                    let cellClass = "bg-secondary/60 dark:bg-[#191c2d] border-border/30";
                    if (isFilled && isVerifiedSegment) {
                      cellClass =
                        "bg-gradient-to-t from-violet-600 to-violet-400 border-violet-300/30 shadow-[0_0_8px_rgba(139,92,246,0.45)]";
                    } else if (isFilled) {
                      cellClass =
                        "bg-violet-500/30 dark:bg-violet-900/65 border-violet-400/25";
                    }
                    return (
                      <div
                        key={rowIdx}
                        className={`h-3 sm:h-3.5 w-full rounded-[3px] border transition-all duration-150 ${cellClass} ${
                          isActive && isFilled ? "scale-[1.03] brightness-110" : ""
                        }`}
                      />
                    );
                  })}
                </div>
                <span
                  className={`truncate max-w-full text-[10px] font-mono transition-colors ${
                    isActive ? "text-foreground font-semibold" : "text-muted-foreground"
                  }`}
                >
                  {col.shortName}
                </span>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Interactive Real-Data Inspection Strip + Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        {activeColumn && (
          <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
            <span className="font-semibold text-foreground">{activeColumn.name}</span>
            <span>·</span>
            <span className="font-mono text-foreground">{activeColumn.totalFindings} findings</span>
            <span>·</span>
            <span className="font-mono text-emerald-600 dark:text-lime-400">
              {activeColumn.verifiedCount} verified
            </span>
            <span>·</span>
            <span className="font-mono">
              {activeColumn.completedAgents}/4 agents
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[2px] bg-violet-500 shadow-[0_0_6px_rgba(139,92,246,0.6)]" />
            Verified findings
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[2px] bg-violet-500/35 dark:bg-violet-900/75" />
            Uncertain / unverified
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[2px] bg-secondary dark:bg-[#191c2d]" />
            Capacity scale
          </span>
        </div>
      </div>
    </div>
  );
}

export function EvidenceBreakdownChart({
  verified,
  partiallyVerified,
  unverified,
}: {
  verified: number;
  partiallyVerified: number;
  unverified: number;
}) {
  const data = [
    { name: "Verified", count: verified, fill: "#84cc16" },
    { name: "Partially Verified", count: partiallyVerified, fill: "#f59e0b" },
    { name: "Unverified", count: unverified, fill: "#f43f5e" },
  ];

  return (
    <div className="h-44 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 20, left: 8, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" horizontal={false} />
          <XAxis
            type="number"
            allowDecimals={false}
            tick={{ fontSize: 11, fill: "var(--chart-axis)" }}
          />
          <YAxis
            dataKey="name"
            type="category"
            width={118}
            tick={{ fontSize: 12, fill: "var(--foreground)" }}
          />
          <Tooltip
            cursor={{ fill: "var(--muted)" }}
            formatter={(value) => [`${value} items`, "Findings"]}
            contentStyle={{
              backgroundColor: "var(--chart-tooltip-bg)",
              border: "1px solid var(--chart-tooltip-border)",
              color: "var(--foreground)",
              borderRadius: "10px",
              fontSize: "12px",
            }}
          />
          <Bar dataKey="count" radius={[0, 6, 6, 0]} barSize={20}>
            {data.map((entry) => (
              <Cell key={entry.name} fill={entry.fill} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function LeadQualificationChart({ leads }: { leads: LeadRecord[] }) {
  if (leads.length === 0) return null;

  const data = leads.map((lead) => ({
    name:
      lead.organization_name.length > 18
        ? `${lead.organization_name.slice(0, 16)}…`
        : lead.organization_name,
    fullName: lead.organization_name,
    score: lead.qualification_score,
  }));

  return (
    <div className="h-56 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <BarChart data={data} margin={{ top: 8, right: 16, left: -8, bottom: 16 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
          <XAxis
            dataKey="name"
            tick={{ fontSize: 11, fill: "var(--chart-axis)" }}
            interval={0}
            angle={data.length > 3 ? -12 : 0}
            textAnchor={data.length > 3 ? "end" : "middle"}
          />
          <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "var(--chart-axis)" }} unit="%" />
          <Tooltip
            cursor={{ fill: "var(--muted)" }}
            formatter={(value) => [`${value} / 100`, "Fit Score"]}
            labelFormatter={(_label, payload) =>
              (payload?.[0]?.payload as { fullName?: string } | undefined)?.fullName || String(_label)
            }
            contentStyle={{
              backgroundColor: "var(--chart-tooltip-bg)",
              border: "1px solid var(--chart-tooltip-border)",
              color: "var(--foreground)",
              borderRadius: "10px",
              fontSize: "12px",
            }}
          />
          <Bar
            dataKey="score"
            fill="var(--chart-bar-primary)"
            radius={[6, 6, 0, 0]}
            barSize={32}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
