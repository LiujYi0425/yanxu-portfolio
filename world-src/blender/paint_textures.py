"""
Pre-paint high-resolution character textures using numpy + Pillow (run with system Python 3.13).
Outputs to D:/PRISM-World-Lab/runtime/model-textures/*.png and public/world/textures/ (processed WebP/JPG by Blender).
Design reference: D:/PRISM-World-Lab/library/concept/doubao-character-02.png (Doubao original character art).
"""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import os, math, random

OUT = 'D:/PRISM-World-Lab/runtime/model-textures'
os.makedirs(OUT, exist_ok=True)

def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0 + 1e-9), 0.0, 1.0)
    return t * t * (3 - 2 * t)

def gauss(X, Y, cx, cy, sx, sy, rot=0.0):
    xr = (X - cx) * math.cos(rot) + (Y - cy) * math.sin(rot)
    yr = -(X - cx) * math.sin(rot) + (Y - cy) * math.cos(rot)
    return np.exp(-((xr / sx) ** 2 + (yr / sy) ** 2))

# ------------------------------------------------------------------
# 1. FACE TEXTURE (2048x2048)
# UV mapping convention (front planar projection):
#   u = 0.5 + x_local / 0.15   (x_local in meters, head-local around head pivot)
#   v_tex = 1 - (0.5 + (z_local + 0.085) / 0.22)   (PIL y down, Blender UV v up)
# Eye centers: x = ±0.031, z = 0.031 -> pixel positions
# ------------------------------------------------------------------
S = 2048
u = np.linspace(0, 1, S)[None, :]
vtop = np.linspace(0, 1, S)[:, None]  # top=0 bottom=1
# Convert to local meters for direct authoring
X = (u - 0.5) * 0.16
Z = 0.02 + (0.5 - vtop) * 0.24  # z_local, mapped v_bl = 0.5 + (z_local-0.02)/0.24

# Skin base: porcelain warm ivory with gentle vertical luminosity
base_r, base_g, base_b = 246.0, 222.0, 211.0
edge_shade = smoothstep(0.040, 0.072, np.abs(X)) * 0.6 + smoothstep(-0.03, -0.07, Z) * 0.3
R = base_r - edge_shade * 11
G = base_g - edge_shade * 16
B = base_b - edge_shade * 15

# Soft forehead / cheek highlight glow
glow = gauss(X, Z, 0, 0.068, 0.035, 0.025) * 4
R += glow; G += glow; B += glow

# Blush: sweet translucent peach-pink on cheeks + faint nose tip blush
blush = gauss(X, Z, 0.036, -0.008, 0.015, 0.010) + gauss(X, Z, -0.036, -0.008, 0.015, 0.010)
blush = np.clip(blush * 0.52, 0, 0.6)
nose_blush = gauss(X, Z, 0, -0.012, 0.007, 0.005) * 0.10
R = R * (1 - blush) + 250 * blush + nose_blush * 40
G = G * (1 - blush) + 168 * blush
B = B * (1 - blush) + 178 * blush

# Nose subtle shading & highlight (delicate, not harsh)
nose_side = (gauss(X, Z, 0.0085, 0.004, 0.0045, 0.017) + gauss(X, Z, -0.0085, 0.004, 0.0045, 0.017)) * 0.10
R -= nose_side * 55; G -= nose_side * 70; B -= nose_side * 65
nose_hi = (gauss(X, Z, 0, 0.012, 0.0028, 0.014) * 0.5 + gauss(X, Z, 0, -0.013, 0.003, 0.003) * 0.7)
R += nose_hi * 6; G += nose_hi * 8; B += nose_hi * 8

# Lips: plump petal-pink gradient with glossy inner highlight
# Mouth seam at z = -0.034, width ±0.0225
lip_env = gauss(X, Z, 0, -0.0342, 0.0215, 0.0072)
# Shape upper cupid bow & lower lip plumpness
upper_lip = np.exp(-((X / 0.0205) ** 2) - (((Z + 0.0295) / 0.0046) ** 2)) * (1 - smoothstep(-0.0005, 0.0025, np.abs(X) * 0 + (Z + 0.033)))
lower_lip = np.exp(-((X / 0.0195) ** 2) - (((Z + 0.0392) / 0.0054) ** 2))
# Use soft product envelope by superellipse distance to mouth oval
mouth_d = np.sqrt((X / 0.0202) ** 2 + ((Z + 0.0342) / np.where(Z > -0.0342, 0.0042, 0.0048)) ** 2)
lip_mask = (1 - smoothstep(0.55, 1.12, mouth_d)) * (np.abs(X) < 0.021) * 0.82
lip_r, lip_g, lip_b = 228.0, 126.0, 134.0
center_gloss = gauss(X, Z, 0, -0.0378, 0.009, 0.0020) * 0.45
R = R * (1 - lip_mask) + (lip_r * (1 - center_gloss) + 250 * center_gloss) * lip_mask
G = G * (1 - lip_mask) + (lip_g * (1 - center_gloss) + 182 * center_gloss) * lip_mask
B = B * (1 - lip_mask) + (lip_b * (1 - center_gloss) + 188 * center_gloss) * lip_mask
# Mouth seam dark line: soft curved line slightly smiling at corners
seam_z = -0.0342 + 0.0028 * (X / 0.020) ** 2
seam = np.exp(-((Z - seam_z) / 0.00065) ** 2) * np.exp(-(X / 0.019) ** 4)
R = R * (1 - seam * 0.58) + 160 * seam * 0.58
G = G * (1 - seam * 0.58) + 86 * seam * 0.58
B = B * (1 - seam * 0.58) + 98 * seam * 0.58
# Tiny lip gloss specular dots
dots = gauss(X, Z, -0.005, -0.0385, 0.0022, 0.0008) + gauss(X, Z, 0.004, -0.0382, 0.0016, 0.0007)
R += dots * 22; G += dots * 32; B += dots * 32

img = Image.fromarray(np.stack([np.clip(R, 0, 255), np.clip(G, 0, 255), np.clip(B, 0, 255)], axis=-1).astype(np.uint8))

# Overlay crisp painted details (eyeshadow, lash lines, lashes, brows, eye whites inside almond, beauty mark)
overlay = Image.new('RGBA', (S, S), (0, 0, 0, 0))
od = ImageDraw.Draw(overlay)

def px(x_local, z_local):
    return ((0.5 + x_local / 0.16) * S, (0.5 - (z_local - 0.02) / 0.24) * S)

# Soft eyeshadow gradient above each eye (lilac-peach)
shadow_arr = np.zeros((S, S, 4), dtype=np.float32)
for sx in (1, -1):
    cx = sx * 0.031
    sh = gauss(X, Z, cx + sx * 0.003, 0.041, 0.018, 0.009, rot=sx * -0.15) * 0.30 + gauss(X, Z, cx, 0.036, 0.016, 0.004, rot=sx * -0.12) * 0.32
    # exclude inside eye opening
    d_eye = ((X - cx) / 0.0146) ** 2 + ((Z - 0.031) / 0.0074) ** 2
    sh *= smoothstep(0.85, 1.25, d_eye)
    shadow_arr[:, :, 0] = 206
    shadow_arr[:, :, 1] = 146
    shadow_arr[:, :, 2] = 186
    shadow_arr[:, :, 3] = np.clip(sh * 255, 0, 255)
sh_img = Image.fromarray(shadow_arr.astype(np.uint8), 'RGBA').filter(ImageFilter.GaussianBlur(6))
img = Image.alpha_composite(img.convert('RGBA'), sh_img)

# Draw per-eye white (fallback inside socket behind lashes), lash lines, lower lashes, highlights, brows
draw = ImageDraw.Draw(img)

for sx in (1, -1):  # sx=+1 left eye (x>0), sx=-1 right eye
    cx = sx * 0.031
    cz = 0.031
    # Almond polygon points (inside opening)
    pts = []
    for k in range(65):
        t = k / 64 * 2 * math.pi
        # Almond param: x = a*cos(t), z = b*sin(t)*(0.78+0.22*cos(t))
        dx = 0.0145 * math.cos(t)
        dz = 0.0072 * math.sin(t) * (0.85 + 0.15 * math.cos(t)) + (0.0008 * math.cos(t) if sx > 0 else 0.0) * 0.0
        pts.append(px(cx + dx, cz + dz))
    # eye sclera base with upper shading (only fills eye opening area, eyeball sits in front anyway)
    pass

    # Upper lash line curve (thicker at outer corner, tapered inner)
    for i in range(28):
        t0 = math.pi * (i / 28.0)        # upper arc: 0 (outer +x local? careful) -> pi
        t1 = math.pi * ((i + 1.3) / 28.0)
        # param upper curve: angle alpha from -0.06 to pi+0.06 where x = cx + a*cos(alpha) (alpha=pi is inner for left eye sx=+1? left eye inner is x smaller -> cos alpha <0 -> alpha≈pi inner!)
        def lash_pt(a):
            lx = cx + 0.0148 * math.cos(a) * sx  # sx makes outer at a=0
            lz = cz + 0.0078 * math.sin(a) + 0.0009 * math.cos(a)
            return px(lx, lz)
        a0 = 0.05 + (math.pi - 0.1) * (i / 28.0)
        a1 = 0.05 + (math.pi - 0.1) * ((i + 1.2) / 28.0)
        p0 = lash_pt(a0); p1 = lash_pt(a1)
        w = int(4 + 9 * math.exp(-((a0 - 0.55) / 0.65) ** 2))
        draw.line([p0, p1], fill=(36, 22, 44, 255), width=w)

    # Outer wing flick
    ox, oy = lash_pt(0.12)
    ox2, oy2 = px(cx + sx * 0.0185, cz + 0.0086)
    ox3, oy3 = px(cx + sx * 0.0215, cz + 0.0110)
    draw.line([(ox2, oy2), (ox3, oy3)], fill=(36, 22, 44, 255), width=5)

    # Helper draw quadratic bezier stroke on separate overlay for softness
    def qbez(p0, p1, p2, steps=14):
        pts = []
        for k in range(steps + 1):
            t = k / steps
            x = (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t ** 2 * p2[0]
            y = (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t ** 2 * p2[1]
            pts.append((x, y))
        return pts

    lash_layer = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    ld = ImageDraw.Draw(lash_layer)
    for k in range(11):
        a = 0.22 + (math.pi * 0.56 - 0.22) * (k / 10.0)
        bx = cx + 0.0148 * math.cos(a) * sx
        bz = cz + 0.0078 * math.sin(a) + 0.0009 * math.cos(a)
        length = 0.0052 * (0.55 + 0.65 * (1 - (k / 10.0))) * (0.9 + 0.2 * math.sin(k * 3.1))
        p0 = px(bx, bz)
        # arc upward and outward with inward curl at tip
        ex = bx + sx * length * (0.25 + 0.75 * math.cos(a) * 0.6)
        ez = bz + length * 0.9
        midx = bx + (ex - bx) * 0.65 - sx * length * 0.18
        midz = bz + (ez - bz) * 0.35
        p1 = px(midx, midz); p2 = px(ex, ez)
        pts = qbez(p0, p1, p2)
        for j in range(len(pts) - 1):
            w = max(1, int(round(4 * (1 - j / len(pts)) ** 1.4)))
            ld.line([pts[j], pts[j + 1]], fill=(34, 20, 42, 235), width=w)
    for k in range(6):
        a = math.pi * (1.22 + 0.56 * (k / 5.0))
        bx = cx + 0.0142 * math.cos(a) * sx
        bz = cz + 0.0073 * math.sin(a)
        p0 = px(bx, bz); p2 = px(bx + sx * 0.0014, bz - 0.0019); p1 = px(bx + sx * 0.0004, bz - 0.0008)
        ld.line(qbez(p0, p1, p2), fill=(95, 58, 86, 150), width=2)

    # Feathered natural brow with ~240 fine curved hairs
    brow_layer = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    bd = ImageDraw.Draw(brow_layer)
    rngb = random.Random(100 + int(sx))
    for h_i in range(260):
        t = h_i / 259.0
        # inner brow x = sx*0.013, outer tail x = sx*0.048
        base_x = sx * (0.013 + 0.035 * t)
        arch_z = 0.051 + 0.0065 * math.sin(math.pi * (t ** 0.85)) - 0.0045 * (t ** 2.5)
        thick = 0.0046 * ((1 - t) ** 0.55) + 0.0005
        for sub in range(1):
            bz0 = arch_z + rngb.uniform(-thick * 0.5, thick * 0.5)
            dxh = sx * (0.0026 + 0.0022 * t)
            dzh = (0.0018 - 0.0028 * t) + rngb.uniform(-0.0005, 0.0005)
            alpha = int(95 * (1 - 0.45 * t) * (1 - abs(bz0 - arch_z) / (thick * 1.8)))
            p0 = px(base_x, bz0)
            p1 = px(base_x + dxh * 0.5, bz0 + dzh * 0.85)
            p2 = px(base_x + dxh, bz0 + dzh)
            bd.line(qbez(p0, p1, p2, 8), fill=(104, 88, 128, max(25, min(175, int(alpha*1.25)))), width=2)
    brow_layer = brow_layer.filter(ImageFilter.GaussianBlur(1.1))
    lash_layer = lash_layer.filter(ImageFilter.GaussianBlur(0.6))
    img = Image.alpha_composite(img.convert('RGBA'), lash_layer)
    img = Image.alpha_composite(img.convert('RGBA'), brow_layer)
    draw = ImageDraw.Draw(img)

# Subtle nostril shadows (very soft, cute)
for sxn in (1, -1):
    nx, ny = px(sxn * 0.0072, -0.0165)
    draw.ellipse([nx - 3.0, ny - 2.0, nx + 3.0, ny + 2.0], fill=(172, 116, 116, 105))
    draw.ellipse([nx - 2.0, ny - 1.2, nx + 2.0, ny + 1.2], fill=(142, 86, 90, 120))

# Beauty mark under left eye (x_local = +0.042, z_local = 0.011)
mx, my = px(0.043, 0.011)
draw.ellipse([mx - 3.5, my - 3.5, mx + 3.5, my + 3.5], fill=(96, 62, 72, 215))
draw.ellipse([mx - 2.0, my - 2.0, mx + 2.0, my + 2.0], fill=(72, 44, 55, 235))

# Soft blush sparkles (tiny pale pink shimmer dots under eyes)
for sx in (1, -1):
    for dx, dz in [(0.002, -0.008), (0.008, -0.010), (-0.003, -0.007)]:
        hx, hy = px(sx * (0.031 + dx), 0.014 + dz)
        draw.ellipse([hx - 2, hy - 2, hx + 2, hy + 2], fill=(255, 232, 240, 150))

# Fill outer texture border with skin color to prevent mipmap bleeding (back of head band)
arr = np.array(img.convert('RGB'))
# Dilate skin color to edges via simple fill outer 150px with neutral skin
Image.fromarray(arr).save(os.path.join(OUT, 'face_tex.png'))
print('face_tex.png saved', arr.shape)

# ------------------------------------------------------------------
# 2. IRIS TEXTURES (1024x1024) - UV sphere mapped so front pole (+Z Three.js / -Y Blender local)
# For Three.js SphereGeometry, front pole mapping depends on rotation. Simpler: build custom eyeball UV sphere in Blender
# with UV where u=0.5, v=0.5 corresponds to eyeball center direction (looking -Y in Blender local), and radial distance on UV
# corresponds to angle from front axis. Then iris texture is a simple concentric radial image!
# ------------------------------------------------------------------
def paint_iris(fname, outer_col, mid_col, inner_col, ring_col, accent_rgb):
    N = 1024
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
    dx = (xx - N / 2) / (N / 2)
    dy = -(yy - N / 2) / (N / 2)
    r = np.sqrt(dx * dx + dy * dy)  # r=1 maps to ~70 degrees from front axis
    ang = np.arctan2(dy, dx)
    # radial ray fibers deterministic hash
    fibers = (np.sin(ang * 180 + np.sin(ang * 7) * 3) * 0.5 + 0.5) * 0.5 + (np.sin(ang * 77 + r * 9) * 0.5 + 0.5) * 0.5
    # Iris occupies r from pupil 0.30 to outer 0.62 (corresponding to angle ~22 deg)
    iris_t = np.clip((r - 0.26) / (0.62 - 0.26), 0, 1)
    col = np.zeros((N, N, 3), dtype=np.float32)
    # sclera base warm white with soft ambient shadow on top
    sclera_top_shadow = np.clip((dy - 0.35) * 0.35, 0, 0.25)
    for c, val in enumerate((250, 246, 252)):
        col[:, :, c] = val - sclera_top_shadow * (25 if c > 0 else 12)
    # inner bright glow around pupil
    inner_glow = np.exp(-((r - 0.34) / 0.10) ** 2)
    outer_mix = np.clip((r - 0.30) / 0.32, 0, 1)
    mid_c = np.array(mid_col, dtype=np.float32)
    in_c = np.array(inner_col, dtype=np.float32)
    out_c = np.array(outer_col, dtype=np.float32)
    iris_rgb = in_c[None, None, :] * (1 - outer_mix[:, :, None]) + out_c[None, None, :] * outer_mix[:, :, None]
    # brighten lower half crescent (iris light refraction effect)
    lower_crescent = np.exp(-((dy + 0.22) / 0.16) ** 2) * np.exp(-((dx) / 0.26) ** 2) * 0.45
    iris_rgb += lower_crescent[:, :, None] * np.array([90, 100, 120], dtype=np.float32)
    # fibers dark/light streaks
    iris_rgb *= (0.80 + 0.32 * fibers[:, :, None])
    # subtle radial sparkle needles (fine angular variation)
    needles = np.maximum(0, np.sin(ang * 26 + 1.2)) ** 14 * np.exp(-((r - 0.45) / 0.14) ** 2) * 0.45
    iris_rgb += needles[:, :, None] * np.array(accent_rgb, dtype=np.float32)

    # outer limbal dark ring
    limbal = smoothstep(0.52, 0.61, r) * (1 - smoothstep(0.62, 0.66, r))
    iris_mask = 1 - smoothstep(0.62, 0.64, r)
    # pupil
    pupil = 1 - smoothstep(0.195, 0.225, r)
    iris_rgb = iris_rgb * (1 - pupil[:, :, None]) + np.array([16, 12, 30], dtype=np.float32) * pupil[:, :, None]
    iris_rgb = iris_rgb * (1 - limbal[:, :, None] * 0.85) + np.array(ring_col, dtype=np.float32) * (limbal[:, :, None] * 0.85)
    # inner collarette ring detail
    coll = np.exp(-((r - 0.29) / 0.012) ** 2) * 0.35
    iris_rgb += coll[:, :, None] * np.array([40, 35, 50], dtype=np.float32)

    out_rgb = col * (1 - iris_mask[:, :, None]) + iris_rgb * iris_mask[:, :, None]

    im = Image.fromarray(np.clip(out_rgb, 0, 255).astype(np.uint8), 'RGB').convert('RGBA')
    # draw soft organic light streaks with PIL for delicate iris shimmer
    streak_layer = Image.new('RGBA', (N, N), (0, 0, 0, 0))
    dn = ImageDraw.Draw(streak_layer)
    import random as _r
    rng = _r.Random(19)
    for k in range(36):
        a = k * (2 * math.pi / 36) + rng.uniform(-0.03, 0.03)
        r0, r1 = N * rng.uniform(0.105, 0.14), N * rng.uniform(0.20, 0.285)
        sx0, sy0 = N / 2 + math.cos(a) * r0, N / 2 + math.sin(a) * r0
        sx1, sy1 = N / 2 + math.cos(a + 0.03) * r1, N / 2 + math.sin(a + 0.03) * r1
        dn.line([(sx0, sy0), (sx1, sy1)], fill=(255, 255, 255, int(rng.uniform(25, 70))), width=int(rng.uniform(3, 6)))
    streak_layer = streak_layer.filter(ImageFilter.GaussianBlur(2.2))
    im = Image.alpha_composite(im, streak_layer)
    # Draw crisp star catchlights & highlight circles on overlay
    d2 = ImageDraw.Draw(im)
    c = N / 2
    # big highlight upper-left
    d2.ellipse([c - N * 0.20, c - N * 0.30, c - N * 0.20 + N * 0.13, c - N * 0.30 + N * 0.13], fill=(255, 255, 255, 248))
    # small lower-right secondary highlight
    d2.ellipse([c + N * 0.13, c + N * 0.12, c + N * 0.13 + N * 0.065, c + N * 0.12 + N * 0.065], fill=(255, 255, 255, 235))
    # star cross glint
    sx, sy = c - N * 0.135, c - N * 0.235
    pts = []
    for k in range(16):
        a = k * math.pi / 8
        rr = N * 0.075 if k % 2 == 0 else N * 0.016
        pts.append((sx + math.cos(a) * rr, sy + math.sin(a) * rr * (1 if k % 4 != 0 else 1.0)))
    d2.polygon(pts, fill=(255, 255, 255, 255))
    # tiny star dust glints inside iris
    for gx, gy, gs in [(0.08, -0.10, 0.012), (-0.06, 0.18, 0.014), (0.16, 0.03, 0.010)]:
        cx2, cy2 = c + gx * N, c + gy * N
        d2.ellipse([cx2 - gs * N, cy2 - gs * N, cx2 + gs * N, cy2 + gs * N], fill=(255, 255, 255, 225))
    im.convert('RGB').save(os.path.join(OUT, fname), quality=100)
    print(fname, 'saved')

paint_iris('iris_L.png', (20, 82, 175), (34, 142, 230), (128, 212, 255), (12, 34, 88), (255, 218, 120))
paint_iris('iris_R.png', (76, 28, 162), (132, 62, 228), (206, 146, 255), (36, 12, 82), (255, 192, 245))

# ------------------------------------------------------------------
# 3. BODICE & SKIRT EMBROIDERY TEXTURES (1024x1024)
# ------------------------------------------------------------------
def make_bodice():
    N = 1024
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
    uu = xx / N; vv = yy / N
    weave = (np.sin(xx * 1.7) * 0.5 + 0.5) * 0.03 + (np.sin(yy * 1.7) * 0.5 + 0.5) * 0.03
    R = 249 - weave * 255 - vv * 4
    G = 246 - weave * 255 - vv * 5
    B = 252 - weave * 255 - vv * 3
    im = Image.fromarray(np.stack([R, G, B], -1).astype(np.uint8)).convert('RGBA')
    d = ImageDraw.Draw(im)
    # symmetrical silver floral/star damask pattern on bodice UV
    for row in range(6):
        for col in range(8):
            cx = (col + 0.5 + (0.5 if row % 2 else 0)) * (N / 8)
            cy = (row + 0.5) * (N / 6)
            cx %= N
            col_s = (182, 176, 212, 150)
            r = 18
            # 6-point small star motif + tiny dots
            pts = []
            for k in range(12):
                a = k * math.pi / 6 - math.pi / 2
                rr = r if k % 2 == 0 else r * 0.38
                pts.append((cx + math.cos(a) * rr, cy + math.sin(a) * rr))
            d.line(pts + [pts[0]], fill=col_s, width=2)
            d.ellipse([cx - 3, cy - 3, cx + 3, cy + 3], fill=(218, 196, 130, 200))
            # tiny diamond around
            for a in (0, math.pi / 2, math.pi, 3 * math.pi / 2):
                dx, dy = math.cos(a) * 34, math.sin(a) * 34
                d.polygon([(cx + dx, cy + dy - 5), (cx + dx + 5, cy + dy), (cx + dx, cy + dy + 5), (cx + dx - 5, cy + dy)], outline=(190, 184, 220, 110))
    im.convert('RGB').save(os.path.join(OUT, 'bodice_tex.png'))
    print('bodice_tex saved')

def make_skirt():
    N = 1024
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
    vv = yy / N
    # Gradient from icy pearl at top (v small) to mist violet-blue at hem
    top_c = np.array([243, 239, 252], dtype=np.float32)
    bot_c = np.array([174, 166, 226], dtype=np.float32)
    t = (yy / N).astype(np.float32)
    arr = top_c[None, None, :] * (1 - t[:, :, None]) + bot_c[None, None, :] * t[:, :, None]
    weave = (np.sin(xx * 2.3) + np.cos(yy * 2.3)) * 1.5
    arr += weave[:, :, None]
    im = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).convert('RGBA')
    d = ImageDraw.Draw(im)
    rng = random.Random(42)
    # tiny 4-point stars and dust sparkles scattered denser toward hem
    for k in range(520):
        cx = rng.uniform(0, N)
        cy = rng.uniform(0, N)
        prob = 0.25 + 0.75 * (cy / N)
        if rng.random() > prob: continue
        r = rng.uniform(2.5, 7.5) * (0.6 + 0.6 * (cy / N))
        pts = [(cx, cy - r), (cx + r * 0.22, cy - r * 0.22), (cx + r, cy), (cx + r * 0.22, cy + r * 0.22),
               (cx, cy + r), (cx - r * 0.22, cy + r * 0.22), (cx - r, cy), (cx - r * 0.22, cy - r * 0.22)]
        alpha = int(rng.uniform(140, 245))
        d.polygon(pts, fill=(255, 252, 255, alpha))
        if rng.random() < 0.25:
            d.ellipse([cx - 1.5, cy - 1.5, cx + 1.5, cy + 1.5], fill=(255, 226, 150, 220))
    # faint constellation lines linking random close stars
    stars = [(rng.uniform(0, N), rng.uniform(0, N)) for _ in range(90)]
    for i, (x1, y1) in enumerate(stars):
        for j in range(i + 1, len(stars)):
            x2, y2 = stars[j]
            dist = math.hypot(x1 - x2, y1 - y2)
            if dist < 95:
                d.line([(x1, y1), (x2, y2)], fill=(225, 222, 255, 42), width=1)
    im.convert('RGB').save(os.path.join(OUT, 'skirt_tex.png'))
    print('skirt_tex saved')

make_bodice()
make_skirt()
