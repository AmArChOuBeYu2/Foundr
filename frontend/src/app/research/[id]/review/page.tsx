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
  Filter,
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

type ScrutinyFilter = "all" | "uncertain" | "modified";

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
  const [scrutinyFilter, setScrutinyFilter] = useState<ScrutinyFilter>("all");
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
    if (!payload) {
      return { approved: 0, edited: 0, rejected: 0, unverifiedApproved: 0, hasChanges: false };
    }
    let approved = 0;
    let edited = 0;
    let rejected = 0;
    let unverifiedApproved = 0;

    for (const agent of Object.values(payload.agent_results)) {
      for (const f of agent.findings) {
        const st = findingEdits[f.id];
        const lSt = leadEdits[f.id];
        if (!st) continue;
        const noteChanged = st.founderNote.trim() !== (f.founder_note || "").trim();
        if (st.decision === "rejected" || lSt?.decision === "rejected") {
          rejected += 1;
        } else {
          if (f.evidence_status === "unverified") {
            unverifiedApproved += 1;
          }
          if (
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
    }
    return {
      approved,
      edited,
      rejected,
      unverifiedApproved,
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
      <div className="mx-auto max-w-6xl space-y-4 py-4">
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          Loading evidence workspace for founder review…
        </div>
        <div className="grid gap-4 sm:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="cosmic-card h-24 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error && !payload) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 py-4">
        <Alert variant="destructive" className="rounded-2xl">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Unable to load review checkpoint</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
        <Button asChild variant="outline" size="sm" className="rounded-xl">
          <Link href={`/research/${researchId}`}>Back to Research Progress</Link>
        </Button>
      </div>
    );
  }

  if (!payload) return null;

  const canSubmit = payload.status === "awaiting_human_review";

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {payload.is_demo_fixture && (
        <Alert className="rounded-2xl border-amber-400/40 bg-amber-500/10 text-amber-950 dark:text-amber-200">
          <FlaskConical className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          <AlertTitle>Static sample preview</AlertTitle>
          <AlertDescription className="text-xs">
            You are reviewing labeled sample findings. Live web search and AI keys were not used.
          </AlertDescription>
        </Alert>
      )}

      {/* Workspace Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-border/70 pb-5">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Link
              href={`/research/${researchId}`}
              className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to pipeline
            </Link>
            <ChevronRight className="h-3 w-3 opacity-60" />
            <span className="font-mono text-primary">Founder Review Gate</span>
          </div>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-foreground truncate">
            {payload.venture_name}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground max-w-2xl">
            Audit claims against source links, refine messaging or summaries, and exclude
            unverified hypotheses before strategy synthesis runs.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <RunStatusBadge status={payload.status} />
        </div>
      </div>

      {notice && (
        <Alert className="rounded-2xl border-emerald-400/40 bg-emerald-500/10 text-emerald-950 dark:text-emerald-200">
          <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-lime-400" />
          <AlertTitle>Revision completed</AlertTitle>
          <AlertDescription className="text-xs">{notice}</AlertDescription>
        </Alert>
      )}

      {error && (
        <Alert variant="destructive" className="rounded-2xl">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Unable to save review decision</AlertTitle>
          <AlertDescription className="text-xs">{error}</AlertDescription>
        </Alert>
      )}

      {!canSubmit && (
        <Alert className="rounded-2xl border-border bg-secondary/60 text-foreground">
          <AlertTitle className="text-sm font-medium">
            Review checkpoint resolved ({payload.status.replace(/_/g, " ")})
          </AlertTitle>
          <AlertDescription className="text-xs text-muted-foreground">
            This review is read-only because a decision has already been recorded. View the
            pipeline status or approved report.
          </AlertDescription>
        </Alert>
      )}

      {/* Cosmic Evidence Telemetry Strip */}
      <div className="grid gap-4 lg:grid-cols-12 items-stretch">
        <div className="cosmic-card lg:col-span-8 overflow-hidden flex flex-col justify-between">
          <div className="px-5 py-3.5 border-b border-border/70 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-foreground flex items-center gap-2">
              <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
              Evidence Verification Ledger
            </span>
            <span className="rounded-full border border-border bg-secondary/70 px-2.5 py-0.5 font-mono text-[11px] text-muted-foreground">
              {payload.stats.total_findings} total claims
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-border/70 flex-1">
            <div className="p-4 sm:p-5">
              <div className="text-xs text-muted-foreground">Verified</div>
              <div className="mt-1.5 text-2xl font-mono font-bold text-emerald-600 dark:text-lime-400">
                {payload.stats.verified_count}
              </div>
              <div className="mt-0.5 text-[11px] text-muted-foreground">2+ retrieved URLs</div>
            </div>
            <div className="p-4 sm:p-5">
              <div className="text-xs text-muted-foreground">Partially Verified</div>
              <div className="mt-1.5 text-2xl font-mono font-bold text-amber-600 dark:text-amber-400">
                {payload.stats.partially_verified_count}
              </div>
              <div className="mt-0.5 text-[11px] text-muted-foreground">Single source / caveats</div>
            </div>
            <div className="p-4 sm:p-5">
              <div className="text-xs text-muted-foreground">Unverified</div>
              <div className="mt-1.5 text-2xl font-mono font-bold text-rose-600 dark:text-rose-400">
                {payload.stats.unverified_count}
              </div>
              <div className="mt-0.5 text-[11px] text-muted-foreground">No linked source URL</div>
            </div>
            <div className="p-4 sm:p-5">
              <div className="text-xs text-muted-foreground">Leads / Investors</div>
              <div className="mt-1.5 text-2xl font-mono font-bold text-foreground">
                {payload.stats.total_leads} / {payload.stats.total_investors}
              </div>
              <div className="mt-0.5 text-[11px] text-muted-foreground">Candidate entities</div>
            </div>
          </div>
        </div>

        <div className="cosmic-card lg:col-span-4 p-4 sm:p-5">
          <div className="text-xs font-semibold text-foreground mb-1">
            Source Verification Breakdown
          </div>
          <EvidenceBreakdownChart
            verified={payload.stats.verified_count}
            partiallyVerified={payload.stats.partially_verified_count}
            unverified={payload.stats.unverified_count}
          />
        </div>
      </div>

      {/* Main Split Workspace: Left Triage Stream + Right Sticky Cosmic Decision Console */}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_350px] items-start">
        <div className="min-w-0 space-y-5">
          {/* Scrutiny Filter Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter evidence">
              <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground mr-1">
                <Filter className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                Show:
              </span>
              {[
                { key: "all", label: "All Claims" },
                { key: "uncertain", label: "Uncertain Only" },
                { key: "modified", label: "Edited or Rejected" },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setScrutinyFilter(opt.key as ScrutinyFilter)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition-all ${
                    scrutinyFilter === opt.key
                      ? "cosmic-btn-primary"
                      : "border-border bg-secondary/70 text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <Tabs defaultValue="market" className="w-full">
            <TabsList className="grid w-full grid-cols-2 sm:grid-cols-4 h-auto group-data-horizontal/tabs:h-auto rounded-2xl border border-border/80 bg-secondary/75 p-1.5 gap-1">
              {AGENT_TABS.map((tab) => {
                const agent = payload.agent_results[tab.key];
                const count = agent?.findings?.length || 0;
                const unverified =
                  agent?.findings?.filter((f) => f.evidence_status === "unverified").length || 0;
                return (
                  <TabsTrigger
                    key={tab.key}
                    value={tab.key}
                    className="rounded-xl text-xs sm:text-sm py-2 gap-1.5 data-active:bg-gradient-to-br data-active:from-violet-600 data-active:to-purple-700 data-active:text-white data-active:shadow-[0_0_16px_rgba(139,92,246,0.35)]"
                  >
                    <span>
                      {tab.shortLabel} ({count})
                    </span>
                    {unverified > 0 && (
                      <span
                        title={`${unverified} unverified item(s)`}
                        className="rounded-full px-1.5 py-0.5 font-mono text-[10px] bg-rose-500/20 text-rose-700 dark:text-rose-200"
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

              const visibleFindings = agent.findings.filter((f) => {
                const st = findingEdits[f.id];
                if (scrutinyFilter === "uncertain") {
                  return f.evidence_status !== "verified";
                }
                if (scrutinyFilter === "modified") {
                  return (
                    st?.decision === "edited" ||
                    st?.decision === "rejected" ||
                    Boolean(st?.founderNote.trim())
                  );
                }
                return true;
              });

              return (
                <TabsContent key={tab.key} value={tab.key} className="space-y-4 mt-4">
                  {/* Track Summary & Unknowns */}
                  <div className="cosmic-card p-5 space-y-3">
                    <div className="text-sm font-semibold text-foreground">{tab.label} Summary</div>
                    <p className="text-sm leading-relaxed text-foreground/85">{agent.summary}</p>
                    {agent.unknowns.length > 0 && (
                      <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-3.5 text-xs text-amber-950 dark:text-amber-200">
                        <span className="font-semibold">Explicit Unknowns &amp; Gaps:</span>
                        <ul className="mt-1 list-disc pl-4 space-y-0.5">
                          {agent.unknowns.map((u, idx) => (
                            <li key={idx}>{u}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  {/* Competitor Matrix */}
                  {tab.key === "competitor" && agent.findings.length > 0 && (
                    <div className="cosmic-card overflow-hidden">
                      <div className="border-b border-border/70 px-5 py-3 text-xs font-semibold text-foreground">
                        Competitor Comparison Matrix
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[540px] text-left text-xs border-collapse">
                          <thead>
                            <tr className="border-b border-border/70 bg-secondary/50 text-muted-foreground">
                              <th className="py-2.5 px-4 font-medium">Competitor</th>
                              <th className="py-2.5 px-3 font-medium">Documented Pricing</th>
                              <th className="py-2.5 px-3 font-medium">Differentiation</th>
                              <th className="py-2.5 px-4 font-medium">Evidence</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border/60 text-foreground">
                            {agent.findings.map((f) => {
                              const rejected = findingEdits[f.id]?.decision === "rejected";
                              return (
                                <tr key={f.id} className={rejected ? "opacity-45 line-through" : ""}>
                                  <td className="py-2.5 px-4 font-medium">
                                    {findingEdits[f.id]?.editedTitle || f.title}
                                  </td>
                                  <td className="py-2.5 px-3 text-muted-foreground">
                                    {f.metadata?.pricing || "Not publicly documented"}
                                  </td>
                                  <td className="py-2.5 px-3 text-muted-foreground">
                                    {f.metadata?.differentiation || "See claim details"}
                                  </td>
                                  <td className="py-2.5 px-4">
                                    <EvidenceBadge status={f.evidence_status} />
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {visibleFindings.length === 0 && (
                    <div className="cosmic-card py-8 px-4 text-center text-sm text-muted-foreground">
                      {agent.findings.length === 0
                        ? `No ${tab.shortLabel.toLowerCase()} claims were retrieved from public sources. Request a targeted revision with refined guidance.`
                        : "No findings match the current filter."}
                    </div>
                  )}

                  {visibleFindings.map((finding) => {
                    const edit = findingEdits[finding.id];
                    const isRejected = edit?.decision === "rejected";
                    const isEdited = edit?.decision === "edited";
                    const linkedLead = tab.key === "leads" ? leadMap.get(finding.id) : undefined;
                    const linkedInvestor =
                      tab.key === "investor" ? investorMap.get(finding.id) : undefined;
                    const lEdit = linkedLead ? leadEdits[linkedLead.id] : undefined;
                    const noteExpanded = Boolean(openNotes[finding.id] || edit?.founderNote);

                    return (
                      <article
                        key={finding.id}
                        className={`cosmic-card border-l-[3px] p-4 sm:p-5 space-y-3.5 transition-all ${
                          isRejected
                            ? "border-l-muted-foreground/40 opacity-70"
                            : finding.evidence_status === "unverified"
                              ? "border-l-rose-500"
                              : finding.evidence_status === "partially_verified"
                                ? "border-l-amber-400"
                                : "border-l-emerald-500 dark:border-l-lime-400"
                        }`}
                      >
                        {/* Evidence Header + Triage Actions */}
                        <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-border/60">
                          <div className="flex flex-wrap items-center gap-2">
                            <EvidenceBadge status={finding.evidence_status} />
                            <span className="rounded-full border border-border bg-secondary/70 px-2.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                              {Math.round(finding.confidence_score * 100)}% conf.
                            </span>
                            {isRejected ? (
                              <Badge
                                variant="outline"
                                className="rounded-full border-rose-400/40 text-rose-600 dark:text-rose-300 bg-rose-500/10 text-[11px]"
                              >
                                Rejected · Excluded
                              </Badge>
                            ) : isEdited ? (
                              <Badge
                                variant="outline"
                                className="rounded-full border-primary/40 text-primary bg-primary/10 text-[11px]"
                              >
                                Edited
                              </Badge>
                            ) : null}
                          </div>

                          <div className="inline-flex items-center rounded-xl border border-border bg-secondary/65 p-1 gap-1">
                            <Button
                              type="button"
                              size="sm"
                              variant={edit?.decision === "approved" ? "default" : "ghost"}
                              className={
                                edit?.decision === "approved"
                                  ? "rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white h-7 text-xs px-2.5"
                                  : "rounded-lg h-7 text-xs px-2.5"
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
                              variant={isEdited ? "default" : "ghost"}
                              className="rounded-lg h-7 text-xs px-2.5"
                              onClick={() => updateFinding(finding.id, { decision: "edited" })}
                              disabled={!canSubmit || submitting}
                            >
                              <Edit3 className="h-3.5 w-3.5 mr-1" />
                              Edit
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant={isRejected ? "destructive" : "ghost"}
                              className="rounded-lg h-7 text-xs px-2.5"
                              onClick={() => updateFinding(finding.id, { decision: "rejected" })}
                              disabled={!canSubmit || submitting}
                            >
                              <X className="h-3.5 w-3.5 mr-1" />
                              Reject
                            </Button>
                          </div>
                        </div>

                        {/* Claim & Evidence Summary */}
                        {isEdited ? (
                          <div className="space-y-3 rounded-xl border border-primary/30 bg-primary/8 p-4">
                            <label className="text-xs font-semibold text-foreground block">
                              Claim Title (3–240 chars)
                              <Input
                                className="mt-1.5 rounded-xl bg-background/80"
                                minLength={3}
                                maxLength={240}
                                value={edit.editedTitle}
                                disabled={!canSubmit || submitting}
                                onChange={(e) =>
                                  updateFinding(finding.id, { editedTitle: e.target.value })
                                }
                              />
                            </label>
                            <label className="text-xs font-semibold text-foreground block">
                              Evidence Summary (10–
                              {linkedLead ? 400 : linkedInvestor ? 1200 : 2500} chars)
                              <Textarea
                                className="mt-1.5 rounded-xl bg-background/80"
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
                          <div className="space-y-1.5">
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
                          </div>
                        )}

                        {linkedInvestor && (
                          <div className="flex flex-wrap items-center gap-1.5 text-xs">
                            {linkedInvestor.stage_focus.map((st) => (
                              <Badge key={st} variant="outline" className="rounded-full bg-secondary/70 text-[11px]">
                                {st}
                              </Badge>
                            ))}
                            {linkedInvestor.sector_focus.map((sec) => (
                              <Badge
                                key={sec}
                                variant="outline"
                                className="rounded-full bg-primary/12 text-primary border-primary/25 text-[11px]"
                              >
                                {sec}
                              </Badge>
                            ))}
                            {linkedInvestor.geography_focus.map((geo) => (
                              <Badge key={geo} variant="outline" className="rounded-full bg-secondary/60 text-[11px]">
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
                          <div className="space-y-3 rounded-xl border border-border/80 bg-secondary/40 p-4">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-foreground font-mono">
                                Qualification Fit: {linkedLead.qualification_score}/100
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
                              <ul className="space-y-1.5 text-xs border-t border-border/70 pt-2.5">
                                {linkedLead.qualification_breakdown.map((crit, idx) => (
                                  <li
                                    key={idx}
                                    className="flex justify-between gap-3 text-foreground/85"
                                  >
                                    <span>
                                      <span className="font-medium text-foreground">
                                        {crit.criterion}
                                      </span>{" "}
                                      <span className="text-muted-foreground">
                                        — {crit.rationale}
                                      </span>
                                    </span>
                                    <span className="font-mono font-semibold shrink-0 text-foreground">
                                      {crit.score}/{crit.max_score}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            )}
                            <div className="space-y-1.5 border-t border-border/70 pt-2.5">
                              <label className="text-xs font-semibold text-foreground block">
                                Draft Outreach (Editable · Never Auto-Sent)
                              </label>
                              <Textarea
                                rows={3}
                                className="rounded-xl bg-background/80 text-xs"
                                disabled={!canSubmit || submitting || isRejected}
                                value={lEdit?.editedOutreachDraft ?? linkedLead.outreach_draft}
                                onChange={(e) => updateLeadDraft(linkedLead.id, e.target.value)}
                              />
                            </div>
                          </div>
                        )}

                        {finding.assumptions.length > 0 && (
                          <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-950 dark:text-amber-200">
                            <span className="font-semibold">Assumptions &amp; Missing Info:</span>{" "}
                            {finding.assumptions.join(" · ")}
                          </div>
                        )}

                        <SourceLinks sources={finding.sources} />

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          {finding.rationale && !linkedLead ? (
                            <details className="text-xs text-muted-foreground flex-1 min-w-[200px]">
                              <summary className="cursor-pointer font-medium hover:text-foreground select-none">
                                Evidence rationale
                              </summary>
                              <p className="mt-1.5 rounded-xl border border-border bg-secondary/50 px-3.5 py-2.5 leading-relaxed">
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
                              Founder Note (applied to strategy synthesis)
                              <Input
                                className="mt-1.5 rounded-xl text-xs bg-background/80"
                                placeholder="Add validation context or priority guidance…"
                                value={edit?.founderNote || ""}
                                disabled={!canSubmit || submitting}
                                onChange={(e) =>
                                  updateFinding(finding.id, { founderNote: e.target.value })
                                }
                              />
                            </label>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </TabsContent>
              );
            })}
          </Tabs>

          {/* Audit Trail when revisions exist */}
          {payload.previous_reviews.length > 0 && (
            <section className="cosmic-card overflow-hidden">
              <div className="border-b border-border/70 px-5 py-3 text-xs font-semibold text-foreground flex items-center gap-2">
                <History className="h-3.5 w-3.5 text-primary" />
                Review Audit Trail ({payload.previous_reviews.length})
              </div>
              <div className="divide-y divide-border/60 text-xs">
                {payload.previous_reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-5 py-3"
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
              </div>
            </section>
          )}
        </div>

        {/* Sticky Cosmic Decision Console Rail */}
        <aside className="xl:sticky xl:top-20 space-y-4">
          <section className="cosmic-card overflow-hidden border-primary/30 shadow-[0_18px_48px_-18px_rgba(124,58,237,0.35)]">
            <div className="bg-gradient-to-br from-violet-600/20 via-purple-600/10 to-transparent border-b border-border/70 px-5 py-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-primary" />
                  Final Review Decision
                </h2>
                {editSummary.hasChanges && (
                  <Badge
                    variant="outline"
                    className="rounded-full border-primary/40 bg-primary/15 text-primary font-mono text-[10px]"
                  >
                    Modified
                  </Badge>
                )}
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground font-mono">
                {editSummary.approved} approved · {editSummary.edited} edited ·{" "}
                {editSummary.rejected} rejected
              </p>
            </div>

            <div className="p-5 space-y-4">
              {submittingAction && (
                <Alert className="rounded-xl border-primary/35 bg-primary/10 text-foreground">
                  <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  <AlertTitle className="text-xs font-semibold">
                    {submittingAction === "request_revision"
                      ? "Re-running targeted pipelines…"
                      : submittingAction === "reject"
                        ? "Recording rejection decision…"
                        : "Synthesizing approved strategy report…"}
                  </AlertTitle>
                  <AlertDescription className="text-xs text-muted-foreground">
                    Keep this window open until checkpoint update completes.
                  </AlertDescription>
                </Alert>
              )}

              {editSummary.unverifiedApproved > 0 && canSubmit && (
                <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 text-[11px] text-amber-950 dark:text-amber-200 leading-relaxed">
                  <strong>Heads up:</strong> {editSummary.unverifiedApproved} unverified claim(s)
                  are still marked Approved. Reject or note caveats if unconfirmed.
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="founder-notes" className="text-xs font-semibold text-foreground">
                  Overall Strategic Guidance
                </label>
                <Textarea
                  id="founder-notes"
                  rows={3}
                  className="rounded-xl bg-background/70 text-xs"
                  disabled={!canSubmit || submitting}
                  value={founderNotes}
                  onChange={(e) => setFounderNotes(e.target.value)}
                  placeholder="Constraints, positioning direction, or revision instructions…"
                />
              </div>

              <div className="rounded-xl border border-border/80 bg-secondary/45 p-3.5 space-y-2">
                <p className="text-xs font-semibold text-foreground">
                  Targeted revision tracks:
                </p>
                <div className="grid grid-cols-1 gap-1.5">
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
                        className="h-3.5 w-3.5 rounded border-border accent-primary"
                      />
                      {t.label}
                    </label>
                  ))}
                </div>
              </div>

              {pendingConfirm === "reject" && (
                <div className="rounded-xl border border-rose-400/40 bg-rose-500/10 p-3.5 space-y-2.5">
                  <p className="text-xs text-rose-800 dark:text-rose-200 font-medium leading-relaxed">
                    Rejecting permanently stops this research run without generating a strategy
                    report.
                  </p>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      className="rounded-xl"
                      disabled={!canSubmit || submitting}
                      onClick={() => handleDecision("reject")}
                    >
                      Confirm Rejection
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="rounded-xl"
                      disabled={submitting}
                      onClick={() => setPendingConfirm(null)}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              )}

              {pendingConfirm === "request_revision" && (
                <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3.5 space-y-2.5">
                  <p className="text-xs text-amber-950 dark:text-amber-200 font-medium leading-relaxed">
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
                      className="cosmic-btn-primary rounded-xl"
                      disabled={!canSubmit || submitting || revisionTargets.length === 0}
                      onClick={() => handleDecision("request_revision")}
                    >
                      Confirm Revision
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="rounded-xl"
                      disabled={submitting}
                      onClick={() => setPendingConfirm(null)}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              )}

              {/* Primary & Secondary Action Stack */}
              <div className="space-y-2 pt-2 border-t border-border/70">
                {editSummary.hasChanges ? (
                  <Button
                    type="button"
                    className="cosmic-btn-primary h-10 w-full rounded-xl text-xs font-semibold"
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
                    className="cosmic-btn-primary h-10 w-full rounded-xl text-xs font-semibold"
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

                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-9 rounded-xl text-xs"
                    disabled={
                      !canSubmit ||
                      submitting ||
                      revisionTargets.length === 0 ||
                      pendingConfirm === "request_revision"
                    }
                    onClick={() => setPendingConfirm("request_revision")}
                  >
                    <RotateCcw className="h-3.5 w-3.5 mr-1" />
                    Request Revision
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-9 rounded-xl text-xs text-rose-600 hover:text-rose-700 dark:text-rose-400 border-rose-400/35 hover:bg-rose-500/10"
                    disabled={!canSubmit || submitting || pendingConfirm === "reject"}
                    onClick={() => setPendingConfirm("reject")}
                  >
                    <X className="h-3.5 w-3.5 mr-1" />
                    Reject Research
                  </Button>
                </div>
              </div>

              <details className="text-xs text-muted-foreground pt-2 border-t border-border/70">
                <summary className="cursor-pointer font-medium hover:text-foreground select-none">
                  Technical checkpoint details
                </summary>
                <div className="mt-2 rounded-xl border border-border bg-secondary/50 p-3 font-mono text-[10px] space-y-1 break-all">
                  <div>Thread: {payload.thread_id}</div>
                  <div>Run: {payload.research_run_id}</div>
                  <div>Prompt: {payload.interrupt_prompt}</div>
                </div>
              </details>
            </div>
          </section>
        </aside>
      </div>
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
