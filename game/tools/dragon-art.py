"""Prepare ImageGen reference pairs and package their finished transparent sprites."""

import argparse
import hashlib
import json
import os
import re
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageOps


GAME = Path(__file__).resolve().parents[1]
CATALOG = GAME.parent / "references" / "fandom-dragons"
SPRITES = GAME / "www" / "assets" / "dragons"
STYLE = GAME / "www" / "assets" / "dragons" / "ember.webp"
NATIVES = {"amber", "aurora", "bloom", "ember", "grove", "mist", "tide"}
MAX_EDGE = 384
MARGIN = 5

AVOCADO = ("Create one completely new game creature sprite for the Dragon Atlas, Avocado Dragon. "
           "First image is inspiration for its fruit motif and green palette only. Second is our project's "
           "style reference: painterly whimsical small fantasy dragon, rich gouache and watercolor textures, "
           "bright curious eyes, handsomely shaped horns, organic details. Invent a distinctive new design: "
           "squat cheerful moss-green hatchling with scalloped avocado-skin armor, the polished brown stone "
           "in a pale yellow-green belly rosette, two leafy ears, bright gold eyes and a small tail tuft of "
           "new leaves. One whole dragon at a three-quarter angle facing left, all four feet plus tail visible. "
           "Full body with breathing space. Firm silhouette and details that read at 96 pixels. Same illustrated "
           "material and craftsmanship as the second reference. Isolated, transparent, no cast shadow, no "
           "scenery, lettering or border. Asset id dml-1042.")


def recipes():
    with (CATALOG / "generation.jsonl").open(encoding="utf-8") as source:
        for line in source:
            spec = json.loads(line)
            dragon_id = spec["id"]
            if not re.fullmatch(r"dml-[0-9]+", dragon_id):
                raise ValueError(f"Invalid catalog ID {dragon_id!r}")
            reference = CATALOG / spec["referenceImage"]
            if not reference.is_file():
                raise FileNotFoundError(reference)
            prompt = (
                f"Design one completely original Dragon Atlas game creature: {spec['nameRu']} "
                f"({spec['nameEn'] or spec['nameRu']}). First input is the species concept reference. "
                "Look closely at its motif, distinctive anatomy, important materials and palette. "
                "Reinvent those cues in a fresh silhouette, fresh pose, new horns, ornament and markings. "
                "Second input is our game's art direction only: warm hand-painted gouache, softly modelled "
                "volumes, tactile scales, expressive bright eyes and strong clear contours. "
                "Match its craft and illustration style, without borrowing the fire creature's anatomy. "
                "Make the individual immediately recognizable by its own species concept. Honor its body "
                "plan (e.g. wing count or multiple heads if applicable). If only a head is referenced, "
                "invent a complete matching body. Single full body, three-quarter view facing left with "
                "the head on left and tail on right, balanced readable pose, feet near a common baseline. "
                "Frame the entire creature with ample clear margins. True transparent background, no shadows "
                "outside the body, no scenery, labels, text or border. Catalog brief: " + spec["prompt"]
            )
            yield {
                "id": dragon_id,
                "reference": str(reference),
                "style": str(STYLE),
                "prompt": AVOCADO if dragon_id == "dml-1042" else prompt,
            }


def package(dragon_id, source):
    if not re.fullmatch(r"dml-[0-9]+", dragon_id):
        raise ValueError("Expected a catalog ID such as dml-1042")
    with Image.open(source) as opened:
        image = ImageOps.exif_transpose(opened).convert("RGBA")
    alpha = image.getchannel("A")
    clear, solid = alpha.getextrema()
    if clear != 0 or solid < 240:
        raise ValueError(f"{dragon_id}: the source must be an isolated opaque subject on transparency")
    bounds = alpha.point(lambda value: 255 if value >= 16 else 0).getbbox()
    image = image.crop(bounds)
    image.thumbnail((MAX_EDGE - 2 * MARGIN,) * 2, Image.Resampling.LANCZOS)
    image = ImageOps.expand(image, MARGIN, fill=(0, 0, 0, 0))
    SPRITES.mkdir(parents=True, exist_ok=True)
    dest = SPRITES / f"{dragon_id}.webp"
    with tempfile.NamedTemporaryFile(dir=SPRITES, suffix=".tmp", delete=False) as handle:
        temp_path = Path(handle.name)
    try:
        image.save(temp_path, format="WEBP", quality=88, method=4, alpha_quality=100)
        os.replace(temp_path, dest)
    finally:
        temp_path.unlink(missing_ok=True)


def check():
    status = json.loads((GAME / "art-status.json").read_text(encoding="utf-8"))
    expected = NATIVES | {item["id"] for item in status["ready"]}
    pending = {item["id"] for item in status["pending"]}
    actual = {file.stem for file in SPRITES.glob("*.webp")}
    if expected - actual or actual - expected - pending:
        raise ValueError(f"{len(expected - actual)} missing, {len(actual - expected - pending)} unexpected sprites")
    digests = set()
    for dragon_id in sorted(expected):
        path = SPRITES / f"{dragon_id}.webp"
        with Image.open(path) as opened:
            opened.load()
            if opened.format != "WEBP" or opened.mode != "RGBA" or max(opened.size) > MAX_EDGE:
                raise ValueError(f"Unexpected sprite format: {path}")
            alpha = opened.getchannel("A")
            clear, solid = alpha.getextrema()
            if clear != 0 or solid < 240 or not alpha.getbbox():
                raise ValueError(f"Missing sprite or transparency: {path}")
            digest = hashlib.sha256(opened.tobytes()).digest()
            if digest in digests:
                raise ValueError(f"Duplicate artwork: {path}")
            digests.add(digest)
    print(f"Verified {len(expected)} unique transparent game sprites")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    prepare = commands.add_parser("prepare", help="write one ImageGen job per line")
    prepare.add_argument("--output", type=Path)
    prepare.add_argument("--pending", action="store_true", help="only list species without a packaged sprite")
    pack = commands.add_parser("import", help="optimize a finished ImageGen PNG for the game")
    pack.add_argument("id")
    pack.add_argument("source", type=Path)
    commands.add_parser("check", help="verify completeness, uniqueness and image format")
    args = parser.parse_args()
    if args.command == "prepare":
        jobs = "".join(json.dumps(item, ensure_ascii=False) + "\n" for item in recipes()
                       if not args.pending or not (SPRITES / (item["id"] + ".webp")).is_file())
        if args.output:
            args.output.write_text(jobs, encoding="utf-8")
        else:
            sys.stdout.buffer.write(jobs.encode("utf-8"))
    elif args.command == "import":
        package(args.id, args.source)
    else:
        check()


if __name__ == "__main__":
    main()
