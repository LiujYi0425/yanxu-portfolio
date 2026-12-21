"""Subset the variable Noto Serif SC font to the glyphs actually used by the site.

Usage:
    python scripts/subset-fonts.py

The first run expects `scripts/fonts-src/NotoSerifSC-VF.otf`
(download from https://github.com/notofonts/noto-cjk/tree/main/Serif/Variable/OTF/Subset).
Re-run this script after adding new Chinese text, or rely on the system Songti
fallback declared in the CSS font stack for any glyph outside the subset.
"""
from __future__ import annotations

import sys
from pathlib import Path

from fontTools import subset

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "scripts" / "fonts-src" / "NotoSerifSC-VF.otf"
OUT = ROOT / "public" / "fonts" / "noto-serif-sc-var.woff2"

BASE_PUNCTUATION = (
    "，。、；：？！“”‘’（）《》〈〉【】〔〕—…·～＋→←↑↓※§✦✧◉×÷±≈≤≥°′″「」『』"
    "　、。"
)


def collect_chars() -> tuple[str, int]:
    chars: set[str] = {chr(c) for c in range(0x20, 0x7F)}
    chars.update(BASE_PUNCTUATION)
    # Full-width ASCII & common CJK punctuation blocks
    chars.update(chr(c) for c in range(0x3000, 0x3040))
    chars.update(chr(c) for c in range(0xFF01, 0xFF5F))

    patterns = [
        "index.html",
        "src/**/*.ts",
        "src/**/*.tsx",
        "src/**/*.json",
        "shared/**/*.js",
    ]
    scanned_files = 0
    for pattern in patterns:
        for path in ROOT.glob(pattern):
            if not path.is_file():
                continue
            scanned_files += 1
            text = path.read_text(encoding="utf-8")
            chars.update(ch for ch in text if ch >= " " and ch not in "\x7f")
    return "".join(sorted(chars)), scanned_files


def main() -> int:
    if not SRC.exists():
        print(f"Source font not found: {SRC}", file=sys.stderr)
        print(
            "Download NotoSerifSC-VF.otf from notofonts/noto-cjk into scripts/fonts-src/ first.",
            file=sys.stderr,
        )
        return 1

    text, scanned = collect_chars()
    OUT.parent.mkdir(parents=True, exist_ok=True)

    options = subset.Options()
    options.flavor = "woff2"
    options.layout_features = ["*"]
    options.no_hinting = True
    options.notdef_outline = True
    options.name_IDs = ["*"]
    options.drop_tables += ["DSIG"]

    font = subset.load_font(str(SRC), options)
    subsetter = subset.Subsetter(options=options)
    subsetter.populate(text=text)
    subsetter.subset(font)
    subset.save_font(font, str(OUT), options)

    size_kb = OUT.stat().st_size / 1024
    print(f"Subset {len(text)} chars from {scanned} files -> {OUT.relative_to(ROOT)} ({size_kb:.1f} KB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
