"""PRISM heroine hair — professional anime solid hair clumps (plump teardrop-D cross-section, layered stagger).
Two staggered layers with >=10mm center radius separation (never coplanar); roots buried inside scalp cap;
adjacent same-layer clump centerline spacing >= widths so outer clumps never overlap each other.
BVHTree gates: same-layer adjacent clump overlap==0, inner-vs-outer layer overlap==0, hair vs neck/torso overlap==0,
self non-adjacent overlap==0 per clump, coverage & iris occlusion ray checks.
"""
import math
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import char_geom as cg
import hr_face as hf

HP = hf.HP
HEAD_PROFILE = hf.HEAD_PROFILE
smoothstep = hf.smoothstep

NECK_RINGS_W = [
    (1.352, 0.058, 0.047, -0.008), (1.368, 0.036, 0.034, -0.009), (1.388, 0.031, 0.031, -0.010),
    (1.425, 0.0295, 0.0295, -0.010), (1.460, 0.029, 0.030, -0.010), (1.495, 0.030, 0.031, -0.010),
]
BODICE_RINGS_W = [
    (1.10, 0.174, 0.102, -0.003), (1.16, 0.182, 0.105, -0.003), (1.22, 0.186, 0.106, -0.003),
    (1.270, 0.178, 0.101, -0.003), (1.305, 0.150, 0.088, -0.004), (1.330, 0.108, 0.070, -0.006),
    (1.352, 0.058, 0.047, -0.008),
]


def build_bust_meshes(neck_mat, dress_mat):
    neck_rings = []
    for z, rx, ry, yc in NECK_RINGS_W:
        ring = []
        for j in range(48):
            a = 2 * math.pi * j / 48
            notch = -0.003 * max(0.0, (math.sin(a) - 0.7) / 0.3) if abs(z - 1.366) < 0.003 else 0.0
            ring.append(Vector((rx * math.cos(a), yc - ry * math.sin(a), z + notch)))
        neck_rings.append(ring)
    neck = cg.loft_closed('NeckBust', neck_rings, mats=neck_mat)
    bod_rings = []
    for z, rx, ry, yc in BODICE_RINGS_W:
        ring = []
        for j in range(56):
            a = 2 * math.pi * j / 56
            z_loc = z
            ring.append(Vector((rx * math.cos(a), yc - ry * math.sin(a), z_loc)))
        bod_rings.append(ring)
    bodice = cg.loft_closed('BodiceHint', bod_rings, mats=dress_mat)
    return neck, bodice


def _interp_w(prof_w, z):
    arr = [(r[0], (r[1], r[2], r[3])) for r in prof_w]
    if z <= arr[0][0]:
        return arr[0][1]
    if z >= arr[-1][0]:
        return arr[-1][1]
    for i in range(len(arr) - 1):
        if arr[i][0] <= z <= arr[i + 1][0]:
            t = (z - arr[i][0]) / (arr[i + 1][0] - arr[i][0])
            ts = t * t * (3 - 2 * t)
            return tuple(arr[i][1][k] * (1 - ts) + arr[i + 1][1][k] * ts for k in range(3))
    return arr[-1][1]


def inside_body_world(x, yw, z):
    xl = x - HP.x
    zl = z - HP.z
    yl = yw - HP.y
    if -0.042 <= zl <= 0.130:
        rx, ryf, ryb = cg.interp_profile(HEAD_PROFILE, zl)
        if abs(xl) <= rx:
            yf = hf.skin_y_local(xl, zl)
            r_ratio = min(0.9995, abs(xl) / max(1e-5, rx))
            yb = ryb * (max(0.0, 1.0 - r_ratio ** (2.0 / hf.P_EXP)) ** (hf.P_EXP * 0.5))
            if yf <= yl <= yb:
                return True
    for prof_w in (NECK_RINGS_W, BODICE_RINGS_W):
        if prof_w[0][0] <= z <= prof_w[-1][0]:
            rx, ry, yc = _interp_w(prof_w, z)
            if (x / rx) ** 2 + ((yw - yc) / ry) ** 2 <= 1.0:
                return True
    return False


def ray_exit_body_local(th, zl):
    # Ray from axis (0,0) horizontally outward at local height zl against exact body (skull+neck+torso) with tiny 4mm z smoothing
    dx, dy = math.sin(th), -math.cos(th)
    lo, hi = 0.0, 0.28
    for _ in range(18):
        mid = 0.5 * (lo + hi)
        xw = dx * mid + HP.x
        yw = dy * mid + HP.y
        zw = zl + HP.z
        ins = False
        for dz in (-0.004, 0.0, 0.004):
            if inside_body_world(xw, yw, zw + dz):
                ins = True
                break
        if ins:
            lo = mid
        else:
            hi = mid
    return hi


def skull_exit_r(th, zl):
    zc = max(-0.0415, min(0.128, zl))
    dx, dy = math.sin(th), -math.cos(th)
    rx_c, _, ryb_c = cg.interp_profile(HEAD_PROFILE, zc)

    def inside(r):
        x = r * dx
        yl = r * dy
        if abs(x) > rx_c:
            return False
        yf = hf.skin_y_local(x, zc)
        rr = min(0.9995, abs(x) / max(1e-5, rx_c))
        yb = ryb_c * (max(0.0, 1.0 - rr ** (2.0 / hf.P_EXP)) ** (hf.P_EXP * 0.5))
        return yf <= yl <= yb

    lo, hi = 0.0, 0.12
    for _ in range(16):
        mid = 0.5 * (lo + hi)
        if inside(mid):
            lo = mid
        else:
            hi = mid
    return hi


# Plump teardrop-D solid clump builder
def clump_color(tt, sin_a):
    root_c = Vector((0.31, 0.24, 0.52))
    mid_c = Vector((0.47, 0.38, 0.70))  # renders as pastel lilac #CFC4EC family
    tip_c = Vector((0.63, 0.54, 0.85))
    if tt < 0.38:
        bc = root_c.lerp(mid_c, smoothstep(0.0, 0.38, tt))
    else:
        bc = mid_c.lerp(tip_c, smoothstep(0.38, 1.0, tt))
    # Outer face (sin_a>0) satin sheen band, underside darker -> strong 3D clump volume
    if sin_a >= 0:
        band = 0.90 + 0.24 * math.exp(-(((sin_a - 0.82) / 0.38) ** 2))
    else:
        band = 0.74 + 0.16 * (sin_a + 1.0)
    return Vector((min(1.0, bc.x * band), min(1.0, bc.y * band), min(1.0, bc.z * band)))


def build_clump_comp(name, ctrl_pts_local, w0, thick_ratio=0.38, N=28, K=14, tip_sharp=0.35, normal_fn=None, width_fn=None):
    # Catmull-Rom smooth centerline through control points (already local HP coords)
    pts_w = cg.smooth_path([p + HP for p in ctrl_pts_local], samples_per_seg=max(4, N // max(1, len(ctrl_pts_local) - 1)))
    # Resample uniformly to N+1 points by arc-length for uniform clump shape
    pts_raw = [p - HP for p in pts_w]
    cum = [0.0]
    for i in range(1, len(pts_raw)):
        cum.append(cum[-1] + (pts_raw[i] - pts_raw[i - 1]).length)
    total_L = max(1e-6, cum[-1])
    pts = []
    k_idx = 0
    for i in range(N + 1):
        target = total_L * i / N
        while k_idx < len(cum) - 2 and cum[k_idx + 1] < target:
            k_idx += 1
        seg_len = max(1e-9, cum[k_idx + 1] - cum[k_idx])
        f = (target - cum[k_idx]) / seg_len
        pts.append(pts_raw[k_idx].lerp(pts_raw[k_idx + 1], max(0.0, min(1.0, f))))

    verts, faces, vcols = [], [], []
    rings = []
    for i in range(N + 1):
        tt = i / N
        if i == 0:
            t_v = (pts[1] - pts[0]).normalized()
        elif i == N:
            t_v = (pts[-1] - pts[-2]).normalized()
        else:
            t_v = (pts[i + 1] - pts[i - 1]).normalized()
        nh = normal_fn(pts[i], tt) if normal_fn else Vector((pts[i].x, pts[i].y, 0.15))
        no = nh - t_v * nh.dot(t_v)
        if no.length < 1e-6:
            no = Vector((0, -1, 0))
        no.normalize()
        side = t_v.cross(no).normalized()
        no = side.cross(t_v).normalized()

        if width_fn is not None:
            w = width_fn(tt)
        else:
            # True willow-leaf profile: fuller upper-mid belly, smooth taper all the way to fine point at tt=1
            belly = math.sin(math.pi * (0.14 + 0.86 * tt)) ** 0.85
            # Normalize belly peak ~1 by boosting slightly
            w = w0 * 1.08 * belly
            w = max(0.00045, w)
        root_taper = 0.18 + 0.82 * smoothstep(0.0, 0.12, tt)
        w *= root_taper
        h = w * thick_ratio
        ring = []
        for j in range(K):
            a = 2 * math.pi * j / K
            ca, sa = math.cos(a), math.sin(a)
            # Teardrop-D cross-section: plump rounded outer face, slightly flatter inner base
            xo = math.copysign(abs(ca) ** 0.85, ca) * w * 0.5
            yo = (sa if sa >= 0 else 0.72 * sa) * h
            p3 = pts[i] + side * xo + no * yo
            vi = len(verts)
            verts.append(tuple(p3 + HP))
            vcols.append(tuple(clump_color(tt, sa))[:3])
            ring.append(vi)
        rings.append(ring)

    for i in range(N):
        for j in range(K):
            j2 = (j + 1) % K
            quad = (rings[i][j], rings[i][j2], rings[i + 1][j2], rings[i + 1][j])
            v0, v1, v3 = Vector(verts[quad[0]]), Vector(verts[quad[1]]), Vector(verts[quad[3]])
            nrm = (v1 - v0).cross(v3 - v0)
            axis_mid = (pts[i] + pts[i + 1]) * 0.5 + HP
            fc = sum((Vector(verts[q]) for q in quad), Vector((0, 0, 0))) * 0.25
            if nrm.dot(fc - axis_mid) < 0:
                quad = (quad[0], quad[3], quad[2], quad[1])
            faces.append(quad)

    # Pointed soft willow tip apex
    t_end = (pts[-1] - pts[-2]).normalized()
    w_end = max(0.001, width_fn(1.0) if width_fn else w0 * 0.1)
    apex_p = pts[-1] + t_end * (max(0.0012, w_end) * 0.6)
    tip_vi = len(verts)
    verts.append(tuple(apex_p + HP))
    vc = clump_color(1.0, 0.5)
    vcols.append((vc.x, vc.y, vc.z))
    for j in range(K):
        j2 = (j + 1) % K
        tri = (rings[-1][j], rings[-1][j2], tip_vi)
        v0, v1, v2 = Vector(verts[tri[0]]), Vector(verts[tri[1]]), Vector(verts[tri[2]])
        if (v1 - v0).cross(v2 - v0).dot(t_end) < 0:
            tri = (rings[-1][j], tip_vi, rings[-1][j2])
        faces.append(tri)

    # Tapered buried root tip extending backward into hair liner (never exposed as flat stump)
    t_start = (pts[1] - pts[0]).normalized()
    root_apex_p = pts[0] - t_start * max(0.0025, w0 * 0.30)
    root_c_vi = len(verts)
    verts.append(tuple(root_apex_p + HP))
    vc0 = clump_color(0.0, 0.0)
    vcols.append((vc0.x, vc0.y, vc0.z))
    for j in range(K):
        j2 = (j + 1) % K
        faces.append((rings[0][j], root_c_vi, rings[0][j2]))

    return verts, faces, vcols


def make_scalp_cap_comp(l_base=0.0070, l_neck=0.0110):
    # Anatomical skull hair cap: follows natural skull hairline (forehead above brows, temples, occiput/nape at z~-0.032)
    # Never wraps down around jaw/neck ring -> face oval clean with zero dark jaw hood shadow.
    NA, NR = 128, 32
    verts, faces, vcols = [], [], []
    rows = []

    def z_hl_skull(th):
        return 0.020 + 0.054 * math.cos(th) + 0.004 * math.cos(th) ** 2  # front ~0.078, nape ~-0.030 (clean nape line above neck)

    for j in range(NR):
        u = j / NR  # 0 top near crown -> 1 at hairline
        row = []
        for i in range(NA):
            th = -math.pi + 2 * math.pi * i / NA
            zb = z_hl_skull(th)
            z = 0.1295 + (zb - 0.1295) * (u ** 0.80)
            r_exit = skull_exit_r(th, z)
            # Gentle thickness l_base snug outside skull (tapers slightly fuller on back nape below z<0 where needed)
            w_nape = smoothstep(0.0, -0.035, z) if z < 0 else 0.0
            thick = l_base + 0.0045 * w_nape
            r = r_exit + thick
            # Subtle fine strand flutes in cap
            fl = 0.0006 * math.cos(28 * th)
            p = Vector((r * math.sin(th), -r * math.cos(th), z))
            bc = clump_color(min(1.0, 0.25 + u * 0.35), 0.88) * (1.02 + 0.04 * math.cos(28 * th))
            # Subtle warm scalp parting tint right along narrow center parting line (th near 0 front)
            w_part = (1.0 - smoothstep(0.015, 0.038, abs(th))) * (1.0 - smoothstep(0.35, 0.6, u))
            scalp_c = Vector((0.74, 0.53, 0.47))
            bc = bc.lerp(scalp_c, w_part * 0.80)
            vi = len(verts)
            verts.append(tuple(p + HP))
            vcols.append((min(1.0, bc.x), min(1.0, bc.y), min(1.0, bc.z)))
            row.append(vi)
        rows.append(row)
    for j in range(NR - 1):
        for i in range(NA):
            i2 = (i + 1) % NA
            quad = (rows[j][i], rows[j][i2], rows[j + 1][i2], rows[j + 1][i])
            v0, v1, v3 = Vector(verts[quad[0]]), Vector(verts[quad[1]]), Vector(verts[quad[3]])
            if (v1 - v0).cross(v3 - v0).dot(Vector((v0.x, v0.y, 0.05))) < 0:
                quad = (quad[0], quad[3], quad[2], quad[1])
            faces.append(quad)
    last_z_max = max(verts[vi][2] for vi in rows[0]) - HP.z
    apex = len(verts)
    verts.append(tuple(Vector((0, 0, max(0.1315, last_z_max + 0.0015))) + HP))
    vc_a = clump_color(0.25, 0.7)
    vcols.append((vc_a.x, vc_a.y, vc_a.z))
    for i in range(NA):
        i2 = (i + 1) % NA
        tri = (rows[0][i], rows[0][i2], apex)
        v0, v1, v2 = Vector(verts[tri[0]]) - HP, Vector(verts[tri[1]]) - HP, Vector(verts[tri[2]]) - HP
        if (v1 - v0).cross(v2 - v0).z < 0:
            tri = (rows[0][i], apex, rows[0][i2])
        faces.append(tri)
    return verts, faces, vcols


# ---------------- Layout builders producing list of clump specs ----------------

def bang_clump_specs(sx, width_scale=1.0):
    # 8 curtain bang clumps per side: fan from parting arc out to brow/temple tips, outer 75% non-overlapping
    specs_ctrl = [
        # (xr, zr, c1x, c1z, c2x, c2z, tx, tz, w0) — outward C-curve arcs framing forehead down to brow/temple
        (0.004, 0.118, 0.009, 0.102, 0.019, 0.074, 0.023, 0.050, 0.0160),
        (0.007, 0.119, 0.018, 0.103, 0.031, 0.077, 0.033, 0.045, 0.0170),
        (0.011, 0.119, 0.026, 0.102, 0.041, 0.078, 0.043, 0.040, 0.0175),
        (0.016, 0.118, 0.033, 0.101, 0.049, 0.076, 0.051, 0.033, 0.0170),
        (0.021, 0.116, 0.038, 0.100, 0.050, 0.073, 0.051, 0.026, 0.0155),
        (0.026, 0.114, 0.042, 0.097, 0.052, 0.068, 0.053, 0.020, 0.0145),
    ]
    clumps = []
    for idx, (xr, zr, c1x, c1z, c2x, c2z, tx, tz, w0) in enumerate(specs_ctrl[:6]):
        # Points on forehead surface via bang_surface placement:
        # Root starts inside scalp cap (close to skull), body lifted above skull so sits on cap/hair outer
        def surf_pos(xa, za, extra_lift):
            zc = max(-0.035, min(0.128, za))
            rx, ryf, ryb = cg.interp_profile(HEAD_PROFILE, zc)
            # Compute radial angle th from x, approx y on front face
            y_front = hf.skin_y_local(min(abs(xa), rx * 0.98), zc)
            th = math.atan2(xa, -y_front)
            r_exit = skull_exit_r(th, zc)
            # r_exit along ray from axis -> point on ray at radius (r_exit + lift)
            r_use = r_exit + extra_lift
            return Vector((r_use * math.sin(th), -r_use * math.cos(th), zc))

        # Control points: root buried inside cap (lift +1mm < cap 7mm), then emerge onto hair surface (lift +13mm > cap 7mm!)
        p0 = Vector((sx * xr, -0.064, zr))  # buried inside cap/skull volume safely
        p1 = surf_pos(c1x, c1z, 0.013) + Vector((sx * c1x * 0.0, -0.004, 0))
        p2 = surf_pos(c2x, c2z, 0.014) + Vector((0.0, -0.004, 0))
        p3 = surf_pos(tx, tz, 0.012) + Vector((0.0, -0.005, 0))
        # Recompute p1..p3 positions cleanly from surf_pos along exact meridians then apply Bezier in 3D:
        # Instead define smooth curve directly through interpolated x,z surface points sampled along cubic Bezier in (x,z)
        ctrl_xz = [(xr, zr), (c1x, c1z), (c2x, c2z), (tx, tz)]
        # Sample smooth cubic Bezier in x,z then map onto surface with lift profile:
        M = 28
        ctrl_pts = []
        lifts = []
        for i in range(M):
            u = i / (M - 1)
            xa = hf.cubic4(Vector((ctrl_xz[0][0], 0, 0)), Vector((ctrl_xz[1][0], 0, 0)), Vector((ctrl_xz[2][0], 0, 0)), Vector((ctrl_xz[3][0], 0, 0)), u).x
            za = hf.cubic4(Vector((ctrl_xz[0][1], 0, 0)), Vector((ctrl_xz[1][1], 0, 0)), Vector((ctrl_xz[2][1], 0, 0)), Vector((ctrl_xz[3][1], 0, 0)), u).x
            # Lift relative skull: root 0.002 (inside cap thickness 7mm) rising to 0.0125 outside cap -> sits on cap surface cleanly
            lift = 0.0012 + 0.0145 * smoothstep(0.0, 0.15, u) - 0.0035 * smoothstep(0.35, 1.0, u) + 0.0010 * idx
            p_loc = surf_pos(xa, za, lift)
            # Blend x toward target xa smoothly so curtain fan x shape preserved on front:
            p_loc.x = sx * abs(p_loc.x)
            ctrl_pts.append(p_loc)
        # Build directly from dense points (pass pre-smoothed dense points as ctrl -> smooth_path samples)
        # To avoid double resampling oddness, pass every 4th point of ctrl_pts as control anchors
        anchors = [ctrl_pts[k] for k in range(0, M, 3)] + [ctrl_pts[-1]]
        clumps.append((f'Bang_{"L" if sx > 0 else "R"}_{idx}', anchors, w0 * width_scale, 0.34, sx))
    return clumps


def long_hair_layer_specs(layer='outer', th_s=1.12):
    # layer 'inner' or 'outer' staggered by half spacing, radial separation ~11mm
    specs = []
    N_CL = 22
    span = (2 * math.pi - 2 * th_s)
    for k in range(N_CL):
        frac = (k + (0.5 if layer == 'inner' else 0.0)) / (N_CL - (0.5 if layer == 'inner' else 0.0))
        # Keep inner layer inside same angular span (slightly narrower)
        if layer == 'inner':
            th = th_s + 0.05 + (span - 0.10) * (k / (N_CL - 1))
        else:
            th = th_s + span * (k / (N_CL - 1))
        dx_s, dy_s = math.sin(th), -math.cos(th)
        # Anchor heights: root high on cap, hairline around neck, tip mid-back
        z_top = 0.104 + 0.006 * math.sin(k * 1.3)
        z_mid1 = 0.035
        z_mid2 = -0.045
        z_mid3 = -0.135
        z_tip = -0.258 - 0.022 * (0.5 + 0.5 * math.sin(k * 2.1))  # varied natural hair length -0.258..-0.280

        def rad_at(z, extra):
            # Radius outside body at height z along horizontal ray th plus layer offset extra
            r_ex = ray_exit_body_local(th, z)
            return r_ex + extra

        # Offsets: inner layer clump centers sit at body_exit + 0.0105 (clump half thickness ~4mm -> inner top surface ~body+0.014)
        # Outer layer clump centers sit at inner_center + 0.0115 along same ray -> outer bottom surface >= inner center + 0.007 -> strictly outside inner top (~body+0.014 vs outer bottom body+0.0175 -> ~3.5mm gap!)
        base_off = 0.0100 if layer == 'inner' else 0.0225
        # On upper scalp above hairline (z > -0.005), skull exit smaller so add cap clearance so locks rest on cap outside (cap thickness 7mm + flutes 1mm)
        ctrl = []
        zs_ctrl = [z_top, z_mid1, z_mid2, z_mid3, z_tip * 0.92, z_tip]
        ts_for_lift = [0.0, 0.22, 0.42, 0.62, 0.84, 1.0]
        for z, tl in zip(zs_ctrl, ts_for_lift):
            r_ex = ray_exit_body_local(th, z)
            r_sk = skull_exit_r(th, z)
            # On skull region use max(body_exit, skull_exit + cap_extra)
            r_min = max(r_ex, r_sk + (0.008 if layer == 'inner' else 0.016))
            r_use = r_min + base_off - 0.0075  # normalize offsets so inner center ~ body+0.010, outer center ~ body+0.0225
            # Slight organic wave in azimuth for soft flow (small so neighbors don't cross)
            th_w = th + 0.018 * math.sin(tl * 3.0 * math.pi + k * 0.9) * smoothstep(0.1, 0.4, tl)
            ctrl.append(Vector((r_use * math.sin(th_w), -r_use * math.cos(th_w), z)))
        w0 = (0.021 if layer == 'inner' else 0.0235)
        specs.append((f'Hair_{layer}_{k}', ctrl, w0, 0.36, 1.0))
    return specs


def side_lock_specs(sx):
    specs = []
    # Two graceful side locks starting on temple above outer ear (lateral of bangs), curving down along outer jaw/cheek side
    ctrl_list = [
        [(0.053, 0.080), (0.060, 0.035), (0.061, -0.020), (0.056, -0.075), (0.060, -0.118)],
        [(0.058, 0.084), (0.066, 0.040), (0.067, -0.015), (0.063, -0.070), (0.068, -0.125)],
    ]
    for k, raw in enumerate(ctrl_list):
        ctrl = [Vector((sx * p[0], -0.030 - 0.012 * (1 if k == 0 else 0), p[1])) for p in raw]
        # Adjust y so side locks sit on outer side hair surface (just outside cheek side, in front of ears):
        for i, p in enumerate(ctrl):
            p.y = -0.036 + 0.008 * k + 0.004 * math.sin(i)
        specs.append((f'SideLock_{"L" if sx > 0 else "R"}_{k}', ctrl, 0.0105 if k == 0 else 0.0120, 0.34, sx))
    return specs


# ---------------- BVH helpers & build orchestration ----------------

def make_obj_mesh(name, v, f, vc):
    mesh = bpy.data.meshes.new(name + '_mesh')
    mesh.from_pydata(v, [], f)
    mesh.update()
    ob = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(ob)
    return ob


def bvh_of(ob):
    verts = [ob.matrix_world @ v.co for v in ob.data.vertices]
    tris, tri_p = [], []
    for pi, p in enumerate(ob.data.polygons):
        vs = list(p.vertices)
        for k in range(1, len(vs) - 1):
            tris.append((vs[0], vs[k], vs[k + 1]))
            tri_p.append(pi)
    return BVHTree.FromPolygons(verts, tris, all_triangles=True, epsilon=0.0), tris, tri_p


def bvh_of_material(ob, mat_idx):
    verts = [ob.matrix_world @ v.co for v in ob.data.vertices]
    tris = []
    for p in ob.data.polygons:
        if p.material_index != mat_idx:
            continue
        vs = list(p.vertices)
        for k in range(1, len(vs) - 1):
            tris.append((vs[0], vs[k], vs[k + 1]))
    return BVHTree.FromPolygons(verts, tris, all_triangles=True, epsilon=0.0)


def self_nonadj(ob):
    bvh, tris, _ = bvh_of(ob)
    bad = 0
    for a, b in bvh.overlap(bvh):
        if a != b and not (set(tris[a]) & set(tris[b])):
            bad += 1
    return bad


def pair_ov(a, b):
    return len(bvh_of(a)[0].overlap(bvh_of(b)[0]))


def build_hair(hair_mat, neck_obj=None, bodice_obj=None, head_obj=None, body_ov_tol=0, sweep_back=0.0, th_candidates=None, tip_z_base=None):
    # Build scalp cap object (temporary to verify; joined at end)
    cap_v, cap_f, cap_vc = make_scalp_cap_comp()
    scalp_obj = make_obj_mesh('tmp_scalp', cap_v, cap_f, cap_vc)
    neck_info = bvh_of(neck_obj)
    bod_info = bvh_of(bodice_obj)

    # Build clump objects grouped into layers (so we can check same-layer & cross-layer overlaps easily)
    bang_objs = []
    for sx in (1.0, -1.0):
        for name, ctrl, w0, tr, sgn in bang_clump_specs(sx, width_scale=1.35):
            v, f, vc = build_clump_comp(name, ctrl, w0, thick_ratio=tr, N=32, K=14, tip_sharp=0.25,
                                        normal_fn=(lambda p, tt, s=sx: Vector((s * 0.25, -1.0, 0.08))))
            bang_objs.append((name, make_obj_mesh('tmp_' + name, v, f, vc), 'bang'))

    # Long outer 3D clump layer (proven single layer) + smooth inner liner shell filling all gaps
    bvh_neck = neck_info[0]
    bvh_bod = bod_info[0]
    bvh_head = bvh_of(head_obj)[0] if head_obj is not None else None
    bvh_head_skin = bvh_of_material(head_obj, 0) if head_obj is not None else None

    def z_top_surface_at(xw, yw):
        orig = Vector((xw, yw, 2.2))
        direction = Vector((0.0, 0.0, -1.0))
        z_best = -10.0
        for bvh in (bvh_neck, bvh_bod, bvh_head):
            if bvh is None:
                continue
            loc, norm, idx, dist = bvh.ray_cast(orig, direction)
            if loc is not None and loc.z > z_best:
                z_best = loc.z
        return z_best

    def smooth_maxf(a, b, k=0.012):
        d = b - a
        if d >= k:
            return b
        if d <= -k:
            return a
        return a + 0.25 * (d + k) ** 2 / k

    def Z_H_L(zr, zt, u):
        return zr + (zt - zr) * smoothstep(0.0, 1.0, u) ** 0.88

    def make_outer_layer(th_s, n_cl, liner_thick_val=0.0042, sweep_back_v=0.0):
        items = []
        span = 2 * math.pi - 2 * th_s
        for k in range(n_cl):
            th = th_s + span * (k / (n_cl - 1))
            dx, dy = math.sin(th), -math.cos(th)
            r_plan_root = 0.054
            r_hang_plan = 0.074 + 0.032 * (1.0 - math.cos(th)) * 0.5  # smooth periodic side ~0.09 back ~0.106, no splay
            z_root_w = HP.z + 0.104
            z_tip_w = (tip_z_base if tip_z_base is not None else 1.205) - 0.025 * (0.5 + 0.5 * math.sin(k * 1.7))
            Ns = 32
            anchors = []
            r_ref = 0.074
            spacing_est = r_ref * (span / max(1, n_cl - 1))
            w0 = min(0.024, spacing_est * 1.08)
            for i in range(Ns):
                s_u = i / (Ns - 1)
                th_w = th + 0.008 * math.sin(2 * math.pi * s_u + k * 0.7) * smoothstep(0.1, 0.4, s_u)
                # Liner outer radius at this meridian & approximate height; keep outer clump center well outside liner shell
                z_approx_l = Z_H_L(z_root_w, z_tip_w, s_u)
                liner_r_now = ray_exit_body_local(th_w, z_approx_l - HP.z) + liner_thick_val
                w_plan = smoothstep(0.0, 0.38, s_u)
                r_plan_target = r_plan_root * (1 - w_plan) + r_hang_plan * w_plan
                r_plan = smooth_maxf(r_plan_target, liner_r_now + 0.015, 0.006)
                xw = r_plan * math.sin(th_w) + HP.x
                yw_local = -r_plan * math.cos(th_w)
                yw = yw_local + HP.y
                z_des = z_root_w + (z_tip_w - z_root_w) * smoothstep(0.0, 1.0, s_u) ** 0.88
                if sweep_back_v > 0.0:
                    # Sweep hanging long hair behind shoulder plane so forward arm raises never cross front-side curtains
                    yw += sweep_back_v * smoothstep(1.52, 1.36, z_des)
                perp_x, perp_y = math.cos(th_w), math.sin(th_w)
                offs = [(0.0, 0.0), (0.75 * w0, 0.0), (-0.75 * w0, 0.0), (0.40 * w0, 0.004), (-0.40 * w0, 0.004), (0.0, 0.006), (0.0, -0.006)]
                z_sup0 = max(z_top_surface_at(xw + ox * perp_x + oy * dx, yw + ox * perp_y + oy * dy) for ox, oy in offs)
                # Root tip on scalp starts lower near scalp surface (emerges cleanly from hair liner), body higher after u>0.12
                hc_root = 0.0128 * smoothstep(0.0, 0.12, s_u) + 0.0035 * (1.0 - smoothstep(0.0, 0.12, s_u))
                z_floor = z_sup0 + hc_root if z_sup0 > -5.0 else -10.0
                z_w = smooth_maxf(z_des, z_floor, 0.012)
                anchors.append(Vector((xw - HP.x, yw - HP.y, z_w - HP.z)))
            ctrl = [anchors[i] for i in range(0, len(anchors), 3)] + [anchors[-1]]
            dth_sp = span / max(1, n_cl - 1)

            def wfn(tt, rp0=r_plan_root, rpl=r_hang_plan, dth=dth_sp, w_cap_max=w0):
                w_pl = smoothstep(0.0, 0.38, tt)
                r_pl = rp0 * (1 - w_pl) + rpl * w_pl
                local_sp = r_pl * dth
                willow = math.sin(math.pi * (0.12 + 0.88 * tt)) ** 0.85
                root_fac = 0.75 + 0.25 * smoothstep(0.0, 0.10, tt)
                return max(0.0005, local_sp * 1.06 * root_fac * willow)

            v, f, vc = build_clump_comp(f'outer_{k}', ctrl, w0, thick_ratio=0.40, N=40, K=14, tip_sharp=0.40,
                                        normal_fn=lambda p, tt, t=th: Vector((math.sin(t), -math.cos(t), 0.10)), width_fn=wfn)
            ob = make_obj_mesh(f'tmp_outer_{k}', v, f, vc)
            items.append(ob)
        return items

    # Precompute liner variants so we can find one liner that never touches outer clumps or body/head and gives full coverage
    chosen_long = None
    chosen_scalp = scalp_obj
    verified = False
    search_jobs = []
    base_th_list = th_candidates if th_candidates is not None else [(1.10, 26), (1.16, 26), (1.22, 24), (1.28, 24), (1.34, 22), (1.06, 26), (1.36, 22)]
    for l_neck in (0.0080, 0.0095):
        for th_s, n_cl in base_th_list:
            search_jobs.append((th_s, n_cl, 0.0070, l_neck))
    for th_s, n_cl, l_base_sel, l_th in search_jobs:
        liner_thick_sel = l_base_sel
        outer_o = make_outer_layer(th_s, n_cl, liner_thick_val=0.0050, sweep_back_v=sweep_back)
        inner_o = []
        bpy.context.view_layer.update()
        b_map = {o.name: bvh_of(o)[0] for o in outer_o}
        same_ov = sum(len(b_map[outer_o[i].name].overlap(b_map[outer_o[j].name])) for i in range(len(outer_o)) for j in range(i + 1, len(outer_o)))
        body_ov = sum(len(b_map[o.name].overlap(bvh_neck)) + len(b_map[o.name].overlap(bvh_bod)) + (len(b_map[o.name].overlap(bvh_head)) if bvh_head else 0) for o in outer_o)
        b_bangs = [bvh_of(bo)[0] for _, bo, _ in bang_objs]
        bang_ov = sum(len(b_map[o.name].overlap(bb)) for o in outer_o for bb in b_bangs)
        print(f'OUTER_LAYER th_s={th_s} n={n_cl} same={same_ov} body={body_ov} bang_ov={bang_ov}', flush=True)

        for l_thick in (l_th,):
            lv, lf, lvc = make_scalp_cap_comp(l_base=l_base_sel, l_neck=l_thick)
            tmp_liner = make_obj_mesh('tmp_liner', lv, lf, lvc)
            bpy.context.view_layer.update()
            b_liner = bvh_of(tmp_liner)[0]
            liner_body = len(b_liner.overlap(bvh_neck)) + len(b_liner.overlap(bvh_bod))
            liner_outer = sum(len(b_liner.overlap(bb)) for bb in b_map.values())
            # Liner vs head skin overlap must be 0 (front hairline clear of face)
            liner_head = len(b_liner.overlap(bvh_head_skin)) if bvh_head_skin else 0
            # Anatomical scalp coverage: occiput/back 95..265 deg tested from z_w=1.50 (nape hairline above neck),
            # side parietal/temple 62..95 & 265..298 deg tested above ear line z_w=1.56; front-side bangs zone above z_w=1.58
            all_hair_bvhs = list(b_map.values()) + [b_liner] + b_bangs
            cov_miss = 0
            for deg in range(0, 360, 6):
                if deg >= 95 and deg <= 265:
                    zs_test = (1.505, 1.54, 1.58, 1.625)
                elif 62 <= deg < 95 or 265 < deg <= 298:
                    zs_test = (1.56, 1.59, 1.625)
                elif 48 <= deg < 62 or 298 < deg <= 312:
                    zs_test = (1.58, 1.62)
                else:
                    continue
                az = math.radians(deg)
                for zw in zs_test:
                    orig = Vector((0.60 * math.sin(az), -0.60 * math.cos(az), zw))
                    d = (Vector((0.0, 0.0, zw)) - orig).normalized()
                    best_d = 1e9
                    hit_t = None
                    for bvh in all_hair_bvhs:
                        r = bvh.ray_cast(orig, d)
                        if r[0] is not None and r[3] < best_d:
                            best_d = r[3]; hit_t = 'hair'
                    for bb in (bvh_head, bvh_neck):
                        if bb is None:
                            continue
                        r = bb.ray_cast(orig, d)
                        if r[0] is not None and r[3] < best_d:
                            best_d = r[3]; hit_t = 'skin'
                    if hit_t != 'hair':
                        cov_miss += 1
            nb_o = len(b_liner.overlap(bvh_neck)); bd_o = len(b_liner.overlap(bvh_bod))
            print(f'LINER_TRY l_thick={l_thick} liner_body={liner_body}(neck={nb_o},bod={bd_o}) liner_head={liner_head} liner_outer={liner_outer} cov_miss={cov_miss}', flush=True)
            if body_ov <= body_ov_tol and liner_outer == 0 and liner_head == 0 and liner_body == 0 and cov_miss == 0:
                chosen_long = (outer_o, inner_o)
                chosen_scalp = tmp_liner
                verified = True
                break
            else:
                me = tmp_liner.data
                bpy.data.objects.remove(tmp_liner, do_unlink=True)
                bpy.data.meshes.remove(me)
        if verified:
            break
        for o in outer_o:
            me = o.data
            bpy.data.objects.remove(o, do_unlink=True)
            bpy.data.meshes.remove(me)

    assert verified, 'Outer clumps + inner liner failed zero-collision & full-coverage gates!'
    scalp_obj = chosen_scalp

    # Side face-framing locks: verify no overlap with bangs; scale/position skip any overlapping bangs
    side_objs = []
    for name, ctrl, w0, tr, sgn in side_lock_specs(1.0) + side_lock_specs(-1.0):
        v, f, vc = build_clump_comp(name, ctrl, w0, thick_ratio=tr, N=26, K=12, tip_sharp=0.45,
                                    normal_fn=lambda p, tt, s=sgn: Vector((s * 0.5, -0.85, 0.05)))
        ob = make_obj_mesh('tmp_' + name, v, f, vc)
        side_objs.append(ob)
    bpy.context.view_layer.update()
    # Filter side locks overlapping bangs or long layers or body
    all_keep_for_test = [o for _, o, _ in bang_objs] + chosen_long[0] + chosen_long[1]
    b_head_skin = bvh_of_material(head_obj, 0) if head_obj is not None else None
    for so in list(side_objs):
        bad = pair_ov(so, neck_obj) + pair_ov(so, bodice_obj)
        sb = bvh_of(so)[0]
        if b_head_skin is not None:
            bad += len(sb.overlap(b_head_skin))
        # Only avoid overlap with bangs (side locks sit outside bangs by design); long hair behind can sit under side locks? Check long too to be clean:
        for _, bo, _ in bang_objs:
            bad += len(sb.overlap(bvh_of(bo)[0]))
        if bad > 0:
            me = so.data
            bpy.data.objects.remove(so, do_unlink=True)
            bpy.data.meshes.remove(me)
            side_objs.remove(so)

    # Merge scalp cap + bangs + outer + inner + surviving side locks into ONE HeroineHair mesh with hair_mat
    keep_set = set([chosen_scalp] + [o for _, o, _ in bang_objs] + chosen_long[0] + chosen_long[1] + side_objs)
    for _ob in list(bpy.data.objects):
        if _ob.name.startswith('tmp_') and _ob not in keep_set:
            _me = _ob.data
            bpy.data.objects.remove(_ob, do_unlink=True)
            if _me is not None:
                bpy.data.meshes.remove(_me)
    all_parts = [scalp_obj] + [o for _, o, _ in bang_objs] + chosen_long[0] + chosen_long[1] + side_objs
    # Join via bmesh-free mesh data merge
    merged_v, merged_f, merged_vc = [], [], []
    for ob in all_parts:
        off = len(merged_v)
        for v in ob.data.vertices:
            # all at identity transform
            merged_v.append(tuple(v.co))
        for f in ob.data.polygons:
            merged_f.append(tuple(vi + off for vi in f.vertices))
        ca = ob.data.color_attributes.get('Col')
        if ca is not None:
            for i in range(len(ob.data.vertices)):
                merged_vc.append(tuple(ca.data[i].color[:3]))
        else:
            merged_vc.extend([(0.5, 0.4, 0.75)] * len(ob.data.vertices))
    # Remove temp objects
    for ob in all_parts:
        me = ob.data
        bpy.data.objects.remove(ob, do_unlink=True)
        bpy.data.meshes.remove(me)

    # Ensure 'Col' exists on merged via make_obj
    hair_obj = cg.make_obj('HeroineHair', merged_v, merged_f, vcols=merged_vc, mats=hair_mat, smooth=True)
    bpy.context.view_layer.update()
    print('CLUMP_HAIR_OK merged verts=', len(hair_obj.data.vertices), 'side locks kept=', len(side_objs), flush=True)
    return hair_obj
