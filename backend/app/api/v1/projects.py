"""Project CRUD endpoints."""

from uuid import UUID

from fastapi import APIRouter, Depends, status

from app.api.deps import get_repo
from app.db.repository import ResearchRepository
from app.schemas.venture import ProjectCreate, ProjectResponse

router = APIRouter(prefix="/projects", tags=["projects"])


@router.post("", response_model=ProjectResponse, status_code=status.HTTP_201_CREATED)
async def create_project(
    payload: ProjectCreate,
    repo: ResearchRepository = Depends(get_repo),
) -> ProjectResponse:
    """Create and persist a new venture project."""
    return await repo.create_project(payload)


@router.get("", response_model=list[ProjectResponse])
async def list_projects(
    repo: ResearchRepository = Depends(get_repo),
) -> list[ProjectResponse]:
    """List all venture projects ordered by creation time."""
    return await repo.list_projects()


@router.get("/{project_id}", response_model=ProjectResponse)
async def get_project(
    project_id: UUID,
    repo: ResearchRepository = Depends(get_repo),
) -> ProjectResponse:
    """Fetch a single venture project by UUID."""
    return await repo.get_project(project_id)
