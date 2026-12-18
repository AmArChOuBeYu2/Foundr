"""Domain exceptions with safe, structured error codes."""


class FoundrError(Exception):
    """Base error with safe user-facing code and message."""

    def __init__(self, message: str, code: str = "INTERNAL_ERROR", status_code: int = 500) -> None:
        super().__init__(message)
        self.message = message
        self.code = code
        self.status_code = status_code


class MissingAPIKeyError(FoundrError):
    """Raised when a required external API key is missing or unconfigured."""

    def __init__(self, provider: str, env_var: str) -> None:
        super().__init__(
            message=(
                f"{provider} integration is unavailable because {env_var} is not configured. "
                "Add a valid free-tier key or load the explicitly labeled static demo fixture."
            ),
            code="MISSING_API_KEY",
            status_code=503,
        )
        self.provider = provider
        self.env_var = env_var


class QuotaExceededError(FoundrError):
    """Raised when a free-tier API quota or rate limit is reached."""

    def __init__(self, provider: str, detail: str = "") -> None:
        msg = f"{provider} free-tier quota or rate limit exceeded. Wait briefly or inspect your quota."
        if detail:
            msg = f"{msg} ({detail})"
        super().__init__(message=msg, code="QUOTA_EXCEEDED", status_code=429)
        self.provider = provider


class ProviderUnavailableError(FoundrError):
    """Raised when an external LLM or search provider fails cleanly without paid fallback."""

    def __init__(self, provider: str, detail: str) -> None:
        super().__init__(
            message=f"{provider} request failed: {detail}",
            code="PROVIDER_UNAVAILABLE",
            status_code=502,
        )
        self.provider = provider


class WorkflowConflictError(FoundrError):
    """Raised on invalid workflow state transitions such as duplicate review submission."""

    def __init__(self, message: str) -> None:
        super().__init__(message=message, code="WORKFLOW_CONFLICT", status_code=409)


class ResourceNotFoundError(FoundrError):
    """Raised when a requested project, run, or report does not exist."""

    def __init__(self, resource: str, resource_id: str) -> None:
        super().__init__(
            message=f"{resource} '{resource_id}' was not found.",
            code="NOT_FOUND",
            status_code=404,
        )


class DatabaseUnavailableError(FoundrError):
    """Raised when PostgreSQL persistence or checkpointing fails to initialize or connect."""

    def __init__(self, detail: str = "") -> None:
        msg = "PostgreSQL persistence is currently unavailable."
        if detail:
            msg = f"{msg} ({detail})"
        super().__init__(
            message=msg,
            code="DATABASE_UNAVAILABLE",
            status_code=503,
        )

