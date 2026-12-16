"""Tests for LangGraph parallel execution, mandatory interrupt, Command(resume=...), revisions, and rejection."""

from uuid import uuid4

import pytest
from langgraph.checkpoint.memory import MemorySaver

from app.db.repository import InMemoryRepository
from app.schemas.research import AgentRunState, ResearchRunStatus
from app.schemas.review import FindingReviewEdit, LeadReviewEdit, ReviewDecisionRequest
from app.schemas.venture import ProjectCreate
from app.workflow.graph import AGENT_LABELS, build_research_graph, resume_command
from tests.conftest import FakeLLMProvider, FakeSearchProvider


async def _setup_run(repo: InMemoryRepository, sample_venture):
    project = await repo.create_project(ProjectCreate(**sample_venture.model_dump()))
    run_id = uuid4()
    thread_id = f"thread-{run_id}"
    agents = {
        k: AgentRunState(agent_type=k, label=label, status="pending")
        for k, label in AGENT_LABELS.items()
    }
    await repo.create_run(
        ResearchRunStatus(
            id=run_id,
            project_id=project.id,
            thread_id=thread_id,
            status="pending",
            agents=agents,
            created_at=project.created_at,
            updated_at=project.updated_at,
        )
    )
    initial_state = {
        "research_run_id": str(run_id),
        "project_id": str(project.id),
        "venture": sample_venture.model_dump(mode="json"),
        "is_demo_fixture": False,
        "agent_results": {},
        "revision_targets": [],
        "revision_feedback": "",
        "revision_count": 0,
        "approval_status": "pending",
    }
    return project, run_id, thread_id, initial_state


@pytest.mark.asyncio
async def test_parallel_execution_interrupt_and_edit_approve_same_thread(sample_venture):
    repo = InMemoryRepository()
    checkpointer = MemorySaver()
    llm = FakeLLMProvider()
    search = FakeSearchProvider()

    graph = build_research_graph(
        checkpointer=checkpointer,
        repo=repo,
        llm_factory=lambda: llm,
        search_factory=lambda: search,
    )
    _project, run_id, thread_id, initial_state = await _setup_run(repo, sample_venture)
    config = {"configurable": {"thread_id": thread_id}}

    # Step 1: Run graph -> must execute 4 research branches and pause at interrupt()
    paused_state = await graph.ainvoke(initial_state, config=config)
    assert "__interrupt__" in paused_state
    assert sorted(llm.calls) == ["_CompetitorDraft", "_InvestorDraft", "_LeadDraft", "_MarketDraft"]

    run_status = await repo.get_run(run_id)
    assert run_status.status == "awaiting_human_review"
    assert await repo.get_report_by_run(run_id) is None

    # Step 2: Request edit_and_approve excluding the unverified market finding
    agent_results = await repo.get_agent_results(run_id)
    verified_id = agent_results["market"].findings[0].id
    unverified_id = agent_results["market"].findings[1].id

    decision = ReviewDecisionRequest(
        action="edit_and_approve",
        founder_notes="Focus GTM pilot on logistics operators in France.",
        finding_edits=[
            FindingReviewEdit(
                finding_id=verified_id,
                decision="edited",
                edited_title="Verified Audit Overhead in French Logistics",
                founder_note="Confirmed via customer interviews.",
            ),
            FindingReviewEdit(
                finding_id=unverified_id,
                decision="rejected",
                founder_note="Pricing speculation excluded.",
            ),
        ],
    )

    calls_before_resume = len(llm.calls)
    queries_before_resume = len(search.queries)

    # Step 3: Resume same thread_id with Command(resume=...)
    final_state = await graph.ainvoke(resume_command(decision), config=config)
    assert "__interrupt__" not in final_state

    # Ensure research agents were NOT re-run; only Strategy Synthesis ran once!
    assert llm.calls[calls_before_resume:] == ["_SynthesisDraft"]
    assert len(search.queries) == queries_before_resume

    completed_run = await repo.get_run(run_id)
    assert completed_run.status == "completed"
    assert completed_run.report_id is not None

    report = await repo.get_report(completed_run.report_id)
    assert report.approved_by_human is True
    assert report.approval_action == "edit_and_approve"
    assert report.founder_notes == "Focus GTM pilot on logistics operators in France."
    assert report.evidence_summary.rejected_findings_excluded == 1
    assert len(report.market_findings) == 1
    assert report.market_findings[0].title == "Verified Audit Overhead in French Logistics"


@pytest.mark.asyncio
async def test_rejection_does_not_run_synthesis_or_produce_report(sample_venture):
    repo = InMemoryRepository()
    checkpointer = MemorySaver()
    llm = FakeLLMProvider()
    search = FakeSearchProvider()

    graph = build_research_graph(
        checkpointer=checkpointer,
        repo=repo,
        llm_factory=lambda: llm,
        search_factory=lambda: search,
    )
    _project, run_id, thread_id, initial_state = await _setup_run(repo, sample_venture)
    config = {"configurable": {"thread_id": thread_id}}

    await graph.ainvoke(initial_state, config=config)
    calls_before_reject = len(llm.calls)

    await graph.ainvoke(
        resume_command(ReviewDecisionRequest(action="reject", founder_notes="Pivot thesis.")),
        config=config,
    )

    assert len(llm.calls) == calls_before_reject
    assert "_SynthesisDraft" not in llm.calls
    rejected_run = await repo.get_run(run_id)
    assert rejected_run.status == "rejected"
    assert rejected_run.report_id is None
    assert await repo.get_report_by_run(run_id) is None


@pytest.mark.asyncio
async def test_request_revision_reruns_only_targeted_agent_and_interrupts_again(sample_venture):
    repo = InMemoryRepository()
    checkpointer = MemorySaver()
    llm = FakeLLMProvider()
    search = FakeSearchProvider()

    graph = build_research_graph(
        checkpointer=checkpointer,
        repo=repo,
        llm_factory=lambda: llm,
        search_factory=lambda: search,
    )
    _project, run_id, thread_id, initial_state = await _setup_run(repo, sample_venture)
    config = {"configurable": {"thread_id": thread_id}}

    await graph.ainvoke(initial_state, config=config)
    calls_after_initial = len(llm.calls)

    revision_state = await graph.ainvoke(
        resume_command(
            ReviewDecisionRequest(
                action="request_revision",
                revision_targets=["market"],
                founder_notes="Dig deeper into EU customs compliance rules.",
            )
        ),
        config=config,
    )
    assert "__interrupt__" in revision_state
    assert llm.calls[calls_after_initial:] == ["_MarketDraft"]

    run_mid = await repo.get_run(run_id)
    assert run_mid.status == "awaiting_human_review"
    assert run_mid.revision_count == 1
    assert await repo.get_report_by_run(run_id) is None

    # Final approve on the same thread_id
    await graph.ainvoke(resume_command(ReviewDecisionRequest(action="approve")), config=config)
    run_done = await repo.get_run(run_id)
    assert run_done.status == "completed"
    assert run_done.report_id is not None


@pytest.mark.asyncio
async def test_rejecting_lead_finding_excludes_lead_even_when_lead_edits_present(sample_venture):
    repo = InMemoryRepository()
    checkpointer = MemorySaver()
    llm = FakeLLMProvider()
    search = FakeSearchProvider()

    graph = build_research_graph(
        checkpointer=checkpointer,
        repo=repo,
        llm_factory=lambda: llm,
        search_factory=lambda: search,
    )
    _project, run_id, thread_id, initial_state = await _setup_run(repo, sample_venture)
    config = {"configurable": {"thread_id": thread_id}}

    await graph.ainvoke(initial_state, config=config)
    results = await repo.get_agent_results(run_id)
    lead = results["leads"].leads[0]

    # Simulate frontend sending finding rejection while lead_edits defaults to approved
    decision = ReviewDecisionRequest(
        action="edit_and_approve",
        finding_edits=[FindingReviewEdit(finding_id=lead.id, decision="rejected")],
        lead_edits=[LeadReviewEdit(lead_id=lead.id, decision="approved", edited_outreach_draft=lead.outreach_draft)],
    )
    await graph.ainvoke(resume_command(decision), config=config)
    completed = await repo.get_run(run_id)
    assert completed.report_id is not None
    report = await repo.get_report(completed.report_id)
    assert report.leads == []
    assert report.evidence_summary.rejected_findings_excluded == 1


@pytest.mark.asyncio
async def test_edits_on_non_targeted_agent_persist_across_revision(sample_venture):
    repo = InMemoryRepository()
    checkpointer = MemorySaver()
    llm = FakeLLMProvider()
    search = FakeSearchProvider()

    graph = build_research_graph(
        checkpointer=checkpointer,
        repo=repo,
        llm_factory=lambda: llm,
        search_factory=lambda: search,
    )
    _project, run_id, thread_id, initial_state = await _setup_run(repo, sample_venture)
    config = {"configurable": {"thread_id": thread_id}}

    await graph.ainvoke(initial_state, config=config)
    results = await repo.get_agent_results(run_id)
    comp_finding_id = results["competitor"].findings[0].id

    # Edit competitor title AND request revision on market (duplicate market target deduplicated)
    calls_before = len(llm.calls)
    await graph.ainvoke(
        resume_command(
            ReviewDecisionRequest(
                action="request_revision",
                revision_targets=["market", "market"],
                founder_notes="Focus on customs brokers",
                finding_edits=[
                    FindingReviewEdit(
                        finding_id=comp_finding_id,
                        decision="edited",
                        edited_title="Acme Suite (Founder Verified)",
                    )
                ],
            )
        ),
        config=config,
    )
    assert llm.calls[calls_before:] == ["_MarketDraft"]

    # Now approve without repeating the competitor edit — it must still be preserved!
    await graph.ainvoke(resume_command(ReviewDecisionRequest(action="approve")), config=config)
    completed = await repo.get_run(run_id)
    assert completed.report_id is not None
    report = await repo.get_report(completed.report_id)
    assert report.competitor_findings[0].title == "Acme Suite (Founder Verified)"


@pytest.mark.asyncio
async def test_long_lead_summary_edit_and_clearing_founder_note_do_not_crash(sample_venture):
    repo = InMemoryRepository()
    checkpointer = MemorySaver()
    llm = FakeLLMProvider()
    search = FakeSearchProvider()

    graph = build_research_graph(
        checkpointer=checkpointer,
        repo=repo,
        llm_factory=lambda: llm,
        search_factory=lambda: search,
    )
    _project, run_id, thread_id, initial_state = await _setup_run(repo, sample_venture)
    config = {"configurable": {"thread_id": thread_id}}

    await graph.ainvoke(initial_state, config=config)
    results = await repo.get_agent_results(run_id)
    lead_id = results["leads"].leads[0].id
    comp_id = results["competitor"].findings[0].id

    # Round 1: set founder_note on competitor and request revision with empty revision_targets (defaults to market)
    await graph.ainvoke(
        resume_command(
            ReviewDecisionRequest(
                action="request_revision",
                revision_targets=[],
                finding_edits=[
                    FindingReviewEdit(finding_id=comp_id, decision="edited", founder_note="Temporary note")
                ],
            )
        ),
        config=config,
    )
    reviews = await repo.get_human_reviews(run_id)
    assert reviews[0].revision_targets == ["market"]

    # Round 2: clear competitor founder_note via "" AND edit lead summary with >400 chars (must truncate cleanly)
    await graph.ainvoke(
        resume_command(
            ReviewDecisionRequest(
                action="edit_and_approve",
                finding_edits=[
                    FindingReviewEdit(finding_id=comp_id, decision="approved", founder_note=""),
                    FindingReviewEdit(finding_id=lead_id, decision="edited", edited_summary="L" * 450),
                ],
            )
        ),
        config=config,
    )
    completed = await repo.get_run(run_id)
    assert completed.status == "completed"
    assert completed.report_id is not None
    report = await repo.get_report(completed.report_id)
    assert report.competitor_findings[0].founder_note is None
    assert len(report.leads[0].industry_fit) == 400
