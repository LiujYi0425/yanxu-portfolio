def skin_y_local(x, zl):
    rx, ryf, ryb = cg.interp_profile(HEAD_PROFILE, zl)
    ratio = min(0.9995, abs(x) / max(1e-5, rx))
    ct_flat = max(0.0, 1.0 - ratio ** 5) ** (1.0 / 5.0)
    ct_ell = max(0.0, 1.0 - ratio ** 2) ** 0.5
    w_side = smoothstep(0.80, 1.0, ratio)
    ct = ct_flat * (1.0 - w_side) + ct_ell * w_side
    y0 = -ryf * ct
    fw = smoothstep(0.88, 0.62, ratio)
    return y0 + sculpt_dy(x, zl, fw)


"""PRISM heroine v3e head & hair module — unified FACS mesh + real oral cavity + surface hair.
Coordinate frame: Blender Z-up, faces -Y, character own left is +X.
HP = (0, -0.010, 1.505). UV: u = 0.5 + x_local/0.16, v_bl = 0.5 + (z_local - 0.02)/0.24.
Key architecture:
- ONE mesh 'Head' containing skin shell, eyelid collars, lip collar, lash lines, lashes, oral bowl, teeth, tongue.
  All 5 material slots share identical 19 FACS shape keys -> Three.js single morph driver animates all parts in sync.
- Head shell faces are cut at OUTER collar boundaries; lid/lip collars meet head skin at u=1 with identical UV and skin_delta.
- Teeth sit ~8mm behind closed lips; upper teeth bottom sits above neutral seam slit. Oral cavity is an open inward-facing bowl.
- Lashes are parameterized on lid margin (theta, u_att) and morph analytically with blink/wide/squint, with eyeball hull guard.
"""
import math
import bpy
from mathutils import Vector
import char_geom as cg

HP = Vector((0.0, -0.010, 1.505))
TEX_DIR = 'D:/PRISM-World-Lab/runtime/model-textures-v2'
BUILD_STAMP = 'hr-face-v3e12-verified-ring'

EYE_X = 0.030
EYE_Z = 0.028
HALF_W = 0.0137
R_EYE = 0.0125
R_LID = 0.01332
PHI_IRIS = 0.71

MOUTH_Z = -0.014
MOUTH_HW = 0.0150
MOLE_X = 0.0445
MOLE_Z = 0.0175

UV_X_SPAN = 0.16
UV_Z_OFFSET = 0.02
UV_Z_SPAN = 0.24
P_EXP = 0.86

MAT_SKIN = 0
MAT_LASH = 1
MAT_CAVITY = 2
MAT_TEETH = 3
MAT_TONGUE = 4

HEAD_PROFILE = [
    (-0.0420, (0.0042, 0.0080, 0.0105)),
    (-0.0390, (0.0148, 0.0188, 0.0235)),
    (-0.0330, (0.0255, 0.0290, 0.0350)),
    (-0.0240, (0.0350, 0.0385, 0.0465)),
    (-0.0140, (0.0428, 0.0482, 0.0570)),
    (-0.0020, (0.0488, 0.0572, 0.0675)),
    (0.0120,  (0.0518, 0.0632, 0.0755)),
    (0.0280,  (0.0525, 0.0675, 0.0815)),
    (0.0480,  (0.0522, 0.0690, 0.0830)),
    (0.0680,  (0.0498, 0.0662, 0.0792)),
    (0.0880,  (0.0445, 0.0578, 0.0700)),
    (0.1060,  (0.0348, 0.0448, 0.0542)),
    (0.1200,  (0.0202, 0.0258, 0.0298)),
    (0.1300,  (0.0025, 0.0030, 0.0032)),
]

MORPH_NAMES = [
    'browInnerUp', 'browOuterUp', 'browDown', 'eyeWide', 'cheekSquint', 'eyeSquint',
    'eyeBlinkLeft', 'eyeBlinkRight', 'mouthSmileLeft', 'mouthSmileRight',
    'mouthDimple', 'mouthFrown', 'mouthPucker', 'lipPress', 'lipsPart', 'jawOpen',
    'chinRaise', 'noseSneer', 'mouthStretch',
]


def srgb_to_lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def smoothstep(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0 + 1e-9)))
    return t * t * (3.0 - 2.0 * t)


def gauss2(dx, dz, sx, sz):
    return math.exp(-((dx / sx) ** 2 + (dz / sz) ** 2))


def seam_z(x):
    return MOUTH_Z + 0.0009 * (x / MOUTH_HW) ** 2


def dz_up(s):
    can = max(0.0, 1.0 - s * s)
    return (0.0069 + 0.0009 * s) * (can ** 0.78)


def dz_low(s):
    can = max(0.0, 1.0 - s * s)
    return -0.0058 * (can ** 0.85)


def dz_closed(s):
    return (-0.0011 + 0.0010 * (1.0 - s * s)) * (max(0.0, 1.0 - s * s) ** 0.25)


def uv_from_xz(x, zl):
    u = max(0.02, min(0.98, 0.5 + x / UV_X_SPAN))
    v = max(0.02, min(0.98, 0.5 + (zl - UV_Z_OFFSET) / UV_Z_SPAN))
    return (u, v)


def skin_uv(th, x, zl):
    # Front facial window keeps planar UV; side/back converges smoothly to pure clean-skin column u=0.035
    ct = math.cos(th)
    u_plan = 0.5 + x / UV_X_SPAN
    w_clean = smoothstep(0.48, 0.08, ct)
    u = u_plan * (1.0 - w_clean) + 0.035 * w_clean
    v = 0.5 + (zl - UV_Z_OFFSET) / UV_Z_SPAN
    return (max(0.02, min(0.98, u)), max(0.02, min(0.98, v)))


def poly_radial_ratio(x, z, poly):
    # Star-shaped polygon centered near centroid: ratio q of distance vs boundary along ray from centroid
    cx = sum(p[0] for p in poly) / len(poly)
    cz = sum(p[1] for p in poly) / len(poly)
    dx, dz = x - cx, z - cz
    r_pt = math.hypot(dx, dz)
    if r_pt < 1e-9:
        return 0.0
    ux, uz = dx / r_pt, dz / r_pt
    # Find intersection of ray (cx + t*ux, cz + t*uz) with polygon edges (t > 0)
    t_best = 1e9
    n = len(poly)
    for i in range(n):
        x1, z1 = poly[i]
        x2, z2 = poly[(i + 1) % n]
        ex, ez = x2 - x1, z2 - z1
        den = ux * ez - uz * ex
        if abs(den) < 1e-12:
            continue
        t = ((x1 - cx) * ez - (z1 - cz) * ex) / den
        s_seg = ((x1 - cx) * uz - (z1 - cz) * ux) / den
        if t > 0 and -1e-6 <= s_seg <= 1.0 + 1e-6:
            if t < t_best:
                t_best = t
    if t_best >= 1e8:
        return 1.0
    return r_pt / t_best


def build_collar_polys():
    lid_p = {}
    for sx in (1.0, -1.0):
        lid_p[sx] = [(lid_outer_point(sx, 2 * math.pi * k / 96).x, lid_outer_point(sx, 2 * math.pi * k / 96).z) for k in range(96)]
    lip_p = [(mouth_outer_point(2 * math.pi * k / 96).x, mouth_outer_point(2 * math.pi * k / 96).z) for k in range(96)]
    return lid_p, lip_p


_LID_POLYS_CACHE = None


def socket_recess_dy(x, z):
    # Push head skin INSIDE (+Y, away from camera) by up to 4.8mm beneath collars, smoothly to 0 outside q=1.03
    global _LID_POLYS_CACHE
    if _LID_POLYS_CACHE is None:
        _LID_POLYS_CACHE = build_collar_polys()
    lid_p, lip_p = _LID_POLYS_CACHE
    r = 0.0
    for sx in (1.0, -1.0):
        # Fast bbox reject before ray-polygon ratio
        if abs(x - sx * EYE_X) > 0.028 or abs(z - EYE_Z) > 0.022:
            continue
        q = poly_radial_ratio(x, z, lid_p[sx])
        if q < 1.03:
            r = max(r, 0.0062 * (1.0 - smoothstep(0.84, 1.03, q)))
    if abs(x) < 0.026 and abs(z - MOUTH_Z) < 0.014:
        qm = poly_radial_ratio(x, z, lip_p)
        if qm < 1.03:
            r = max(r, 0.0058 * (1.0 - smoothstep(0.84, 1.03, qm)))
    return r  # positive -> added to local y to push deeper into head


def cross_xy(theta, rx, ryf, ryb):
    st = math.sin(theta)
    ct = math.cos(theta)
    sx = math.copysign(abs(st) ** P_EXP, st) if abs(st) > 1e-9 else 0.0
    cy = math.copysign(abs(ct) ** P_EXP, ct) if abs(ct) > 1e-9 else 0.0
    ry = ryf if ct >= 0 else ryb
    return rx * sx, -ry * cy, ct


def sculpt_dy(x, z, front_weight=1.0):
    fw = front_weight
    if fw < 1e-5:
        return 0.0
    bridge = (0.0072 * math.exp(-((z - 0.007) / 0.0135) ** 2) + 0.0042 * math.exp(-((z + 0.001) / 0.0055) ** 2)) * math.exp(-(x / 0.0068) ** 2)
    tip_out = 0.0036 * gauss2(x, z + 0.0020, 0.0050, 0.0045)
    alar_out = 0.0028 * gauss2(abs(x) - 0.0095, z + 0.0030, 0.0038, 0.0038)
    nostril = 0.00075 * (gauss2(x - 0.0062, z + 0.0044, 0.0022, 0.0016) + gauss2(x + 0.0062, z + 0.0044, 0.0022, 0.0016))
    sz = seam_z(x)
    up_lip = 0.0023 * math.exp(-(abs(x) / (MOUTH_HW * 1.06)) ** 4 - ((z - (MOUTH_Z + 0.0028)) / 0.0026) ** 2)
    low_lip = 0.0029 * math.exp(-(abs(x) / (MOUTH_HW * 1.02)) ** 4 - ((z - (MOUTH_Z - 0.0032)) / 0.0030) ** 2)
    seam_in = 0.00125 * math.exp(-((z - sz) / 0.00072) ** 2) * math.exp(-(x / (MOUTH_HW * 1.08)) ** 4)
    philtrum = 0.00055 * gauss2(x, z - (MOUTH_Z + 0.0072), 0.0022, 0.0028)
    chin_pad = 0.0017 * gauss2(x, z + 0.0310, 0.011, 0.0065)
    cheek = 0.0018 * gauss2(abs(x) - 0.030, z - 0.004, 0.012, 0.010)
    brow_ridge = 0.0010 * gauss2(abs(x) - 0.028, z - 0.042, 0.016, 0.006)
    inward_socket = 0.0011 * gauss2(abs(x) - EYE_X, z - EYE_Z, 0.018, 0.012)
    nasion_in = 0.0013 * math.exp(-((z - 0.024) / 0.005) ** 2) * math.exp(-(x / 0.006) ** 2)
    dy = (-bridge - tip_out - alar_out + nostril - up_lip - low_lip + seam_in + philtrum - chin_pad - cheek - brow_ridge + inward_socket + nasion_in)
    return dy * fw


def skin_y_local(x, zl):
    # UNRECESSED natural front skin surface depth y at (x, zl). N=6 flat orbital plane across inner 86% face width,
    # smoothly turning to elliptical temple side beyond |x|/rx = 0.86.
    rx, ryf, ryb = cg.interp_profile(HEAD_PROFILE, zl)
    ratio = min(0.9995, abs(x) / max(1e-5, rx))
    ct_flat = max(0.0, 1.0 - ratio ** 6) ** (1.0 / 6.0)
    ct_ell = max(0.0, 1.0 - ratio ** 2) ** 0.5
    w_side = smoothstep(0.86, 1.0, ratio)
    ct = ct_flat * (1.0 - w_side) + ct_ell * w_side
    y0 = -ryf * ct
    fw = smoothstep(0.88, 0.60, ratio)
    return y0 + sculpt_dy(x, zl, fw)


def skull_local_at_th_z(th, zl, extra_out=0.0):
    rx, ryf, ryb = cg.interp_profile(HEAD_PROFILE, zl)
    x, y0, ct = cross_xy(th, rx, ryf, ryb)
    y = skin_y_local(x, zl) if ct >= 0.0 else y0
    if extra_out != 0.0:
        n = Vector((x / max(1e-4, rx * rx), y / max(1e-4, ryf * ryf), (zl - 0.02) * 5.0)).normalized()
        return Vector((x, y, zl)) + n * extra_out
    return Vector((x, y, zl))


def point_in_poly_2d(px, pz, poly):
    inside = False
    n = len(poly)
    j = n - 1
    for i in range(n):
        xi, zi = poly[i]
        xj, zj = poly[j]
        if ((zi > pz) != (zj > pz)) and (px < (xj - xi) * (pz - zi) / (zj - zi + 1e-15) + xi):
            inside = not inside
        j = i
    return inside


def scaled_poly(poly, factor):
    cx = sum(p[0] for p in poly) / len(poly)
    cz = sum(p[1] for p in poly) / len(poly)
    return [(cx + (p[0] - cx) * factor, cz + (p[1] - cz) * factor) for p in poly]


def eyeball_center_local(sx):
    y_skin_c = skin_y_local(sx * EYE_X, EYE_Z)
    ec_y = y_skin_c + R_EYE - 0.0015
    return Vector((sx * EYE_X, ec_y, EYE_Z))


def inner_y_front(sx, dx, dz):
    EC = eyeball_center_local(sx)
    r2 = dx * dx + dz * dz
    x_abs = EC.x + dx
    z_abs = EYE_Z + dz
    y_skin = skin_y_local(x_abs, z_abs) - 0.0011  # 1.1 mm proud of unrecessed socket skin
    # Sphere shell front of eyeball (+ clearance); valid wherever r2 < R_LID^2
    if r2 < R_LID * R_LID * 0.96:
        y_sph = EC.y - math.sqrt(max(1e-8, R_LID * R_LID - r2))
    else:
        y_sph = y_skin
    # Near canthi (outer 18% of fissure half-width) blend smoothly onto face socket plane so corners sit naturally on skin
    w_can = smoothstep(HALF_W * 0.80, HALF_W * 1.0, abs(dx))
    y = y_sph * (1.0 - w_can) + y_skin * w_can
    # Hard guarantee: never inside eyeball sphere and never behind socket skin plane
    if r2 < R_EYE * R_EYE * 0.985:
        y_eye_front = EC.y - math.sqrt(max(1e-8, R_EYE * R_EYE - r2)) - 0.00035
        if y > y_eye_front:
            y = y_eye_front
    if y > y_skin - 0.0004:
        y = y_skin - 0.0004
    return y


def lid_outer_point(sx, theta):
    s = math.cos(theta)
    st = math.sin(theta)
    dz_m = dz_up(s) if st >= -1e-9 else dz_low(s)
    dx_i = sx * s * HALF_W
    can = max(0.0, 1.0 - s * s)
    dx_o = dx_i * 1.38
    # Vertical outer padding vanishes as can^0.75 at canthi -> zero vertical jump between adjacent ring vertices
    dz_o = dz_m * 1.28 + ((0.0024 if st >= 0 else -0.0020) * (can ** 0.75))
    x_o = sx * EYE_X + dx_o
    z_o = EYE_Z + dz_o
    y_o = skin_y_local(x_o, z_o) - 0.00020
    return Vector((x_o, y_o, z_o))


def lid_neutral_param(sx, theta, u):
    s = math.cos(theta)
    st = math.sin(theta)
    dz_m = dz_up(s) if st >= -1e-9 else dz_low(s)
    dx_i = sx * s * HALF_W
    P_in = Vector((sx * EYE_X + dx_i, inner_y_front(sx, dx_i, dz_m), EYE_Z + dz_m))
    P_out = lid_outer_point(sx, theta)
    if u <= 1e-6:
        return P_in
    if u >= 1.0 - 1e-6:
        return P_out
    t = u ** 0.88
    out = P_in.lerp(P_out, t)
    # Soft convex eyelid pad, always strictly proud of local skin by (0.28mm*(1-u^4) + 0.08mm)
    out.y -= 0.00035 * math.sin(math.pi * u)
    y_skin_here = skin_y_local(out.x, out.z)
    y_lim = y_skin_here - (0.00085 * (1.0 - u ** 3) + 0.00020)
    if out.y > y_lim:
        out.y = y_lim
    # Eyeball hull guard (never sink inside eyeball)
    EC = eyeball_center_local(sx)
    dx_ec = out.x - EC.x
    dz_ec = out.z - EYE_Z
    r2 = dx_ec * dx_ec + dz_ec * dz_ec
    if r2 < R_LID * R_LID * 0.995:
        y_sf = EC.y - math.sqrt(max(1e-8, R_LID * R_LID - r2))
        if out.y > y_sf:
            out.y = y_sf
    return out


def analytic_lid_local(sx, theta, u, mode='neutral'):
    if mode == 'neutral':
        return lid_neutral_param(sx, theta, u)
    s = math.cos(theta)
    st = math.sin(theta)
    dz_m = dz_up(s) if st >= -1e-9 else dz_low(s)
    dx_i = sx * s * HALF_W
    if mode == 'blink':
        inner_dz = dz_closed(s)
    elif mode == 'wide':
        inner_dz = (dz_up(s) * 1.30 + 0.0006) if st >= 0 else (dz_low(s) * 1.08)
    elif mode == 'squint':
        inner_dz = (dz_up(s) * 0.56) if st >= 0 else (dz_low(s) * 0.70)
    elif mode == 'smile':
        inner_dz = (dz_up(s) * 0.92) if st >= 0 else (dz_low(s) * 0.38)
    else:
        inner_dz = dz_m
    P_in0 = Vector((sx * EYE_X + dx_i, inner_y_front(sx, dx_i, dz_m), EYE_Z + dz_m))
    P_inT = Vector((sx * EYE_X + dx_i, inner_y_front(sx, dx_i, inner_dz), EYE_Z + inner_dz))
    base = lid_neutral_param(sx, theta, u)
    w_move = (1.0 - u) ** 1.25
    out = base + (P_inT - P_in0) * w_move
    if u < 1.0 - 1e-6:
        y_lim = skin_y_local(out.x, out.z) - (0.00085 * (1.0 - u ** 3) + 0.00020)
        if out.y > y_lim:
            out.y = y_lim
    EC = eyeball_center_local(sx)
    r2 = (out.x - EC.x) ** 2 + (out.z - EYE_Z) ** 2
    if r2 < R_LID * R_LID * 0.995:
        y_sf = EC.y - math.sqrt(max(1e-8, R_LID * R_LID - r2)) - 0.00008
        if out.y > y_sf:
            out.y = y_sf
    return out


# ---------------- Mouth lip collar ----------------

def mouth_outer_point(theta):
    s = math.cos(theta)
    st = math.sin(theta)
    x_o = MOUTH_HW * 1.23 * math.copysign(abs(s) ** 0.92, s)
    can_o = max(0.0, 1.0 - (x_o / (MOUTH_HW * 1.23)) ** 2)
    up_h = 0.0048 * (can_o ** 0.65) + 0.00062 * math.exp(-((abs(x_o) - 0.0042) / 0.0024) ** 2) * can_o - 0.00026 * math.exp(-(x_o / 0.0016) ** 2) * can_o
    low_h = 0.0055 * (can_o ** 0.72)
    z_o = seam_z(x_o) + (up_h if st >= -1e-9 else -low_h)
    if abs(st) < 1e-6:
        z_o = seam_z(x_o)
    y_o = skin_y_local(x_o, z_o) - 0.00020
    return Vector((x_o, y_o, z_o))


def mouth_inner_neutral(theta):
    s = math.cos(theta)
    st = math.sin(theta)
    x_i = MOUTH_HW * math.copysign(abs(s) ** 0.92, s)
    # Zero-gap sealed lip closure: upper and lower inner margins share the exact seam curve
    z_i = seam_z(x_i)
    y_i = skin_y_local(x_i, z_i) - 0.00135
    return Vector((x_i, y_i, z_i))


def mouth_lip_local(theta, u, morph='neutral'):
    base = mouth_inner_neutral(theta).lerp(mouth_outer_point(theta), u ** 0.88) if 0.0 < u < 1.0 else (mouth_inner_neutral(theta) if u <= 0.0 else mouth_outer_point(theta))
    if 0.0 < u < 1.0:
        base.y -= 0.00030 * math.sin(math.pi * u)
        y_lim = skin_y_local(base.x, base.z) - (0.00085 * (1.0 - u ** 3) + 0.00020)
        if base.y > y_lim:
            base.y = y_lim
    if morph == 'neutral' or u >= 1.0 - 1e-6:
        return base
    p_in0 = mouth_inner_neutral(theta)
    st = math.sin(theta)
    upper = st >= -1e-9
    dx = dy = dz = 0.0
    absx = abs(p_in0.x)
    can_x = max(0.0, 1.0 - (p_in0.x / MOUTH_HW) ** 2)
    open_can = can_x ** 0.62  # zero at corners -> oval opening, not rectangle!
    edge_f = min(1.0, absx / MOUTH_HW) ** 1.8
    if morph == 'jawOpen':
        if not upper:
            dz = -0.0105 * open_can
            dy = -0.0010 * open_can
        else:
            dz = 0.0008 * open_can
    elif morph == 'lipsPart':
        dz = (0.0019 if upper else -0.0024) * open_can
        dy = -0.0004 * open_can
    elif morph == 'lipPress':
        dz = (-0.00022 if upper else 0.00024) * open_can
        dy = -0.0006 * open_can
    elif morph in ('mouthSmileLeft', 'mouthSmileRight'):
        side = 1.0 if morph == 'mouthSmileLeft' else -1.0
        w_side = smoothstep(-0.45 * MOUTH_HW, MOUTH_HW, side * p_in0.x)
        dz = 0.0058 * (w_side ** 1.8) + 0.0004
        dx = side * 0.0030 * (w_side ** 1.6)
        dy = -0.0008 * w_side
    elif morph == 'mouthFrown':
        dz = -0.0032 * edge_f
        dx = -math.copysign(0.0008 * edge_f, p_in0.x)
    elif morph == 'mouthPucker':
        dx = -0.26 * p_in0.x
        dy = -0.0034
    elif morph == 'mouthStretch':
        dx = math.copysign(0.0030 * edge_f, p_in0.x)
        dz = -0.0003 * open_can
    elif morph == 'chinRaise':
        if not upper:
            dz = 0.0012 * math.exp(-(p_in0.x / 0.010) ** 2) * open_can
            dy = -0.0004
    w_move = (1.0 - u) ** 1.25
    out = base + Vector((dx, dy, dz)) * w_move
    if u < 1.0 - 1e-6:
        y_lim = skin_y_local(out.x, out.z) - (0.00085 * (1.0 - u ** 3) + 0.00020)
        if out.y > y_lim:
            out.y = y_lim
    return out


# ---------------- Lashes (parametric, morph-exact) ----------------

def lid_mode_for_morph(sx, mname):
    if mname == 'eyeBlinkLeft' and sx > 0:
        return 'blink'
    if mname == 'eyeBlinkRight' and sx < 0:
        return 'blink'
    if mname == 'eyeWide':
        return 'wide'
    if mname == 'eyeSquint':
        return 'squint'
    return 'neutral'


def cubic4(c0, c1, c2, c3, t):
    u = 1.0 - t
    return c0 * (u ** 3) + c1 * (3 * u * u * t) + c2 * (3 * u * t * t) + c3 * (t ** 3)


def lash_upper_offset(th0, outer_fac, t, length, mode):
    # Returns offset in lid-local tangent frame: x is lateral along lid (positive = outward toward temple),
    # caller converts to world x by multiplying lateral sign and mirroring via sx. To keep it simple return (lateral_along_lid_x, y, z).
    L = length
    c0 = Vector((0.0, 0.0, 0.0))
    lat = 0.85 + 0.50 * outer_fac  # outward fan factor
    if mode == 'blink':
        # Sleeping lashes sweep outward-down along closed lash line
        c1 = Vector((0.45 * L * lat, -0.45 * L, -0.10 * L))
        c2 = Vector((0.85 * L * lat, -0.68 * L, -0.42 * L))
        c3 = Vector((1.05 * L * lat, -0.78 * L, -0.68 * L))
    else:
        # Winged sweep along upper lash line: mostly outward along lid tangent, gentle curl up at tip
        c1 = Vector((0.38 * L * lat, -0.42 * L, 0.12 * L))
        c2 = Vector((0.82 * L * lat, -0.68 * L, 0.34 * L))
        c3 = Vector((1.08 * L * lat, -0.82 * L, 0.52 * L))
        if mode == 'wide':
            c2.z *= 1.18
            c3.z *= 1.22
        elif mode == 'squint':
            c2.z *= 0.65
            c3.z *= 0.55
    return cubic4(c0, c1, c2, c3, t)


def lash_low_offset(outer_fac, t, length, mode):
    L = length * (0.72 if mode == 'blink' else 1.0)
    c0 = Vector((0.0, 0.0, 0.0))
    c1 = Vector((0.10 * L, -0.24 * L, -0.40 * L))
    c2 = Vector(((0.36 + 0.16 * outer_fac) * L, -0.38 * L, -0.78 * L))
    c3 = Vector(((0.52 + 0.16 * outer_fac) * L, -0.42 * L, -0.98 * L))
    return cubic4(c0, c1, c2, c3, t)


def guard_eyeball_local(p, sx, margin=0.00015):
    EC = eyeball_center_local(sx)
    dx = p.x - EC.x
    dz = p.z - EYE_Z
    rr = R_LID + margin
    r2 = dx * dx + dz * dz
    if r2 < rr * rr * 0.998:
        y_min = EC.y - math.sqrt(max(1e-8, rr * rr - r2))
        if p.y > y_min:
            p.y = y_min
    return p


def strand_vert_local(sx, th0, t, alpha, r0, is_low, mode):
    s = math.cos(th0)
    outer_fac = max(0.0, s * 0.5 + 0.5)
    length = (0.0015 + 0.0006 * outer_fac) if is_low else (0.0022 + 0.0032 * (outer_fac ** 1.2))
    A = analytic_lid_local(sx, th0, 0.012, mode) + Vector((0.0, -0.00045, 0.0))
    eps = 0.015
    if is_low:
        d0 = lash_low_offset(outer_fac, t, length, mode)
        d1 = lash_low_offset(outer_fac, min(1.0, t + eps), length, mode)
    else:
        d0 = lash_upper_offset(th0, outer_fac, t, length, mode)
        d1 = lash_upper_offset(th0, outer_fac, min(1.0, t + eps), length, mode)
    # For upper lashes d.x is lateral magnitude; direction away from nose along lid is sign(dx_i) = sx*sign(s) in world x
    dir_x_sign = (1.0 if math.cos(th0) >= 0 else -1.0)
    off0 = Vector((sx * dir_x_sign * d0.x, d0.y, d0.z)) if not is_low else Vector((sx * d0.x, d0.y, d0.z))
    off1 = Vector((sx * dir_x_sign * d1.x, d1.y, d1.z)) if not is_low else Vector((sx * d1.x, d1.y, d1.z))
    tan = off1 - off0
    if tan.length < 1e-7:
        tan = Vector((sx * dir_x_sign * 0.8, -0.4, 0.2 if not is_low else -0.8))
    tan.normalize()
    # Stable ribbon frame: project reference normal onto plane perpendicular to tangent (never singular)
    ref_n = Vector((0.0, -0.80, -0.6 if is_low else 0.6)).normalized()
    nrm = ref_n - tan * ref_n.dot(tan)
    if nrm.length < 1e-5:
        nrm = Vector((0.0, -1.0, 0.0))
    nrm.normalize()
    side = nrm.cross(tan).normalized()
    r_t = max(0.000013, r0 * ((1.0 - t) ** 1.3))
    cross = side * (math.cos(alpha) * r_t) + nrm * (math.sin(alpha) * r_t * 0.55)
    p = A + off0 + cross
    return guard_eyeball_local(p, sx)


def lash_line_vert_local(sx, theta, alpha, r_rad, mode):
    p_c = analytic_lid_local(sx, theta, 0.005, mode) + Vector((0.0, -0.00042, 0.0))
    th_eps = 0.01
    p_next = analytic_lid_local(sx, min(math.pi - 0.01, theta + th_eps), 0.018, mode)
    p_prev = analytic_lid_local(sx, max(0.01, theta - th_eps), 0.018, mode)
    tan = p_next - p_prev
    if tan.length < 1e-8:
        tan = Vector((1.0, 0.0, 0.0))
    tan.normalize()
    ref_n = Vector((0.0, -1.0, 0.0))
    nrm = ref_n - tan * ref_n.dot(tan)
    if nrm.length < 1e-5:
        nrm = Vector((0.0, -1.0, 0.0))
    nrm.normalize()
    side = nrm.cross(tan).normalized()
    p = p_c + side * (math.cos(alpha) * r_rad) + nrm * (math.sin(alpha) * r_rad * 0.65)
    return guard_eyeball_local(p, sx, margin=0.00005)


# ---------------- Oral interior ----------------

def mouth_inner_delta(theta, mname):
    p0 = mouth_inner_neutral(theta)
    pm = mouth_lip_local(theta, 0.0, mname) if mname in (
        'jawOpen', 'lipsPart', 'lipPress', 'mouthSmileLeft', 'mouthSmileRight',
        'mouthFrown', 'mouthPucker', 'mouthStretch', 'chinRaise',
    ) else p0
    return pm - p0


def oral_delta(part, co_l, mname):
    v = Vector((0.0, 0.0, 0.0))
    if part == 'cavity':
        z_rel = co_l.z - MOUTH_Z
        if mname == 'jawOpen':
            w = smoothstep(0.003, -0.010, z_rel)
            v = Vector((0.0, 0.0004, -0.0068 * w))
        elif mname == 'lipsPart':
            v = Vector((0.0, 0.0, -0.0009 if z_rel < 0 else 0.0))
    elif part == 'teethU':
        if mname == 'jawOpen':
            v = Vector((0.0, 0.0, -0.00025))
        elif mname in ('mouthSmileLeft', 'mouthSmileRight'):
            v = Vector((0.0, 0.0, 0.00022))
        elif mname == 'lipPress':
            v = Vector((0.0, 0.0005, 0.0))
        elif mname == 'mouthPucker':
            v = Vector((0.0, 0.0007, 0.0))
    elif part == 'teethL':
        if mname == 'jawOpen':
            v = Vector((0.0, 0.0002, -0.0058))
        elif mname == 'lipsPart':
            v = Vector((0.0, 0.0, -0.0012))
    elif part == 'tongue':
        if mname == 'jawOpen':
            v = Vector((0.0, 0.0, -0.0062))
        elif mname == 'lipsPart':
            v = Vector((0.0, 0.0, -0.0009))
    return v


# ---------------- Skin FACS deltas ----------------

def skin_delta(name, co):
    L = Vector
    z = co.z
    x = co.x
    if co.y > -0.026 and name != 'jawOpen':
        return L((0, 0, 0))
    if name == 'browInnerUp':
        if z < 0.026 or z > 0.060 or abs(x) > 0.045:
            return L((0, 0, 0))
        w = gw2(x, z, 0.018, 0.041, 0.009, 0.007) + gw2(x, z, -0.018, 0.041, 0.009, 0.007)
        return L((0, -0.0004 * w, 0.0034 * w))
    if name == 'browOuterUp':
        if z < 0.026 or z > 0.062 or abs(x) > 0.056:
            return L((0, 0, 0))
        w = gw2(x, z, 0.037, 0.044, 0.009, 0.007) + gw2(x, z, -0.037, 0.044, 0.009, 0.007)
        return L((0, -0.0004 * w, 0.0030 * w))
    if name == 'browDown':
        if z < 0.024 or z > 0.060 or abs(x) > 0.050:
            return L((0, 0, 0))
        w = gw2(x, z, 0.020, 0.041, 0.010, 0.0075) + gw2(x, z, -0.020, 0.041, 0.010, 0.0075)
        return L((0, 0.0003 * w, -0.0036 * w))
    if name == 'cheekSquint':
        if z < -0.020 or z > 0.032 or abs(x) < 0.012 or abs(x) > 0.054:
            return L((0, 0, 0))
        w = gw2(x, z, 0.033, 0.003, 0.013, 0.011) + gw2(x, z, -0.033, 0.003, 0.013, 0.011)
        return L((-math.copysign(0.0007 * w, x), -0.0011 * w, 0.0030 * w))
    if name in ('mouthSmileLeft', 'mouthSmileRight'):
        if z < -0.038 or z > 0.004 or abs(x) > 0.044:
            return L((0, 0, 0))
        s_side = 1.0 if name == 'mouthSmileLeft' else -1.0
        w = gw2(x, z, s_side * (MOUTH_HW - 0.001), MOUTH_Z, 0.013, 0.0095)
        w *= smoothstep(-0.036, -0.018, z)
        return L((s_side * 0.0028 * w, -0.0012 * w, 0.0050 * w))
    if name == 'mouthDimple':
        if z < -0.030 or z > -0.002 or abs(x) < 0.010 or abs(x) > 0.036:
            return L((0, 0, 0))
        w = gw2(x, z, MOUTH_HW + 0.006, MOUTH_Z, 0.006, 0.007) + gw2(x, z, -(MOUTH_HW + 0.006), MOUTH_Z, 0.006, 0.007)
        return L((0, 0.0019 * w, 0))
    if name == 'mouthFrown':
        if z < -0.038 or z > 0.0 or abs(x) > 0.040:
            return L((0, 0, 0))
        w = gw2(x, z, MOUTH_HW, MOUTH_Z, 0.010, 0.009) + gw2(x, z, -MOUTH_HW, MOUTH_Z, 0.010, 0.009)
        w *= smoothstep(-0.036, -0.019, z)
        return L((0, -0.0004 * w, -0.0030 * w))
    if name == 'mouthPucker':
        if abs(x) > 0.026 or z < -0.030 or z > 0.002:
            return L((0, 0, 0))
        w = gw2(x, z, 0.0, MOUTH_Z, 0.019, 0.007)
        return L((-math.copysign(0.0030 * w, x) if abs(x) > 0.0005 else 0.0, -0.0030 * w, 0))
    if name == 'lipPress':
        if abs(x) > 0.025 or z < -0.028 or z > -0.002:
            return L((0, 0, 0))
        wu = gw2(x, z, 0, MOUTH_Z + 0.0026, 0.016, 0.0036)
        wl = gw2(x, z, 0, MOUTH_Z - 0.0028, 0.016, 0.0036)
        return L((0, 0.0005 * (wu + wl), -0.0010 * wu + 0.0010 * wl))
    if name == 'lipsPart':
        if abs(x) > 0.024 or z < -0.027 or z > -0.002:
            return L((0, 0, 0))
        wu = gw2(x, z, 0, MOUTH_Z + 0.0024, 0.016, 0.0034)
        wl = gw2(x, z, 0, MOUTH_Z - 0.0026, 0.016, 0.0034)
        return L((0, -0.0003 * (wu + wl), 0.0013 * wu - 0.0018 * wl))
    if name == 'jawOpen':
        if z > MOUTH_Z + 0.002 or co.y > -0.012:
            return L((0, 0, 0))
        wj = smoothstep(MOUTH_Z - 0.0015, MOUTH_Z - 0.018, z)
        if wj <= 1e-5:
            return L((0, 0, 0))
        # Rotate lower jaw around TMJ hinge (y_h=-0.018, z_h=MOUTH_Z-0.002) by positive X angle -> chin down & back (+Y)
        th = math.radians(15.0)
        y_h = -0.018
        z_h = MOUTH_Z - 0.002
        dy0 = co.y - y_h
        dz0 = z - z_h
        y_rot = y_h + dy0 * math.cos(th) - dz0 * math.sin(th)
        z_rot = z_h + dy0 * math.sin(th) + dz0 * math.cos(th)
        return L((0.0, (y_rot - co.y) * wj, (z_rot - z) * wj))
    if name == 'chinRaise':
        if z > -0.020 or abs(x) > 0.022:
            return L((0, 0, 0))
        w = gw2(x, z, 0, MOUTH_Z - 0.017, 0.013, 0.009)
        return L((0, -0.0010 * w, 0.0022 * w))
    if name == 'noseSneer':
        if z < -0.014 or z > 0.012 or abs(x) > 0.022:
            return L((0, 0, 0))
        w = gw2(x, z, 0.009, -0.001, 0.007, 0.007) + gw2(x, z, -0.009, -0.001, 0.007, 0.007)
        return L((0, -0.0007 * w, 0.0024 * w))
    if name == 'mouthStretch':
        if z < -0.030 or z > 0.0 or abs(x) < 0.004 or abs(x) > 0.038:
            return L((0, 0, 0))
        w = gw2(abs(x), z, MOUTH_HW, MOUTH_Z, 0.009, 0.008)
        return L((math.copysign(0.0036 * w, x), 0, 0))
    return L((0, 0, 0))


def gw2(x, z, cx, cz, sx, sz):
    return math.exp(-(((x - cx) / sx) ** 2 + ((z - cz) / sz) ** 2))


def vertex_delta_for(kind, vi_co_l, mname):
    k = kind[0]
    if k == 'skin':
        return skin_delta(mname, vi_co_l)
    if k == 'lid':
        _, sx, th, u = kind
        if mname in ('eyeBlinkLeft', 'eyeBlinkRight', 'eyeWide', 'eyeSquint'):
            m = lid_mode_for_morph(sx, mname)
            d = (analytic_lid_local(sx, th, u, m) - analytic_lid_local(sx, th, u, 'neutral')) if m != 'neutral' else Vector((0, 0, 0))
        elif mname == 'cheekSquint' and math.sin(th) < 0.0:
            d = (analytic_lid_local(sx, th, u, 'smile') - analytic_lid_local(sx, th, u, 'neutral')) * 0.85
        else:
            d = Vector((0, 0, 0))
        return d + skin_delta(mname, vi_co_l) * (u ** 1.5)
    if k == 'lip':
        _, th, u = kind
        return mouth_inner_delta(th, mname) + skin_delta(mname, vi_co_l) * (u ** 1.5)
    if k == 'lashline':
        _, sx, th = kind
        m = lid_mode_for_morph(sx, mname)
        if m == 'neutral':
            return Vector((0, 0, 0))
        return analytic_lid_local(sx, th, 0.005, m) - analytic_lid_local(sx, th, 0.005, 'neutral')
    if k == 'lash':
        _, sx, th0, t, alpha, r0, is_low = kind
        m = lid_mode_for_morph(sx, mname)
        if m == 'neutral':
            return Vector((0, 0, 0))
        p_m = strand_vert_local(sx, th0, t, alpha, r0, is_low, m)
        p_0 = strand_vert_local(sx, th0, t, alpha, r0, is_low, 'neutral')
        return p_m - p_0
    if k == 'oral':
        return oral_delta(kind[1], vi_co_l, mname)
    return Vector((0, 0, 0))


# ---------------- Combined single-mesh builder ----------------

def build_head(mats):
    verts = []
    uvs = []
    faces = []
    mat_idx = []
    kinds = []
    lid_owners = {}
    mouth_owners = {}

    def add_v(co_world, uv, kind):
        verts.append(tuple(co_world))
        uvs.append(uv)
        kinds.append(kind)
        return len(verts) - 1

    def add_face(idx, mi, outward_hint=None, center_ref=None):
        a, b, c, d = [Vector(verts[k]) for k in idx]
        n = (b - a).cross(d - a)
        if n.length < 1e-12:
            return
        if outward_hint is not None and n.dot(outward_hint) < 0:
            idx = (idx[0], idx[3], idx[2], idx[1])
        faces.append(idx)
        mat_idx.append(mi)

    # 1) Head skin shell (cut inside outer collar polygons)
    NA_TH = 152
    zs = []
    for a, b, n in [(-0.042, -0.026, 18), (-0.026, -0.005, 26), (-0.005, 0.048, 64), (0.048, 0.130, 34)]:
        for i in range(n):
            zs.append(a + (b - a) * (i / n))
    zs.append(0.130)

    NA_L = 72
    NM_A = 72

    # Head cross-section closed rings sampled uniformly in x (front graph y=skin_y_local exact, back smooth) -> fold-free
    NF_X = 128
    NB_X = 64
    head_grid = []
    for zl in zs:
        rx, ryf, ryb = cg.interp_profile(HEAD_PROFILE, zl)
        row_vi = []
        # Front x from -rx to +rx (inclusive endpoints at x=+-rx where skin_y_local -> 0)
        for j in range(NF_X):
            ux = -1.0 + 2.0 * j / (NF_X - 1)
            x = rx * ux
            y = skin_y_local(x, zl) + socket_recess_dy(x, zl)
            # UV: exact planar on front (w_clean blends cleanly near outer x already built into skin_uv? Use direct uv_from_xz on front interior)
            u = 0.5 + x / UV_X_SPAN
            v = max(0.02, min(0.98, 0.5 + (zl - UV_Z_OFFSET) / UV_Z_SPAN))
            vi = add_v(Vector((x, y, zl)) + HP, (u, v), ('skin',))
            row_vi.append(vi)
        # Back interior points x from +rx down to -rx excluding shared endpoints
        for j in range(1, NB_X - 1):
            f_back = j / (NB_X - 1)  # 0..1 from right (+rx) to left (-rx)
            x = rx * (1.0 - 2.0 * f_back)
            rr = min(0.9995, abs(x) / max(1e-5, rx))
            y_back = ryb * (max(0.0, 1.0 - rr ** (2.0 / P_EXP)) ** (P_EXP * 0.5))
            # Back UV mapped to clean skin side column smoothly (never samples face features on back of head)
            u_back = 0.06 + 0.02 * math.sin(math.pi * f_back)
            v_back = max(0.02, min(0.98, 0.5 + (zl - UV_Z_OFFSET) / UV_Z_SPAN))
            vi = add_v(Vector((x, y_back, zl)) + HP, (u_back, v_back), ('skin',))
            row_vi.append(vi)
        head_grid.append(row_vi)

    NRING = len(head_grid[0])
    nR = len(zs)
    for i in range(nR - 1):
        for j in range(NRING):
            j2 = (j + 1) % NRING
            # Skip side/back closing quads from skipping logic: skip only interior front quads (j < NF_X-1)
            vi = [head_grid[i][j], head_grid[i][j2], head_grid[i + 1][j2], head_grid[i + 1][j]]
            vs = [Vector(verts[k]) for k in vi]
            c = (vs[0] + vs[1] + vs[2] + vs[3]) * 0.25 - HP
            skip = False
            if j < NF_X - 1 and c.y < -0.028:
                for sx in (1.0, -1.0):
                    dx_loc = c.x - sx * EYE_X
                    s_h = dx_loc / (HALF_W * 0.84)
                    if abs(s_h) < 1.0 and (dz_low(s_h) * 0.84) < (c.z - EYE_Z) < (dz_up(s_h) * 0.84):
                        skip = True
                        break
                if not skip:
                    xs_s = c.x / (MOUTH_HW * 0.70)
                    if abs(xs_s) < 1.0 and abs(c.z - seam_z(c.x)) < (0.00085 * max(0.0, 1.0 - xs_s * xs_s) ** 0.6):
                        skip = True
            if not skip:
                # Outward normal hint from axis for ring side quads
                add_face(vi, MAT_SKIN, Vector((c.x, c.y, 0.0)) if abs(c.x) > 0.01 or c.y > 0 else Vector((c.x, c.y, c.z * 0.3)))

    # Bottom & top poles
    bot_vi = add_v(Vector((0.0, -0.0035, -0.0423)) + HP, uv_from_xz(0.0, -0.042), ('skin',))
    top_vi = add_v(Vector((0.0, 0.002, 0.1304)) + HP, uv_from_xz(0.0, 0.130), ('skin',))
    for j in range(NRING):
        j2 = (j + 1) % NRING
        tri = (bot_vi, head_grid[0][j2], head_grid[0][j])
        n_tri = (Vector(verts[tri[1]]) - Vector(verts[tri[0]])).cross(Vector(verts[tri[2]]) - Vector(verts[tri[0]]))
        if n_tri.z > 0:
            tri = (tri[0], tri[2], tri[1])
        faces.append(tri)
        mat_idx.append(MAT_SKIN)
        tri2 = (top_vi, head_grid[nR - 1][j], head_grid[nR - 1][j2])
        n_tri2 = (Vector(verts[tri2[1]]) - Vector(verts[tri2[0]])).cross(Vector(verts[tri2[2]]) - Vector(verts[tri2[0]]))
        if n_tri2.z < 0:
            tri2 = (tri2[0], tri2[2], tri2[1])
        faces.append(tri2)
        mat_idx.append(MAT_SKIN)

    # 2) Eyelid collar rings (u=0 inner margin on eyeball shell, u=NR outer flush on skin)
    NR_L = 14
    for sx in (1.0, -1.0):
        grid = []
        for j in range(NR_L + 1):
            u = j / NR_L
            row = []
            for k in range(NA_L):
                th = 2 * math.pi * k / NA_L
                pl = analytic_lid_local(sx, th, u, 'neutral')
                vi = add_v(pl + HP, uv_from_xz(pl.x, pl.z), ('lid', sx, th, u))
                lid_owners[vi] = (sx, th, u)
                row.append(vi)
            grid.append(row)
        # Smooth interior rings only (keep u=0 and u=NR exact boundaries)
        for _ in range(5):
            for j in range(1, NR_L):
                for k in range(NA_L):
                    vi = grid[j][k]
                    nb = [grid[j][(k - 1) % NA_L], grid[j][(k + 1) % NA_L], grid[j - 1][k], grid[j + 1][k]]
                    avg = sum((Vector(verts[v]) for v in nb), Vector((0, 0, 0))) * 0.25
                    verts[vi] = tuple(Vector(verts[vi]).lerp(avg, 0.32))
        # Hull guard + proud-of-skin clearance after smoothing
        for j in range(NR_L):
            u = j / NR_L
            for k in range(NA_L):
                vi = grid[j][k]
                pl = Vector(verts[vi]) - HP
                y_lim = skin_y_local(pl.x, pl.z) - (0.00085 * (1.0 - u ** 3) + 0.00020)
                if pl.y > y_lim:
                    pl.y = y_lim
                pl = guard_eyeball_local(pl, sx, margin=0.0001)
                verts[vi] = tuple(pl + HP)
        for j in range(NR_L):
            for k in range(NA_L):
                k2 = (k + 1) % NA_L
                quad = (grid[j][k], grid[j][k2], grid[j + 1][k2], grid[j + 1][k])
                add_face(quad, MAT_SKIN, Vector((0.0, -1.0, 0.0)))

    # 3) Mouth lip collar ring (u=0 inner seam margin, u=NR outer lip border on skin)
    NR_M = 12
    mgrid = []
    for j in range(NR_M + 1):
        u = j / NR_M
        row = []
        for k in range(NM_A):
            th = 2 * math.pi * k / NM_A
            pl = mouth_lip_local(th, u, 'neutral')
            vi = add_v(pl + HP, uv_from_xz(pl.x, pl.z), ('lip', th, u))
            mouth_owners[vi] = (th, u)
            row.append(vi)
        mgrid.append(row)
    for _ in range(4):
        for j in range(1, NR_M):
            for k in range(NM_A):
                vi = mgrid[j][k]
                nb = [mgrid[j][(k - 1) % NM_A], mgrid[j][(k + 1) % NM_A], mgrid[j - 1][k], mgrid[j + 1][k]]
                avg = sum((Vector(verts[v]) for v in nb), Vector((0, 0, 0))) * 0.25
                # Only smooth tangent plane gently, keep lip seam shape crisp
                delta = avg - Vector(verts[vi])
                new_p = Vector(verts[vi]) + Vector((delta.x, delta.y * 0.4, delta.z)) * 0.22
                uu = j / NR_M
                pl = new_p - HP
                y_lim = skin_y_local(pl.x, pl.z) - (0.00085 * (1.0 - uu ** 3) + 0.00020)
                if pl.y > y_lim:
                    pl.y = y_lim
                    new_p = pl + HP
                verts[vi] = tuple(new_p)
    for j in range(NR_M):
        for k in range(NM_A):
            k2 = (k + 1) % NM_A
            quad = (mgrid[j][k], mgrid[j][k2], mgrid[j + 1][k2], mgrid[j + 1][k])
            add_face(quad, MAT_SKIN, Vector((0.0, -1.0, 0.0)))

    # 4) Lashes: refined lash band + 16 upper strands + 6 lower strands per eye
    SIDES_T = 6
    for sx in (1.0, -1.0):
        NL = 52
        line_rows = []
        for i in range(NL):
            t = i / (NL - 1)
            th = 0.20 + (math.pi - 0.42) * t
            r_rad = 0.00020 + 0.00038 * (math.sin(math.pi * t) ** 0.78)
            row = []
            for j in range(SIDES_T):
                a = 2 * math.pi * j / SIDES_T
                pl = lash_line_vert_local(sx, th, a, r_rad, 'neutral')
                vi = add_v(pl + HP, (0.0, 0.0), ('lashline', sx, th))
                row.append(vi)
            line_rows.append(row)
        add_tube_faces(line_rows, SIDES_T, verts, faces, mat_idx, MAT_LASH, cap_ends=False)

        NS_UP = 22
        for idx in range(NS_UP):
            f = idx / (NS_UP - 1)
            th0 = 0.24 + 1.96 * (f ** 0.95)
            r0 = 0.00028 + 0.00004 * math.sin(math.pi * f)
            add_lash_strand(sx, th0, False, r0, 9, add_v, verts, faces, mat_idx, MAT_LASH)

        NS_LOW = 6
        for idx in range(NS_LOW):
            f = idx / (NS_LOW - 1)
            th0 = 4.98 + 0.78 * f
            add_lash_strand(sx, th0, True, 0.00013, 6, add_v, verts, faces, mat_idx, MAT_LASH)

    # 5) Oral cavity open bowl (normals inward to cavity interior, open front rim tucked 2.2mm inside skin)
    c_center_l = Vector((0.0, -0.023, MOUTH_Z - 0.001))
    R_rim_x = 0.0158
    R_rim_z = 0.0114
    NC_A = 56
    NC_R = 12
    cav_grid = []
    # Back pole
    pole_vi = add_v(c_center_l + HP, (0.5, 0.5), ('oral', 'cavity'))
    rings = []
    for i in range(1, NC_R + 1):
        s_th = i / NC_R  # 0 -> pole, 1 -> open rim
        ang = s_th * math.pi * 0.5
        row = []
        for k in range(NC_A):
            a = 2 * math.pi * k / NC_A
            rx_t = R_rim_x * math.sin(ang)
            rz_t = R_rim_z * math.sin(ang)
            x_l = rx_t * math.cos(a)
            z_l = (MOUTH_Z - 0.001) + rz_t * math.sin(a)
            # Rim/intermediate y blends from back pole y=-0.023 out to inner skin surface + 2.2mm
            y_skin = skin_y_local(x_l, z_l)
            y_rim_target = max(-0.0445, y_skin + 0.0022)
            # Smooth concave funnel: y interpolates from back pole (-0.023) to y_rim_target with deeper mid curve
            w_s = math.cos(ang)  # 1 at pole, 0 at rim
            y_l = y_rim_target * (1.0 - (w_s ** 1.35)) + (-0.0225) * (w_s ** 1.35)
            if y_l < y_skin + 0.0018:
                y_l = y_skin + 0.0018
            vi = add_v(Vector((x_l, y_l, z_l)) + HP, (0.5 + 0.2 * math.cos(a), 0.5 + 0.2 * math.sin(a)), ('oral', 'cavity'))
            row.append(vi)
        rings.append(row)
    # Faces from pole to first ring (inward normals)
    for k in range(NC_A):
        k2 = (k + 1) % NC_A
        tri = (pole_vi, rings[0][k2], rings[0][k])
        v0, v1, v2 = Vector(verts[tri[0]]), Vector(verts[tri[1]]), Vector(verts[tri[2]])
        n = (v1 - v0).cross(v2 - v0)
        fc = (v0 + v1 + v2) / 3.0 - HP
        inward = c_center_l - fc
        if n.dot(inward) < 0:
            tri = (pole_vi, rings[0][k], rings[0][k2])
        faces.append(tri)
        mat_idx.append(MAT_CAVITY)
    for i in range(len(rings) - 1):
        for k in range(NC_A):
            k2 = (k + 1) % NC_A
            quad = (rings[i][k], rings[i][k2], rings[i + 1][k2], rings[i + 1][k])
            v0, v1, v3 = Vector(verts[quad[0]]), Vector(verts[quad[1]]), Vector(verts[quad[3]])
            n = (v1 - v0).cross(v3 - v0)
            fc = (v0 + v1 + v3) / 3.0 - HP
            if n.dot(c_center_l - fc) < 0:
                quad = (quad[0], quad[3], quad[2], quad[1])
            faces.append(quad)
            mat_idx.append(MAT_CAVITY)

    # 6) Upper & lower dental arches (closed smooth curved ribbons with rounded ends)
    def build_dental_arch(part_tag, half_w_x, y_offset_from_lip, z_offset_from_mz, ry_th, rz_h):
        NX = 28
        SID = 12
        rows = []
        for i in range(NX):
            u_x = -1.0 + 2.0 * (i / (NX - 1))
            x_l = u_x * half_w_x
            y_lip_ref = skin_y_local(x_l, MOUTH_Z) - 0.0010
            y_c = y_lip_ref + y_offset_from_lip + 0.0048 * (u_x * u_x)
            z_c = MOUTH_Z + z_offset_from_mz + 0.00055 * (u_x * u_x)
            taper = max(0.42, (1.0 - 0.75 * (u_x ** 6)) ** 0.5)
            row = []
            for j in range(SID):
                a = 2 * math.pi * j / SID
                yy_l = y_c + math.cos(a) * ry_th * taper
                zz_l = z_c + math.sin(a) * rz_h * taper
                vi = add_v(Vector((x_l, yy_l, zz_l)) + HP, (0.5, 0.5), ('oral', part_tag))
                row.append(vi)
            rows.append(row)
        add_tube_faces(rows, SID, verts, faces, mat_idx, MAT_TEETH, cap_ends=False)

    build_dental_arch('teethU', half_w_x=0.0084, y_offset_from_lip=0.0076, z_offset_from_mz=0.0005, ry_th=0.0012, rz_h=0.00125)
    build_dental_arch('teethL', half_w_x=0.0078, y_offset_from_lip=0.0120, z_offset_from_mz=-0.0068, ry_th=0.0010, rz_h=0.0010)

    # 7) Tongue (soft rose ellipsoid deep behind lower lip)
    t_c = Vector((0.0, skin_y_local(0.0, MOUTH_Z) + 0.0115, MOUTH_Z - 0.0078))
    TX, TY, TZ = 0.0064, 0.0042, 0.0020
    TU, TV = 20, 10
    tgrid = []
    for iv in range(TV + 1):
        phi = -math.pi / 2 + math.pi * iv / TV
        row = []
        for iu in range(TU):
            th = 2 * math.pi * iu / TU
            p_l = t_c + Vector((TX * math.cos(phi) * math.cos(th), TY * math.cos(phi) * math.sin(th), TZ * math.sin(phi)))
            vi = add_v(p_l + HP, (0.5, 0.5), ('oral', 'tongue'))
            row.append(vi)
        tgrid.append(row)
    for iv in range(TV):
        for iu in range(TU):
            iu2 = (iu + 1) % TU
            quad = (tgrid[iv][iu], tgrid[iv][iu2], tgrid[iv + 1][iu2], tgrid[iv + 1][iu])
            fc = sum((Vector(verts[q]) for q in quad), Vector((0, 0, 0))) * 0.25 - (t_c + HP)
            add_face(quad, MAT_TONGUE, fc)

    ORAL_CLEAR = {'cavity': 0.0022, 'teethU': 0.0045, 'teethL': 0.0045, 'tongue': 0.0065}
    for _vi in range(len(verts)):
        if kinds[_vi][0] == 'oral':
            _pl = Vector(verts[_vi]) - HP
            _ymin = skin_y_local(_pl.x, _pl.z) + ORAL_CLEAR[kinds[_vi][1]]
            if _pl.y < _ymin:
                _pl.y = _ymin
                verts[_vi] = tuple(_pl + HP)

    head_obj = cg.make_obj(
        'Head', verts, faces, uvs=uvs, mats=[mats['skin'], mats['lash'], mats['cavity'], mats['teeth'], mats['tongue']],
        mat_indices=mat_idx, smooth=True,
    )
    head_obj.data.materials[MAT_CAVITY].use_backface_culling = False  # single-sided bowl with inward normals
    # Explicitly ensure doubleSided False in glTF while keeping inward-facing normals:
    # (use_backface_culling=True exports single-sided, normals already point into bowl interior)
    head_obj.data.materials[MAT_CAVITY].use_backface_culling = True

    # Per-loop UV islands for side/back head skin shell: keep face features only on front face UV island,
    # map all side/back skin loops to pure clean skin strip u in [0.03, 0.06] (zero cross-mouth UV stretch).
    uv_layer = head_obj.data.uv_layers.active
    if uv_layer is None:
        uv_layer = head_obj.data.uv_layers.new(name='UVMap')
    for poly in head_obj.data.polygons:
        v_ids = list(poly.vertices)
        if not all(kinds[v][0] == 'skin' for v in v_ids):
            continue
        # Compute mean local position to distinguish front face vs side/back
        c_l = sum((Vector(head_obj.data.vertices[v].co) - HP for v in v_ids), Vector((0, 0, 0))) * (1.0 / len(v_ids))
        is_front_face_island = (c_l.y < -0.024 and abs(c_l.x) < 0.043 and -0.034 < c_l.z < 0.060)
        for li in poly.loop_indices:
            vi = head_obj.data.loops[li].vertex_index
            vc_l = Vector(head_obj.data.vertices[vi].co) - HP
            if is_front_face_island:
                uv_layer.data[li].uv = uv_from_xz(vc_l.x, vc_l.z)
            else:
                # Pure clean skin strip on far left of face texture (u~0.045 -> x_tex=-0.073m, zero features)
                u_clean = 0.043 + 0.004 * math.sin(vc_l.z * 25.0)
                v_clean = max(0.05, min(0.95, 0.5 + (vc_l.z - UV_Z_OFFSET) / UV_Z_SPAN))
                uv_layer.data[li].uv = (u_clean, v_clean)

    # Build all 19 shape keys on unified mesh
    head_obj.shape_key_add(name='Basis', from_mix=False)
    basis = [v.co.copy() for v in head_obj.data.vertices]
    basis_local = [v - HP for v in basis]
    for mname in MORPH_NAMES:
        kb = head_obj.shape_key_add(name=mname, from_mix=False)
        kb.slider_min = 0.0
        kb.slider_max = 1.0
        for vi in range(len(basis)):
            d = vertex_delta_for(kinds[vi], basis_local[vi], mname)
            if d.length < 1e-9:
                kb.data[vi].co = basis[vi]
                continue
            p_new = basis[vi] + d
            k = kinds[vi][0]
            if k in ('lid', 'lash', 'lashline'):
                sx = kinds[vi][1]
                if mname in ('eyeBlinkLeft', 'eyeBlinkRight', 'eyeWide', 'eyeSquint', 'cheekSquint'):
                    pl = guard_eyeball_local(p_new - HP, sx, margin=0.0001)
                    p_new = pl + HP
            if k in ('lid', 'lip') and d.length > 1e-7:
                u_val = kinds[vi][3] if k == 'lid' else kinds[vi][2]
                pl = p_new - HP
                y_lim = skin_y_local(pl.x, pl.z) - (0.00080 * (1.0 - u_val ** 3) + 0.00020)
                if pl.y > y_lim:
                    pl.y = y_lim
                    p_new = pl + HP
            if k == 'oral':
                pl = p_new - HP
                # Every oral part (bowl, teeth, tongue) stays strictly deeper (+Y) than deformed face skin
                sd = skin_delta(mname, pl)
                y_inside_min = skin_y_local(pl.x, pl.z) + sd.y + ORAL_CLEAR[kinds[vi][1]]
                if pl.y < y_inside_min:
                    pl.y = y_inside_min
                    p_new = pl + HP
            kb.data[vi].co = p_new
        kb.value = 0.0

    meta = {
        'lid_owners': lid_owners,
        'mouth_owners': mouth_owners,
        'kinds': kinds,
        'mat_lash': MAT_LASH,
        'mat_teeth': MAT_TEETH,
        'mat_cavity': MAT_CAVITY,
    }
    return head_obj, meta


def add_lash_strand(sx, th0, is_low, r0, segs_t, add_v, verts, faces, mat_idx, mi):
    SID = 5
    rows = []
    centers = []
    for i in range(segs_t + 1):
        t = i / segs_t
        row = []
        for j in range(SID):
            a = 2 * math.pi * j / SID
            pl = strand_vert_local(sx, th0, t, a, r0, is_low, 'neutral')
            vi = add_v(pl + HP, (0.5, 0.5), ('lash', sx, th0, t, a, r0, is_low))
            row.append(vi)
        rows.append(row)
        centers.append(sum((Vector(verts[v]) for v in row), Vector((0, 0, 0))) * (1.0 / SID))
    for i in range(segs_t):
        for j in range(SID):
            j2 = (j + 1) % SID
            quad = (rows[i][j], rows[i][j2], rows[i + 1][j2], rows[i + 1][j])
            v0, v1, v3 = Vector(verts[quad[0]]), Vector(verts[quad[1]]), Vector(verts[quad[3]])
            n = (v1 - v0).cross(v3 - v0)
            fc = (v0 + Vector(verts[quad[1]]) + Vector(verts[quad[2]]) + v3) * 0.25
            axis_mid = (centers[i] + centers[i + 1]) * 0.5
            if n.dot(fc - axis_mid) < 0:
                quad = (quad[0], quad[3], quad[2], quad[1])
            faces.append(quad)
            mat_idx.append(mi)
    # Close tiny tip with triangle fan to apex
    tip_ring = rows[-1]
    tip_c = add_v(centers[-1] + (centers[-1] - centers[-2]).normalized() * 0.00004, (0.5, 0.5), ('lash', sx, th0, 1.0, 0.0, r0, is_low))
    for j in range(SID):
        j2 = (j + 1) % SID
        tri = (tip_ring[j], tip_ring[j2], tip_c)
        v0, v1, v2 = Vector(verts[tri[0]]), Vector(verts[tri[1]]), Vector(verts[tri[2]])
        n = (v1 - v0).cross(v2 - v0)
        if n.dot(v2 - centers[-1]) < 0:
            tri = (tip_ring[j], tip_c, tip_ring[j2])
        faces.append(tri)
        mat_idx.append(mi)


def add_tube_faces(rows, sides, verts, faces, mat_idx, mi, cap_ends=False):
    nR = len(rows)
    centers = [sum((Vector(verts[v]) for v in r), Vector((0, 0, 0))) * (1.0 / sides) for r in rows]
    for i in range(nR - 1):
        r0 = rows[i]
        r1 = rows[i + 1]
        axis_mid = (centers[i] + centers[i + 1]) * 0.5
        for j in range(sides):
            j2 = (j + 1) % sides
            quad = (r0[j], r0[j2], r1[j2], r1[j])
            v0, v1, v3 = Vector(verts[quad[0]]), Vector(verts[quad[1]]), Vector(verts[quad[3]])
            n = (v1 - v0).cross(v3 - v0)
            fc = (v0 + Vector(verts[quad[1]]) + Vector(verts[quad[2]]) + v3) * 0.25
            if n.dot(fc - axis_mid) < 0:
                quad = (quad[0], quad[3], quad[2], quad[1])
            faces.append(quad)
            mat_idx.append(mi)
    if cap_ends:
        for r, sign in ((rows[0], -1), (rows[-1], 1)):
            idx_c = len(verts)
            # caller uses only preallocated vertices for morph-indexed meshes; avoid adding unowned vertex
            pass


def build_eyeball(side, mat):
    sx = 1.0 if side == 'L' else -1.0
    EC_w = eyeball_center_local(sx) + HP

    def custom_uv(d):
        cphi = max(-1.0, min(1.0, -d.y))
        phi = math.acos(cphi)
        horiz = math.hypot(d.x, d.z)
        if horiz < 1e-6:
            return (0.5, 0.5)
        ca, sa = d.x / horiz, d.z / horiz
        if phi <= PHI_IRIS:
            r_uv = (phi / PHI_IRIS) * 0.31
        else:
            # Outside iris: compress all outer sphere UVs into a narrow clean sclera ring (0.31..0.328) -> zero wrap!
            t_s = smoothstep(PHI_IRIS, PHI_IRIS + 0.55, phi)
            r_uv = 0.31 + 0.018 * t_s
        return (0.5 + r_uv * ca, 0.5 + r_uv * sa)

    return cg.sphere_uv('Eye_' + side, EC_w, R_EYE, seg_u=56, seg_v=36, custom_uv=custom_uv, mats=mat)


def make_head_materials():
    skin_mat = cg.pbr_material('Mat_FaceSkin', color=(1, 1, 1), roughness=0.46, tex_path=TEX_DIR + '/face_tex.png', subsurface=0.16, coat=0.05)
    skin_mat.node_tree.nodes['Principled BSDF'].inputs['Subsurface Scale'].default_value = 0.0018
    skin_mat.node_tree.nodes['Principled BSDF'].inputs['Subsurface Radius'].default_value = (1.0, 0.45, 0.34)
    lash_mat = cg.pbr_material('Mat_Lash', color=(0.026, 0.011, 0.020), roughness=0.36)
    cavity_mat = cg.pbr_material('Mat_MouthInner', color=(0.070, 0.010, 0.020), roughness=0.92)
    cavity_mat.use_backface_culling = True
    teeth_mat = cg.pbr_material('Mat_Teeth', color=(0.72, 0.68, 0.64), roughness=0.32, subsurface=0.05)
    tongue_mat = cg.pbr_material('Mat_Tongue', color=(0.42, 0.11, 0.14), roughness=0.45, subsurface=0.10)
    irisL_mat = cg.pbr_material('Mat_IrisLeftViolet', color=(1, 1, 1), roughness=0.14, tex_path=TEX_DIR + '/iris_charL_violet.png', coat=0.55)
    irisR_mat = cg.pbr_material('Mat_IrisRightIce', color=(1, 1, 1), roughness=0.14, tex_path=TEX_DIR + '/iris_charR_iceblue.png', coat=0.55)
    for m in (irisL_mat, irisR_mat):
        m.node_tree.nodes['Principled BSDF'].inputs['Coat Roughness'].default_value = 0.11
    hair_mat = cg.pbr_material(
        'Mat_HairLilac', color=(1, 1, 1), roughness=0.34, metallic=0.0, coat=0.08,
        sheen=0.30, sheen_color=(0.86, 0.80, 1.0), use_vertex_color=True,
    )
    return {
        'skin': skin_mat, 'lash': lash_mat, 'cavity': cavity_mat, 'teeth': teeth_mat, 'tongue': tongue_mat,
        'irisL': irisL_mat, 'irisR': irisR_mat, 'hair': hair_mat,
    }


# ---------------- Verified closed-ring meridian hair system ----------------

def smooth01(e0, e1, x):
    return smoothstep(e0, e1, x)


def outer_skull_r6(th, zl):
    # Exact formula used in pure-Python full-grid verification
    zc = max(-0.0415, min(0.129, zl))
    rx, ryf, ryb = cg.interp_profile(HEAD_PROFILE, zc)
    w_b = smoothstep(0.2, -0.2, math.cos(th))
    ry = ryf * (1.0 - w_b) + ryb * w_b
    sa = abs(math.sin(th))
    ca = abs(math.cos(th))
    r6 = (sa ** 6 / (rx ** 6) + ca ** 6 / (ry ** 6)) ** (-1.0 / 6.0)
    return r6 + 0.0065


N_CAP_FLUTES = 26


def _cap_surface(th, u):
    # Internal support cap strictly INSIDE outer hair volume (offset radius smaller by >=3.5mm than outer floor)
    z_hl = _z_hl_cap_val(th)
    z = z_hl + (0.128 - z_hl) * math.sin(u * math.pi * 0.5)
    r = outer_skull_r6(th, z) - 0.0040  # smaller than outer floor (outer floor = r6+0.0065+0.004 -> 13mm gap!)
    flute = 0.0008 * math.cos(N_CAP_FLUTES * (th - 0.25 * u * math.sin(th)))
    n = Vector((math.sin(th) * (1.0 - 0.5 * u), -math.cos(th) * (1.0 - 0.5 * u), 0.6 * u)).normalized()
    p = Vector((r * math.sin(th), -r * math.cos(th), z)) + n * (0.002 + flute)
    return p, n


def _z_hl_cap_val(th):
    return 0.012 + 0.057 * math.cos(th) + 0.011 * math.cos(th) ** 2


def hair_cap_point_clean(th, u):
    p, n_sk = _cap_surface(th, u)
    u_lo, u_hi = max(0.0, u - 0.003), min(1.0, u + 0.003)
    p_u = _cap_surface(th, u_hi)[0] - _cap_surface(th, u_lo)[0]
    p_th = _cap_surface(th + 0.003, u)[0] - _cap_surface(th - 0.003, u)[0]
    n = p_th.cross(p_u)
    if n.length < 1e-10:
        n = n_sk
    n.normalize()
    if n.dot(p - Vector((0.0, 0.0, 0.04))) < 0:
        n = -n
    return p, n, _z_hl_cap_val(th)


def eye_ellipse_q(x_l, z_l):
    rx_p = HALF_W * 1.15
    rz_p = 0.0102
    return min(math.sqrt(((x_l - sx * EYE_X) / rx_p) ** 2 + ((z_l - EYE_Z) / rz_p) ** 2) for sx in (1.0, -1.0))


def hair_base_color(tt):
    root_c = Vector((0.44, 0.37, 0.66))
    mid_c = Vector((0.628, 0.552, 0.838))  # #CFC4EC linear
    tip_c = Vector((0.75, 0.68, 0.93))
    if tt < 0.40:
        return root_c.lerp(mid_c, smoothstep(0.0, 0.40, tt))
    return mid_c.lerp(tip_c, smoothstep(0.40, 1.0, tt))


def build_hair(hair_mat):
    hv = []
    hf = []
    hvc = []

    def add_v(p_local, col):
        vi = len(hv)
        hv.append(tuple(p_local + HP))
        hvc.append((min(1.0, col.x), min(1.0, col.y), min(1.0, col.z)))
        return vi

    # 1) Internal fluted support cap (completely enclosed by outer hair sheet; closes top crown volume)
    NA_C = 104
    NR_C = 24
    cap_rows = []
    for j in range(NR_C):
        u = j / NR_C
        row = []
        for i in range(NA_C):
            th = -math.pi + 2 * math.pi * i / NA_C
            p, n, _ = hair_cap_point_clean(th, u)
            bc = hair_base_color(0.35 + 0.25 * u) * (0.96 + 0.05 * math.cos(N_CAP_FLUTES * th))
            row.append(add_v(p, bc))
        cap_rows.append(row)
    for j in range(NR_C - 1):
        for i in range(NA_C):
            i2 = (i + 1) % NA_C
            quad = (cap_rows[j][i], cap_rows[j][i2], cap_rows[j + 1][i2], cap_rows[j + 1][i])
            v0, v1, v3 = Vector(hv[quad[0]]), Vector(hv[quad[1]]), Vector(hv[quad[3]])
            if (v1 - v0).cross(v3 - v0).dot(v0 - Vector((0.0, 0.0, HP.z + 0.04))) < 0:
                quad = (quad[0], quad[3], quad[2], quad[1])
            hf.append(quad)
    p_top = Vector((0.0, 0.0, 0.129))
    apex_c = add_v(p_top, hair_base_color(0.6))
    for i in range(NA_C):
        i2 = (i + 1) % NA_C
        tri = (cap_rows[-1][i], cap_rows[-1][i2], apex_c)
        v0, v1, v2 = Vector(hv[tri[0]]), Vector(hv[tri[1]]), Vector(hv[tri[2]])
        if (v1 - v0).cross(v2 - v0).z < 0:
            tri = (cap_rows[-1][i], apex_c, cap_rows[-1][i2])
        hf.append(tri)

    # 2) Verified analytic bottom z_b(th) and outer meridian radius r(th,t)
    TH_EL = 0.74
    DTH = 0.28
    Z_ELBOW = 0.050

    def bottom_z(a):
        if a <= TH_EL:
            return 0.083 + (Z_ELBOW - 0.083) * smooth01(0.0, TH_EL, a)
        w = smooth01(TH_EL, TH_EL + DTH, a)
        return Z_ELBOW + (-0.256 - Z_ELBOW) * w

    def meridian_rtz(th, t):
        zr = 0.121
        a = abs(th)
        zb = bottom_z(a)
        z = zr + (zb - zr) * t  # dz/dt = zb - zr < -0.03 strictly negative everywhere -> NO fold!
        r = outer_skull_r6(th, z) + 0.004
        r += 0.006 * smooth01(0.3, 1.0, t) * smooth01(TH_EL * 0.8, 1.6, a)
        # Soft longitudinal flutes (integer 26 around closed 2pi -> seamless!)
        ph = N_CAP_FLUTES * th + 0.40 * t * math.sin(2.0 * th)
        flute = 0.0011 * math.cos(ph) * (math.sin(math.pi * (0.12 + 0.82 * t)) ** 0.6)
        r += flute
        return r, z, ph

    # Verify on actual formula before mesh generation
    NA_H = 208
    NB_H = 46
    min_q_grid = 1e9
    worst_info = None
    for i in range(NA_H):
        th = -math.pi + 2 * math.pi * i / NA_H
        for j in range(NB_H + 1):
            r, z, _ = meridian_rtz(th, j / NB_H)
            y_local = -r * math.cos(th)
            q = eye_ellipse_q(r * math.sin(th), z) if y_local < -0.025 else 99.0
            if q < min_q_grid:
                min_q_grid = q
                worst_info = (round(th,4), j/NB_H, round(r*math.sin(th),5), round(z,5), round(r,5))
    print('VERIFIED_GRID_MIN_EYE_Q =', round(min_q_grid, 4), 'worst=', worst_info, flush=True)
    assert min_q_grid >= 1.15, f'Verified meridian grid intrudes eye zone: {min_q_grid}'

    ring_idx = []
    for j in range(NB_H + 1):
        t = j / NB_H
        row = []
        for i in range(NA_H):
            th = -math.pi + 2 * math.pi * i / NA_H
            r, z, ph = meridian_rtz(th, t)
            pos_local = Vector((r * math.sin(th), -r * math.cos(th), z))
            n_hint = Vector((math.sin(th), -math.cos(th), 0.16 * (1.0 - t))).normalized()
            tone = 0.95 + 0.055 * math.cos(ph)
            bc = hair_base_color(t) * tone
            row.append(add_v(pos_local, bc))
        ring_idx.append(row)

    for j in range(NB_H):
        for i in range(NA_H):
            i2 = (i + 1) % NA_H
            quad = (ring_idx[j][i], ring_idx[j][i2], ring_idx[j + 1][i2], ring_idx[j + 1][i])
            v0, v1, v3 = Vector(hv[quad[0]]), Vector(hv[quad[1]]), Vector(hv[quad[3]])
            nrm = (v1 - v0).cross(v3 - v0)
            fc = (v0 + Vector(hv[quad[1]]) + Vector(hv[quad[2]]) + v3) * 0.25 - HP
            out_dir = Vector((fc.x, fc.y, 0.05 * fc.z))
            if nrm.dot(out_dir) < 0:
                quad = (quad[0], quad[3], quad[2], quad[1])
            hf.append(quad)

    hair_obj = cg.make_obj('HeroineHair', hv, hf, vcols=hvc, mats=hair_mat, smooth=True)
    return hair_obj
