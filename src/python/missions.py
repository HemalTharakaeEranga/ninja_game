# Copyright 2026 HemalTharakaeEranga
# SPDX-License-Identifier: Apache-2.0
"""Immutable 3D stage, platform, shadow-zone, and enemy layout specifications."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class PlatformSpec:
    """Elevated rooftop, ceiling rafter, or sanctum dais platform."""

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


@dataclass(frozen=True)
class MissionSpec:
    """Complete immutable configuration for a playable mission."""

    id: int
    code: str
    name: str
    subtitle: str
    objective: str
    desc: str
    default_status: str
    card_image: str
    backdrop_image: str
    sky_color: int
    fog_color: int
    floor_color: int
    pillar_color: int
    lantern_color: int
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
            "subtitle": self.subtitle,
            "objective": self.objective,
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
        }


MISSIONS: tuple[MissionSpec, ...] = (
    MissionSpec(
        id=0,
        code="MISSION 01",
        name="THE INFILTRATION",
        subtitle="Approach the Outpost stealthily.",
        objective="Grapple [E] or Jump [W] across pagoda eaves • Ambush patrols & Outpost Commander",
        desc="Leap across rain-slicked moonlit pagoda rooftops, vanish beneath dark temple eaves, and eliminate the Outpost Commander.",
        default_status="COMPLETED",
        card_image="assets/ui/card_mission_01.jpg",
        backdrop_image="assets/backgrounds/mission_01_bg.jpg",
        sky_color=0x070D19,
        fog_color=0x0B1526,
        floor_color=0x1E293B,
        pillar_color=0x161E2E,
        lantern_color=0xFF7B00,
        platforms=(
            PlatformSpec(x=-12.0, y=2.3, w=6.5, h=0.4, shadow=True),
            PlatformSpec(x=-3.0, y=3.6, w=6.0, h=0.4, shadow=False),
            PlatformSpec(x=6.0, y=2.5, w=6.5, h=0.4, shadow=True),
            PlatformSpec(x=15.0, y=3.9, w=6.0, h=0.4, shadow=True),
        ),
        shadow_zones=(
            ShadowZoneSpec(x=-18.0, y=0.0, w=5.0),
            ShadowZoneSpec(x=-12.0, y=2.3, w=6.5),
            ShadowZoneSpec(x=6.0, y=2.5, w=6.5),
            ShadowZoneSpec(x=15.0, y=3.9, w=6.0),
        ),
        enemies=(
            EnemySpawnSpec(enemy_type="rivalGrunt", x=-6.0, y=0.0, hp=60),
            EnemySpawnSpec(enemy_type="rivalGrunt", x=3.0, y=0.0, hp=60),
            EnemySpawnSpec(enemy_type="castleGuard", x=11.0, y=0.0, hp=100),
        ),
        boss=BossSpawnSpec(name="OUTPOST COMMANDER", x=22.0, y=0.0, hp=220),
    ),
    MissionSpec(
        id=1,
        code="MISSION 02",
        name="CASTLE INTRUSION",
        subtitle="Locate and assassinate the warlord.",
        objective="Hide in upper rafters [C] • Grapple [E] • Defeat Rival Ninjas & Rogue Clan Leader",
        desc="Infiltrate the Warlord's indoor tatami hall. Climb into dark ceiling rafters [C] to vanish and duel the Rogue Clan Leader.",
        default_status="ACTIVE",
        card_image="assets/ui/card_mission_02.jpg",
        backdrop_image="assets/backgrounds/mission_02_bg.jpg",
        sky_color=0x110C14,
        fog_color=0x1A121E,
        floor_color=0x3F2E21,
        pillar_color=0x221510,
        lantern_color=0xFF3D00,
        platforms=(
            PlatformSpec(x=-11.0, y=2.7, w=6.5, h=0.35, shadow=True),
            PlatformSpec(x=0.0, y=3.9, w=7.5, h=0.35, shadow=True),
            PlatformSpec(x=11.0, y=2.7, w=6.5, h=0.35, shadow=True),
            PlatformSpec(x=21.0, y=0.7, w=8.0, h=0.7, shadow=False),
        ),
        shadow_zones=(
            ShadowZoneSpec(x=-17.0, y=0.0, w=4.8),
            ShadowZoneSpec(x=-11.0, y=2.7, w=6.5),
            ShadowZoneSpec(x=0.0, y=3.9, w=7.5),
            ShadowZoneSpec(x=11.0, y=2.7, w=6.5),
        ),
        enemies=(
            EnemySpawnSpec(enemy_type="rivalGrunt", x=-4.0, y=0.0, hp=70),
            EnemySpawnSpec(enemy_type="castleGuard", x=5.0, y=0.0, hp=110),
            EnemySpawnSpec(enemy_type="rivalGrunt", x=13.0, y=0.0, hp=70),
        ),
        boss=BossSpawnSpec(
            name="FINAL BOSS: THE ROGUE CLAN LEADER",
            x=22.0,
            y=0.7,
            hp=280,
        ),
    ),
    MissionSpec(
        id=2,
        code="MISSION 03",
        name="FOREST ESCAPE",
        subtitle="Flee the territory before dawn.",
        objective="Cross the bamboo gorge • Parry [L] elite guards • Slay the Enraged Demon Warlord",
        desc="Cross the misty bamboo gorge bridge under moonlight. Use bamboo canopy shadows to evade elite assassins and defeat the Demon Warlord.",
        default_status="LOCKED",
        card_image="assets/ui/card_mission_03.jpg",
        backdrop_image="assets/backgrounds/mission_03_bg.jpg",
        sky_color=0x051214,
        fog_color=0x091E22,
        floor_color=0x292524,
        pillar_color=0x0F2922,
        lantern_color=0x38BDF8,
        platforms=(
            PlatformSpec(x=-10.0, y=2.5, w=5.8, h=0.35, shadow=True),
            PlatformSpec(x=1.0, y=3.4, w=6.6, h=0.35, shadow=True),
            PlatformSpec(x=12.0, y=2.5, w=5.8, h=0.35, shadow=True),
        ),
        shadow_zones=(
            ShadowZoneSpec(x=-16.5, y=0.0, w=5.0),
            ShadowZoneSpec(x=-10.0, y=2.5, w=5.8),
            ShadowZoneSpec(x=1.0, y=3.4, w=6.6),
            ShadowZoneSpec(x=12.0, y=2.5, w=5.8),
        ),
        enemies=(
            EnemySpawnSpec(enemy_type="castleGuard", x=-3.0, y=0.0, hp=120),
            EnemySpawnSpec(enemy_type="rivalGrunt", x=6.0, y=0.0, hp=85),
            EnemySpawnSpec(enemy_type="castleGuard", x=14.0, y=0.0, hp=120),
        ),
        boss=BossSpawnSpec(
            name="ENRAGED DEMON CLAN LEADER",
            x=23.0,
            y=0.0,
            hp=340,
        ),
    ),
)
