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
    from .entities import BossState, EnemyState, PlayerState, ShurikenState
    from .missions import MISSIONS, MissionSpec
    from .security import (
        SanitizedInput,
        sanitize_frame_input,
        sign_progress_payload,
        validate_mission_id,
        verify_progress_payload,
    )
except ImportError:  # pragma: no cover - fallback when loaded flat
    from entities import BossState, EnemyState, PlayerState, ShurikenState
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
GRAVITY = 26.0


class ShinobiEngine:
    """Core deterministic simulation engine for Shadow Blade."""

    def __init__(self, initial_mission: int = 1) -> None:
        self.mission_statuses: list[str] = [m.default_status for m in MISSIONS]
        self.current_mission_idx: int = validate_mission_id(initial_mission, fallback=1)
        self.score: int = 0
        self.high_score: int = 0
        self.stealth_kills: int = 0
        self.parries_landed: int = 0
        self._next_projectile_id: int = 1

        self.player: PlayerState = PlayerState()
        self.enemies: list[EnemyState] = []
        self.boss: BossState | None = None
        self.shurikens: list[ShurikenState] = []
        self._pending_events: list[dict[str, Any]] = []

        self.load_mission(self.current_mission_idx)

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

    def load_mission(self, raw_idx: Any, force_allow_locked: bool = False) -> dict[str, Any]:
        """Reset entities and load the requested mission if unlocked."""
        idx = validate_mission_id(raw_idx, fallback=self.current_mission_idx)
        if not force_allow_locked and self.mission_statuses[idx] == "LOCKED":
            self._emit("banner", text="MISSION LOCKED — COMPLETE PREVIOUS MISSION")
            return self.get_snapshot()

        self.current_mission_idx = idx
        spec = MISSIONS[idx]

        self.player = PlayerState(x=-16.0, y=0.0, facing=1)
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
        )
        self.shurikens.clear()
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
    def _handle_jump(self) -> None:
        p = self.player
        if p.jumps_left > 0:
            p.vy = 11.3
            p.on_ground = False
            p.jumps_left -= 1
            self._emit("particles", x=p.x, y=p.y + 0.2, z=0.0, color=0x94A3B8, count=9, speed=3.2)
            self._emit("sfx", sound="jump")

    def _handle_grapple(self) -> None:
        p = self.player
        if p.grapple_cooldown > 0.0:
            return

        # Locate nearest overhead rooftop or ceiling rafter within grapple reach
        best_plat = None
        best_dist = 999.0
        for plat in self.current_mission.platforms:
            dx = plat.x - p.x
            dy = plat.y - p.y
            if dy > 0.55 and abs(dx) <= 8.8:
                dist = math.hypot(dx, dy)
                if dist < best_dist:
                    best_dist = dist
                    best_plat = plat

        if best_plat is None:
            self._emit("banner", text="NO OVERHEAD RAFTER IN GRAPPLE RANGE")
            return

        old_x, old_y = p.x, p.y + 1.4
        p.grapple_cooldown = 0.9
        p.x = best_plat.x
        p.y = best_plat.y
        p.vy = 1.8
        p.on_ground = True
        p.jumps_left = 2
        if abs(best_plat.x - old_x) > 0.2:
            p.facing = 1 if best_plat.x >= old_x else -1

        self._emit(
            "grapple",
            fromX=old_x,
            fromY=old_y,
            toX=p.x,
            toY=p.y + 1.2,
        )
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
        self._emit("particles", x=p.x, y=p.y + 1.2, z=0.2, color=0x9333EA, count=22, speed=4.5)
        self._emit(
            "banner",
            text="SHADOW HIDDEN (INFINITE COVER)" if p.in_shadow_zone else "SHADOW VEIL ACTIVE",
        )
        self._emit("sfx", sound="stealth_on")

    def _perform_katana_slash(self) -> None:
        p = self.player
        if p.attack_timer > 0.0:
            return
        p.attack_timer = 0.32

        is_ambush = p.is_shadow_hidden
        if is_ambush:
            p.is_shadow_hidden = False
            p.vy = 6.3
            p.on_ground = False
            self._emit("particles", x=p.x, y=p.y + 1.4, z=0.3, color=0xC084FC, count=28, speed=7.0)
            self._emit("banner", text="3X SHADOW AMBUSH STRIKE!")
            self._emit("sfx", sound="ambush")
        else:
            self._emit("sfx", sound="slash")

        self._emit(
            "slash_arc",
            x=p.x + p.facing * 1.15,
            y=p.y + 1.45,
            facing=p.facing,
            ambush=is_ambush,
        )

        dmg = 96.0 if is_ambush else 34.0
        reach = 3.3

        for enemy in self.enemies:
            if not enemy.alive:
                continue
            dx = enemy.x - p.x
            same_side = (dx >= -0.35 and p.facing > 0) or (dx <= 0.35 and p.facing < 0)
            if same_side and abs(dx) <= reach and abs(enemy.y - p.y) < 2.25:
                enemy.hp = max(0.0, enemy.hp - dmg)
                enemy.hit_flash = 0.2
                enemy.stagger_timer = 0.35
                enemy.x = max(WORLD_MIN_X, min(WORLD_MAX_X, enemy.x + p.facing * 0.9))
                self._emit(
                    "particles",
                    x=enemy.x,
                    y=enemy.y + 1.5,
                    z=0.3,
                    color=0xE879F9 if is_ambush else 0xFACC15,
                    count=18,
                    speed=6.0,
                )
                if not enemy.alive:
                    pts = 250 if is_ambush else 100
                    if is_ambush:
                        self.stealth_kills += 1
                    self._add_score(pts)
                    self._emit("sfx", sound="enemy_down")

        boss = self.boss
        if boss is not None and boss.alive:
            dx = boss.x - p.x
            same_side = (dx >= -0.45 and p.facing > 0) or (dx <= 0.45 and p.facing < 0)
            if same_side and abs(dx) <= reach + 0.65 and abs(boss.y - p.y) < 2.85:
                boss.hp = max(0.0, boss.hp - dmg)
                boss.hit_flash = 0.2
                boss.stagger_timer = 0.25 if not is_ambush else 0.55
                self._add_score(120 if is_ambush else 40)
                self._emit(
                    "particles",
                    x=boss.x,
                    y=boss.y + 2.0,
                    z=0.4,
                    color=0xE879F9 if is_ambush else 0xF97316,
                    count=24,
                    speed=7.0,
                )

    def _throw_iron_star(self) -> None:
        p = self.player
        if p.shuriken_cooldown > 0.0:
            return
        if p.shuriken_ammo <= 0:
            self._emit("banner", text="IRON STARS RECHARGING...")
            return

        p.shuriken_ammo -= 1
        p.shuriken_cooldown = 0.22
        star = ShurikenState(
            id=self._next_projectile_id,
            x=p.x + p.facing * 0.9,
            y=p.y + 1.52,
            vx=p.facing * 20.5,
        )
        self._next_projectile_id += 1
        self.shurikens.append(star)
        self._emit("sfx", sound="shuriken")

    def _trigger_parry(self) -> None:
        p = self.player
        if p.parry_cooldown > 0.0:
            return
        p.parry_timer = 0.45
        p.parry_cooldown = 0.72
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

    def _add_score(self, points: int) -> None:
        self.score += max(0, points)
        if self.score > self.high_score:
            self.high_score = self.score

    # -------------------------------------------------------------------------
    # Main Simulation Tick
    # -------------------------------------------------------------------------
    def step(self, raw_inputs: Mapping[str, Any] | None) -> dict[str, Any]:
        """Advance game world by one validated frame delta and return snapshot."""
        ctrl: SanitizedInput = sanitize_frame_input(raw_inputs)
        dt = ctrl.dt
        p = self.player

        # Trigger discrete frame actions prior to integration
        if ctrl.jump_pressed:
            self._handle_jump()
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

        # Cooldowns
        if p.attack_timer > 0.0:
            p.attack_timer = max(0.0, p.attack_timer - dt)
        if p.parry_timer > 0.0:
            p.parry_timer = max(0.0, p.parry_timer - dt)
        if p.parry_cooldown > 0.0:
            p.parry_cooldown = max(0.0, p.parry_cooldown - dt)
        if p.grapple_cooldown > 0.0:
            p.grapple_cooldown = max(0.0, p.grapple_cooldown - dt)
        if p.invuln_timer > 0.0:
            p.invuln_timer = max(0.0, p.invuln_timer - dt)
        if p.shuriken_cooldown > 0.0:
            p.shuriken_cooldown = max(0.0, p.shuriken_cooldown - dt)

        # Regenerate Iron Star pouch slowly
        if p.shuriken_ammo < p.max_shuriken:
            p.shuriken_regen_timer += dt
            if p.shuriken_regen_timer >= 1.75:
                p.shuriken_regen_timer = 0.0
                p.shuriken_ammo += 1

        # Horizontal movement
        move_speed = 5.3 if p.is_shadow_hidden else 8.3
        p.vx = ctrl.move_dir * move_speed
        if ctrl.move_dir != 0:
            p.facing = ctrl.move_dir
        p.x = max(WORLD_MIN_X, min(WORLD_MAX_X, p.x + p.vx * dt))

        # Vertical physics & one-way rooftop / rafter platform landing
        prev_y = p.y
        p.vy -= GRAVITY * dt
        p.y += p.vy * dt
        p.on_ground = False

        if p.y <= 0.0:
            p.y = 0.0
            p.vy = 0.0
            p.on_ground = True
            p.jumps_left = 2

        for plat in self.current_mission.platforms:
            within_x = abs(p.x - plat.x) <= (plat.w * 0.5)
            if within_x and p.vy <= 0.0 and prev_y >= (plat.y - 0.18) and p.y <= plat.y:
                p.y = plat.y
                p.vy = 0.0
                p.on_ground = True
                p.jumps_left = 2

        # Shadow cover zone check & energy balance
        p.in_shadow_zone = any(
            abs(p.x - z.x) <= (z.w * 0.5) and abs(p.y - z.y) <= 1.25
            for z in self.current_mission.shadow_zones
        )

        if p.is_shadow_hidden:
            if not p.in_shadow_zone:
                p.shadow_energy = max(0.0, p.shadow_energy - 21.0 * dt)
                if p.shadow_energy <= 0.0:
                    p.is_shadow_hidden = False
                    self._emit("banner", text="SHADOW ENERGY DEPLETED")
                    self._emit("sfx", sound="stealth_off")
            else:
                p.shadow_energy = min(p.max_shadow, p.shadow_energy + 20.0 * dt)
        elif p.in_shadow_zone:
            p.shadow_energy = min(p.max_shadow, p.shadow_energy + 30.0 * dt)
        else:
            p.shadow_energy = min(p.max_shadow, p.shadow_energy + 7.0 * dt)

        # Active sprite pose selection
        if p.attack_timer > 0.0:
            p.pose = "ninjaSlash"
        elif p.is_shadow_hidden:
            p.pose = "ninjaShadow"
        elif not p.on_ground:
            p.pose = "ninjaSlash"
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
                        self._emit("particles", x=star.x, y=star.y, z=0.2, color=0xFACC15, count=10, speed=4.2)
                        self._emit("sfx", sound="hit")
                        if not enemy.alive:
                            self._add_score(110)
                            self._emit("sfx", sound="enemy_down")

            boss = self.boss
            if not hit and boss is not None and boss.alive:
                if abs(boss.x - star.x) < 1.35 and abs((boss.y + 1.8) - star.y) < 2.25:
                    boss.hp = max(0.0, boss.hp - 22.0)
                    boss.hit_flash = 0.16
                    hit = True
                    self._add_score(25)
                    self._emit("particles", x=star.x, y=star.y, z=0.2, color=0xF97316, count=12, speed=5.0)
                    self._emit("sfx", sound="hit")

            if not hit and star.life > 0.0 and (WORLD_MIN_X - 3.0 <= star.x <= WORLD_MAX_X + 3.0):
                surviving_stars.append(star)
        self.shurikens = surviving_stars

        # Update Rival Clan Patrol AI
        for enemy in self.enemies:
            if not enemy.alive:
                continue
            if enemy.hit_flash > 0.0:
                enemy.hit_flash = max(0.0, enemy.hit_flash - dt)
            if enemy.stagger_timer > 0.0:
                enemy.stagger_timer = max(0.0, enemy.stagger_timer - dt)
                continue

            dist_x = p.x - enemy.x
            can_see = (not p.is_shadow_hidden) and abs(dist_x) < 10.0 and abs(p.y - enemy.y) < 2.2
            enemy.alerted = can_see

            if can_see:
                enemy.direction = 1 if dist_x >= 0.0 else -1
                chase_speed = 3.4 if enemy.enemy_type == "castleGuard" else 4.0
                if abs(dist_x) > 1.85:
                    enemy.x += enemy.direction * chase_speed * dt
                else:
                    enemy.cooldown -= dt
                    if enemy.cooldown <= 0.0:
                        enemy.cooldown = 1.35
                        if p.parry_timer > 0.0:
                            enemy.stagger_timer = 1.15
                            p.shadow_energy = min(p.max_shadow, p.shadow_energy + 22.0)
                            self.parries_landed += 1
                            self._add_score(120)
                            self._emit(
                                "particles",
                                x=p.x + p.facing * 0.85,
                                y=p.y + 1.5,
                                z=0.3,
                                color=0xFEF08A,
                                count=22,
                                speed=7.0,
                            )
                            self._emit("banner", text="BLADE PARRIED! ENEMY STAGGERED!")
                            self._emit("sfx", sound="parry_clash")
                        elif p.invuln_timer <= 0.0:
                            dmg_in = 15.0 if enemy.enemy_type == "castleGuard" else 12.0
                            p.hp = max(0.0, p.hp - dmg_in)
                            p.invuln_timer = 0.62
                            self._emit("particles", x=p.x, y=p.y + 1.4, z=0.3, color=0xEF4444, count=14, speed=5.0)
                            self._emit("sfx", sound="player_hurt")
            else:
                # Peaceful patrol while player is hidden in rafters / shadow cover
                enemy.x += enemy.direction * 1.65 * dt
                if abs(enemy.x - enemy.start_x) > 3.5:
                    enemy.direction *= -1

        # Update Stage Boss AI
        boss = self.boss
        if boss is not None:
            if boss.hit_flash > 0.0:
                boss.hit_flash = max(0.0, boss.hit_flash - dt)

            if boss.alive:
                dist_boss = p.x - boss.x
                if abs(dist_boss) < 13.0:
                    boss.active = True

                if boss.stagger_timer > 0.0:
                    boss.stagger_timer = max(0.0, boss.stagger_timer - dt)
                elif boss.active and not p.is_shadow_hidden:
                    b_dir = 1 if dist_boss >= 0.0 else -1
                    boss.facing = b_dir
                    if abs(dist_boss) > 2.45:
                        boss.x = max(WORLD_MIN_X, min(WORLD_MAX_X, boss.x + b_dir * 3.15 * dt))
                    else:
                        boss.cooldown -= dt
                        if boss.cooldown <= 0.0:
                            boss.cooldown = 1.55
                            if p.parry_timer > 0.0:
                                boss.stagger_timer = 1.3
                                p.shadow_energy = min(p.max_shadow, p.shadow_energy + 25.0)
                                self.parries_landed += 1
                                self._add_score(180)
                                self._emit(
                                    "particles",
                                    x=p.x + p.facing * 1.0,
                                    y=p.y + 1.6,
                                    z=0.4,
                                    color=0xFDE047,
                                    count=30,
                                    speed=8.0,
                                )
                                self._emit("banner", text="WARLORD GREATSWORD PARRIED!")
                                self._emit("sfx", sound="parry_clash")
                            elif p.invuln_timer <= 0.0:
                                p.hp = max(0.0, p.hp - 20.0)
                                p.invuln_timer = 0.72
                                self._emit("particles", x=p.x, y=p.y + 1.4, z=0.4, color=0xF97316, count=20, speed=6.0)
                                self._emit("sfx", sound="player_hurt")
            elif not boss.defeated_handled:
                boss.defeated_handled = True
                self._add_score(600)
                self._emit("particles", x=boss.x, y=boss.y + 2.0, z=0.5, color=0xFACC15, count=48, speed=9.0)
                self._emit("sfx", sound="boss_defeated")

                self.mission_statuses[self.current_mission_idx] = "COMPLETED"
                next_idx = self.current_mission_idx + 1
                if next_idx < len(MISSIONS) and self.mission_statuses[next_idx] == "LOCKED":
                    self.mission_statuses[next_idx] = "ACTIVE"
                    self._emit(
                        "banner",
                        text=f"{self.current_mission.code} COMPLETED! {MISSIONS[next_idx].code} UNLOCKED!",
                    )
                else:
                    self._emit("banner", text="ALL MISSIONS COMPLETED — MASTER SHINOBI!")

                self._emit("mission_completed", missionId=self.current_mission_idx)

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

        return {
            "missionId": self.current_mission_idx,
            "missionCode": self.current_mission.code,
            "missionName": self.current_mission.name,
            "missionObjective": self.current_mission.objective,
            "missionStatuses": list(self.mission_statuses),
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
                "invuln": p.invuln_timer > 0.0,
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
            "events": events,
        }

    def step_json(self, raw_json: str) -> str:
        """Fast JSON string bridge for zero-leak WebAssembly FFI calls."""
        try:
            parsed = json.loads(raw_json) if isinstance(raw_json, str) else {}
        except json.JSONDecodeError:
            parsed = {}
        return json.dumps(self.step(parsed), separators=(",", ":"))
