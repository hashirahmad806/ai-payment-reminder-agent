"""Pause sign-in for an email after repeated wrong passwords."""
from __future__ import annotations

import math
import time
from collections import deque
from threading import Lock

from fastapi import HTTPException, status

MAX_FAILURES = 5
WINDOW_SECONDS = 15 * 60
MAX_TRACKED = 10_000


def clock() -> float:
    return time.monotonic()


class SignInAttempts:
    """Counts recent failures per email, in memory: a server restart clears them."""

    def __init__(self) -> None:
        self._failures: dict[str, deque[float]] = {}
        self._lock = Lock()

    def start(self, email: str) -> None:
        """Count this try as a failure up front, so parallel guesses cannot slip past the limit."""
        now = clock()
        with self._lock:
            recent = self._failures.pop(email, deque())
            while recent and recent[0] <= now - WINDOW_SECONDS:
                recent.popleft()
            # Re-adding moves the email to the end, so the longest-idle one is dropped first.
            self._failures[email] = recent
            if len(recent) >= MAX_FAILURES:
                wait = math.ceil(recent[0] + WINDOW_SECONDS - now)
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail=f"Too many wrong passwords. Try again in {math.ceil(wait / 60)} minutes.",
                    headers={"Retry-After": str(wait)},
                )
            recent.append(now)
            if len(self._failures) > MAX_TRACKED:
                self._failures.pop(next(iter(self._failures)))

    def succeeded(self, email: str) -> None:
        with self._lock:
            self._failures.pop(email, None)
