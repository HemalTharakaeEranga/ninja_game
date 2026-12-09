# Copyright 2026 HemalTharakaeEranga
# SPDX-License-Identifier: Apache-2.0
"""Unit, animation state, boss fire-wave & campaign progression tests."""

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
    bridge_unlock_all_json,
)


class TestShinobiGameplayEngine(unittest.TestCase):
    """Verify animations, rooftop drop, dodge roll, 3-hit combo, parry, fire-waves & missions."""

    def test_campaign_starts_on_mission_01_rooftop_in_stealth(self) -> None:
        eng = ShinobiEngine(initial_mission=0)
        self.assertEqual(eng.mission_statuses, ["ACTIVE", "LOCKED", "LOCKED"])
        self.assertEqual(eng.current_mission_idx, 0)
        self.assertGreater(eng.player.y, 3.0, "Mission 01 must start on elevated pagoda rooftop")
        self.assertTrue(eng.player.is_shadow_hidden)
        self.assertEqual(eng.player.anim_state, "crouch_stealth")

        # Locked Mission 02 cannot be loaded before clearing Mission 01
        snap = eng.load_mission(1)
        self.assertEqual(snap["missionId"], 0)

    def test_rooftop_drop_down_and_double_jump_somersault_flip(self) -> None:
        eng = ShinobiEngine(initial_mission=0)
        start_y = eng.player.y
        snap = eng.step({"dt": 0.02, "drop": True})
        self.assertEqual(snap["player"]["animState"], "flip")
        for _ in range(25):
            snap = eng.step({"dt": 0.03})
        self.assertLess(snap["player"]["y"], start_y)
        self.assertAlmostEqual(snap["player"]["y"], 0.0, places=2)

        # Double jump triggers mid-air somersault flip
        eng.step({"dt": 0.02, "jump": True})
        snap_dbl = eng.step({"dt": 0.02, "jump": True})
        self.assertEqual(snap_dbl["player"]["animState"], "flip")

    def test_grapple_to_ceiling_rafter_and_infinite_shadow_cover(self) -> None:
        eng = ShinobiEngine(initial_mission=1)
        eng.player.x = -12.5
        eng.player.y = 0.0
        snap = eng.step({"dt": 0.016, "grapple": True})
        self.assertAlmostEqual(snap["player"]["x"], -11.0, places=2)
        self.assertGreaterEqual(snap["player"]["y"], 2.8)
        self.assertTrue(snap["player"]["inShadowZone"])

        eng.player.shadow_energy = 55.0
        eng.step({"dt": 0.016, "shadow": True})
        self.assertTrue(eng.player.is_shadow_hidden)
        for _ in range(10):
            eng.step({"dt": 0.05})
        self.assertGreater(eng.player.shadow_energy, 55.0)

    def test_3_hit_katana_combo_and_3x_shadow_ambush(self) -> None:
        eng = ShinobiEngine(initial_mission=0)
        # Drop down onto ground near first rival grunt (x=-8.5, hp=65)
        target = eng.enemies[0]
        eng.player.x = target.x - 1.5
        eng.player.y = 0.0
        eng.player.facing = 1
        eng.player.is_shadow_hidden = True

        snap = eng.step({"dt": 0.016, "slash": True})
        self.assertEqual(snap["player"]["animState"], "ambush_slash")
        self.assertFalse(eng.player.is_shadow_hidden)
        self.assertEqual(target.hp, 0.0, "98 ambush damage eliminates 65 HP grunt")
        self.assertEqual(eng.stealth_kills, 1)

        # Verify 3-hit normal combo state progression on second enemy
        target2 = eng.enemies[1]
        eng.player.x = target2.x - 1.4
        eng.player.y = 0.0
        eng.player.attack_timer = 0.0
        eng.player.combo_reset_timer = 0.0
        s1 = eng.step({"dt": 0.016, "slash": True})
        self.assertEqual(s1["player"]["animState"], "slash_1")
        eng.player.attack_timer = 0.0
        s2 = eng.step({"dt": 0.016, "slash": True})
        self.assertEqual(s2["player"]["animState"], "slash_2")
        eng.player.attack_timer = 0.0
        s3 = eng.step({"dt": 0.016, "slash": True})
        self.assertEqual(s3["player"]["animState"], "slash_3")

    def test_iron_star_projectile_hits_and_recharges(self) -> None:
        eng = ShinobiEngine(initial_mission=0)
        target = eng.enemies[0]
        initial_hp = target.hp
        eng.player.x = target.x - 3.0
        eng.player.y = 0.0
        eng.player.facing = 1
        eng.player.is_shadow_hidden = False

        eng.step({"dt": 0.016, "shuriken": True})
        self.assertEqual(eng.player.shuriken_ammo, 4)
        for _ in range(12):
            eng.step({"dt": 0.02})
        self.assertLess(target.hp, initial_hp)

        for _ in range(40):
            eng.step({"dt": 0.05})
        self.assertEqual(eng.player.shuriken_ammo, 5)

    def test_enemy_telegraph_windup_and_blade_parry_stagger(self) -> None:
        eng = ShinobiEngine(initial_mission=0)
        grunt = eng.enemies[0]
        eng.player.x = grunt.x - 1.2
        eng.player.y = 0.0
        eng.player.is_shadow_hidden = False
        grunt.cooldown = 0.0
        grunt.ai_state = "windup"
        grunt.state_timer = 0.01

        eng.step({"dt": 0.02, "parry": True})
        self.assertEqual(eng.player.hp, 100.0, "Parry must negate 100% of incoming damage")
        self.assertEqual(grunt.ai_state, "stagger")
        self.assertGreater(grunt.stagger_timer, 0.8)
        self.assertEqual(eng.parries_landed, 1)

    def test_rogue_clan_leader_fire_wave_and_dodge_roll_iframes(self) -> None:
        eng = ShinobiEngine(initial_mission=1)
        assert eng.boss is not None
        self.assertTrue(eng.boss.fire_wave_enabled)
        self.assertTrue(eng.boss.flame_sword)

        # Position player in mid-range of Rogue Clan Leader to trigger flaming fire wave
        eng.player.x = eng.boss.x - 6.0
        eng.player.y = eng.boss.y
        eng.boss.active = True
        eng.boss.fire_wave_cooldown = 0.0
        eng.boss.ai_state = "windup_firewave"
        eng.boss.state_timer = 0.01

        snap = eng.step({"dt": 0.02})
        self.assertEqual(len(snap["fireWaves"]), 1, "Boss must spawn a floor fire wave")
        self.assertEqual(snap["boss"]["aiState"], "attack_firewave")

        # Place wave directly on player while player performs Dodge Roll [Q] -> zero damage!
        eng.fire_waves[0].x = eng.player.x
        eng.fire_waves[0].y = eng.player.y
        snap_dodge = eng.step({"dt": 0.02, "dodge": True})
        self.assertEqual(snap_dodge["player"]["animState"], "dodge")
        self.assertEqual(eng.player.hp, 100.0, "Dodge roll i-frames must evade Boss fire wave")

    def test_full_campaign_progression_mission_01_to_02_to_03(self) -> None:
        eng = ShinobiEngine(initial_mission=0)
        assert eng.boss is not None
        eng.boss.hp = 20.0
        eng.player.x = eng.boss.x - 1.5
        eng.player.y = eng.boss.y
        eng.player.facing = 1
        eng.player.is_shadow_hidden = False

        snap1 = eng.step({"dt": 0.016, "slash": True})
        self.assertFalse(snap1["boss"]["alive"])
        self.assertEqual(eng.mission_statuses, ["COMPLETED", "ACTIVE", "LOCKED"])
        completed_ev = [e for e in snap1["events"] if e["type"] == "mission_completed"]
        self.assertEqual(len(completed_ev), 1)
        self.assertEqual(completed_ev[0]["nextMissionId"], 1)
        self.assertIn(completed_ev[0]["rank"], ("S", "A", "B"))

        # Load newly unlocked Mission 02 and defeat Rogue Clan Leader
        eng.load_mission(1)
        assert eng.boss is not None
        eng.boss.hp = 20.0
        eng.player.x = eng.boss.x - 1.5
        eng.player.y = eng.boss.y
        eng.player.facing = 1
        eng.step({"dt": 0.016, "slash": True})
        self.assertEqual(eng.mission_statuses, ["COMPLETED", "COMPLETED", "ACTIVE"])

        # Mission 03 is now playable
        snap3 = eng.load_mission(2)
        self.assertEqual(snap3["missionId"], 2)
        self.assertEqual(snap3["missionCode"], "MISSION 03")

    def test_pyodide_json_bridge_and_unlock_all(self) -> None:
        init_payload = json.loads(bridge_init_json(initial_mission=0, saved_progress=None))
        self.assertEqual(len(init_payload["catalog"]), 3)
        self.assertEqual(init_payload["snapshot"]["missionId"], 0)

        step_payload = json.loads(bridge_step_json(json.dumps({"dt": 0.016, "move_dir": 1, "dodge": True})))
        self.assertEqual(step_payload["player"]["animState"], "dodge")

        unlocked = json.loads(bridge_unlock_all_json())
        self.assertEqual(unlocked["snapshot"]["missionStatuses"], ["ACTIVE", "ACTIVE", "ACTIVE"])

        m2_payload = json.loads(bridge_load_mission_json(2))
        self.assertEqual(m2_payload["snapshot"]["missionId"], 2)

        signed = bridge_export_save()
        self.assertIn('"sig":', signed)


if __name__ == "__main__":
    unittest.main()
