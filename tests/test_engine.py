# Copyright 2026 HemalTharakaeEranga
# SPDX-License-Identifier: Apache-2.0
"""Unit & gameplay simulation tests for the Python ShinobiEngine."""

from __future__ import annotations

import json
from pathlib import Path
import sys
import unittest

PROJECT_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PROJECT_ROOT / "src"))

from python import (  # noqa: E402
    ShinobiEngine,
    bridge_export_save,
    bridge_init_json,
    bridge_load_mission_json,
    bridge_step_json,
)


class TestShinobiGameplayEngine(unittest.TestCase):
    """Verify stealth, grapple, 3x ambush slash, shurikens, parry, and boss progression."""

    def test_initial_mission_statuses_and_locked_guard(self) -> None:
        eng = ShinobiEngine(initial_mission=1)
        self.assertEqual(eng.mission_statuses, ["COMPLETED", "ACTIVE", "LOCKED"])
        self.assertEqual(eng.current_mission_idx, 1)

        # Attempting to load LOCKED Mission 03 keeps player on Mission 02
        snap = eng.load_mission(2)
        self.assertEqual(snap["missionId"], 1)

    def test_double_jump_and_grapple_to_ceiling_rafter(self) -> None:
        eng = ShinobiEngine(initial_mission=1)
        # Move near left ceiling rafter (x=-11, y=2.7) and grapple up
        eng.player.x = -12.5
        snap = eng.step({"dt": 0.016, "grapple": True})
        self.assertAlmostEqual(snap["player"]["x"], -11.0, places=2)
        self.assertGreaterEqual(snap["player"]["y"], 2.65)
        self.assertTrue(snap["player"]["inShadowZone"])

    def test_shadow_meld_infinite_cover_in_rafters_vs_exposed_drain(self) -> None:
        eng = ShinobiEngine(initial_mission=1)
        # Place player on high shadow rafter (x=0, y=3.9)
        eng.player.x = 0.0
        eng.player.y = 3.9
        eng.player.shadow_energy = 60.0
        eng.step({"dt": 0.016, "shadow": True})
        self.assertTrue(eng.player.is_shadow_hidden)

        # Stepping inside shadow zone regenerates energy while staying hidden
        for _ in range(10):
            eng.step({"dt": 0.05})
        self.assertTrue(eng.player.is_shadow_hidden)
        self.assertGreater(eng.player.shadow_energy, 60.0)

        # Move to exposed ground (x=8, y=0) — shadow veil drains energy
        eng.player.x = 8.0
        eng.player.y = 0.0
        before = eng.player.shadow_energy
        eng.step({"dt": 0.05})
        self.assertLess(eng.player.shadow_energy, before)

    def test_3x_shadow_ambush_strike_deals_critical_damage(self) -> None:
        eng = ShinobiEngine(initial_mission=1)
        target = eng.enemies[0]  # Rival grunt with 70 HP at x=-4
        eng.player.x = target.x - 1.5
        eng.player.y = 0.0
        eng.player.facing = 1
        eng.player.is_shadow_hidden = True

        eng.step({"dt": 0.016, "slash": True})
        self.assertFalse(eng.player.is_shadow_hidden, "Ambush strike should uncloak player")
        self.assertEqual(target.hp, 0.0, "96 ambush damage must eliminate 70 HP rival grunt")
        self.assertEqual(eng.stealth_kills, 1)
        self.assertGreaterEqual(eng.score, 250)

    def test_iron_star_projectile_hits_and_recharges(self) -> None:
        eng = ShinobiEngine(initial_mission=1)
        target = eng.enemies[0]
        initial_hp = target.hp
        eng.player.x = target.x - 3.0
        eng.player.y = 0.0
        eng.player.facing = 1

        eng.step({"dt": 0.016, "shuriken": True})
        self.assertEqual(eng.player.shuriken_ammo, 4)
        for _ in range(12):
            eng.step({"dt": 0.02})
        self.assertLess(target.hp, initial_hp)

        # Wait 1.8s to verify Iron Star ammo regeneration
        for _ in range(40):
            eng.step({"dt": 0.05})
        self.assertEqual(eng.player.shuriken_ammo, 5)

    def test_blade_parry_blocks_damage_and_staggers_attacker(self) -> None:
        eng = ShinobiEngine(initial_mission=1)
        grunt = eng.enemies[0]
        eng.player.x = grunt.x - 1.0
        eng.player.y = 0.0
        grunt.cooldown = 0.01

        eng.step({"dt": 0.02, "parry": True})
        self.assertEqual(eng.player.hp, 100.0, "Parry must negate 100% of incoming damage")
        self.assertGreater(grunt.stagger_timer, 0.5, "Parried attacker must be staggered")
        self.assertEqual(eng.parries_landed, 1)

    def test_defeating_mission_02_boss_unlocks_mission_03(self) -> None:
        eng = ShinobiEngine(initial_mission=1)
        assert eng.boss is not None
        eng.boss.hp = 20.0
        eng.player.x = eng.boss.x - 1.5
        eng.player.y = eng.boss.y
        eng.player.facing = 1

        snap = eng.step({"dt": 0.016, "slash": True})
        self.assertFalse(snap["boss"]["alive"])
        self.assertEqual(eng.mission_statuses, ["COMPLETED", "COMPLETED", "ACTIVE"])

        # Mission 03 is now unlocked and playable!
        snap_m3 = eng.load_mission(2)
        self.assertEqual(snap_m3["missionId"], 2)
        self.assertEqual(snap_m3["missionCode"], "MISSION 03")

    def test_pyodide_json_bridge_functions(self) -> None:
        init_payload = json.loads(bridge_init_json(initial_mission=1, saved_progress=None))
        self.assertEqual(len(init_payload["catalog"]), 3)
        self.assertEqual(init_payload["snapshot"]["missionId"], 1)

        step_payload = json.loads(bridge_step_json(json.dumps({"dt": 0.016, "move_dir": 1, "jump": True})))
        self.assertGreater(step_payload["player"]["vy"], 5.0)

        m0_payload = json.loads(bridge_load_mission_json(0))
        self.assertEqual(m0_payload["snapshot"]["missionId"], 0)

        signed = bridge_export_save()
        self.assertIn('"sig":', signed)


if __name__ == "__main__":
    unittest.main()
