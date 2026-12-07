#!/usr/bin/env python3
# Copyright 2026 HemalTharakaeEranga
# SPDX-License-Identifier: Apache-2.0
"""Asset slicing and alpha-keying pipeline for Shadow Blade: 3D Ninja Action & Stealth.

Extracts transparent PNG character/weapon sprites from the master character sheet,
slices mission card illustrations, and prepares 3D stage background textures.
"""

from __future__ import annotations

from collections import deque
from pathlib import Path
import shutil
import numpy as np
from PIL import Image

PROJECT_ROOT = Path(__file__).resolve().parent.parent
SOURCE_DIR = PROJECT_ROOT / "assets" / "source"
SPRITES_DIR = PROJECT_ROOT / "assets" / "sprites"
UI_DIR = PROJECT_ROOT / "assets" / "ui"
BG_DIR = PROJECT_ROOT / "assets" / "backgrounds"

# Exact pixel crop regions (x1, y1, x2, y2) on 1024x571 character_sheet.jpg
# Carefully bounded above all text captions while preserving full weapon tips.
SPRITE_REGIONS: dict[str, tuple[int, int, int, int]] = {
    "ninja_idle": (32, 46, 240, 518),
    "ninja_slash": (296, 46, 474, 276),
    "ninja_shadow": (270, 333, 496, 526),
    "rival_grunt": (614, 54, 761, 246),
    "castle_guard": (762, 38, 983, 246),
    "final_boss": (493, 303, 738, 526),
    "shuriken": (888, 404, 1000, 518),
}

# Mission card artwork regions on 1024x571 mission_select_art.jpg
MISSION_CARD_REGIONS: dict[str, tuple[int, int, int, int]] = {
    "card_mission_01.jpg": (46, 122, 338, 454),
    "card_mission_02.jpg": (368, 122, 659, 454),
    "card_mission_03.jpg": (686, 122, 979, 454),
}


def _resolve_safe_output(base_dir: Path, filename: str) -> Path:
    """Prevent path traversal when writing generated asset files."""
    candidate = (base_dir / filename).resolve()
    base_resolved = base_dir.resolve()
    if base_resolved not in candidate.parents:
        raise ValueError(f"Unsafe output path rejected: {candidate}")
    return candidate


def _clean_panel_dividers(sheet_rgb: np.ndarray, bg_rgb: np.ndarray) -> np.ndarray:
    """Erase 1-2px grey panel frame lines and section underlines without touching characters."""
    cleaned = sheet_rgb.copy()
    h, w, _ = cleaned.shape
    bg_u8 = bg_rgb.astype(np.uint8)
    diff = np.linalg.norm(cleaned.astype(np.float32) - bg_rgb, axis=2)

    # Clear known header underline above Final Boss (y=303..309) except helmet horns (x=634..684)
    cleaned[302:309, 515:634] = bg_u8
    cleaned[302:309, 684:742] = bg_u8

    # Erase any 1-2px vertical divider columns (e.g., x ~ 518-520, x ~ 747-749) where neighbors are bg
    for x in range(3, w - 3):
        col_fg = diff[:, x] > 10.0
        if np.count_nonzero(col_fg) > 80:
            thin_only = col_fg & (diff[:, x - 3] < 11.0) & (diff[:, x + 3] < 11.0)
            cleaned[thin_only, x] = bg_u8

    # Erase any 1-2px horizontal divider rows where 3px above and below are bg
    for y in range(3, h - 3):
        row_fg = diff[y, :] > 10.0
        if np.count_nonzero(row_fg) > 100:
            thin_only = row_fg & (diff[y - 3, :] < 11.0) & (diff[y + 3, :] < 11.0)
            cleaned[y, thin_only] = bg_u8

    return cleaned


def _extract_transparent_sprite(
    crop_rgb: np.ndarray,
    bg_rgb: np.ndarray,
    preserve_dark_smoke: bool = False,
) -> Image.Image:
    """Flood-fill flat studio background from borders while preserving dark armor tones."""
    h, w, _ = crop_rgb.shape
    rgb_f = crop_rgb.astype(np.float32)
    dist_to_bg = np.linalg.norm(rgb_f - bg_rgb, axis=2)

    # Compute local pixel gradient so flood-fill stops cleanly at character silhouette edges
    grad_x = np.zeros((h, w), dtype=np.float32)
    grad_y = np.zeros((h, w), dtype=np.float32)
    grad_x[:, :-1] = np.linalg.norm(rgb_f[:, 1:] - rgb_f[:, :-1], axis=2)
    grad_y[:-1, :] = np.linalg.norm(rgb_f[1:, :] - rgb_f[:-1, :], axis=2)
    local_grad = np.maximum(grad_x, grad_y)

    # Studio charcoal backdrop (#2b2c30) is ultra-flat: dist <= 11.5 and low local gradient
    dist_limit = 11.0 if preserve_dark_smoke else 12.5
    can_flood = (dist_to_bg <= dist_limit) & (local_grad <= 11.5)

    visited = np.zeros((h, w), dtype=bool)
    is_bg = np.zeros((h, w), dtype=bool)
    queue: deque[tuple[int, int]] = deque()

    def try_seed(px: int, py: int) -> None:
        if 0 <= px < w and 0 <= py < h and not visited[py, px]:
            if dist_to_bg[py, px] <= dist_limit + 3.0:
                visited[py, px] = True
                is_bg[py, px] = True
                queue.append((px, py))

    for x in range(w):
        try_seed(x, 0)
        try_seed(x, h - 1)
    for y in range(h):
        try_seed(0, y)
        try_seed(w - 1, y)

    while queue:
        cx, cy = queue.popleft()
        for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny, nx]:
                if can_flood[ny, nx]:
                    visited[ny, nx] = True
                    is_bg[ny, nx] = True
                    queue.append((nx, ny))

    # Also clear enclosed studio-background pockets (e.g., between raised arm/sword or legs)
    # where >= 95 connected pixels are ultra-flat exact studio background color.
    strict_bg = (~is_bg) & (dist_to_bg <= 8.5) & (local_grad <= 6.5)
    pocket_visited = np.zeros((h, w), dtype=bool)
    for sy in range(h):
        for sx in range(w):
            if strict_bg[sy, sx] and not pocket_visited[sy, sx]:
                pocket: list[tuple[int, int]] = []
                pq: deque[tuple[int, int]] = deque([(sx, sy)])
                pocket_visited[sy, sx] = True
                while pq:
                    px, py = pq.popleft()
                    pocket.append((px, py))
                    for nx, ny in ((px + 1, py), (px - 1, py), (px, py + 1), (px, py - 1)):
                        if 0 <= nx < w and 0 <= ny < h and strict_bg[ny, nx] and not pocket_visited[ny, nx]:
                            pocket_visited[ny, nx] = True
                            pq.append((nx, ny))
                if len(pocket) >= 95:
                    for px, py in pocket:
                        is_bg[py, px] = True
                        queue.append((px, py))

    # Flood any remaining flat pixels connected to newly opened enclosed pockets
    while queue:
        cx, cy = queue.popleft()
        for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
            if 0 <= nx < w and 0 <= ny < h and not is_bg[ny, nx]:
                if (dist_to_bg[ny, nx] <= 10.5) & (local_grad[ny, nx] <= 9.0):
                    is_bg[ny, nx] = True
                    queue.append((nx, ny))

    # Expand 1px into residual JPEG ring right adjacent to flooded background if still very close to bg
    bg_pad = np.pad(is_bg, ((1, 1), (1, 1)), constant_values=True)
    adj_to_bg = (
        bg_pad[0:h, 1 : w + 1]
        | bg_pad[2 : h + 2, 1 : w + 1]
        | bg_pad[1 : h + 1, 0:w]
        | bg_pad[1 : h + 1, 2 : w + 2]
    )
    fringe = (~is_bg) & adj_to_bg & (dist_to_bg <= dist_limit + 3.5)
    is_bg = is_bg | fringe

    alpha = np.full((h, w), 255, dtype=np.uint8)
    alpha[is_bg] = 0

    # Smooth 1px anti-aliased silhouette edge
    bg_pad2 = np.pad(is_bg, ((1, 1), (1, 1)), constant_values=True)
    bg_neighbor = (
        bg_pad2[0:h, 1 : w + 1]
        | bg_pad2[2 : h + 2, 1 : w + 1]
        | bg_pad2[1 : h + 1, 0:w]
        | bg_pad2[1 : h + 1, 2 : w + 2]
    )
    edge_band = (~is_bg) & bg_neighbor
    ramp = np.clip((dist_to_bg[edge_band] - 8.0) / 14.0, 0.25, 1.0) * 255.0
    alpha[edge_band] = ramp.astype(np.uint8)

    # Remove tiny isolated dust/specks (< 40 connected pixels)
    fg_mask = alpha > 20
    comp_visited = np.zeros((h, w), dtype=bool)
    for sy in range(h):
        for sx in range(w):
            if fg_mask[sy, sx] and not comp_visited[sy, sx]:
                comp_pixels: list[tuple[int, int]] = []
                cq: deque[tuple[int, int]] = deque([(sx, sy)])
                comp_visited[sy, sx] = True
                while cq:
                    px, py = cq.popleft()
                    comp_pixels.append((px, py))
                    for nx, ny in ((px + 1, py), (px - 1, py), (px, py + 1), (px, py - 1)):
                        if 0 <= nx < w and 0 <= ny < h and fg_mask[ny, nx] and not comp_visited[ny, nx]:
                            comp_visited[ny, nx] = True
                            cq.append((nx, ny))
                if len(comp_pixels) < 40:
                    for px, py in comp_pixels:
                        alpha[py, px] = 0

    rgba = np.dstack([crop_rgb, alpha])

    # Auto-trim to non-transparent bounding box with 6px clean margin
    ys, xs = np.where(alpha > 8)
    if len(xs) > 0:
        pad = 6
        tx1 = max(0, int(xs.min()) - pad)
        ty1 = max(0, int(ys.min()) - pad)
        tx2 = min(w, int(xs.max()) + 1 + pad)
        ty2 = min(h, int(ys.max()) + 1 + pad)
        rgba = rgba[ty1:ty2, tx1:tx2]

    return Image.fromarray(rgba, mode="RGBA")


def build_all_assets() -> None:
    """Run the full sprite, card, and backdrop generation pipeline."""
    for directory in (SPRITES_DIR, UI_DIR, BG_DIR):
        directory.mkdir(parents=True, exist_ok=True)

    sheet_path = SOURCE_DIR / "character_sheet.jpg"
    if not sheet_path.is_file():
        raise FileNotFoundError(f"Missing character sheet: {sheet_path}")

    sheet_img = Image.open(sheet_path).convert("RGB")
    sheet_np = np.array(sheet_img)
    bg_rgb = np.median(sheet_np[:12, :12], axis=(0, 1)).astype(np.float32)
    cleaned_sheet = _clean_panel_dividers(sheet_np, bg_rgb)

    for sprite_name, (x1, y1, x2, y2) in SPRITE_REGIONS.items():
        crop = cleaned_sheet[y1:y2, x1:x2]
        preserve_smoke = sprite_name in ("ninja_shadow", "final_boss")
        sprite_rgba = _extract_transparent_sprite(crop, bg_rgb, preserve_dark_smoke=preserve_smoke)
        out_path = _resolve_safe_output(SPRITES_DIR, f"{sprite_name}.png")
        sprite_rgba.save(out_path, format="PNG", optimize=True)
        print(f"[SPRITE] {out_path.name:20s} -> {sprite_rgba.size[0]}x{sprite_rgba.size[1]} RGBA")

    # Slice mission select illustration cards
    cards_src = SOURCE_DIR / "mission_select_art.jpg"
    if cards_src.is_file():
        cards_img = Image.open(cards_src).convert("RGB")
        for filename, box in MISSION_CARD_REGIONS.items():
            card_crop = cards_img.crop(box)
            out_card = _resolve_safe_output(UI_DIR, filename)
            card_crop.save(out_card, format="JPEG", quality=90, optimize=True)
            print(f"[UI]     {out_card.name:20s} -> {card_crop.size[0]}x{card_crop.size[1]} RGB")

    # Copy 3D stage backdrops and hero splash art
    backdrop_mappings = {
        "rooftop_leap_hero.jpg": "hero_splash.jpg",
        "courtyard_stealth.jpg": "mission_01_bg.jpg",
        "castle_hall.jpg": "mission_02_bg.jpg",
    }
    for src_name, dst_name in backdrop_mappings.items():
        src_file = SOURCE_DIR / src_name
        if src_file.is_file():
            dst_file = _resolve_safe_output(BG_DIR, dst_name)
            shutil.copy2(src_file, dst_file)
            print(f"[BG]     {dst_file.name:20s} <- {src_name}")

    # Create a misty emerald-tinted moonlit backdrop for Mission 03 (Forest Escape)
    hero_src = SOURCE_DIR / "courtyard_stealth.jpg"
    if hero_src.is_file():
        forest_np = np.array(Image.open(hero_src).convert("RGB"), dtype=np.float32)
        # Shift warm lantern hues toward moonlit cyan-emerald bamboo mist
        r, g, b = forest_np[:, :, 0], forest_np[:, :, 1], forest_np[:, :, 2]
        forest_toned = np.dstack([
            np.clip(r * 0.55, 0, 255),
            np.clip(g * 1.08 + 10.0, 0, 255),
            np.clip(b * 1.15 + 16.0, 0, 255),
        ]).astype(np.uint8)
        out_m3 = _resolve_safe_output(BG_DIR, "mission_03_bg.jpg")
        Image.fromarray(forest_toned, mode="RGB").save(out_m3, format="JPEG", quality=88, optimize=True)
        print(f"[BG]     {out_m3.name:20s} -> generated bamboo-mist night backdrop")


if __name__ == "__main__":
    build_all_assets()
