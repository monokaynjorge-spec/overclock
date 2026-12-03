#!/usr/bin/env python3
"""Slice generated profile atlases into compact transparent game sprites.

Run from the repository root with: python3 tools/build-profile-assets.py
The source atlases are kept under tools/profile-atlases; generated sprites are 64x96 bases plus trimmed layers.
"""
from __future__ import annotations

import json
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "tools" / "profile-atlases"
OUT = ROOT / "public" / "assets" / "custom"
CANVAS = (64, 96)
RESAMPLE = Image.Resampling.NEAREST
BASE_NAMES = [
    "base-m-young", "base-m-adult", "base-m-muscular", "base-m-old",
    "base-f-young", "base-f-adult", "base-f-muscular", "base-f-old",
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
ANCHORS = {
    "young": {"outfit": {"x": 32, "y": 18, "w": 41, "h": 77}, "head": {"x": 32, "y": 12, "w": 34, "h": 27}},
    "adult": {"outfit": {"x": 32, "y": 17, "w": 45, "h": 79}, "head": {"x": 32, "y": 12, "w": 36, "h": 28}},
    "muscular": {"outfit": {"x": 32, "y": 17, "w": 52, "h": 79}, "head": {"x": 32, "y": 11, "w": 38, "h": 29}},
    "old": {"outfit": {"x": 32, "y": 18, "w": 48, "h": 77}, "head": {"x": 32, "y": 11, "w": 36, "h": 29}},
}


def cell(image: Image.Image, columns: int, rows: int, index: int) -> Image.Image:
    width, height = image.size
    col, row = index % columns, index // columns
    x0, y0 = round(col * width / columns), round(row * height / rows)
    x1, y1 = round((col + 1) * width / columns), round((row + 1) * height / rows)
    return image.crop((x0, y0, x1, y1)).convert("RGBA")


def trim_alpha(image: Image.Image) -> Image.Image:
    bbox = image.getchannel("A").getbbox()
    return image.crop(bbox) if bbox else image


def fit(image: Image.Image, max_w: int, max_h: int) -> Image.Image:
    image = trim_alpha(image)
    scale = min(max_w / max(1, image.width), max_h / max(1, image.height))
    size = (max(1, round(image.width * scale)), max(1, round(image.height * scale)))
    return image.resize(size, RESAMPLE)


def make_base(source: Image.Image, index: int) -> Image.Image:
    sprite = fit(cell(source, 4, 2, index), 56, 90)
    base = Image.new("RGBA", CANVAS, (0, 0, 0, 0))
    base.alpha_composite(sprite, ((CANVAS[0] - sprite.width) // 2, CANVAS[1] - 2 - sprite.height))
    return base


def anchored_variant(source: Image.Image, anchor: dict[str, int]) -> Image.Image:
    """Fit a transparent modular layer to one body anchor on the shared 64x96 grid."""
    layer = fit(source, anchor["w"], anchor["h"])
    canvas = Image.new("RGBA", CANVAS, (0, 0, 0, 0))
    x = round(anchor["x"] - layer.width / 2)
    y = anchor["y"]
    canvas.alpha_composite(layer, (x, y))
    return canvas


def crop_reference_icons() -> None:
    image = Image.open(SOURCE / "references" / "Exemple-General.webp").convert("RGBA")
    image.load()
    pixels = image.load()
    background = image.getpixel((0, 0))
    for y in range(image.height):
        for x in range(image.width):
            r, g, b, a = pixels[x, y]
            if max(abs(r - background[0]), abs(g - background[1]), abs(b - background[2])) < 15:
                pixels[x, y] = (r, g, b, 0)
    out = OUT / "catalog" / "reference-items"
    out.mkdir(parents=True, exist_ok=True)
    rows = [("headwear", 16, 90), ("tops", 90, 164), ("pants", 164, 238), ("shoes", 238, 312)]
    for label, y0, y1 in rows:
        for col in range(10):
            icon = trim_alpha(image.crop((col * 72, y0, (col + 1) * 72, y1)))
            icon = fit(icon, 58, 58)
            tile = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
            tile.alpha_composite(icon, ((64 - icon.width) // 2, (64 - icon.height) // 2))
            tile.save(out / f"{label}-{col + 1:02d}.png", optimize=True)


def main() -> None:
    bases = Image.open(SOURCE / "profile-bases-atlas.png").convert("RGBA")
    outfits = Image.open(SOURCE / "profile-outfits-atlas.png").convert("RGBA")
    heads = Image.open(SOURCE / "profile-heads-atlas.png").convert("RGBA")
    base_dir, layer_dir = OUT / "bases", OUT / "layers"
    base_dir.mkdir(parents=True, exist_ok=True)
    layer_dir.mkdir(parents=True, exist_ok=True)

    for index, name in enumerate(BASE_NAMES):
        make_base(bases, index).save(base_dir / f"{name}.png", optimize=True)
    for index, name in enumerate(OUTFIT_NAMES):
        fit(cell(outfits, 4, 4, index), 54, 78).save(layer_dir / f"{name}.png", optimize=True)
    for index, name in enumerate(HEAD_NAMES):
        fit(cell(heads, 4, 4, index), 42, 31).save(layer_dir / f"{name}.png", optimize=True)

    for name in OUTFIT_NAMES:
        source = Image.open(layer_dir / f"{name}.png").convert("RGBA")
        for body_type, anchors in ANCHORS.items():
            anchored_variant(source, anchors["outfit"]).save(
                layer_dir / f"{name}_{body_type}.png", optimize=True
            )
    for name in HEAD_NAMES:
        source = Image.open(layer_dir / f"{name}.png").convert("RGBA")
        for body_type, anchors in ANCHORS.items():
            anchored_variant(source, anchors["head"]).save(
                layer_dir / f"{name}_{body_type}.png", optimize=True
            )

    crop_reference_icons()
    manifest = {
        "canvas": {"width": CANVAS[0], "height": CANVAS[1], "feetY": 94},
        "atlases": {
            "bases": {"path": "tools/profile-atlases/profile-bases-atlas.png", "grid": [4, 2], "cells": BASE_NAMES},
            "outfits": {"path": "tools/profile-atlases/profile-outfits-atlas.png", "grid": [4, 4], "cells": OUTFIT_NAMES},
            "heads": {"path": "tools/profile-atlases/profile-heads-atlas.png", "grid": [4, 4], "cells": HEAD_NAMES},
        },
        "anchorsByBodyType": ANCHORS,
        "referenceSheet": "tools/profile-atlases/references/Exemple-General.webp",
        "referenceIconGrid": {"columns": 10, "rows": ["headwear", "tops", "pants", "shoes"]},
        "referenceCostumes": ["Goku-Gi-reference.png", "Shinigami-reference.jpg"],
    }
    (OUT / "profile-atlas-manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Generated {len(BASE_NAMES)} bases, {len(OUTFIT_NAMES) * 4} silhouette-fit outfit layers, {len(HEAD_NAMES) * 4} anchored head layers and 40 reference icons.")


if __name__ == "__main__":
    main()
