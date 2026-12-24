"""Generate clean v3e face skin/makeup/lip texture from verified master close-up.
Run with system Python (numpy + PIL). Does NOT overwrite procedural irises.
Outputs:
  D:/PRISM-World-Lab/runtime/model-textures-v2/face_tex.png
  D:/PRISM-World-Lab/runtime/model-textures-v2/face_uv_constants.json
"""
import json
import math
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SRC = r'D:\PRISM-World-Lab\library\concept-work\doubao-char-face-ref\final\r01-master-char-face-ref.png'
OUT_DIR = r'D:\PRISM-World-Lab\runtime\model-textures-v2'
os.makedirs(OUT_DIR, exist_ok=True)

# Verified master landmarks (from 20px gridded pixel profile)
EYE_ICE = np.array([526.0, 749.5])     # image-left pupil = character RIGHT eye (ice blue)
EYE_VIO = np.array([796.5, 720.5])     # image-right pupil = character LEFT eye (violet)

# 3D constants (must match hr_face.py)
EYE_X_3D = 0.030
EYE_Z_3D = 0.028
HALF_W_3D = 0.0137
MOUTH_Z_3D = -0.014
MOUTH_HW_3D = 0.0150
MOLE_X_3D = 0.0445
MOLE_Z_3D = 0.0175
UV_X_SPAN = 0.16
UV_Z_OFFSET = 0.02
UV_Z_SPAN = 0.24

mid = (EYE_ICE + EYE_VIO) * 0.5
angle_deg = math.degrees(math.atan2(EYE_VIO[1] - EYE_ICE[1], EYE_VIO[0] - EYE_ICE[0]))
im = Image.open(SRC).convert('RGB')
im_rot = im.rotate(angle_deg, resample=Image.BICUBIC, center=(float(mid[0]), float(mid[1])))

# Numeric forward affine of PIL rotate via marker dots
markers = [(float(mid[0]), float(mid[1])), (float(mid[0] + 120.0), float(mid[1])), (float(mid[0]), float(mid[1] + 120.0))]
tm = Image.new('RGB', im.size, (0, 0, 0))
td = ImageDraw.Draw(tm)
cols = [(255, 0, 0), (0, 255, 0), (0, 0, 255)]
for p, c in zip(markers, cols):
    td.ellipse((p[0] - 4, p[1] - 4, p[0] + 4, p[1] + 4), fill=c)
tr = np.array(tm.rotate(angle_deg, resample=Image.NEAREST, center=(float(mid[0]), float(mid[1]))))
dst = []
for c in cols:
    ys, xs = np.where((tr[:, :, 0] == c[0]) & (tr[:, :, 1] == c[1]) & (tr[:, :, 2] == c[2]))
    dst.append([xs.mean(), ys.mean()])
src_m = np.array([[p[0], p[1], 1.0] for p in markers])
A = np.linalg.lstsq(src_m, np.array(dst), rcond=None)[0].T

def map_pt(p):
    return A @ np.array([p[0], p[1], 1.0])

p_ice = map_pt(EYE_ICE)
p_vio = map_pt(EYE_VIO)
eye_y_src = (p_ice[1] + p_vio[1]) * 0.5
eye_x_mid = (p_ice[0] + p_vio[0]) * 0.5
eye_span_px = math.hypot(p_vio[0] - p_ice[0], p_vio[1] - p_ice[1])
assert abs(p_ice[1] - p_vio[1]) < 0.5, f'Rotation not level: {p_ice} vs {p_vio}'

S = 2048
yy, xx = np.mgrid[0:S, 0:S]
u = (xx + 0.5) / S
v_bl = 1.0 - (yy + 0.5) / S
x_l = (u - 0.5) * UV_X_SPAN
z_l = (v_bl - 0.5) * UV_Z_SPAN + UV_Z_OFFSET

# Piecewise z anchor map from 3D local z -> source rotated y (for clean cheek sampling)
EYE_Z_SRC = eye_y_src
m_per_px = (2 * EYE_X_3D) / eye_span_px
z_src_anchors = np.array([-0.075, -0.042, MOUTH_Z_3D, -0.002, EYE_Z_3D, 0.065])
y_src_anchors = np.array([
    EYE_Z_SRC + 330.0,
    EYE_Z_SRC + 298.0,
    EYE_Z_SRC + 190.0,
    EYE_Z_SRC + 134.0,
    EYE_Z_SRC,
    EYE_Z_SRC - 270.0,
])

src_x = eye_x_mid + (x_l / EYE_X_3D) * (eye_span_px * 0.5)
src_y = np.interp(z_l, z_src_anchors, y_src_anchors)
rot_arr = np.array(im_rot).astype(float)
sx = np.clip(src_x, 0, im_rot.width - 1.001)
sy = np.clip(src_y, 0, im_rot.height - 1.001)
x0 = np.floor(sx).astype(int)
y0 = np.floor(sy).astype(int)
fx = (sx - x0)[:, :, None]
fy = (sy - y0)[:, :, None]
sampled = (
    rot_arr[y0, x0] * (1 - fx) * (1 - fy)
    + rot_arr[y0, x0 + 1] * fx * (1 - fy)
    + rot_arr[y0 + 1, x0] * (1 - fx) * fy
    + rot_arr[y0 + 1, x0 + 1] * fx * fy
)

def smoothstep(a, b, arr):
    t = np.clip((arr - a) / (b - a + 1e-9), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)

# Clean skin target (master peach ivory #F3D8CC slightly brightened for subsurface)
skin_rgb = np.array([243.0, 217.0, 206.0])
clean_skin = np.broadcast_to(skin_rgb.reshape(1, 1, 3), sampled.shape).copy()

# Sample clean cheek tint from source (outer cheek below eye where only skin+blush exist) for natural warmth
cheek_patch = []
for (ox, oz) in [(-0.027, 0.002), (0.027, 0.002), (-0.024, -0.008), (0.024, -0.008)]:
    su = ox / m_per_px + eye_x_mid
    # approximate source y for oz below eye
    sy_c = EYE_Z_SRC + ((EYE_Z_3D - oz) / m_per_px)
    ix, iy = int(su), int(sy_c)
    cheek_patch.append(rot_arr[iy - 8:iy + 8, ix - 8:ix + 8].reshape(-1, 3).mean(axis=0))
cheek_col = np.mean(cheek_patch, axis=0)
skin_base = clean_skin * 0.65 + cheek_col.reshape(1, 1, 3) * 0.35
# Keep brightness controlled so face isn't grey/muddy
skin_base = skin_base * (skin_rgb / np.maximum(1.0, skin_base.mean(axis=2, keepdims=True))) * 0.72 + skin_base * 0.28

# Pure smooth clean base everywhere (no hair strands, no baked teeth, no hard bands)
out = skin_base.copy()

# Soft cheek blush + nose tip tint + ear-side warmth (all Gaussian, zero hard seams)
blush_target = np.array([243.0, 166.0, 168.0]).reshape(1, 1, 3)
blush_w = np.zeros((S, S), dtype=float)
for side in (1.0, -1.0):
    blush_w += np.exp(-(((x_l - side * 0.030) / 0.0130) ** 2 + ((z_l - 0.004) / 0.0100) ** 2)) * 0.44
blush_w += np.exp(-((x_l / 0.0048) ** 2 + ((z_l + 0.0022) / 0.0038) ** 2)) * 0.09
out = out * (1.0 - blush_w[:, :, None]) + blush_target * blush_w[:, :, None]

# Nose soft side shadow and bridge highlight (very subtle)
nose_sh = np.zeros((S, S), dtype=float)
for side in (1.0, -1.0):
    nose_sh += np.exp(-(((abs(x_l) - 0.0058) / 0.0032) ** 2 + ((z_l - 0.000) / 0.0090) ** 2)) * 0.105
nose_sh += np.exp(-((x_l / 0.0070) ** 2 + ((z_l + 0.0044) / 0.0025) ** 2)) * 0.12
out = out * (1.0 - nose_sh[:, :, None]) + (out * 0.84) * nose_sh[:, :, None]
bridge_hi = np.exp(-((x_l / 0.0026) ** 2 + ((z_l - 0.008) / 0.009) ** 2)) * 0.06
out = out + (255.0 - out) * bridge_hi[:, :, None]

# Completely clean eye sockets: replace entire eye zone with smooth clean skin + blush (no baked lashes/lines/iris)
fissure_fill_mask = np.zeros((S, S), dtype=float)
eyeshadow = np.zeros((S, S), dtype=float)
for side in (1.0, -1.0):
    dx_e = x_l - side * EYE_X_3D
    dz_e = z_l - EYE_Z_3D
    s_e = dx_e / HALF_W_3D
    can = np.clip(1.0 - np.clip(s_e, -1.0, 1.0) ** 2, 0.0, 1.0)
    dz_up_f = (0.0069 + 0.0009 * s_e) * (can ** 0.78)
    dz_low_f = -0.0058 * (can ** 0.85)
    # Smooth zone mask covers all master eye paint around eye
    r_zone = np.sqrt((dx_e / (HALF_W_3D * 1.72)) ** 2 + (dz_e / 0.0165) ** 2)
    w_zone = 1.0 - smoothstep(0.80, 1.15, r_zone)
    out = out * (1.0 - w_zone[:, :, None]) + (skin_base * (1.0 - blush_w[:, :, None]) + blush_target * blush_w[:, :, None]) * w_zone[:, :, None]

    # Soft peach-mauve eyeshadow gradient above upper lid (no hard arc lines)
    ey_w = np.exp(-((dz_e - dz_up_f - 0.0030) / 0.0038) ** 2) * np.exp(-(s_e / 1.12) ** 4)
    wing = np.clip(side * s_e - 0.35, 0.0, 1.2) * np.exp(-((dz_e - dz_up_f - 0.0020) / 0.0045) ** 2)
    ey_alpha = np.clip(ey_w * 0.26 + wing * 0.10, 0.0, 0.30)
    ey_col = np.array([210.0, 134.0, 150.0]).reshape(1, 1, 3)
    out = out * (1.0 - ey_alpha[:, :, None]) + ey_col * ey_alpha[:, :, None]

    # Inner canthus rosy warmth
    in_s = -side * s_e  # positive toward nose
    ic_w = np.exp(-((in_s - 1.05) / 0.26) ** 2 - ((dz_e - 0.0005) / 0.0028) ** 2) * 0.24
    out = out * (1.0 - ic_w[:, :, None]) + np.array([234.0, 156.0, 162.0]).reshape(1, 1, 3) * ic_w[:, :, None]

    # Soft pearly aegyo-sal under lower lid (brightening, no dark dots)
    ag_w = np.exp(-((dz_e - dz_low_f + 0.0022) / 0.0017) ** 2) * np.exp(-(s_e / 0.72) ** 4) * 0.45
    out = out + (255.0 - out) * ag_w[:, :, None] * np.array([0.9, 0.82, 0.88]).reshape(1, 1, 3)

    # Strict interior hole fill (only inside inner lid opening, never visible outside lid ring)
    inside = (np.abs(s_e) < 0.86) & (dz_e < dz_up_f - 0.0003) & (dz_e > dz_low_f + 0.0003)
    fissure_fill_mask = np.maximum(fissure_fill_mask, inside.astype(float))

fm_img = Image.fromarray((fissure_fill_mask * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2))
fm = (np.array(fm_img).astype(float) / 255.0)[:, :, None]
hole_col = np.array([224.0, 196.0, 200.0]).reshape(1, 1, 3)
out = out * (1.0 - fm * 0.85) + hole_col * (fm * 0.85)

# Procedural lips (Cupid's bow + rose gradient + glossy lower lip highlight + crisp seam matching 3D ring)
xx_c = np.clip(x_l / MOUTH_HW_3D, -1.0, 1.0)
can_m = np.clip(1.0 - (x_l / MOUTH_HW_3D) ** 2, 0.0, 1.0)
seam_z_arr = MOUTH_Z_3D + 0.0009 * (x_l / MOUTH_HW_3D) ** 2
up_h = 0.0048 * (can_m ** 0.65) + 0.00065 * np.exp(-((np.abs(x_l) - 0.0042) / 0.0024) ** 2) * can_m - 0.00028 * np.exp(-(x_l / 0.0016) ** 2)
low_h = 0.0055 * (can_m ** 0.72)

# Upper lip vertical fraction t_up in [0,1] from seam to upper edge
t_up = np.where(x_l ** 2 < MOUTH_HW_3D ** 2, (z_l - seam_z_arr) / np.maximum(1e-5, up_h), 99.0)
t_low = np.where(x_l ** 2 < MOUTH_HW_3D ** 2, (seam_z_arr - z_l) / np.maximum(1e-5, low_h), 99.0)
edge_up = smoothstep(0.82, 1.02, t_up)
edge_low = smoothstep(0.84, 1.04, t_low)
in_mouth_x = smoothstep(MOUTH_HW_3D * 1.08, MOUTH_HW_3D * 0.95, np.abs(x_l))

up_w = ((t_up >= 0) & (t_up <= 1.0)).astype(float) * (1.0 - edge_up * 0.95) * in_mouth_x
low_w = ((t_low >= 0) & (t_low <= 1.0)).astype(float) * (1.0 - edge_low * 0.95) * in_mouth_x

up_top_col = np.array([236.0, 150.0, 156.0]).reshape(1, 1, 3)
up_seam_col = np.array([216.0, 102.0, 116.0]).reshape(1, 1, 3)
up_col = up_seam_col * (1.0 - np.clip(t_up, 0, 1)[:, :, None]) + up_top_col * np.clip(t_up, 0, 1)[:, :, None]

low_mid_col = np.array([247.0, 136.0, 146.0]).reshape(1, 1, 3)
low_edge_col = np.array([238.0, 162.0, 166.0]).reshape(1, 1, 3)
low_col = low_mid_col * (1.0 - (np.clip(t_low, 0, 1) ** 1.6)[:, :, None]) + low_edge_col * (np.clip(t_low, 0, 1) ** 1.6)[:, :, None]

out = out * (1.0 - up_w[:, :, None] * 0.94) + up_col * (up_w[:, :, None] * 0.94)
out = out * (1.0 - low_w[:, :, None] * 0.95) + low_col * (low_w[:, :, None] * 0.95)

# Corner depth softening
corner_w = np.exp(-(((np.abs(x_l) - MOUTH_HW_3D * 0.92) / 0.0024) ** 2 + ((z_l - seam_z_arr) / 0.0016) ** 2)) * 0.28
out = out * (1.0 - corner_w[:, :, None]) + np.array([176.0, 84.0, 98.0]).reshape(1, 1, 3) * corner_w[:, :, None]

# Soft glossy lip highlights on lower lip (delicate, blurred, no hard white line)
gloss = np.exp(-(((x_l - 0.0012) / 0.0048) ** 2 + ((z_l - (seam_z_arr - 0.0026)) / 0.0010) ** 2)) * 0.42
gloss += np.exp(-(((x_l + 0.0048) / 0.0016) ** 2 + ((z_l - (seam_z_arr - 0.0024)) / 0.0008) ** 2)) * 0.30
out = out + (255.0 - out) * np.clip(gloss, 0, 0.6)[:, :, None]

# Convert to PIL for seam line, eyebrows, and mole overlays
out_im = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))
out_im = out_im.filter(ImageFilter.GaussianBlur(0.75))

def local_to_px(xl, zl):
    uu = 0.5 + xl / UV_X_SPAN
    vv = 0.5 + (zl - UV_Z_OFFSET) / UV_Z_SPAN
    return (uu * S, (1.0 - vv) * S)

# Crisp soft lip seam curve matching 3D seam_z(x)
seam_layer = Image.new('RGBA', (S, S), (0, 0, 0, 0))
sd = ImageDraw.Draw(seam_layer)
seam_pts = []
for i in range(81):
    xl = -MOUTH_HW_3D + 2 * MOUTH_HW_3D * (i / 80.0)
    zl = MOUTH_Z_3D + 0.0009 * (xl / MOUTH_HW_3D) ** 2
    seam_pts.append(local_to_px(xl, zl))
# Draw segments with alpha taper toward corners
for i in range(len(seam_pts) - 1):
    tt = abs((i / (len(seam_pts) - 1)) * 2 - 1)
    a = int(225 * (1.0 - 0.52 * tt ** 2))
    sd.line([seam_pts[i], seam_pts[i + 1]], fill=(146, 56, 74, a), width=4)
seam_layer = seam_layer.filter(ImageFilter.GaussianBlur(1.15))
out_im = Image.alpha_composite(out_im.convert('RGBA'), seam_layer).convert('RGB')

# Soft symmetric eyebrows (gentle arch, airy tapered tails)
brow_layer = Image.new('RGBA', (S, S), (0, 0, 0, 0))
bd = ImageDraw.Draw(brow_layer)
for side in (1.0, -1.0):
    for i in range(64):
        tt = i / 63.0
        xa = 0.0125 + tt * 0.0315
        zb = 0.0412 + 0.0046 * math.sin(tt * math.pi * 0.86) - 0.0016 * tt
        xl = side * xa
        px, py = local_to_px(xl, zb)
        thick_mm = 2.9 * (0.72 + 0.28 * math.sin(tt * math.pi)) * (1.0 - 0.55 * max(0.0, tt - 0.65) / 0.35)
        thick_px = max(2.0, thick_mm * (S / UV_Z_SPAN) * 0.001)
        alpha = int(162 * (0.75 + 0.25 * math.sin(tt * math.pi)) * (1.0 - 0.30 * tt))
        dx_s = side * 3.2
        bd.line([(px - dx_s, py + thick_px * 0.32), (px + dx_s, py - thick_px * 0.32)], fill=(106, 80, 94, alpha), width=max(2, int(thick_px)))
brow_layer = brow_layer.filter(ImageFilter.GaussianBlur(2.0))
out_im = Image.alpha_composite(out_im.convert('RGBA'), brow_layer).convert('RGB')

# Tear mole below character's LEFT eye (+X)
mole_layer = Image.new('RGBA', (S, S), (0, 0, 0, 0))
md = ImageDraw.Draw(mole_layer)
mx, my = local_to_px(MOLE_X_3D, MOLE_Z_3D)
mr = 4.6  # ~1.08 mm diameter
md.ellipse((mx - mr, my - mr, mx + mr, my + mr), fill=(76, 50, 60, 225))
mole_layer = mole_layer.filter(ImageFilter.GaussianBlur(0.85))
out_im = Image.alpha_composite(out_im.convert('RGBA'), mole_layer).convert('RGB')

out_im.save(os.path.join(OUT_DIR, 'face_tex.png'))

consts = {
    'EYE_X': EYE_X_3D, 'EYE_Z': EYE_Z_3D, 'HALF_W': HALF_W_3D,
    'MOUTH_Z': MOUTH_Z_3D, 'MOUTH_HW': MOUTH_HW_3D,
    'MOLE_X': MOLE_X_3D, 'MOLE_Z': MOLE_Z_3D,
    'UV_X_SPAN': UV_X_SPAN, 'UV_Z_OFFSET': UV_Z_OFFSET, 'UV_Z_SPAN': UV_Z_SPAN,
}
with open(os.path.join(OUT_DIR, 'face_uv_constants.json'), 'w', encoding='utf-8') as f:
    json.dump(consts, f, indent=2, ensure_ascii=False)

# Preview sheet: face UV texture + note (irises generated separately by hr_iris_tex.py)
prev = Image.new('RGB', (1024, 1024), (235, 230, 238))
prev.paste(out_im.resize((1024, 1024)), (0, 0))
prev.save(r'D:\PRISM-World-Lab\docs\prompt-learning\face-texture-v3e-preview.jpg', quality=92)
print('Saved v3e clean face texture and constants; angle=', round(angle_deg, 3), 'p_ice=', p_ice.round(2).tolist(), 'p_vio=', p_vio.round(2).tolist())
