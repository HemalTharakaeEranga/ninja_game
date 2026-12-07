# Copyright 2026 HemalTharakaeEranga
# SPDX-License-Identifier: Apache-2.0
"""Shadow Blade Python WebAssembly Game Engine Package."""

from __future__ import annotations

import json

from .engine import ShinobiEngine
from .missions import MISSIONS
from .security import sign_progress_payload, verify_progress_payload

ENGINE_VERSION = "1.0.0"

_ACTIVE_ENGINE: ShinobiEngine | None = None


def create_engine(initial_mission: int = 1) -> ShinobiEngine:
    """Instantiate and bind the singleton browser engine instance."""
    global _ACTIVE_ENGINE
    _ACTIVE_ENGINE = ShinobiEngine(initial_mission=initial_mission)
    return _ACTIVE_ENGINE


def get_engine() -> ShinobiEngine:
    """Return active engine instance, creating one if needed."""
    global _ACTIVE_ENGINE
    if _ACTIVE_ENGINE is None:
        _ACTIVE_ENGINE = ShinobiEngine(initial_mission=1)
    return _ACTIVE_ENGINE


def bridge_init_json(initial_mission: int = 1, saved_progress: str | None = None) -> str:
    """Initialize engine from JS and return initial snapshot + catalog as JSON."""
    eng = create_engine(initial_mission=initial_mission)
    if saved_progress:
        eng.import_signed_save(saved_progress)
        # Reload current mission so missionStatuses inside snapshot stay in sync
        eng.load_mission(initial_mission, force_allow_locked=False)
    return json.dumps(
        {
            "version": ENGINE_VERSION,
            "catalog": eng.get_missions_catalog(),
            "snapshot": eng.get_snapshot(),
            "signedSave": eng.export_signed_save(),
        },
        separators=(",", ":"),
    )


def bridge_step_json(frame_input_json: str) -> str:
    """Step the engine one frame using a JSON string boundary (zero PyProxy leaks)."""
    return get_engine().step_json(frame_input_json)


def bridge_load_mission_json(mission_id: int) -> str:
    """Switch missions and return updated snapshot + catalog + signed save."""
    eng = get_engine()
    snap = eng.load_mission(mission_id)
    return json.dumps(
        {
            "catalog": eng.get_missions_catalog(),
            "snapshot": snap,
            "signedSave": eng.export_signed_save(),
        },
        separators=(",", ":"),
    )


def bridge_export_save() -> str:
    """Return current HMAC-signed save string for localStorage."""
    return get_engine().export_signed_save()


__all__ = [
    "ENGINE_VERSION",
    "MISSIONS",
    "ShinobiEngine",
    "bridge_export_save",
    "bridge_init_json",
    "bridge_load_mission_json",
    "bridge_step_json",
    "create_engine",
    "get_engine",
    "sign_progress_payload",
    "verify_progress_payload",
]
