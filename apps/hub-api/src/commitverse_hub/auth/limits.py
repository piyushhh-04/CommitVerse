"""Bounded single-process sliding windows for local Hub."""
from collections import OrderedDict, deque
from threading import Lock
from time import monotonic

from fastapi import Request

from commitverse_hub.errors.handlers import HubApplicationError


class RequestLimits:
    def __init__(self) -> None:
        self._lock = Lock()
        self._windows: OrderedDict[tuple[str, str], deque[float]] = OrderedDict()

    def check(self, request: Request, action: str, limit: int) -> None:
        key = (request.client.host if request.client else "unknown", action)
        with self._lock:
            now = monotonic()
            window = self._windows.setdefault(key, deque())
            self._windows.move_to_end(key)
            if len(self._windows) > 4096:
                self._windows.popitem(last=False)
            while window and window[0] <= now - 60:
                window.popleft()
            if len(window) >= limit:
                raise HubApplicationError(429, "rate_limited", "Too many attempts. Try again in a minute.")
            window.append(now)
