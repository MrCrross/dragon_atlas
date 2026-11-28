"""Pack one transparent, two-cell ImageGen growth sheet for a released dragon."""

import argparse
import hashlib
import json
import re
from pathlib import Path

from PIL import Image, ImageOps


GAME = Path(__file__).resolve().parents[1]
OUTPUT = GAME / "www/assets/dragons/stages"
STAGES = ("baby", "young")
NATIVES = {"ember", "grove", "tide", "aurora", "mist", "bloom", "amber"}


def species():
    status = json.loads((GAME / "art-status.json").read_text(encoding="utf-8"))
    return NATIVES | {row["id"] for row in status["ready"]}


def check_key(key):
    if key not in NATIVES and not (re.fullmatch(r"dml-[0-9]+", key) and
                                  (OUTPUT.parent / (key + ".webp")).is_file()):
        raise ValueError(f"Missing adult sprite for {key}")


def prepare_sprite(cell):
    bounds = cell.getchannel("A").point(lambda a: 255 if a >= 16 else 0).getbbox()
    if not bounds or cell.getchannel("A").getextrema() != (0, 255):
        raise ValueError("Expected an opaque subject on transparency")
    cell = cell.crop(bounds)
    cell.thumbnail((310, 310), Image.Resampling.LANCZOS)
    return ImageOps.expand(cell, 5, fill=(0, 0, 0, 0))


def save(key, stage, image):
    OUTPUT.mkdir(exist_ok=True, parents=True)
    image.save(OUTPUT / f"{key}-{stage}.webp", format="WEBP", quality=87, method=4)


def pack(key, source):
    check_key(key)
    with Image.open(source) as sheet:
        image = sheet.convert("RGBA")
    width, height = image.size
    mask = image.getchannel("A").point(lambda a: 255 if a >= 40 else 0)
    if mask.getextrema() != (0, 255):
        raise ValueError("Expected solid artwork on a transparent canvas")
    # Find the real gutter. Model sheets do not always center the two cells exactly.
    columns, _ = mask.getprojection()
    gaps = [(match.start(), match.end()) for match in re.finditer("0+", "".join(map(str, columns)))]
    choices = [(a, b) for a, b in gaps if a < width * .70 and b > width * .30
               and a > 0 and b < width and b - a >= 3]
    if not choices:
        raise ValueError(f"No clear gap between the two subjects: {key}")
    a, b = min(choices, key=lambda gap: abs(sum(gap) / 2 - width / 2))
    seam = (a + b) // 2
    packed = []
    for stage, (left, right) in zip(STAGES, [(0, seam), (seam, width)]):
        cell = image.crop((left, 0, right, height))
        bounds = cell.getchannel("A").point(lambda a: 255 if a >= 16 else 0).getbbox()
        if not bounds or bounds[2] - bounds[0] < width * .10 or bounds[3] - bounds[1] < height * .25:
            raise ValueError(f"Incomplete {key} {stage} cell")
        packed.append(prepare_sprite(cell))
    for stage, cell in zip(STAGES, packed):
        save(key, stage, cell)


def check():
    expected = {f"{key}-{stage}" for key in species() for stage in STAGES}
    actual = {p.stem for p in OUTPUT.glob("*.webp")}
    if actual != expected:
        raise ValueError(f"Missing {sorted(expected - actual)}, extra {sorted(actual - expected)}")
    seen = set()
    for key in actual:
        with Image.open(OUTPUT / f"{key}.webp") as image:
            if image.mode != "RGBA" or image.getchannel("A").getextrema() != (0, 255):
                raise ValueError(f"Invalid sprite: {key}")
            digest = hashlib.sha256(image.tobytes()).digest()
            if digest in seen:
                raise ValueError(f"Repeated sprite: {key}")
            seen.add(digest)
    print(f"Verified {len(seen)} distinct growth sprites for {len(species())} species")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    put = commands.add_parser("pack")
    put.add_argument("id")
    put.add_argument("sheet", type=Path)
    one = commands.add_parser("single", help="replace one life stage from an isolated sprite")
    one.add_argument("id")
    one.add_argument("stage", choices=STAGES)
    one.add_argument("sprite", type=Path)
    commands.add_parser("check")
    args = parser.parse_args()
    if args.command == "pack":
        pack(args.id, args.sheet)
    elif args.command == "single":
        check_key(args.id)
        with Image.open(args.sprite) as image:
            save(args.id, args.stage, prepare_sprite(image.convert("RGBA")))
    else:
        check()
