"""Procedural high-resolution textures for PRISM heroine '拾星'.
Run with SYSTEM python (numpy + PIL), NOT Blender python:
    python world-src/blender/char_textures.py
Outputs PNGs into D:/PRISM-World-Lab/runtime/model-textures/ (Blender packs them as WebP 80 into GLB).
"""
import os
import sys
import math
import random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)
from eye_curve_spec import (
    EYE_X, EYE_ZL, HALF_W, dz_up, dz_low, tilt,
    mouth_seam_z, MOUTH_HALF_W, IRIS_CHORD_R, EYE_R,
)

OUT = 'D:/PRISM-World-Lab/runtime/model-textures'
os.makedirs(OUT, exist_ok=True)


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0 + 1e-9), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def gauss(X, Y, cx, cy, sx, sy):
    return np.exp(-(((X - cx) / sx) ** 2 + ((Y - cy) / sy) ** 2))


def qbez(p0, p1, p2, steps=16):
    pts = []
    for k in range(steps + 1):
        t = k / steps
        pts.append((
            (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t ** 2 * p2[0],
            (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t ** 2 * p2[1],
        ))
    return pts


def make_face():
    S = 2048
    u = np.linspace(0, 1, S)[None, :]
    vtop = np.linspace(0, 1, S)[:, None]
    X = (u - 0.5) * 0.16
    Z = 0.02 + (0.5 - vtop) * 0.24

    # Porcelain ivory skin with soft subsurface warmth
    base = np.zeros((S, S, 3), dtype=np.float32)
    edge_shade = smoothstep(0.038, 0.072, np.abs(X)) * 0.45
    base[:, :, 0] = 248 - edge_shade * 8
    base[:, :, 1] = 229 - edge_shade * 14
    base[:, :, 2] = 220 - edge_shade * 12

    def blend_rgb(arr, color, alpha):
        a = np.clip(alpha, 0, 1)[..., None]
        c = np.array(color, dtype=np.float32)[None, None, :]
        return arr * (1 - a) + c * a

    # Sweet peach-pink blush on cheeks + faint nose-tip flush (keep gentle base so engine uBlush can add)
    blush = (gauss(X, Z, 0.035, -0.008, 0.0145, 0.0105) + gauss(X, Z, -0.035, -0.008, 0.0145, 0.0105))
    base = blend_rgb(base, (250, 168, 182), np.clip(blush * 0.46, 0, 0.5))
    base = blend_rgb(base, (248, 178, 186), gauss(X, Z, 0, -0.013, 0.0065, 0.0045) * 0.18)

    # Soft lilac-peach eyeshadow above exact upper lid curve (strictly outside eye opening)
    eye_dist = np.zeros((S, S), dtype=np.float32)
    for sx in (1, -1):
        dx = (X - sx * EYE_X) * sx  # dx > 0 toward outer canthus
        s_arr = np.clip(dx / HALF_W, -1.0, 1.0)
        # compute dz_up/dz_low vectorized
        can = np.maximum(0.0, 1.0 - s_arr * s_arr)
        up_z = EYE_ZL + 0.00085 * s_arr + 0.0056 * (can ** 0.72)
        low_z = EYE_ZL + 0.00085 * s_arr - 0.0047 * (can ** 0.82)
        inside = (np.abs(dx) < HALF_W * 1.02) & (Z > low_z - 0.0003) & (Z < up_z + 0.0003)
        # almond signed distance-ish (vertical normalized above upper lid)
        above = (Z - up_z) / 0.0075
        lateral = np.maximum(0.0, np.abs(dx) - HALF_W) / 0.008
        sh_mask = np.exp(-np.clip(above, 0, 4) ** 2 * 1.6 - lateral ** 2) * smoothstep(0.0, 0.0015, Z - up_z)
        sh_mask *= smoothstep(HALF_W * 1.35, HALF_W * 0.95, np.abs(dx)) * (dx > -HALF_W * 1.05)
        eye_dist += sh_mask
    base = blend_rgb(base, (218, 158, 186), np.clip(eye_dist * 0.34, 0, 0.38))

    # Aegyo-sal (卧蚕) luminous band just below lower lid + ultra-soft lower crease shadow (no grey eye bags)
    aegyo_hi = np.zeros((S, S), dtype=np.float32)
    aegyo_sh = np.zeros((S, S), dtype=np.float32)
    for sx in (1, -1):
        dx = (X - sx * EYE_X) * sx
        s_arr = np.clip(dx / HALF_W, -1.0, 1.0)
        can = np.maximum(0.0, 1.0 - s_arr * s_arr)
        low_z = EYE_ZL + 0.00085 * s_arr - 0.0047 * (can ** 0.82)
        in_s = smoothstep(-0.65, -0.25, s_arr) * smoothstep(1.0, 0.7, s_arr)
        band_c = low_z - 0.0017
        aegyo_hi += np.exp(-((Z - band_c) / 0.0014) ** 2) * in_s
        aegyo_sh += np.exp(-((Z - (low_z - 0.0034)) / 0.0009) ** 2) * in_s
    base = blend_rgb(base, (255, 246, 246), aegyo_hi * 0.35)
    base = blend_rgb(base, (208, 146, 160), aegyo_sh * 0.13)

    # Delicate nose shading (very soft) + highlight
    nose_sh = (gauss(X, Z, 0.0075, 0.002, 0.0032, 0.014) + gauss(X, Z, -0.0075, 0.002, 0.0032, 0.014)) * 0.5
    base = blend_rgb(base, (216, 168, 166), nose_sh * 0.22)
    base = blend_rgb(base, (255, 248, 244), gauss(X, Z, 0, 0.004, 0.0024, 0.013) * 0.25 + gauss(X, Z, 0, -0.0145, 0.0028, 0.0024) * 0.35)

    # Lips: soft petal-peach gradient with cupid's bow, fuller lower lip, gloss highlight, gentle smiling seam
    zs_seam = mouth_seam_z(X)
    xnorm = np.clip(np.abs(X) / MOUTH_HALF_W, 0, 1.2)
    upper_h = 0.0040 * np.clip(1 - xnorm ** 1.7, 0, 1) ** 0.75 * (1 - 0.18 * np.exp(-(X / 0.0032) ** 2))
    lower_h = 0.0050 * np.clip(1 - xnorm ** 1.8, 0, 1) ** 0.8
    in_mouth_x = smoothstep(MOUTH_HALF_W * 1.12, MOUTH_HALF_W * 0.92, np.abs(X))
    up_mask = np.clip((zs_seam + upper_h - Z) / 0.0014, 0, 1) * (Z <= zs_seam) * in_mouth_x
    low_mask = np.clip((Z - (zs_seam - lower_h)) / 0.0016, 0, 1) * (Z > zs_seam) * in_mouth_x
    # soften outer edge via smooth envelope
    lip_up_a = smoothstep(0.0, 1.0, 1.0 - (Z - zs_seam) / np.maximum(upper_h, 1e-5)) * (Z > zs_seam) * in_mouth_x
    lip_low_a = smoothstep(0.0, 1.0, 1.0 - (zs_seam - Z) / np.maximum(lower_h, 1e-5)) * (Z <= zs_seam) * in_mouth_x
    base = blend_rgb(base, (235, 142, 152), lip_up_a * 0.80)
    base = blend_rgb(base, (242, 152, 160), lip_low_a * 0.86)
    base = blend_rgb(base, (255, 224, 224), gauss(X, Z, 0, zs_seam - 0.0022, 0.0065, 0.0013) * lip_low_a * 0.42)
    # lip seam soft berry line
    seam_d = (Z - zs_seam) / 0.00055
    seam_a = np.exp(-seam_d ** 2) * np.clip(1 - (np.abs(X) / (MOUTH_HALF_W * 0.98)) ** 4, 0, 1)
    base = blend_rgb(base, (156, 72, 92), seam_a * 0.62)
    # inside mouth slit dark warm berry so cut hole edge never shows pale skin
    slit_half = 0.00075 * np.clip(1 - (X / (MOUTH_HALF_W * 0.88)) ** 2, 0, 1) ** 0.6
    slit_a = ((np.abs(Z - zs_seam) < slit_half) & (np.abs(X) < MOUTH_HALF_W * 0.9)).astype(np.float32)
    base = blend_rgb(base, (96, 34, 52), slit_a)

    img = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8), 'RGB').convert('RGBA')

    def px(x_local, z_local):
        return ((0.5 + x_local / 0.16) * S, (0.5 - (z_local - 0.02) / 0.24) * S)

    # Crisp upper eyeliner along exact dz_up curve + outer wing flick, soft lower liner along dz_low outer half
    liner = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    ld = ImageDraw.Draw(liner)
    for sx in (1, -1):
        # upper lash line ribbon with variable thickness: thicker outer third
        pts_in = []
        pts_out = []
        for k in range(121):
            s = -1.0 + 2.0 * k / 120.0
            x = sx * EYE_X + sx * s * HALF_W
            z = EYE_ZL + dz_up(s)
            # thickness peaks near outer third (s ~ 0.55), inner corner fine
            th = 0.00055 + 0.00085 * math.exp(-((s - 0.62) / 0.42) ** 2)
            pts_in.append(px(x, z - 0.00015))
            pts_out.append(px(x, z + th))
        poly = pts_in + pts_out[::-1]
        ld.polygon(poly, fill=(48, 26, 46, 245))
        # outer wing flick (extends ~2.4mm beyond outer canthus, curves up-out)
        x_oc = sx * EYE_X + sx * HALF_W
        z_oc = EYE_ZL + dz_up(1.0)
        wpts = qbez(px(x_oc - sx * 0.0025, z_oc - 0.0003), px(x_oc + sx * 0.0012, z_oc + 0.0012), px(x_oc + sx * 0.0032, z_oc + 0.0030), 12)
        for j in range(len(wpts) - 1):
            w = max(2, int(round(7.0 * (1 - j / len(wpts)) ** 1.2)))
            ld.line([wpts[j], wpts[j + 1]], fill=(48, 26, 46, 235), width=w)
        # soft lower liner outer half
        for k in range(40):
            s0 = 0.05 + 0.90 * k / 40.0
            s1 = 0.05 + 0.90 * (k + 1.2) / 40.0
            p0 = px(sx * EYE_X + sx * s0 * HALF_W, EYE_ZL + dz_low(s0) - 0.0001)
            p1 = px(sx * EYE_X + sx * s1 * HALF_W, EYE_ZL + dz_low(s1) - 0.0001)
            a = int(150 * math.sin(math.pi * (k + 0.5) / 40.0) ** 0.5)
            ld.line([p0, p1], fill=(86, 48, 78, a), width=4)
    liner = liner.filter(ImageFilter.GaussianBlur(0.7))
    img = Image.alpha_composite(img, liner)

    # Soft nostril hints + beauty mark under +X (purple) eye (viewer-right like art)
    det = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    dd = ImageDraw.Draw(det)
    for sxn in (1, -1):
        nx, ny = px(sxn * 0.0062, -0.0168)
        dd.ellipse([nx - 5.0, ny - 3.0, nx + 5.0, ny + 3.0], fill=(168, 108, 112, 90))
    mx, my = px(0.0412, 0.0178)
    dd.ellipse([mx - 4.2, my - 4.2, mx + 4.2, my + 4.2], fill=(108, 76, 88, 120))
    dd.ellipse([mx - 2.8, my - 2.8, mx + 2.8, my + 2.8], fill=(92, 62, 74, 210))
    # tiny cheek shimmer dots
    for sx in (1, -1):
        for ox, oz in [(0.004, -0.0075), (0.009, -0.009), (-0.002, -0.009)]:
            hx, hy = px(sx * (EYE_X + ox), EYE_ZL - 0.013 + oz)
            dd.ellipse([hx - 2.5, hy - 2.5, hx + 2.5, hy + 2.5], fill=(255, 240, 248, 110))

    # Feathered hair-stroke brows (brow center z ~0.049-0.051, inner 0.013 -> outer 0.0445)
    brow_layer = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    bd = ImageDraw.Draw(brow_layer)
    for sx in (1, -1):
        # soft base shadow
        brow_poly = []
        for k in range(41):
            t = k / 40.0
            bx = sx * (0.0135 + 0.0315 * t)
            bz = 0.0482 + 0.0052 * math.sin(math.pi * (t ** 0.85)) - 0.0028 * (t ** 3)
            brow_poly.append((bx, bz))
        # individual hair strokes
        rng = random.Random(700 + int(sx))
        for i in range(380):
            t = rng.uniform(0.0, 1.0)
            arch_z = 0.0482 + 0.0052 * math.sin(math.pi * (t ** 0.85)) - 0.0028 * (t ** 3)
            thick = 0.0034 * ((1 - t) ** 0.55) + 0.0005
            bz0 = arch_z + rng.uniform(-thick * 0.55, thick * 0.55)
            dxh = sx * (0.0024 + 0.0020 * t)
            dzh = (0.0016 - 0.0032 * t) + rng.uniform(-0.0004, 0.0004)
            alpha = int((135 - 55 * t) * (1 - abs(bz0 - arch_z) / (thick * 1.6)))
            alpha = max(25, min(185, alpha))
            p0 = px(bz0 * 0 + (sx * (0.0135 + 0.0315 * t)), bz0)
            p1 = px(sx * (0.0135 + 0.0315 * t) + dxh * 0.45, bz0 + dzh * 0.8)
            p2 = px(sx * (0.0135 + 0.0315 * t) + dxh, bz0 + dzh)
            col = (112, 90, 122, alpha) if i % 4 else (86, 68, 100, min(200, alpha + 20))
            bd.line(qbez(p0, p1, p2, 8), fill=col, width=2)
    brow_layer = brow_layer.filter(ImageFilter.GaussianBlur(0.55))
    img = Image.alpha_composite(img, brow_layer)
    img = Image.alpha_composite(img, det)

    # Downsample to 1024 for crisp anti-aliased result
    img = img.convert('RGB').resize((1024, 1024), Image.LANCZOS)
    img.save(os.path.join(OUT, 'face_tex.png'))
    print('face_tex.png saved', img.size)


def paint_iris(fname, pal):
    N = 1024
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
    # UV coordinate: PIL y down corresponds to Blender v up, so dy = -(yy - N/2)/(N/2) matches mesh custom_uv sa = d.z/horiz
    dx = (xx - N / 2) / (N / 2)
    dy = -(yy - N / 2) / (N / 2)
    r = np.sqrt(dx * dx + dy * dy)  # r=0.60 is iris limbal outer circle (set by custom_uv r_uv = phi/PHI*0.60 -> uv_radius = 0.30)
    ang = np.arctan2(dy, dx)

    # Sclera base: warm porcelain white with soft top shadow and pinkish inner/outer corner warmth
    sclera = np.zeros((N, N, 3), dtype=np.float32)
    sh_top = np.clip((dy - 0.25) * 0.30, 0, 0.22)
    for c, v in enumerate((248, 244, 250)):
        sclera[:, :, c] = v - sh_top * (30 if c else 16)
    sclera = sclera - np.exp(-((r - 0.58) / 0.04) ** 2)[:, :, None] * np.array([8, 12, 10], dtype=np.float32)

    # Iris palette
    outer_c = np.array(pal['outer'], dtype=np.float32)
    mid_c = np.array(pal['mid'], dtype=np.float32)
    inner_c = np.array(pal['inner'], dtype=np.float32)
    limb_c = np.array(pal['limb'], dtype=np.float32)

    t = np.clip((r - 0.22) / (0.60 - 0.22), 0, 1)
    iris = inner_c[None, None, :] * (1 - t[:, :, None]) + mid_c[None, None, :] * np.sin(np.clip(t * 1.4, 0, 1)[:, :, None] * math.pi * 0.5)
    iris = iris * (1 - smoothstep(0.45, 1.0, t)[:, :, None]) + outer_c[None, None, :] * smoothstep(0.45, 1.0, t)[:, :, None]

    # Radial iris fibers (multi-frequency angular streaks)
    rng = np.random.default_rng(pal['seed'])
    phases = rng.uniform(0, 6.28, 6)
    fibers = np.zeros_like(r)
    for k, mult in enumerate((53, 97, 173, 251, 389, 67)):
        fibers += np.sin(ang * mult + phases[k] + r * (8 + 3 * k)) / (1.5 + k * 0.3)
    fibers = fibers / 2.2
    iris *= (0.88 + 0.22 * fibers[:, :, None])

    # Luminous lower crescent (refraction light pool at bottom of iris)
    lower_pool = np.exp(-((dy + 0.24) / 0.13) ** 2 - (dx / 0.30) ** 2)
    iris += lower_pool[:, :, None] * np.array(pal['pool'], dtype=np.float32)[None, None, :] * 0.75

    # Starburst bright needles around collarette
    needles = np.maximum(0, np.sin(ang * 32 + 0.7)) ** 12 * np.exp(-((r - 0.36) / 0.11) ** 2) * 0.55
    iris += needles[:, :, None] * np.array(pal['accent'], dtype=np.float32)[None, None, :]

    # Soft pupil glow halo (4.4mm pupil: r_tex = 0.21)
    pupil_glow = np.exp(-((r - 0.24) / 0.055) ** 2)
    iris = iris * (1 - pupil_glow[:, :, None] * 0.28) + np.array(pal['glow'], dtype=np.float32)[None, None, :] * (pupil_glow[:, :, None] * 0.28)

    # Pupil core (r_tex < 0.21 with soft edge + subtle dark gradient)
    pupil = 1 - smoothstep(0.198, 0.222, r)
    pupil_col = np.array([14, 10, 28], dtype=np.float32)
    iris = iris * (1 - pupil[:, :, None]) + pupil_col[None, None, :] * pupil[:, :, None]

    # Dark limbal ring at outer iris edge (r_tex ~0.56-0.61)
    limbal = smoothstep(0.50, 0.585, r) * (1 - smoothstep(0.595, 0.625, r))
    iris = iris * (1 - limbal[:, :, None] * 0.88) + limb_c[None, None, :] * (limbal[:, :, None] * 0.88)

    # Collarette ring detail around pupil
    coll = np.exp(-((r - 0.29) / 0.012) ** 2) * 0.30
    iris += coll[:, :, None] * np.array(pal['accent'], dtype=np.float32)[None, None, :]

    iris_mask = 1 - smoothstep(0.596, 0.614, r)
    out = sclera * (1 - iris_mask[:, :, None]) + iris * iris_mask[:, :, None]
    im = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), 'RGB').convert('RGBA')

    # Soft light streak overlay inside iris
    st = Image.new('RGBA', (N, N), (0, 0, 0, 0))
    sd = ImageDraw.Draw(st)
    rpy = random.Random(pal['seed'])
    for k in range(44):
        a = k * (2 * math.pi / 44) + rpy.uniform(-0.03, 0.03)
        r0, r1 = N * rpy.uniform(0.14, 0.17), N * rpy.uniform(0.21, 0.28)
        p0 = (N / 2 + math.cos(a) * r0, N / 2 - math.sin(a) * r0)
        p1 = (N / 2 + math.cos(a + 0.04) * r1, N / 2 - math.sin(a + 0.04) * r1)
        sd.line([p0, p1], fill=(255, 255, 255, int(rpy.uniform(35, 85))), width=int(rpy.uniform(3, 7)))
    st = st.filter(ImageFilter.GaussianBlur(3.0))
    # clip streaks to iris radius <0.58 via mask
    m = Image.new('L', (N, N), 0)
    ImageDraw.Draw(m).ellipse([N * (0.5 - 0.29), N * (0.5 - 0.29), N * (0.5 + 0.29), N * (0.5 + 0.29)], fill=255)
    st.putalpha(Image.composite(st.getchannel('A'), Image.new('L', (N, N), 0), m))
    im = Image.alpha_composite(im, st)

    # Crisp catchlights & star glints on top of iris
    d = ImageDraw.Draw(im)
    # Note: dy positive is UP in Blender UV; PIL y is down so upper highlight uses smaller PIL y
    def E(cx, cy, rad, fill):
        d.ellipse([cx - rad, cy - rad, cx + rad, cy + rad], fill=fill)
    E(N * (0.5 - 0.145), N * (0.5 - 0.165), N * 0.062, (255, 255, 255, 248))
    E(N * (0.5 + 0.135), N * (0.5 + 0.150), N * 0.030, (255, 255, 255, 235))
    E(N * (0.5 - 0.09), N * (0.5 + 0.21), N * 0.018, (255, 255, 255, 215))
    # 4-point star cross glint near upper highlight
    sx, sy = N * (0.5 - 0.135), N * (0.5 - 0.155)
    pts = []
    for k in range(32):
        a = k * math.pi / 16
        rr = N * 0.078 if k % 2 == 0 else N * 0.013
        pts.append((sx + math.cos(a) * rr, sy + math.sin(a) * rr))
    d.polygon(pts, fill=(255, 255, 255, 250))
    # tiny diamond sparkles & gold star dots
    for gx, gy, gs, col in [
        (0.10, -0.06, 0.010, (255, 250, 230, 235)),
        (-0.04, 0.19, 0.011, (255, 255, 255, 225)),
        (0.17, 0.05, 0.009, (255, 240, 255, 220)),
        (-0.20, 0.06, 0.008, tuple(pal['accent']) + (235,)),
        (0.04, -0.24, 0.008, tuple(pal['accent']) + (235,)),
    ]:
        cx2, cy2 = N * (0.5 + gx), N * (0.5 + gy)
        p = [(cx2, cy2 - gs * N * 1.6), (cx2 + gs * N * 0.35, cy2 - gs * N * 0.35), (cx2 + gs * N * 1.6, cy2),
             (cx2 + gs * N * 0.35, cy2 + gs * N * 0.35), (cx2, cy2 + gs * N * 1.6), (cx2 - gs * N * 0.35, cy2 + gs * N * 0.35),
             (cx2 - gs * N * 1.6, cy2), (cx2 - gs * N * 0.35, cy2 - gs * N * 0.35)]
        d.polygon(p, fill=col)
        E(cx2, cy2, gs * N * 0.4, col)

    im = im.convert('RGB').resize((512, 512), Image.LANCZOS)
    im.save(os.path.join(OUT, fname))
    print(fname, 'saved')


def make_bodice():
    N = 1024
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
    weave = (np.sin(xx * 1.9) * 0.5 + 0.5) * 0.012 + (np.sin(yy * 1.9) * 0.5 + 0.5) * 0.012
    arr = np.zeros((N, N, 3), dtype=np.float32)
    for c, v in enumerate((250, 248, 253)):
        arr[:, :, c] = v - weave * 255 - (yy / N) * 3
    im = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), 'RGB').convert('RGBA')
    d = ImageDraw.Draw(im)
    # Vertical silver princess seam lines at regular u intervals (bodice u wraps circumference; seams near front panels)
    for u_pos in (0.16, 0.24, 0.76, 0.84):
        x = int(u_pos * N)
        d.line([(x, 0), (x, N)], fill=(198, 194, 224, 120), width=2)
    # Symmetrical star-constellation silver embroidery
    for row in range(7):
        for col in range(8):
            cx = ((col + 0.5 + (0.5 if row % 2 else 0.0)) * (N / 8)) % N
            cy = (row + 0.5) * (N / 7)
            r = 13.0
            pts = []
            for k in range(16):
                a = k * math.pi / 8 - math.pi / 2
                rr = r if k % 2 == 0 else r * 0.32
                pts.append((cx + math.cos(a) * rr, cy + math.sin(a) * rr))
            d.line(pts + [pts[0]], fill=(176, 170, 210, 165), width=2)
            d.ellipse([cx - 2.5, cy - 2.5, cx + 2.5, cy + 2.5], fill=(232, 210, 145, 220))
            # surrounding tiny diamond dots & connecting constellation threads
            for a in (0, math.pi / 2, math.pi, 3 * math.pi / 2):
                dx, dy = math.cos(a) * 30, math.sin(a) * 30
                d.polygon([(cx + dx, cy + dy - 4), (cx + dx + 4, cy + dy), (cx + dx, cy + dy + 4), (cx + dx - 4, cy + dy)],
                          outline=(186, 180, 220, 110))
            # link to neighbor below
            d.line([(cx, cy + 14), (cx + N / 16, cy + N / 7 - 14)], fill=(196, 190, 226, 55), width=1)
    im.convert('RGB').resize((1024, 1024), Image.LANCZOS).save(os.path.join(OUT, 'bodice_tex.png'))
    print('bodice_tex saved')


def draw_star_periodic(d, cx, cy, r, col, N):
    for ox in (-N, 0, N):
        if -r * 2 < cx + ox < N + r * 2:
            x = cx + ox
            pts = [(x, cy - r), (x + r * 0.22, cy - r * 0.22), (x + r, cy), (x + r * 0.22, cy + r * 0.22),
                   (x, cy + r), (x - r * 0.22, cy + r * 0.22), (x - r, cy), (x - r * 0.22, cy - r * 0.22)]
            d.polygon(pts, fill=col)


def make_skirt():
    # PIL y=0 is Blender v=1 (waist). Gradient pearl-white waist -> mist lilac-blue hem at v=0 (PIL bottom)
    N = 1024
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
    t = (yy / N)  # 0 waist -> 1 hem
    top_c = np.array([248, 245, 253], dtype=np.float32)
    mid_c = np.array([222, 214, 248], dtype=np.float32)
    bot_c = np.array([168, 156, 224], dtype=np.float32)
    arr = np.where((t < 0.55)[:, :, None],
                   top_c[None, None, :] * (1 - (t / 0.55)[:, :, None]) + mid_c[None, None, :] * (t / 0.55)[:, :, None],
                   mid_c[None, None, :] * (1 - ((t - 0.55) / 0.45)[:, :, None]) + bot_c[None, None, :] * ((t - 0.55) / 0.45)[:, :, None])
    weave = (np.sin(xx * 2.7) + np.cos(yy * 2.7)) * 1.2
    arr += weave[:, :, None]
    im = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), 'RGB').convert('RGBA')
    d = ImageDraw.Draw(im)
    rng = random.Random(77)
    # constellation lines (periodic in x)
    pts = [(rng.uniform(0, N), rng.uniform(N * 0.25, N * 0.95)) for _ in range(70)]
    for i in range(len(pts)):
        x1, y1 = pts[i]
        for j in range(i + 1, len(pts)):
            x2, y2 = pts[j]
            dx = min(abs(x1 - x2), N - abs(x1 - x2))
            dy = abs(y1 - y2)
            if math.hypot(dx, dy) < 92:
                for ox in (-N, 0, N):
                    d.line([(x1 + ox, y1), (x2 + (ox if abs(x1-x2) < N/2 else (ox - math.copysign(N, x2-x1))), y2)], fill=(250, 246, 255, 60), width=1)
    for k in range(700):
        cx = rng.uniform(0, N)
        cy = rng.uniform(0, N)
        if rng.random() > 0.22 + 0.78 * (cy / N):
            continue
        r = rng.uniform(2.5, 8.0) * (0.55 + 0.65 * (cy / N))
        draw_star_periodic(d, cx, cy, r, (255, 252, 255, int(rng.uniform(150, 245))), N)
    # silver hem band (near bottom v=0 -> PIL y near N)
    d.line([(0, N - 22), (N, N - 22)], fill=(236, 232, 255, 220), width=4)
    d.line([(0, N - 32), (N, N - 32)], fill=(224, 216, 252, 150), width=2)
    im.convert('RGB').save(os.path.join(OUT, 'skirt_tex.png'))
    print('skirt_tex saved')

    # Outer translucent tulle: lighter alpha-feeling starry lilac color (material alpha 0.38)
    tul = Image.new('RGBA', (512, 512), (226, 218, 252, 255))
    td = ImageDraw.Draw(tul)
    rng2 = random.Random(99)
    for k in range(240):
        cx, cy, r = rng2.uniform(0, 512), rng2.uniform(0, 512), rng2.uniform(1.5, 4.5)
        draw_star_periodic(td, cx, cy, r, (255, 255, 255, 230), 512)
    tul.convert('RGB').save(os.path.join(OUT, 'tulle_tex.png'))


def make_hair():
    # UV: u in [0,1] across lock width, v in [0,1] along length with v=1 at ROOT (PIL y=0) and v=0 at TIP (PIL bottom)
    N = 512
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
    t_root_to_tip = 1.0 - (1.0 - yy / (N - 1))  # = yy/(N-1): PIL top row yy=0 -> root
    t_root_to_tip = yy / (N - 1)
    u = xx / (N - 1)
    root_c = np.array([196, 186, 224], dtype=np.float32)     # #C4BAE0 mist silver-violet root
    mid_c = np.array([222, 214, 246], dtype=np.float32)      # #DED6F6 luminous silver-lilac
    tip_c = np.array([164, 140, 216], dtype=np.float32)      # #A48CD8 mist violet tip
    t = t_root_to_tip
    arr = np.where((t < 0.45)[:, :, None],
                   root_c[None, None, :] * (1 - (t / 0.45)[:, :, None]) + mid_c[None, None, :] * (t / 0.45)[:, :, None],
                   mid_c[None, None, :] * (1 - ((t - 0.45) / 0.55)[:, :, None]) + tip_c[None, None, :] * ((t - 0.45) / 0.55)[:, :, None])
    # darkish root shading in top 8% of length so scalp blends naturally (NO white helmet!)
    root_dark = np.clip(1.0 - t / 0.09, 0, 1) ** 1.5
    arr = arr * (1 - root_dark[:, :, None] * 0.22) + np.array([168, 156, 204], dtype=np.float32)[None, None, :] * (root_dark[:, :, None] * 0.22)
    # silky highlight band off-center + edge AO + fine longitudinal strands
    band1 = np.exp(-((u - 0.36) / 0.14) ** 2) * (0.75 + 0.25 * np.sin(t * 9.0))
    band2 = np.exp(-((u - 0.72) / 0.07) ** 2) * 0.45
    edge = (np.abs(u - 0.5) * 2.0) ** 3 * 0.13
    strands = np.sin(u * 95.0) * 0.018 + np.sin(u * 37.0 + 1.3) * 0.022
    arr += (band1 * 26 + band2 * 16)[:, :, None] - edge[:, :, None] * np.array([120, 110, 160], dtype=np.float32) + (strands * 255)[:, :, None]
    im = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), 'RGB')
    im.save(os.path.join(OUT, 'hair_tex.png'))
    print('hair_tex saved')


def make_misc():
    # Stocking leg texture: u around leg, v along leg (v=1 top thigh, v=0 ankle). Knee at v~0.55
    N = 256
    yy = np.linspace(0, 1, N)[:, None]
    arr = np.zeros((N, N, 3), dtype=np.float32)
    arr[:, :, 0] = 250
    arr[:, :, 1] = 241
    arr[:, :, 2] = 235
    blush = np.exp(-((yy - 0.55) / 0.07) ** 2) * 0.28
    arr = arr * (1 - blush[:, :, None]) + np.array([248, 186, 196], dtype=np.float32)[None, None, :] * blush[:, :, None]
    Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), 'RGB').resize((256, 512)).save(os.path.join(OUT, 'stocking_tex.png'))

    # Blanket knit texture
    N = 512
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
    rib = (np.sin(xx * 0.42) * 0.5 + 0.5) * 8 + (np.sin(yy * 0.84) * np.sin(xx * 0.42)) * 4
    arr = np.zeros((N, N, 3), dtype=np.float32)
    for c, v in enumerate((226, 218, 246)):
        arr[:, :, c] = v - rib
    im = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), 'RGB')
    im.save(os.path.join(OUT, 'blanket_tex.png'))


if __name__ == '__main__':
    make_face()
    # Art ground truth: viewer-left (-X, eye_R) is ice blue with gold stars; viewer-right (+X, eye_L) is violet-purple.
    paint_iris('iris_L.png', {
        'outer': (96, 38, 178), 'mid': (146, 74, 228), 'inner': (222, 164, 255),
        'limb': (42, 12, 88), 'accent': (255, 196, 248), 'glow': (236, 158, 255),
        'pool': (110, 80, 160), 'seed': 21,
    })
    paint_iris('iris_R.png', {
        'outer': (24, 92, 188), 'mid': (46, 156, 236), 'inner': (150, 226, 255),
        'limb': (14, 40, 96), 'accent': (255, 220, 130), 'glow': (160, 235, 255),
        'pool': (90, 140, 180), 'seed': 33,
    })
    make_bodice()
    make_skirt()
    make_hair()
    make_misc()
    print('ALL TEXTURES GENERATED')
