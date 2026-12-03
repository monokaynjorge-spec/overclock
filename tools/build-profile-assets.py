#!/usr/bin/env python3
"""Build silhouette-fitted, hand-drawn pixel-art layers for Profile 1.

The eight body bases are the geometry source of truth.  Every clothing/hair
layer is drawn directly on the 64x96 canvas, clipped to alpha>0, with no
cropped or pasted sprite-sheet costume art.
Run from the repository root: python3 tools/build-profile-assets.py
"""
from __future__ import annotations

import json
import statistics
from collections import deque
from pathlib import Path
from typing import Iterable

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "tools" / "profile-atlases"
OUT = ROOT / "public" / "assets" / "custom"
BASE_DIR = OUT / "bases"
LAYER_DIR = OUT / "layers"
VERIFY_DIR = SOURCE
CANVAS = (64, 96)
SCALE = 4
BASES = [
    ("base-m-young", "male", "young"),
    ("base-m-adult", "male", "adult"),
    ("base-m-muscular", "male", "muscular"),
    ("base-m-old", "male", "old"),
    ("base-f-young", "female", "young"),
    ("base-f-adult", "female", "adult"),
    ("base-f-muscular", "female", "muscular"),
    ("base-f-old", "female", "old"),
]
OUTFIT_NAMES = [
    "outfit-default-m", "outfit-yellow-hoodie-m", "outfit-tech-purple-m", "outfit-cyan-cyber-m",
    "outfit-red-armor-m", "outfit-white-cropped-m", "outfit-goku-gi-m", "outfit-shinigami-m",
    "outfit-default-f", "outfit-yellow-hoodie-f", "outfit-tech-purple-f", "outfit-cyan-cyber-f",
    "outfit-magenta-tech-f", "outfit-navy-tactical-f", "outfit-silver-armor-f", "outfit-dark-cyber-f",
]
HEAD_NAMES = [
    "hair-short-m", "hair-goku-spikes", "hair-ichigo-spikes", "hair-brown-m",
    "head-yellow-hood", "head-cyan-visor", "head-tactical-mask", "head-future-glasses",
    "head-tech-ears", "hair-magenta-green", "hair-silver-m", "head-cyan-headset",
    "hair-short-f", "hair-violet-long-f", "hair-teal-undercut-f", "hair-silver-f",
]

# Palettes are drawn from the costume atlas, but all shapes are newly painted.
STYLE = {
    "default": dict(top=(26, 151, 143), top_hi=(85, 225, 201), top_sh=(15, 91, 105), pants=(28, 49, 91), pants_hi=(59, 91, 151), shoes=(32, 42, 61), shoe_hi=(218, 230, 237), accent=(230, 244, 240), sleeves=False, motif="tee"),
    "yellow": dict(top=(242, 180, 24), top_hi=(255, 224, 82), top_sh=(152, 92, 10), pants=(24, 35, 72), pants_hi=(48, 68, 121), shoes=(39, 40, 49), shoe_hi=(250, 208, 64), accent=(22, 28, 50), sleeves=True, motif="hoodie"),
    "purple": dict(top=(118, 73, 225), top_hi=(204, 179, 255), top_sh=(57, 37, 137), pants=(32, 39, 93), pants_hi=(74, 87, 174), shoes=(36, 31, 63), shoe_hi=(202, 222, 255), accent=(245, 246, 255), sleeves=True, motif="tech"),
    "cyan": dict(top=(23, 191, 201), top_hi=(123, 250, 239), top_sh=(9, 91, 124), pants=(16, 36, 71), pants_hi=(30, 90, 133), shoes=(21, 42, 58), shoe_hi=(52, 230, 235), accent=(63, 248, 243), sleeves=True, motif="cyber"),
    "red": dict(top=(196, 43, 58), top_hi=(255, 103, 91), top_sh=(82, 24, 45), pants=(30, 35, 61), pants_hi=(74, 79, 107), shoes=(43, 34, 48), shoe_hi=(235, 74, 67), accent=(255, 192, 132), sleeves=True, motif="armor"),
    "white": dict(top=(220, 231, 237), top_hi=(255, 255, 255), top_sh=(113, 136, 158), pants=(29, 48, 90), pants_hi=(29, 188, 221), shoes=(30, 44, 68), shoe_hi=(226, 246, 255), accent=(19, 48, 83), sleeves=True, motif="cropped"),
    "goku": dict(top=(235, 112, 27), top_hi=(255, 170, 52), top_sh=(132, 49, 24), pants=(224, 94, 24), pants_hi=(255, 147, 42), shoes=(31, 54, 137), shoe_hi=(247, 196, 54), accent=(28, 61, 177), sleeves=False, motif="goku"),
    "shinigami": dict(top=(30, 30, 43), top_hi=(69, 70, 88), top_sh=(10, 12, 24), pants=(27, 28, 41), pants_hi=(54, 55, 75), shoes=(22, 20, 28), shoe_hi=(225, 225, 232), accent=(231, 232, 241), sleeves=True, motif="shinigami"),
    "magenta": dict(top=(222, 25, 124), top_hi=(255, 100, 187), top_sh=(101, 12, 83), pants=(38, 28, 79), pants_hi=(63, 62, 135), shoes=(38, 30, 67), shoe_hi=(83, 235, 133), accent=(57, 227, 122), sleeves=True, motif="cyber"),
    "navy": dict(top=(21, 46, 89), top_hi=(33, 197, 220), top_sh=(8, 22, 51), pants=(16, 33, 61), pants_hi=(38, 92, 128), shoes=(20, 34, 56), shoe_hi=(52, 208, 230), accent=(31, 203, 224), sleeves=True, motif="tactical"),
    "silver": dict(top=(159, 174, 195), top_hi=(237, 244, 255), top_sh=(69, 84, 120), pants=(34, 44, 85), pants_hi=(80, 127, 202), shoes=(37, 44, 68), shoe_hi=(210, 228, 255), accent=(84, 220, 255), sleeves=True, motif="armor"),
    "dark": dict(top=(38, 53, 68), top_hi=(65, 223, 226), top_sh=(11, 21, 36), pants=(17, 25, 42), pants_hi=(25, 94, 121), shoes=(19, 31, 45), shoe_hi=(45, 199, 205), accent=(54, 231, 229), sleeves=True, motif="cyber"),
}
OUTFIT_STYLE = {
    "outfit-default-m": "default", "outfit-default-f": "default",
    "outfit-yellow-hoodie-m": "yellow", "outfit-yellow-hoodie-f": "yellow",
    "outfit-tech-purple-m": "purple", "outfit-tech-purple-f": "purple",
    "outfit-cyan-cyber-m": "cyan", "outfit-cyan-cyber-f": "cyan",
    "outfit-red-armor-m": "red", "outfit-silver-armor-f": "silver",
    "outfit-white-cropped-m": "white", "outfit-magenta-tech-f": "magenta",
    "outfit-navy-tactical-f": "navy", "outfit-dark-cyber-f": "dark",
    "outfit-goku-gi-m": "goku", "outfit-shinigami-m": "shinigami",
}

HAIR_STYLE = {
    "hair-short-m": ("short", (62, 39, 29), (139, 88, 54)),
    "hair-goku-spikes": ("spikes-gold", (244, 177, 38), (255, 227, 105)),
    "hair-ichigo-spikes": ("spikes-orange", (197, 76, 31), (255, 151, 67)),
    "hair-brown-m": ("short", (91, 51, 35), (182, 109, 56)),
    "head-yellow-hood": ("hood", (219, 151, 19), (255, 219, 71)),
    "head-cyan-visor": ("visor", (26, 191, 220), (179, 255, 250)),
    "head-tactical-mask": ("mask", (29, 40, 55), (95, 123, 149)),
    "head-future-glasses": ("glasses", (35, 45, 65), (95, 220, 255)),
    "head-tech-ears": ("ears", (40, 198, 218), (193, 255, 245)),
    "hair-magenta-green": ("split", (203, 34, 142), (85, 222, 113)),
    "hair-silver-m": ("short", (142, 152, 168), (232, 241, 249)),
    "head-cyan-headset": ("headset", (24, 42, 61), (40, 224, 226)),
    "hair-short-f": ("short", (68, 42, 34), (178, 112, 74)),
    "hair-violet-long-f": ("long-violet", (94, 58, 164), (197, 141, 255)),
    "hair-teal-undercut-f": ("undercut", (18, 109, 116), (91, 231, 206)),
    "hair-silver-f": ("long-silver", (137, 149, 168), (239, 243, 251)),
}


def _skin(rgb: tuple[int, int, int]) -> bool:
    r, g, b = rgb
    return r > 92 and r > g * 1.12 and g > b * 1.10 and (r - g) > 18


def _runs(values: Iterable[int]) -> list[tuple[int, int]]:
    vals = sorted(set(values))
    if not vals:
        return []
    out: list[tuple[int, int]] = []
    start = prev = vals[0]
    for value in vals[1:]:
        if value != prev + 1:
            out.append((start, prev))
            start = value
        prev = value
    out.append((start, prev))
    return out


def _bbox(points: list[tuple[int, int]]) -> dict[str, int] | None:
    if not points:
        return None
    xs, ys = [p[0] for p in points], [p[1] for p in points]
    return {"x0": min(xs), "y0": min(ys), "x1": max(xs) + 1, "y1": max(ys) + 1}


def clean_small_alpha_components(image: Image.Image) -> Image.Image:
    """Keep only the principal alpha>0 component and discard detached artifacts."""
    image = image.convert("RGBA")
    alpha = image.getchannel("A")
    w, h = image.size
    active = {(x, y) for y in range(h) for x in range(w) if alpha.getpixel((x, y)) > 0}
    components: list[set[tuple[int, int]]] = []
    while active:
        seed = active.pop()
        comp = {seed}
        queue = deque([seed])
        while queue:
            x, y = queue.popleft()
            for ny in range(max(0, y - 1), min(h, y + 2)):
                for nx in range(max(0, x - 1), min(w, x + 2)):
                    p = (nx, ny)
                    if p in active:
                        active.remove(p)
                        comp.add(p)
                        queue.append(p)
        components.append(comp)
    keep = max(components, key=len) if components else set()
    cleaned = Image.new("L", image.size, 0)
    px = cleaned.load()
    for x, y in keep:
        px[x, y] = alpha.getpixel((x, y))
    image.putalpha(cleaned)
    return image


def _row_bounds(alpha, y: int, cx: int, max_radius: int = 16) -> tuple[int, int] | None:
    xs = [x for x in range(max(0, cx - max_radius), min(CANVAS[0], cx + max_radius + 1)) if alpha.getpixel((x, y)) > 0]
    runs = _runs(xs)
    if not runs:
        return None
    return min(runs, key=lambda run: 0 if run[0] <= cx <= run[1] else min(abs(cx - run[0]), abs(cx - run[1])))


def _neutral_row_bounds(image: Image.Image, y: int, cx: int, max_radius: int = 16) -> tuple[int, int] | None:
    """Find the base garment's real row contour, excluding skin and detached pixels."""
    rgba = image.load()
    alpha = image.getchannel("A")
    xs = []
    for x in range(max(0, cx - max_radius), min(CANVAS[0], cx + max_radius + 1)):
        if alpha.getpixel((x, y)) == 0:
            continue
        rgb = rgba[x, y][:3]
        if _skin(rgb) or max(rgb) > 215 or max(rgb) - min(rgb) > 78:
            continue
        xs.append(x)
    runs = _runs(xs)
    if not runs:
        return None
    best = min(runs, key=lambda run: 0 if run[0] <= cx <= run[1] else min(abs(cx - run[0]), abs(cx - run[1])))
    return best if best[1] - best[0] >= 2 else None


def analyze_body(image: Image.Image) -> dict:
    """Measure landmarks from the actual alpha>0 rows and skin pixels of each base."""
    image = clean_small_alpha_components(image)
    px = image.load()
    alpha = image.getchannel("A")
    points = [(x, y) for y in range(image.height) for x in range(image.width) if alpha.getpixel((x, y)) > 0]
    box = _bbox(points)
    if not box:
        raise ValueError("base_has_no_alpha")
    top, bottom = box["y0"], box["y1"] - 1
    height = bottom - top + 1
    skin_points = [(x, y) for x, y in points if _skin(px[x, y][:3])]
    # The face scan ends above the shoulder/arm band; alpha still defines its silhouette.
    face_scan_end = min(bottom, top + round(height * 0.29))
    face = [(x, y) for x, y in skin_points if top + 2 <= y <= face_scan_end]
    center_x = float(statistics.median([x for x, _ in face])) if face else (box["x0"] + box["x1"] - 1) / 2
    cx = int(round(center_x))
    face_box = _bbox(face)
    face_top = face_box["y0"] if face_box else top + round(height * .12)
    face_bottom = face_box["y1"] - 1 if face_box else top + round(height * .28)
    head_end = min(bottom, max(face_bottom + 2, top + round(height * .25)))
    head_points = [(x, y) for x, y in points if top <= y <= head_end]
    head_box = _bbox(head_points) or box

    shoulder_y = min(bottom - 18, max(head_end, top + round(height * .25)))
    shoulder_points = [(x, y) for x, y in points if shoulder_y <= y <= min(bottom, shoulder_y + round(height * .14))]
    shoulder_box = _bbox(shoulder_points) or box
    shoulder_span = max(1, shoulder_box["x1"] - shoulder_box["x0"])

    split_y = None
    scan_start = max(shoulder_y + round(height * .28), top + round(height * .49))
    for y in range(scan_start, max(scan_start, bottom - 12)):
        def gap_at(row: int) -> bool:
            center_clear = all(alpha.getpixel((x, row)) == 0 for x in range(max(0, cx - 1), min(image.width, cx + 2)))
            left = any(alpha.getpixel((x, row)) > 0 for x in range(max(0, cx - 16), max(0, cx - 2)))
            right = any(alpha.getpixel((x, row)) > 0 for x in range(min(image.width, cx + 2), min(image.width, cx + 17)))
            return center_clear and left and right
        if y + 1 <= bottom and gap_at(y) and gap_at(y + 1):
            split_y = y
            break
    if split_y is None:
        split_y = top + round(height * .66)
    waist_y = max(shoulder_y + 8, split_y - 3)

    blue_rows = []
    for y in range(max(top + round(height * .66), bottom - 20), bottom + 1):
        count = 0
        for x in range(image.width):
            if alpha.getpixel((x, y)) == 0:
                continue
            r, g, b, _ = px[x, y]
            if b > r + 12 and b >= g * .82 and b < 220:
                count += 1
        if count >= 2:
            blue_rows.append(y)
    feet_y = max(top + round(height * .76), (min(blue_rows) - 1 if blue_rows else bottom - 7))
    feet_y = min(feet_y, bottom - 3)

    garment_xs = [x for x, y in points if shoulder_y + 3 <= y < waist_y - 1 and abs(x - cx) <= 18
                  and not _skin(px[x, y][:3]) and max(px[x, y][:3]) <= 215
                  and max(px[x, y][:3]) - min(px[x, y][:3]) <= 78]
    body_center_x = float(statistics.median(garment_xs)) if garment_xs else center_x
    body_cx = int(round(body_center_x))
    measured_widths = []
    for y in range(shoulder_y + 2, waist_y + 1):
        run = _neutral_row_bounds(image, y, body_cx, 16)
        if run:
            measured_widths.append(run[1] - run[0] + 1)
    torso_half = max(5, min(11, round(statistics.median(measured_widths) / 2))) if measured_widths else max(5, min(11, round(shoulder_span * .255)))
    arms = [(x, y) for x, y in skin_points if shoulder_y <= y < waist_y and abs(x - body_cx) > torso_half]
    torso_pts = [(x, y) for x, y in points if shoulder_y <= y < waist_y and abs(x - body_cx) <= torso_half + 2]
    waist_pts = [(x, y) for x, y in points if abs(y - waist_y) <= 1]
    leg_pts = [(x, y) for x, y in points if split_y - 1 <= y < feet_y]
    foot_pts = [(x, y) for x, y in points if feet_y <= y <= bottom]
    return {
        "alphaBBox": box,
        "head": {"bbox": head_box, "centerX": round(center_x, 2), "faceBBox": face_box, "hairlineY": face_top},
        "shoulders": {"bbox": shoulder_box, "y": shoulder_y, "span": shoulder_span},
        "torso": {"bbox": _bbox(torso_pts), "halfWidth": torso_half, "centerX": round(body_center_x, 2)},
        "arms": {"bbox": _bbox(arms)},
        "waist": {"bbox": _bbox(waist_pts), "y": waist_y, "legSplitY": split_y},
        "legs": {"bbox": _bbox(leg_pts)},
        "feet": {"bbox": _bbox(foot_pts), "y": feet_y},
        "_image": image,
        "_alpha": alpha,
        "_skin": skin_points,
    }


def _mask_from_pixels(pixels: set[tuple[int, int]]) -> Image.Image:
    mask = Image.new("L", CANVAS, 0)
    p = mask.load()
    for x, y in pixels:
        if 0 <= x < CANVAS[0] and 0 <= y < CANVAS[1]:
            p[x, y] = 255
    return mask


def _paint(layer: Image.Image, mask: Image.Image, color: tuple[int, int, int]) -> None:
    swatch = Image.new("RGBA", CANVAS, (*color, 0))
    swatch.putalpha(mask)
    layer.alpha_composite(swatch)


def _outlined_fill(layer: Image.Image, mask: Image.Image, color: tuple[int, int, int], outline=(21, 20, 30)) -> None:
    if mask.getbbox() is None:
        return
    eroded = mask.filter(ImageFilter.MinFilter(3))
    edge = ImageChops.subtract(mask, eroded)
    _paint(layer, mask, color)
    _paint(layer, edge, outline)


def _clip_rect(mask: Image.Image, bounds: tuple[int, int, int, int]) -> Image.Image:
    rect = Image.new("L", CANVAS, 0)
    ImageDraw.Draw(rect).rectangle(bounds, fill=255)
    return ImageChops.multiply(mask, rect)


def _draw_details(layer: Image.Image, mask: Image.Image, profile: dict, spec: dict) -> None:
    cx = round(profile["torso"]["centerX"])
    top, waist = profile["shoulders"]["y"], profile["waist"]["y"]
    torso = profile["torso"]["halfWidth"]
    accent = spec["accent"]
    detail = Image.new("L", CANVAS, 0)
    d = ImageDraw.Draw(detail)
    motif = spec["motif"]
    if motif == "tee":
        d.line((cx - 3, top + 3, cx, top + 6, cx + 3, top + 3), fill=255, width=1)
        d.line((cx - torso + 2, waist - 4, cx + torso - 2, waist - 4), fill=255, width=1)
    elif motif == "hoodie":
        d.line((cx - 4, top + 2, cx, top + 6, cx + 4, top + 2), fill=255, width=1)
        d.rectangle((cx - 3, max(top + 7, waist - 9), cx + 3, max(top + 8, waist - 7)), fill=255)
        d.point((cx - 2, top + 7), fill=255); d.point((cx + 2, top + 7), fill=255)
    elif motif in ("tech", "cyber", "tactical"):
        d.line((cx - torso + 2, top + 4, cx - torso + 2, waist - 3), fill=255, width=1)
        d.line((cx + torso - 2, top + 4, cx + torso - 2, waist - 3), fill=255, width=1)
        d.line((cx - 3, top + 3, cx, top + 6, cx + 3, top + 3), fill=255, width=1)
        d.point((cx, top + 9), fill=255)
        if motif == "tactical":
            d.line((cx - 2, waist - 6, cx + 2, waist - 6), fill=255, width=1)
    elif motif == "armor":
        d.line((cx - torso + 2, top + 4, cx - 2, top + 8, cx + torso - 2, top + 4), fill=255, width=1)
        d.line((cx - torso + 2, waist - 5, cx, waist - 2, cx + torso - 2, waist - 5), fill=255, width=1)
    elif motif == "cropped":
        d.line((cx - 4, top + 3, cx, top + 7, cx + 4, top + 3), fill=255, width=1)
        d.line((cx - torso + 2, waist - 2, cx + torso - 2, waist - 2), fill=255, width=1)
    elif motif == "goku":
        d.line((cx - 4, top + 2, cx - 1, top + 7, cx + 1, top + 7, cx + 4, top + 2), fill=255, width=2)
        d.line((cx - torso + 2, waist - 4, cx + torso - 2, waist - 4), fill=255, width=2)
        d.line((cx - torso + 1, waist - 1, cx + torso - 1, waist - 1), fill=255, width=1)
    elif motif == "shinigami":
        d.line((cx - 4, top + 2, cx - 1, top + 8, cx + 2, top + 11), fill=255, width=1)
        d.line((cx + 4, top + 2, cx + 1, top + 8, cx - 2, top + 11), fill=255, width=1)
        d.line((cx - torso + 1, waist - 3, cx + torso - 1, waist - 3), fill=255, width=2)
    clipped = ImageChops.multiply(detail, mask)
    _paint(layer, clipped, accent)


def draw_outfit(base: Image.Image, profile: dict, style_name: str) -> Image.Image:
    spec = STYLE[style_name]
    alpha = profile["_alpha"]
    skin = set(profile["_skin"])
    cx = round(profile["torso"]["centerX"])
    y0, waist = profile["shoulders"]["y"], profile["waist"]["y"]
    split_y, feet_y = profile["waist"]["legSplitY"], profile["feet"]["y"]
    half = profile["torso"]["halfWidth"]
    layer = Image.new("RGBA", CANVAS, (0, 0, 0, 0))

    # Torso shape follows per-row alpha bounds around the separately measured body axis.
    top_pixels: set[tuple[int, int]] = set()
    span = max(1, waist - y0)
    for y in range(y0, waist + 1):
        t = (y - y0) / span
        if t < .22:
            row_half = max(3, round(half * (.50 + t * 2.27)))
        elif t < .42:
            row_half = half
        else:
            row_half = max(3, round(half * (1 - .42 * ((t - .42) / .58))))
        bounds = _row_bounds(alpha, y, cx, max_radius=18)
        if bounds:
            lo = max(bounds[0], cx - row_half)
            hi = min(bounds[1], cx + row_half)
        else:
            lo, hi = cx - row_half, cx + row_half
        for x in range(lo, hi + 1):
            if alpha.getpixel((x, y)) > 0:
                top_pixels.add((x, y))
    top_mask = _mask_from_pixels(top_pixels)
    if spec["crop"] if "crop" in spec else False:
        crop_y = max(y0 + 4, waist - 2)
        top_mask = _clip_rect(top_mask, (0, 0, 63, crop_y))

    sleeve_pixels: set[tuple[int, int]] = set()
    if spec["sleeves"]:
        for x, y in skin:
            if y0 + 2 <= y <= waist and (x < cx - half - 1 or x > cx + half + 1) and abs(x - cx) <= 18:
                sleeve_pixels.add((x, y))
    sleeves = _mask_from_pixels(sleeve_pixels)
    top_all = ImageChops.lighter(top_mask, sleeves)
    _outlined_fill(layer, top_all, spec["top"], tuple(spec["top_sh"]))

    # One-pixel pixel-art shading on the left plane and a top-edge light catch.
    shade_pixels = {(x, y) for x, y in top_pixels if x <= cx - max(2, half // 2)}
    _paint(layer, ImageChops.multiply(_mask_from_pixels(shade_pixels), top_mask), spec["top_sh"])
    hi_pixels = {(x, y) for x, y in top_pixels if y <= y0 + 2 and abs(x - cx) <= max(2, half - 2)}
    _paint(layer, ImageChops.multiply(_mask_from_pixels(hi_pixels), top_mask), spec["top_hi"])
    _draw_details(layer, top_all, profile, spec)

    # Pants cover the hips/legs using the actual alpha silhouette, never a skewed cutout.
    pant_pixels: set[tuple[int, int]] = set()
    for y in range(max(y0, waist), feet_y):
        for x in range(CANVAS[0]):
            if alpha.getpixel((x, y)) == 0:
                continue
            if y < split_y:
                if abs(x - cx) <= half + 3:
                    pant_pixels.add((x, y))
            else:
                pant_pixels.add((x, y))
    pants = _mask_from_pixels(pant_pixels)
    _outlined_fill(layer, pants, spec["pants"], tuple(spec["top_sh"]))
    pant_shade = {(x, y) for x, y in pant_pixels if x < cx - max(2, half // 2)}
    _paint(layer, ImageChops.multiply(_mask_from_pixels(pant_shade), pants), spec["top_sh"])
    pant_hi = {(x, y) for x, y in pant_pixels if abs(x - cx) <= 1 and y > split_y + 2}
    _paint(layer, ImageChops.multiply(_mask_from_pixels(pant_hi), pants), spec["pants_hi"])

    # Contrasting side stripes/leg seams, clipped to the pants mask.
    stripe = Image.new("L", CANVAS, 0)
    sd = ImageDraw.Draw(stripe)
    for y in range(split_y + 3, max(split_y + 3, feet_y - 2)):
        sd.point((max(0, cx - half + 1), y), fill=255)
        sd.point((min(63, cx + half - 1), y), fill=255)
    _paint(layer, ImageChops.multiply(stripe, pants), spec["accent"])

    # Footwear is also redrawn inside each base's measured shoe pixels.
    foot_pixels: set[tuple[int, int]] = set()
    for y in range(feet_y, CANVAS[1]):
        row = [x for x in range(CANVAS[0]) if alpha.getpixel((x, y)) > 0]
        for lo, hi in _runs(row):
            if hi - lo >= 1:
                foot_pixels.update((x, y) for x in range(lo, hi + 1))
    shoes = _mask_from_pixels(foot_pixels)
    _outlined_fill(layer, shoes, spec["shoes"], (18, 19, 29))
    # Two short laces on the front/top of each shoe, derived from the foot-row runs.
    lace = Image.new("L", CANVAS, 0)
    ld = ImageDraw.Draw(lace)
    for y in range(feet_y + 1, min(profile["alphaBBox"]["y1"] - 2, feet_y + 5)):
        row = [x for x in range(CANVAS[0]) if shoes.getpixel((x, y)) > 0]
        for lo, hi in _runs(row):
            if hi - lo >= 3:
                mid = (lo + hi) // 2
                ld.point((mid, y), fill=255)
                if hi - lo >= 6:
                    ld.point((mid - 1, y + 1), fill=255)
    _paint(layer, ImageChops.multiply(lace, shoes), spec["shoe_hi"])
    return layer


def _head_row_bounds(alpha, y: int, cx: int, radius: int) -> tuple[int, int] | None:
    xs = [x for x in range(max(0, cx - radius), min(64, cx + radius + 1)) if alpha.getpixel((x, y)) > 0]
    runs = _runs(xs)
    if not runs:
        return None
    return max(runs, key=lambda r: min(r[1] - r[0] + 1, radius * 2 + 1))


def draw_head_layer(base: Image.Image, profile: dict, name: str) -> Image.Image:
    kind, main, highlight = HAIR_STYLE[name]
    alpha = profile["_alpha"]
    skin = set(profile["_skin"])
    cx = round(profile["head"]["centerX"])
    face_box = profile["head"]["faceBBox"] or profile["head"]["bbox"]
    head_box = profile["head"]["bbox"]
    face_top = profile["head"]["hairlineY"]
    face_bottom = min(profile["shoulders"]["y"] - 1, face_box["y1"] - 1)
    top = head_box["y0"]
    width = max(7, min(24, face_box["x1"] - face_box["x0"] + 5))
    cap_bottom = min(face_bottom, face_top + 2)
    layer = Image.new("RGBA", CANVAS, (0, 0, 0, 0))

    if kind in ("hood", "visor", "mask", "glasses", "ears", "headset"):
        # Leave the native base hair in place for accessories; draw each item from face anchors.
        item_mask = Image.new("L", CANVAS, 0)
        d = ImageDraw.Draw(item_mask)
        if kind == "hood":
            # Hood lining sits over the outer hair silhouette; face remains visible.
            for y in range(top + 2, cap_bottom + 1):
                bounds = _head_row_bounds(alpha, y, cx, width // 2 + 3)
                if bounds:
                    d.line((bounds[0], y, bounds[1], y), fill=255, width=1)
            d.line((max(0, face_box["x0"] - 2), face_top + 3, max(0, face_box["x0"] - 2), face_bottom - 1), fill=255, width=2)
            d.line((min(63, face_box["x1"] + 1), face_top + 3, min(63, face_box["x1"] + 1), face_bottom - 1), fill=255, width=2)
            _paint(layer, ImageChops.multiply(item_mask, alpha), main)
            lining = Image.new("L", CANVAS, 0); ld = ImageDraw.Draw(lining)
            ld.line((cx - 3, face_top + 2, cx, face_top + 6, cx + 3, face_top + 2), fill=255, width=1)
            _paint(layer, ImageChops.multiply(lining, alpha), highlight)
            return layer
        eye_y = face_top + max(4, round((face_bottom - face_top) * .54))
        if kind == "visor":
            d.rectangle((face_box["x0"] - 1, eye_y - 1, face_box["x1"], eye_y + 2), fill=255)
            _paint(layer, ImageChops.multiply(item_mask, alpha), main)
            shine = Image.new("L", CANVAS, 0); ImageDraw.Draw(shine).line((face_box["x0"] + 2, eye_y, face_box["x1"] - 2, eye_y), fill=255, width=1)
            _paint(layer, ImageChops.multiply(shine, alpha), highlight)
            return layer
        if kind == "mask":
            d.polygon([(face_box["x0"] + 1, eye_y + 2), (face_box["x1"] - 2, eye_y + 2), (face_box["x1"] - 1, face_bottom - 1), (cx, face_bottom + 1), (face_box["x0"], face_bottom - 1)], fill=255)
            _paint(layer, ImageChops.multiply(item_mask, alpha), main)
            seam = Image.new("L", CANVAS, 0); ImageDraw.Draw(seam).line((cx - 2, eye_y + 5, cx + 2, eye_y + 5), fill=255, width=1)
            _paint(layer, ImageChops.multiply(seam, alpha), highlight)
            return layer
        if kind == "glasses":
            d.rectangle((face_box["x0"] + 1, eye_y, cx - 1, eye_y + 2), fill=255)
            d.rectangle((cx + 1, eye_y, face_box["x1"] - 2, eye_y + 2), fill=255)
            d.line((cx - 1, eye_y + 1, cx + 1, eye_y + 1), fill=255, width=1)
        elif kind in ("ears", "headset"):
            d.rectangle((max(0, face_box["x0"] - 3), eye_y - 1, max(0, face_box["x0"]), eye_y + 4), fill=255)
            d.rectangle((min(63, face_box["x1"] - 1), eye_y - 1, min(63, face_box["x1"] + 2), eye_y + 4), fill=255)
            if kind == "headset":
                d.line((face_box["x0"] - 1, eye_y - 2, cx, eye_y - 5, face_box["x1"], eye_y - 2), fill=255, width=1)
        _paint(layer, ImageChops.multiply(item_mask, alpha), main)
        shine = Image.new("L", CANVAS, 0)
        ImageDraw.Draw(shine).point((cx + 2, eye_y), fill=255)
        _paint(layer, ImageChops.multiply(shine, alpha), highlight)
        return layer

    hair_pixels: set[tuple[int, int]] = set()
    for y in range(top, cap_bottom + 1):
        bounds = _head_row_bounds(alpha, y, cx, width // 2 + 4)
        if not bounds:
            continue
        lo, hi = bounds
        # Slightly scalloped hairline; preserve the face and only fringe 1–3 pixels.
        if y > face_top:
            taper = max(0, y - face_top - 1)
            lo += min(2, taper)
            hi -= min(2, taper)
        for x in range(lo, hi + 1):
            if alpha.getpixel((x, y)) > 0 and (y < face_top + 1 or (x, y) not in skin):
                hair_pixels.add((x, y))
    # Side locks use alpha boundaries and exclude face skin, so they follow each head width.
    face_left, face_right = face_box["x0"], face_box["x1"] - 1
    lock_end = profile["shoulders"]["y"] - 2 if kind in ("long-violet", "long-silver") else face_bottom
    for y in range(face_top, lock_end + 1):
        bounds = _head_row_bounds(alpha, y, cx, width // 2 + 5)
        if not bounds:
            continue
        lo, hi = bounds
        for x in range(lo, min(face_left + 2, hi + 1)):
            if alpha.getpixel((x, y)) > 0 and (x, y) not in skin:
                hair_pixels.add((x, y))
        for x in range(max(face_right - 1, lo), hi + 1):
            if alpha.getpixel((x, y)) > 0 and (x, y) not in skin:
                hair_pixels.add((x, y))
    # Long hair falls beside the neck; use only the actual opaque side silhouette.
    if kind in ("long-violet", "long-silver"):
        for y in range(face_bottom + 1, lock_end + 1):
            for x in range(max(0, cx - width // 2 - 4), min(64, cx + width // 2 + 5)):
                if alpha.getpixel((x, y)) > 0 and abs(x - cx) >= max(4, width // 3):
                    hair_pixels.add((x, y))
    hair_mask = _mask_from_pixels(hair_pixels)
    _outlined_fill(layer, hair_mask, main, (24, 20, 28))

    # Pixel highlights and style-specific crown/strands, all clipped to the measured head mask.
    shine = Image.new("L", CANVAS, 0); sd = ImageDraw.Draw(shine)
    if kind.startswith("spikes"):
        sd.line((cx - 4, top + 4, cx - 2, top, cx, top + 4, cx + 2, top - 1, cx + 4, top + 5), fill=255, width=1)
    elif kind in ("short", "undercut"):
        sd.line((cx - 4, top + 4, cx - 1, top + 2, cx + 2, top + 3), fill=255, width=1)
    else:
        sd.line((cx - 4, top + 4, cx - 1, top + 2
, cx + 2, top + 3), fill=255, width=1)
    clipped_shine = ImageChops.multiply(shine, hair_mask)
    _paint(layer, clipped_shine, highlight)
    if kind == "split":
        split_pixels = {(x, y) for x, y in hair_pixels if x > cx}
        _paint(layer, _mask_from_pixels(split_pixels), (83, 222, 113))
    return layer


def _base_asset(name: str, gender: str, body_type: str) -> Image.Image:
    path = BASE_DIR / f"{name}.png"
    if path.exists():
        image = Image.open(path).convert("RGBA")
    else:
        # The atlas is used only to recover missing bases, never for clothing/head layers.
        atlas = Image.open(SOURCE / "profile-bases-atlas.png").convert("RGBA")
        index = next(i for i, (n, _, _) in enumerate(BASES) if n == name)
        cell_w, cell_h = atlas.width // 4, atlas.height // 2
        cell = atlas.crop(((index % 4) * cell_w, (index // 4) * cell_h, (index % 4 + 1) * cell_w, (index // 4 + 1) * cell_h))
        alpha_bbox = cell.getchannel("A").getbbox()
        if not alpha_bbox:
            raise ValueError(f"missing_base_alpha:{name}")
        sprite = cell.crop(alpha_bbox)
        sprite.thumbnail((56, 90), Image.Resampling.LANCZOS)
        image = Image.new("RGBA", CANVAS, (0, 0, 0, 0))
        image.alpha_composite(sprite, ((64 - sprite.width) // 2, 94 - sprite.height))
    image = clean_small_alpha_components(image)
    image.save(path, optimize=True)
    return image


def _canonical_body(gender: str) -> tuple[str, Image.Image, dict]:
    name = "base-m-adult" if gender == "male" else "base-f-adult"
    base = _base_asset(name, gender, "adult")
    return name, base, analyze_body(base)


def _save_layer_family(name: str, drawer, gender: str) -> None:
    adult_base_name, adult_base, adult_profile = _canonical_body(gender)
    canonical = drawer(adult_base, adult_profile, name)
    canonical.save(LAYER_DIR / f"{name}.png", optimize=True)
    for base_name, base_gender, body_type in BASES:
        base = _base_asset(base_name, base_gender, body_type)
        profile = analyze_body(base)
        layer = drawer(base, profile, name)
        layer.save(LAYER_DIR / f"{name}_{body_type}.png", optimize=True)


def _verification_sheet(landmarks: dict[str, dict]) -> None:
    # One dressed example of every distinct base, upscaled with nearest-neighbour pixels.
    examples = [
        ("base-m-young", "outfit-goku-gi-m", "hair-goku-spikes"),
        ("base-m-adult", "outfit-shinigami-m", "hair-ichigo-spikes"),
        ("base-m-muscular", "outfit-cyan-cyber-m", "hair-silver-m"),
        ("base-m-old", "outfit-yellow-hoodie-m", "hair-brown-m"),
        ("base-f-young", "outfit-magenta-tech-f", "hair-short-f"),
        ("base-f-adult", "outfit-silver-armor-f", "hair-violet-long-f"),
        ("base-f-muscular", "outfit-cyan-cyber-f", "hair-teal-undercut-f"),
        ("base-f-old", "outfit-navy-tactical-f", "hair-silver-f"),
    ]
    cell_w, cell_h, gap = CANVAS[0] * SCALE, CANVAS[1] * SCALE, 16
    cols, rows = 4, 2
    sheet = Image.new("RGBA", (cols * cell_w + (cols + 1) * gap, rows * cell_h + (rows + 1) * gap), (8, 13, 25, 255))
    draw = ImageDraw.Draw(sheet)
    for i, (base_name, outfit_name, hair_name) in enumerate(examples):
        gender = "male" if "-m-" in base_name else "female"
        body_type = base_name.rsplit("-", 1)[-1]
        base = _base_asset(base_name, gender, body_type)
        profile = analyze_body(base)
        composed = base.copy()
        outfit = draw_outfit(base, profile, OUTFIT_STYLE[outfit_name])
        hair = draw_head_layer(base, profile, hair_name)
        composed.alpha_composite(outfit)
        composed.alpha_composite(hair)
        scaled = composed.resize((cell_w, cell_h), Image.Resampling.NEAREST)
        col, row = i % cols, i // cols
        x, y = gap + col * (cell_w + gap), gap + row * (cell_h + gap)
        sheet.alpha_composite(scaled, (x, y))
        draw.rectangle((x - 1, y - 1, x + cell_w, y + cell_h), outline=(0, 240, 255, 150), width=1)
    path = VERIFY_DIR / "profile-dressed-verification.png"
    sheet.save(path, optimize=True)


def main() -> None:
    BASE_DIR.mkdir(parents=True, exist_ok=True)
    LAYER_DIR.mkdir(parents=True, exist_ok=True)
    landmarks: dict[str, dict] = {}
    for name, gender, body_type in BASES:
        base = _base_asset(name, gender, body_type)
        profile = analyze_body(base)
        landmarks[name] = {key: value for key, value in profile.items() if not key.startswith("_")}

    for name in OUTFIT_NAMES:
        gender = "female" if name.endswith("-f") else "male"
        _save_layer_family(name, lambda base, profile, _name, style=OUTFIT_STYLE[name]: draw_outfit(base, profile, style), gender)
    for name in HEAD_NAMES:
        # Hair and accessories are redrawn independently over each base's alpha/face anchor.
        _save_layer_family(name, lambda base, profile, item=name: draw_head_layer(base, profile, item), "male")

    _verification_sheet(landmarks)
    manifest = {
        "canvas": {"width": CANVAS[0], "height": CANVAS[1], "feetY": 94},
        "generation": "direct pixel-art drawing; no external outfit/head sprite-sheet crops",
        "sourceBases": "public/assets/custom/bases/*.png",
        "paletteReferences": ["tools/profile-atlases/profile-outfits-atlas.png", "tools/profile-atlases/profile-heads-atlas.png"],
        "bodyLandmarksFromAlpha": landmarks,
        "anchorMethod": "alpha>0 silhouette rows + face-skin center; torso, split waist, legs and footwear are measured per base",
        "verificationSheet": "tools/profile-atlases/profile-dressed-verification.png",
        "outfits": OUTFIT_NAMES,
        "hairAndAccessories": HEAD_NAMES,
        "variantsPerItem": ["young", "adult", "muscular", "old"],
    }
    (OUT / "profile-atlas-manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Generated {len(OUTFIT_NAMES)} outfit designs × 4 silhouettes and {len(HEAD_NAMES)} hair/accessory designs × 4 silhouettes.")
    print(f"Alpha landmarks extracted for {len(landmarks)} bases; visual check: {VERIFY_DIR / 'profile-dressed-verification.png'}")


if __name__ == "__main__":
    main()
