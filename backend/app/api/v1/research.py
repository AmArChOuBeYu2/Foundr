"""Research execution and human-in-the-loop review endpoints."""

from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, status

from app.api.deps import get_rate_limiter, get_repo, get_workflow_service
from app.core.security import SlidingWindowRateLimiter, get_client_ip
from app.db.repository import ResearchRepository
from app.schemas.research import ResearchRunStatus
from app.schemas.review import (
    ReviewDecisionRequest,
    ReviewPayloadResponse,
    ReviewSummaryStats,
)
from app.schemas.venture import ResearchStartRequest, ResearchStartResponse
from app.workflow.runner import WorkflowService

router = APIRouter(prefix="/research", tags=["research"])


@router.post("/start", response_model=ResearchStartResponse, status_code=status.HTTP_202_ACCEPTED)
async def start_research(
    payload: ResearchStartRequest,
    request: Request,
    workflow: WorkflowService = Depends(get_workflow_service),
    limiter: SlidingWindowRateLimiter = Depends(get_rate_limiter),
) -> ResearchStartResponse:
    """Start a concurrent LangGraph research run that pauses at the human approval gate."""
    limiter.check(get_client_ip(request))
    run = await workflow.start_research(payload)
    return ResearchStartResponse(
        research_id=run.id,
        project_id=run.project_id,
        thread_id=run.thread_id,
        status=run.status,
        is_demo_fixture=run.is_demo_fixture,
        message=(
            "Static demo fixture research started."
            if run.is_demo_fixture
            else "Live venture intelligence workflow started."
        ),
    )


@router.get("", response_model=list[ResearchRunStatus])
async def list_research_runs(
    limit: int = Query(default=25, ge=1, le=100),
    repo: ResearchRepository = Depends(get_repo),
) -> list[ResearchRunStatus]:
    """List recent research runs for dashboard overview."""
    return await repo.list_runs(limit=limit)


@router.get("/{research_id}", response_model=ResearchRunStatus)
async def get_research_status(
    research_id: UUID,
    repo: ResearchRepository = Depends(get_repo),
) -> ResearchRunStatus:
    """Return real-time execution statuses for all research agents in a run."""
    run = await repo.get_run(research_id)
    if not run.venture:
        project = await repo.get_project(run.project_id)
        from app.schemas.research import VentureInputRef

        run.venture = VentureInputRef(
            name=project.name,
            industry=project.industry,
            geography=project.geography,
            business_stage=project.business_stage,
        )
    return run


@router.get("/{research_id}/review", response_model=ReviewPayloadResponse)
async def get_research_review(
    research_id: UUID,
    repo: ResearchRepository = Depends(get_repo),
) -> ReviewPayloadResponse:
    """Return all collected findings, leads, investors, citations, and uncertainty stats for human review."""
    run = await repo.get_run(research_id)
    project = await repo.get_project(run.project_id)
    agent_results = await repo.get_agent_results(research_id)
    previous_reviews = await repo.get_human_reviews(research_id)

    all_findings = [f for res in agent_results.values() for f in res.findings]
    total_leads = sum(len(res.leads) for res in agent_results.values())
    total_investors = sum(len(res.investors) for res in agent_results.values())

    stats = ReviewSummaryStats(
        total_findings=len(all_findings),
        verified_count=sum(1 for f in all_findings if f.evidence_status == "verified"),
        partially_verified_count=sum(1 for f in all_findings if f.evidence_status == "partially_verified"),
        unverified_count=sum(1 for f in all_findings if f.evidence_status == "unverified"),
        total_leads=total_leads,
        total_investors=total_investors,
    )

    return ReviewPayloadResponse(
        research_run_id=run.id,
        project_id=run.project_id,
        thread_id=run.thread_id,
        status=run.status,
        venture_name=project.name,
        is_demo_fixture=run.is_demo_fixture,
        stats=stats,
        agent_results=agent_results,
        previous_reviews=previous_reviews,
        interrupt_prompt=(
            "Review verified vs uncertain findings, edit or reject entries as needed, "
            "and approve before FOUNDR generates your final strategic report."
        ),
    )


@router.post("/{research_id}/review", response_model=ResearchRunStatus)
async def submit_research_review(
    research_id: UUID,
    decision: ReviewDecisionRequest,
    workflow: WorkflowService = Depends(get_workflow_service),
) -> ResearchRunStatus:
    """Submit founder decision to resume the interrupted LangGraph thread via Command(resume=...)."""
    return await workflow.submit_review(research_id, decision)
