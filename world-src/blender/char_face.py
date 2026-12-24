"""Head + seamless neck + stitched eyelid annuli + 3D lashes + mouth interior + 19 FACS morphs.
Coordinates: Blender world Z-up; character faces -Y; +X is character left.
HP is the head bone rest head world position. Head-local coords: p_l = p_world - HP.
UV on skin: u = 0.5 + x_l / 0.16, v = 0.5 + (z_l - 0.02) / 0.24 (matches face_tex.png).
"""
import sys
import math
import numpy as np
import bpy
from mathutils import Vector

ROOT = 'd:/Codebuddy作品/作品集/world-src'
BL_DIR = 'd:/Codebuddy作品/作品集/world-src/blender'
for p in (ROOT, BL_DIR):
    if p not in sys.path:
        sys.path.insert(0, p)

from char_geom import make_obj, pbr_material, sphere_uv, TEX_DIR
from eye_curve_spec import (
    EYE_X, EYE_ZL, HALF_W, EYE_R, IRIS_CHORD_R, phi_iris,
    dz_up, dz_low, dz_closed, mouth_seam_z, MOUTH_HALF_W,
)

HP = Vector((0.0, 0.010, 1.505))
EYE_YL = -0.0670
R_LID = 0.01275
R_SKIN_W = 0.0145
PHI_IRIS = phi_iris()

MORPH_NAMES = [
    'browInnerUp', 'browOuterUp', 'browDown', 'eyeWide', 'cheekSquint', 'eyeSquint',
    'eyeBlinkLeft', 'eyeBlinkRight', 'mouthSmileLeft', 'mouthSmileRight',
    'mouthDimple', 'mouthFrown', 'mouthPucker', 'lipPress', 'lipsPart', 'jawOpen',
    'chinRaise', 'noseSneer', 'mouthStretch',
]


def gsmooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0 + 1e-9), 0.0, 1.0)
    return t * t * (3 - 2 * t)


HEAD_PROFILE = np.array([
    [-0.170, 0.0470, -0.0170, 0.044, 0.023],
    [-0.150, 0.0360, -0.0090, 0.036, 0.020],
    [-0.120, 0.0290, -0.0135, 0.030, 0.015],
    [-0.098, 0.0298, -0.0200, 0.034, 0.011],
    [-0.085, 0.0345, -0.0360, 0.045, 0.007],
    [-0.075, 0.0360, -0.0620, 0.053, 0.002],
    [-0.069, 0.0410, -0.0720, 0.063, 0.000],
    [-0.058, 0.0500, -0.0795, 0.073, 0.000],
    [-0.040, 0.0575, -0.0815, 0.081, 0.000],
    [-0.034, 0.0615, -0.0818, 0.083, 0.000],
    [-0.015, 0.0665, -0.0818, 0.088, 0.000],
    [0.004, 0.0695, -0.0802, 0.090, 0.000],
    [0.031, 0.0710, -0.0795, 0.092, 0.000],
    [0.050, 0.0705, -0.0820, 0.093, 0.000],
    [0.075, 0.0685, -0.0822, 0.093, 0.000],
    [0.105, 0.0615, -0.0745, 0.088, 0.000],
    [0.130, 0.0480, -0.0530, 0.066, 0.000],
    [0.146, 0.0300, -0.0330, 0.042, 0.000],
    [0.154, 0.0100, -0.0120, 0.014, 0.000],
    [0.156, 0.0015, -0.0015, 0.002, 0.000],
], dtype=np.float64)

P_EXP = 0.72


def profile_cols(zl_scalar):
    zs = HEAD_PROFILE[:, 0]
    z = float(np.clip(zl_scalar, zs[0], zs[-1]))
    n = len(zs)
    idx = max(0, min(n - 2, int(np.searchsorted(zs, z) - 1)))
    t = (z - zs[idx]) / max(1e-9, zs[idx + 1] - zs[idx])
    out = []
    for c in range(1, 5):
        p0 = HEAD_PROFILE[max(0, idx - 1), c]
        p1 = HEAD_PROFILE[idx, c]
        p2 = HEAD_PROFILE[idx + 1, c]
        p3 = HEAD_PROFILE[min(n - 1, idx + 2), c]
        val = 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3)
        out.append(val)
    return out


def gauss2(x, z, cx, cz, sx, sz):
    return np.exp(-(((x - cx) / sx) ** 2 + ((z - cz) / sz) ** 2))


def base_skin_y_local(x, zl):
    rx, yf, yb, yc = profile_cols(zl)
    ryf = max(1e-5, yc - yf)
    ratio = np.clip(np.abs(x) / max(rx, 1e-6), 0.0, 0.9999)
    st = ratio ** (1.0 / P_EXP)
    ct = np.sqrt(max(0.0, 1.0 - st * st)) ** P_EXP
    y0 = yc - ryf * ct
    fm = gsmooth(0.02, 0.45, ct)

    bridge = (0.0072 * np.exp(-((zl - 0.014) / 0.020) ** 2) + 0.0112 * np.exp(-((zl + 0.0148) / 0.0090) ** 2))
    bridge *= (1.0 - 0.30 * np.exp(-((zl - 0.032) / 0.006) ** 2))
    nose = bridge * np.exp(-(x / 0.0060) ** 2)
    tip_round = 0.0038 * gauss2(x, zl, 0.0, -0.0155, 0.0056, 0.0046)
    alar = 0.0034 * gauss2(np.abs(x), zl, 0.0084, -0.0135, 0.0036, 0.0040)

    xs_norm = np.abs(x) / MOUTH_HALF_W
    seam = mouth_seam_z(x)
    up_lip = 0.0025 * np.exp(-(np.clip(xs_norm, 0, 1.4) ** 2.4)) * np.exp(-((zl - (seam + 0.0026)) / 0.0038) ** 2)
    low_lip = 0.0033 * np.exp(-(np.clip(xs_norm, 0, 1.4) ** 2.4)) * np.exp(-((zl - (seam - 0.0034)) / 0.0042) ** 2)
    lip_seam_in = 0.0005 * np.exp(-((zl - seam) / 0.0008) ** 2) * np.exp(-(xs_norm ** 4))

    chin_pad = 0.0024 * gauss2(x, zl, 0.0, -0.0615, 0.0135, 0.0070)
    cheek = 0.0024 * gauss2(np.abs(x), zl, 0.038, -0.002, 0.016, 0.013)
    brow_ridge = 0.0018 * gauss2(np.abs(x), zl, 0.027, 0.049, 0.020, 0.0065)
    nostril_in = 0.0009 * gauss2(np.abs(x), zl, 0.0056, -0.0168, 0.0026, 0.0018)

    dy = fm * (-nose - tip_round - alar - up_lip - low_lip - chin_pad - cheek - brow_ridge + lip_seam_in + nostril_in)
    y = y0 + dy

    for sx in (1.0, -1.0):
        dx = x - sx * EYE_X
        dz = zl - EYE_ZL
        r_xy = np.sqrt(dx * dx + dz * dz)
        y_wrap = EYE_YL - np.sqrt(np.maximum(R_SKIN_W * R_SKIN_W - dx * dx - dz * dz, 0.000002))
        w_wrap = 1.0 - gsmooth(0.0185, 0.033, r_xy)
        y = y * (1.0 - w_wrap) + np.minimum(y, y_wrap) * w_wrap
    return y


def loop_signed_area_xz(pts):
    x, z = pts[:, 0], pts[:, 1]
    return 0.5 * float(np.sum(x * np.roll(z, -1) - np.roll(x, -1) * z))


def dense_almond_poly(cx, n_per_half=240):
    us_low = np.linspace(-HALF_W, HALF_W, n_per_half)
    pts = [(cx + u, EYE_ZL + dz_low(u / HALF_W)) for u in us_low]
    us_up = np.linspace(HALF_W, -HALF_W, n_per_half)
    pts += [(cx + u, EYE_ZL + dz_up(u / HALF_W)) for u in us_up]
    arr = np.array(pts, dtype=np.float64)
    if loop_signed_area_xz(arr) < 0:
        arr = arr[::-1]
    imin = int(np.argmin(arr[:, 1]))
    return np.roll(arr, -imin, axis=0)


def resample_closed(pts, n_out):
    closed = np.vstack([pts, pts[:1]])
    seg = np.linalg.norm(np.diff(closed, axis=0), axis=1)
    cum = np.concatenate([[0.0], np.cumsum(seg)])
    targets = np.linspace(0, cum[-1], n_out, endpoint=False)
    return np.stack([np.interp(targets, cum, closed[:, 0]), np.interp(targets, cum, closed[:, 1])], axis=1)


def inner_margin_on_sphere(x_local, cx, z_local):
    dx = np.clip(x_local - cx, -R_LID * 0.985, R_LID * 0.985)
    dz = np.clip(z_local - EYE_ZL, -R_LID * 0.98, R_LID * 0.98)
    rem = max(1e-7, R_LID * R_LID - dx * dx - dz * dz)
    return np.array([cx + dx, EYE_YL - math.sqrt(rem), EYE_ZL + dz], dtype=np.float64)


def best_cyclic_align(cand, ref):
    best_err, best_sh = None, None
    for k in range(len(cand)):
        sh = np.roll(cand, -k, axis=0)
        err = float(np.sum((sh - ref) ** 2))
        if best_err is None or err < best_err:
            best_err, best_sh = err, sh
    return best_sh


def eval_lash_point(role, mode):
    sx = role['sx']
    s = role['s_root']
    t = role['t']
    can = max(0.0, 1 - s * s)
    if role['kind'] == 'lash_up':
        if mode == 'blink':
            dz = dz_closed(s)
        elif mode == 'wide':
            dz = dz_up(s) + 0.0023 * (can ** 0.72)
        elif mode == 'squint':
            dz = dz_up(s) - 0.0018 * (can ** 0.72)
        else:
            dz = dz_up(s)
        margin_p = inner_margin_on_sphere(sx * EYE_X + sx * s * HALF_W, sx * EYE_X, EYE_ZL + dz)
        n_out = margin_p - np.array([sx * EYE_X, EYE_YL, EYE_ZL])
        n_out /= np.linalg.norm(n_out)
        root = margin_p + n_out * 0.00030
        length = role['length']
        flick = role['flick']
        s2 = s + 0.03 if s < 0.95 else s - 0.03
        t_dir_x = sx * (s2 - s) * HALF_W
        t_dir_z = (dz_up(s2) - dz_up(s)) if mode == 'basis' else 0.0
        tl = math.hypot(t_dir_x, t_dir_z)
        tx, tz = (t_dir_x / tl, t_dir_z / tl) if tl > 1e-7 else (sx, 0.0)
        wx, wz = -tz, tx
        oy = -length * 0.50 * math.sin(t * 1.7) - 0.00015
        oz = length * (0.95 * t - 0.25 * t * t)
        ox = sx * (flick * (t ** 1.5) + 0.0003 * t)
        center = np.array([root[0] + ox, root[1] + oy, root[2] + oz])
        return center + np.array([wx, 0.0, wz]) * (role['w_half'] * role['side'])
    else:
        if mode == 'blink':
            dz = dz_closed(s)
        elif mode == 'squint':
            dz = dz_low(s) + 0.0013 * (can ** 0.82)
        else:
            dz = dz_low(s)
        margin_p = inner_margin_on_sphere(sx * EYE_X + sx * s * HALF_W, sx * EYE_X, EYE_ZL + dz)
        n_out = margin_p - np.array([sx * EYE_X, EYE_YL, EYE_ZL])
        n_out /= np.linalg.norm(n_out)
        root = margin_p + n_out * 0.00022
        length = role['length']
        center = np.array([root[0] + sx * 0.0008 * t * t, root[1] - 0.00055 * math.sin(t * 1.8), root[2] - length * 0.92 * t])
        return center + np.array([role['w_half'] * role['side'], 0.0, 0.0])


def build_head_geometry():
    TH_F = 1.22
    thetas = list(np.linspace(-TH_F, TH_F, 75)[:-1])
    thetas += list(np.linspace(TH_F, 2 * math.pi - TH_F, 27)[:-1])
    N = len(thetas)

    z_parts = [
        np.linspace(-0.168, -0.078, 19)[:-1],
        np.linspace(-0.078, -0.062, 8)[:-1],
        np.linspace(-0.062, -0.018, 25)[:-1],
        np.linspace(-0.018, 0.048, 43)[:-1],
        np.linspace(0.048, 0.070, 11)[:-1],
        np.linspace(0.070, 0.156, 25),
    ]
    zs = np.concatenate(z_parts)
    nR = len(zs)

    grid_pos = np.zeros((nR, N, 3), dtype=np.float64)
    grid_uv = np.zeros((nR, N, 2), dtype=np.float64)
    for j, zl in enumerate(zs):
        rx, yf, yb, yc = profile_cols(zl)
        ryf = yc - yf
        for i, th in enumerate(thetas):
            st, ct = math.sin(th), math.cos(th)
            sx = math.copysign(abs(st) ** P_EXP, st) if abs(st) > 1e-12 else 0.0
            cs = math.copysign(abs(ct) ** P_EXP, ct) if abs(ct) > 1e-12 else 0.0
            x = rx * sx
            y = yc - (ryf if ct >= 0 else yb) * cs
            fm = gsmooth(-0.15, 0.35, ct)
            if fm > 1e-5:
                y_sculpt = base_skin_y_local(x, zl)
                y = y * (1 - fm) + y_sculpt * fm
            grid_pos[j, i] = (x, y, zl)
            grid_uv[j, i] = (min(0.96, max(0.04, 0.5 + x / 0.16)), min(0.96, max(0.04, 0.5 + (zl - 0.02) / 0.24)))

    eye_holes = []
    rx0 = profile_cols(EYE_ZL)[0]
    def gx(ii):
        st = math.sin(thetas[ii])
        return rx0 * math.copysign(abs(st) ** P_EXP, st)
    for sx in (1.0, -1.0):
        best = None
        for i_lo in range(4, 72):
            for i_hi in range(i_lo + 16, 74):
                lo_x, hi_x = min(gx(i_lo), gx(i_hi)), max(gx(i_lo), gx(i_hi))
                if lo_x <= EYE_X - 0.0205 and hi_x >= EYE_X + 0.0205:
                    score = (i_hi - i_lo) + abs(lo_x - (EYE_X - 0.021)) * 500
                    if best is None or score < best[0]:
                        best = (score, i_lo, i_hi)
        _, i_lo, i_hi = best
        js = [j for j in range(nR) if abs(zs[j] - EYE_ZL) < 0.0160]
        j_lo, j_hi = min(js), max(js)
        eye_holes.append({'i_lo': i_lo, 'i_hi': i_hi, 'j_lo': j_lo, 'j_hi': j_hi, 'sx': sx})

    best_m = None
    rxm = profile_cols(-0.0342)[0]
    def gmx(ii):
        st = math.sin(thetas[ii])
        return rxm * math.copysign(abs(st) ** P_EXP, st)
    for i_lo in range(18, 50):
        for i_hi in range(i_lo + 8, 82 - i_lo):
            lo_x, hi_x = min(gmx(i_lo), gmx(i_hi)), max(gmx(i_lo), gmx(i_hi))
            if lo_x <= -0.0200 and hi_x >= 0.0200:
                score = (i_hi - i_lo) + abs(lo_x - (-0.0205)) * 500
                if best_m is None or score < best_m[0]:
                    best_m = (score, i_lo, i_hi)
    _, mi_lo, mi_hi = best_m
    mjs = [j for j in range(nR) if abs(zs[j] - (-0.0342)) < 0.0075]
    mj_lo, mj_hi = min(mjs), max(mjs)

    verts, uvs, faces, mat_ids, roles = [], [], [], [], []
    old_to_new = {}

    def add_grid_v(j, i):
        key = (j, i)
        if key not in old_to_new:
            old_to_new[key] = len(verts)
            verts.append(tuple(grid_pos[j, i] + np.array([HP.x, HP.y, HP.z])))
            uvs.append(tuple(grid_uv[j, i]))
            roles.append({'kind': 'skin'})
        return old_to_new[key]

    for j in range(nR - 1):
        for i in range(N):
            i2 = (i + 1) % N
            in_eye = any(eh['i_lo'] <= i < eh['i_hi'] and eh['j_lo'] <= j < eh['j_hi'] for eh in eye_holes)
            in_mouth = (mi_lo <= i < mi_hi and mj_lo <= j < mj_hi)
            if in_eye or in_mouth:
                continue
            a, b = add_grid_v(j, i), add_grid_v(j, i2)
            c, d = add_grid_v(j + 1, i2), add_grid_v(j + 1, i)
            va = np.array(verts[a]); vb = np.array(verts[b]); vd = np.array(verts[d])
            n = np.cross(vb - va, vd - va)
            outv = np.array([va[0], va[1] - HP.y, 0.0])
            if np.dot(n, outv) < 0:
                faces.append((a, d, c, b))
            else:
                faces.append((a, b, c, d))
            mat_ids.append(0)

    top_c_idx = len(verts)
    verts.append((0.0, HP.y + 0.002, zs[-1] + HP.z + 0.0004))
    uvs.append((0.5, 0.93))
    roles.append({'kind': 'skin'})
    for i in range(N):
        i2 = (i + 1) % N
        a = add_grid_v(nR - 1, i); b = add_grid_v(nR - 1, i2)
        faces.append((top_c_idx, b, a)); mat_ids.append(0)
    bot_c_idx = len(verts)
    verts.append((0.0, HP.y + 0.022, zs[0] + HP.z - 0.002))
    uvs.append((0.5, 0.05))
    roles.append({'kind': 'skin'})
    for i in range(N):
        i2 = (i + 1) % N
        a = add_grid_v(0, i); b = add_grid_v(0, i2)
        faces.append((bot_c_idx, a, b)); mat_ids.append(0)

    lid_morph_data = []
    for eh in eye_holes:
        sx = eh['sx']
        i_lo, i_hi, j_lo, j_hi = eh['i_lo'], eh['i_hi'], eh['j_lo'], eh['j_hi']
        EC = np.array([sx * EYE_X, EYE_YL, EYE_ZL], dtype=np.float64)

        perim_keys = []
        for i in range(i_lo, i_hi):
            perim_keys.append((j_lo, i))
        for j in range(j_lo, j_hi):
            perim_keys.append((j, i_hi))
        for i in range(i_hi, i_lo, -1):
            perim_keys.append((j_hi, i))
        for j in range(j_hi, j_lo, -1):
            perim_keys.append((j, i_lo))
        perim_pos_l = np.array([grid_pos[j, i] for (j, i) in perim_keys])
        perim_xz = perim_pos_l[:, [0, 2]].copy()
        if loop_signed_area_xz(perim_xz) < 0:
            perim_keys = perim_keys[::-1]
            perim_pos_l = np.array([grid_pos[j, i] for (j, i) in perim_keys])
            perim_xz = perim_pos_l[:, [0, 2]].copy()

        alm_dense = dense_almond_poly(sx * EYE_X)
        P = len(perim_keys)
        alm_xz = resample_closed(alm_dense, P)
        # Align perimeter cyclic shift AND orientation to minimize distance to almond
        best_err, best_keys, best_pos = None, None, None
        for rev in (False, True):
            pk = perim_keys[::-1] if rev else perim_keys
            pp = perim_pos_l[::-1] if rev else perim_pos_l
            px = perim_xz[::-1] if rev else perim_xz
            for k in range(P):
                sh = np.roll(px, -k, axis=0)
                err = float(np.sum((sh - alm_xz) ** 2))
                if best_err is None or err < best_err:
                    best_err = err
                    best_keys = pk[k:] + pk[:k]
                    best_pos = pp[k:] if k == 0 else np.roll(pp, -k, axis=0)
        perim_keys, perim_pos_l = best_keys, best_pos
        # Re-check perim_xz order matches perim_pos_l order
        perim_xz = perim_pos_l[:, [0, 2]]
        perim_idx = [add_grid_v(j, i) for (j, i) in perim_keys]

        alm_local = np.array([inner_margin_on_sphere(x, sx * EYE_X, z) for (x, z) in alm_xz])
        NR = 10
        ring_indices = [perim_idx]
        perim_r = np.linalg.norm(perim_pos_l - EC, axis=1)
        d_perim = (perim_pos_l - EC) / perim_r[:, None]
        d_alm = (alm_local - EC) / np.linalg.norm(alm_local - EC, axis=1)[:, None]
        for r in range(1, NR + 1):
            rf = r / NR
            rf_rad = 0.5 - 0.5 * math.cos(math.pi * rf)
            ring_vi = []
            for k in range(P):
                if r == NR:
                    p_l = alm_local[k].copy()
                else:
                    d = d_perim[k] * (1 - rf) + d_alm[k] * rf
                    d /= np.linalg.norm(d)
                    rad = perim_r[k] * (1 - rf_rad) + R_LID * rf_rad
                    p_l = EC + d * rad
                vi = len(verts)
                verts.append(tuple(p_l + np.array([HP.x, HP.y, HP.z])))
                uvs.append((min(0.96, max(0.04, 0.5 + p_l[0] / 0.16)), min(0.96, max(0.04, 0.5 + (p_l[2] - 0.02) / 0.24))))
                roles.append({'kind': 'lid_inner' if r == NR else 'lid_ring'})
                ring_vi.append(vi)
            ring_indices.append(ring_vi)

        lid_morph_data.append({
            'sx': sx, 'EC': EC, 'perim_pos_l': perim_pos_l, 'perim_r': perim_r,
            'd_perim': d_perim, 'alm_xz_basis': alm_xz, 'NR': NR, 'P': P, 'ring_vi': ring_indices,
        })

        for r in range(NR):
            r0, r1 = ring_indices[r], ring_indices[r + 1]
            for k in range(P):
                k2 = (k + 1) % P
                a, b, c, d = r0[k], r0[k2], r1[k2], r1[k]
                va, vb, vd = np.array(verts[a]), np.array(verts[b]), np.array(verts[d])
                n = np.cross(vb - va, vd - va)
                center_v = va - (EC + np.array([HP.x, HP.y, HP.z]))
                if np.dot(n, center_v) > 0:
                    faces.append((a, d, c, b))
                else:
                    faces.append((a, b, c, d))
                mat_ids.append(0)

        NL = 26
        for s_root in np.linspace(-0.78, 0.99, NL):
            s_n = (s_root + 1.0) * 0.5
            length = 0.0022 + 0.0028 * (s_n ** 0.85)
            flick = 0.0008 + 0.0028 * max(0.0, (s_root - 0.30) / 0.70) ** 1.3
            NT = 4
            base_idx = len(verts)
            for ti in range(NT + 1):
                t = ti / NT
                w_half = 0.00034 * ((1 - t) ** 1.1) + 0.00004
                for side in (-1.0, 1.0):
                    role = {'kind': 'lash_up', 'sx': sx, 's_root': float(s_root), 't': t, 'side': side,
                            'w_half': w_half, 'length': length, 'flick': flick}
                    roles.append(role)
                    p_l = eval_lash_point(role, 'basis')
                    verts.append(tuple(p_l + np.array([HP.x, HP.y, HP.z])))
                    uvs.append((0.5, 0.5))
            for ti in range(NT):
                a = base_idx + ti * 2
                faces.append((a, a + 1, a + 3, a + 2))
                mat_ids.append(3)

        for li, s_root in enumerate(np.linspace(0.10, 0.90, 7)):
            NT = 2
            base_idx = len(verts)
            for ti in range(NT + 1):
                t = ti / NT
                w_half = 0.00016 * ((1 - t) ** 1.1) + 0.00003
                for side in (-1.0, 1.0):
                    role = {'kind': 'lash_low', 'sx': sx, 's_root': float(s_root), 't': t, 'side': side,
                            'w_half': w_half, 'length': 0.0014 + 0.0006 * math.sin(li * 1.7)}
                    roles.append(role)
                    p_l = eval_lash_point(role, 'basis')
                    verts.append(tuple(p_l + np.array([HP.x, HP.y, HP.z])))
                    uvs.append((0.5, 0.5))
            for ti in range(NT):
                a = base_idx + ti * 2
                faces.append((a, a + 1, a + 3, a + 2))
                mat_ids.append(3)

    # Mouth annulus
    mi_loop_keys = []
    for i in range(mi_lo, mi_hi):
        mi_loop_keys.append((mj_lo, i))
    for j in range(mj_lo, mj_hi):
        mi_loop_keys.append((j, mi_hi))
    for i in range(mi_hi, mi_lo, -1):
        mi_loop_keys.append((mj_hi, i))
    for j in range(mj_hi, mj_lo, -1):
        mi_loop_keys.append((j, mi_lo))
    m_perim_l = np.array([grid_pos[j, i] for (j, i) in mi_loop_keys])
    m_xz = m_perim_l[:, [0, 2]].copy()
    if loop_signed_area_xz(m_xz) < 0:
        mi_loop_keys = mi_loop_keys[::-1]
        m_perim_l = np.array([grid_pos[j, i] for (j, i) in mi_loop_keys])
        m_xz = m_perim_l[:, [0, 2]].copy()

    MHW_SLIT = 0.0145
    lip_dense = []
    for x in np.linspace(-MHW_SLIT, MHW_SLIT, 120):
        can = max(0.0, 1 - (x / MHW_SLIT) ** 2)
        lip_dense.append((x, mouth_seam_z(x) - 0.00068 * (can ** 0.8)))
    for x in np.linspace(MHW_SLIT, -MHW_SLIT, 120):
        can = max(0.0, 1 - (x / MHW_SLIT) ** 2)
        lip_dense.append((x, mouth_seam_z(x) + 0.00060 * (can ** 0.8)))
    M_P = len(mi_loop_keys)
    lip_xz = resample_closed(np.array(lip_dense), M_P)
    best_err, best_keys, best_pos = None, None, None
    for rev in (False, True):
        pk = mi_loop_keys[::-1] if rev else mi_loop_keys
        pp = m_perim_l[::-1] if rev else m_perim_l
        for k in range(M_P):
            sh = np.roll(pp[:, [0, 2]], -k, axis=0)
            err = float(np.sum((sh - lip_xz) ** 2))
            if best_err is None or err < best_err:
                best_err = err
                best_keys = pk[k:] + pk[:k]
                best_pos = np.roll(pp, -k, axis=0)
    mi_loop_keys, m_perim_l = best_keys, best_pos
    m_idx0 = [add_grid_v(j, i) for (j, i) in mi_loop_keys]

    lip_alm = np.zeros((M_P, 3))
    for k, (xl, zl) in enumerate(lip_xz):
        lip_alm[k] = (xl, base_skin_y_local(xl, zl) + 0.0009, zl)

    MNR = 7
    m_rings = [m_idx0]
    for r in range(1, MNR + 1):
        rf = r / MNR
        rf_rad = 0.5 - 0.5 * math.cos(math.pi * rf)
        ring_v = []
        for k in range(M_P):
            p_l = lip_alm[k].copy() if r == MNR else (m_perim_l[k] * (1 - rf_rad) + lip_alm[k] * rf_rad)
            vi = len(verts)
            verts.append(tuple(p_l + np.array([HP.x, HP.y, HP.z])))
            uvs.append((min(0.96, max(0.04, 0.5 + p_l[0] / 0.16)), min(0.96, max(0.04, 0.5 + (p_l[2] - 0.02) / 0.24))))
            roles.append({'kind': 'lip_inner' if r == MNR else 'lip_ring'})
            ring_v.append(vi)
        m_rings.append(ring_v)
    for r in range(MNR):
        r0, r1 = m_rings[r], m_rings[r + 1]
        for k in range(M_P):
            k2 = (k + 1) % M_P
            a, b, c, d = r0[k], r0[k2], r1[k2], r1[k]
            va, vb, vd = np.array(verts[a]), np.array(verts[b]), np.array(verts[d])
            n = np.cross(vb - va, vd - va)
            if n[1] > 0:
                faces.append((a, d, c, b))
            else:
                faces.append((a, b, c, d))
            mat_ids.append(0)

    def add_box_ellipsoid(cx, cy, cz, rx, ry, rz, seg_u, seg_v, mat_id, role_kind):
        start = len(verts)
        for j in range(seg_v + 1):
            phi = -math.pi / 2 + math.pi * j / seg_v
            for i in range(seg_u + 1):
                th = 2 * math.pi * i / seg_u
                lx = rx * math.cos(phi) * math.sin(th)
                ly = -ry * math.cos(phi) * math.cos(th)
                lz = rz * math.sin(phi)
                px, py, pz = cx + lx, cy + ly, cz + lz
                verts.append((px + HP.x, py + HP.y, pz + HP.z))
                uvs.append((0.5, 0.5))
                roles.append({'kind': role_kind})
        stride = seg_u + 1
        for j in range(seg_v):
            for i in range(seg_u):
                a = start + j * stride + i
                faces.append((a, a + 1, a + stride + 1, a + stride))
                mat_ids.append(mat_id)

    add_box_ellipsoid(0.0, -0.0625, -0.0350, 0.0170, 0.0080, 0.0140, 24, 14, 1, 'mouth_static')

    def add_teeth_arc(z_center, y_front, move_with_jaw):
        NU, NV = 20, 3
        start = len(verts)
        kind = 'teeth_low' if move_with_jaw else 'teeth_up'
        for j in range(NV + 1):
            v = j / NV
            for i in range(NU + 1):
                u = -1.0 + 2.0 * i / NU
                x = u * 0.0112
                y = y_front + 0.0048 * (u * u)
                z = z_center - 0.0032 + v * 0.0064
                verts.append((x + HP.x, y + HP.y, z + HP.z))
                uvs.append((0.5, 0.5))
                roles.append({'kind': kind})
        stride = NU + 1
        for j in range(NV):
            for i in range(NU):
                a = start + j * stride + i
                faces.append((a, a + 1, a + stride + 1, a + stride))
                mat_ids.append(2)
    add_teeth_arc(-0.0324, -0.0745, False)
    add_teeth_arc(-0.0368, -0.0748, True)

    head_obj = make_obj('Head', verts, faces, uvs=uvs, smooth=True)
    skin_mat = pbr_material('SkinFace', color=(1, 1, 1), roughness=0.45, tex_path=TEX_DIR + '/face_tex.png',
                            subsurface=0.18, coat=0.12, sheen=0.06)
    skin_mat.node_tree.nodes['Principled BSDF'].inputs['Subsurface Scale'].default_value = 0.007
    dark_mat = pbr_material('MouthDark', color=(0.22, 0.045, 0.085), roughness=0.7)
    teeth_mat = pbr_material('Teeth', color=(0.98, 0.96, 0.94), roughness=0.25)
    teeth_mat.node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value = (0.9, 0.85, 0.85, 1)
    teeth_mat.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 0.06
    lash_mat = pbr_material('Lashes', color=(0.055, 0.030, 0.052), roughness=0.38, coat=0.12)
    lash_mat.use_backface_culling = False
    for m in (skin_mat, dark_mat, teeth_mat, lash_mat):
        head_obj.data.materials.append(m)
    for poly, mi in zip(head_obj.data.polygons, mat_ids):
        poly.material_index = mi

    arr_v = np.array(verts)
    print('Head bbox min', arr_v.min(axis=0).round(4).tolist(), 'max', arr_v.max(axis=0).round(4).tolist())
    meta = {'roles': roles, 'lid_rings': lid_morph_data, 'zs': zs, 'grid_pos': grid_pos}
    return head_obj, meta


def eye_ring_positions(info, mode):
    sx = info['sx']
    EC = info['EC']
    NR, P = info['NR'], info['P']
    d_perim = info['d_perim']
    perim_r = info['perim_r']

    poly = []
    if mode == 'blink':
        for u in np.linspace(-HALF_W, HALF_W, 240):
            sp = sx * u / HALF_W
            poly.append((sx * EYE_X + u, EYE_ZL + dz_closed(sp) - 0.00003))
        for u in np.linspace(HALF_W, -HALF_W, 240):
            sp = sx * u / HALF_W
            poly.append((sx * EYE_X + u, EYE_ZL + dz_closed(sp) + 0.00003))
    else:
        for u in np.linspace(-HALF_W, HALF_W, 240):
            sp = sx * u / HALF_W
            can = max(0.0, 1 - sp * sp)
            dz = dz_low(sp) + (0.0013 * (can ** 0.82) if mode == 'squint' else 0.0)
            poly.append((sx * EYE_X + u, EYE_ZL + dz))
        for u in np.linspace(HALF_W, -HALF_W, 240):
            sp = sx * u / HALF_W
            can = max(0.0, 1 - sp * sp)
            dz = dz_up(sp)
            if mode == 'wide':
                dz += 0.0023 * (can ** 0.72)
            elif mode == 'squint':
                dz -= 0.0018 * (can ** 0.72)
            poly.append((sx * EYE_X + u, EYE_ZL + dz))
    poly = np.array(poly)
    if loop_signed_area_xz(poly) < 0:
        poly = poly[::-1]
    alm_xz = resample_closed(poly, P)
    basis_ref = info['alm_xz_basis']
    best_err, best_alm = None, None
    for rev in (False, True):
        cand = alm_xz[::-1] if rev else alm_xz
        for k in range(P):
            sh = np.roll(cand, -k, axis=0)
            err = float(np.sum((sh - basis_ref) ** 2))
            if best_err is None or err < best_err:
                best_err, best_alm = err, sh
    alm_xz = best_alm
    alm = np.array([inner_margin_on_sphere(x, sx * EYE_X, z) for (x, z) in alm_xz])

    out = {}
    for r in range(1, NR + 1):
        rf = r / NR
        rf_rad = 0.5 - 0.5 * math.cos(math.pi * rf)
        pos_r = np.zeros((P, 3))
        for k in range(P):
            if r == NR:
                pos_r[k] = alm[k]
            else:
                va = alm[k] - EC
                da = va / np.linalg.norm(va)
                d = d_perim[k] * (1 - rf) + da * rf
                d /= np.linalg.norm(d)
                rad = perim_r[k] * (1 - rf_rad) + R_LID * rf_rad
                pos_r[k] = EC + d * rad
        out[r] = pos_r
    return out


def build_facs_morphs(head_obj, meta):
    head_obj.shape_key_add(name='Basis', from_mix=False)
    nV = len(head_obj.data.vertices)
    basis = np.zeros((nV, 3), dtype=np.float64)
    for i, v in enumerate(head_obj.data.vertices):
        basis[i] = (v.co.x - HP.x, v.co.y - HP.y, v.co.z - HP.z)
    roles = meta['roles']

    lid_ring_map = {}
    for info_i, info in enumerate(meta['lid_rings']):
        sx = info['sx']
        for r in range(1, info['NR'] + 1):
            vis = info['ring_vi'][r]
            for k, vi in enumerate(vis):
                lid_ring_map[vi] = (sx, r, k, info_i)

    eye_mode_positions = {m: [eye_ring_positions(info, m) for info in meta['lid_rings']] for m in ('blink', 'wide', 'squint')}

    for mname in MORPH_NAMES:
        kb = head_obj.shape_key_add(name=mname, from_mix=False)
        kb.slider_min = 0.0
        kb.slider_max = 1.0
        delta = skin_delta_np(mname, basis)

        if mname in ('eyeBlinkLeft', 'eyeBlinkRight', 'eyeWide', 'eyeSquint'):
            mode = 'blink' if 'Blink' in mname else ('wide' if mname == 'eyeWide' else 'squint')
            for vi, (sx, r, k, info_i) in lid_ring_map.items():
                if (mname == 'eyeBlinkLeft' and sx < 0) or (mname == 'eyeBlinkRight' and sx > 0):
                    continue
                delta[vi] = eye_mode_positions[mode][info_i][r][k] - basis[vi]
            for vi, role in enumerate(roles):
                if role['kind'] in ('lash_up', 'lash_low'):
                    if (mname == 'eyeBlinkLeft' and role['sx'] < 0) or (mname == 'eyeBlinkRight' and role['sx'] > 0):
                        continue
                    lmode = mode if role['kind'] == 'lash_up' else ('blink' if mode == 'blink' else ('squint' if mode == 'squint' else 'basis'))
                    delta[vi] = eval_lash_point(role, lmode) - basis[vi]
            if mode in ('blink', 'squint', 'wide'):
                is_skin = np.array([1.0 if roles[i]['kind'] == 'skin' else 0.0 for i in range(nV)])
                for sx in (1.0, -1.0):
                    if (mname == 'eyeBlinkLeft' and sx < 0) or (mname == 'eyeBlinkRight' and sx > 0):
                        continue
                    dx = basis[:, 0] - sx * EYE_X
                    dz = basis[:, 2] - EYE_ZL
                    sp = np.clip(dx / HALF_W, -1, 1)
                    can = np.maximum(0, 1 - sp * sp)
                    up_curve = 0.00085 * sp + 0.0056 * (can ** 0.72)
                    low_curve = 0.00085 * sp - 0.0047 * (can ** 0.82)
                    outside = np.maximum(0.0, np.where(dz >= 0, dz - up_curve, low_curve - dz))
                    if mode == 'blink':
                        follow = (0.0014 * np.exp(-((outside - 0.0045) / 0.0055) ** 2) * (dz > 0.002)) * is_skin
                    elif mode == 'squint':
                        follow = (-0.0008 * np.exp(-((outside - 0.004) / 0.005) ** 2) * (dz > 0)
                                  + 0.0008 * np.exp(-((outside - 0.004) / 0.005) ** 2) * (dz < 0)) * is_skin
                    else:
                        follow = 0.0012 * np.exp(-((outside - 0.004) / 0.005) ** 2) * (dz > 0) * is_skin
                    delta[:, 2] += follow
        else:
            for vi, role in enumerate(roles):
                knd = role['kind']
                if knd == 'teeth_low':
                    delta[vi] = jaw_offset_np(np.array([basis[vi]]))[0]
                elif knd in ('teeth_up', 'mouth_static'):
                    delta[vi] = (0.0, 0.0, 0.0)

        coords_world = basis + delta
        coords_world[:, 0] += HP.x
        coords_world[:, 1] += HP.y
        coords_world[:, 2] += HP.z
        kb.data.foreach_set('co', coords_world.astype(np.float32).ravel())
        kb.value = 0.0
        max_d = float(np.linalg.norm(delta, axis=1).max())
        if max_d > 0.05:
            print('WARNING morph large delta', mname, max_d)
    print('Built 19 FACS morphs on Head, verts =', nV)


def skin_delta_np(name, P):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    out = np.zeros_like(P)

    def gw(cx, cy, cz, sx, sy, sz):
        return np.exp(-(((x - cx) / sx) ** 2 + ((y - cy) / sy) ** 2 + ((z - cz) / sz) ** 2))

    if name == 'browInnerUp':
        w = (gw(0.020, -0.080, 0.050, 0.011, 0.012, 0.010) + gw(-0.020, -0.080, 0.050, 0.011, 0.012, 0.010)) * (z > 0.039)
        out[:, 2] = 0.0044 * w
        out[:, 1] = -0.0008 * w
    elif name == 'browOuterUp':
        wL = gw(0.041, -0.076, 0.050, 0.012, 0.012, 0.011) * (z > 0.039)
        wR = gw(-0.041, -0.076, 0.050, 0.012, 0.012, 0.011) * (z > 0.039)
        out[:, 0] = 0.0007 * wL - 0.0007 * wR
        out[:, 2] = 0.0042 * (wL + wR)
    elif name == 'browDown':
        wL = gw(0.020, -0.080, 0.048, 0.012, 0.012, 0.010) * (z > 0.036)
        wR = gw(-0.020, -0.080, 0.048, 0.012, 0.012, 0.010) * (z > 0.036)
        out[:, 0] = -0.0020 * wL + 0.0020 * wR
        out[:, 2] = -0.0042 * (wL + wR)
    elif name == 'cheekSquint':
        wL = gw(0.033, -0.072, 0.012, 0.016, 0.018, 0.013)
        wR = gw(-0.033, -0.072, 0.012, 0.016, 0.018, 0.013)
        out[:, 2] = 0.0028 * (wL + wR)
        out[:, 1] = -0.0008 * (wL + wR)
    elif name in ('mouthSmileLeft', 'mouthSmileRight'):
        s_side = 1.0 if name == 'mouthSmileLeft' else -1.0
        w = gw(s_side * 0.017, -0.080, -0.033, 0.012, 0.014, 0.009) * (x * s_side > -0.004)
        out[:, 0] = s_side * 0.0028 * w
        out[:, 1] = -0.0012 * w
        out[:, 2] = 0.0044 * w
    elif name == 'mouthDimple':
        w = gw(0.024, -0.074, -0.033, 0.007, 0.010, 0.007) + gw(-0.024, -0.074, -0.033, 0.007, 0.010, 0.007)
        out[:, 1] = 0.0022 * w
    elif name == 'mouthFrown':
        w = (gw(0.019, -0.080, -0.036, 0.009, 0.012, 0.009) + gw(-0.019, -0.080, -0.036, 0.009, 0.012, 0.009)) * (z < -0.026)
        out[:, 2] = -0.0034 * w
    elif name == 'mouthPucker':
        w = gw(0.0, -0.082, -0.034, 0.020, 0.016, 0.007)
        out[:, 0] = -np.sign(x) * 0.0032 * w * (np.abs(x) > 0.0012)
        out[:, 1] = -0.0034 * w
    elif name == 'lipPress':
        wu = gw(0, -0.082, -0.0315, 0.018, 0.012, 0.0038)
        wl = gw(0, -0.082, -0.037, 0.018, 0.012, 0.0038)
        out[:, 2] = -0.0013 * wu + 0.0013 * wl
        out[:, 1] = -0.0004 * (wu + wl)
    elif name == 'lipsPart':
        wu = gw(0, -0.081, -0.0320, 0.015, 0.014, 0.0034)
        wl = gw(0, -0.081, -0.0370, 0.015, 0.014, 0.0038)
        out[:, 2] = 0.0018 * wu - 0.0030 * wl
        out[:, 1] = -0.0004 * wu - 0.0002 * wl
    elif name == 'jawOpen':
        out = jaw_delta_np(P, 1.0)
    elif name == 'chinRaise':
        w = gw(0, -0.080, -0.050, 0.015, 0.014, 0.011) * (z < -0.037)
        out[:, 2] = 0.0025 * w
        out[:, 1] = -0.0015 * w
    elif name == 'noseSneer':
        w = (gw(0.010, -0.088, -0.011, 0.0075, 0.010, 0.008) + gw(-0.010, -0.088, -0.011, 0.0075, 0.010, 0.008))
        out[:, 2] = 0.0028 * w
        out[:, 1] = -0.0010 * w
    elif name == 'mouthStretch':
        w = gw(0.020, -0.078, -0.034, 0.010, 0.012, 0.008) - gw(-0.020, -0.078, -0.034, 0.010, 0.012, 0.008)
        out[:, 0] = 0.0038 * w
    return out


def jaw_delta_np(P, scale=1.0):
    out = np.zeros_like(P)
    H_y, H_z = -0.012, -0.010
    ang = math.radians(10.2) * scale
    ca, sa = math.cos(ang), math.sin(ang)
    dy = P[:, 1] - H_y
    dz = P[:, 2] - H_z
    ry = dy * ca - dz * sa
    rz = dy * sa + dz * ca
    w = gsmooth(-0.0322, -0.0376, P[:, 2]) * gsmooth(0.008, -0.032, P[:, 1])
    wlip = np.exp(-((P[:, 0] / 0.015) ** 2 + ((P[:, 2] + 0.0352) / 0.0032) ** 2)) * (P[:, 2] < -0.0340)
    out[:, 1] = ((ry - dy) * w) * scale
    out[:, 2] = ((rz - dz) * w - 0.0035 * wlip) * scale
    return out


def jaw_offset_np(P):
    return jaw_delta_np(P, 1.0)


def build_eyeball(side, sx, mat_iris, seg_u=48, seg_v=32):
    EC_world = Vector((sx * EYE_X, EYE_YL, EYE_ZL)) + HP

    def custom_uv(d):
        cphi = max(-1.0, min(1.0, -d.y))
        phi = math.acos(cphi)
        du, dv = d.x, d.z
        horiz = math.hypot(du, dv)
        if horiz < 1e-7:
            return (0.5, 0.5)
        ca, sa = du / horiz, dv / horiz
        r_uv = (phi / PHI_IRIS) * 0.60
        return (0.5 + r_uv * ca * 0.5, 0.5 + r_uv * sa * 0.5)

    return sphere_uv('Eye_' + side, EC_world, EYE_R, seg_u=seg_u, seg_v=seg_v, custom_uv=custom_uv, mats=mat_iris)
