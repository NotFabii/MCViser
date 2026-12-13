"""Generate 100% original, copyright-free (MIT/CC0) voxel pixel-art textures & skins for MCViser.

Zero external dependencies (pure Python stdlib PNG encoder using zlib/struct).
Creates:
  - 3 original 64x64 voxel fighter skins (classic cyan, cobalt knight, crimson duelist)
  - Original 16x16 crystal sword sprite & crystal armor overlay textures
  - 9 original seamless 16x16 voxel block textures across 4 arena themes
  - Original pixel-art HUD hearts & critical hit particle sprite
  - Optional upscaled contact sheet for visual QA inspection
"""
from __future__ import annotations

import hashlib
import json
import struct
import sys
import zlib
from pathlib import Path
from typing import Dict, List, Tuple

RGBA = Tuple[int, int, int, int]


class Canvas:
    def __init__(self, w: int, h: int, fill: RGBA = (0, 0, 0, 0)):
        self.w = w
        self.h = h
        self.px: List[RGBA] = [fill] * (w * h)

    def set(self, x: int, y: int, c: RGBA) -> None:
        if 0 <= x < self.w and 0 <= y < self.h:
            self.px[y * self.w + x] = c

    def get(self, x: int, y: int) -> RGBA:
        if 0 <= x < self.w and 0 <= y < self.h:
            return self.px[y * self.w + x]
        return (0, 0, 0, 0)

    def rect(self, x: int, y: int, w: int, h: int, c: RGBA) -> None:
        for yy in range(y, y + h):
            for xx in range(x, x + w):
                self.set(xx, yy, c)

    def blit_scaled(self, src: "Canvas", dx: int, dy: int, scale: int) -> None:
        for sy in range(src.h):
            for sx in range(src.w):
                c = src.get(sx, sy)
                if c[3] == 0:
                    continue
                # Alpha blend over existing pixel
                for oy in range(scale):
                    for ox in range(scale):
                        tx, ty = dx + sx * scale + ox, dy + sy * scale + oy
                        if c[3] == 255:
                            self.set(tx, ty, c)
                        else:
                            bg = self.get(tx, ty)
                            a = c[3] / 255.0
                            r = int(c[0] * a + bg[0] * (1.0 - a))
                            g = int(c[1] * a + bg[1] * (1.0 - a))
                            b = int(c[2] * a + bg[2] * (1.0 - a))
                            self.set(tx, ty, (r, g, b, 255))

    def save_png(self, path: Path) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        raw = bytearray()
        for y in range(self.h):
            raw.append(0)  # filter type 0 (None)
            row_start = y * self.w
            for x in range(self.w):
                r, g, b, a = self.px[row_start + x]
                raw.extend((r, g, b, a))

        def chunk(tag: bytes, data: bytes) -> bytes:
            return (
                struct.pack("!I", len(data))
                + tag
                + data
                + struct.pack("!I", zlib.crc32(tag + data) & 0xFFFFFFFF)
            )

        ihdr = struct.pack("!IIBBBBB", self.w, self.h, 8, 6, 0, 0, 0)
        png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(b"IEND", b"")
        path.write_bytes(png)


def hnoise(x: int, y: int, seed: int) -> float:
    """Deterministic pixel noise in [-1, 1] using integer hashing."""
    n = (x * 374761393 + y * 668265263 + seed * 1442695041) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    n = n ^ (n >> 16)
    return (n / 2147483647.5) - 1.0


def shade(c: RGBA, delta: int) -> RGBA:
    return (
        max(0, min(255, c[0] + delta)),
        max(0, min(255, c[1] + delta)),
        max(0, min(255, c[2] + delta)),
        c[3],
    )


def noisy_rect(cv: Canvas, x: int, y: int, w: int, h: int, base: RGBA, amp: int, seed: int) -> None:
    for yy in range(y, y + h):
        for xx in range(x, x + w):
            d = int(round(hnoise(xx, yy, seed) * amp))
            cv.set(xx, yy, shade(base, d))


# ============================================================================
# 1. Original 16x16 Seamless Voxel Block Textures
# ============================================================================

def make_stone_bricks() -> Canvas:
    cv = Canvas(16, 16)
    base = (128, 132, 138, 255)
    mortar = (78, 81, 88, 255)
    for y in range(16):
        for x in range(16):
            row = y // 8
            ox = (x + (8 if row == 1 else 0)) % 16
            is_h_mortar = (y % 8 == 7)
            is_v_mortar = (ox == 15)
            if is_h_mortar or is_v_mortar:
                cv.set(x, y, shade(mortar, int(hnoise(x, y, 11) * 7)))
            else:
                d = int(hnoise(x, y, 13) * 11)
                # Subtle top-left bevel highlight & bottom-right shadow
                if y % 8 == 0 or ox == 0:
                    d += 14
                elif y % 8 == 6 or ox == 14:
                    d -= 12
                # Slight per-brick tint variation
                brick_id = row * 2 + (ox // 8)
                d += int(hnoise(brick_id, 3, 19) * 6)
                cv.set(x, y, shade(base, d))
    return cv


def make_chiseled_stone() -> Canvas:
    cv = Canvas(16, 16)
    base = (126, 130, 136, 255)
    for y in range(16):
        for x in range(16):
            ring = min(x, y, 15 - x, 15 - y)
            d = int(hnoise(x, y, 23) * 7)
            if ring in (0, 3, 6):
                d -= 26
            elif ring in (1, 4):
                d += 14
            elif ring == 7:
                d += 18
            cv.set(x, y, shade(base, d))
    return cv


def make_polished_stone() -> Canvas:
    cv = Canvas(16, 16)
    base = (146, 150, 156, 255)
    for y in range(16):
        for x in range(16):
            d = int(hnoise(x, y, 31) * 6)
            if x == 0 or y == 0:
                d += 14
            elif x == 15 or y == 15:
                d -= 16
            elif (x + y * 3) % 11 == 0:
                d += 6
            cv.set(x, y, shade(base, d))
    return cv


def make_deepslate_tiles() -> Canvas:
    cv = Canvas(16, 16)
    base = (56, 60, 72, 255)
    grout = (32, 34, 42, 255)
    for y in range(16):
        for x in range(16):
            tx = (x + (4 if (y // 4) % 2 == 1 else 0)) % 8
            ty = y % 4
            if ty == 3 or tx == 7:
                cv.set(x, y, shade(grout, int(hnoise(x, y, 41) * 4)))
            else:
                d = int(hnoise(x, y, 43) * 8)
                if ty == 0 or tx == 0:
                    d += 12
                elif ty == 2 or tx == 6:
                    d -= 8
                cv.set(x, y, shade(base, d))
    return cv


def make_polished_deepslate() -> Canvas:
    cv = Canvas(16, 16)
    base = (72, 76, 90, 255)
    for y in range(16):
        for x in range(16):
            d = int(hnoise(x, y, 47) * 6)
            if x == 0 or y == 0:
                d += 14
            elif x == 15 or y == 15:
                d -= 18
            elif x == 1 or y == 1:
                d += 6
            cv.set(x, y, shade(base, d))
    return cv


def make_quartz_tile() -> Canvas:
    cv = Canvas(16, 16)
    base = (232, 228, 220, 255)
    for y in range(16):
        for x in range(16):
            d = int(hnoise(x, y, 53) * 4)
            if x == 0 or y == 0:
                d += 10
            elif x == 15 or y == 15:
                d -= 18
            elif abs(x - y) == 6:
                d -= 5
            cv.set(x, y, shade(base, d))
    return cv


def make_quartz_pillar() -> Canvas:
    cv = Canvas(16, 16)
    base = (228, 224, 214, 255)
    for y in range(16):
        for x in range(16):
            d = int(hnoise(x, y, 59) * 3)
            if y in (0, 15):
                d -= 22
            elif y in (1, 14):
                d += 8
            else:
                col = x % 4
                if col == 0:
                    d -= 16
                elif col == 1:
                    d += 10
                elif col == 3:
                    d -= 6
            cv.set(x, y, shade(base, d))
    return cv


def make_wood_planks() -> Canvas:
    cv = Canvas(16, 16)
    base = (168, 132, 86, 255)
    for y in range(16):
        plank = y // 4
        py = y % 4
        seam_x = (plank * 6 + 3) % 16
        for x in range(16):
            if py == 3 or x == seam_x:
                cv.set(x, y, shade((106, 80, 48, 255), int(hnoise(x, y, 61) * 5)))
            else:
                grain = int(hnoise(x // 2, y, 67) * 9) + int(hnoise(plank, 1, 71) * 6)
                if py == 0:
                    grain += 8
                cv.set(x, y, shade(base, grain))
    return cv


def make_meadow_turf() -> Canvas:
    cv = Canvas(16, 16)
    base = (98, 156, 74, 255)
    for y in range(16):
        for x in range(16):
            n1 = hnoise(x, y, 73)
            n2 = hnoise(x // 2, y // 2, 79)
            d = int(n1 * 14 + n2 * 10)
            r = max(0, min(255, base[0] + d - (4 if n1 > 0.5 else 0)))
            g = max(0, min(255, base[1] + d + (6 if n1 > 0.4 else 0)))
            b = max(0, min(255, base[2] + d // 2))
            cv.set(x, y, (r, g, b, 255))
    return cv


def make_arena_glass() -> Canvas:
    cv = Canvas(16, 16, (195, 232, 248, 34))
    border = (210, 240, 252, 165)
    shine = (242, 252, 255, 195)
    for i in range(16):
        cv.set(i, 0, border)
        cv.set(i, 15, border)
        cv.set(0, i, border)
        cv.set(15, i, border)
    # Crisp diagonal glass reflection pixels
    for (x, y) in [(3, 4), (4, 3), (3, 5), (5, 3), (11, 12), (12, 11)]:
        cv.set(x, y, shine)
    return cv


# ============================================================================
# 2. Original 64x64 Voxel Character Skins (Standard 64x64 Humanoid UV Layout)
# ============================================================================
# Standard 64x64 humanoid UV map:
#   Head (8x8x8)  at origin (0, 0):   top(8,0,8,8) bot(16,0,8,8) right(0,8,8,8) front(8,8,8,8) left(16,8,8,8) back(24,8,8,8)
#   Body (8x12x4) at origin (16, 16): top(20,16,8,4) bot(28,16,8,4) right(16,20,4,12) front(20,20,8,12) left(28,20,4,12) back(32,20,8,12)
#   R-Arm (4x12x4) at origin (40,16): top(44,16,4,4) bot(48,16,4,4) right(40,20,4,12) front(44,20,4,12) left(48,20,4,12) back(52,20,4,12)
#   L-Arm (4x12x4) at origin (32,48): top(36,48,4,4) bot(40,48,4,4) right(32,52,4,12) front(36,52,4,12) left(40,52,4,12) back(44,52,4,12)
#   R-Leg (4x12x4) at origin (0, 16): top(4,16,4,4)  bot(8,16,4,4)  right(0,20,4,12)  front(4,20,4,12)  left(8,20,4,12)  back(12,20,4,12)
#   L-Leg (4x12x4) at origin (16,48): top(20,48,4,4) bot(24,48,4,4) right(16,52,4,12) front(20,52,4,12) left(24,52,4,12) back(28,52,4,12)

def _fill_box_uv(cv: Canvas, ox: int, oy: int, w: int, h: int, d: int, base: RGBA, amp: int, seed: int) -> None:
    # Top & Bottom
    noisy_rect(cv, ox + d, oy, w, d, shade(base, 8), amp, seed + 1)
    noisy_rect(cv, ox + d + w, oy, w, d, shade(base, -12), amp, seed + 2)
    # Right, Front, Left, Back
    noisy_rect(cv, ox, oy + d, d, h, shade(base, -4), amp, seed + 3)
    noisy_rect(cv, ox + d, oy + d, w, h, base, amp, seed + 4)
    noisy_rect(cv, ox + d + w, oy + d, d, h, shade(base, -4), amp, seed + 5)
    noisy_rect(cv, ox + d + w + d, oy + d, w, h, shade(base, -8), amp, seed + 6)


def make_fighter_skin(
    skin: RGBA,
    hair: RGBA,
    eye: RGBA,
    shirt: RGBA,
    trim: RGBA,
    pants: RGBA,
    boots: RGBA,
    seed: int,
) -> Canvas:
    cv = Canvas(64, 64, (0, 0, 0, 0))

    # --- HEAD (8x8x8 at 0,0) ---
    _fill_box_uv(cv, 0, 0, 8, 8, 8, skin, 6, seed + 10)
    # Hair on top, back, sides, and bangs on front
    noisy_rect(cv, 8, 0, 8, 8, hair, 8, seed + 20)     # top
    noisy_rect(cv, 24, 8, 8, 7, hair, 8, seed + 21)    # back
    noisy_rect(cv, 0, 8, 8, 3, hair, 8, seed + 22)     # right side top
    noisy_rect(cv, 0, 11, 4, 3, hair, 7, seed + 23)    # right side back hair
    noisy_rect(cv, 16, 8, 8, 3, hair, 8, seed + 24)    # left side top
    noisy_rect(cv, 20, 11, 4, 3, hair, 7, seed + 25)   # left side back hair
    # Front bangs
    noisy_rect(cv, 8, 8, 8, 2, hair, 7, seed + 26)
    cv.set(8, 10, shade(hair, -6))
    cv.set(15, 10, shade(hair, -6))
    # Eyes (front face is x=8..15, y=8..15)
    cv.set(9, 12, (245, 248, 252, 255))
    cv.set(10, 12, eye)
    cv.set(13, 12, eye)
    cv.set(14, 12, (245, 248, 252, 255))
    # Nose & confident smile/brow shading
    cv.set(11, 13, shade(skin, -18))
    cv.set(12, 13, shade(skin, -18))
    cv.set(10, 14, shade(skin, -24))
    cv.set(11, 14, shade(skin, -28))
    cv.set(12, 14, shade(skin, -28))
    cv.set(13, 14, shade(skin, -24))

    # --- BODY / TUNIC (8x12x4 at 16,16) ---
    _fill_box_uv(cv, 16, 16, 8, 12, 4, shirt, 7, seed + 30)
    # V-neck collar on front (20..27, 20..31)
    cv.rect(23, 20, 2, 2, skin)
    cv.set(22, 20, shade(trim, 12))
    cv.set(25, 20, shade(trim, 12))
    cv.set(23, 22, shade(trim, 12))
    cv.set(24, 22, shade(trim, 12))
    # Belt & buckle at y=29..30 across all torso sides
    noisy_rect(cv, 16, 29, 24, 2, (58, 42, 32, 255), 5, seed + 35)
    cv.rect(23, 29, 2, 2, trim)
    # Subtle chest trim stripe
    cv.rect(20, 21, 8, 1, shade(shirt, 14))

    # --- ARMS (R at 40,16; L at 32,48) ---
    for ox, oy, s_off in [(40, 16, 40), (32, 48, 50)]:
        _fill_box_uv(cv, ox, oy, 4, 12, 4, skin, 6, seed + s_off)
        # Short sleeves (top 5 rows) + trim cuff
        noisy_rect(cv, ox + 4, oy, 4, 4, shade(shirt, 8), 6, seed + s_off + 1)
        noisy_rect(cv, ox, oy + 4, 16, 5, shirt, 7, seed + s_off + 2)
        noisy_rect(cv, ox, oy + 8, 16, 1, trim, 5, seed + s_off + 3)
        # Wrist wrap
        noisy_rect(cv, ox, oy + 13, 16, 2, (62, 46, 36, 255), 4, seed + s_off + 4)

    # --- LEGS (R at 0,16; L at 16,48) ---
    for ox, oy, s_off in [(0, 16, 60), (16, 48, 70)]:
        _fill_box_uv(cv, ox, oy, 4, 12, 4, pants, 7, seed + s_off)
        # Boots (bottom 3 rows + sole)
        noisy_rect(cv, ox, oy + 13, 16, 3, boots, 6, seed + s_off + 2)
        noisy_rect(cv, ox, oy + 12, 16, 1, shade(boots, 18), 4, seed + s_off + 3)
        noisy_rect(cv, ox + 8, oy, 4, 4, shade(boots, -15), 4, seed + s_off + 4)

    return cv


# ============================================================================
# 3. Original Crystal Armor Texture (64x64 overlay matching character UV)
# ============================================================================

def make_crystal_armor_overlay(tint: RGBA) -> Canvas:
    """Original crystal-plate PvP armor rendered as a crisp outer layer on the character."""
    cv = Canvas(64, 64, (0, 0, 0, 0))
    hi = shade(tint, 42)
    lo = shade(tint, -42)
    rim = shade(tint, -68)

    # Helmet (leaves eyes/face open in front!)
    # Top (8..15, 0..7)
    noisy_rect(cv, 8, 0, 8, 8, hi, 8, 201)
    # Back (24..31, 8..15)
    noisy_rect(cv, 24, 8, 8, 7, tint, 8, 202)
    # Sides (0..7, 8..13) & (16..23, 8..13)
    noisy_rect(cv, 0, 8, 8, 5, tint, 7, 203)
    noisy_rect(cv, 16, 8, 8, 5, tint, 7, 204)
    # Front brow + noseguard (8..15, 8..10 + 11..12 at x=11,12)
    noisy_rect(cv, 8, 8, 8, 3, hi, 6, 205)
    cv.rect(8, 11, 1, 4, lo)
    cv.rect(15, 11, 1, 4, lo)
    cv.rect(11, 11, 2, 2, lo)
    cv.rect(8, 10, 8, 1, rim)

    # Chestplate (torso at 16,16)
    _fill_box_uv(cv, 16, 16, 8, 11, 4, tint, 7, 210)
    # Highlight pectoral plates & dark center ridge
    cv.rect(21, 22, 2, 3, hi)
    cv.rect(25, 22, 2, 3, hi)
    cv.rect(20, 29, 8, 2, lo)
    cv.rect(23, 20, 2, 2, (0, 0, 0, 0))  # open neck cutout

    # Shoulder Pauldrons (top 5 rows of both arms)
    for ox, oy, sd in [(40, 16, 220), (32, 48, 230)]:
        noisy_rect(cv, ox + 4, oy, 4, 4, hi, 6, sd)
        noisy_rect(cv, ox, oy + 4, 16, 5, tint, 7, sd + 1)
        noisy_rect(cv, ox, oy + 8, 16, 1, rim, 4, sd + 2)

    # Leggings + Boots on both legs
    for ox, oy, sd in [(0, 16, 240), (16, 48, 250)]:
        # Upper greaves (rows 0..6)
        noisy_rect(cv, ox, oy + 4, 16, 7, tint, 7, sd)
        noisy_rect(cv, ox, oy + 7, 16, 1, hi, 4, sd + 1)   # knee guard highlight
        noisy_rect(cv, ox, oy + 10, 16, 1, rim, 4, sd + 2)
        # Armored boots (rows 8..11)
        noisy_rect(cv, ox, oy + 12, 16, 4, lo, 6, sd + 3)
        noisy_rect(cv, ox, oy + 12, 16, 1, hi, 4, sd + 4)

    return cv


# ============================================================================
# 4. Original 16x16 Crystal Sword, HUD Hearts & Crit Particle
# ============================================================================

def make_crystal_sword() -> Canvas:
    cv = Canvas(16, 16, (0, 0, 0, 0))
    outline = (16, 62, 74, 255)
    blade_mid = (52, 214, 224, 255)
    blade_hi = (158, 248, 252, 255)
    blade_lo = (28, 152, 170, 255)
    guard = (24, 96, 112, 255)
    guard_hi = (98, 232, 240, 255)
    hilt = (122, 78, 42, 255)
    hilt_lo = (78, 48, 24, 255)
    pommel = (52, 186, 200, 255)

    # Diagonal blade from bottom-left to top-right
    for i in range(6, 14):
        x, y = i, 15 - i
        cv.set(x, y, blade_mid)
        cv.set(x - 1, y, blade_hi)
        cv.set(x, y + 1, blade_lo)
        cv.set(x - 1, y - 1, outline)
        cv.set(x + 1, y + 1, outline)
    # Tip
    cv.set(14, 1, blade_hi)
    cv.set(14, 2, blade_mid)
    cv.set(13, 1, blade_hi)
    cv.set(15, 0, outline)
    cv.set(14, 0, outline)
    cv.set(15, 1, outline)
    cv.set(15, 2, outline)
    cv.set(13, 0, outline)
    # Crossguard
    for (x, y, c) in [
        (3, 8, outline), (4, 9, guard_hi), (5, 10, guard), (6, 11, guard_hi), (7, 12, outline),
        (4, 8, outline), (5, 9, guard_hi), (6, 10, guard), (7, 11, guard), (8, 12, outline),
        (3, 9, outline), (4, 10, guard), (6, 12, outline),
    ]:
        cv.set(x, y, c)
    # Hilt & pommel
    for (x, y, c) in [
        (3, 12, hilt), (4, 11, hilt), (3, 11, hilt_lo), (4, 12, hilt_lo),
        (2, 13, pommel), (1, 14, pommel), (2, 14, guard), (1, 13, guard_hi),
        (0, 14, outline), (0, 15, outline), (1, 15, outline), (2, 15, outline),
    ]:
        cv.set(x, y, c)
    return cv


def make_crystal_axe() -> Canvas:
    """Original 16x16 pixel-art crystal battle axe (hilt bottom-left, axe head top-right)."""
    cv = Canvas(16, 16, (0, 0, 0, 0))
    outline = (16, 56, 72, 255)
    hi = (168, 250, 255, 255)
    mid = (70, 218, 228, 255)
    lo = (34, 152, 174, 255)
    hilt = (128, 86, 48, 255)
    hilt_lo = (84, 54, 28, 255)
    # Diagonal wooden handle from (1,14) to (11,4)
    for i in range(11):
        x, y = 1 + i, 14 - i
        cv.set(x, y, hilt)
        if x + 1 < 16: cv.set(x + 1, y, hilt_lo)
        if y - 1 >= 0: cv.set(x, y - 1, hilt_lo)
    # Chunky crystal axe head at top-right
    head_px = [
        (7,2,outline),(8,1,outline),(9,1,outline),(10,1,outline),(11,1,outline),(12,2,outline),
        (13,3,outline),(14,4,outline),(14,5,outline),(14,6,outline),(13,7,outline),(12,8,outline),
        (11,9,outline),(10,9,outline),(9,8,outline),(8,7,outline),(7,3,outline),
        (8,2,hi),(9,2,hi),(10,2,hi),(11,2,mid),(12,3,mid),(13,4,hi),(13,5,hi),(13,6,mid),
        (8,3,mid),(9,3,hi),(10,3,mid),(11,3,lo),(12,4,hi),(12,5,mid),(12,6,lo),(12,7,lo),
        (9,4,mid),(10,4,lo),(11,4,mid),(11,5,lo),(11,6,mid),(11,7,lo),(11,8,lo),
        (9,5,lo),(10,5,lo),(10,6,lo),(10,7,mid),(10,8,lo),(9,6,outline),(9,7,outline),
    ]
    for x, y, c in head_px:
        cv.set(x, y, c)
    return cv


def make_wooden_bow() -> Canvas:
    """Original 16x16 pixel-art recurve bow."""
    cv = Canvas(16, 16, (0, 0, 0, 0))
    wood_hi = (176, 126, 72, 255)
    wood_lo = (104, 68, 34, 255)
    str_c = (218, 224, 232, 230)
    # Curved stave from (4,2) around (12,4) to (13,11)
    arc = [(4,2),(5,2),(6,2),(7,2),(8,3),(9,3),(10,4),(11,5),(12,6),(12,7),(13,8),(13,9),(13,10),(13,11),(12,12)]
    for x, y in arc:
        cv.set(x, y, wood_hi)
        if x - 1 >= 0: cv.set(x - 1, y, wood_lo)
    # Bowstring from (4,3) to (12,12)
    for i in range(9):
        cv.set(4 + i, 3 + i, str_c)
    return cv


def make_crossbow() -> Canvas:
    """Original 16x16 pixel-art crossbow."""
    cv = Canvas(16, 16, (0, 0, 0, 0))
    wood = (146, 98, 52, 255)
    wood_d = (92, 58, 28, 255)
    iron = (192, 202, 214, 255)
    str_c = (225, 230, 238, 230)
    # Stock diagonal (2,13) -> (12,3)
    for i in range(11):
        cv.set(2 + i, 13 - i, wood)
        cv.set(3 + i, 13 - i, wood_d)
    # Prod arms perpendicular across upper right
    for i in range(-4, 5):
        x, y = 10 + i, 5 + i
        if 0 <= x < 16 and 0 <= y < 16:
            cv.set(x, y, iron)
    # String
    for i in range(6):
        cv.set(6 + i, 2 + i, str_c)
        cv.set(8 + i, 4 + i, str_c)
    return cv


def make_splash_potion() -> Canvas:
    """Original 16x16 pixel-art splash potion flask (white/bright liquid for tinting)."""
    cv = Canvas(16, 16, (0, 0, 0, 0))
    glass = (195, 224, 238, 220)
    rim = (112, 138, 156, 255)
    cork = (156, 108, 62, 255)
    liq = (242, 246, 255, 255)
    liq_hi = (255, 255, 255, 255)
    # Cork & neck
    for x in (7, 8):
        cv.set(x, 2, cork); cv.set(x, 3, cork)
    for x in (6, 7, 8, 9):
        cv.set(x, 4, rim)
    for x in (7, 8):
        cv.set(x, 5, glass)
    # Flask bulb
    for y in range(6, 14):
        half = 2 if y in (6, 13) else (3 if y in (7, 12) else 4)
        for x in range(8 - half, 8 + half):
            is_edge = (y in (6, 13)) or (x in (8 - half, 8 + half - 1))
            if is_edge:
                cv.set(x, y, rim if y >= 11 else glass)
            else:
                cv.set(x, y, liq_hi if (x <= 6 and y <= 9) else liq)
    return cv


def make_golden_carrot() -> Canvas:
    """Original 16x16 pixel-art golden carrot."""
    cv = Canvas(16, 16, (0, 0, 0, 0))
    leaf = (76, 184, 72, 255)
    g_hi = (255, 236, 122, 255)
    g_mid = (242, 192, 48, 255)
    g_lo = (182, 124, 24, 255)
    for x, y in [(11,3),(12,2),(13,3),(12,4),(13,4),(11,2)]:
        cv.set(x, y, leaf)
    for i in range(8):
        cx, cy = 4 + i, 12 - i
        r = 1 if i < 2 else 2
        for dx in range(-r + 1, r):
            for dy in range(-r + 1, r):
                px, py = cx + dx, cy + dy
                if 0 <= px < 16 and 0 <= py < 16:
                    c = g_hi if (dx <= 0 and dy <= 0) else (g_lo if (dx > 0 or dy > 0) else g_mid)
                    cv.set(px, py, c)
    return cv


def make_shield_front() -> Canvas:
    """Original 16x24 pixel-art wooden & iron-rimmed combat shield."""
    cv = Canvas(16, 24, (0, 0, 0, 0))
    iron = (174, 186, 198, 255)
    iron_d = (98, 108, 122, 255)
    wood = (156, 114, 68, 255)
    boss = (76, 214, 224, 255)
    for y in range(24):
        for x in range(16):
            if x in (0, 15) or y in (0, 23):
                cv.set(x, y, iron_d)
            elif x in (1, 14) or y in (1, 22):
                cv.set(x, y, iron)
            elif 6 <= x <= 9 and 10 <= y <= 13:
                cv.set(x, y, boss if (x in (7, 8) and y in (11, 12)) else iron)
            else:
                seam = -14 if (x % 4 == 2) else int(hnoise(x, y, 89) * 8)
                cv.set(x, y, shade(wood, seam))
    return cv


def make_heart(mode: str) -> Canvas:
    """Original 9x9 pixel-art heart icon ('full', 'half', 'empty')."""
    shape = [
        "..XX.XX..",
        ".XXXXXXX.",
        "XXXXXXXXX",
        "XXXXXXXXX",
        "XXXXXXXXX",
        ".XXXXXXX.",
        "..XXXXX..",
        "...XXX...",
        "....X....",
    ]
    cv = Canvas(9, 9, (0, 0, 0, 0))
    border = (28, 16, 20, 255)
    empty_bg = (46, 38, 44, 230)
    red_hi = (255, 132, 142, 255)
    red_mid = (228, 36, 52, 255)
    red_lo = (158, 18, 32, 255)

    for y in range(9):
        for x in range(9):
            if shape[y][x] != "X":
                continue
            is_edge = (
                y == 0 or y == 8 or x == 0 or x == 8
                or shape[y - 1][x] != "X" or shape[y + 1][x] != "X"
                or shape[y][x - 1] != "X" or shape[y][x + 1] != "X"
            )
            if is_edge:
                cv.set(x, y, border)
                continue
            filled = (mode == "full") or (mode == "half" and x <= 4)
            if not filled:
                cv.set(x, y, empty_bg)
            else:
                if (x, y) in [(2, 2), (2, 3), (3, 2)]:
                    cv.set(x, y, red_hi)
                elif y >= 5 or x >= 6:
                    cv.set(x, y, red_lo)
                else:
                    cv.set(x, y, red_mid)
    return cv


def make_crit_particle() -> Canvas:
    cv = Canvas(16, 16, (0, 0, 0, 0))
    hi = (255, 246, 170, 255)
    mid = (255, 188, 52, 255)
    lo = (224, 108, 22, 255)
    for i in range(16):
        d = abs(i - 7.5)
        c = hi if d < 2.5 else (mid if d < 5.0 else lo)
        cv.set(7, i, c); cv.set(8, i, c)
        cv.set(i, 7, c); cv.set(i, 8, c)
    for d in range(2, 5):
        cv.set(7 - d, 7 - d, mid); cv.set(8 + d, 7 - d, mid)
        cv.set(7 - d, 8 + d, mid); cv.set(8 + d, 8 + d, mid)
    return cv


def render_front_character_preview(skin: Canvas, armor: Canvas | None = None) -> Canvas:
    """Render a crisp 2D front-view pixel sprite (16x32) of a 64x64 humanoid skin (+ optional armor)."""
    out = Canvas(16, 32, (0, 0, 0, 0))

    def copy_region(src: Canvas, sx: int, sy: int, w: int, h: int, dx: int, dy: int) -> None:
        for y in range(h):
            for x in range(w):
                c = src.get(sx + x, sy + y)
                if c[3] > 0:
                    out.set(dx + x, dy + y, c)

    for layer in ([skin, armor] if armor is not None else [skin]):
        copy_region(layer, 8, 8, 8, 8, 4, 0)     # Head front
        copy_region(layer, 20, 20, 8, 12, 4, 8)  # Body front
        copy_region(layer, 44, 20, 4, 12, 0, 8)  # R-Arm front
        copy_region(layer, 36, 52, 4, 12, 12, 8) # L-Arm front
        copy_region(layer, 4, 20, 4, 12, 4, 20)  # R-Leg front
        copy_region(layer, 20, 52, 4, 12, 8, 20) # L-Leg front
    return out


def generate_all(out_dir: Path, preview_path: Path | None = None) -> Dict[str, object]:
    out_dir.mkdir(parents=True, exist_ok=True)

    blocks: Dict[str, Canvas] = {
        "blocks/stone_bricks.png":       make_stone_bricks(),
        "blocks/chiseled_stone.png":     make_chiseled_stone(),
        "blocks/polished_stone.png":     make_polished_stone(),
        "blocks/deepslate_tiles.png":    make_deepslate_tiles(),
        "blocks/polished_deepslate.png": make_polished_deepslate(),
        "blocks/quartz_tile.png":        make_quartz_tile(),
        "blocks/quartz_pillar.png":      make_quartz_pillar(),
        "blocks/wood_planks.png":        make_wood_planks(),
        "blocks/meadow_turf.png":        make_meadow_turf(),
        "blocks/arena_glass.png":        make_arena_glass(),
    }

    skins: Dict[str, Canvas] = {
        "skins/fighter_classic.png": make_fighter_skin(
            skin=(206, 162, 130, 255),
            hair=(62, 42, 28, 255),
            eye=(44, 72, 152, 255),
            shirt=(34, 162, 178, 255),
            trim=(218, 232, 238, 255),
            pants=(64, 68, 128, 255),
            boots=(72, 74, 80, 255),
            seed=101,
        ),
        "skins/fighter_cobalt.png": make_fighter_skin(
            skin=(216, 172, 140, 255),
            hair=(44, 34, 28, 255),
            eye=(40, 128, 232, 255),
            shirt=(38, 98, 204, 255),
            trim=(140, 212, 255, 255),
            pants=(46, 54, 76, 255),
            boots=(38, 42, 54, 255),
            seed=202,
        ),
        "skins/fighter_crimson.png": make_fighter_skin(
            skin=(204, 158, 126, 255),
            hair=(34, 26, 26, 255),
            eye=(224, 68, 56, 255),
            shirt=(188, 44, 52, 255),
            trim=(242, 198, 76, 255),
            pants=(54, 48, 56, 255),
            boots=(42, 36, 38, 255),
            seed=303,
        ),
    }

    extras: Dict[str, Canvas] = {
        "armor/crystal_armor.png": make_crystal_armor_overlay((64, 214, 224, 255)),
        "items/crystal_sword.png": make_crystal_sword(),
        "items/crystal_axe.png":   make_crystal_axe(),
        "items/wooden_bow.png":    make_wooden_bow(),
        "items/crossbow.png":      make_crossbow(),
        "items/splash_potion.png": make_splash_potion(),
        "items/golden_carrot.png": make_golden_carrot(),
        "items/shield_front.png":  make_shield_front(),
        "hud/heart_full.png":      make_heart("full"),
        "hud/heart_half.png":      make_heart("half"),
        "hud/heart_empty.png":     make_heart("empty"),
        "particles/crit_star.png": make_crit_particle(),
    }

    manifest: Dict[str, Dict[str, str]] = {"textures": {}}
    all_assets = {**blocks, **skins, **extras}
    for rel, cv in all_assets.items():
        cv.save_png(out_dir / "textures" / rel)
        manifest["textures"][rel] = f"/assets/textures/{rel}"

    (out_dir / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")

    # Also build a standard Resource Pack ZIP template (100% original copyright-free assets)
    import zipfile
    rp_map = {
        "assets/minecraft/textures/block/stone_bricks.png":          "blocks/stone_bricks.png",
        "assets/minecraft/textures/block/chiseled_stone_bricks.png": "blocks/chiseled_stone.png",
        "assets/minecraft/textures/block/polished_andesite.png":     "blocks/polished_stone.png",
        "assets/minecraft/textures/block/deepslate_tiles.png":       "blocks/deepslate_tiles.png",
        "assets/minecraft/textures/block/polished_deepslate.png":    "blocks/polished_deepslate.png",
        "assets/minecraft/textures/block/quartz_block_top.png":      "blocks/quartz_tile.png",
        "assets/minecraft/textures/block/quartz_pillar.png":         "blocks/quartz_pillar.png",
        "assets/minecraft/textures/block/oak_planks.png":            "blocks/wood_planks.png",
        "assets/minecraft/textures/block/grass_block_top.png":       "blocks/meadow_turf.png",
        "assets/minecraft/textures/block/glass.png":                 "blocks/arena_glass.png",
        "assets/minecraft/textures/entity/player/wide/steve.png":    "skins/fighter_cobalt.png",
        "assets/minecraft/textures/entity/player/wide/alex.png":     "skins/fighter_crimson.png",
        "assets/minecraft/textures/item/diamond_sword.png":          "items/crystal_sword.png",
        "assets/minecraft/textures/item/diamond_axe.png":            "items/crystal_axe.png",
        "assets/minecraft/textures/item/bow.png":                    "items/wooden_bow.png",
        "assets/minecraft/textures/item/crossbow_standby.png":       "items/crossbow.png",
        "assets/minecraft/textures/item/splash_potion.png":          "items/splash_potion.png",
        "assets/minecraft/textures/item/golden_carrot.png":          "items/golden_carrot.png",
        "assets/minecraft/textures/entity/equipment/humanoid/diamond.png": "armor/crystal_armor.png",
        "assets/minecraft/textures/gui/sprites/hud/heart/full.png":       "hud/heart_full.png",
        "assets/minecraft/textures/gui/sprites/hud/heart/half.png":       "hud/heart_half.png",
        "assets/minecraft/textures/gui/sprites/hud/heart/container.png":  "hud/heart_empty.png",
        "assets/minecraft/textures/particle/critical_hit.png":            "particles/crit_star.png",
    }
    zip_path = out_dir / "default_pack.zip"
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        mcmeta = {"pack": {"pack_format": 46, "description": "MCViser Built-in Original Voxel Pack (MIT/CC0)"}}
        zf.writestr("pack.mcmeta", json.dumps(mcmeta, indent=2))
        for zname, rel in rp_map.items():
            zf.write(out_dir / "textures" / rel, zname)
    print(f"Generated {len(all_assets)} original copyright-free textures + default_pack.zip in {out_dir}")

    # Optional visual QA contact sheet
    if preview_path is not None:
        sheet = Canvas(920, 440, (24, 27, 36, 255))
        # Row 1: 10 Block textures (4x scaled = 64x64 each)
        for i, (_, bcv) in enumerate(blocks.items()):
            sheet.blit_scaled(bcv, 20 + i * 88, 24, 4)
        # Row 2: 3 skins naked + 3 skins with crystal armor (5x scaled = 80x160 each)
        armor_cv = extras["armor/crystal_armor.png"]
        for i, (_, scv) in enumerate(skins.items()):
            p_naked = render_front_character_preview(scv, None)
            p_armor = render_front_character_preview(scv, armor_cv)
            sheet.blit_scaled(p_naked, 20 + i * 210, 120, 5)
            sheet.blit_scaled(p_armor, 110 + i * 210, 120, 5)
        # Right column: Crystal Sword (6x), Crit Star (5x), Hearts (5x)
        sheet.blit_scaled(extras["items/crystal_sword.png"], 670, 120, 6)
        sheet.blit_scaled(extras["particles/crit_star.png"], 790, 128, 5)
        sheet.blit_scaled(extras["hud/heart_full.png"], 670, 245, 5)
        sheet.blit_scaled(extras["hud/heart_half.png"], 730, 245, 5)
        sheet.blit_scaled(extras["hud/heart_empty.png"], 790, 245, 5)
        # Bottom strip: 2x2 tiled stone bricks & deepslate to verify seamless tiling
        for ty in range(2):
            for tx in range(3):
                sheet.blit_scaled(blocks["blocks/stone_bricks.png"], 20 + tx * 48, 310 + ty * 48, 3)
                sheet.blit_scaled(blocks["blocks/deepslate_tiles.png"], 200 + tx * 48, 310 + ty * 48, 3)
                sheet.blit_scaled(blocks["blocks/quartz_tile.png"], 380 + tx * 48, 310 + ty * 48, 3)
                sheet.blit_scaled(blocks["blocks/wood_planks.png"], 560 + tx * 48, 310 + ty * 48, 3)
                sheet.blit_scaled(blocks["blocks/meadow_turf.png"], 740 + tx * 48, 310 + ty * 48, 3)
        sheet.save_png(preview_path)
        print(f"Saved visual QA contact sheet -> {preview_path}")

    return manifest


if __name__ == "__main__":
    root = Path(__file__).resolve().parent
    prev = Path(sys.argv[1]) if len(sys.argv) > 1 else None
    generate_all(root / "assets", preview_path=prev)
