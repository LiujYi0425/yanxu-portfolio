"""Subset Noto Sans SC (zh mode) and a small Noto Serif SC accent subset (v3).

Usage:
    python scripts/subset-fonts.py

Expects scripts/fonts-src/NotoSansSC-VF.otf and scripts/fonts-src/NotoSerifSC-VF.otf
(download instructions in docs/内容维护指南.md §8). Glyphs outside the subsets fall back
to the system PingFang SC / Microsoft YaHei stack.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from fontTools import subset

ROOT = Path(__file__).resolve().parent.parent
SRC_SANS = ROOT / "scripts" / "fonts-src" / "NotoSansSC-VF.otf"
SRC_SERIF = ROOT / "scripts" / "fonts-src" / "NotoSerifSC-VF.otf"
OUT_SANS = ROOT / "public" / "fonts" / "noto-sans-sc-var.woff2"
OUT_ACCENT = ROOT / "public" / "fonts" / "noto-serif-sc-accents.woff2"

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


def collect_accent_chars() -> str:
    """Chinese glyphs used only as decorative accents (UI dictionary accents + seal glyphs)."""
    ui = json.loads((ROOT / "src" / "content" / "ui.json").read_text(encoding="utf-8"))
    zh = ui["zh"]
    chars: set[str] = set("中邮达")
    for value in zh["accents"].values():
        chars.update(value)
    for key in ("oatZh", "porcelainZh", "clayZh"):
        chars.update(zh["mood"].get(key, ""))
    chars.update(BASE_PUNCTUATION)
    chars.update(chr(c) for c in range(0x20, 0x7F))
    return "".join(sorted(chars))


def make_subset(src: Path, out: Path, text: str) -> None:
    options = subset.Options()
    options.flavor = "woff2"
    options.layout_features = ["*"]
    options.no_hinting = True
    options.notdef_outline = True
    options.name_IDs = ["*"]
    options.drop_tables += ["DSIG"]
    font = subset.load_font(str(src), options)
    subsetter = subset.Subsetter(options=options)
    subsetter.populate(text=text)
    subsetter.subset(font)
    out.parent.mkdir(parents=True, exist_ok=True)
    subset.save_font(font, str(out), options)


def main() -> int:
    missing = [str(p) for p in (SRC_SANS, SRC_SERIF) if not p.exists()]
    if missing:
        print("Missing source font(s): " + ", ".join(missing), file=sys.stderr)
        print("Download them into scripts/fonts-src/ first (see docs).", file=sys.stderr)
        return 1
    text, scanned = collect_chars()
    make_subset(SRC_SANS, OUT_SANS, text)
    print(f"Sans subset: {len(text)} chars from {scanned} files -> {OUT_SANS.relative_to(ROOT)} ({OUT_SANS.stat().st_size / 1024:.1f} KB)")
    accents = collect_accent_chars()
    make_subset(SRC_SERIF, OUT_ACCENT, accents)
    print(f"Accent subset: {len(accents)} chars -> {OUT_ACCENT.relative_to(ROOT)} ({OUT_ACCENT.stat().st_size / 1024:.1f} KB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
