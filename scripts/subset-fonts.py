"""Subset Noto CJK fonts for PRISM v4 (Astro static site).

Outputs to src/assets/fonts/:
  - noto-sans-sc-var.woff2      full Chinese UI + placeholders (CJK/punctuation only)
  - noto-serif-sc-accents.woff2 small decorative accent glyphs (CJK/punctuation only)

Latin text uses Instrument Serif / Manrope / DM Mono; these fonts are only used
for CJK via CSS unicode-range. Run: python scripts/subset-fonts.py
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from fontTools import subset

ROOT = Path(__file__).resolve().parent.parent
SRC_SANS = ROOT / "scripts" / "fonts-src" / "NotoSansSC-VF.otf"
SRC_SERIF = ROOT / "scripts" / "fonts-src" / "NotoSerifSC-VF.otf"
OUT_DIR = ROOT / "src" / "assets" / "fonts"
OUT_SANS = OUT_DIR / "noto-sans-sc-var.woff2"
OUT_ACCENT = OUT_DIR / "noto-serif-sc-accents.woff2"

CJK_PUNCT = "，。、；：？！“”‘’（）《》〈〉【】〔〕—…·～「」『』"
FULLWIDTH_RANGES = [(0x3000, 0x303F), (0xFF00, 0xFFEF)]


def is_cjk(ch: str) -> bool:
    code = ord(ch)
    if 0x3400 <= code <= 0x9FFF or 0xF900 <= code <= 0xFAFF:
        return True
    return any(lo <= code <= hi for lo, hi in FULLWIDTH_RANGES) or ch in CJK_PUNCT


def collect_cjk_text(patterns: list[str]) -> tuple[str, int]:
    chars: set[str] = {ch for ch in CJK_PUNCT}
    scanned = 0
    for pattern in patterns:
        for path in ROOT.glob(pattern):
            if not path.is_file() or "node_modules" in path.parts:
                continue
            scanned += 1
            text = path.read_text(encoding="utf-8", errors="ignore")
            chars.update(ch for ch in text if is_cjk(ch))
    return "".join(sorted(chars)), scanned


def collect_accent_chars() -> str:
    ui = json.loads((ROOT / "src" / "content" / "ui.json").read_text(encoding="utf-8"))
    zh = ui["zh"]
    chars: set[str] = set(CJK_PUNCT) | set("中邮达")
    for value in zh.get("accents", {}).values():
        if isinstance(value, str):
            chars.update(v for v in value if is_cjk(v))
    mood = zh.get("mood", {})
    for key in ("oatZh", "porcelainZh", "clayZh"):
        chars.update(v for v in str(mood.get(key, "")) if is_cjk(v))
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
        print("Download Noto Sans/Serif SC VF into scripts/fonts-src/ first (see docs).", file=sys.stderr)
        return 1
    text, scanned = collect_cjk_text(
        ["src/content/*.json", "src/**/*.astro", "src/**/*.tsx", "src/**/*.ts", "src/**/*.json", "shared/**/*.js"]
    )
    text = text + "PRISM"
    make_subset(SRC_SANS, OUT_SANS, text)
    print(f"Sans subset: {len(text)} CJK chars from {scanned} files -> {OUT_SANS.relative_to(ROOT)} ({OUT_SANS.stat().st_size / 1024:.1f} KB)")
    accents = collect_accent_chars()
    make_subset(SRC_SERIF, OUT_ACCENT, accents)
    print(f"Accent subset: {len(accents)} CJK chars -> {OUT_ACCENT.relative_to(ROOT)} ({OUT_ACCENT.stat().st_size / 1024:.1f} KB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
