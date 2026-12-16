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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { foundrApi } from "@/lib/api";
import type { VentureReport } from "@/lib/types";

const REPORT_SECTIONS = [
  { id: "executive-summary", label: "Executive Summary" },
  { id: "market-opportunity", label: "Market Opportunity" },
  { id: "competitors", label: "Competitors" },
  { id: "potential-customers", label: "Potential Customers" },
  { id: "investors", label: "Investors" },
  { id: "risks", label: "Risks & Assumptions" },
  { id: "validation-experiments", label: "Validation Experiments" },
  { id: "execution-roadmap", label: "Execution Roadmap" },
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
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 space-y-4">
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          Loading strategy intelligence report…
        </div>
        <div className="h-40 rounded-lg border border-border bg-card animate-pulse" />
        <div className="h-56 rounded-lg border border-border bg-card animate-pulse" />
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 space-y-4">
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Report unavailable</AlertTitle>
          <AlertDescription>{error || "Could not locate strategy report."}</AlertDescription>
        </Alert>
        <Button asChild variant="outline" size="sm">
          <Link href="/reports">Back to Reports</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-6">
      {report.is_demo_fixture && (
        <Alert className="border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/30 dark:text-amber-200">
          <FlaskConical className="h-4 w-4 text-amber-700 dark:text-amber-400" />
          <AlertTitle>Static sample report</AlertTitle>
          <AlertDescription className="text-xs">
            Synthesized from labeled sample findings. Live web research APIs were not used.
          </AlertDescription>
        </Alert>
      )}

      {exportError && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Export error</AlertTitle>
          <AlertDescription className="text-xs">{exportError}</AlertDescription>
        </Alert>
      )}

      {/* Editorial Document Header */}
      <header className="rounded-lg border border-border bg-card p-6 sm:p-7">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <Link
                href="/reports"
                className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Reports
              </Link>
              <span>·</span>
              <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-medium">
                <ShieldCheck className="h-3.5 w-3.5" />
                Founder Approved ({report.approval_action.replace(/_/g, " ")})
              </span>
              <span>·</span>
              <span>{new Date(report.approval_timestamp).toLocaleDateString()}</span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
              {report.venture_name} — Venture Strategy Report
            </h1>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span>{report.evidence_summary.verified_findings} verified findings</span>
              <span>
                {report.evidence_summary.partially_verified_findings} partially verified
              </span>
              <span>{report.evidence_summary.unverified_findings} unverified</span>
              <span>{report.evidence_summary.total_unique_sources} unique sources</span>
              {report.evidence_summary.rejected_findings_excluded > 0 && (
                <span>
                  {report.evidence_summary.rejected_findings_excluded} rejected item(s) excluded
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              size="sm"
              onClick={handleExportMarkdown}
              disabled={exporting}
            >
              {exporting ? (
                <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5 mr-1.5" />
              )}
              Export Markdown
            </Button>
            <Button asChild size="sm" variant="outline">
              <a
                href={foundrApi.reportJsonExportUrl(report.id)}
                target="_blank"
                rel="noopener noreferrer"
              >
                <FileJson className="h-3.5 w-3.5 mr-1.5" />
                Export JSON
              </a>
            </Button>
            <Button asChild size="sm" variant="ghost">
              <Link href={`/research/${report.research_run_id}/review`}>View Review</Link>
            </Button>
          </div>
        </div>

        {report.founder_notes && (
          <div className="mt-5 rounded-md border border-primary/20 bg-accent/50 px-4 py-3 text-xs text-foreground">
            <span className="font-semibold text-primary">Founder Guidance Applied:</span>{" "}
            {report.founder_notes}
          </div>
        )}
      </header>

      {/* Main Content + Sticky Section Outline */}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_220px] items-start">
        <div className="min-w-0 space-y-8">
          {/* 1. Executive Summary */}
          <section id="executive-summary" className="scroll-mt-20 space-y-4">
            <div className="flex items-baseline justify-between border-b border-border pb-2">
              <h2 className="text-lg font-semibold tracking-tight text-foreground">
                1. Executive Summary
              </h2>
            </div>

            <div className="grid gap-6 lg:grid-cols-5 items-start">
              <Card className="lg:col-span-3 border-border">
                <CardContent className="pt-5">
                  <p className="text-sm leading-relaxed text-foreground/90 max-w-[70ch]">
                    {report.executive_summary}
                  </p>
                </CardContent>
              </Card>

              <Card className="lg:col-span-2 border-border">
                <CardHeader className="pb-1">
                  <CardTitle className="text-sm font-medium">Evidence Balance</CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  <EvidenceBreakdownChart
                    verified={report.evidence_summary.verified_findings}
                    partiallyVerified={report.evidence_summary.partially_verified_findings}
                    unverified={report.evidence_summary.unverified_findings}
                  />
                </CardContent>
              </Card>
            </div>
          </section>

          {/* 2. Market Opportunity */}
          <section id="market-opportunity" className="scroll-mt-20 space-y-4">
            <div className="border-b border-border pb-2">
              <h2 className="text-lg font-semibold tracking-tight text-foreground">
                2. Market Opportunity
              </h2>
            </div>

            <Card className="border-border">
              <CardContent className="pt-5 space-y-4">
                <p className="text-sm leading-relaxed text-foreground/90 max-w-[72ch]">
                  {report.market_synthesis}
                </p>
                {report.market_findings.length > 0 && (
                  <div className="space-y-3 pt-2">
                    {report.market_findings.map((finding) => (
                      <EvidenceCard key={finding.id} finding={finding} />
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </section>

          {/* 3. Competitors */}
          <section id="competitors" className="scroll-mt-20 space-y-4">
            <div className="border-b border-border pb-2">
              <h2 className="text-lg font-semibold tracking-tight text-foreground">
                3. Competitors
              </h2>
            </div>

            <Card className="border-border">
              <CardContent className="pt-5 space-y-5">
                <p className="text-sm leading-relaxed text-foreground/90 max-w-[72ch]">
                  {report.competitor_synthesis}
                </p>

                {report.competitor_findings.length > 0 ? (
                  <>
                    <div className="overflow-x-auto rounded-md border border-border">
                      <table className="w-full min-w-[560px] text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-border bg-muted/50 text-muted-foreground">
                            <th className="py-2.5 px-3 font-medium">Competitor</th>
                            <th className="py-2.5 px-3 font-medium">Documented Pricing</th>
                            <th className="py-2.5 px-3 font-medium">Differentiation Opportunity</th>
                            <th className="py-2.5 px-3 font-medium">Evidence</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border text-foreground">
                          {report.competitor_findings.map((f) => (
                            <tr key={f.id}>
                              <td className="py-2.5 px-3 font-medium">{f.title}</td>
                              <td className="py-2.5 px-3 text-muted-foreground">
                                {f.metadata?.pricing || "Not publicly documented"}
                              </td>
                              <td className="py-2.5 px-3 text-muted-foreground">
                                {f.metadata?.differentiation || "See analysis below"}
                              </td>
                              <td className="py-2.5 px-3">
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
              </CardContent>
            </Card>
          </section>

          {/* 4. Potential Customers */}
          <section id="potential-customers" className="scroll-mt-20 space-y-4">
            <div className="border-b border-border pb-2 flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold tracking-tight text-foreground">
                4. Potential Customers ({report.leads.length})
              </h2>
              <span className="text-xs text-muted-foreground">
                Outreach drafts require human sending
              </span>
            </div>

            {report.leads.length > 0 && (
              <Card className="border-border">
                <CardHeader className="pb-1">
                  <CardTitle className="text-sm font-medium">
                    Customer Qualification Fit Scores
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  <LeadQualificationChart leads={report.leads} />
                </CardContent>
              </Card>
            )}

            {report.leads.length === 0 ? (
              <Card className="border-border">
                <CardContent className="py-6 text-sm text-muted-foreground">
                  No potential customer organizations remain after founder review.
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-3">
                {report.leads.map((lead) => (
                  <Card key={lead.id} className="border-border">
                    <CardContent className="pt-5 space-y-3">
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
                          <Badge variant="outline" className="font-mono text-xs bg-muted/50">
                            Fit Score {lead.qualification_score}/100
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
                        <div className="overflow-x-auto rounded-md border border-border">
                          <table className="w-full min-w-[420px] text-left text-xs border-collapse">
                            <thead>
                              <tr className="border-b border-border bg-muted/40 text-muted-foreground">
                                <th className="py-2 px-3 font-medium">Qualification Criterion</th>
                                <th className="py-2 px-3 font-medium">Notes</th>
                                <th className="py-2 px-3 font-medium text-right">Score</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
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
                        <div className="rounded-md border border-amber-200 dark:border-amber-900/50 bg-amber-50/50 dark:bg-amber-950/20 px-3 py-2 text-xs text-amber-950 dark:text-amber-200">
                          <span className="font-semibold">Missing Information & Caveats:</span>{" "}
                          {lead.assumptions.join(" · ")}
                        </div>
                      )}

                      {lead.founder_note && (
                        <div className="rounded-md border border-primary/20 bg-accent/60 px-3 py-2 text-xs text-foreground">
                          <span className="font-semibold text-primary">Founder Note:</span>{" "}
                          {lead.founder_note}
                        </div>
                      )}

                      <div className="rounded-md border border-border bg-muted/40 p-3.5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-muted-foreground">
                            Suggested Outreach Draft (Copy to review &amp; send manually)
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs"
                            onClick={() => handleCopyDraft(lead.id, lead.outreach_draft)}
                          >
                            {copiedLeadId === lead.id ? (
                              <>
                                <Check className="h-3 w-3 mr-1 text-emerald-600 dark:text-emerald-400" />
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
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </section>

          {/* 5. Investors */}
          <section id="investors" className="scroll-mt-20 space-y-4">
            <div className="border-b border-border pb-2">
              <h2 className="text-lg font-semibold tracking-tight text-foreground">
                5. Investors ({report.investors.length})
              </h2>
            </div>

            {report.investors.length === 0 ? (
              <Card className="border-border">
                <CardContent className="py-6 text-sm text-muted-foreground">
                  No investors remain after founder review.
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-3">
                {report.investors.map((inv) => (
                  <Card key={inv.id} className="border-border">
                    <CardContent className="pt-5 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h3 className="text-sm font-semibold text-foreground">{inv.firm_name}</h3>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {inv.investor_type} · Confidence {Math.round(inv.confidence_score * 100)}%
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
                          <Badge key={st} variant="outline" className="text-[11px] bg-background">
                            {st}
                          </Badge>
                        ))}
                        {inv.sector_focus.map((sec) => (
                          <Badge
                            key={sec}
                            variant="outline"
                            className="text-[11px] bg-accent text-accent-foreground border-primary/20"
                          >
                            {sec}
                          </Badge>
                        ))}
                        {inv.geography_focus.map((geo) => (
                          <Badge key={geo} variant="outline" className="text-[11px] bg-muted/50">
                            {geo}
                          </Badge>
                        ))}
                      </div>

                      {inv.verification_gaps.length > 0 && (
                        <div className="rounded-md border border-amber-200 dark:border-amber-900/50 bg-amber-50/50 dark:bg-amber-950/20 px-3 py-2 text-xs text-amber-950 dark:text-amber-200">
                          <span className="font-semibold">Verification Gaps:</span>{" "}
                          {inv.verification_gaps.join(" · ")}
                        </div>
                      )}

                      {inv.founder_note && (
                        <div className="rounded-md border border-primary/20 bg-accent/60 px-3 py-2 text-xs text-foreground">
                          <span className="font-semibold text-primary">Founder Note:</span>{" "}
                          {inv.founder_note}
                        </div>
                      )}

                      <SourceLinks sources={inv.sources} />
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </section>

          {/* 6. Risks & Assumptions */}
          <section id="risks" className="scroll-mt-20 space-y-4">
            <div className="border-b border-border pb-2">
              <h2 className="text-lg font-semibold tracking-tight text-foreground">
                6. Risks &amp; Key Assumptions
              </h2>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <Card className="border-border">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium">Identified Strategic Risks</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {report.risks.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No specific risks recorded.</p>
                  ) : (
                    report.risks.map((r, idx) => (
                      <div
                        key={idx}
                        className="rounded-md border border-border bg-muted/30 p-3 space-y-1.5"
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
                    ))
                  )}
                </CardContent>
              </Card>

              <Card className="border-amber-200 dark:border-amber-900/60 bg-amber-50/30 dark:bg-amber-950/15">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium flex items-center gap-2 text-amber-950 dark:text-amber-200">
                    <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                    Key Assumptions &amp; Unverified Claims
                  </CardTitle>
                </CardHeader>
                <CardContent>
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
                </CardContent>
              </Card>
            </div>
          </section>

          {/* 7. Validation Experiments */}
          <section id="validation-experiments" className="scroll-mt-20 space-y-4">
            <div className="border-b border-border pb-2">
              <h2 className="text-lg font-semibold tracking-tight text-foreground">
                7. Validation Experiments
              </h2>
            </div>

            {report.validation_experiments.length === 0 ? (
              <Card className="border-border">
                <CardContent className="py-6 text-sm text-muted-foreground">
                  No validation experiments recorded.
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {report.validation_experiments.map((exp, idx) => (
                  <Card key={idx} className="border-border">
                    <CardContent className="pt-5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-xs font-semibold text-foreground">{exp.hypothesis}</h3>
                        <Badge variant="outline" className="font-mono text-[10px] shrink-0">
                          {exp.timeframe}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {exp.experiment_design}
                      </p>
                      <p className="text-xs text-primary font-medium">
                        Success Metric: {exp.success_metric}
                      </p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </section>

          {/* 8. Execution Roadmap */}
          <section id="execution-roadmap" className="scroll-mt-20 space-y-4">
            <div className="border-b border-border pb-2 flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-primary" />
              <h2 className="text-lg font-semibold tracking-tight text-foreground">
                8. Execution Roadmap (30 Days)
              </h2>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {report.action_plan_30_days.map((step, idx) => (
                <Card key={idx} className="border-border">
                  <CardContent className="pt-5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <Badge className="bg-primary text-primary-foreground text-[11px] font-mono">
                        {step.week}
                      </Badge>
                      <span className="text-xs font-medium text-muted-foreground">
                        {step.focus_area}
                      </span>
                    </div>
                    <p className="text-sm text-foreground leading-relaxed">{step.action}</p>
                    {step.owner_decision_note && (
                      <p className="text-xs text-primary">Note: {step.owner_decision_note}</p>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>

          {/* Collapsible Provenance Footer */}
          <details className="rounded-lg border border-border bg-card px-4 py-3 text-xs text-muted-foreground">
            <summary className="cursor-pointer font-medium hover:text-foreground select-none">
              Technical report metadata &amp; provenance
            </summary>
            <div className="mt-2.5 grid gap-1 sm:grid-cols-2 font-mono text-[11px]">
              <div>Report ID: {report.id}</div>
              <div>Research Run: {report.research_run_id}</div>
              <div>
                Model: {report.provider_used} ({report.model_used})
              </div>
              <div>Created: {new Date(report.created_at).toLocaleString()}</div>
            </div>
          </details>
        </div>

        {/* Sticky Desktop Section Outline */}
        <aside className="hidden lg:block sticky top-20 space-y-4">
          <div className="rounded-lg border border-border bg-card p-4 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Report Sections
            </p>
            <nav aria-label="Report sections" className="space-y-1">
              {REPORT_SECTIONS.map((sec, idx) => (
                <a
                  key={sec.id}
                  href={`#${sec.id}`}
                  className="block rounded-md px-2 py-1.5 text-xs text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                >
                  {idx + 1}. {sec.label}
                </a>
              ))}
            </nav>
            <div className="border-t border-border pt-3 space-y-2">
              <Button
                size="sm"
                className="w-full"
                onClick={handleExportMarkdown}
                disabled={exporting}
              >
                <Download className="h-3.5 w-3.5 mr-1.5" />
                Download .md
              </Button>
              <Button asChild size="sm" variant="outline" className="w-full">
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

function SeverityBadge({ severity }: { severity: "high" | "medium" | "low" }) {
  const styles: Record<"high" | "medium" | "low", string> = {
    high: "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300",
    medium:
      "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300",
    low: "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300",
  };
  return (
    <Badge variant="outline" className={`${styles[severity]} font-mono uppercase text-[10px]`}>
      {severity}
    </Badge>
  );
}
