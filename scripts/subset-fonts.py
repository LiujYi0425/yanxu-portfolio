"""Subset Noto Sans SC (variable) to the glyphs used by the PRISM template.

Usage:
    python scripts/subset-fonts.py

First run expects scripts/fonts-src/NotoSansSC-VF.otf (see docs/内容维护指南.md §8).
Glyphs outside the subset automatically fall back to the system sans stack (PingFang SC / Microsoft YaHei).
"""
from __future__ import annotations

import sys
from pathlib import Path

from fontTools import subset

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "scripts" / "fonts-src" / "NotoSansSC-VF.otf"
OUT = ROOT / "public" / "fonts" / "noto-sans-sc-var.woff2"

BASE_PUNCTUATION = "，。、；：？！“”‘’（）《》〈〉【】〔〕—…·～＋→←↑↓※§✦✧◉×÷±≈≤≥°′″「」『』"


def collect_chars() -> tuple[str, int]:
    chars: set[str] = {chr(c) for c in range(0x20, 0x7F)}
    chars.update(BASE_PUNCTUATION)
    chars.update(chr(c) for c in range(0x3000, 0x3040))
    chars.update(chr(c) for c in range(0xFF01, 0xFF5F))
    patterns = ["index.html", "src/**/*.ts", "src/**/*.tsx", "src/**/*.json", "shared/**/*.js"]
    scanned = 0
    for pattern in patterns:
        for path in ROOT.glob(pattern):
            if not path.is_file():
                continue
            scanned += 1
            text = path.read_text(encoding="utf-8")
            chars.update(ch for ch in text if ch >= " " and ch not in "\x7f")
    return "".join(sorted(chars)), scanned


def main() -> int:
    if not SRC.exists():
        print(f"Source font not found: {SRC}", file=sys.stderr)
        print("Download NotoSansSC-VF.otf into scripts/fonts-src/ first (see docs).", file=sys.stderr)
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
    print(f"Subset {len(text)} chars from {scanned} files -> {OUT.relative_to(ROOT)} ({OUT.stat().st_size / 1024:.1f} KB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
