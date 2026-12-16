"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronRight,
  Edit3,
  ExternalLink,
  FlaskConical,
  History,
  Loader2,
  MessageSquarePlus,
  RotateCcw,
  ShieldCheck,
  X,
} from "lucide-react";
import { EvidenceBreakdownChart } from "@/components/research-charts";
import { SourceLinks } from "@/components/source-links";
import { EvidenceBadge, RunStatusBadge } from "@/components/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ApiClientError, foundrApi } from "@/lib/api";
import type {
  AgentType,
  InvestorRecord,
  LeadRecord,
  ResearchFinding,
  ReviewDecisionRequest,
  ReviewPayloadResponse,
} from "@/lib/types";

type ItemEditState = {
  decision: "approved" | "edited" | "rejected";
  editedTitle: string;
  editedSummary: string;
  founderNote: string;
};

type LeadDraftEditState = {
  decision: "approved" | "edited" | "rejected";
  editedOutreachDraft: string;
  founderNote: string;
};

const AGENT_TABS: Array<{ key: AgentType; shortLabel: string; label: string }> = [
  { key: "market", shortLabel: "Market", label: "Market Research" },
  { key: "competitor", shortLabel: "Competitors", label: "Competitor Research" },
  { key: "leads", shortLabel: "Customers", label: "Customer Discovery" },
  { key: "investor", shortLabel: "Investors", label: "Investor Discovery" },
];

export default function HumanReviewPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const researchId = params?.id || "";

  const [payload, setPayload] = useState<ReviewPayloadResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [submittingAction, setSubmittingAction] = useState<ReviewDecisionRequest["action"] | null>(
    null,
  );
  const [pendingConfirm, setPendingConfirm] = useState<"reject" | "request_revision" | null>(null);
  const [openNotes, setOpenNotes] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [findingEdits, setFindingEdits] = useState<Record<string, ItemEditState>>({});
  const [leadEdits, setLeadEdits] = useState<Record<string, LeadDraftEditState>>({});
  const [founderNotes, setFounderNotes] = useState("");
  const [revisionTargets, setRevisionTargets] = useState<AgentType[]>(["market"]);

  const submitting = submittingAction !== null;

  function hydrateReviewState(data: ReviewPayloadResponse) {
    setPayload(data);

    const initialFindings: Record<string, ItemEditState> = {};
    const initialOpenNotes: Record<string, boolean> = {};
    Object.values(data.agent_results).forEach((agent) => {
      agent.findings.forEach((f) => {
        initialFindings[f.id] = {
          decision:
            f.review_decision === "rejected"
              ? "rejected"
              : f.review_decision === "edited"
                ? "edited"
                : "approved",
          editedTitle: f.title,
          editedSummary: f.summary,
          founderNote: f.founder_note || "",
        };
        if (f.founder_note && f.founder_note.trim().length > 0) {
          initialOpenNotes[f.id] = true;
        }
      });
    });
    setFindingEdits(initialFindings);
    setOpenNotes(initialOpenNotes);

    const initialLeads: Record<string, LeadDraftEditState> = {};
    (data.agent_results.leads?.leads || []).forEach((lead) => {
      initialLeads[lead.id] = {
        decision:
          lead.review_decision === "rejected"
            ? "rejected"
            : lead.review_decision === "edited"
              ? "edited"
              : "approved",
        editedOutreachDraft: lead.outreach_draft,
        founderNote: lead.founder_note || "",
      };
    });
    setLeadEdits(initialLeads);
  }

  async function reloadReview() {
    if (!researchId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await foundrApi.getReviewPayload(researchId);
      hydrateReviewState(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load review payload.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!researchId) return;
    let active = true;
    foundrApi
      .getReviewPayload(researchId)
      .then((data) => {
        if (!active) return;
        hydrateReviewState(data);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load review payload.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [researchId]);

  const editSummary = useMemo(() => {
    if (!payload) return { approved: 0, edited: 0, rejected: 0, hasChanges: false };
    let approved = 0;
    let edited = 0;
    let rejected = 0;

    for (const agent of Object.values(payload.agent_results)) {
      for (const f of agent.findings) {
        const st = findingEdits[f.id];
        const lSt = leadEdits[f.id];
        if (!st) continue;
        const noteChanged = st.founderNote.trim() !== (f.founder_note || "").trim();
        if (st.decision === "rejected" || lSt?.decision === "rejected") {
          rejected += 1;
        } else if (
          st.decision === "edited" ||
          st.editedTitle !== f.title ||
          st.editedSummary !== f.summary ||
          noteChanged ||
          st.founderNote.trim() !== "" ||
          (lSt && lSt.editedOutreachDraft !== findOriginalLead(payload, f.id)?.outreach_draft)
        ) {
          edited += 1;
        } else {
          approved += 1;
        }
      }
    }
    return {
      approved,
      edited,
      rejected,
      hasChanges: edited > 0 || rejected > 0,
    };
  }, [payload, findingEdits, leadEdits]);

  const leadMap = useMemo(() => {
    const map = new Map<string, LeadRecord>();
    (payload?.agent_results.leads?.leads || []).forEach((lead) => map.set(lead.id, lead));
    return map;
  }, [payload]);

  const investorMap = useMemo(() => {
    const map = new Map<string, InvestorRecord>();
    (payload?.agent_results.investor?.investors || []).forEach((inv) => map.set(inv.id, inv));
    return map;
  }, [payload]);

  function updateFinding(id: string, patch: Partial<ItemEditState>) {
    setFindingEdits((prev) => ({
      ...prev,
      [id]: { ...prev[id], ...patch },
    }));
    if (patch.decision && leadEdits[id]) {
      setLeadEdits((prev) => ({
        ...prev,
        [id]: { ...prev[id], decision: patch.decision! },
      }));
    }
    if (patch.founderNote !== undefined && leadEdits[id]) {
      setLeadEdits((prev) => ({
        ...prev,
        [id]: { ...prev[id], founderNote: patch.founderNote! },
      }));
    }
  }

  function updateLeadDraft(id: string, draft: string) {
    setLeadEdits((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        decision: prev[id]?.decision === "rejected" ? "rejected" : "edited",
        editedOutreachDraft: draft,
      },
    }));
  }

  function toggleRevisionTarget(target: AgentType) {
    setRevisionTargets((prev) =>
      prev.includes(target) ? prev.filter((item) => item !== target) : [...prev, target],
    );
  }

  async function handleDecision(action: ReviewDecisionRequest["action"]) {
    if (!payload) return;
    setError(null);
    setNotice(null);

    for (const [findingId, st] of Object.entries(findingEdits)) {
      const original = findOriginalFinding(payload, findingId);
      if (!original || st.decision === "rejected") continue;
      const trimmedTitle = st.editedTitle.trim();
      const trimmedSummary = st.editedSummary.trim();
      if (st.editedTitle !== original.title && trimmedTitle.length < 3) {
        setError(`Edited title for "${original.title}" must be at least 3 characters.`);
        return;
      }
      if (st.editedSummary !== original.summary && trimmedSummary.length < 10) {
        setError(`Edited summary for "${original.title}" must be at least 10 characters.`);
        return;
      }
    }

    setSubmittingAction(action);
    setPendingConfirm(null);

    const requestBody: ReviewDecisionRequest = {
      action,
      founder_notes: founderNotes,
      revision_targets: action === "request_revision" ? revisionTargets : [],
      finding_edits: Object.entries(findingEdits).map(([finding_id, st]) => {
        const original = findOriginalFinding(payload, finding_id);
        const changedText =
          original && (st.editedTitle !== original.title || st.editedSummary !== original.summary);
        const changedNote =
          original && st.founderNote.trim() !== (original.founder_note || "").trim();
        return {
          finding_id,
          decision:
            st.decision === "rejected"
              ? "rejected"
              : changedText || changedNote
                ? "edited"
                : st.decision,
          edited_title: changedText ? st.editedTitle : undefined,
          edited_summary: changedText ? st.editedSummary : undefined,
          founder_note: st.founderNote,
        };
      }),
      lead_edits: Object.entries(leadEdits).map(([lead_id, st]) => {
        const originalLead = leadMap.get(lead_id);
        const fDecision = findingEdits[lead_id]?.decision;
        const resolvedNote = st.founderNote ?? findingEdits[lead_id]?.founderNote ?? "";
        const changedNote =
          originalLead && resolvedNote.trim() !== (originalLead.founder_note || "").trim();
        const resolvedDecision =
          fDecision === "rejected" || st.decision === "rejected"
            ? "rejected"
            : (originalLead && st.editedOutreachDraft !== originalLead.outreach_draft) || changedNote
              ? "edited"
              : st.decision;
        return {
          lead_id,
          decision: resolvedDecision,
          edited_outreach_draft: st.editedOutreachDraft,
          founder_note: resolvedNote,
        };
      }),
      investor_edits: (payload.agent_results.investor?.investors || []).map((inv) => {
        const fState = findingEdits[inv.id];
        const note = fState?.founderNote ?? "";
        const changedNote = note.trim() !== (inv.founder_note || "").trim();
        return {
          investor_id: inv.id,
          decision:
            fState?.decision === "rejected"
              ? "rejected"
              : changedNote
                ? "edited"
                : fState?.decision || "approved",
          founder_note: note,
        };
      }),
    };

    try {
      const updated = await foundrApi.submitReview(researchId, requestBody);
      if (updated.status === "completed" && updated.report_id) {
        router.push(`/reports/${updated.report_id}`);
        return;
      }
      if (updated.status === "rejected") {
        router.push(`/research/${researchId}`);
        return;
      }
      if (updated.status === "awaiting_human_review") {
        setNotice("Targeted revision finished and updated findings are ready for review.");
        await reloadReview();
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        router.push(`/research/${researchId}`);
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(`${err.code}: ${err.message}`);
      } else {
        setError(err instanceof Error ? err.message : "Failed to submit human review decision.");
      }
    } finally {
      setSubmittingAction(null);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 space-y-4">
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          Loading research findings for review…
        </div>
        <div className="grid gap-4 sm:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-20 rounded-lg border border-border bg-card animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error && !payload) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 space-y-4">
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Unable to load review checkpoint</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
        <Button asChild variant="outline" size="sm">
          <Link href={`/research/${researchId}`}>Back to Research Progress</Link>
        </Button>
      </div>
    );
  }

  if (!payload) return null;

  const canSubmit = payload.status === "awaiting_human_review";

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-6">
      {payload.is_demo_fixture && (
        <Alert className="border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/30 dark:text-amber-200">
          <FlaskConical className="h-4 w-4 text-amber-700 dark:text-amber-400" />
          <AlertTitle>Static sample preview</AlertTitle>
          <AlertDescription className="text-xs">
            You are reviewing labeled sample findings. Live web search and AI keys were not used.
          </AlertDescription>
        </Alert>
      )}

      {/* Clean Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between border-b border-border pb-5">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Link
              href={`/research/${researchId}`}
              className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to progress
            </Link>
            <ChevronRight className="h-3 w-3 opacity-60" />
            <span>Founder Review</span>
          </div>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground truncate">
            {payload.venture_name}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground max-w-2xl">
            Verify sources, edit summaries or draft emails, and exclude weak claims. Your final
            strategy report is generated only from the evidence you approve.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <RunStatusBadge status={payload.status} />
        </div>
      </div>

      {notice && (
        <Alert className="border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-800/70 dark:bg-emerald-950/30 dark:text-emerald-200">
          <ShieldCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
          <AlertTitle>Revision completed</AlertTitle>
          <AlertDescription className="text-xs">{notice}</AlertDescription>
        </Alert>
      )}

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Unable to save review decision</AlertTitle>
          <AlertDescription className="text-xs">{error}</AlertDescription>
        </Alert>
      )}

      {!canSubmit && (
        <Alert className="border-border bg-muted/60 text-foreground">
          <AlertTitle className="text-sm font-medium">
            Review already completed ({payload.status.replace(/_/g, " ")})
          </AlertTitle>
          <AlertDescription className="text-xs text-muted-foreground">
            This checkpoint is read-only because a decision was already recorded. View the progress
            workspace or generated strategy report.
          </AlertDescription>
        </Alert>
      )}

      {/* Evidence Audit Overview */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2 border-border">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2 text-foreground">
              <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              Evidence Verification Summary ({payload.stats.total_findings} findings)
            </CardTitle>
            <CardDescription className="text-xs">
              Uncertain or unverified claims are highlighted below. Exclude or edit items lacking
              clear public evidence before generating your report.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pt-2">
            <div className="rounded-md border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20 p-3">
              <div className="text-muted-foreground">Verified</div>
              <div className="mt-1 text-lg font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                {payload.stats.verified_count}
              </div>
            </div>
            <div className="rounded-md border border-amber-200 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/25 p-3">
              <div className="text-muted-foreground">Partially Verified</div>
              <div className="mt-1 text-lg font-mono font-semibold text-amber-700 dark:text-amber-400">
                {payload.stats.partially_verified_count}
              </div>
            </div>
            <div className="rounded-md border border-rose-200 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/20 p-3">
              <div className="text-muted-foreground">Unverified</div>
              <div className="mt-1 text-lg font-mono font-semibold text-rose-700 dark:text-rose-400">
                {payload.stats.unverified_count}
              </div>
            </div>
            <div className="rounded-md border border-border bg-muted/40 p-3">
              <div className="text-muted-foreground">Leads / Investors</div>
              <div className="mt-1 text-lg font-mono font-semibold text-foreground">
                {payload.stats.total_leads} / {payload.stats.total_investors}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border">
          <CardHeader className="pb-1">
            <CardTitle className="text-sm font-medium">Evidence Quality</CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <EvidenceBreakdownChart
              verified={payload.stats.verified_count}
              partiallyVerified={payload.stats.partially_verified_count}
              unverified={payload.stats.unverified_count}
            />
          </CardContent>
        </Card>
      </div>

      {/* Previous review audit trail */}
      {payload.previous_reviews.length > 0 && (
        <Card className="border-border">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <History className="h-4 w-4 text-muted-foreground" />
              Review Audit Trail ({payload.previous_reviews.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {payload.previous_reviews.map((rev) => (
              <div
                key={rev.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/40 px-3 py-2"
              >
                <div>
                  <span className="font-mono font-semibold text-foreground uppercase">
                    {rev.action.replace(/_/g, " ")}
                  </span>
                  {rev.revision_targets.length > 0 && (
                    <span className="ml-2 text-muted-foreground">
                      (Re-ran:{" "}
                      {rev.revision_targets
                        .map((k) => AGENT_TABS.find((t) => t.key === k)?.label || k)
                        .join(", ")}
                      )
                    </span>
                  )}
                  {rev.founder_notes && (
                    <p className="mt-0.5 text-muted-foreground">Note: {rev.founder_notes}</p>
                  )}
                </div>
                <span className="font-mono text-[11px] text-muted-foreground">
                  {new Date(rev.decided_at).toLocaleString()}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Tabbed Findings with Founder Decision Controls */}
      <Tabs defaultValue="market" className="w-full">
        <TabsList className="grid w-full grid-cols-2 sm:grid-cols-4 h-auto group-data-horizontal/tabs:h-auto p-1 gap-1 bg-muted/70">
          {AGENT_TABS.map((tab) => {
            const agent = payload.agent_results[tab.key];
            const count = agent?.findings?.length || 0;
            const unverified =
              agent?.findings?.filter((f) => f.evidence_status === "unverified").length || 0;
            return (
              <TabsTrigger key={tab.key} value={tab.key} className="text-xs sm:text-sm py-2 gap-1.5">
                <span>
                  {tab.shortLabel} ({count})
                </span>
                {unverified > 0 && (
                  <span
                    title={`${unverified} unverified item(s)`}
                    className="rounded px-1.5 py-0.5 font-mono text-[10px] bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                  >
                    {unverified}!
                  </span>
                )}
              </TabsTrigger>
            );
          })}
        </TabsList>

        {AGENT_TABS.map((tab) => {
          const agent = payload.agent_results[tab.key];
          if (!agent) return null;

          return (
            <TabsContent key={tab.key} value={tab.key} className="space-y-4 mt-4">
              <Card className="border-border">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base font-medium">{tab.label} Summary</CardTitle>
                  <CardDescription className="text-sm leading-relaxed text-foreground/85">
                    {agent.summary}
                  </CardDescription>
                </CardHeader>
                {agent.unknowns.length > 0 && (
                  <CardContent className="pt-0">
                    <div className="rounded-md border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/25 p-3 text-xs text-amber-950 dark:text-amber-200">
                      <span className="font-semibold">Missing Information & Unknowns:</span>
                      <ul className="mt-1 list-disc pl-4 space-y-0.5">
                        {agent.unknowns.map((u, idx) => (
                          <li key={idx}>{u}</li>
                        ))}
                      </ul>
                    </div>
                  </CardContent>
                )}
              </Card>

              {/* Competitor Comparison Table */}
              {tab.key === "competitor" && agent.findings.length > 0 && (
                <Card className="border-border">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium">
                      Competitor Comparison Overview
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="overflow-x-auto">
                    <table className="w-full min-w-[540px] text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-border text-muted-foreground">
                          <th className="py-2 pr-3 font-medium">Competitor</th>
                          <th className="py-2 pr-3 font-medium">Documented Pricing</th>
                          <th className="py-2 pr-3 font-medium">Differentiation</th>
                          <th className="py-2 font-medium">Evidence</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border text-foreground">
                        {agent.findings.map((f) => {
                          const rejected = findingEdits[f.id]?.decision === "rejected";
                          return (
                            <tr key={f.id} className={rejected ? "opacity-50 line-through" : ""}>
                              <td className="py-2.5 pr-3 font-medium">
                                {findingEdits[f.id]?.editedTitle || f.title}
                              </td>
                              <td className="py-2.5 pr-3 text-muted-foreground">
                                {f.metadata?.pricing || "Not publicly documented"}
                              </td>
                              <td className="py-2.5 pr-3 text-muted-foreground">
                                {f.metadata?.differentiation || "See details below"}
                              </td>
                              <td className="py-2.5">
                                <EvidenceBadge status={f.evidence_status} />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </CardContent>
                </Card>
              )}

              {agent.findings.length === 0 && (
                <Card className="border-border">
                  <CardContent className="py-8 text-center text-sm text-muted-foreground">
                    No {tab.shortLabel.toLowerCase()} records were extracted from retrieved public
                    web sources. You can request a targeted revision below.
                  </CardContent>
                </Card>
              )}

              {agent.findings.map((finding) => {
                const edit = findingEdits[finding.id];
                const isRejected = edit?.decision === "rejected";
                const isEdited = edit?.decision === "edited";
                const linkedLead = tab.key === "leads" ? leadMap.get(finding.id) : undefined;
                const linkedInvestor =
                  tab.key === "investor" ? investorMap.get(finding.id) : undefined;
                const lEdit = linkedLead ? leadEdits[linkedLead.id] : undefined;
                const noteExpanded = Boolean(openNotes[finding.id] || edit?.founderNote);

                return (
                  <Card
                    key={finding.id}
                    className={
                      isRejected
                        ? "border-border bg-muted/50 opacity-70"
                        : finding.evidence_status === "unverified"
                          ? "border-rose-300/90 dark:border-rose-900/70 bg-rose-50/25 dark:bg-rose-950/15"
                          : finding.evidence_status === "partially_verified"
                            ? "border-amber-300/70 dark:border-amber-900/50"
                            : "border-border"
                    }
                  >
                    <CardHeader className="pb-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <EvidenceBadge status={finding.evidence_status} />
                          <span className="font-mono text-xs text-muted-foreground">
                            {Math.round(finding.confidence_score * 100)}% confidence
                          </span>
                          {isRejected ? (
                            <Badge
                              variant="outline"
                              className="border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 bg-background text-[11px]"
                            >
                              Rejected · Excluded
                            </Badge>
                          ) : isEdited ? (
                            <Badge
                              variant="outline"
                              className="border-primary/40 text-primary bg-accent/60 text-[11px]"
                            >
                              Edited
                            </Badge>
                          ) : null}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant={edit?.decision === "approved" ? "default" : "outline"}
                            className={
                              edit?.decision === "approved"
                                ? "bg-emerald-700 hover:bg-emerald-600 text-white h-8 text-xs"
                                : "h-8 text-xs"
                            }
                            onClick={() => updateFinding(finding.id, { decision: "approved" })}
                            disabled={!canSubmit || submitting}
                          >
                            <Check className="h-3.5 w-3.5 mr-1" />
                            Approve
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant={isEdited ? "default" : "outline"}
                            className="h-8 text-xs"
                            onClick={() => updateFinding(finding.id, { decision: "edited" })}
                            disabled={!canSubmit || submitting}
                          >
                            <Edit3 className="h-3.5 w-3.5 mr-1" />
                            Edit
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant={isRejected ? "destructive" : "outline"}
                            className="h-8 text-xs"
                            onClick={() => updateFinding(finding.id, { decision: "rejected" })}
                            disabled={!canSubmit || submitting}
                          >
                            <X className="h-3.5 w-3.5 mr-1" />
                            Reject
                          </Button>
                        </div>
                      </div>
                    </CardHeader>

                    <CardContent className="space-y-3">
                      {isEdited ? (
                        <div className="space-y-3 rounded-md border border-primary/25 bg-accent/40 p-3.5">
                          <label className="text-xs font-medium text-foreground block">
                            Finding Title (3–240 chars)
                            <Input
                              className="mt-1.5 bg-background"
                              minLength={3}
                              maxLength={240}
                              value={edit.editedTitle}
                              disabled={!canSubmit || submitting}
                              onChange={(e) =>
                                updateFinding(finding.id, { editedTitle: e.target.value })
                              }
                            />
                          </label>
                          <label className="text-xs font-medium text-foreground block">
                            Summary Explanation (10–
                            {linkedLead ? 400 : linkedInvestor ? 1200 : 2500} chars)
                            <Textarea
                              className="mt-1.5 bg-background"
                              rows={3}
                              minLength={10}
                              maxLength={linkedLead ? 400 : linkedInvestor ? 1200 : 2500}
                              value={edit.editedSummary}
                              disabled={!canSubmit || submitting}
                              onChange={(e) =>
                                updateFinding(finding.id, { editedSummary: e.target.value })
                              }
                            />
                          </label>
                        </div>
                      ) : (
                        <>
                          <h3
                            className={`text-sm font-semibold text-foreground ${
                              isRejected ? "line-through text-muted-foreground" : ""
                            }`}
                          >
                            {edit?.editedTitle || finding.title}
                          </h3>
                          <p className="text-sm text-foreground/85 leading-relaxed">
                            {edit?.editedSummary || finding.summary}
                          </p>
                        </>
                      )}

                      {linkedInvestor && (
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          {linkedInvestor.stage_focus.map((st) => (
                            <Badge key={st} variant="outline" className="bg-background text-[11px]">
                              {st}
                            </Badge>
                          ))}
                          {linkedInvestor.sector_focus.map((sec) => (
                            <Badge
                              key={sec}
                              variant="outline"
                              className="bg-accent text-accent-foreground border-primary/20 text-[11px]"
                            >
                              {sec}
                            </Badge>
                          ))}
                          {linkedInvestor.geography_focus.map((geo) => (
                            <Badge key={geo} variant="outline" className="bg-muted/60 text-[11px]">
                              {geo}
                            </Badge>
                          ))}
                          {linkedInvestor.public_website && (
                            <a
                              href={linkedInvestor.public_website}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-primary hover:underline font-mono ml-1"
                            >
                              <ExternalLink className="h-3 w-3" />
                              Website
                            </a>
                          )}
                        </div>
                      )}

                      {linkedLead && (
                        <div className="space-y-3 rounded-md border border-border bg-muted/40 p-3.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-foreground">
                              Qualification Score: {linkedLead.qualification_score}/100
                            </span>
                            {linkedLead.public_website && (
                              <a
                                href={linkedLead.public_website}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-primary hover:underline font-mono"
                              >
                                <ExternalLink className="h-3 w-3" />
                                {linkedLead.public_website}
                              </a>
                            )}
                          </div>
                          {linkedLead.qualification_breakdown.length > 0 && (
                            <ul className="space-y-1.5 text-xs">
                              {linkedLead.qualification_breakdown.map((crit, idx) => (
                                <li
                                  key={idx}
                                  className="flex justify-between gap-3 text-foreground/85"
                                >
                                  <span>
                                    <span className="font-medium text-foreground">
                                      {crit.criterion}
                                    </span>{" "}
                                    <span className="text-muted-foreground">— {crit.rationale}</span>
                                  </span>
                                  <span className="font-mono font-semibold shrink-0 text-foreground">
                                    {crit.score}/{crit.max_score}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}
                          <div className="space-y-1.5">
                            <label className="text-xs font-medium text-foreground block">
                              Outreach Draft (Editable — Never sent automatically)
                            </label>
                            <Textarea
                              rows={3}
                              className="bg-background text-xs"
                              disabled={!canSubmit || submitting || isRejected}
                              value={lEdit?.editedOutreachDraft ?? linkedLead.outreach_draft}
                              onChange={(e) => updateLeadDraft(linkedLead.id, e.target.value)}
                            />
                          </div>
                        </div>
                      )}

                      {finding.assumptions.length > 0 && (
                        <div className="rounded-md border border-amber-200 dark:border-amber-900/50 bg-amber-50/50 dark:bg-amber-950/20 px-3 py-2 text-xs text-amber-950 dark:text-amber-200">
                          <span className="font-semibold">Assumptions & Gaps:</span>{" "}
                          {finding.assumptions.join(" · ")}
                        </div>
                      )}

                      <SourceLinks sources={finding.sources} />

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        {finding.rationale && !linkedLead ? (
                          <details className="text-xs text-muted-foreground flex-1 min-w-[200px]">
                            <summary className="cursor-pointer font-medium hover:text-foreground select-none">
                              Why this finding matters (AI rationale)
                            </summary>
                            <p className="mt-1.5 rounded-md border border-border bg-muted/40 px-3 py-2 leading-relaxed">
                              {finding.rationale}
                            </p>
                          </details>
                        ) : (
                          <div />
                        )}

                        {!noteExpanded && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 text-xs text-muted-foreground hover:text-foreground"
                            disabled={!canSubmit || submitting}
                            onClick={() =>
                              setOpenNotes((prev) => ({ ...prev, [finding.id]: true }))
                            }
                          >
                            <MessageSquarePlus className="h-3.5 w-3.5 mr-1" />
                            Add founder note
                          </Button>
                        )}
                      </div>

                      {noteExpanded && (
                        <div>
                          <label className="text-xs font-medium text-muted-foreground block">
                            Founder Note (carried into final report)
                            <Input
                              className="mt-1 text-xs bg-background"
                              placeholder="Add context, caveats, or priority instructions…"
                              value={edit?.founderNote || ""}
                              disabled={!canSubmit || submitting}
                              onChange={(e) =>
                                updateFinding(finding.id, { founderNote: e.target.value })
                              }
                            />
                          </label>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </TabsContent>
          );
        })}
      </Tabs>

      {/* Final Founder Decision Console */}
      <Card className="border-border bg-card">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-primary" />
                Final Review Decision
              </CardTitle>
              <CardDescription className="text-xs mt-1">
                {editSummary.approved} approved · {editSummary.edited} edited · {editSummary.rejected}{" "}
                rejected. Generating a strategy report excludes rejected findings.
              </CardDescription>
            </div>
            {editSummary.hasChanges && (
              <Badge variant="outline" className="border-primary/30 bg-accent text-accent-foreground font-mono text-xs">
                {editSummary.edited} edited · {editSummary.rejected} excluded
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {submittingAction && (
            <Alert className="border-primary/30 bg-accent/60 text-foreground">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              <AlertTitle className="text-xs font-semibold">
                {submittingAction === "request_revision"
                  ? "Re-running selected research areas…"
                  : submittingAction === "reject"
                    ? "Recording rejection decision…"
                    : "Generating approved strategy report…"}
              </AlertTitle>
              <AlertDescription className="text-xs text-muted-foreground">
                Please keep this tab open until processing finishes.
              </AlertDescription>
            </Alert>
          )}

          <div className="space-y-1.5">
            <label htmlFor="founder-notes" className="text-xs font-medium text-foreground">
              Overall Strategic Notes (Optional)
            </label>
            <Textarea
              id="founder-notes"
              rows={3}
              className="bg-background"
              disabled={!canSubmit || submitting}
              value={founderNotes}
              onChange={(e) => setFounderNotes(e.target.value)}
              placeholder="Add strategic constraints, target positioning edits, or feedback for targeted revision…"
            />
          </div>

          <div className="rounded-md border border-border bg-muted/40 p-3.5 space-y-2.5">
            <p className="text-xs font-medium text-foreground">
              Select research areas if requesting a targeted revision:
            </p>
            <div className="flex flex-wrap gap-4">
              {AGENT_TABS.map((t) => (
                <label
                  key={t.key}
                  className="inline-flex items-center gap-2 text-xs text-foreground cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={revisionTargets.includes(t.key)}
                    disabled={!canSubmit || submitting}
                    onChange={() => toggleRevisionTarget(t.key)}
                    className="h-4 w-4 rounded border-border accent-primary"
                  />
                  {t.label}
                </label>
              ))}
            </div>
          </div>

          {/* Inline confirmation banner for irreversible / workflow-changing actions */}
          {pendingConfirm === "reject" && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-3">
              <p className="text-xs text-rose-900 dark:text-rose-200 font-medium">
                Rejecting permanently stops this research run without generating a strategy report.
              </p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  disabled={!canSubmit || submitting}
                  onClick={() => handleDecision("reject")}
                >
                  Confirm Rejection
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={submitting}
                  onClick={() => setPendingConfirm(null)}
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}

          {pendingConfirm === "request_revision" && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3">
              <p className="text-xs text-amber-950 dark:text-amber-200 font-medium">
                Re-run{" "}
                {revisionTargets
                  .map((k) => AGENT_TABS.find((t) => t.key === k)?.label || k)
                  .join(", ")}{" "}
                now? Previous findings for selected areas will be refreshed.
              </p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={!canSubmit || submitting || revisionTargets.length === 0}
                  onClick={() => handleDecision("request_revision")}
                >
                  Confirm Revision
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={submitting}
                  onClick={() => setPendingConfirm(null)}
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                className="text-rose-600 hover:text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-900/70"
                disabled={!canSubmit || submitting || pendingConfirm === "reject"}
                onClick={() => setPendingConfirm("reject")}
              >
                <X className="h-4 w-4 mr-1.5" />
                Reject Research
              </Button>

              <Button
                type="button"
                variant="outline"
                disabled={
                  !canSubmit ||
                  submitting ||
                  revisionTargets.length === 0 ||
                  pendingConfirm === "request_revision"
                }
                onClick={() => setPendingConfirm("request_revision")}
              >
                {submittingAction === "request_revision" ? (
                  <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                ) : (
                  <RotateCcw className="h-4 w-4 mr-1.5" />
                )}
                Request Revision
              </Button>
            </div>

            <div>
              {editSummary.hasChanges ? (
                <Button
                  type="button"
                  disabled={!canSubmit || submitting}
                  onClick={() => handleDecision("edit_and_approve")}
                >
                  {submittingAction === "edit_and_approve" ? (
                    <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                  ) : (
                    <Edit3 className="h-4 w-4 mr-1.5" />
                  )}
                  Edit &amp; Approve Report
                </Button>
              ) : (
                <Button
                  type="button"
                  className="bg-emerald-700 hover:bg-emerald-600 text-white"
                  disabled={!canSubmit || submitting}
                  onClick={() => handleDecision("approve")}
                >
                  {submittingAction === "approve" ? (
                    <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                  ) : (
                    <ShieldCheck className="h-4 w-4 mr-1.5" />
                  )}
                  Approve &amp; Generate Report
                </Button>
              )}
            </div>
          </div>

          {/* Collapsible Technical Checkpoint Details */}
          <details className="text-xs text-muted-foreground pt-1">
            <summary className="cursor-pointer font-medium hover:text-foreground select-none">
              Technical checkpoint details
            </summary>
            <div className="mt-2 rounded-md border border-border bg-muted/40 p-3 font-mono space-y-1">
              <div>Thread ID: {payload.thread_id}</div>
              <div>Research Run: {payload.research_run_id}</div>
              <div>Gate Prompt: {payload.interrupt_prompt}</div>
            </div>
          </details>
        </CardContent>
      </Card>
    </div>
  );
}

function findOriginalFinding(payload: ReviewPayloadResponse, id: string): ResearchFinding | undefined {
  for (const agent of Object.values(payload.agent_results)) {
    const found = agent.findings.find((f) => f.id === id);
    if (found) return found;
  }
  return undefined;
}

function findOriginalLead(payload: ReviewPayloadResponse, id: string): LeadRecord | undefined {
  return payload.agent_results.leads?.leads.find((lead) => lead.id === id);
}
