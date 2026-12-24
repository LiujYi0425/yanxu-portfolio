#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Generate the 8 gallery artworks (art-01..08.jpg + art-ledger.json) and
pre-shared PBR textures used by Blender for room.glb.

Run with system python (PIL + numpy). Never touches network.
"""
import hashlib
import json
import math
import os
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance, ImageChops

ROOT = Path(__file__).resolve().parents[2]
CONCEPT = Path("D:/PRISM-World-Lab/library/concept")
CC0_TEX = Path("D:/PRISM-World-Lab/library/cc0/textures")
ART_DIR = ROOT / "public" / "world" / "textures" / "art"
RUNTEX = Path("D:/PRISM-World-Lab/runtime/room-textures")
ART_DIR.mkdir(parents=True, exist_ok=True)
RUNTEX.mkdir(parents=True, exist_ok=True)

W, H = 1024, 768
rng = np.random.default_rng(20261224)


def cover_crop(im, box=None):
    if box is not None:
        bw, bh = im.size
        im = im.crop((int(box[0] * bw), int(box[1] * bh), int(box[2] * bw), int(box[3] * bh)))
    target_ratio = W / H
    w, h = im.size
    r = w / h
    if r > target_ratio:
        nw = int(h * target_ratio)
        im = im.crop(((w - nw) // 2, 0, (w + nw) // 2, h))
    else:
        nh = int(w / target_ratio)
        im = im.crop((0, (h - nh) // 2, w, (h + nh) // 2))
    return im.resize((W, H), Image.Resampling.LANCZOS)


def painterly(im, smooth=3.0, contrast=1.08, sat=1.08, blend=0.55):
    base = im.filter(ImageFilter.GaussianBlur(smooth))
    small = im.resize((W // 5, H // 5), Image.Resampling.BILINEAR).resize((W, H), Image.Resampling.BICUBIC)
    out = Image.blend(base, small, blend)
    out = ImageEnhance.Color(out).enhance(sat)
    out = ImageEnhance.Contrast(out).enhance(contrast)
    return out


def screen_layer(base, layer, blur=0.0, strength=0.7):
    if blur > 0:
        layer = layer.filter(ImageFilter.GaussianBlur(blur))
    arr_b = np.asarray(base).astype(np.float32) / 255.0
    arr_l = np.asarray(layer).astype(np.float32) / 255.0 * strength
    scr = 1.0 - (1.0 - arr_b) * (1.0 - np.clip(arr_l, 0, 1))
    return Image.fromarray(np.clip(scr * 255.0, 0, 255).astype(np.uint8))


def radial_glow(size, cx, cy, radius, color, power=2.0):
    w, h = size
    yy, xx = np.mgrid[0:h, 0:w]
    d = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2) / max(radius, 1.0)
    a = np.clip(1.0 - d, 0, 1) ** power
    arr = np.zeros((h, w, 3), dtype=np.float32)
    for c in range(3):
        arr[:, :, c] = a * color[c]
    return Image.fromarray(np.clip(arr * 255, 0, 255).astype(np.uint8))


def add_stars(im, count=220, seed=1, warm=False, max_r=2.2):
    r = np.random.default_rng(seed)
    layer = Image.new("RGB", im.size, (0, 0, 0))
    d = ImageDraw.Draw(layer)
    for _ in range(count):
        x, y = float(r.uniform(0, W)), float(r.uniform(0, H))
        rr = float(r.power(2.2) * max_r) + 0.35
        c = (255, int(r.uniform(215, 248)), int(r.uniform(175, 230))) if warm else (
            int(r.uniform(220, 255)), int(r.uniform(220, 250)), 255)
        val = int(r.uniform(110, 255))
        d.ellipse((x - rr, y - rr, x + rr, y + rr), fill=tuple(int(v * val / 255) for v in c))
    im = screen_layer(im, layer, blur=1.4, strength=0.85)
    sharp = layer.filter(ImageFilter.GaussianBlur(0.35))
    return Image.blend(im, screen_layer(im, sharp, 0.0, 0.65), 0.5)


def finish_art(im, seed=0, vignette=0.24):
    arr = np.asarray(im).astype(np.float32)
    yy, xx = np.mgrid[0:H, 0:W]
    nx = (xx - W / 2) / (W / 2)
    ny = (yy - H / 2) / (H / 2)
    rad = np.sqrt(nx * nx + ny * ny) / math.sqrt(2)
    vig = 1.0 - vignette * np.clip(rad, 0, 1.4) ** 1.8
    arr *= vig[:, :, None]
    # Subtle fine canvas grain for gallery print feel.
    grng = np.random.default_rng(seed)
    grain = grng.normal(0, 2.1, (H, W, 1))
    arr = arr + grain
    # Soft ivory inner hairline frame (no text, no latin characters).
    out = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    dr = ImageDraw.Draw(out)
    dr.rectangle((10, 10, W - 11, H - 11), outline=(238, 228, 212), width=2)
    return out


def save_jpg(im, name, max_bytes=215 * 1024):
    path = ART_DIR / name
    quality = 90
    while quality >= 72:
        im.save(path, "JPEG", quality=quality, optimize=True, progressive=True)
        if path.stat().st_size <= max_bytes:
            break
        quality -= 3
    return path


def make_arts():
    c_bed = Image.open(CONCEPT / "doubao-bedroom-master-01.png").convert("RGB")
    c_ter = Image.open(CONCEPT / "doubao-terrace-04.png").convert("RGB")
    c_met = Image.open(CONCEPT / "doubao-meteor-room-05.png").convert("RGB")
    c_chr = Image.open(CONCEPT / "doubao-character-02.png").convert("RGB")
    sources = {}

    # 1. 云海月升 — cloud sea from terrace concept + golden moon + crystal refraction.
    base = cover_crop(c_ter, (0.04, 0.30, 0.58, 0.86))
    base = painterly(base, smooth=4.2, contrast=1.12, sat=0.92, blend=0.62)
    arr = np.asarray(base).astype(np.float32)
    # Warm champagne haze wash.
    yy, xx = np.mgrid[0:H, 0:W]
    haze = np.clip(1.0 - yy / H, 0, 1) ** 1.6
    tint = np.stack([245 * haze, 214 * haze, 168 * haze], axis=-1)
    arr = arr * (1 - 0.42 * haze[:, :, None]) + tint * (0.42 * haze[:, :, None])
    base = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    moon = Image.new("RGB", (W, H), (0, 0, 0))
    md = ImageDraw.Draw(moon)
    mx, my, mr = 650, 205, 74
    for rr, col in [(mr, (255, 232, 178)), (int(mr * 0.82), (255, 246, 214))]:
        md.ellipse((mx - rr, my - rr, mx + rr, my + rr), fill=col)
    base = screen_layer(base, radial_glow((W, H), mx, my, 310, (1.0, 0.78, 0.44), 2.2), strength=0.95)
    base = screen_layer(base, moon, blur=2.0, strength=0.95)
    # Crystal prism shards and hexagonal bokeh.
    fx = Image.new("RGB", (W, H), (0, 0, 0))
    fd = ImageDraw.Draw(fx, "RGBA") if False else ImageDraw.Draw(fx)
    prng = np.random.default_rng(11)
    cols = [(255, 180, 150), (170, 220, 255), (220, 190, 255), (255, 232, 170)]
    for i in range(26):
        cx = float(prng.uniform(60, W - 60))
        cy = float(prng.uniform(H * 0.38, H - 60))
        s = float(prng.uniform(14, 54))
        col = cols[i % len(cols)]
        fd.polygon([(cx, cy - s), (cx + s * 0.8, cy + s * 0.5), (cx - s * 0.6, cy + s * 0.8)], fill=tuple(int(v * 0.42) for v in col))
        fd.line([(cx, cy - s), (cx - s * 0.6, cy + s * 0.8)], fill=col, width=2)
    base = screen_layer(base, fx, blur=4.5, strength=0.75)
    p1 = save_jpg(finish_art(add_stars(base, 95, 21, warm=True), 101), "art-01.jpg")
    sources["art-01.jpg"] = (p1, "云海月升", "截取云端露台概念原图的云海天际，重绘香槟金满月与多层月晕，叠加棱镜折射光斑与柔焦油画笔触。", "doubao-terrace-04.png（项目原创 AI 概念设定图）")

    # 2. 极光星夜 — aurora sky + star trails.
    base = cover_crop(c_ter, (0.0, 0.0, 1.0, 0.62))
    base = painterly(base, smooth=3.5, contrast=1.2, sat=1.28, blend=0.55)
    # Procedural aurora curtains.
    aur = Image.new("RGB", (W, H), (0, 0, 0))
    ad = ImageDraw.Draw(aur)
    arng = np.random.default_rng(33)
    for ribbon in range(4):
        phase = arng.uniform(0, 6.28)
        y0 = 110 + ribbon * 52
        for x in range(0, W, 4):
            wave = 46 * math.sin(x / 165.0 + phase) + 24 * math.sin(x / 71.0 + phase * 1.7)
            top = y0 + wave
            length = 170 + 60 * math.sin(x / 90.0 + phase)
            t = x / W
            col = (int(40 + 70 * t), int(200 - 50 * ribbon / 4), int(165 + 70 * math.sin(t * 3)))
            ad.line([(x, top), (x + 6, top + length)], fill=col, width=4)
    aur = aur.filter(ImageFilter.GaussianBlur(13))
    base = screen_layer(base, aur, strength=0.95)
    # Star trails arcs.
    trails = Image.new("RGB", (W, H), (0, 0, 0))
    td = ImageDraw.Draw(trails)
    cxp, cyp = W * 0.72, H * 0.12
    trng = np.random.default_rng(7)
    for _ in range(85):
        rr = trng.uniform(90, 780)
        a0 = trng.uniform(0.55, 2.7)
        span = trng.uniform(0.06, 0.22)
        pts = [(cxp + rr * math.cos(a0 + s), cyp + rr * math.sin(a0 + s)) for s in np.linspace(0, span, 16)]
        td.line(pts, fill=(int(trng.uniform(120, 210)), int(trng.uniform(130, 210)), 255), width=1)
    base = screen_layer(base, trails, blur=0.6, strength=0.55)
    base = add_stars(base, 420, 22)
    p2 = save_jpg(finish_art(base, 102, vignette=0.28), "art-02.jpg")
    sources["art-02.jpg"] = (p2, "极光星夜", "以半圆拱窗概念图的极光银河夜空为底，叠加青绿至紫罗兰光幕与同心星轨弧线，强化深空层次与闪烁星点。", "doubao-terrace-04.png（项目原创 AI 概念设定图）")

    # 3. 雾紫星空流星 — meteor window sky with rose-gold meteors.
    base = cover_crop(c_met, (0.26, 0.14, 0.80, 0.72))
    base = painterly(base, smooth=4.0, contrast=1.16, sat=1.22, blend=0.58)
    # Indigo-rose nebula gradient overlay.
    yy, xx = np.mgrid[0:H, 0:W]
    grad = np.zeros((H, W, 3), dtype=np.float32)
    grad[:, :, 0] = 48 + 65 * (1 - yy / H) + 30 * np.sin(xx / 260.0)
    grad[:, :, 1] = 32 + 30 * (1 - yy / H)
    grad[:, :, 2] = 86 + 70 * (1 - yy / H) + 25 * np.cos(xx / 210.0)
    b_arr = np.asarray(base).astype(np.float32)
    base = Image.fromarray(np.clip(b_arr * 0.55 + grad * 0.45, 0, 255).astype(np.uint8))
    met = Image.new("RGB", (W, H), (0, 0, 0))
    md = ImageDraw.Draw(met)
    mrng = np.random.default_rng(55)
    for i in range(14):
        sx = mrng.uniform(120, 1050)
        sy = mrng.uniform(-40, 430)
        ln = mrng.uniform(130, 360)
        dx, dy = -ln * 0.72, ln * 0.42
        steps = 30
        for k in range(steps):
            t0, t1 = k / steps, (k + 1) / steps
            a = (1 - t0) ** 1.8
            col = (int(255 * a), int(205 * a), int(165 * a))
            md.line([(sx + dx * t0, sy + dy * t0), (sx + dx * t1, sy + dy * t1)], fill=col, width=max(1, int(5 * a)))
        md.ellipse((sx - 4, sy - 4, sx + 4, sy + 4), fill=(255, 240, 220))
    base = screen_layer(base, radial_glow((W, H), 330, 260, 340, (0.75, 0.32, 0.62), 1.8), strength=0.55)
    base = screen_layer(base, met, blur=2.4, strength=1.0)
    base = screen_layer(base, met, blur=0.5, strength=0.7)
    base = add_stars(base, 330, 33)
    p3 = save_jpg(finish_art(base, 103, vignette=0.3), "art-03.jpg")
    sources["art-03.jpg"] = (p3, "雾紫星空流星", "取自流星雨卧室原图的拱窗夜空，深靛蓝与雾紫星云叠染，绘制玫瑰金渐隐流星尾迹与柔雾星尘。", "doubao-meteor-room-05.png（项目原创 AI 概念设定图）")

    # 4. 水晶棱镜花火 — Voronoi prism facets + dispersion flares.
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    crng = np.random.default_rng(44)
    seeds = np.column_stack([crng.uniform(0, W, 96), crng.uniform(0, H, 96)])
    dists = np.full((len(seeds), H, W), 1e12, dtype=np.float32)
    # Compute nearest/second nearest efficiently per chunk of seeds.
    d1 = np.full((H, W), 1e12, dtype=np.float32)
    d2 = np.full((H, W), 1e12, dtype=np.float32)
    idx = np.zeros((H, W), dtype=np.int32)
    for i, (sx, sy) in enumerate(seeds):
        dd = (xx - sx) ** 2 + (yy - sy) ** 2
        mask = dd < d1
        d2 = np.where(mask, d1, np.minimum(d2, dd))
        idx = np.where(mask, i, idx)
        d1 = np.where(mask, dd, d1)
    edge = np.sqrt(d2) - np.sqrt(d1)
    cell_x = seeds[idx, 0]
    cell_y = seeds[idx, 1]
    shade = ((cell_x - W / 2) * 0.0012 - (cell_y - H / 2) * 0.0015)
    prism = np.zeros((H, W, 3), dtype=np.float32)
    # Pastel prismatic crystal palette: pearl, ice-blue, lilac, champagne rose.
    pal = np.array([
        [214, 206, 236], [190, 214, 242], [232, 198, 214], [240, 222, 192],
        [198, 222, 234], [224, 204, 244], [236, 214, 224], [204, 198, 232],
        [242, 230, 210], [184, 204, 238],
    ], dtype=np.float32)
    prism = pal[idx % len(pal)].reshape(H, W, 3)
    prism *= (0.78 + 0.22 * np.sin(shade * 6.0 + idx))[:, :, None]
    # Iridescent thin-film sheen near facet edges.
    prism += np.clip(1 - edge / 9.0, 0, 1)[:, :, None] * np.stack([
        18 * np.sin(idx + 1), 16 * np.sin(idx + 3), 22 * np.cos(idx)
    ], axis=-1)
    prism *= (0.62 + 0.38 * np.tanh((xx / W - 0.3) * 3))[:, :, None]
    # Luminous background glow through facets.
    glow = np.exp(-(((xx - W * 0.54) / 290) ** 2 + ((yy - H * 0.46) / 240) ** 2))
    prism += glow[:, :, None] * np.array([95, 72, 58])
    prism += np.clip(1 - edge / 3.2, 0, 1)[:, :, None] * np.array([110, 105, 125])
    base = Image.fromarray(np.clip(prism, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.1))
    fl = Image.new("RGB", (W, H), (0, 0, 0))
    fd = ImageDraw.Draw(fl)
    for k in range(18):
        ang = k * math.pi / 9 + 0.12
        cx0, cy0 = W * 0.54, H * 0.46
        length = 210 + (k % 3) * 80
        col = [(255, 170, 150), (255, 220, 150), (150, 230, 255), (205, 165, 255)][k % 4]
        fd.line([(cx0, cy0), (cx0 + length * math.cos(ang), cy0 + length * math.sin(ang))], fill=col, width=5)
    base = screen_layer(base, radial_glow((W, H), W * 0.54, H * 0.46, 260, (1.0, 0.82, 0.68), 1.6), strength=0.9)
    base = screen_layer(base, fl, blur=12, strength=0.55)
    base = add_stars(base, 180, 44, warm=True, max_r=3.0)
    p4 = save_jpg(finish_art(base, 104, vignette=0.26), "art-04.jpg")
    sources["art-04.jpg"] = (p4, "水晶棱镜花火", "以多晶胞折射切面算法构建紫蓝与香槟色晶体结构，叠加色散光束与星芒光斑，呼应星核水晶意象。", "原创程序化晶体艺术（结合本项目水晶材质意象）")

    # 5. 春日雾樱与光 — misty blush sky + painted sakura branches & petals.
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    bg = np.zeros((H, W, 3), dtype=np.float32)
    t = yy / H
    bg[:, :, 0] = 246 - 22 * t
    bg[:, :, 1] = 232 - 42 * t
    bg[:, :, 2] = 228 - 30 * t
    # Soft sunlit area.
    sun = np.exp(-(((xx - 720) / 340) ** 2 + ((yy - 190) / 260) ** 2))
    bg += sun[:, :, None] * np.array([9, 14, 8])
    base = Image.fromarray(np.clip(bg, 0, 255).astype(np.uint8))
    bokeh = Image.new("RGB", (W, H), (0, 0, 0))
    bd = ImageDraw.Draw(bokeh)
    brng = np.random.default_rng(66)
    for _ in range(48):
        bx, by, br = brng.uniform(0, W), brng.uniform(0, H), brng.uniform(18, 66)
        c = [(255, 210, 214), (255, 232, 196), (232, 214, 255)][int(brng.integers(0, 3))]
        bd.ellipse((bx - br, by - br, bx + br, by + br), fill=tuple(int(v * 0.28) for v in c))
    base = screen_layer(base, bokeh, blur=18, strength=0.8)
    # Branches and painterly blossoms on overlay.
    lay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ld = ImageDraw.Draw(lay)

    def branch(x0, y0, x1, y1, w0, depth, seed):
        r = np.random.default_rng(seed)
        mx = (x0 + x1) / 2 + r.uniform(-55, 55)
        my = (y0 + y1) / 2 - r.uniform(20, 70)
        pts = []
        for i in range(22):
            u = i / 21
            px = (1 - u) ** 2 * x0 + 2 * (1 - u) * u * mx + u * u * x1
            py = (1 - u) ** 2 * y0 + 2 * (1 - u) * u * my + u * u * y1
            pts.append((px, py))
        for i in range(len(pts) - 1):
            ww = max(1, int(w0 * (1 - i / len(pts) * 0.75)))
            ld.line([pts[i], pts[i + 1]], fill=(92, 62, 66, 235), width=ww)
        for i in range(5, len(pts), 2):
            if r.uniform() < 0.85:
                bx, by = pts[i]
                rr = r.uniform(16, 34)
                blossom(bx + r.uniform(-18, 18), by + r.uniform(-18, 18), rr, r)
        if depth > 0:
            for k in range(2):
                u = r.uniform(0.45, 0.9)
                px = pts[int(u * 20)][0]
                py = pts[int(u * 20)][1]
                ex = px + r.uniform(60, 190) * (1 if x1 > x0 else -1) * r.choice([-0.4, 0.8])
                ey = py - r.uniform(55, 150)
                branch(px, py, ex, ey, max(1.5, w0 * 0.45), depth - 1, seed * 7 + k + 3)

    def blossom(cx, cy, r, rgen):
        col = rgen.choice([(255, 232, 236), (250, 206, 216), (255, 244, 240), (244, 188, 205)])
        alpha = int(rgen.integers(175, 238))
        for p in range(6):
            ang = p * 2 * math.pi / 6 + rgen.uniform(-0.35, 0.35)
            rr_dist = r * rgen.uniform(0.38, 0.68)
            px = cx + math.cos(ang) * rr_dist
            py = cy + math.sin(ang) * rr_dist
            pr = r * rgen.uniform(0.34, 0.56)
            tint_c = tuple(min(255, int(v) + int(rgen.uniform(-10, 10))) for v in col)
            ld.ellipse((px - pr, py - pr * 0.88, px + pr, py + pr * 0.88), fill=tint_c + (int(alpha * 0.86),))
        ld.ellipse((cx - r * 0.13, cy - r * 0.13, cx + r * 0.13, cy + r * 0.13), fill=(232, 180, 112, 170))

    branch(-60, 310, 790, 150, 12, 2, 101)
    branch(1080, 610, 480, 360, 9, 2, 202)
    branch(180, -30, 420, 330, 7, 2, 303)
    lay = lay.filter(ImageFilter.GaussianBlur(2.0))
    out = Image.alpha_composite(base.convert("RGBA"), lay).convert("RGB")
    # Drifting petals.
    pet = Image.new("RGB", (W, H), (0, 0, 0))
    pd = ImageDraw.Draw(pet)
    for _ in range(70):
        px, py = brng.uniform(40, W - 40), brng.uniform(40, H - 40)
        s = brng.uniform(3, 9)
        pd.ellipse((px - s, py - s * 0.55, px + s, py + s * 0.55), fill=(90, 45, 55))
    out = screen_layer(out, pet, blur=2.0, strength=0.25)
    p5 = save_jpg(finish_art(add_stars(out, 60, 55, warm=True, max_r=1.5), 105, vignette=0.15), "art-05.jpg")
    sources["art-05.jpg"] = (p5, "春日雾樱与光", "以奶白雾粉晨光为底，手绘曲枝、五瓣重瓣樱花与散落花瓣，配合柔焦散景光斑营造春日呼吸感。", "原创程序化绘制（春日樱花意象）")

    # 6. 鎏金海岸微光 — amber/cream coast + gold-foil flowing contour lines.
    c_src = cover_crop(c_bed, (0.28, 0.10, 0.88, 0.66))
    c_src = painterly(c_src, smooth=12, contrast=1.05, sat=0.72, blend=0.85)
    arr = np.asarray(c_src).astype(np.float32)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    warm_grad = np.zeros_like(arr)
    warm_grad[:, :, 0] = 238 - 48 * (yy / H)
    warm_grad[:, :, 1] = 196 - 70 * (yy / H)
    warm_grad[:, :, 2] = 142 - 65 * (yy / H)
    mix = arr * 0.30 + warm_grad * 0.70
    base = Image.fromarray(np.clip(mix, 0, 255).astype(np.uint8))
    lines = Image.new("RGB", (W, H), (0, 0, 0))
    lnd = ImageDraw.Draw(lines)
    for j in range(34):
        ybase = 170 + j * 17
        pts = []
        for x in range(0, W + 8, 8):
            y = ybase + 42 * math.sin(x / 150.0 + j * 0.21) + 22 * math.cos(x / 63.0 - j * 0.13) + 0.16 * (x - 520)
            pts.append((x, y))
        shade_g = int(190 + 65 * math.sin(j * 0.7))
        lnd.line(pts, fill=(255, shade_g, int(110 + 60 * math.cos(j * 0.5))), width=2 if j % 3 == 0 else 1)
    # Gold leaf geometric circles.
    for (gx, gy, gr) in [(300, 250, 110), (710, 430, 150), (520, 360, 230)]:
        lnd.ellipse((gx - gr, gy - gr, gx + gr, gy + gr), outline=(255, 218, 138), width=3)
    base = screen_layer(base, lines, blur=0.7, strength=0.85)
    base = screen_layer(base, radial_glow((W, H), 340, 230, 360, (1.0, 0.78, 0.36), 2.0), strength=0.6)
    p6 = save_jpg(finish_art(base, 106, vignette=0.22), "art-06.jpg")
    sources["art-06.jpg"] = (p6, "鎏金海岸微光", "将暖光室内概念原图抽象化为琥珀与奶油色层叠海岸，叠加金箔流线等高线与几何光环，呈现微光涟漪。", "doubao-bedroom-master-01.png（项目原创 AI 概念设定图）")

    # 7. 静谧深海蓝鲸星 — deep ocean gradient, whale silhouette, glowing jellyfish & bubbles.
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    t = yy / H
    bg = np.zeros((H, W, 3), dtype=np.float32)
    bg[:, :, 0] = 12 + 14 * t
    bg[:, :, 1] = 34 + 34 * (1 - t)
    bg[:, :, 2] = 74 + 54 * (1 - t)
    # Soft god rays from upper left.
    rays = np.zeros((H, W), dtype=np.float32)
    for k in range(7):
        cxr = 160 + k * 115
        rays += np.exp(-((xx - (cxr - yy * 0.42)) / (26 + k * 2)) ** 2) * np.clip(1 - yy / H, 0, 1) * 0.16
    bg += rays[:, :, None] * np.array([110, 175, 230])
    base = Image.fromarray(np.clip(bg, 0, 255).astype(np.uint8))
    # Whale silhouette drawn smoothly via polygons and blurred like a watercolor wash.
    wh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    wd = ImageDraw.Draw(wh)
    body = []
    for i in range(80):
        u = i / 79.0 * 2 * math.pi
        # Whale-like elongated ellipse with tapered tail toward left.
        x = 575 + math.cos(u) * 250
        y = 388 + math.sin(u) * (62 * max(0.15, abs(math.cos(u)) ** 0.6)) - 18 * math.cos(u)
        body.append((x, y))
    wd.polygon(body, fill=(58, 104, 162, 190))
    wd.polygon([(326, 386), (248, 342), (272, 386), (238, 430), (326, 408)], fill=(58, 104, 162, 190))
    wd.arc((320, 326, 830, 450), 200, 345, fill=(88, 148, 210, 150), width=4)
    # Small pectoral fin.
    wd.polygon([(590, 424), (548, 492), (628, 438)], fill=(46, 88, 142, 185))
    wh = wh.filter(ImageFilter.GaussianBlur(2.2))
    base = Image.alpha_composite(base.convert("RGBA"), wh).convert("RGB")
    # Jellyfish bells and glowing tentacles.
    jf = Image.new("RGB", (W, H), (0, 0, 0))
    jd = ImageDraw.Draw(jf)
    jrng = np.random.default_rng(77)
    for (jx, jy, jr) in [(770, 210, 58), (285, 170, 36), (830, 470, 44), (180, 520, 26)]:
        jd.pieslice((jx - jr, jy - jr, jx + jr, jy + jr), 180, 360, fill=(165, 128, 235))
        jd.ellipse((jx - jr * 0.85, jy - jr * 0.75, jx + jr * 0.85, jy - jr * 0.15), fill=(215, 185, 255))
        jd.arc((jx - jr, jy - jr, jx + jr, jy + jr), 185, 355, fill=(245, 224, 255), width=3)
        for t in range(11):
            ox = jx - jr * 0.78 + t * (jr * 1.56 / 10)
            pts = [(ox + math.sin(k * 0.42 + t * 0.7) * (6 + k * 0.35), jy + 2 + k * 6) for k in range(22)]
            jd.line(pts, fill=(int(195 - t * 4), 165, 245), width=2)
    base = screen_layer(base, jf, blur=4.5, strength=1.0)
    base = screen_layer(base, jf, blur=0.9, strength=0.55)
    # Bubbles / star plankton.
    bub = Image.new("RGB", (W, H), (0, 0, 0))
    bud = ImageDraw.Draw(bub)
    for _ in range(170):
        bx, by, br = jrng.uniform(20, W - 20), jrng.uniform(20, H - 20), jrng.uniform(1.2, 5.5)
        bud.ellipse((bx - br, by - br, bx + br, by + br), outline=(120, 195, 255), width=1)
    base = screen_layer(base, bub, blur=1.2, strength=0.55)
    base = add_stars(base, 260, 77)
    p7 = save_jpg(finish_art(base, 107, vignette=0.3), "art-07.jpg")
    sources["art-07.jpg"] = (p7, "静谧深海蓝鲸星", "深靛蓝海水渐变中加入柔光丁达尔光束、水彩鲸鱼剪影与半透明发光水母，气泡与浮游星光呼应深海星空。", "原创程序化绘制（深海鲸星意象）")

    # 8. 拾光少女侧影光影 — character transformed into impressionist luminous silhouette.
    # Segment pale figure from neutral studio background via per-row background median.
    from scipy import ndimage as ndi
    im = c_chr.copy()
    arr_c = np.asarray(im).astype(np.float32)
    row_bg = np.median(np.concatenate([arr_c[:, :60, :], arr_c[:, -60:, :]], axis=1), axis=1)
    dist = np.linalg.norm(arr_c - row_bg[:, None, :], axis=2)
    mask = dist > 15.0
    mask = ndi.binary_closing(mask, iterations=9)
    mask = ndi.binary_fill_holes(mask)
    lab, nlab = ndi.label(mask)
    if nlab > 1:
        sizes = ndi.sum(mask, lab, range(1, nlab + 1))
        mask = lab == (int(np.argmax(sizes)) + 1)
    mask = ndi.binary_opening(mask, iterations=3)
    m_img = Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(4.0))
    bbox = m_img.point(lambda v: 255 if v > 40 else 0).getbbox()
    bbox = (bbox[0] + 8, bbox[1] + 6, bbox[2] - 8, bbox[3] - 32)
    fig_im = im.crop(bbox)
    fig_m = m_img.crop(bbox)
    fh = 700
    fw = int(fig_im.width * fh / fig_im.height)
    fig_im = fig_im.resize((fw, fh), Image.Resampling.LANCZOS)
    fig_m = fig_m.resize((fw, fh), Image.Resampling.LANCZOS)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    grad = np.zeros((H, W, 3), dtype=np.float32)
    t = (xx / W * 0.5 + yy / H * 0.5)
    grad[:, :, 0] = 68 + 132 * (1 - t)
    grad[:, :, 1] = 56 + 78 * (1 - t)
    grad[:, :, 2] = 122 + 90 * (1 - t)
    base = Image.fromarray(np.clip(grad, 0, 255).astype(np.uint8))
    base = painterly(base, 16, 1.0, 1.15, 0.85)
    base = screen_layer(base, radial_glow((W, H), 630, 300, 390, (1.0, 0.72, 0.46), 1.8), strength=1.0)
    fx0, fy0 = W - fw - 160, 36
    # Painterly translucent wash using figure luminance + pearl-lilac palette.
    fl = np.asarray(fig_im.convert('L').filter(ImageFilter.GaussianBlur(6))).astype(np.float32) / 255.0
    sm = np.asarray(fig_m).astype(np.float32) / 255.0
    s_arr = np.zeros((fh, fw, 4), dtype=np.uint8)
    s_arr[:, :, 0] = np.clip(150 + fl * 110, 0, 255).astype(np.uint8)
    s_arr[:, :, 1] = np.clip(128 + fl * 104, 0, 255).astype(np.uint8)
    s_arr[:, :, 2] = np.clip(186 + fl * 70, 0, 255).astype(np.uint8)
    s_arr[:, :, 3] = np.clip(sm * 215, 0, 255).astype(np.uint8)
    sil_im = Image.fromarray(s_arr).filter(ImageFilter.GaussianBlur(1.8))
    aura = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    am = sil_im.split()[3].filter(ImageFilter.GaussianBlur(26))
    aura.paste((208, 172, 255, 185), (fx0, fy0), am)
    base_rgba = Image.alpha_composite(base.convert("RGBA"), aura)
    base_rgba.alpha_composite(sil_im, (fx0, fy0))
    # Flowing prism ribbons wrapping the figure.
    rib = Image.new("RGB", (W, H), (0, 0, 0))
    rd = ImageDraw.Draw(rib)
    for k in range(5):
        pts = []
        for i in range(90):
            u = i / 89.0
            rx = 120 + u * 820
            ry = 560 - u * 390 + math.sin(u * 7 + k) * 58 + k * 24
            pts.append((rx, ry))
        rd.line(pts, fill=[(255, 196, 160), (180, 210, 255), (232, 180, 255), (255, 232, 170), (160, 240, 232)][k], width=7)
    out = Image.alpha_composite(base_rgba, Image.new("RGBA", (W, H), (0, 0, 0, 0))).convert("RGB")
    out = screen_layer(out, rib, blur=14, strength=0.62)
    out = screen_layer(out, ImageChops.screen(base, radial_glow((W, H), 560, 260, 520, (0.35, 0.22, 0.48), 1.4)), strength=0.0)
    out = add_stars(out, 290, 88, warm=True, max_r=2.8)
    p8 = save_jpg(finish_art(out, 108, vignette=0.3), "art-08.jpg")
    sources["art-08.jpg"] = (p8, "拾光少女侧影光影", "提取项目角色立绘的轮廓形态并转化为珍珠雾紫光感剪影，融于暮紫香槟光晕与棱镜流光丝带中，呈印象派星辉画意。", "doubao-character-02.png（项目原创 AI 角色设定图）")

    ledger = []
    for idx, name in enumerate(sorted(sources.keys()), 1):
        p, title, desc, origin = sources[name]
        data = p.read_bytes()
        im = Image.open(p)
        ledger.append({
            "id": f"art-{idx:02d}",
            "file": name,
            "title": title,
            "description": desc,
            "width": im.width,
            "height": im.height,
            "bytes": len(data),
            "sha256": hashlib.sha256(data).hexdigest(),
            "source": origin,
            "sourcePath": str(CONCEPT / name.split(".")[0]) if False else str(CONCEPT / origin.split("（")[0]),
            "license": "项目原创设定图二次艺术创作 / 程序化原创绘制，仅限本项目使用",
        })
    (ART_DIR / "art-ledger.json").write_text(json.dumps(ledger, ensure_ascii=False, indent=2), encoding="utf-8")
    total = sum(e["bytes"] for e in ledger)
    print(f"ART OK: 8 files, total={total} bytes ({total/1024:.1f} KB)")
    for e in ledger:
        print(f"  {e['file']}: {e['bytes']} B, {e['title']}")


def tint_from_lum(gray_arr, dark_rgb, light_rgb):
    g = gray_arr.astype(np.float32) / 255.0
    lo, hi = np.percentile(g, 3), np.percentile(g, 97)
    g = np.clip((g - lo) / max(hi - lo, 1e-4), 0, 1)[:, :, None]
    d = np.array(dark_rgb, dtype=np.float32)
    l = np.array(light_rgb, dtype=np.float32)
    return np.clip(d + (l - d) * g, 0, 255).astype(np.uint8)


def make_pbr_textures():
    """Prepare compact, shared 512px (floor 1024px) textures for Blender."""
    def load(p):
        return Image.open(p)

    # 1. Warm walnut wood (from american_walnut_veneer luminance + normal).
    wal_lum = np.asarray(load(CC0_TEX / "american_walnut_veneer_diff_1k.jpg").convert("L").resize((512, 512)))
    wal_col = tint_from_lum(wal_lum, (74, 43, 26), (156, 104, 66))
    Image.fromarray(wal_col).save(RUNTEX / "walnut_diff.jpg", quality=88)
    load(CC0_TEX / "american_walnut_veneer_nor_gl_1k.jpg").convert("RGB").resize((512, 512)).save(RUNTEX / "walnut_nor.png")
    load(CC0_TEX / "american_walnut_veneer_rough_1k.jpg").convert("L").resize((512, 512)).save(RUNTEX / "walnut_rough.jpg", quality=88)

    # 2. Wide-plank walnut floor 1024px with staggered seams and normal map.
    S = 1024
    base_g = np.asarray(load(CC0_TEX / "american_walnut_veneer_diff_1k.jpg").convert("L").resize((S, S))).astype(np.float32)
    # Rotate 90 deg so grain runs along plank length (planks horizontal rows).
    base_g = np.rot90(base_g, 1)
    floor_g = np.zeros((S, S), dtype=np.float32)
    frng = np.random.default_rng(9)
    row_h = S // 8  # 8 planks per tile row band
    height = np.zeros((S, S), dtype=np.float32)
    for row in range(8):
        y0, y1 = row * row_h, (row + 1) * row_h
        offset = int((row % 3) * 140 + 50)
        # Segment along x into planks of ~330-420 px.
        cuts = [0]
        x = offset % 300
        cuts.append(x)
        while cuts[-1] < S:
            cuts.append(min(S, cuts[-1] + int(frng.integers(300, 430))))
        cuts = sorted(set([c for c in cuts if 0 <= c <= S] + [0, S]))
        for k in range(len(cuts) - 1):
            x0, x1 = cuts[k], cuts[k + 1]
            tone = frng.uniform(0.86, 1.12)
            tile = np.roll(base_g[y0:y1, x0:x1], int(x0 * 0.7), axis=1)
            floor_g[y0:y1, x0:x1] = tile * tone
            # Seams 2px dark.
            height[y0:y1, x0:x1] = 1.0
            height[y0, x0:x1] = 0.0
            if x1 - x0 > 4:
                height[y0:y1, x0] = 0.0
    floor_col = tint_from_lum(floor_g, (78, 46, 28), (164, 112, 72))
    Image.fromarray(floor_col).save(RUNTEX / "floor_diff.jpg", quality=88)
    # Normal from height via Sobel-like gradient.
    gy, gx = np.gradient(height * 255.0)
    nx = -gx * 0.35
    ny = gy * 0.35
    nz = np.ones_like(nx) * 255.0
    norm = np.stack([np.clip(nx + 128, 0, 255), np.clip(ny + 128, 0, 255), np.clip(nz, 0, 255)], axis=-1)
    # Combine subtle wood grain normal with plank bevel normal.
    wn = np.asarray(load(CC0_TEX / "american_walnut_veneer_nor_gl_1k.jpg").convert("RGB").resize((S, S))).astype(np.float32)
    norm = np.clip(norm.astype(np.float32) * 0.65 + wn * 0.35, 0, 255).astype(np.uint8)
    Image.fromarray(norm).save(RUNTEX / "floor_nor.png")
    rough_floor = np.clip(135 + (frng.normal(0, 10, (S, S))) + (1 - height) * 45, 95, 190).astype(np.uint8)
    Image.fromarray(rough_floor).save(RUNTEX / "floor_rough.jpg", quality=88)

    # 3. Cream wall plaster from beige_wall_001 luminance.
    wall_lum = np.asarray(load(CC0_TEX / "beige_wall_001_diff_1k.jpg").convert("L").resize((512, 512)))
    wall_col = tint_from_lum(wall_lum, (222, 211, 198), (244, 237, 228))
    Image.fromarray(wall_col).save(RUNTEX / "wall_diff.jpg", quality=88)
    load(CC0_TEX / "beige_wall_001_nor_gl_1k.jpg").convert("RGB").resize((512, 512)).save(RUNTEX / "wall_nor.png")

    # 4. Linen & velvet tints from knitted_fleece weave + fabric normal.
    knit_lum = np.asarray(load(CC0_TEX / "knitted_fleece_diff_1k.jpg").convert("L").resize((512, 512)))
    for key, d, l in [
        ("linen_cream", (198, 184, 168), (245, 238, 226)),
        ("velvet_lilac", (128, 108, 146), (192, 172, 210)),
        ("knit_oat", (164, 128, 94), (224, 192, 152)),
        ("fabric_rose", (176, 122, 122), (232, 192, 190)),
    ]:
        col = tint_from_lum(knit_lum, d, l)
        Image.fromarray(col).save(RUNTEX / f"{key}_diff.jpg", quality=88)
    load(CC0_TEX / "knitted_fleece_nor_gl_1k.jpg").convert("RGB").resize((512, 512)).save(RUNTEX / "fabric_nor.png")
    load(CC0_TEX / "knitted_fleece_rough_1k.jpg").convert("L").resize((512, 512)).save(RUNTEX / "fabric_rough.jpg", quality=88)

    # 5. Procedural Carrara cream marble (multi-octave turbulence veins).
    M = 512
    my, mx = np.mgrid[0:M, 0:M].astype(np.float32) / M
    # Smooth value noise via upsampled random grids.
    turb = np.zeros((M, M), dtype=np.float32)
    for freq, amp in [(4, 1.0), (8, 0.5), (16, 0.25), (32, 0.12), (64, 0.06)]:
        grid = np.random.default_rng(freq + 300).random((freq + 1, freq + 1)).astype(np.float32)
        up = np.asarray(Image.fromarray((grid * 255).astype(np.uint8)).resize((M, M), Image.Resampling.BICUBIC)).astype(np.float32) / 255.0
        turb += (up - 0.5) * amp * 4.0
    veins = np.abs(np.sin((mx * 3.0 + my * 2.2) * math.pi + turb * 3.6))
    v = np.clip(veins, 0, 1) ** 6.0  # thin dark veins
    m_col = np.zeros((M, M, 3), dtype=np.float32)
    for c, basev, vein_v in [(0, 238, 182), (1, 232, 172), (2, 222, 164)]:
        m_col[:, :, c] = basev - (basev - vein_v) * v * 0.85 + turb * 2.5
    Image.fromarray(np.clip(m_col, 0, 255).astype(np.uint8)).save(RUNTEX / "marble_diff.jpg", quality=90)
    m_rough = np.clip(58 + v * 34 + turb * 5, 40, 95).astype(np.uint8)
    Image.fromarray(m_rough).save(RUNTEX / "marble_rough.jpg", quality=88)

    # 6. Dark green stone / slate accent texture from marble luminance.
    slate = tint_from_lum(m_col.mean(axis=2).astype(np.uint8), (34, 52, 50), (72, 96, 90))
    Image.fromarray(slate).save(RUNTEX / "slate_diff.jpg", quality=88)

    # 7. Star chart texture for projector_screen (deep indigo with gold constellation lines, no text).
    SS = 512
    sr = np.random.default_rng(2026)
    sky = np.zeros((SS, SS, 3), dtype=np.float32)
    yy, xx = np.mgrid[0:SS, 0:SS]
    neb = np.exp(-(((xx - 230) / 180) ** 2 + ((yy - 260) / 130) ** 2))
    sky[:, :, 0] = 26 + 52 * neb
    sky[:, :, 1] = 34 + 38 * neb
    sky[:, :, 2] = 78 + 88 * neb
    sky_im = Image.fromarray(np.clip(sky, 0, 255).astype(np.uint8))
    sd = ImageDraw.Draw(sky_im)
    nodes = [(int(sr.uniform(50, SS - 50)), int(sr.uniform(50, SS - 50))) for _ in range(18)]
    for i in range(len(nodes) - 1):
        sd.line([nodes[i], nodes[i + 1]], fill=(178, 150, 108), width=1)
    for (sx, sy) in nodes:
        sd.ellipse((sx - 4, sy - 4, sx + 4, sy + 4), fill=(255, 232, 182))
    for _ in range(320):
        sx, sy = sr.uniform(8, SS - 8), sr.uniform(8, SS - 8)
        r = float(sr.uniform(0.4, 1.8))
        sd.ellipse((sx - r, sy - r, sx + r, sy + r), fill=(220, 224, 255))
    # Thin brass astrolabe circles on the star chart.
    sd.ellipse((SS * 0.28, SS * 0.28, SS * 0.72, SS * 0.72), outline=(150, 126, 92), width=1)
    sd.ellipse((SS * 0.18, SS * 0.18, SS * 0.82, SS * 0.82), outline=(120, 106, 86), width=1)
    sky_im.save(RUNTEX / "starchart.jpg", quality=90)

    # 8. Tiny 256px pale star placeholder shared by art_01..04.
    ph = Image.new("RGB", (256, 256), (232, 222, 240))
    pd = ImageDraw.Draw(ph)
    pd.ellipse((70, 70, 186, 186), outline=(198, 168, 128), width=3)
    pd.line([(128, 40), (128, 216)], fill=(198, 168, 128), width=2)
    pd.line([(40, 128), (216, 128)], fill=(198, 168, 128), width=2)
    ph.save(RUNTEX / "art_placeholder.jpg", quality=88)
    print(f"PBR textures prepared in {RUNTEX}")


if __name__ == "__main__":
    make_arts()
    make_pbr_textures()
