export type BusinessStage = "idea" | "pre_seed" | "mvp" | "seed" | "early_revenue";
export type AgentType = "market" | "competitor" | "leads" | "investor";
export type EvidenceStatus = "verified" | "partially_verified" | "unverified";
export type ReviewDecisionState = "pending" | "approved" | "edited" | "rejected";
export type AgentExecutionStatus = "pending" | "running" | "completed" | "failed";
export type RunLifecycleStatus =
  | "pending"
  | "running"
  | "awaiting_human_review"
  | "synthesizing"
  | "completed"
  | "rejected"
  | "failed";

export interface HealthResponse {
  status: string;
  service: string;
  version: string;
  environment: string;
  llm_provider: string;
  llm_model: string;
  gemini_configured: boolean;
  tavily_configured: boolean;
  postgres_configured: boolean;
  timestamp: string;
}

export interface VentureInput {
  name: string;
  idea: string;
  industry: string;
  geography: string;
  target_customers: string;
  business_stage: BusinessStage;
  budget: string;
  qualification_criteria: string[];
}

export interface ProjectResponse extends VentureInput {
  id: string;
  latest_run_id: string | null;
  latest_run_status: string | null;
  created_at: string;
  updated_at: string;
}

export interface SourceReference {
  url: string;
  title: string;
  snippet: string;
  published_date: string | null;
  retrieved_at: string;
}

export interface ResearchFinding {
  id: string;
  agent_type: AgentType;
  title: string;
  summary: string;
  sources: SourceReference[];
  confidence_score: number;
  evidence_status: EvidenceStatus;
  assumptions: string[];
  rationale: string;
  metadata: Record<string, string>;
  review_decision: ReviewDecisionState;
  founder_note: string | null;
}

export interface QualificationCriterion {
  criterion: string;
  score: number;
  max_score: number;
  rationale: string;
}

export interface LeadRecord {
  id: string;
  organization_name: string;
  public_website: string | null;
  industry_fit: string;
  geography: string;
  qualification_score: number;
  qualification_breakdown: QualificationCriterion[];
  sources: SourceReference[];
  evidence_status: EvidenceStatus;
  assumptions: string[];
  outreach_draft: string;
  review_decision: ReviewDecisionState;
  founder_note: string | null;
}

export interface InvestorRecord {
  id: string;
  firm_name: string;
  investor_type: string;
  public_website: string | null;
  sector_focus: string[];
  stage_focus: string[];
  geography_focus: string[];
  fit_rationale: string;
  verification_gaps: string[];
  confidence_score: number;
  evidence_status: EvidenceStatus;
  sources: SourceReference[];
  review_decision: ReviewDecisionState;
  founder_note: string | null;
}

export interface AgentResult {
  agent_type: AgentType;
  status: AgentExecutionStatus;
  summary: string;
  findings: ResearchFinding[];
  leads: LeadRecord[];
  investors: InvestorRecord[];
  unknowns: string[];
  queries_executed: string[];
  raw_source_count: number;
  model_used: string;
  provider_used: string;
  token_estimate: number;
  duration_ms: number;
  error_code: string | null;
  error_message: string | null;
  updated_at: string;
}

export interface AgentRunState {
  agent_type: AgentType;
  label: string;
  status: AgentExecutionStatus;
  findings_count: number;
  verified_count: number;
  unverified_count: number;
  duration_ms: number;
  error_message: string | null;
  updated_at: string;
}

export interface ResearchRunStatus {
  id: string;
  project_id: string;
  thread_id: string;
  status: RunLifecycleStatus;
  venture: {
    name: string;
    industry: string;
    geography: string;
    business_stage: string;
  } | null;
  agents: Record<AgentType, AgentRunState>;
  report_id: string | null;
  is_demo_fixture: boolean;
  provider: string;
  model: string;
  error_code: string | null;
  error_message: string | null;
  revision_count: number;
  created_at: string;
  updated_at: string;
}

export interface ResearchStartResponse {
  research_id: string;
  project_id: string;
  thread_id: string;
  status: string;
  is_demo_fixture: boolean;
  message: string;
}

export interface HumanReview {
  id: string;
  research_run_id: string;
  action: "approve" | "edit_and_approve" | "request_revision" | "reject";
  founder_notes: string;
  revision_targets: AgentType[];
  approved_finding_ids: string[];
  rejected_finding_ids: string[];
  edited_finding_ids: string[];
  decided_at: string;
}

export interface ReviewPayloadResponse {
  research_run_id: string;
  project_id: string;
  thread_id: string;
  status: string;
  venture_name: string;
  is_demo_fixture: boolean;
  stats: {
    total_findings: number;
    verified_count: number;
    partially_verified_count: number;
    unverified_count: number;
    total_leads: number;
    total_investors: number;
  };
  agent_results: Record<AgentType, AgentResult>;
  previous_reviews: HumanReview[];
  interrupt_prompt: string;
}

export interface ReviewDecisionRequest {
  action: "approve" | "edit_and_approve" | "request_revision" | "reject";
  founder_notes: string;
  revision_targets: AgentType[];
  finding_edits: Array<{
    finding_id: string;
    decision: "approved" | "edited" | "rejected";
    edited_title?: string;
    edited_summary?: string;
    founder_note?: string;
  }>;
  lead_edits: Array<{
    lead_id: string;
    decision: "approved" | "edited" | "rejected";
    edited_outreach_draft?: string;
    founder_note?: string;
  }>;
  investor_edits: Array<{
    investor_id: string;
    decision: "approved" | "edited" | "rejected";
    founder_note?: string;
  }>;
}

export interface VentureReport {
  id: string;
  research_run_id: string;
  project_id: string;
  venture_name: string;
  approved_by_human: boolean;
  approval_action: "approve" | "edit_and_approve";
  approval_timestamp: string;
  founder_notes: string;
  executive_summary: string;
  market_synthesis: string;
  market_findings: ResearchFinding[];
  competitor_synthesis: string;
  competitor_findings: ResearchFinding[];
  leads: LeadRecord[];
  investors: InvestorRecord[];
  risks: Array<{
    title: string;
    severity: "high" | "medium" | "low";
    evidence_basis: string;
    mitigation: string;
  }>;
  key_assumptions: string[];
  validation_experiments: Array<{
    hypothesis: string;
    experiment_design: string;
    success_metric: string;
    timeframe: string;
  }>;
  action_plan_30_days: Array<{
    week: "Week 1" | "Week 2" | "Week 3" | "Week 4";
    focus_area: string;
    action: string;
    owner_decision_note: string;
  }>;
  evidence_summary: {
    verified_findings: number;
    partially_verified_findings: number;
    unverified_findings: number;
    rejected_findings_excluded: number;
    total_unique_sources: number;
  };
  is_demo_fixture: boolean;
  model_used: string;
  provider_used: string;
  created_at: string;
}
