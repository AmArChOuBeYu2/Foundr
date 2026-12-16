"""LangGraph orchestration with parallel agents, mandatory interrupt gate, and idempotent resume."""

from collections.abc import Awaitable, Callable
from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, interrupt

from app.agents.competitor import run_competitor_agent
from app.agents.investors import run_investor_agent
from app.agents.leads import run_lead_agent
from app.agents.market import run_market_agent
from app.agents.synthesis import run_synthesis_agent
from app.core.errors import FoundrError
from app.core.logging import configure_logging, redact_secrets
from app.db.repository import ResearchRepository
from app.providers.llm import LLMProvider
from app.providers.search import WebSearchProvider
from app.schemas.research import AgentResult, AgentRunState, AgentType
from app.schemas.review import HumanReview, ReviewDecisionRequest
from app.schemas.venture import VentureInput
from app.workflow.demo_fixture import build_demo_agent_results, build_demo_report
from app.workflow.state import ResearchGraphState

logger = configure_logging()

AGENT_NODE_MAP: dict[AgentType, str] = {
    "market": "market_research",
    "competitor": "competitor_research",
    "leads": "lead_discovery",
    "investor": "investor_intelligence",
}

AGENT_LABELS: dict[AgentType, str] = {
    "market": "Market Intelligence",
    "competitor": "Competitor Intelligence",
    "leads": "Lead Discovery",
    "investor": "Investor Intelligence",
}


def build_research_graph(
    *,
    checkpointer: BaseCheckpointSaver,
    repo: ResearchRepository,
    llm_factory: Callable[[], LLMProvider],
    search_factory: Callable[[], WebSearchProvider],
):
    """Compile the FOUNDR LangGraph workflow with persistent/in-memory checkpointing."""

    async def validate_input_node(state: ResearchGraphState) -> dict[str, Any]:
        venture = VentureInput.model_validate(state["venture"])
        run_id = UUID(state["research_run_id"])
        await repo.update_run_status(run_id, status="running", error_code=None, error_message=None)
        return {
            "venture": venture.model_dump(mode="json"),
            "approval_status": "pending",
            "error_code": None,
            "error_message": None,
        }

    async def _run_single_agent(
        state: ResearchGraphState,
        agent_type: AgentType,
        runner: Callable[..., Awaitable[AgentResult]],
    ) -> dict[str, Any]:
        run_id = UUID(state["research_run_id"])
        venture = VentureInput.model_validate(state["venture"])
        feedback = state.get("revision_feedback") or ""

        await repo.update_agent_state(
            run_id,
            AgentRunState(
                agent_type=agent_type,
                label=AGENT_LABELS[agent_type],
                status="running",
            ),
        )

        if state.get("is_demo_fixture"):
            demo_results = build_demo_agent_results(venture)
            result = demo_results[agent_type]
            await repo.upsert_agent_result(run_id, result)
            await repo.update_agent_state(run_id, _to_agent_run_state(result))
            return {"agent_results": {agent_type: result.model_dump(mode="json")}}

        try:
            llm = llm_factory()
            search = search_factory()
            result = await runner(venture, llm=llm, search=search, revision_feedback=feedback)
            validated = AgentResult.model_validate(result.model_dump())
            await repo.upsert_agent_result(run_id, validated)
            await repo.update_agent_state(run_id, _to_agent_run_state(validated))
            return {"agent_results": {agent_type: validated.model_dump(mode="json")}}
        except FoundrError as exc:
            logger.warning("Agent %s failed safely (%s): %s", agent_type, exc.code, exc.message)
            failed = AgentResult(
                agent_type=agent_type,
                status="failed",
                error_code=exc.code,
                error_message=exc.message,
            )
            await repo.upsert_agent_result(run_id, failed)
            await repo.update_agent_state(run_id, _to_agent_run_state(failed))
            return {"agent_results": {agent_type: failed.model_dump(mode="json")}}
        except Exception as exc:
            safe_msg = redact_secrets(str(exc)) or "Unexpected agent execution failure."
            logger.exception("Unexpected error in agent %s: %s", agent_type, safe_msg)
            failed = AgentResult(
                agent_type=agent_type,
                status="failed",
                error_code="AGENT_EXECUTION_ERROR",
                error_message=safe_msg,
            )
            await repo.upsert_agent_result(run_id, failed)
            await repo.update_agent_state(run_id, _to_agent_run_state(failed))
            return {"agent_results": {agent_type: failed.model_dump(mode="json")}}

    async def market_node(state: ResearchGraphState) -> dict[str, Any]:
        return await _run_single_agent(state, "market", run_market_agent)

    async def competitor_node(state: ResearchGraphState) -> dict[str, Any]:
        return await _run_single_agent(state, "competitor", run_competitor_agent)

    async def leads_node(state: ResearchGraphState) -> dict[str, Any]:
        return await _run_single_agent(state, "leads", run_lead_agent)

    async def investor_node(state: ResearchGraphState) -> dict[str, Any]:
        return await _run_single_agent(state, "investor", run_investor_agent)

    async def collect_and_validate_node(state: ResearchGraphState) -> dict[str, Any]:
        run_id = UUID(state["research_run_id"])
        raw_results = state.get("agent_results") or {}
        validated: dict[str, dict[str, Any]] = {}
        failed_errors: list[str] = []
        first_error_code: str | None = None

        for key, payload in raw_results.items():
            parsed = AgentResult.model_validate(payload)
            validated[key] = parsed.model_dump(mode="json")
            if parsed.status == "failed":
                if not first_error_code and parsed.error_code:
                    first_error_code = parsed.error_code
                failed_errors.append(f"{key}: {parsed.error_message or 'failed'}")

        if failed_errors:
            err_code = first_error_code or "RESEARCH_FAILED"
            err_msg = "; ".join(failed_errors)
            await repo.update_run_status(
                run_id,
                status="failed",
                error_code=err_code,
                error_message=err_msg,
                revision_count=state.get("revision_count", 0),
            )
            return {
                "agent_results": validated,
                "approval_status": "failed",
                "error_code": err_code,
                "error_message": err_msg,
            }

        await repo.update_run_status(
            run_id,
            status="awaiting_human_review",
            revision_count=state.get("revision_count", 0),
        )
        return {
            "agent_results": validated,
            "revision_targets": [],
            "error_code": None,
            "error_message": None,
        }

    def route_after_collect(state: ResearchGraphState) -> str:
        if state.get("approval_status") == "failed" or state.get("error_code"):
            return END
        return "human_approval_gate"

    def route_research_branches(state: ResearchGraphState) -> list[str]:
        targets = state.get("revision_targets") or list(AGENT_NODE_MAP.keys())
        nodes: list[str] = []
        for target in targets:
            node_name = AGENT_NODE_MAP.get(target)  # type: ignore[arg-type]
            if node_name and node_name not in nodes:
                nodes.append(node_name)
        return nodes or list(AGENT_NODE_MAP.values())

    async def human_approval_gate_node(state: ResearchGraphState) -> dict[str, Any]:
        """
        Mandatory LangGraph interrupt() checkpoint.

        Idempotent: performs zero external LLM/search API calls. On resume via Command(resume=...),
        applies founder edits, exclusions, and approval decision deterministically.
        """
        run_id = UUID(state["research_run_id"])
        raw_results = state.get("agent_results") or {}
        typed_results: dict[AgentType, AgentResult] = {
            key: AgentResult.model_validate(val)  # type: ignore[misc]
            for key, val in raw_results.items()
        }

        all_findings = [f for res in typed_results.values() for f in res.findings]
        decision_raw = interrupt(
            {
                "research_run_id": state["research_run_id"],
                "message": "Founder review required before Strategy Synthesis can run.",
                "total_findings": len(all_findings),
                "unverified_count": sum(1 for f in all_findings if f.evidence_status == "unverified"),
                "partially_verified_count": sum(
                    1 for f in all_findings if f.evidence_status == "partially_verified"
                ),
            }
        )

        decision = ReviewDecisionRequest.model_validate(decision_raw)
        updated_results, approved_ids, rejected_ids, edited_ids = apply_founder_review(typed_results, decision)

        for agent_result in updated_results.values():
            await repo.upsert_agent_result(run_id, agent_result)

        resolved_targets = (
            (list(decision.revision_targets) or ["market"])
            if decision.action == "request_revision"
            else list(decision.revision_targets)
        )

        review_record = HumanReview(
            research_run_id=run_id,
            action=decision.action,
            founder_notes=decision.founder_notes,
            revision_targets=resolved_targets,
            approved_finding_ids=approved_ids,
            rejected_finding_ids=rejected_ids,
            edited_finding_ids=edited_ids,
        )
        await repo.add_human_review(review_record)

        serialized_updated = {k: v.model_dump(mode="json") for k, v in updated_results.items()}

        if decision.action == "reject":
            await repo.update_run_status(
                run_id,
                status="rejected",
                revision_count=state.get("revision_count", 0),
            )
            return {
                "human_decision": decision.model_dump(mode="json"),
                "approval_status": "reject",
                "agent_results": serialized_updated,
                "approved_results": {},
                "rejected_count": len(rejected_ids),
            }

        if decision.action == "request_revision":
            next_revision_count = state.get("revision_count", 0) + 1
            await repo.update_run_status(
                run_id,
                status="running",
                error_code=None,
                error_message=None,
                revision_count=next_revision_count,
            )
            return {
                "human_decision": decision.model_dump(mode="json"),
                "approval_status": "request_revision",
                "agent_results": serialized_updated,
                "revision_targets": resolved_targets,
                "revision_feedback": decision.founder_notes,
                "revision_count": next_revision_count,
                "error_code": None,
                "error_message": None,
            }

        # approve or edit_and_approve
        await repo.update_run_status(
            run_id,
            status="synthesizing",
            error_code=None,
            error_message=None,
            revision_count=state.get("revision_count", 0),
        )
        return {
            "human_decision": decision.model_dump(mode="json"),
            "approval_status": decision.action,
            "agent_results": serialized_updated,
            "approved_results": serialized_updated,
            "rejected_count": len(rejected_ids),
            "error_code": None,
            "error_message": None,
        }

    def route_after_human_gate(state: ResearchGraphState) -> list[str] | str:
        action = state.get("approval_status")
        if action in {"approve", "edit_and_approve"}:
            return "strategy_synthesis"
        if action == "request_revision":
            return route_research_branches(state)
        return END

    async def strategy_synthesis_node(state: ResearchGraphState) -> dict[str, Any]:
        """Generate the final strategic VentureReport strictly after human approval."""
        if state.get("approval_status") not in {"approve", "edit_and_approve"}:
            raise ValueError("Strategy synthesis cannot execute without explicit human approval.")

        run_id = UUID(state["research_run_id"])
        project_id = UUID(state["project_id"])
        venture = VentureInput.model_validate(state["venture"])
        decision = ReviewDecisionRequest.model_validate(state["human_decision"] or {"action": "approve"})
        approved_results: dict[AgentType, AgentResult] = {
            k: AgentResult.model_validate(v)  # type: ignore[misc]
            for k, v in (state.get("approved_results") or {}).items()
        }
        approval_action = "edit_and_approve" if state["approval_status"] == "edit_and_approve" else "approve"
        now = datetime.now(UTC)

        try:
            if state.get("is_demo_fixture"):
                report = build_demo_report(
                    venture=venture,
                    research_run_id=run_id,
                    project_id=project_id,
                    approved_results=approved_results,
                    rejected_count=state.get("rejected_count", 0),
                    founder_notes=decision.founder_notes,
                    approval_action=approval_action,
                    approval_timestamp=now,
                )
            else:
                llm = llm_factory()
                report = await run_synthesis_agent(
                    venture=venture,
                    research_run_id=run_id,
                    project_id=project_id,
                    approved_results=approved_results,
                    rejected_count=state.get("rejected_count", 0),
                    founder_notes=decision.founder_notes,
                    approval_action=approval_action,
                    approval_timestamp=now,
                    llm=llm,
                )
        except FoundrError as exc:
            await repo.update_run_status(
                run_id,
                status="failed",
                error_code=exc.code,
                error_message=exc.message,
            )
            return {"error_code": exc.code, "error_message": exc.message}

        saved = await repo.save_report(report)
        await repo.update_run_status(
            run_id,
            status="completed",
            report_id=saved.id,
            revision_count=state.get("revision_count", 0),
        )
        return {"report": saved.model_dump(mode="json")}

    workflow = StateGraph(ResearchGraphState)
    workflow.add_node("validate_input", validate_input_node)
    workflow.add_node("market_research", market_node)
    workflow.add_node("competitor_research", competitor_node)
    workflow.add_node("lead_discovery", leads_node)
    workflow.add_node("investor_intelligence", investor_node)
    workflow.add_node("collect_and_validate", collect_and_validate_node)
    workflow.add_node("human_approval_gate", human_approval_gate_node)
    workflow.add_node("strategy_synthesis", strategy_synthesis_node)

    workflow.add_edge(START, "validate_input")
    workflow.add_conditional_edges(
        "validate_input",
        route_research_branches,
        list(AGENT_NODE_MAP.values()),
    )
    for node_name in AGENT_NODE_MAP.values():
        workflow.add_edge(node_name, "collect_and_validate")

    workflow.add_conditional_edges(
        "collect_and_validate",
        route_after_collect,
        {"human_approval_gate": "human_approval_gate", END: END},
    )
    workflow.add_conditional_edges(
        "human_approval_gate",
        route_after_human_gate,
        {
            "strategy_synthesis": "strategy_synthesis",
            "market_research": "market_research",
            "competitor_research": "competitor_research",
            "lead_discovery": "lead_discovery",
            "investor_intelligence": "investor_intelligence",
            END: END,
        },
    )
    workflow.add_edge("strategy_synthesis", END)

    return workflow.compile(checkpointer=checkpointer)


def _resolve_optional_note(primary: str | None, fallback: str | None) -> str | None:
    if primary is not None:
        return primary or None
    if fallback is not None:
        return fallback or None
    return None


def apply_founder_review(
    agent_results: dict[AgentType, AgentResult],
    decision: ReviewDecisionRequest,
) -> tuple[dict[AgentType, AgentResult], list[str], list[str], list[str]]:
    """Apply founder finding/lead/investor edits and track approved/rejected/edited IDs."""
    finding_edits = {e.finding_id: e for e in decision.finding_edits}
    lead_edits = {e.lead_id: e for e in decision.lead_edits}
    investor_edits = {e.investor_id: e for e in decision.investor_edits}

    approved_ids: list[str] = []
    rejected_ids: list[str] = []
    edited_ids: list[str] = []
    updated: dict[AgentType, AgentResult] = {}

    for agent_type, res in agent_results.items():
        copy = res.model_copy(deep=True)

        for lead in copy.leads:
            l_edit = lead_edits.get(lead.id)
            f_edit = finding_edits.get(lead.id)
            if (l_edit and l_edit.decision == "rejected") or (f_edit and f_edit.decision == "rejected"):
                lead.review_decision = "rejected"
            elif l_edit or f_edit:
                if (
                    l_edit
                    and l_edit.edited_outreach_draft is not None
                    and l_edit.edited_outreach_draft != lead.outreach_draft
                ):
                    lead.outreach_draft = l_edit.edited_outreach_draft
                    lead.review_decision = "edited"
                if f_edit and f_edit.edited_summary:
                    trimmed_fit = f_edit.edited_summary[:400].strip()
                    if len(trimmed_fit) >= 2:
                        lead.industry_fit = trimmed_fit
                    lead.review_decision = "edited"
                if (l_edit and l_edit.decision == "edited") or (f_edit and f_edit.decision == "edited"):
                    lead.review_decision = "edited"
                elif decision.action in {"approve", "edit_and_approve"}:
                    lead.review_decision = "approved"
            elif decision.action in {"approve", "edit_and_approve"}:
                lead.review_decision = "approved"
            elif decision.action == "reject":
                lead.review_decision = "rejected"

            resolved_note = _resolve_optional_note(
                l_edit.founder_note if l_edit else None,
                f_edit.founder_note if f_edit else None,
            )
            if (l_edit and l_edit.founder_note is not None) or (f_edit and f_edit.founder_note is not None):
                lead.founder_note = resolved_note

        for inv in copy.investors:
            i_edit = investor_edits.get(inv.id)
            f_edit = finding_edits.get(inv.id)
            if (i_edit and i_edit.decision == "rejected") or (f_edit and f_edit.decision == "rejected"):
                inv.review_decision = "rejected"
            elif i_edit or f_edit:
                if f_edit and f_edit.edited_summary:
                    trimmed_rationale = f_edit.edited_summary[:1200].strip()
                    if len(trimmed_rationale) >= 5:
                        inv.fit_rationale = trimmed_rationale
                    inv.review_decision = "edited"
                if (i_edit and i_edit.decision == "edited") or (f_edit and f_edit.decision == "edited"):
                    inv.review_decision = "edited"
                elif decision.action in {"approve", "edit_and_approve"} and inv.review_decision != "edited":
                    inv.review_decision = "approved"
            elif decision.action in {"approve", "edit_and_approve"}:
                inv.review_decision = "approved"
            elif decision.action == "reject":
                inv.review_decision = "rejected"

            resolved_note = _resolve_optional_note(
                i_edit.founder_note if i_edit else None,
                f_edit.founder_note if f_edit else None,
            )
            if (i_edit and i_edit.founder_note is not None) or (f_edit and f_edit.founder_note is not None):
                inv.founder_note = resolved_note

        lead_by_id = {lead.id: lead for lead in copy.leads}
        inv_by_id = {inv.id: inv for inv in copy.investors}

        for finding in copy.findings:
            edit = finding_edits.get(finding.id)
            linked_lead = lead_by_id.get(finding.id)
            linked_inv = inv_by_id.get(finding.id)
            if edit:
                finding.review_decision = edit.decision
                if edit.founder_note is not None:
                    finding.founder_note = edit.founder_note or None
                if edit.edited_title and len(edit.edited_title) >= 3:
                    finding.title = edit.edited_title[:240]
                if edit.edited_summary and len(edit.edited_summary) >= 10:
                    finding.summary = edit.edited_summary[:2500]
            elif decision.action in {"approve", "edit_and_approve"}:
                finding.review_decision = "approved"
            elif decision.action == "reject":
                finding.review_decision = "rejected"

            if linked_lead:
                if linked_lead.review_decision == "rejected":
                    finding.review_decision = "rejected"
                elif linked_lead.review_decision == "edited" and finding.review_decision == "approved":
                    finding.review_decision = "edited"
                if linked_lead.founder_note and not finding.founder_note and (not edit or edit.founder_note is None):
                    finding.founder_note = linked_lead.founder_note
            elif linked_inv:
                if linked_inv.review_decision == "rejected":
                    finding.review_decision = "rejected"
                elif linked_inv.review_decision == "edited" and finding.review_decision == "approved":
                    finding.review_decision = "edited"
                if linked_inv.founder_note and not finding.founder_note and (not edit or edit.founder_note is None):
                    finding.founder_note = linked_inv.founder_note

            if finding.review_decision == "rejected":
                rejected_ids.append(finding.id)
            elif finding.review_decision == "edited":
                edited_ids.append(finding.id)
                approved_ids.append(finding.id)
            elif finding.review_decision == "approved":
                approved_ids.append(finding.id)

        updated[agent_type] = AgentResult.model_validate(copy.model_dump())

    return updated, approved_ids, rejected_ids, edited_ids



def resume_command(decision: ReviewDecisionRequest) -> Command:
    """Create a LangGraph Command(resume=...) payload for the interrupted thread."""
    return Command(resume=decision.model_dump(mode="json"))


def _to_agent_run_state(result: AgentResult) -> AgentRunState:
    return AgentRunState(
        agent_type=result.agent_type,
        label=AGENT_LABELS[result.agent_type],
        status=result.status,
        findings_count=len(result.findings),
        verified_count=sum(1 for f in result.findings if f.evidence_status == "verified"),
        unverified_count=sum(1 for f in result.findings if f.evidence_status == "unverified"),
        duration_ms=result.duration_ms,
        error_message=result.error_message,
        updated_at=result.updated_at,
    )
