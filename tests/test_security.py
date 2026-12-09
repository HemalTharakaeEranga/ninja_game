# Copyright 2026 HemalTharakaeEranga
# SPDX-License-Identifier: Apache-2.0
"""Security, fuzzing, HMAC integrity, and static CSP/XSS audit tests."""

from __future__ import annotations

import json
from pathlib import Path
import re
import sys
import unittest

PROJECT_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PROJECT_ROOT / "src"))

from python.security import (  # noqa: E402
    MAX_FRAME_DT,
    clamp_float,
    sanitize_frame_input,
    sign_progress_payload,
    validate_mission_id,
    verify_progress_payload,
)


class TestPythonSecurityLayer(unittest.TestCase):
    """Test input sanitization, bounds clamping, and HMAC save integrity."""

    def test_clamp_float_rejects_nan_inf_and_booleans(self) -> None:
        self.assertEqual(clamp_float(float("nan"), 0.0, 1.0, default=0.25), 0.25)
        self.assertEqual(clamp_float(float("inf"), 0.0, 1.0, default=0.25), 0.25)
        self.assertEqual(clamp_float(float("-inf"), 0.0, 1.0, default=0.25), 0.25)
        self.assertEqual(clamp_float(True, 0.0, 1.0, default=0.0), 0.0)
        self.assertEqual(clamp_float("not-a-number", 0.0, 1.0, default=0.5), 0.5)
        self.assertEqual(clamp_float(99.0, 0.0, MAX_FRAME_DT), MAX_FRAME_DT)
        self.assertEqual(clamp_float(-5.0, 0.0, MAX_FRAME_DT), 0.0)

    def test_sanitize_frame_input_handles_malicious_payloads(self) -> None:
        ctrl = sanitize_frame_input(None)
        self.assertEqual(ctrl.dt, 0.0)
        self.assertEqual(ctrl.move_dir, 0)

        ctrl2 = sanitize_frame_input(
            {
                "dt": 999.9,  # Attempted time-warp teleport
                "move_dir": -999,
                "jump": 1,
                "slash": "yes",
                "parry": 0,
            }
        )
        self.assertEqual(ctrl2.dt, MAX_FRAME_DT)
        self.assertEqual(ctrl2.move_dir, -1)
        self.assertTrue(ctrl2.jump_pressed)
        self.assertTrue(ctrl2.slash_pressed)
        self.assertFalse(ctrl2.parry_pressed)

    def test_validate_mission_id_allowlist(self) -> None:
        self.assertEqual(validate_mission_id(0), 0)
        self.assertEqual(validate_mission_id("2"), 2)
        self.assertEqual(validate_mission_id(99, fallback=1), 1)
        self.assertEqual(validate_mission_id(-1, fallback=1), 1)
        self.assertEqual(validate_mission_id(True, fallback=1), 1)
        self.assertEqual(validate_mission_id("__proto__", fallback=1), 1)

    def test_signed_progress_roundtrip_and_tamper_rejection(self) -> None:
        statuses = ["COMPLETED", "COMPLETED", "ACTIVE"]
        signed = sign_progress_payload(statuses, high_score=2450)
        verified = verify_progress_payload(signed)
        self.assertIsNotNone(verified)
        assert verified is not None
        self.assertEqual(verified["statuses"], statuses)
        self.assertEqual(verified["high_score"], 2450)

        # Tamper with high_score inside JSON without valid HMAC
        tampered_obj = json.loads(signed)
        tampered_obj["payload"]["high_score"] = 999999
        self.assertIsNone(verify_progress_payload(json.dumps(tampered_obj)))

        # Tamper by injecting unexpected prototype-pollution key
        tampered_extra = json.loads(signed)
        tampered_extra["payload"]["__proto__"] = {"admin": True}
        self.assertIsNone(verify_progress_payload(json.dumps(tampered_extra)))

        # Oversized payload DoS rejection
        self.assertIsNone(verify_progress_payload("A" * 5000))


class TestWebSecurityPatterns(unittest.TestCase):
    """Static security & deployment readiness audit across HTML, JS, and assets."""

    def test_nojekyll_and_apache_license_present(self) -> None:
        self.assertTrue((PROJECT_ROOT / ".nojekyll").is_file(), ".nojekyll required for __init__.py on GitHub Pages")
        license_text = (PROJECT_ROOT / "LICENSE").read_text(encoding="utf-8")
        self.assertIn("Apache License", license_text)
        self.assertIn("Version 2.0", license_text)

    def test_index_html_enforces_csp_sri_and_zero_inline_code(self) -> None:
        html = (PROJECT_ROOT / "index.html").read_text(encoding="utf-8")
        self.assertIn('http-equiv="Content-Security-Policy"', html)
        self.assertNotIn("'unsafe-inline'", html)

        # Every external https:// script must carry a sha384 Subresource Integrity hash
        script_tags = re.findall(r"<script\b[^>]*>", html, flags=re.IGNORECASE)
        self.assertGreaterEqual(len(script_tags), 3)
        for tag in script_tags:
            if "https://" in tag:
                self.assertIn('integrity="sha384-', tag, f"Missing SRI on CDN script: {tag}")
                self.assertIn('crossorigin="anonymous"', tag)

        # Zero inline style="..." attributes so style-src 'self' passes cleanly
        self.assertIsNone(re.search(r"\bstyle\s*=", html, flags=re.IGNORECASE))
        self.assertIn("media-src 'self'", html)

    def test_javascript_modules_free_of_dom_xss_sinks(self) -> None:
        js_dir = PROJECT_ROOT / "js"
        forbidden_patterns = ("innerHTML", "outerHTML", "document.write(", "eval(", "new Function(")
        for js_file in js_dir.glob("*.js"):
            content = js_file.read_text(encoding="utf-8")
            for bad in forbidden_patterns:
                self.assertNotIn(bad, content, f"Unsafe sink {bad!r} found in {js_file.name}")

    def test_required_sprites_cards_and_backdrops_exist(self) -> None:
        expected_assets = [
            "assets/sprites/ninja_idle.png",
            "assets/sprites/ninja_slash.png",
            "assets/sprites/ninja_shadow.png",
            "assets/sprites/rival_grunt.png",
            "assets/sprites/castle_guard.png",
            "assets/sprites/final_boss.png",
            "assets/sprites/shuriken.png",
            "assets/ui/card_mission_01.jpg",
            "assets/ui/card_mission_02.jpg",
            "assets/ui/card_mission_03.jpg",
            "assets/backgrounds/hero_splash.jpg",
            "assets/backgrounds/mission_01_bg.jpg",
            "assets/backgrounds/mission_02_bg.jpg",
            "assets/backgrounds/mission_03_bg.jpg",
            "assets/media/shinobi_intro.mp4",
        ]
        for rel_path in expected_assets:
            path = PROJECT_ROOT / rel_path
            self.assertTrue(path.is_file(), f"Missing required asset: {rel_path}")
            self.assertGreater(path.stat().st_size, 500, f"Asset unexpectedly tiny: {rel_path}")


if __name__ == "__main__":
    unittest.main()
