# Copyright 2026 HemalTharakaeEranga
# SPDX-License-Identifier: Apache-2.0
"""Immutable 3D stage, platform, shadow-zone, and enemy layout specifications."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class PlatformSpec:
    """Elevated rooftop, ceiling rafter, bamboo canopy, or sanctum dais platform."""

    x: float
    y: float
    w: float
    h: float
    shadow: bool = False


@dataclass(frozen=True)
class ShadowZoneSpec:
    """Dark stealth cover area granting infinite Shadow Meld regeneration."""

    x: float
    y: float
    w: float


@dataclass(frozen=True)
class EnemySpawnSpec:
    """Initial rival clan patrol unit specification."""

    enemy_type: str
    x: float
    y: float
    hp: int


@dataclass(frozen=True)
class BossSpawnSpec:
    """Stage warlord / clan leader boss encounter specification."""

    name: str
    x: float
    y: float
    hp: int
    fire_wave_enabled: bool = False
    flame_sword: bool = False


@dataclass(frozen=True)
class MissionSpec:
    """Complete immutable configuration for a playable mission."""

    id: int
    code: str
    name: str
    theme: str
    subtitle: str
    objective_guards: str
    objective_boss: str
    desc: str
    default_status: str
    card_image: str
    backdrop_image: str
    sky_color: int
    fog_color: int
    floor_color: int
    pillar_color: int
    lantern_color: int
    player_start_x: float
    player_start_y: float
    start_hidden: bool
    platforms: tuple[PlatformSpec, ...]
    shadow_zones: tuple[ShadowZoneSpec, ...]
    enemies: tuple[EnemySpawnSpec, ...]
    boss: BossSpawnSpec

    def to_metadata_dict(self, current_status: str) -> dict:
        """Serialize static level geometry and UI metadata for the 3D renderer."""
        return {
            "id": self.id,
            "code": self.code,
            "name": self.name,
            "theme": self.theme,
            "subtitle": self.subtitle,
            "objective": self.objective_guards,
            "desc": self.desc,
            "status": current_status,
            "cardImage": self.card_image,
            "backdropImage": self.backdrop_image,
            "skyColor": self.sky_color,
            "fogColor": self.fog_color,
            "floorColor": self.floor_color,
            "pillarColor": self.pillar_color,
            "lanternColor": self.lantern_color,
            "platforms": [
                {"x": p.x, "y": p.y, "w": p.w, "h": p.h, "shadow": p.shadow}
                for p in self.platforms
            ],
            "shadowZones": [
                {"x": z.x, "y": z.y, "w": z.w}
                for z in self.shadow_zones
            ],
            "bossFlameSword": self.boss.flame_sword,
        }


MISSIONS: tuple[MissionSpec, ...] = (
    MissionSpec(
        id=0,
        code="MISSION 01",
        name="THE INFILTRATION",
        theme="courtyard",
        subtitle="Infiltrate the Inner Courtyard.",
        objective_guards="Drop from rooftop [S] & ambush courtyard patrols",
        objective_boss="Duel & defeat the Outpost Commander at the Inner Gate",
        desc="Begin perched on the rain-slicked pagoda rooftop. Drop into the moonlit bamboo courtyard, ambush patrolling guards, and defeat the Outpost Commander.",
        default_status="ACTIVE",
        card_image="assets/ui/card_mission_01.jpg",
        backdrop_image="assets/backgrounds/mission_01_bg.jpg",
        sky_color=0x070E1A,
        fog_color=0x0C1726,
        floor_color=0x232B38,
        pillar_color=0x191F2C,
        lantern_color=0xFF8C24,
        player_start_x=-17.5,
        player_start_y=3.6,
        start_hidden=True,
        platforms=(
            PlatformSpec(x=-17.5, y=3.6, w=6.0, h=0.45, shadow=True),
            PlatformSpec(x=-6.0, y=3.2, w=6.2, h=0.4, shadow=True),
            PlatformSpec(x=5.5, y=3.6, w=6.4, h=0.4, shadow=True),
            PlatformSpec(x=16.0, y=3.3, w=5.6, h=0.4, shadow=True),
        ),
        shadow_zones=(
            ShadowZoneSpec(x=-17.5, y=3.6, w=6.0),
            ShadowZoneSpec(x=-6.0, y=3.2, w=6.2),
            ShadowZoneSpec(x=5.5, y=3.6, w=6.4),
            ShadowZoneSpec(x=16.0, y=3.3, w=5.6),
        ),
        enemies=(
            EnemySpawnSpec(enemy_type="rivalGrunt", x=-8.5, y=0.0, hp=65),
            EnemySpawnSpec(enemy_type="rivalGrunt", x=1.0, y=0.0, hp=65),
            EnemySpawnSpec(enemy_type="castleGuard", x=10.5, y=0.0, hp=105),
        ),
        boss=BossSpawnSpec(
            name="OUTPOST COMMANDER",
            x=22.0,
            y=0.0,
            hp=220,
            fire_wave_enabled=False,
            flame_sword=False,
        ),
    ),
    MissionSpec(
        id=1,
        code="MISSION 02",
        name="CASTLE INTRUSION",
        theme="castle",
        subtitle="Locate and assassinate the Rogue Clan Leader.",
        objective_guards="Clear Castle Hall guards using rafters [E] & Shadow Meld [C]",
        objective_boss="Dodge [Q] flaming waves & slay the Rogue Clan Leader",
        desc="Breach the Warlord's grand tatami hall. Climb into dark wooden ceiling rafters, parry armored samurai, and survive the Rogue Clan Leader's flaming greatsword.",
        default_status="LOCKED",
        card_image="assets/ui/card_mission_02.jpg",
        backdrop_image="assets/backgrounds/mission_02_bg.jpg",
        sky_color=0x110B12,
        fog_color=0x1A111C,
        floor_color=0x4A3828,
        pillar_color=0x261711,
        lantern_color=0xFF3B14,
        player_start_x=-17.5,
        player_start_y=0.0,
        start_hidden=False,
        platforms=(
            PlatformSpec(x=-11.0, y=2.9, w=6.6, h=0.35, shadow=True),
            PlatformSpec(x=0.0, y=4.0, w=7.6, h=0.35, shadow=True),
            PlatformSpec(x=11.0, y=2.9, w=6.6, h=0.35, shadow=True),
            PlatformSpec(x=21.5, y=0.65, w=8.2, h=0.65, shadow=False),
        ),
        shadow_zones=(
            ShadowZoneSpec(x=-17.5, y=0.0, w=4.8),
            ShadowZoneSpec(x=-11.0, y=2.9, w=6.6),
            ShadowZoneSpec(x=0.0, y=4.0, w=7.6),
            ShadowZoneSpec(x=11.0, y=2.9, w=6.6),
        ),
        enemies=(
            EnemySpawnSpec(enemy_type="rivalGrunt", x=-5.0, y=0.0, hp=75),
            EnemySpawnSpec(enemy_type="castleGuard", x=4.5, y=0.0, hp=115),
            EnemySpawnSpec(enemy_type="rivalGrunt", x=13.0, y=0.0, hp=75),
        ),
        boss=BossSpawnSpec(
            name="BOSS: ROGUE CLAN LEADER",
            x=22.5,
            y=0.65,
            hp=280,
            fire_wave_enabled=True,
            flame_sword=True,
        ),
    ),
    MissionSpec(
        id=2,
        code="MISSION 03",
        name="FOREST ESCAPE",
        theme="forest",
        subtitle="Flee the bamboo gorge before dawn.",
        objective_guards="Break through the bridge ambush patrols",
        objective_boss="Defeat the Enraged Demon Warlord & escape before dawn",
        desc="Sprint across the moonlit bamboo gorge rope bridge while hunted by elite clan assassins. Master blade parries and aerial flips to slay the Enraged Demon Warlord.",
        default_status="LOCKED",
        card_image="assets/ui/card_mission_03.jpg",
        backdrop_image="assets/backgrounds/mission_03_bg.jpg",
        sky_color=0x051316,
        fog_color=0x091F24,
        floor_color=0x2D2622,
        pillar_color=0x0F2B23,
        lantern_color=0x38BDF8,
        player_start_x=-17.5,
        player_start_y=0.0,
        start_hidden=False,
        platforms=(
            PlatformSpec(x=-10.0, y=2.8, w=6.0, h=0.35, shadow=True),
            PlatformSpec(x=1.0, y=3.7, w=6.8, h=0.35, shadow=True),
            PlatformSpec(x=12.0, y=2.8, w=6.0, h=0.35, shadow=True),
        ),
        shadow_zones=(
            ShadowZoneSpec(x=-17.0, y=0.0, w=5.0),
            ShadowZoneSpec(x=-10.0, y=2.8, w=6.0),
            ShadowZoneSpec(x=1.0, y=3.7, w=6.8),
            ShadowZoneSpec(x=12.0, y=2.8, w=6.0),
        ),
        enemies=(
            EnemySpawnSpec(enemy_type="castleGuard", x=-3.5, y=0.0, hp=120),
            EnemySpawnSpec(enemy_type="rivalGrunt", x=6.0, y=0.0, hp=85),
            EnemySpawnSpec(enemy_type="castleGuard", x=14.0, y=0.0, hp=120),
        ),
        boss=BossSpawnSpec(
            name="BOSS: ENRAGED DEMON WARLORD",
            x=23.0,
            y=0.0,
            hp=340,
            fire_wave_enabled=True,
            flame_sword=True,
        ),
    ),
)
