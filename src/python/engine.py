# Copyright 2026 HemalTharakaeEranga
# SPDX-License-Identifier: Apache-2.0
"""Authoritative Python 3D Ninja Action & Stealth simulation engine.

Runs identically in:
1. Browser via Pyodide (CPython WebAssembly) on GitHub Pages (github.io)
2. Local Python 3.10+ unit, gameplay, and security test suites
"""

from __future__ import annotations

import json
import math
from typing import Any, Mapping

try:
    from .entities import (
        BossState,
        EnemyState,
        FireWaveState,
        PlayerState,
        ShurikenState,
    )
    from .missions import MISSIONS, MissionSpec
    from .security import (
        SanitizedInput,
        sanitize_frame_input,
        sign_progress_payload,
        validate_mission_id,
        verify_progress_payload,
    )
except ImportError:  # pragma: no cover - fallback when loaded flat
    from entities import (
        BossState,
        EnemyState,
        FireWaveState,
        PlayerState,
        ShurikenState,
    )
    from missions import MISSIONS, MissionSpec
    from security import (
        SanitizedInput,
        sanitize_frame_input,
        sign_progress_payload,
        validate_mission_id,
        verify_progress_payload,
    )

WORLD_MIN_X = -21.0
WORLD_MAX_X = 26.0
GRAVITY = 26.5


class ShinobiEngine:
    """Core deterministic simulation & animation state engine for Shadow Blade."""

    def __init__(self, initial_mission: int = 0) -> None:
        self.mission_statuses: list[str] = [m.default_status for m in MISSIONS]
        self.current_mission_idx: int = validate_mission_id(initial_mission, fallback=0)
        self.score: int = 0
        self.high_score: int = 0
        self.stealth_kills: int = 0
        self.parries_landed: int = 0
        self.mission_time: float = 0.0
        self.damage_taken: float = 0.0
        self._next_projectile_id: int = 1
        self._next_wave_id: int = 1

        self.player: PlayerState = PlayerState()
        self.enemies: list[EnemyState] = []
        self.boss: BossState | None = None
        self.shurikens: list[ShurikenState] = []
        self.fire_waves: list[FireWaveState] = []
        self._pending_events: list[dict[str, Any]] = []

        self.load_mission(self.current_mission_idx, force_allow_locked=True)

    @property
    def current_mission(self) -> MissionSpec:
        return MISSIONS[self.current_mission_idx]

    def _emit(self, kind: str, **payload: Any) -> None:
        evt: dict[str, Any] = {"type": kind}
        evt.update(payload)
        self._pending_events.append(evt)

    def get_missions_catalog(self) -> list[dict[str, Any]]:
        """Return static + live progression status for all missions."""
        return [
            m.to_metadata_dict(self.mission_statuses[idx])
            for idx, m in enumerate(MISSIONS)
        ]

    def unlock_all_missions(self) -> dict[str, Any]:
        """Unlock all three missions for free-play practice."""
        for idx, st in enumerate(self.mission_statuses):
            if st == "LOCKED":
                self.mission_statuses[idx] = "ACTIVE"
        self._emit("banner", text="ALL MISSIONS UNLOCKED — PRACTICE MODE")
        return self.get_snapshot()

    def load_mission(self, raw_idx: Any, force_allow_locked: bool = False) -> dict[str, Any]:
        """Reset entities and load the requested mission if unlocked."""
        idx = validate_mission_id(raw_idx, fallback=self.current_mission_idx)
        if not force_allow_locked and self.mission_statuses[idx] == "LOCKED":
            self._emit("banner", text="MISSION LOCKED — COMPLETE PREVIOUS MISSION")
            return self.get_snapshot()

        self.current_mission_idx = idx
        spec = MISSIONS[idx]

        self.mission_time = 0.0
        self.damage_taken = 0.0
        self.stealth_kills = 0
        self.parries_landed = 0

        self.player = PlayerState(
            x=spec.player_start_x,
            y=spec.player_start_y,
            facing=1,
            on_ground=True,
            jumps_left=2,
            in_shadow_zone=spec.start_hidden,
            is_shadow_hidden=spec.start_hidden,
            anim_state="crouch_stealth" if spec.start_hidden else "idle",
            pose="ninjaShadow" if spec.start_hidden else "ninjaIdle",
        )
        self.enemies = [
            EnemyState(
                id=i + 1,
                enemy_type=e.enemy_type,
                x=e.x,
                y=e.y,
                start_x=e.x,
                direction=-1,
                hp=float(e.hp),
                max_hp=float(e.hp),
            )
            for i, e in enumerate(spec.enemies)
        ]
        self.boss = BossState(
            name=spec.boss.name,
            x=spec.boss.x,
            y=spec.boss.y,
            facing=-1,
            hp=float(spec.boss.hp),
            max_hp=float(spec.boss.hp),
            fire_wave_enabled=spec.boss.fire_wave_enabled,
            flame_sword=spec.boss.flame_sword,
        )
        self.shurikens.clear()
        self.fire_waves.clear()
        self._emit("mission_loaded", missionId=idx, title=f"{spec.code}: {spec.name}")
        self._emit("banner", text=f"{spec.code}: {spec.name}")
        return self.get_snapshot()

    # -------------------------------------------------------------------------
    # Persistence with cryptographic HMAC integrity verification
    # -------------------------------------------------------------------------
    def export_signed_save(self) -> str:
        """Export tamper-evident JSON progression string."""
        return sign_progress_payload(self.mission_statuses, self.high_score)

    def import_signed_save(self, raw_json: str | None) -> bool:
        """Import and verify saved progression; returns False if invalid/tampered."""
        verified = verify_progress_payload(raw_json)
        if verified is None:
            return False
        self.mission_statuses = list(verified["statuses"])
        self.high_score = int(verified["high_score"])
        return True

    # -------------------------------------------------------------------------
    # Player Actions
    # -------------------------------------------------------------------------
    def _set_player_anim(self, state: str, reset_time: bool = False) -> None:
        p = self.player
        if p.anim_state != state or reset_time:
            p.anim_state = state
            p.anim_time = 0.0

    def _handle_jump(self) -> None:
        p = self.player
        if p.dodge_timer > 0.0:
            return
        if p.jumps_left > 0:
            is_double = not p.on_ground or p.jumps_left == 1
            p.vy = 11.4 if not is_double else 11.8
            p.on_ground = False
            p.jumps_left -= 1
            p.is_flipping = is_double
            self._set_player_anim("flip" if is_double else "jump", reset_time=True)
            self._emit("particles", x=p.x, y=p.y + 0.2, z=0.0, color=0x94A3B8, count=10, speed=3.4)
            self._emit("sfx", sound="jump")

    def _handle_drop_down(self) -> None:
        p = self.player
        if p.y > 0.25 and p.on_ground:
            p.drop_through_timer = 0.24
            p.y = max(0.0, p.y - 0.22)
            p.vy = -2.8
            p.on_ground = False
            p.is_flipping = True
            self._set_player_anim("flip", reset_time=True)
            self._emit("particles", x=p.x, y=p.y + 0.4, z=0.1, color=0x6B21A8, count=10, speed=2.8)
            self._emit("sfx", sound="jump")

    def _handle_dodge(self, move_dir: int) -> None:
        p = self.player
        if p.dodge_cooldown > 0.0 or p.dodge_timer > 0.0:
            return
        if move_dir != 0:
            p.facing = move_dir
        p.dodge_timer = 0.36
        p.dodge_cooldown = 0.58
        p.invuln_timer = max(p.invuln_timer, 0.34)
        p.attack_timer = 0.0
        self._set_player_anim("dodge", reset_time=True)
        self._emit("particles", x=p.x, y=p.y + 0.6, z=0.15, color=0x475569, count=14, speed=4.2)
        self._emit("sfx", sound="dodge")

    def _handle_grapple(self) -> None:
        p = self.player
        if p.grapple_cooldown > 0.0:
            return

        best_plat = None
        best_dist = 999.0
        for plat in self.current_mission.platforms:
            dx = plat.x - p.x
            dy = plat.y - p.y
            if dy > 0.55 and abs(dx) <= 9.2:
                dist = math.hypot(dx, dy)
                if dist < best_dist:
                    best_dist = dist
                    best_plat = plat

        if best_plat is None:
            self._emit("banner", text="NO OVERHEAD RAFTER IN GRAPPLE RANGE")
            return

        old_x, old_y = p.x, p.y + 1.4
        p.grapple_cooldown = 0.85
        p.grapple_timer = 0.26
        p.x = best_plat.x
        p.y = best_plat.y
        p.vy = 1.6
        p.on_ground = True
        p.jumps_left = 2
        p.is_flipping = False
        if abs(best_plat.x - old_x) > 0.2:
            p.facing = 1 if best_plat.x >= old_x else -1
        self._set_player_anim("grapple", reset_time=True)

        self._emit("grapple", fromX=old_x, fromY=old_y, toX=p.x, toY=p.y + 1.2)
        self._emit("particles", x=p.x, y=p.y + 0.8, z=0.2, color=0x38BDF8, count=16, speed=4.8)
        self._emit("sfx", sound="grapple")

    def _toggle_shadow_hidden(self) -> None:
        p = self.player
        if p.is_shadow_hidden:
            p.is_shadow_hidden = False
            self._emit("banner", text="SHADOW MELD RELEASED")
            self._emit("sfx", sound="stealth_off")
            return

        if not p.in_shadow_zone and p.shadow_energy < 20.0:
            self._emit("banner", text="NOT ENOUGH SHADOW ENERGY")
            return

        p.is_shadow_hidden = True
        self._set_player_anim("crouch_stealth", reset_time=True)
        self._emit("particles", x=p.x, y=p.y + 1.0, z=0.2, color=0x9333EA, count=22, speed=4.5)
        self._emit(
            "banner",
            text="SHADOW HIDDEN (INFINITE COVER)" if p.in_shadow_zone else "SHADOW VEIL ACTIVE",
        )
        self._emit("sfx", sound="stealth_on")

    def _perform_katana_slash(self) -> None:
        p = self.player
        if p.attack_timer > 0.0 or p.dodge_timer > 0.0:
            return

        is_ambush = p.is_shadow_hidden
        if is_ambush:
            p.is_shadow_hidden = False
            p.is_ambush_attack = True
            p.attack_duration = 0.36
            p.attack_timer = 0.36
            p.combo_step = 3
            p.vy = 6.2
            p.on_ground = False
            p.is_flipping = True
            self._set_player_anim("ambush_slash", reset_time=True)
            self._emit("particles", x=p.x, y=p.y + 1.4, z=0.3, color=0xC084FC, count=30, speed=7.2)
            self._emit("banner", text="3X SHADOW AMBUSH STRIKE!")
            self._emit("sfx", sound="ambush")
        else:
            p.is_ambush_attack = False
            if p.combo_reset_timer > 0.0:
                p.combo_step = (p.combo_step % 3) + 1
            else:
                p.combo_step = 1
            p.combo_reset_timer = 0.68
            p.attack_duration = 0.28 if p.combo_step < 3 else 0.34
            p.attack_timer = p.attack_duration
            # Slight forward lunge on katana strikes
            p.x = max(WORLD_MIN_X, min(WORLD_MAX_X, p.x + p.facing * 0.42))
            self._set_player_anim(f"slash_{p.combo_step}", reset_time=True)
            self._emit("sfx", sound="slash")

        self._emit(
            "slash_arc",
            x=p.x + p.facing * 1.15,
            y=p.y + 1.42,
            facing=p.facing,
            ambush=is_ambush,
            combo=p.combo_step,
        )

        dmg = 98.0 if is_ambush else (32.0 if p.combo_step == 1 else (36.0 if p.combo_step == 2 else 44.0))
        reach = 3.45 if is_ambush or p.combo_step == 3 else 3.25
        landed_hit = False

        for enemy in self.enemies:
            if not enemy.alive:
                continue
            dx = enemy.x - p.x
            same_side = (dx >= -0.4 and p.facing > 0) or (dx <= 0.4 and p.facing < 0)
            if same_side and abs(dx) <= reach and abs(enemy.y - p.y) < 2.35:
                landed_hit = True
                enemy.hp = max(0.0, enemy.hp - dmg)
                enemy.hit_flash = 0.22
                enemy.stagger_timer = 0.42
                enemy.ai_state = "stagger"
                enemy.state_timer = 0.42
                enemy.x = max(WORLD_MIN_X, min(WORLD_MAX_X, enemy.x + p.facing * 0.95))
                self._emit(
                    "particles",
                    x=enemy.x,
                    y=enemy.y + 1.4,
                    z=0.3,
                    color=0xE879F9 if is_ambush else 0xFACC15,
                    count=22,
                    speed=6.5,
                )
                if not enemy.alive:
                    enemy.ai_state = "dead"
                    enemy.death_timer = 0.0
                    pts = 260 if is_ambush else 110
                    if is_ambush:
                        self.stealth_kills += 1
                    self._add_score(pts)
                    self._emit("sfx", sound="enemy_down")

        boss = self.boss
        if boss is not None and boss.alive:
            dx = boss.x - p.x
            same_side = (dx >= -0.5 and p.facing > 0) or (dx <= 0.5 and p.facing < 0)
            if same_side and abs(dx) <= reach + 0.7 and abs(boss.y - p.y) < 2.9:
                landed_hit = True
                boss.active = True
                boss.hp = max(0.0, boss.hp - dmg)
                boss.hit_flash = 0.22
                if is_ambush or p.combo_step == 3:
                    boss.stagger_timer = 0.5
                    boss.ai_state = "stagger"
                    boss.state_timer = 0.5
                self._add_score(130 if is_ambush else 45)
                self._emit(
                    "particles",
                    x=boss.x,
                    y=boss.y + 1.9,
                    z=0.4,
                    color=0xE879F9 if is_ambush else 0xF97316,
                    count=26,
                    speed=7.4,
                )

        if landed_hit:
            self._emit("sfx", sound="hit")
            if is_ambush or p.combo_step == 3:
                self._emit("camera_shake", intensity=0.45 if is_ambush else 0.24, duration=0.18)
                self._emit("hitstop", duration=0.065 if is_ambush else 0.035)

    def _throw_iron_star(self) -> None:
        p = self.player
        if p.shuriken_cooldown > 0.0 or p.dodge_timer > 0.0:
            return
        if p.shuriken_ammo <= 0:
            self._emit("banner", text="IRON STARS RECHARGING...")
            return

        p.shuriken_ammo -= 1
        p.shuriken_cooldown = 0.22
        p.throw_timer = 0.22
        self._set_player_anim("throw", reset_time=True)
        star = ShurikenState(
            id=self._next_projectile_id,
            x=p.x + p.facing * 0.9,
            y=p.y + 1.5,
            vx=p.facing * 21.0,
        )
        self._next_projectile_id += 1
        self.shurikens.append(star)
        self._emit("sfx", sound="shuriken")

    def _trigger_parry(self) -> None:
        p = self.player
        if p.parry_cooldown > 0.0 or p.dodge_timer > 0.0:
            return
        p.parry_timer = 0.48
        p.parry_cooldown = 0.72
        self._set_player_anim("parry", reset_time=True)
        self._emit(
            "particles",
            x=p.x + p.facing * 0.7,
            y=p.y + 1.5,
            z=0.2,
            color=0x38BDF8,
            count=12,
            speed=3.5,
        )
        self._emit("sfx", sound="parry_stance")

    def _apply_player_damage(self, amount: float, spark_color: int = 0xEF4444) -> None:
        p = self.player
        if p.invuln_timer > 0.0 or p.dodge_timer > 0.0:
            return
        p.hp = max(0.0, p.hp - amount)
        self.damage_taken += amount
        p.invuln_timer = 0.65
        p.hurt_timer = 0.25
        self._set_player_anim("hurt", reset_time=True)
        self._emit("particles", x=p.x, y=p.y + 1.4, z=0.3, color=spark_color, count=16, speed=5.5)
        self._emit("camera_shake", intensity=0.32, duration=0.18)
        self._emit("sfx", sound="player_hurt")

    def _add_score(self, points: int) -> None:
        self.score += max(0, points)
        if self.score > self.high_score:
            self.high_score = self.score

    def _compute_live_objective(self) -> tuple[str, int, int]:
        total = len(self.enemies)
        defeated = sum(1 for e in self.enemies if not e.alive)
        if defeated < total:
            return (f"{self.current_mission.objective_guards} ({defeated}/{total})", defeated, total)
        return (self.current_mission.objective_boss, defeated, total)

    def _compute_rank(self) -> str:
        if self.damage_taken <= 25.0 and (self.stealth_kills >= 1 or self.parries_landed >= 1):
            return "S"
        if self.damage_taken <= 65.0:
            return "A"
        return "B"

    # -------------------------------------------------------------------------
    # Main Simulation Tick
    # -------------------------------------------------------------------------
    def step(self, raw_inputs: Mapping[str, Any] | None) -> dict[str, Any]:
        """Advance game world by one validated frame delta and return snapshot."""
        ctrl: SanitizedInput = sanitize_frame_input(raw_inputs)
        dt = ctrl.dt
        p = self.player

        if ctrl.jump_pressed:
            self._handle_jump()
        if ctrl.drop_pressed:
            self._handle_drop_down()
        if ctrl.dodge_pressed:
            self._handle_dodge(ctrl.move_dir)
        if ctrl.grapple_pressed:
            self._handle_grapple()
        if ctrl.shadow_toggle:
            self._toggle_shadow_hidden()
        if ctrl.slash_pressed:
            self._perform_katana_slash()
        if ctrl.shuriken_pressed:
            self._throw_iron_star()
        if ctrl.parry_pressed:
            self._trigger_parry()

        if dt <= 0.0:
            return self.get_snapshot()

        self.mission_time += dt
        p.anim_time += dt

        # Cooldowns & timers
        if p.attack_timer > 0.0:
            p.attack_timer = max(0.0, p.attack_timer - dt)
        if p.combo_reset_timer > 0.0:
            p.combo_reset_timer = max(0.0, p.combo_reset_timer - dt)
        if p.throw_timer > 0.0:
            p.throw_timer = max(0.0, p.throw_timer - dt)
        if p.dodge_timer > 0.0:
            p.dodge_timer = max(0.0, p.dodge_timer - dt)
        if p.dodge_cooldown > 0.0:
            p.dodge_cooldown = max(0.0, p.dodge_cooldown - dt)
        if p.drop_through_timer > 0.0:
            p.drop_through_timer = max(0.0, p.drop_through_timer - dt)
        if p.parry_timer > 0.0:
            p.parry_timer = max(0.0, p.parry_timer - dt)
        if p.parry_cooldown > 0.0:
            p.parry_cooldown = max(0.0, p.parry_cooldown - dt)
        if p.grapple_timer > 0.0:
            p.grapple_timer = max(0.0, p.grapple_timer - dt)
        if p.grapple_cooldown > 0.0:
            p.grapple_cooldown = max(0.0, p.grapple_cooldown - dt)
        if p.invuln_timer > 0.0:
            p.invuln_timer = max(0.0, p.invuln_timer - dt)
        if p.hurt_timer > 0.0:
            p.hurt_timer = max(0.0, p.hurt_timer - dt)
        if p.shuriken_cooldown > 0.0:
            p.shuriken_cooldown = max(0.0, p.shuriken_cooldown - dt)

        # Regenerate Iron Star pouch
        if p.shuriken_ammo < p.max_shuriken:
            p.shuriken_regen_timer += dt
            if p.shuriken_regen_timer >= 1.7:
                p.shuriken_regen_timer = 0.0
                p.shuriken_ammo += 1

        # Horizontal Movement
        if p.dodge_timer > 0.0:
            p.vx = p.facing * 14.5
        else:
            move_speed = 5.4 if p.is_shadow_hidden else 8.6
            p.vx = ctrl.move_dir * move_speed
            if ctrl.move_dir != 0:
                p.facing = ctrl.move_dir
        p.x = max(WORLD_MIN_X, min(WORLD_MAX_X, p.x + p.vx * dt))

        # Vertical Physics & Platform Landing
        prev_y = p.y
        p.vy -= GRAVITY * dt
        p.y += p.vy * dt
        p.on_ground = False

        if p.y <= 0.0:
            p.y = 0.0
            p.vy = 0.0
            p.on_ground = True
            p.jumps_left = 2
            p.is_flipping = False

        if p.drop_through_timer <= 0.0:
            for plat in self.current_mission.platforms:
                within_x = abs(p.x - plat.x) <= (plat.w * 0.5)
                if within_x and p.vy <= 0.0 and prev_y >= (plat.y - 0.18) and p.y <= plat.y:
                    p.y = plat.y
                    p.vy = 0.0
                    p.on_ground = True
                    p.jumps_left = 2
                    p.is_flipping = False

        # Shadow Cover Zone Check & Energy Balance
        p.in_shadow_zone = any(
            abs(p.x - z.x) <= (z.w * 0.5) and abs(p.y - z.y) <= 1.25
            for z in self.current_mission.shadow_zones
        )

        if p.is_shadow_hidden:
            if not p.in_shadow_zone:
                p.shadow_energy = max(0.0, p.shadow_energy - 20.0 * dt)
                if p.shadow_energy <= 0.0:
                    p.is_shadow_hidden = False
                    self._emit("banner", text="SHADOW ENERGY DEPLETED")
                    self._emit("sfx", sound="stealth_off")
            else:
                p.shadow_energy = min(p.max_shadow, p.shadow_energy + 22.0 * dt)
        elif p.in_shadow_zone:
            p.shadow_energy = min(p.max_shadow, p.shadow_energy + 30.0 * dt)
        else:
            p.shadow_energy = min(p.max_shadow, p.shadow_energy + 7.5 * dt)

        # Resolve Authoritative Animation State for 3D Skeletal Rig
        if p.dodge_timer > 0.0:
            self._set_player_anim("dodge")
        elif p.attack_timer > 0.0:
            self._set_player_anim("ambush_slash" if p.is_ambush_attack else f"slash_{max(1, p.combo_step)}")
        elif p.grapple_timer > 0.0:
            self._set_player_anim("grapple")
        elif p.parry_timer > 0.0:
            self._set_player_anim("parry")
        elif p.throw_timer > 0.0:
            self._set_player_anim("throw")
        elif p.hurt_timer > 0.0:
            self._set_player_anim("hurt")
        elif not p.on_ground:
            self._set_player_anim("flip" if p.is_flipping else "jump")
        elif p.is_shadow_hidden:
            self._set_player_anim("crouch_stealth")
        elif abs(p.vx) > 0.5:
            self._set_player_anim("run")
        else:
            self._set_player_anim("idle")

        # Legacy pose alias preserved for fallback/custom sprite-sheet compatibility
        if p.attack_timer > 0.0 or not p.on_ground:
            p.pose = "ninjaSlash"
        elif p.is_shadow_hidden:
            p.pose = "ninjaShadow"
        else:
            p.pose = "ninjaIdle"

        # Update Shurikens
        surviving_stars: list[ShurikenState] = []
        for star in self.shurikens:
            star.x += star.vx * dt
            star.rotation -= star.vx * dt * 1.4
            star.life -= dt
            hit = False

            for enemy in self.enemies:
                if not hit and enemy.alive:
                    if abs(enemy.x - star.x) < 1.05 and abs((enemy.y + 1.4) - star.y) < 1.55:
                        enemy.hp = max(0.0, enemy.hp - 28.0)
                        enemy.hit_flash = 0.16
                        hit = True
                        self._emit("particles", x=star.x, y=star.y, z=0.2, color=0xFACC15, count=12, speed=4.4)
                        self._emit("sfx", sound="hit")
                        if not enemy.alive:
                            enemy.ai_state = "dead"
                            enemy.death_timer = 0.0
                            self._add_score(115)
                            self._emit("sfx", sound="enemy_down")

            boss = self.boss
            if not hit and boss is not None and boss.alive:
                if abs(boss.x - star.x) < 1.35 and abs((boss.y + 1.8) - star.y) < 2.25:
                    boss.active = True
                    boss.hp = max(0.0, boss.hp - 22.0)
                    boss.hit_flash = 0.16
                    hit = True
                    self._add_score(25)
                    self._emit("particles", x=star.x, y=star.y, z=0.2, color=0xF97316, count=14, speed=5.2)
                    self._emit("sfx", sound="hit")

            if not hit and star.life > 0.0 and (WORLD_MIN_X - 3.0 <= star.x <= WORLD_MAX_X + 3.0):
                surviving_stars.append(star)
        self.shurikens = surviving_stars

        # Update Boss Flaming Fire Waves
        surviving_waves: list[FireWaveState] = []
        for wave in self.fire_waves:
            wave.x += wave.vx * dt
            wave.life -= dt
            if (
                not wave.hit_player
                and abs(p.x - wave.x) < 1.15
                and abs(p.y - wave.y) < 1.35
                and p.dodge_timer <= 0.0
            ):
                wave.hit_player = True
                if p.parry_timer > 0.0:
                    p.shadow_energy = min(p.max_shadow, p.shadow_energy + 18.0)
                    self.parries_landed += 1
                    self._add_score(140)
                    self._emit("particles", x=wave.x, y=wave.y + 0.9, z=0.35, color=0xFDE047, count=24, speed=7.0)
                    self._emit("banner", text="FIRE WAVE DEFLECTED!")
                    self._emit("sfx", sound="parry_clash")
                    wave.life = 0.0
                else:
                    self._apply_player_damage(18.0, spark_color=0xFF6B00)
            if wave.life > 0.0 and (WORLD_MIN_X - 4.0 <= wave.x <= WORLD_MAX_X + 4.0):
                surviving_waves.append(wave)
        self.fire_waves = surviving_waves

        # Update Rival Clan Patrol AI with Telegraphed Windup -> Strike
        for enemy in self.enemies:
            enemy.anim_time += dt
            if not enemy.alive:
                enemy.ai_state = "dead"
                enemy.death_timer = min(1.5, enemy.death_timer + dt)
                continue

            if enemy.hit_flash > 0.0:
                enemy.hit_flash = max(0.0, enemy.hit_flash - dt)

            if enemy.stagger_timer > 0.0:
                enemy.stagger_timer = max(0.0, enemy.stagger_timer - dt)
                enemy.ai_state = "stagger"
                continue

            dist_x = p.x - enemy.x
            can_see = (not p.is_shadow_hidden) and abs(dist_x) < 10.5 and abs(p.y - enemy.y) < 2.4
            enemy.alerted = can_see

            if enemy.ai_state == "windup":
                enemy.state_timer -= dt
                if enemy.state_timer <= 0.0:
                    enemy.ai_state = "attack"
                    enemy.state_timer = 0.28
                    enemy.anim_time = 0.0
                    enemy.cooldown = 1.25
                    # Deliver strike if player still in reach
                    if abs(p.x - enemy.x) <= 2.35 and abs(p.y - enemy.y) < 1.9:
                        if p.parry_timer > 0.0:
                            enemy.stagger_timer = 1.25
                            enemy.ai_state = "stagger"
                            p.shadow_energy = min(p.max_shadow, p.shadow_energy + 22.0)
                            self.parries_landed += 1
                            self._add_score(130)
                            self._emit(
                                "particles",
                                x=p.x + p.facing * 0.85,
                                y=p.y + 1.45,
                                z=0.35,
                                color=0xFEF08A,
                                count=28,
                                speed=7.8,
                            )
                            self._emit("camera_shake", intensity=0.35, duration=0.16)
                            self._emit("hitstop", duration=0.06)
                            self._emit("banner", text="STEEL PARRIED! ENEMY STAGGERED!")
                            self._emit("sfx", sound="parry_clash")
                        else:
                            dmg_in = 15.0 if enemy.enemy_type == "castleGuard" else 12.0
                            self._apply_player_damage(dmg_in, spark_color=0xEF4444)
                continue

            if enemy.ai_state == "attack":
                enemy.state_timer -= dt
                if enemy.state_timer <= 0.0:
                    enemy.ai_state = "chase" if can_see else "patrol"
                    enemy.anim_time = 0.0
                continue

            if enemy.cooldown > 0.0:
                enemy.cooldown = max(0.0, enemy.cooldown - dt)

            if can_see:
                enemy.direction = 1 if dist_x >= 0.0 else -1
                chase_speed = 3.5 if enemy.enemy_type == "castleGuard" else 4.2
                if abs(dist_x) > 1.95:
                    enemy.ai_state = "chase"
                    enemy.x = max(WORLD_MIN_X, min(WORLD_MAX_X, enemy.x + enemy.direction * chase_speed * dt))
                elif enemy.cooldown <= 0.0:
                    enemy.ai_state = "windup"
                    enemy.state_timer = 0.44 if enemy.enemy_type == "rivalGrunt" else 0.52
                    enemy.anim_time = 0.0
                else:
                    enemy.ai_state = "chase"
            else:
                enemy.ai_state = "patrol"
                enemy.x += enemy.direction * 1.65 * dt
                if abs(enemy.x - enemy.start_x) > 3.6:
                    enemy.direction *= -1

        # Update Stage Boss AI (Overhead Cleave + Sweeping Flaming Greatsword Fire Wave)
        boss = self.boss
        if boss is not None:
            boss.anim_time += dt
            if boss.hit_flash > 0.0:
                boss.hit_flash = max(0.0, boss.hit_flash - dt)

            if boss.alive:
                dist_boss = p.x - boss.x
                guards_cleared = all(not e.alive for e in self.enemies)
                if abs(dist_boss) < 13.5 or (guards_cleared and abs(dist_boss) < 18.0):
                    if not boss.active:
                        boss.active = True
                        self._emit("banner", text=boss.name)

                if boss.stagger_timer > 0.0:
                    boss.stagger_timer = max(0.0, boss.stagger_timer - dt)
                    boss.ai_state = "stagger"
                elif boss.ai_state == "windup_cleave":
                    boss.state_timer -= dt
                    if boss.state_timer <= 0.0:
                        boss.ai_state = "attack_cleave"
                        boss.state_timer = 0.34
                        boss.anim_time = 0.0
                        boss.cooldown = 1.45
                        if abs(p.x - boss.x) <= 2.95 and abs(p.y - boss.y) < 2.2:
                            if p.parry_timer > 0.0:
                                boss.stagger_timer = 1.35
                                boss.ai_state = "stagger"
                                p.shadow_energy = min(p.max_shadow, p.shadow_energy + 25.0)
                                self.parries_landed += 1
                                self._add_score(200)
                                self._emit(
                                    "particles",
                                    x=p.x + p.facing * 1.0,
                                    y=p.y + 1.6,
                                    z=0.45,
                                    color=0xFDE047,
                                    count=34,
                                    speed=8.6,
                                )
                                self._emit("camera_shake", intensity=0.5, duration=0.22)
                                self._emit("hitstop", duration=0.075)
                                self._emit("banner", text="WARLORD GREATSWORD PARRIED!")
                                self._emit("sfx", sound="parry_clash")
                            else:
                                self._apply_player_damage(20.0, spark_color=0xF97316)
                elif boss.ai_state == "attack_cleave":
                    boss.state_timer -= dt
                    if boss.state_timer <= 0.0:
                        boss.ai_state = "stalk"
                        boss.anim_time = 0.0
                elif boss.ai_state == "windup_firewave":
                    boss.state_timer -= dt
                    if boss.state_timer <= 0.0:
                        boss.ai_state = "attack_firewave"
                        boss.state_timer = 0.42
                        boss.anim_time = 0.0
                        boss.fire_wave_cooldown = 3.6
                        boss.cooldown = 1.25
                        wave = FireWaveState(
                            id=self._next_wave_id,
                            x=boss.x + boss.facing * 1.6,
                            y=boss.y,
                            vx=boss.facing * 11.2,
                        )
                        self._next_wave_id += 1
                        self.fire_waves.append(wave)
                        self._emit("particles", x=wave.x, y=wave.y + 0.8, z=0.4, color=0xFF5500, count=26, speed=6.8)
                        self._emit("camera_shake", intensity=0.35, duration=0.2)
                        self._emit("sfx", sound="fire_wave")
                elif boss.ai_state == "attack_firewave":
                    boss.state_timer -= dt
                    if boss.state_timer <= 0.0:
                        boss.ai_state = "stalk"
                        boss.anim_time = 0.0
                elif boss.active and not p.is_shadow_hidden:
                    boss.facing = 1 if dist_boss >= 0.0 else -1
                    if boss.cooldown > 0.0:
                        boss.cooldown = max(0.0, boss.cooldown - dt)
                    if boss.fire_wave_cooldown > 0.0:
                        boss.fire_wave_cooldown = max(0.0, boss.fire_wave_cooldown - dt)

                    if boss.fire_wave_enabled and boss.fire_wave_cooldown <= 0.0 and 3.8 <= abs(dist_boss) <= 14.5:
                        boss.ai_state = "windup_firewave"
                        boss.state_timer = 0.62
                        boss.anim_time = 0.0
                        self._emit("particles", x=boss.x + boss.facing * 0.9, y=boss.y + 1.8, z=0.4, color=0xFF6B00, count=16, speed=4.2)
                    elif abs(dist_boss) > 2.55:
                        boss.ai_state = "stalk"
                        boss.x = max(WORLD_MIN_X, min(WORLD_MAX_X, boss.x + boss.facing * 3.2 * dt))
                    elif boss.cooldown <= 0.0:
                        boss.ai_state = "windup_cleave"
                        boss.state_timer = 0.54
                        boss.anim_time = 0.0
                    else:
                        boss.ai_state = "idle"
                else:
                    boss.ai_state = "idle"
            else:
                boss.ai_state = "dead"
                boss.death_timer = min(2.0, boss.death_timer + dt)
                if not boss.defeated_handled:
                    boss.defeated_handled = True
                    self._add_score(650)
                    rank = self._compute_rank()
                    self._emit("particles", x=boss.x, y=boss.y + 2.0, z=0.5, color=0xFACC15, count=54, speed=9.5)
                    self._emit("camera_shake", intensity=0.55, duration=0.32)
                    self._emit("sfx", sound="boss_defeated")

                    self.mission_statuses[self.current_mission_idx] = "COMPLETED"
                    next_idx = self.current_mission_idx + 1
                    next_mission_id = None
                    if next_idx < len(MISSIONS):
                        next_mission_id = next_idx
                        if self.mission_statuses[next_idx] == "LOCKED":
                            self.mission_statuses[next_idx] = "ACTIVE"
                        self._emit(
                            "banner",
                            text=f"{self.current_mission.code} CLEARED! {MISSIONS[next_idx].code} UNLOCKED!",
                        )
                    else:
                        self._emit("banner", text="ALL MISSIONS COMPLETED — MASTER SHINOBI!")

                    self._emit(
                        "mission_completed",
                        missionId=self.current_mission_idx,
                        missionCode=self.current_mission.code,
                        missionName=self.current_mission.name,
                        nextMissionId=next_mission_id,
                        rank=rank,
                        score=self.score,
                        stealthKills=self.stealth_kills,
                        parriesLanded=self.parries_landed,
                        clearTime=round(self.mission_time, 1),
                    )

        # Respawn mission cleanly if player HP hits 0
        if p.hp <= 0.0:
            self._emit("sfx", sound="player_defeated")
            self.load_mission(self.current_mission_idx, force_allow_locked=True)
            self._emit("banner", text="DEFEATED — RESTARTING MISSION")

        return self.get_snapshot()

    def get_snapshot(self) -> dict[str, Any]:
        """Serialize current world state & drain pending events for JS renderer."""
        p = self.player
        boss = self.boss
        events = list(self._pending_events)
        self._pending_events.clear()
        live_obj, guards_down, guards_total = self._compute_live_objective()

        return {
            "missionId": self.current_mission_idx,
            "missionCode": self.current_mission.code,
            "missionName": self.current_mission.name,
            "missionTheme": self.current_mission.theme,
            "missionObjective": live_obj,
            "guardsDown": guards_down,
            "guardsTotal": guards_total,
            "missionStatuses": list(self.mission_statuses),
            "missionTime": round(self.mission_time, 1),
            "score": self.score,
            "highScore": self.high_score,
            "stealthKills": self.stealth_kills,
            "parriesLanded": self.parries_landed,
            "player": {
                "x": round(p.x, 4),
                "y": round(p.y, 4),
                "vx": round(p.vx, 4),
                "vy": round(p.vy, 4),
                "facing": p.facing,
                "onGround": p.on_ground,
                "hp": round(p.hp, 2),
                "maxHp": p.max_hp,
                "shadowEnergy": round(p.shadow_energy, 2),
                "maxShadow": p.max_shadow,
                "shurikenAmmo": p.shuriken_ammo,
                "maxShuriken": p.max_shuriken,
                "inShadowZone": p.in_shadow_zone,
                "isShadowHidden": p.is_shadow_hidden,
                "parryActive": p.parry_timer > 0.0,
                "dodgeActive": p.dodge_timer > 0.0,
                "invuln": p.invuln_timer > 0.0,
                "comboStep": p.combo_step,
                "animState": p.anim_state,
                "animTime": round(p.anim_time, 4),
                "pose": p.pose,
            },
            "enemies": [
                {
                    "id": e.id,
                    "type": e.enemy_type,
                    "x": round(e.x, 4),
                    "y": round(e.y, 4),
                    "dir": e.direction,
                    "hp": round(e.hp, 2),
                    "maxHp": e.max_hp,
                    "alive": e.alive,
                    "aiState": e.ai_state,
                    "animTime": round(e.anim_time, 4),
                    "deathTimer": round(e.death_timer, 4),
                    "hitFlash": e.hit_flash > 0.0,
                    "staggered": e.stagger_timer > 0.0,
                    "alerted": e.alerted,
                }
                for e in self.enemies
            ],
            "boss": None
            if boss is None
            else {
                "name": boss.name,
                "x": round(boss.x, 4),
                "y": round(boss.y, 4),
                "facing": boss.facing,
                "hp": round(boss.hp, 2),
                "maxHp": boss.max_hp,
                "alive": boss.alive,
                "active": boss.active,
                "flameSword": boss.flame_sword,
                "aiState": boss.ai_state,
                "animTime": round(boss.anim_time, 4),
                "deathTimer": round(boss.death_timer, 4),
                "hitFlash": boss.hit_flash > 0.0,
                "staggered": boss.stagger_timer > 0.0,
            },
            "shurikens": [
                {
                    "id": s.id,
                    "x": round(s.x, 4),
                    "y": round(s.y, 4),
                    "rotation": round(s.rotation, 4),
                }
                for s in self.shurikens
            ],
            "fireWaves": [
                {
                    "id": w.id,
                    "x": round(w.x, 4),
                    "y": round(w.y, 4),
                    "dir": 1 if w.vx >= 0.0 else -1,
                    "progress": round(1.0 - (w.life / w.max_life), 3),
                }
                for w in self.fire_waves
            ],
            "events": events,
        }

    def step_json(self, raw_json: str) -> str:
        """Fast JSON string bridge for zero-leak WebAssembly FFI calls."""
        try:
            parsed = json.loads(raw_json) if isinstance(raw_json, str) else {}
        except json.JSONDecodeError:
            parsed = {}
        return json.dumps(self.step(parsed), separators=(",", ":"))
