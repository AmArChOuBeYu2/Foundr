"""Structured logging with automatic secret scrubbing."""

import logging
import re

from app.core.config import get_settings

_KEY_PATTERN = re.compile(
    r"(AIza[0-9A-Za-z\-_]{20,}|AQ\.[0-9A-Za-z\-_.]{20,}|tvly-[0-9A-Za-z\-_]{10,}|sk-[0-9A-Za-z\-_]{20,}|sb_secret_[0-9A-Za-z\-_]+|postgres(?:ql)?://[^\s]+)"
)


def redact_secrets(text: str) -> str:
    """Scrub API keys, connection strings, and configured secrets from text."""
    if not text:
        return text
    sanitized = _KEY_PATTERN.sub("[REDACTED]", text)
    for secret in get_settings().secret_values:
        if secret in sanitized:
            sanitized = sanitized.replace(secret, "[REDACTED]")
    return sanitized


class SecretRedactingFilter(logging.Filter):
    """Logging filter that removes sensitive values from log records."""

    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.msg, str):
            record.msg = redact_secrets(record.msg)
        if record.args:
            record.args = tuple(redact_secrets(arg) if isinstance(arg, str) else arg for arg in record.args)
        return True


def configure_logging() -> logging.Logger:
    """Configure application logger with secret redaction."""
    logger = logging.getLogger("foundr")
    if not logger.handlers:
        handler = logging.StreamHandler()
        formatter = logging.Formatter("%(asctime)s | %(levelname)s | %(name)s | %(message)s")
        handler.setFormatter(formatter)
        handler.addFilter(SecretRedactingFilter())
        logger.addHandler(handler)
    logger.setLevel(logging.INFO)
    logger.propagate = False
    return logger
