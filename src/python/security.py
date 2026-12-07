# Copyright 2026 HemalTharakaeEranga
# SPDX-License-Identifier: Apache-2.0
"""Security validation, input sanitization, and save-state integrity utilities.

Applies defensive programming patterns for browser/WebAssembly game execution:
- Rejects NaN/Inf/out-of-range physics deltas (anti-timewarp / teleport guard)
- Enforces strict schema & type checking on untrusted JS -> Python payloads
- Signs and verifies persistent progression records with SHA-256 integrity tags
"""

from __future__ import annotations

from dataclasses import dataclass
import hashlib
import hmac
import json
import math
from typing import Any, Mapping

MAX_FRAME_DT: float = 0.05
MIN_FRAME_DT: float = 0.0
VALID_MISSION_IDS: frozenset[int] = frozenset({0, 1, 2})
VALID_STATUSES: frozenset[str] = frozenset({"COMPLETED", "ACTIVE", "LOCKED"})

# Domain-separated integrity key for tamper-evident client save-state verification.
# Note: Client-side storage has no secret enclave; HMAC here detects accidental
# corruption, schema drift, and casual localStorage tampering/injection.
_INTEGRITY_DOMAIN_KEY = b"shadow-blade-shinobi-save-v1-apache2"


@dataclass(frozen=True)
class SanitizedInput:
    """Validated per-frame player control state."""

    dt: float
    move_dir: int
    jump_pressed: bool
    shadow_toggle: bool
    slash_pressed: bool
    shuriken_pressed: bool
    parry_pressed: bool
    grapple_pressed: bool


def clamp_float(value: Any, low: float, high: float, default: float = 0.0) -> float:
    """Safely coerce value to finite float clamped within [low, high]."""
    if isinstance(value, bool):
        return default
    try:
        num = float(value)
    except (TypeError, ValueError):
        return default
    if not math.isfinite(num):
        return default
    if num < low:
        return low
    if num > high:
        return high
    return num


def sanitize_frame_input(raw: Mapping[str, Any] | None) -> SanitizedInput:
    """Validate and sanitize a single frame's control dictionary from JS."""
    if not isinstance(raw, Mapping):
        return SanitizedInput(
            dt=0.0,
            move_dir=0,
            jump_pressed=False,
            shadow_toggle=False,
            slash_pressed=False,
            shuriken_pressed=False,
            parry_pressed=False,
            grapple_pressed=False,
        )

    dt = clamp_float(raw.get("dt", 0.0), MIN_FRAME_DT, MAX_FRAME_DT, default=0.0)

    raw_dir = raw.get("move_dir", 0)
    if isinstance(raw_dir, bool):
        move_dir = 0
    else:
        try:
            dir_val = int(raw_dir)
            move_dir = -1 if dir_val < 0 else (1 if dir_val > 0 else 0)
        except (TypeError, ValueError):
            move_dir = 0

    return SanitizedInput(
        dt=dt,
        move_dir=move_dir,
        jump_pressed=bool(raw.get("jump", False)),
        shadow_toggle=bool(raw.get("shadow", False)),
        slash_pressed=bool(raw.get("slash", False)),
        shuriken_pressed=bool(raw.get("shuriken", False)),
        parry_pressed=bool(raw.get("parry", False)),
        grapple_pressed=bool(raw.get("grapple", False)),
    )


def validate_mission_id(raw_id: Any, fallback: int = 1) -> int:
    """Ensure mission index is an integer within VALID_MISSION_IDS."""
    if isinstance(raw_id, bool):
        return fallback
    try:
        idx = int(raw_id)
    except (TypeError, ValueError):
        return fallback
    return idx if idx in VALID_MISSION_IDS else fallback


def _canonical_payload_bytes(data: Mapping[str, Any]) -> bytes:
    return json.dumps(data, sort_keys=True, separators=(",", ":")).encode("utf-8")


def sign_progress_payload(statuses: list[str], high_score: int) -> str:
    """Create a signed JSON string for safe persistence in browser localStorage."""
    if len(statuses) != 3 or any(s not in VALID_STATUSES for s in statuses):
        raise ValueError("Invalid mission status list")
    safe_score = max(0, min(9_999_999, int(high_score)))
    payload = {
        "version": 1,
        "statuses": list(statuses),
        "high_score": safe_score,
    }
    digest = hmac.new(
        _INTEGRITY_DOMAIN_KEY,
        _canonical_payload_bytes(payload),
        hashlib.sha256,
    ).hexdigest()
    envelope = {"payload": payload, "sig": digest}
    return json.dumps(envelope, separators=(",", ":"))


def verify_progress_payload(raw_json: str | None) -> dict[str, Any] | None:
    """Verify signature and strict schema of saved progression JSON; return None on tamper."""
    if not isinstance(raw_json, str) or not raw_json or len(raw_json) > 4096:
        return None
    try:
        envelope = json.loads(raw_json)
    except json.JSONDecodeError:
        return None

    if not isinstance(envelope, dict):
        return None
    payload = envelope.get("payload")
    sig = envelope.get("sig")
    if not isinstance(payload, dict) or not isinstance(sig, str) or len(sig) != 64:
        return None

    # Allowlist exact expected keys to block prototype-pollution style extra fields
    if set(payload.keys()) != {"version", "statuses", "high_score"}:
        return None
    if payload.get("version") != 1:
        return None

    statuses = payload.get("statuses")
    high_score = payload.get("high_score")
    if (
        not isinstance(statuses, list)
        or len(statuses) != 3
        or any(not isinstance(s, str) or s not in VALID_STATUSES for s in statuses)
    ):
        return None
    if isinstance(high_score, bool) or not isinstance(high_score, int) or not (0 <= high_score <= 9_999_999):
        return None

    expected_sig = hmac.new(
        _INTEGRITY_DOMAIN_KEY,
        _canonical_payload_bytes(payload),
        hashlib.sha256,
    ).hexdigest()
    if not hmac.compare_digest(sig, expected_sig):
        return None

    return {"statuses": list(statuses), "high_score": high_score}
