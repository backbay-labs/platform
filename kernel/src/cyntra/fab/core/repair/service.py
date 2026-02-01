"""Unified repair service."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Iterable

from .decision import RepairDecision
from .history import RepairHistory
from .router import RepairRouter


@dataclass
class RepairService:
    """Service wrapper around RepairRouter."""

    router: RepairRouter

    def route(self, fail_codes: Iterable[str], history: RepairHistory | None = None) -> list[RepairDecision]:
        return self.router.route(list(fail_codes), history=history)
