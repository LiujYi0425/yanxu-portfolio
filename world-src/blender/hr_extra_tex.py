"""Generate extra RGBA textures for PRISM heroine outfit (system Python: numpy + PIL).
Outputs into D:/PRISM-World-Lab/runtime/model-textures-v2 (v3 face/iris textures are never touched).
"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = 'D:/PRISM-World-Lab/runtime/model-textures-v2'
os.makedirs(OUT, exist_ok=True)


def draw_star4(d, cx, cy, r, fill):
    pts = []
    for i in range(8):
        ang = -np.pi / 2 + i * np.pi / 4
        rr = r if i % 2 == 0 else r * 0.24
        pts.append((cx + np.cos(ang) * rr, cy + np.sin(ang) * rr))
    d.polygon(pts, fill=fill)


def make_tulle_stars():
    S = 512
    rng = np.random.default_rng(20261224)
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    u, v = xx / (S - 1), yy / (S - 1)
    # Soft mist base alpha (visible sheer veil wrap, airy toward hem)
    base_a = 78 - 26 * v + 8 * np.sin(u * 6 * np.pi) * np.sin(v * 4 * np.pi)
    arr = np.zeros((S, S, 4), dtype=np.float32)
    arr[:, :, 0] = 240
    arr[:, :, 1] = 232
    arr[:, :, 2] = 253
    arr[:, :, 3] = base_a
    im = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), 'RGBA')

    glow = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    sharp = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sharp)
    for _ in range(95):
        cx, cy = rng.uniform(8, S - 8), rng.uniform(8, S - 8)
        r = rng.uniform(3.2, 9.5)
        a = int(rng.uniform(120, 235))
        col_g = (255, 238, 250, int(a * 0.35))
        col_s = (255, 250, 255, a)
        for ox in (-S, 0, S):
            for oy in (-S, 0, S):
                draw_star4(gd, cx + ox, cy + oy, r * 1.6, col_g)
                draw_star4(sd, cx + ox, cy + oy, r, col_s)
    for _ in range(240):
        cx, cy = rng.uniform(0, S), rng.uniform(0, S)
        r = rng.uniform(0.9, 2.1)
        a = int(rng.uniform(90, 200))
        for ox in (-S, 0, S):
            for oy in (-S, 0, S):
                sd.ellipse([cx + ox - r, cy + oy - r, cx + ox + r, cy + oy + r], fill=(255, 252, 255, a))
    glow = glow.filter(ImageFilter.GaussianBlur(2.2))
    out = Image.alpha_composite(im, glow)
    out = Image.alpha_composite(out, sharp)
    out.save(os.path.join(OUT, 'tulle_stars.png'))


def make_ribbon_mist():
    W, H = 256, 512
    rng = np.random.default_rng(20261225)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    u = xx / (W - 1)  # across width
    t = yy / (H - 1)  # 0 = top/root, 1 = tip (Blender v = 1 - t via custom UV if needed; map explicitly)
    # Solid satin core with crisp-but-soft edges, mist fade ONLY on the last ~12% of length
    core_mask = np.clip((np.minimum(u, 1.0 - u) - 0.06) / 0.14, 0.0, 1.0)
    core_mask = core_mask * core_mask * (3 - 2 * core_mask)
    fade_tail = np.clip((0.985 - t) / 0.13, 0.0, 1.0)
    fade_tail = fade_tail * fade_tail * (3 - 2 * fade_tail)
    root_in = np.clip(t / 0.03, 0.0, 1.0)
    alpha = 232 * core_mask * fade_tail * root_in + 14 * core_mask * (1.0 - fade_tail)

    c_top = np.array([214, 198, 248], dtype=np.float32)
    c_mid = np.array([184, 160, 240], dtype=np.float32)
    c_tip = np.array([150, 214, 238], dtype=np.float32)
    tt = np.clip(t / 0.55, 0, 1)[:, :, None]
    t2 = np.clip((t - 0.55) / 0.45, 0, 1)[:, :, None]
    col = np.where((t < 0.55)[:, :, None], c_top * (1 - tt) + c_mid * tt, c_mid * (1 - t2) + c_tip * t2)
    # Silky luminous central stripe
    sheen = np.exp(-((u - 0.45) / 0.16) ** 2)[:, :, None] * 18.0
    col = np.clip(col + sheen, 0, 255)
    arr = np.dstack([col, np.clip(alpha, 0, 255)]).astype(np.uint8)
    im = Image.fromarray(arr, 'RGBA')

    stars = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(stars)
    for _ in range(70):
        cx = rng.uniform(18, W - 18)
        cy = rng.uniform(12, H - 30)
        r = rng.uniform(2.5, 7.5)
        a = int(rng.uniform(120, 240))
        draw_star4(sd, cx, cy, r, (255, 250, 235, a))
    out = Image.alpha_composite(im, stars)
    out.save(os.path.join(OUT, 'ribbon_mist.png'))


def make_skirt_pleat():
    # 512x512: PIL top (yy=0 -> Blender v=1) = waist mist lilac; PIL bottom (yy=H-1 -> Blender v=0) = rich violet hem + silver double trim
    W = H = 512
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    u = xx / (W - 1)
    t = yy / (H - 1)  # 0 waist -> 1 hem
    c_waist = np.array([224.0, 212.0, 248.0], dtype=np.float32)
    c_mid = np.array([196.0, 176.0, 238.0], dtype=np.float32)
    c_hem = np.array([162.0, 134.0, 216.0], dtype=np.float32)
    t1 = np.clip(t / 0.55, 0, 1)[:, :, None]
    t2 = np.clip((t - 0.55) / 0.45, 0, 1)[:, :, None]
    col = np.where((t < 0.55)[:, :, None], c_waist * (1 - t1) + c_mid * t1, c_mid * (1 - t2) + c_hem * t2)
    # Soft vertical fold shading (16 soft folds around skirt width)
    fold = np.sin(u * 2 * np.pi * 16.0) * (0.45 + 0.55 * t)
    fold2 = np.sin(u * 2 * np.pi * 32.0 + 0.7) * 0.25 * t
    shade = 1.0 + 0.055 * fold + 0.02 * fold2
    col = np.clip(col * shade[:, :, None], 0, 255)
    arr = np.zeros((H, W, 3), dtype=np.uint8)
    arr[:, :, :] = np.clip(col, 0, 255).astype(np.uint8)
    im = Image.fromarray(arr, 'RGB')
    d = ImageDraw.Draw(im)
    rng = np.random.default_rng(20261226)
    # Silver double trim lines near hem (mapped to v ~ 0.018..0.045)
    for yy_line, w_line in ((int(H * 0.962), 2), (int(H * 0.978), 2), (int(H * 0.990), 3)):
        d.rectangle([0, yy_line, W, yy_line + w_line - 1], fill=(246, 242, 255))
    # Star dust & small 4-point stars (denser toward hem)
    for _ in range(210):
        cx = rng.uniform(0, W)
        cy = H * (0.18 + 0.78 * (rng.random() ** 0.65))
        r = rng.uniform(1.0, 2.2)
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(250, 246, 255))
    for _ in range(55):
        cx = rng.uniform(6, W - 6)
        cy = H * (0.25 + 0.68 * (rng.random() ** 0.6))
        r = rng.uniform(3.5, 7.0)
        draw_star4(d, cx, cy, r, (252, 249, 255))
    im.save(os.path.join(OUT, 'skirt_pleat.png'))


if __name__ == '__main__':
    make_tulle_stars()
    make_ribbon_mist()
    make_skirt_pleat()
    print('EXTRA_TEX_OK', sorted(os.listdir(OUT)))
