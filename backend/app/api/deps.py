"""Shared FastAPI request dependency accessors."""

from fastapi import Request

from app.core.config import Settings
from app.core.security import SlidingWindowRateLimiter
from app.db.repository import ResearchRepository
from app.workflow.runner import WorkflowService


def get_app_settings(request: Request) -> Settings:
    return request.app.state.settings


def get_repo(request: Request) -> ResearchRepository:
    return request.app.state.repo


def get_workflow_service(request: Request) -> WorkflowService:
    return request.app.state.workflow


def get_rate_limiter(request: Request) -> SlidingWindowRateLimiter:
    return request.app.state.rate_limiter
