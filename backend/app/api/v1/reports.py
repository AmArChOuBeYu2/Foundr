"""Final strategic report retrieval and Markdown/JSON export endpoints."""

from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response

from app.agents.synthesis import render_report_markdown
from app.api.deps import get_repo
from app.core.errors import ResourceNotFoundError
from app.db.repository import ResearchRepository
from app.schemas.report import ReportExportResponse, VentureReport

router = APIRouter(prefix="/reports", tags=["reports"])


@router.get("/{report_id}", response_model=VentureReport)
async def get_report(
    report_id: UUID,
    repo: ResearchRepository = Depends(get_repo),
) -> VentureReport:
    """Fetch a human-approved VentureReport by report UUID."""
    return await repo.get_report(report_id)


@router.get("/{report_id}/export", response_model=ReportExportResponse)
async def export_report(
    report_id: UUID,
    format: str = Query(default="markdown", pattern="^(markdown|json)$"),
    repo: ResearchRepository = Depends(get_repo),
):
    """Export an approved VentureReport as downloadable Markdown or structured JSON."""
    report = await repo.get_report(report_id)
    if not report.approved_by_human:
        raise ResourceNotFoundError("ApprovedReport", str(report_id))

    safe_slug = "".join(ch.lower() if ch.isalnum() else "-" for ch in report.venture_name).strip("-") or "venture"
    if format == "json":
        return Response(
            content=report.model_dump_json(indent=2),
            media_type="application/json",
            headers={"Content-Disposition": f'attachment; filename="foundr-{safe_slug}-report.json"'},
        )

    markdown = render_report_markdown(report)
    return ReportExportResponse(
        report_id=report.id,
        filename=f"foundr-{safe_slug}-report.md",
        markdown=markdown,
    )
