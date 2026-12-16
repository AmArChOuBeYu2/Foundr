"""LangGraph workflow state definition with deterministic parallel merge reducers."""

from typing import Annotated, Any, TypedDict


def merge_agent_results(
    left: dict[str, dict[str, Any]] | None,
    right: dict[str, dict[str, Any]] | None,
) -> dict[str, dict[str, Any]]:
    """Merge parallel agent result dictionaries without losing concurrent branch updates."""
    merged = dict(left or {})
    if right:
        merged.update(right)
    return merged


class ResearchGraphState(TypedDict, total=False):
    """Serializable LangGraph state persisted via MemorySaver or AsyncPostgresSaver."""

    research_run_id: str
    project_id: str
    venture: dict[str, Any]
    is_demo_fixture: bool
    agent_results: Annotated[dict[str, dict[str, Any]], merge_agent_results]
    revision_targets: list[str]
    revision_feedback: str
    revision_count: int
    human_decision: dict[str, Any] | None
    approval_status: str
    approved_results: dict[str, dict[str, Any]]
    rejected_count: int
    report: dict[str, Any] | None
    error_code: str | None
    error_message: str | None
