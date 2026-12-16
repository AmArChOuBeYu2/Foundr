"""Input sanitization, URL validation, and lightweight sliding-window rate limiting."""

import re
import time
from collections import defaultdict, deque
from urllib.parse import urlparse

from fastapi import HTTPException, Request

_CONTROL_CHARS_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
_HTML_TAG_RE = re.compile(r"<[^>]+>")
_MULTI_SPACE_RE = re.compile(r"[ \t]+")
_PRIVATE_CONTACT_RE = re.compile(
    r"("
    r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}"
    r"|(?:\+\d{1,3}[\s.-]?)?\(\d{2,4}\)[\s.-]?\d{3,4}[\s.-]?\d{3,4}"
    r"|\+\d{1,3}(?:[\s.-]?\d{1,4}){2,5}"
    r"|(?<!\d)(?:\d{3}[-.\s]\d{3}[-.\s]\d{4}|\d{2}(?:[.\s-]\d{2}){4}|\d{3}-\d{4})(?!\d)"
    r")"
)


def sanitize_text(value: str, *, max_length: int = 2000) -> str:
    """Strip control characters, HTML tags, and excessive whitespace from user input."""
    cleaned = _CONTROL_CHARS_RE.sub("", value)
    cleaned = _HTML_TAG_RE.sub(" ", cleaned)
    cleaned = _MULTI_SPACE_RE.sub(" ", cleaned)
    cleaned = "\n".join(line.strip() for line in cleaned.splitlines()).strip()
    return cleaned[:max_length]


def strip_private_contacts(value: str) -> str:
    """Ensure generated outreach drafts or lead notes never invent email addresses or phone numbers."""
    return _PRIVATE_CONTACT_RE.sub("[CONTACT_REDACTED_USE_PUBLIC_WEBSITE]", value)


def is_safe_http_url(url: str) -> bool:
    """Verify URL uses http/https and has a valid host (blocking javascript:, data:, file:, etc.)."""
    if not url:
        return False
    try:
        parsed = urlparse(url.strip())
    except ValueError:
        return False
    return parsed.scheme in {"http", "https"} and bool(parsed.netloc)


class SlidingWindowRateLimiter:
    """Simple in-memory sliding-window rate limiter keyed by client IP."""

    def __init__(self, max_requests: int, window_seconds: int = 60) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def check(self, key: str) -> None:
        """Record a request for key or raise HTTP 429 if limit exceeded."""
        now = time.monotonic()
        cutoff = now - self.window_seconds
        if len(self._hits) > 1000:
            stale = [k for k, q in self._hits.items() if not q or q[-1] < cutoff]
            for k in stale:
                del self._hits[k]
        bucket = self._hits[key]
        while bucket and bucket[0] < cutoff:
            bucket.popleft()
        if len(bucket) >= self.max_requests:
            raise HTTPException(
                status_code=429,
                detail=f"Rate limit exceeded: max {self.max_requests} research runs per {self.window_seconds}s.",
            )
        bucket.append(now)

    def reset(self) -> None:
        """Clear stored rate-limit buckets (useful in isolated tests)."""
        self._hits.clear()


def get_client_ip(request: Request) -> str:
    """Extract client IP safely, respecting X-Forwarded-For first hop when present."""
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"
