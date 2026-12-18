"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileJson,
  FlaskConical,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { EvidenceCard } from "@/components/evidence-card";
import { EvidenceBreakdownChart, LeadQualificationChart } from "@/components/research-charts";
import { SourceLinks } from "@/components/source-links";
import { EvidenceBadge } from "@/components/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { foundrApi } from "@/lib/api";
import type { VentureReport } from "@/lib/types";

const REPORT_SECTIONS = [
  { id: "executive-summary", num: "01", label: "Executive Summary" },
  { id: "market-analysis", num: "02", label: "Market Analysis" },
  { id: "competitor-landscape", num: "03", label: "Competitor Landscape" },
  { id: "customer-opportunities", num: "04", label: "Customer Opportunities" },
  { id: "investor-discovery", num: "05", label: "Investor Discovery" },
  { id: "risks-assumptions", num: "06", label: "Risks & Assumptions" },
  { id: "validation-experiments", num: "07", label: "Validation Experiments" },
  { id: "execution-roadmap", num: "08", label: "Execution Roadmap" },
] as const;

export default function FinalReportPage() {
  const params = useParams<{ id: string }>();
  const reportId = params?.id || "";

  const [report, setReport] = useState<VentureReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [copiedLeadId, setCopiedLeadId] = useState<string | null>(null);

  useEffect(() => {
    if (!reportId) return;
    let active = true;
    foundrApi
      .getReport(reportId)
      .then((data) => {
        if (active) {
          setReport(data);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load strategy report.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reportId]);

  async function handleExportMarkdown() {
    if (!report) return;
    setExporting(true);
    setExportError(null);
    try {
      const data = await foundrApi.exportMarkdown(report.id);
      const blob = new Blob([data.markdown], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = data.filename || `${report.venture_name}-strategy-report.md`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : "Failed to export Markdown report.");
    } finally {
      setExporting(false);
    }
  }

  async function handleCopyDraft(leadId: string, draft: string) {
    try {
      await navigator.clipboard.writeText(draft);
      setCopiedLeadId(leadId);
      setTimeout(() => setCopiedLeadId(null), 2000);
    } catch {
      setCopiedLeadId(null);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 py-6">
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          Loading strategy intelligence report…
        </div>
        <div className="cosmic-card h-44 animate-pulse" />
        <div className="cosmic-card h-56 animate-pulse" />
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 py-6">
        <Alert variant="destructive" className="rounded-2xl">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Report unavailable</AlertTitle>
          <AlertDescription>{error || "Could not locate strategy report."}</AlertDescription>
        </Alert>
        <Button asChild variant="outline" size="sm" className="rounded-xl">
          <Link href="/reports">Back to Reports</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {report.is_demo_fixture && (
        <Alert className="rounded-2xl border-amber-400/40 bg-amber-500/10 text-amber-950 dark:text-amber-200">
          <FlaskConical className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          <AlertTitle>Static sample report</AlertTitle>
          <AlertDescription className="text-xs">
            Synthesized from labeled sample findings. Live web research APIs were not used.
          </AlertDescription>
        </Alert>
      )}

      {exportError && (
        <Alert variant="destructive" className="rounded-2xl">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Export error</AlertTitle>
          <AlertDescription className="text-xs">{exportError}</AlertDescription>
        </Alert>
      )}

      {/* Cosmic Editorial Masthead */}
      <header className="cosmic-card overflow-hidden">
        <div className="bg-gradient-to-br from-violet-600/15 via-purple-600/5 to-transparent p-6 sm:p-7 flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <Link
                href="/reports"
                className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Reports
              </Link>
              <span>·</span>
              <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-lime-400 font-medium">
                <ShieldCheck className="h-3.5 w-3.5" />
                Founder Approved ({report.approval_action.replace(/_/g, " ")})
              </span>
              <span>·</span>
              <span className="font-mono">
                {new Date(report.approval_timestamp).toLocaleDateString()}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              {report.venture_name} — Venture Strategy Report
            </h1>

            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted-foreground">
              <span className="rounded-full border border-emerald-400/35 bg-emerald-500/10 px-2.5 py-0.5 text-emerald-700 dark:text-lime-300">
                {report.evidence_summary.verified_findings} verified
              </span>
              <span className="rounded-full border border-amber-400/35 bg-amber-500/10 px-2.5 py-0.5 text-amber-700 dark:text-amber-300">
                {report.evidence_summary.partially_verified_findings} partial
              </span>
              <span className="rounded-full border border-rose-400/35 bg-rose-500/10 px-2.5 py-0.5 text-rose-700 dark:text-rose-300">
                {report.evidence_summary.unverified_findings} unverified
              </span>
              <span className="rounded-full border border-border bg-secondary/70 px-2.5 py-0.5">
                {report.evidence_summary.total_unique_sources} unique sources
              </span>
              {report.evidence_summary.rejected_findings_excluded > 0 && (
                <span className="rounded-full border border-border bg-secondary/70 px-2.5 py-0.5">
                  {report.evidence_summary.rejected_findings_excluded} rejected excluded
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              size="sm"
              onClick={handleExportMarkdown}
              disabled={exporting}
              className="cosmic-btn-primary h-9 rounded-xl px-4 text-xs font-semibold"
            >
              {exporting ? (
                <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5 mr-1.5" />
              )}
              Export Markdown
            </Button>
            <Button asChild size="sm" variant="outline" className="h-9 rounded-xl">
              <a
                href={foundrApi.reportJsonExportUrl(report.id)}
                target="_blank"
                rel="noopener noreferrer"
              >
                <FileJson className="h-3.5 w-3.5 mr-1.5" />
                Export JSON
              </a>
            </Button>
            <Button asChild size="sm" variant="ghost" className="h-9 rounded-xl">
              <Link href={`/research/${report.research_run_id}/review`}>Review Audit</Link>
            </Button>
          </div>
        </div>

        {report.founder_notes && (
          <div className="border-t border-border/70 bg-primary/8 px-6 py-3 text-xs text-foreground">
            <span className="font-semibold text-primary">Founder Guidance Applied:</span>{" "}
            {report.founder_notes}
          </div>
        )}
      </header>

      {/* Report Document Body + Sticky Contents Rail */}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_230px] items-start">
        <div className="min-w-0 space-y-10">
          {/* 01. Executive Summary */}
          <section id="executive-summary" className="scroll-mt-24 space-y-4">
            <SectionHeading num="01" title="Executive Summary" />
            <div className="grid gap-5 lg:grid-cols-12 items-stretch">
              <div className="cosmic-feature-violet lg:col-span-7 rounded-2xl p-5 sm:p-6 flex items-center">
                <p className="text-sm leading-relaxed text-white/95 max-w-[68ch]">
                  {report.executive_summary}
                </p>
              </div>
              <div className="cosmic-card lg:col-span-5 p-5">
                <div className="text-xs font-semibold text-foreground mb-1">
                  Approved Evidence Distribution
                </div>
                <EvidenceBreakdownChart
                  verified={report.evidence_summary.verified_findings}
                  partiallyVerified={report.evidence_summary.partially_verified_findings}
                  unverified={report.evidence_summary.unverified_findings}
                />
              </div>
            </div>
          </section>

          {/* 02. Market Analysis */}
          <section id="market-analysis" className="scroll-mt-24 space-y-4">
            <SectionHeading num="02" title="Market Analysis" />
            <div className="cosmic-card p-5 sm:p-6 space-y-5">
              <p className="text-sm leading-relaxed text-foreground/90 max-w-[70ch]">
                {report.market_synthesis}
              </p>
              {report.market_findings.length > 0 && (
                <div className="space-y-3 border-t border-border/70 pt-4">
                  {report.market_findings.map((finding) => (
                    <EvidenceCard key={finding.id} finding={finding} />
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* 03. Competitor Landscape */}
          <section id="competitor-landscape" className="scroll-mt-24 space-y-4">
            <SectionHeading num="03" title="Competitor Landscape" />
            <div className="cosmic-card p-5 sm:p-6 space-y-5">
              <p className="text-sm leading-relaxed text-foreground/90 max-w-[70ch]">
                {report.competitor_synthesis}
              </p>

              {report.competitor_findings.length > 0 ? (
                <>
                  <div className="overflow-x-auto rounded-xl border border-border/80">
                    <table className="w-full min-w-[560px] text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-border/70 bg-secondary/50 text-muted-foreground">
                          <th className="py-2.5 px-3.5 font-medium">Competitor</th>
                          <th className="py-2.5 px-3.5 font-medium">Documented Pricing</th>
                          <th className="py-2.5 px-3.5 font-medium">Differentiation Angle</th>
                          <th className="py-2.5 px-3.5 font-medium">Evidence</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/60 text-foreground">
                        {report.competitor_findings.map((f) => (
                          <tr key={f.id}>
                            <td className="py-2.5 px-3.5 font-semibold">{f.title}</td>
                            <td className="py-2.5 px-3.5 text-muted-foreground">
                              {f.metadata?.pricing || "Not publicly documented"}
                            </td>
                            <td className="py-2.5 px-3.5 text-muted-foreground">
                              {f.metadata?.differentiation || "See finding details"}
                            </td>
                            <td className="py-2.5 px-3.5">
                              <EvidenceBadge status={f.evidence_status} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="space-y-3">
                    {report.competitor_findings.map((finding) => (
                      <EvidenceCard key={finding.id} finding={finding} />
                    ))}
                  </div>
                </>
              ) : (
                <p className="text-xs text-muted-foreground">
                  No approved competitor records remain after founder review.
                </p>
              )}
            </div>
          </section>

          {/* 04. Customer Opportunities */}
          <section id="customer-opportunities" className="scroll-mt-24 space-y-4">
            <SectionHeading
              num="04"
              title={`Customer Opportunities (${report.leads.length})`}
              aside="Outreach drafts require manual founder sending"
            />

            {report.leads.length > 0 && (
              <div className="cosmic-card p-5">
                <div className="text-xs font-semibold text-foreground mb-1">
                  Qualification Fit Distribution
                </div>
                <LeadQualificationChart leads={report.leads} />
              </div>
            )}

            {report.leads.length === 0 ? (
              <div className="cosmic-card p-6 text-sm text-muted-foreground">
                No customer organizations remain after founder review.
              </div>
            ) : (
              <div className="space-y-4">
                {report.leads.map((lead) => (
                  <article
                    key={lead.id}
                    className="cosmic-card cosmic-card-interactive p-5 space-y-3.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-foreground">
                          {lead.organization_name}
                        </h3>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {lead.industry_fit} · {lead.geography}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className="rounded-full font-mono text-xs bg-secondary/70">
                          Fit {lead.qualification_score}/100
                        </Badge>
                        <EvidenceBadge status={lead.evidence_status} />
                        {lead.public_website && (
                          <a
                            href={lead.public_website}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-mono text-primary hover:underline"
                          >
                            <ExternalLink className="h-3 w-3" />
                            Website
                          </a>
                        )}
                      </div>
                    </div>

                    {lead.qualification_breakdown.length > 0 && (
                      <div className="overflow-x-auto rounded-xl border border-border/80">
                        <table className="w-full min-w-[420px] text-left text-xs border-collapse">
                          <thead>
                            <tr className="border-b border-border/70 bg-secondary/50 text-muted-foreground">
                              <th className="py-2 px-3 font-medium">Qualification Criterion</th>
                              <th className="py-2 px-3 font-medium">Notes</th>
                              <th className="py-2 px-3 font-medium text-right">Score</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border/60">
                            {lead.qualification_breakdown.map((crit, idx) => (
                              <tr key={idx}>
                                <td className="py-2 px-3 font-medium text-foreground">
                                  {crit.criterion}
                                </td>
                                <td className="py-2 px-3 text-muted-foreground">
                                  {crit.rationale}
                                </td>
                                <td className="py-2 px-3 text-right font-mono font-semibold text-foreground">
                                  {crit.score}/{crit.max_score}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {lead.assumptions.length > 0 && (
                      <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-950 dark:text-amber-200">
                        <span className="font-semibold">Missing Info &amp; Caveats:</span>{" "}
                        {lead.assumptions.join(" · ")}
                      </div>
                    )}

                    {lead.founder_note && (
                      <div className="rounded-xl border border-primary/25 bg-primary/10 px-3.5 py-2.5 text-xs text-foreground">
                        <span className="font-semibold text-primary">Founder Note:</span>{" "}
                        {lead.founder_note}
                      </div>
                    )}

                    <div className="rounded-xl border border-border/80 bg-secondary/45 p-3.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-muted-foreground">
                          Suggested Outreach Draft (Copy to review &amp; send manually)
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 rounded-lg text-xs"
                          onClick={() => handleCopyDraft(lead.id, lead.outreach_draft)}
                        >
                          {copiedLeadId === lead.id ? (
                            <>
                              <Check className="h-3 w-3 mr-1 text-emerald-600 dark:text-lime-400" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3 mr-1" />
                              Copy draft
                            </>
                          )}
                        </Button>
                      </div>
                      <p className="text-xs leading-relaxed text-foreground whitespace-pre-wrap">
                        {lead.outreach_draft}
                      </p>
                    </div>

                    <SourceLinks sources={lead.sources} />
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* 05. Investor Discovery */}
          <section id="investor-discovery" className="scroll-mt-24 space-y-4">
            <SectionHeading num="05" title={`Investor Discovery (${report.investors.length})`} />

            {report.investors.length === 0 ? (
              <div className="cosmic-card p-6 text-sm text-muted-foreground">
                No investors remain after founder review.
              </div>
            ) : (
              <div className="space-y-4">
                {report.investors.map((inv) => (
                  <article
                    key={inv.id}
                    className="cosmic-card cosmic-card-interactive p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-semibold text-foreground">{inv.firm_name}</h3>
                        <p className="text-xs text-muted-foreground mt-0.5 font-mono">
                          {inv.investor_type} · {Math.round(inv.confidence_score * 100)}% conf.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <EvidenceBadge status={inv.evidence_status} />
                        {inv.public_website && (
                          <a
                            href={inv.public_website}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-mono text-primary hover:underline"
                          >
                            <ExternalLink className="h-3 w-3" />
                            Website
                          </a>
                        )}
                      </div>
                    </div>

                    <p className="text-sm text-foreground/90 leading-relaxed max-w-[70ch]">
                      {inv.fit_rationale}
                    </p>

                    <div className="flex flex-wrap gap-1.5">
                      {inv.stage_focus.map((st) => (
                        <Badge key={st} variant="outline" className="rounded-full text-[11px] bg-secondary/70">
                          {st}
                        </Badge>
                      ))}
                      {inv.sector_focus.map((sec) => (
                        <Badge
                          key={sec}
                          variant="outline"
                          className="rounded-full text-[11px] bg-primary/12 text-primary border-primary/25"
                        >
                          {sec}
                        </Badge>
                      ))}
                      {inv.geography_focus.map((geo) => (
                        <Badge key={geo} variant="outline" className="rounded-full text-[11px] bg-secondary/60">
                          {geo}
                        </Badge>
                      ))}
                    </div>

                    {inv.verification_gaps.length > 0 && (
                      <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-950 dark:text-amber-200">
                        <span className="font-semibold">Verification Gaps:</span>{" "}
                        {inv.verification_gaps.join(" · ")}
                      </div>
                    )}

                    {inv.founder_note && (
                      <div className="rounded-xl border border-primary/25 bg-primary/10 px-3.5 py-2.5 text-xs text-foreground">
                        <span className="font-semibold text-primary">Founder Note:</span>{" "}
                        {inv.founder_note}
                      </div>
                    )}

                    <SourceLinks sources={inv.sources} />
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* 06. Risks & Assumptions */}
          <section id="risks-assumptions" className="scroll-mt-24 space-y-4">
            <SectionHeading num="06" title="Risks & Assumptions" />
            <div className="grid gap-5 lg:grid-cols-2">
              <div className="cosmic-card p-5 space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Strategic Risks
                </h3>
                {report.risks.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No specific risks recorded.</p>
                ) : (
                  <div className="space-y-3">
                    {report.risks.map((r, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-border/80 bg-secondary/45 p-3.5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-foreground">{r.title}</span>
                          <SeverityBadge severity={r.severity} />
                        </div>
                        <p className="text-xs text-muted-foreground leading-relaxed">
                          <span className="font-medium text-foreground">Basis:</span>{" "}
                          {r.evidence_basis}
                        </p>
                        <p className="text-xs text-foreground/90 leading-relaxed">
                          <span className="font-medium text-foreground">Mitigation:</span>{" "}
                          {r.mitigation}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="cosmic-card border-amber-400/35 bg-amber-500/8 p-5 space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-950 dark:text-amber-200 flex items-center gap-2">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                  Key Assumptions &amp; Unverified Claims
                </h3>
                {report.key_assumptions.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No additional assumptions recorded.
                  </p>
                ) : (
                  <ul className="list-disc pl-4 space-y-2 text-xs text-amber-950/90 dark:text-amber-200/90 leading-relaxed">
                    {report.key_assumptions.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </section>

          {/* 07. Validation Experiments */}
          <section id="validation-experiments" className="scroll-mt-24 space-y-4">
            <SectionHeading num="07" title="Validation Experiments" />
            {report.validation_experiments.length === 0 ? (
              <div className="cosmic-card p-6 text-sm text-muted-foreground">
                No validation experiments recorded.
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {report.validation_experiments.map((exp, idx) => (
                  <div
                    key={idx}
                    className="cosmic-card cosmic-card-interactive p-5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-xs font-semibold text-foreground">{exp.hypothesis}</h3>
                      <Badge variant="outline" className="rounded-full font-mono text-[10px] shrink-0">
                        {exp.timeframe}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {exp.experiment_design}
                    </p>
                    <p className="text-xs text-primary font-medium">
                      Success Metric: {exp.success_metric}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 08. Execution Roadmap */}
          <section id="execution-roadmap" className="scroll-mt-24 space-y-4">
            <div className="flex items-baseline justify-between border-b border-border/70 pb-2.5">
              <h2 className="text-lg font-semibold tracking-tight text-foreground flex items-center gap-2.5">
                <span className="font-mono text-xs text-primary">08</span>
                <span>Execution Roadmap</span>
              </h2>
              <span className="inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
                <CalendarDays className="h-3.5 w-3.5 text-primary" />
                30-Day Plan
              </span>
            </div>

            <div className="cosmic-card divide-y divide-border/60 overflow-hidden">
              {report.action_plan_30_days.map((step, idx) => (
                <div
                  key={idx}
                  className="p-5 grid gap-3 sm:grid-cols-[120px_minmax(0,1fr)] items-start"
                >
                  <div className="space-y-1">
                    <Badge className="rounded-full bg-gradient-to-r from-violet-600 to-purple-600 text-white text-[11px] font-mono">
                      {step.week}
                    </Badge>
                    <div className="text-xs font-medium text-muted-foreground">
                      {step.focus_area}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <p className="text-sm text-foreground leading-relaxed">{step.action}</p>
                    {step.owner_decision_note && (
                      <p className="text-xs text-primary">Note: {step.owner_decision_note}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Technical Provenance */}
          <details className="cosmic-card px-5 py-3.5 text-xs text-muted-foreground">
            <summary className="cursor-pointer font-medium hover:text-foreground select-none">
              Technical report metadata &amp; provenance
            </summary>
            <div className="mt-3 grid gap-1.5 sm:grid-cols-2 font-mono text-[11px] border-t border-border/70 pt-3">
              <div>Report ID: {report.id}</div>
              <div>Research Run: {report.research_run_id}</div>
              <div>
                Model: {report.provider_used} ({report.model_used})
              </div>
              <div>Created: {new Date(report.created_at).toLocaleString()}</div>
            </div>
          </details>
        </div>

        {/* Sticky Cosmic Outline */}
        <aside className="hidden lg:block sticky top-20">
          <div className="cosmic-card p-4 space-y-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Contents
            </p>
            <nav aria-label="Report sections" className="space-y-0.5">
              {REPORT_SECTIONS.map((sec) => (
                <a
                  key={sec.id}
                  href={`#${sec.id}`}
                  className="flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs text-muted-foreground hover:text-foreground hover:bg-secondary/70 transition-colors"
                >
                  <span className="font-mono text-[10px] text-primary">{sec.num}</span>
                  <span className="truncate">{sec.label}</span>
                </a>
              ))}
            </nav>
            <div className="border-t border-border/70 pt-3 space-y-2">
              <Button
                size="sm"
                className="cosmic-btn-primary h-9 w-full rounded-xl text-xs font-semibold"
                onClick={handleExportMarkdown}
                disabled={exporting}
              >
                <Download className="h-3.5 w-3.5 mr-1.5" />
                Download .md
              </Button>
              <Button asChild size="sm" variant="outline" className="h-9 w-full rounded-xl text-xs">
                <a
                  href={foundrApi.reportJsonExportUrl(report.id)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <FileJson className="h-3.5 w-3.5 mr-1.5" />
                  Export JSON
                </a>
              </Button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

function SectionHeading({
  num,
  title,
  aside,
}: {
  num: string;
  title: string;
  aside?: string;
}) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border/70 pb-2.5">
      <h2 className="text-lg font-semibold tracking-tight text-foreground flex items-baseline gap-2.5">
        <span className="font-mono text-xs text-primary">{num}</span>
        <span>{title}</span>
      </h2>
      {aside && <span className="text-xs text-muted-foreground">{aside}</span>}
    </div>
  );
}

function SeverityBadge({ severity }: { severity: "high" | "medium" | "low" }) {
  const styles: Record<"high" | "medium" | "low", string> = {
    high: "rounded-full border-rose-400/40 bg-rose-500/12 text-rose-700 dark:text-rose-300",
    medium:
      "rounded-full border-amber-400/40 bg-amber-500/12 text-amber-800 dark:text-amber-300",
    low: "rounded-full border-emerald-400/40 bg-emerald-500/12 text-emerald-700 dark:border-lime-400/35 dark:bg-lime-400/15 dark:text-lime-300",
  };
  return (
    <Badge variant="outline" className={`${styles[severity]} font-mono uppercase text-[10px]`}>
      {severity}
    </Badge>
  );
}
