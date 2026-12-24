"""Procedural game-grade anime iris textures matching master palette (ice-blue & violet).
Pupil dead-center at (0.5,0.5), crisp limbal ring at UV r = 0.31 (0.62 in [-1,1] half units).
Run with system Python (numpy + PIL)."""
import numpy as np
from PIL import Image, ImageFilter
import os

OUT = r'D:\PRISM-World-Lab\runtime\model-textures-v2'
os.makedirs(OUT, exist_ok=True)
S = 512
yy, xx = np.mgrid[0:S, 0:S]
dx = (xx - 256.0) / 256.0
dy = (yy - 256.0) / 256.0  # PIL y down -> for visual top of iris use -dy as up
up = -dy
r = np.sqrt(dx * dx + dy * dy) / 0.62  # normalized radius: r=1 is iris outer rim (0.62 in half-units)
ang = np.arctan2(up, dx)


def make_iris(theme):
    # theme palettes in linear-ish RGB 0..255
    if theme == 'ice':
        outer_dark = np.array([24, 52, 105], dtype=float)
        mid_col = np.array([74, 168, 238], dtype=float)
        inner_col = np.array([168, 232, 255], dtype=float)
        gold = np.array([255, 214, 120], dtype=float)
    else:
        outer_dark = np.array([54, 28, 98], dtype=float)
        mid_col = np.array([146, 92, 232], dtype=float)
        inner_col = np.array([216, 166, 255], dtype=float)
        gold = np.array([255, 196, 240], dtype=float)

    # Radial gradient bands
    t_inner = np.clip(r / 0.55, 0, 1)[:, :, None]
    base = inner_col * (1 - t_inner) + mid_col * t_inner
    t_outer = np.clip((r - 0.58) / 0.42, 0, 1)[:, :, None]
    base = base * (1 - t_outer) + outer_dark * t_outer

    # Radial iris fibers (multi-frequency angular striations modulated by radius)
    fib = (0.5 + 0.5 * np.sin(ang * 52 + np.sin(ang * 13) * 2.5)) * 0.5 + (0.5 + 0.5 * np.sin(ang * 97 + 1.3)) * 0.5
    fib_strength = np.exp(-((r - 0.62) / 0.32) ** 2) * 0.24
    col = base * (1 - fib_strength[:, :, None]) + (mid_col * 1.25 + 20) * (fib * fib_strength)[:, :, None]

    # Dark pupil core dead center with soft warm glow collar
    pupil_r = 0.31
    pupil_w = np.clip((pupil_r + 0.04 - r) / 0.08, 0, 1)[:, :, None]
    pupil_rgb = np.array([14, 12, 24], dtype=float)
    col = col * (1 - pupil_w) + pupil_rgb * pupil_w

    # Golden/pink collarette ring around pupil edge
    collar = np.exp(-((r - (pupil_r + 0.08)) / 0.045) ** 2) * 0.45
    col = col * (1 - collar[:, :, None]) + gold * collar[:, :, None]

    # Lower crescent bounce light (anime watery eye glow at bottom of iris, brighter crescent)
    cres_ang = np.abs(ang - (-np.pi / 2))  # bottom (-up)
    cres = np.exp(-(cres_ang / 0.85) ** 2) * np.exp(-((r - 0.68) / 0.16) ** 2) * 0.35
    col = col + np.array([150, 220, 255]) * cres[:, :, None] if theme == 'ice' else col + np.array([235, 175, 255]) * cres[:, :, None]

    # Strong dark limbal ring at outer rim r in [0.88, 1.0]
    limbal = np.exp(-((r - 0.95) / 0.055) ** 2) * 0.75
    col = col * (1 - limbal[:, :, None]) + outer_dark * 0.55 * limbal[:, :, None]

    # Sparkle star flecks deterministic
    rng = np.random.default_rng(20261224 if theme == 'ice' else 20261225)
    spark = np.zeros((S, S), dtype=float)
    for _ in range(26):
        sa = rng.uniform(0, 2 * np.pi)
        sr = rng.uniform(0.42, 0.85)
        sx = 256 + np.cos(sa) * sr * 0.62 * 256
        sy = 256 - np.sin(sa) * sr * 0.62 * 256
        rr = np.sqrt((xx - sx) ** 2 + (yy - sy) ** 2)
        spark += np.exp(-(rr / rng.uniform(1.4, 2.8)) ** 2) * 0.9
    col = col + (gold * spark[:, :, None]) * 0.75

    # Crisp big primary highlight circle (upper-left-ish) and secondary smaller dot (lower-right)
    # Place at upper-left in image coords: dx negative, up positive -> dy negative
    h1x, h1y = 256 - 52, 256 - 54
    d1 = np.sqrt((xx - h1x) ** 2 + (yy - h1y) ** 2)
    hi1 = np.clip((30 - d1) / 4.0, 0, 1) * 0.96
    h2x, h2y = 256 + 48, 256 + 40
    d2 = np.sqrt((xx - h2x) ** 2 + (yy - h2y) ** 2)
    hi2 = np.clip((15 - d2) / 3.0, 0, 1) * 0.85

    # Subtle 4-point star glint inside primary highlight
    star_arm1 = np.exp(-((xx - h1x) / 2.2) ** 2) * np.exp(-((yy - h1y) / 44) ** 2)
    star_arm2 = np.exp(-((yy - h1y) / 2.2) ** 2) * np.exp(-((xx - h1x) / 44) ** 2)
    hi = np.clip(hi1 + hi2 + (star_arm1 + star_arm2) * 0.55, 0, 1)[:, :, None]
    col = col * (1 - hi) + np.array([255, 255, 255]) * hi

    # Sclera outside iris disc (r > 1 corresponds UV r > 0.31 -> outside iris on eyeball)
    r_uv_px = np.sqrt((xx - 256) ** 2 + (yy - 256) ** 2) / 256.0  # UV radius in half-units
    w_iris = np.clip((0.62 + 0.008 - r_uv_px) / 0.016, 0, 1)[:, :, None]
    sclera = np.array([246, 242, 246], dtype=float)
    final = col * w_iris + sclera * (1 - w_iris)
    im = Image.fromarray(np.clip(final, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6))
    out_path = os.path.join(OUT, 'iris_charR_iceblue.png' if theme == 'ice' else 'iris_charL_violet.png')
    im.save(out_path)
    print('Saved procedural iris:', out_path, 'center px:', np.array(im)[256, 256].tolist())


make_iris('ice')
make_iris('violet')
