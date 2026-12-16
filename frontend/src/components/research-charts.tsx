"use client";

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
import type { LeadRecord } from "@/lib/types";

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
    { name: "Verified", count: verified, fill: "#10b981" },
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
              borderRadius: "6px",
              fontSize: "12px",
            }}
          />
          <Bar dataKey="count" radius={[0, 4, 4, 0]} barSize={20}>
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
              borderRadius: "6px",
              fontSize: "12px",
            }}
          />
          <Bar
            dataKey="score"
            fill="var(--chart-bar-primary)"
            radius={[4, 4, 0, 0]}
            barSize={32}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
