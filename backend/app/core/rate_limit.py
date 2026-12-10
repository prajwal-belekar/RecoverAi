"""Shared SlowAPI limiter.

Rate limiting is enabled by default and can be turned off with
RATE_LIMIT_ENABLED=false (the test suite does this — see tests/conftest.py —
because hundreds of local TestClient calls from one IP would otherwise trip
the per-IP limits).
"""
import os
from typing import Callable

from slowapi import Limiter
from slowapi.util import get_remote_address

RATE_LIMIT_ENABLED = os.getenv("RATE_LIMIT_ENABLED", "true").lower() != "false"

limiter = Limiter(key_func=get_remote_address)


def rate_limit(rule: str) -> Callable:
    """Decorator factory: applies limiter.limit(rule) when enabled, no-op otherwise."""
    if not RATE_LIMIT_ENABLED:
        return lambda f: f
    return limiter.limit(rule)
