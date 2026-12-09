# Copyright 2026 HemalTharakaeEranga
# SPDX-License-Identifier: Apache-2.0
"""Mutable runtime entity and animation state models for the Python game engine."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass
class PlayerState:
    """Protagonist (Shadow Ninja) physics, combat, stealth, and animation state."""

    x: float = -17.5
    y: float = 0.0
    vx: float = 0.0
    vy: float = 0.0
    facing: int = 1
    on_ground: bool = True
    jumps_left: int = 2
    hp: float = 100.0
    max_hp: float = 100.0
    shadow_energy: float = 100.0
    max_shadow: float = 100.0
    shuriken_ammo: int = 5
    max_shuriken: int = 5
    shuriken_regen_timer: float = 0.0
    shuriken_cooldown: float = 0.0
    in_shadow_zone: bool = False
    is_shadow_hidden: bool = False
    attack_timer: float = 0.0
    attack_duration: float = 0.30
    combo_step: int = 0
    combo_reset_timer: float = 0.0
    is_ambush_attack: bool = False
    throw_timer: float = 0.0
    dodge_timer: float = 0.0
    dodge_cooldown: float = 0.0
    drop_through_timer: float = 0.0
    parry_timer: float = 0.0
    parry_cooldown: float = 0.0
    grapple_timer: float = 0.0
    grapple_cooldown: float = 0.0
    invuln_timer: float = 0.0
    hurt_timer: float = 0.0
    is_flipping: bool = False
    anim_state: str = "idle"
    anim_time: float = 0.0
    pose: str = "ninjaIdle"


@dataclass
class EnemyState:
    """Rival Clan patrol ninja or Castle Guard samurai state."""

    id: int
    enemy_type: str
    x: float
    y: float
    start_x: float
    direction: int = -1
    hp: float = 65.0
    max_hp: float = 65.0
    cooldown: float = 0.45
    ai_state: str = "patrol"  # patrol, chase, windup, attack, stagger, dead
    state_timer: float = 0.0
    anim_time: float = 0.0
    stagger_timer: float = 0.0
    hit_flash: float = 0.0
    death_timer: float = 0.0
    alerted: bool = False

    @property
    def alive(self) -> bool:
        return self.hp > 0.0


@dataclass
class BossState:
    """Stage Warlord / Rogue Clan Leader state."""

    name: str
    x: float
    y: float
    facing: int = -1
    hp: float = 280.0
    max_hp: float = 280.0
    fire_wave_enabled: bool = False
    flame_sword: bool = False
    cooldown: float = 1.0
    fire_wave_cooldown: float = 2.6
    ai_state: str = "idle"  # idle, stalk, windup_cleave, attack_cleave, windup_firewave, attack_firewave, stagger, dead
    state_timer: float = 0.0
    anim_time: float = 0.0
    stagger_timer: float = 0.0
    hit_flash: float = 0.0
    death_timer: float = 0.0
    active: bool = False
    defeated_handled: bool = False

    @property
    def alive(self) -> bool:
        return self.hp > 0.0


@dataclass
class ShurikenState:
    """Active thrown Iron Star projectile."""

    id: int
    x: float
    y: float
    vx: float
    rotation: float = 0.0
    life: float = 1.45


@dataclass
class FireWaveState:
    """Sweeping flaming greatsword wave launched by the Rogue Clan Leader."""

    id: int
    x: float
    y: float
    vx: float
    life: float = 2.15
    max_life: float = 2.15
    hit_player: bool = False
