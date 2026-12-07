# Copyright 2026 HemalTharakaeEranga
# SPDX-License-Identifier: Apache-2.0
"""Mutable runtime entity state models for the Python game engine."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass
class PlayerState:
    """Protagonist (Shadow Ninja) physics, combat, and stealth state."""

    x: float = -16.0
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
    parry_timer: float = 0.0
    parry_cooldown: float = 0.0
    grapple_cooldown: float = 0.0
    invuln_timer: float = 0.0
    pose: str = "ninjaIdle"


@dataclass
class EnemyState:
    """Rival Clan patrol ninja state."""

    id: int
    enemy_type: str
    x: float
    y: float
    start_x: float
    direction: int = -1
    hp: float = 60.0
    max_hp: float = 60.0
    cooldown: float = 0.4
    stagger_timer: float = 0.0
    hit_flash: float = 0.0
    alerted: bool = False

    @property
    def alive(self) -> bool:
        return self.hp > 0.0


@dataclass
class BossState:
    """Final Boss (Rogue Clan Leader / Warlord) state."""

    name: str
    x: float
    y: float
    facing: int = -1
    hp: float = 280.0
    max_hp: float = 280.0
    cooldown: float = 1.1
    stagger_timer: float = 0.0
    hit_flash: float = 0.0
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
