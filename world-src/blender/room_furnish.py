# -*- coding: utf-8 -*-
"""Bespoke furniture, soft furnishings, lighting props, plants, tea set,
water basin, wind chime, seasonal props and projectors."""
import math
import random
from mathutils import Vector, Matrix
import bpy

from room_lib import B, C4, MeshBuilder, make_quad_object, make_grid_object, three_rot, make_mat
from room_arch import superellipse_pts, extrude_plan, arch_points_xz


def spow(x, e):
    return math.copysign(abs(x) ** e, x)


def pillow_add(mb, center, dims, mat, rot=None, pipe=True):
    """Plump superellipsoid pillow: dims=(thick_x, height_y, width_z)."""
    a, b, c = dims[0] / 2, dims[1] / 2, dims[2] / 2
    R = rot if rot is not None else Matrix.Identity(3).to_4x4()
    cc = Vector(center)
    nu, nv = 14, 28
    e = 0.42
    grid = []
    for i in range(nu + 1):
        u = -math.pi / 2 + math.pi * i / nu
        ring = []
        for j in range(nv):
            v = 2 * math.pi * j / nv
            x = a * spow(math.cos(u), e) * spow(math.cos(v), e)
            y = b * spow(math.sin(u), e)
            z = c * spow(math.cos(u), e) * spow(math.sin(v), e)
            # Slight puff dimple at front/back center
            y += 0.0
            p = R @ Vector((x, y, z)) + cc
            ring.append(p)
        grid.append(ring)
    faces = []
    for i in range(nu):
        for j in range(nv):
            j2 = (j + 1) % nv
            q = [grid[i][j], grid[i][j2], grid[i + 1][j2], grid[i + 1][j]]
            dedup = []
            for p in q:
                if all((p - d).length > 1e-7 for d in dedup):
                    dedup.append(p)
            if len(dedup) >= 3:
                fc = sum(dedup, Vector((0, 0, 0))) / len(dedup)
                n = (dedup[1] - dedup[0]).cross(dedup[2] - dedup[0])
                # Outward relative to pillow center
                if n.dot(fc - cc) < 0:
                    dedup.reverse()
                faces.append(dedup)
    mb._emit_custom(faces, (0, 0, 0), mat, None, smooth=True)
    if pipe:
        pts = []
        for j in range(40):
            v = 2 * math.pi * j / 40
            x = a * spow(math.cos(v), e) * 1.015
            z = c * spow(math.sin(v), e) * 1.015
            pts.append(R @ Vector((x, 0.0, z)) + cc)
        mb.add_tube(pts, 0.0032, mat, sides=6, closed=True)


def partial_lathe(mb, profile_r_y, ang_center, ang_span, mat, segments=40, smooth=True):
    """Revolve profile (r,y) around world Y axis over [ang_center-ang_span/2, ang_center+ang_span/2]
    where angle measured so x = r*sin(a), z = r*cos(a) relative to center point given in profile? Caller passes profile with (r,y) and center separately."""
    pass


def shell_tub(mb, center_xz, profile_r_y, ang_center, ang_span, mat, segments=44):
    """Partial surface of revolution around vertical axis through center_xz=(cx,cz).
    profile_r_y is a closed cross-section loop [(r,y), ...] -> swept from a0 to a1 with end caps."""
    cx, cz = center_xz
    rings = []
    for i in range(segments + 1):
        a = ang_center - ang_span / 2.0 + ang_span * i / segments
        ring = []
        for (r, y) in profile_r_y:
            # angle a from +z toward +x
            ring.append(Vector((cx + r * math.sin(a), y, cz + r * math.cos(a))))
        rings.append(ring)
    nprof = len(profile_r_y)
    faces = []
    for i in range(segments):
        for j in range(nprof):
            j2 = (j + 1) % nprof
            q = [rings[i][j], rings[i + 1][j], rings[i + 1][j2], rings[i][j2]]
            faces.append(q)
    # End caps
    faces.append(list(reversed(rings[0])))
    faces.append(rings[-1])
    # Orient normals outward via centroid of cross-section
    rc = sum(p[0] for p in profile_r_y) / nprof
    yc = sum(p[1] for p in profile_r_y) / nprof
    fixed = []
    for f in faces:
        n = (f[1] - f[0]).cross(f[2] - f[0])
        fc = sum(f, Vector((0, 0, 0))) / len(f)
        # Outward normal direction roughly from local cross-section center
        h_mid = yc
        radial = Vector((math.sin(ang_center), 0, math.cos(ang_center)))
        ref = Vector((fc.x - cx, fc.y - yc, fc.z - cz))
        # Use vector from cross-section centroid at same angle
        # Find average position of ring points in same cross-section column
        fixed.append(f if n.length < 1e-10 else f)
    mb._emit_custom(faces, (0, 0, 0), mat, None, smooth=True)


def lathe_loop_closed(mb, profile_r_y, center, mat, segments=32):
    """Revolve a CLOSED cross-section loop [(r,h),...] (last connects to first) around Y at center."""
    rings = []
    for (r, h) in profile_r_y:
        ring = []
        for j in range(segments):
            a = 2 * math.pi * j / segments
            ring.append(Vector((r * math.cos(a), h, r * math.sin(a))))
        rings.append(ring)
    np_ = len(profile_r_y)
    faces = []
    for i in range(np_):
        i2 = (i + 1) % np_
        for j in range(segments):
            j2 = (j + 1) % segments
            faces.append([rings[i][j], rings[i][j2], rings[i2][j2], rings[i2][j]])
    mb._emit_custom(faces, center, mat, None, smooth=True)


def emit_imported(mb, verts_three, faces, target_bottom, mat, scale=1.0, rot=None, smooth=False):
    """Emit canonicalized imported geometry (local Three coords) with bottom-center placed at target_bottom."""
    if not verts_three:
        return
    xs = [v.x for v in verts_three]
    ys = [v.y for v in verts_three]
    zs = [v.z for v in verts_three]
    cx, min_y, cz = (min(xs) + max(xs)) / 2.0, min(ys), (min(zs) + max(zs)) / 2.0
    R = rot if rot is not None else Matrix.Identity(4)
    tgt = Vector(target_bottom)
    mapped = []
    for v in verts_three:
        p = Vector(((v.x - cx) * scale, (v.y - min_y) * scale, (v.z - cz) * scale))
        mapped.append(R @ p + tgt)
    fworld = [[mapped[i] for i in f] for f in faces]
    mb._emit_custom(fworld, (0, 0, 0), mat, None, smooth=smooth)


def add_leaf_blade(mb, base, direction, length, width, arch, mat, twist=0.0):
    """Curved tropical leaf blade with midrib fold and pointed tip."""
    b = Vector(base)
    d = Vector(direction).normalized()
    side = d.cross(Vector((0, 1, 0)))
    if side.length < 1e-4:
        side = Vector((1, 0, 0))
    side.normalize()
    if abs(twist) > 1e-4:
        R = Matrix.Rotation(twist, 3, d)
        side = R @ side
    up = side.cross(d).normalized()
    if up.y < 0:
        up = -up
    ns, nw = 7, 3
    grid = []
    for i in range(ns):
        s = i / (ns - 1.0)
        w = width * (math.sin(math.pi * (s ** 0.78)) ** 0.85) * 0.5
        droop = arch * math.sin(math.pi * s * 0.85) - length * 0.16 * (s ** 2)
        center = b + d * (length * s) + Vector((0, droop, 0))
        row = [center - side * w - up * (w * 0.22),
               center + up * (0.008 * math.sin(math.pi * s)),
               center + side * w - up * (w * 0.22)]
        grid.append(row)
    faces = []
    for i in range(ns - 1):
        for j in range(2):
            q = [grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]]
            faces.append(q)
    mb._emit_custom(faces, (0, 0, 0), mat, None, smooth=True)


def add_potted_plant(mb, origin, pot_h, pot_r_top, pot_r_bot, height, spread, count, pot_mat, leaf_mat, seed):
    rng = random.Random(seed)
    ox, oy, oz = origin
    # Hollow planter pot closed lathe profile
    wall = 0.016
    prof = [
        (0.0, 0.0), (pot_r_bot * 0.92, 0.0), (pot_r_bot, 0.015),
        (pot_r_top, pot_h - 0.02), (pot_r_top + 0.008, pot_h - 0.012), (pot_r_top + 0.008, pot_h),
        (pot_r_top - wall, pot_h), (pot_r_top - wall - 0.004, pot_h - 0.03),
        (0.0, pot_h - 0.035),
    ]
    # Use closed outer-inner shell loop (last point at soil level, close back to bottom inner)
    lathe_loop_closed(mb, prof[1:-1] + [(pot_r_bot * 0.85, 0.03)], (ox, oy, oz), pot_mat, segments=28)
    for k in range(count):
        u = k / count
        az = u * 2 * math.pi * 2.618 + rng.uniform(-0.2, 0.2)
        ring_t = k / max(1, count - 1)
        # Outer lower leaves spread wide, inner upper leaves taller
        h_attach = oy + pot_h - 0.04 + ring_t * (height * 0.62)
        r_stem = spread * (0.42 - 0.22 * ring_t)
        bx = ox + math.cos(az) * r_stem
        bz = oz + math.sin(az) * r_stem
        # Stem from soil to leaf base
        mb.add_tube([(ox + math.cos(az) * 0.03, oy + pot_h - 0.05, oz + math.sin(az) * 0.03), (bx, h_attach, bz)],
                    0.0045, leaf_mat, sides=6)
        out_dir = Vector((math.cos(az), rng.uniform(0.15, 0.65) + ring_t * 0.35, math.sin(az))).normalized()
        l_len = spread * rng.uniform(0.95, 1.38)
        l_w = l_len * rng.uniform(0.42, 0.55)
        add_leaf_blade(mb, (bx, h_attach, bz), out_dir, l_len, l_w, l_len * 0.26, leaf_mat,
                       twist=rng.uniform(-0.35, 0.35))


def build(ctx):
    m = ctx.m
    sc = ctx.sculta
    ctx.m['rattan'] = make_mat('Mat_RattanWeave', color='#C9A06E', roughness=0.74, nor_tex='fabric_nor.png', uv_scale=4.5)
    m['rattan'] = ctx.m['rattan']

    # ==================================================================
    # BED — floating walnut plinth, channel-tufted curved headboard, plush mattress,
    # draped linen duvet with turn-down fold, superellipsoid pillows, glow & winter throw
    # ==================================================================
    bed_o = (-3.38, 0.0, -1.20)
    mb = MeshBuilder(bed_o)
    # Recessed floating plinth (y 0.12..0.28, inset from outer footprint)
    mb.add_box((-3.38, 0.20, -1.20), (1.96, 0.16, 1.76), m['walnut'], bevel=0.01)
    # Outer rounded walnut bed frame rails y 0.25..0.39 (footprint 2.20 x 2.00 from -4.48..-2.28, z -2.20..-0.20)
    # Foot rail and side rails & back rail
    mb.add_box((-2.32, 0.32, -1.20), (0.08, 0.14, 2.00), m['walnut'], bevel=0.018)  # foot rail ends x=-2.28
    mb.add_box((-3.38, 0.32, -2.17), (2.12, 0.14, 0.06), m['walnut'], bevel=0.016)
    mb.add_box((-3.38, 0.32, -0.23), (2.12, 0.14, 0.06), m['walnut'], bevel=0.016)
    # Tall curved/channel-tufted cream headboard x in [-4.48, -4.36], z in [-2.20, -0.20], top 1.12
    n_ch = 8
    z_span = 2.00
    ch_w = z_span / n_ch
    for k in range(n_ch):
        zc = -2.20 + (k + 0.5) * ch_w
        # Soft rounded vertical channel cushion (thick rounded box + slight crown)
        mb.add_box((-4.42, 0.63, zc), (0.12, 0.98, ch_w - 0.008), m['linen'], bevel=0.045)
    # Headboard top rounded cap strip in walnut (x=-4.44, y=1.11)
    mb.add_box((-4.43, 1.105, -1.20), (0.13, 0.03, 2.02), m['walnut'], bevel=0.012)
    # Note: headboard channels use m['linen'] which adds 3rd material to bed if combined with walnut.
    # Instead assign channels to linen only and frame walnut -> 2 slots (no cream separate).
    bed = mb.build_object('bed', bed_o)
    ctx.reg(bed, 'bed', size=[2.20, 1.05, 2.00], mattressY=0.54, facing=[1, 0])
    ctx.expect('bed', list(bed_o))

    # Mattress node with exact top y=0.54
    mb = MeshBuilder((-3.31, 0.39, -1.20))
    # Superellipse rounded mattress top at 0.54, bottom 0.39
    pts = superellipse_pts(-3.31, -1.20, 1.01, 0.98, exp=5.5, n=64)
    # Build via lathe-like extrude with rounded edge: bottom, side roll, top
    rings = []
    for y, scale_r in [(0.39, 0.97), (0.40, 1.0), (0.525, 1.0), (0.54, 0.975)]:
        ring = [Vector((x, y, z)) for (x, z) in [(cx * scale_r - (-3.31) * (scale_r - 1), cz) for (cx, cz) in []]]  # unused
    # Build mattress as lofted superellipse rings around center (-3.31,-1.20)
    prof_rings = []
    for y, k in [(0.39, 0.97), (0.40, 1.0), (0.528, 1.0), (0.54, 0.97)]:
        ring = []
        for i in range(64):
            t = 2 * math.pi * i / 64
            ct, st = math.cos(t), math.sin(t)
            # superellipse exponent 5.5
            x = -3.31 + math.copysign(abs(ct) ** (2 / 5.5), ct) * 1.01 * k
            z = -1.20 + math.copysign(abs(st) ** (2 / 5.5), st) * 0.98 * k
            ring.append(Vector((x, y, z)))
        prof_rings.append(ring)
    faces = []
    for r in range(len(prof_rings) - 1):
        for i in range(64):
            i2 = (i + 1) % 64
            faces.append([prof_rings[r][i], prof_rings[r][i2], prof_rings[r + 1][i2], prof_rings[r + 1][i]])
    faces.append(list(reversed(prof_rings[0])))
    # Top ngon: reverse order so normal +y
    top_ring = list(reversed(prof_rings[-1]))
    # top normal check via Newell; force +y
    faces.append(top_ring)
    mb._emit_custom(faces, (0, 0, 0), m['linen'], None, smooth=True)
    # Explicit normal fix on top/bottom polygons after build via mesh normal recalc for closed mattress
    mattress = mb.build_object('bed_mattress', (-3.31, 0.39, -1.20), parent=bed)
    # Recompute normals on closed mattress mesh cleanly
    import bmesh
    bmr = bmesh.new()
    bmr.from_mesh(mattress.data)
    bmesh.ops.recalc_face_normals(bmr, faces=list(bmr.faces))
    bmr.to_mesh(mattress.data)
    bmr.free()
    ctx.reg(mattress, 'bed', role='mattress', topY=0.54)
    ctx.expect('bed_mattress', [-3.31, 0.39, -1.20])

    # Under-bed warm floating light strip ring at y=0.118 (inset under plinth)
    mb = MeshBuilder((-3.38, 0.118, -1.20))
    for (cx, cz, sx, sz) in [(-3.38, -2.065, 1.92, 0.018), (-3.38, -0.335, 1.92, 0.018),
                             (-4.335, -1.20, 0.018, 1.75), (-2.425, -1.20, 0.018, 1.75)]:
        mb.add_box((cx, 0.118, cz), (sx, 0.012, sz), m['lightstrip'], bevel=0.003)
    bug = mb.build_object('bed_under_glow', (-3.38, 0.118, -1.20), parent=bed)
    ctx.reg(bug, 'light', material='Mat_LightStrip', groups=['bed'])
    ctx.expect('bed_under_glow', [-3.38, 0.118, -1.20])

    # Two main sleeping pillows (1 material each)
    for idx, pz, yaw, roll in [(1, -1.72, 0.05, 0.25), (2, -0.68, -0.06, 0.24)]:
        pc = (-4.12, 0.695, pz)
        mbp = MeshBuilder(pc)
        pillow_add(mbp, pc, (0.22, 0.34, 0.74), m['pillow'],
                   rot=three_rot(0, yaw, roll))
        po = mbp.build_object(f'bed_pillow_{idx}', pc, parent=bed)
        ctx.reg(po, 'bed', role='pillow')
        ctx.expect(f'bed_pillow_{idx}', list(pc))

    # Accent cushions -> static lilac batch (resting on bed; 0 extra named nodes)
    pillow_add(ctx.batches['soft'], (-3.94, 0.665, -1.58), (0.16, 0.28, 0.42), m['velvet_lilac'],
               rot=three_rot(0, 0.12, 0.36))
    pillow_add(ctx.batches['soft'], (-3.92, 0.655, -0.84), (0.16, 0.27, 0.40), m['velvet_lilac'],
               rot=three_rot(0, -0.14, 0.32))

    # Draped linen duvet surface with natural folds & turn-down collar
    nu, nv = 52, 40
    pg, ug = [], []
    for i in range(nu + 1):
        u = i / nu
        # Path parameter along length from head top (-3.86) to foot (-2.20) and down
        s_len = u * 1.92
        row_p, row_u = [], []
        for j in range(nv + 1):
            v = j / nv
            c = (v - 0.5) * 2.64  # cross-section parameter in [-1.32, 1.32]
            ac = abs(c)
            sg = 1.0 if c >= 0 else -1.0
            if ac <= 0.96:
                z_off = c
                y_off = 0.018
            elif ac <= 1.06:
                th = (ac - 0.96) / 0.10
                z_off = sg * (0.96 + 0.10 * math.sin(th))
                y_off = -0.082 + 0.10 * math.cos(th)
            else:
                z_off = sg * 1.06
                y_off = -0.082 - (ac - 1.06)
            # Length bend path over foot
            if s_len <= 1.56:
                x = -3.86 + s_len
                y_line = 0.54
            elif s_len <= 1.717:
                ph = (s_len - 1.56) / 0.10
                x = -2.30 + 0.10 * math.sin(ph)
                y_line = 0.44 + 0.10 * math.cos(ph)
            else:
                x = -2.20 - 0.015 * math.sin(c * 6)
                y_line = 0.44 - (s_len - 1.717)
            # Folds & organic loft
            wrinkle = 0.0055 * math.sin(13.0 * c + 4.0 * s_len) + 0.0035 * math.cos(21.0 * s_len - 5.0 * c)
            fold_head = 0.030 * math.exp(-((s_len - 0.10) / 0.055) ** 2)
            edge_flutter = 0.012 * math.sin(s_len * 15.0) * max(0.0, (ac - 0.9) / 0.4)
            x_final = x + (0.012 * math.sin(c * 11.0 + s_len * 6.0) if s_len > 1.5 else 0.0)
            y_final = y_line + (y_off - 0.018) + wrinkle + fold_head
            z_final = -1.20 + z_off + edge_flutter
            row_p.append((x_final, y_final, z_final))
            row_u.append((u * 2.2, v * 2.4))
        pg.append(row_p)
        ug.append(row_u)
    # Origin of bed_duvet at world position on bed so parent transform local offset clean
    d_origin = (-3.10, 0.56, -1.20)
    duvet = make_grid_object('bed_duvet', pg, ug, 0.016, m['duvet'], d_origin, parent=bed, smooth=True)
    ctx.reg(duvet, 'bed', role='duvet')
    ctx.expect('bed_duvet', list(d_origin))

    # Winter thick knitted throw at foot (drapes outside duvet so no z-fighting even if both visible)
    nu_w, nv_w = 26, 36
    pgw, ugw = [], []
    for i in range(nu_w + 1):
        u = i / nu_w
        s_len = 1.16 + u * 0.80  # from x~-2.70 over foot end
        row_p, row_u = [], []
        for j in range(nv_w + 1):
            v = j / nv_w
            c = (v - 0.5) * 2.74
            ac = abs(c)
            sg = 1.0 if c >= 0 else -1.0
            if ac <= 1.0:
                z_off = c
                y_off = 0.036  # sits above duvet loft
            elif ac <= 1.11:
                th = (ac - 1.0) / 0.11
                z_off = sg * (1.0 + 0.11 * math.sin(th))
                y_off = -0.074 + 0.11 * math.cos(th)
            else:
                z_off = sg * 1.11
                y_off = -0.074 - (ac - 1.11) * 1.05
            if s_len <= 1.50:
                x = -3.86 + s_len
                y_line = 0.54
            elif s_len <= 1.657:
                ph = (s_len - 1.50) / 0.10
                x = -2.30 + 0.10 * math.sin(ph)
                y_line = 0.44 + 0.10 * math.cos(ph)
            else:
                x = -2.19
                y_line = 0.44 - (s_len - 1.657) * 1.15
            y = y_line + (y_off - 0.036) + 0.006 * math.sin(c * 28.0) + 0.004 * math.cos(s_len * 30.0)
            z = -1.20 + z_off
            row_p.append((x, y, z))
            row_u.append((u * 1.4, v * 2.8))
        pgw.append(row_p)
        ugw.append(row_u)
    wb_o = (-2.42, 0.56, -1.20)
    wbl = make_grid_object('winter_blanket_extra', pgw, ugw, 0.022, m['knit'], wb_o, parent=bed, smooth=True)
    ctx.reg(wbl, 'appliance', season=['winter', 'snow', 'polarNight'], surface='bedThrow')
    ctx.expect('winter_blanket_extra', list(wb_o))

    # ==================================================================
    # Nightstands, drawers, bedside lamps, summer fan & autumn branch
    # ==================================================================
    for nname, npos in [('nightstand_n', (-4.20, 0.0, -2.52)), ('nightstand_s', (-4.20, 0.0, 0.12))]:
        nx, ny, nz = npos
        mbn = MeshBuilder(npos)
        # Outer shell with real drawer cavities: top slab exact top 0.56, bottom, back, side walls
        mbn.add_box((nx, 0.54, nz), (0.46, 0.04, 0.44), m['walnut'], bevel=0.008)  # top slab y 0.52..0.56
        mbn.add_box((nx - 0.01, 0.06, nz), (0.42, 0.04, 0.42), m['walnut'], bevel=0.004)  # bottom y 0.04..0.08
        mbn.add_box((nx - 0.215, 0.30, nz), (0.03, 0.44, 0.42), m['walnut'], bevel=0.003)  # back x -4.445..-4.385
        for sz in (-0.21, 0.21):
            mbn.add_box((nx, 0.30, nz + sz), (0.44, 0.44, 0.025), m['walnut'], bevel=0.004)  # sides
        # Short recessed feet
        for dx in (-0.17, 0.17):
            for dz in (-0.17, 0.17):
                mbn.add_cylinder((nx + dx, 0.02, nz + dz), 0.018, 0.04, m['walnut'], axis='y', segments=10)
        # Drawer divider & static lower drawer front with 3mm reveal
        mbn.add_box((nx - 0.01, 0.318, nz), (0.40, 0.016, 0.39), m['walnut'], bevel=0.002)
        # Lower drawer front (static part of carcass) from y 0.085 to 0.308
        mbn.add_box((nx + 0.212, 0.196, nz), (0.018, 0.222, 0.392), m['walnut'], bevel=0.004)
        # Brass knob for static lower drawer -> global brass batch
        ctx.batches['brass'].add_sphere((nx + 0.233, 0.20, nz), 0.014, m['brass'], scale=(0.7, 1, 1), segments=12, rings=8)
        nobj = mbn.build_object(nname, npos)
        ctx.reg(nobj, 'wardrobe', kind='nightstand', size=[0.46, 0.56, 0.44])
        ctx.expect(nname, list(npos))

    # Interactive upper drawer on south nightstand: pivot at drawer box bottom center
    dn_piv = (-4.19, 0.34, 0.12)
    mbd = MeshBuilder(dn_piv)
    # Drawer box centered at (-4.19, 0.425, 0.12) size (0.36, 0.17, 0.38) -> y 0.34..0.51
    # Hollow-looking drawer via 5 thin panels so it's an actual box when pulled out!
    mbd.add_box((-4.19, 0.346, 0.12), (0.36, 0.012, 0.38), m['walnut'], bevel=0.002)
    for sz in (-0.185, 0.185):
        mbd.add_box((-4.19, 0.425, 0.12 + sz), (0.36, 0.17, 0.01), m['walnut'], bevel=0.001)
    mbd.add_box((-4.365, 0.425, 0.12), (0.01, 0.17, 0.38), m['walnut'], bevel=0.001)
    # Drawer front panel at x -4.008..-3.99 (flush with carcass front -3.98ish)
    mbd.add_box((-4.00, 0.422, 0.12), (0.018, 0.176, 0.392), m['walnut'], bevel=0.004)
    # Brass knob on drawer
    mbd.add_cylinder((-3.982, 0.422, 0.12), 0.005, 0.022, m['brass'], axis='x', segments=10)
    mbd.add_sphere((-3.970, 0.422, 0.12), 0.014, m['brass'], scale=(0.75, 1, 1), segments=12, rings=8)
    nd_s = mbd.build_object('nightstand_s_drawer', dn_piv, parent=bpy.data.objects['nightstand_s'])
    ctx.reg(nd_s, 'drawer', slideAxis=[1, 0, 0], openOffset=0.22)
    ctx.expect('nightstand_s_drawer', list(dn_piv))

    # Bedside lamps: glowing frosted dome shades as named nodes (1 prim each); brass stems in batch_brass
    for gname, base_pos in [('bedside_lamp_glow', (-4.26, 0.56, -2.38)), ('bedside_lamp_glow_s', (-4.28, 0.56, -0.02))]:
        bx, by, bz = base_pos
        # Brass base & stem into static brass batch (lamps stay on nightstands)
        ctx.batches['brass'].add_cylinder((bx, by + 0.012, bz), 0.056, 0.024, m['brass'], axis='y', segments=24)
        ctx.batches['brass'].add_cylinder((bx, by + 0.09, bz), 0.009, 0.14, m['brass'], axis='y', segments=12)
        # Frosted glass mushroom dome shade at bottom y+0.13
        mbg = MeshBuilder(base_pos)
        prof = [(0.0, 0.255), (0.045, 0.248), (0.082, 0.225), (0.092, 0.185), (0.088, 0.16), (0.0, 0.158)]
        # Use sphere dome lathe centered at shade center (bx, by+0.17, bz) for clean outward normals
        mbg._ellipsoid((bx, by + 0.18, bz), 0.088, (1.0, 0.82, 1.0), m['bedside_glow'], 24, 12)
        go = mbg.build_object(gname, base_pos)
        ctx.reg(go, 'light', material='Mat_BedsideGlow', groups=['bed', 'bedside'])
        ctx.expect(gname, list(base_pos))

    # Summer vintage mint-brass fan on nightstand_s
    fan_base = (-4.12, 0.56, 0.22)
    mbf = MeshBuilder(fan_base)
    fx, fy, fz = fan_base
    # Base & motor housing in mint (fan faces +x)
    mbf.add_cylinder((fx, fy + 0.012, fz), 0.072, 0.024, m['mint'], axis='y', segments=24)
    mbf.add_box((fx - 0.012, fy + 0.065, fz), (0.045, 0.10, 0.04), m['mint'], bevel=0.012)
    mbf.add_cylinder((fx - 0.02, 0.74, fz), 0.048, 0.09, m['mint'], axis='x', segments=20)
    # Brass cage rings & radial wires on brass slot
    mbf.add_torus((fx + 0.01, 0.74, fz), 0.108, 0.0045, m['brass'], axis='x', major=32, minor=6)
    mbf.add_torus((fx + 0.035, 0.74, fz), 0.112, 0.004, m['brass'], axis='x', major=32, minor=6)
    mbf.add_torus((fx + 0.036, 0.74, fz), 0.045, 0.003, m['brass'], axis='x', major=20, minor=5)
    for k in range(10):
        a = 2 * math.pi * k / 10
        dy, dz = math.cos(a) * 0.108, math.sin(a) * 0.108
        mbf.add_tube([(fx + 0.01, 0.74 + dy, fz + dz), (fx + 0.036, 0.74 + dy * 0.45, fz + dz * 0.45)], 0.002, m['brass'], sides=5)
    fan = mbf.build_object('summer_fan', fan_base)
    ctx.reg(fan, 'appliance', season=['summer'])
    ctx.expect('summer_fan', list(fan_base))

    # Fan blades pivot at hub center (-4.055, 0.74, 0.22), rotation axis local X
    fb_piv = (-4.055, 0.74, 0.22)
    mbb = MeshBuilder(fb_piv)
    mbb.add_cylinder(fb_piv, 0.024, 0.025, m['brass'], axis='x', segments=16)
    for k in range(4):
        a = k * math.pi / 2 + 0.4
        # Blade as flattened ellipsoid offset radially in YZ plane, slightly pitched around its radial axis
        cy = 0.74 + math.cos(a) * 0.062
        cz = fz + math.sin(a) * 0.062
        mbb.add_sphere((fb_piv[0] + 0.003, cy, cz), 0.032, m['brass'], scale=(0.16, 1.0, 1.45),
                       segments=14, rings=8, rot=three_rot(a, 0, 0))
    fbl = mbb.build_object('summer_fan_blades', fb_piv, parent=fan)
    ctx.reg(fbl, 'appliance', role='fanBlades', axis=[1, 0, 0], speedRadPerSec=9.0)
    ctx.expect('summer_fan_blades', list(fb_piv))

    # Autumn maple branch on north nightstand (-4.20, 0.56, -2.62)
    ab_o = (-4.20, 0.56, -2.62)
    mba = MeshBuilder(ab_o)
    ax, ay, az = ab_o
    # Brass bud vase
    lathe_loop_closed(mba, [(0.026, 0), (0.034, 0.02), (0.036, 0.08), (0.016, 0.12), (0.012, 0.12), (0.028, 0.06), (0.02, 0.01)], ab_o, m['brass'], segments=20)
    arng = random.Random(404)
    for b in range(3):
        ang = b * 2.1 - 0.5
        top = Vector((ax + math.cos(ang) * 0.14, ay + 0.36 + 0.05 * b, az + math.sin(ang) * 0.14))
        mid = Vector(((ax + top.x) / 2 + 0.02, ay + 0.22, (az + top.z) / 2))
        mba.add_tube([(ax, ay + 0.06, az), mid, top], 0.0035, m['maple'], sides=6)
        for k in range(8):
            u = (k + 1) / 9.0
            p = (Vector((ax, ay + 0.06, az)) * (1 - u) ** 2 + mid * 2 * (1 - u) * u + top * (u ** 2))
            la = ang + (k % 2 * 2 - 1) * 1.1
            leaf_c = p + Vector((math.cos(la) * 0.035, 0.01, math.sin(la) * 0.035))
            # Pointed maple-like diamond leaf via flattened ellipsoid + tip
            mba.add_sphere(leaf_c, 0.026, m['maple'], scale=(1.2, 0.18, 0.75), segments=8, rings=5,
                           rot=three_rot(0, -la, 0.25))
    ab = mba.build_object('autumn_leaf_branch', ab_o)
    ctx.reg(ab, 'appliance', season=['autumn'])
    ctx.expect('autumn_leaf_branch', list(ab_o))

    # ==================================================================
    # Wardrobe + 4 hinged doors + interior clothes + inner glow
    # ==================================================================
    w_o = (-4.18, 0.0, 2.70)
    mbw = MeshBuilder(w_o)
    # Cream lacquer carcass x in [-4.48, -3.88], z in [1.50, 3.90]
    mbw.add_box((-4.18, 0.03, 2.70), (0.58, 0.06, 2.40), m['cream'], bevel=0.006)   # plinth
    mbw.add_box((-4.18, 2.365, 2.70), (0.60, 0.07, 2.40), m['cream'], bevel=0.01)   # top cornice to 2.40
    mbw.add_box((-4.47, 1.20, 2.70), (0.02, 2.28, 2.38), m['cream'], bevel=0.0)     # back
    for zz in (1.515, 3.885):
        mbw.add_box((-4.18, 1.20, zz), (0.60, 2.28, 0.03), m['cream'], bevel=0.004)  # sides
    mbw.add_box((-4.19, 1.20, 2.70), (0.58, 2.28, 0.024), m['cream'], bevel=0.003)    # center divider
    for sy in (0.30, 1.64):
        mbw.add_box((-4.19, sy, 2.70), (0.56, 0.024, 2.34), m['cream'], bevel=0.003)  # shelves
    # Folded linen stacks & boxes on shelves into global ceramic/cream batch
    for zz in (1.80, 2.25, 3.10, 3.50):
        ctx.batches['ceramic'].add_box((-4.22, 1.70, zz), (0.30, 0.09, 0.28), m['linen'], bevel=0.02)
    wardrobe = mbw.build_object('wardrobe', w_o)
    ctx.reg(wardrobe, 'wardrobe', size=[0.60, 2.40, 2.40], facing=[1, 0])
    ctx.expect('wardrobe', list(w_o))

    # Hanging rods in static brass batch
    for za, zb in [(1.54, 2.68), (2.72, 3.86)]:
        ctx.batches['brass'].add_cylinder((( -4.10), 1.86, (za + zb) / 2.0), 0.011, zb - za, m['brass'], axis='z', segments=12)
        # Rotate z-axis cylinder -> axis='z' in add_cylinder is Blender axis? Check: add_cylinder axis param is Three axis ('x','y','z').
    # Note add_cylinder axis='z' creates cylinder along Three Z (length along z) — verify: _lathe_centered axis=='z' -> p=(r cos, r sin, h) Three coords: x=r cos, y=r sin, z=h -> axis along Three z. Correct!

    # Inner warm LED strips node
    mbi = MeshBuilder((-4.16, 1.62, 2.70))
    mbi.add_box((-4.16, 1.62, 2.10), (0.18, 0.01, 0.95), m['lightstrip'], bevel=0.002)
    mbi.add_box((-4.16, 1.62, 3.28), (0.18, 0.01, 0.95), m['lightstrip'], bevel=0.002)
    wig = mbi.build_object('wardrobe_inner_glow', (-4.16, 1.62, 2.70), parent=wardrobe)
    ctx.reg(wig, 'light', material='Mat_LightStrip', defaultHidden=True, groups=['wardrobe'])

    # Hanging boutique dresses inside (2 materials on wardrobe_clothes: rose & lilac silk)
    mbc = MeshBuilder((-4.16, 0.0, 2.70))
    dress_specs = [(-4.14, 1.80, m['rose_fabric']), (-4.14, 2.28, m['velvet_lilac']),
                   (-4.14, 3.12, m['velvet_lilac']), (-4.14, 3.56, m['rose_fabric'])]
    for (dx, dz, mat_d) in dress_specs:
        # Dress cross-section profile (r, y) closed loop around vertical axis
        prof = [(0.02, 1.80), (0.13, 1.78), (0.14, 1.70), (0.10, 1.52), (0.20, 1.10), (0.25, 0.66),
                (0.24, 0.64), (0.19, 1.10), (0.095, 1.52), (0.0, 1.70)]
        # Pleated skirt via angular modulation: build custom rings
        rings = []
        segs = 32
        levels = [(0.0, 0.66), (0.21, 0.68), (0.19, 0.95), (0.15, 1.24), (0.09, 1.52), (0.13, 1.70), (0.11, 1.78), (0.02, 1.80)]
        for (rr, yy) in levels:
            ring = []
            for j in range(segs):
                a = 2 * math.pi * j / segs
                pleat = 1.0 + (0.09 * math.sin(7 * a + yy * 3.0) if yy < 1.4 else 0.03 * math.sin(5 * a))
                # Slightly flattened front-to-back (x depth scale 0.62, z shoulder width 1.0)
                ring.append(Vector((dx + rr * math.cos(a) * 0.62 * pleat, yy, dz + rr * math.sin(a) * pleat)))
            rings.append(ring)
        faces_d = []
        for i in range(len(rings) - 1):
            for j in range(segs):
                j2 = (j + 1) % segs
                faces_d.append([rings[i][j], rings[i][j2], rings[i + 1][j2], rings[i + 1][j]])
        faces_d.append(list(reversed(rings[0])))
        faces_d.append(rings[-1])
        mbc._emit_custom(faces_d, (0, 0, 0), mat_d, None, smooth=True)
        # Brass hanger triangle on rod
        ctx.batches['brass'].add_tube([(dx, 1.86, dz), (dx - 0.15, 1.75, dz), (dx + 0.15, 1.75, dz), (dx, 1.86, dz)], 0.003, m['brass'], sides=6)
    wc_obj = mbc.build_object('wardrobe_clothes', (-4.16, 0.0, 2.70), parent=wardrobe)
    ctx.reg(wc_obj, 'wardrobe', role='clothes')

    # Four hinged doors with exact hinges & doorSign
    door_defs = [
        (1, -3.88, 1.50, 1.0),    # extends +z 0.595
        (2, -3.88, 2.695, -1.0),  # extends -z 0.591
        (3, -3.88, 2.705, 1.0),   # extends +z 0.591
        (4, -3.88, 3.90, -1.0),   # extends -z 0.591
    ]
    door_w = 0.592
    for (di, hx, hz, sgn) in door_defs:
        piv = (hx, 0.0, hz)
        mbd = MeshBuilder(piv)
        z_near = hz + sgn * 0.003
        z_far = hz + sgn * (door_w - 0.003)
        z_mid = (z_near + z_far) / 2.0
        # Walnut door frame: 2 vertical stiles + top/bottom rails, slab x from -3.878 to -3.854
        # All z offsets measured from hinge hz along leaf direction sgn (no world-axis mixup).
        for off_z in (0.028, door_w - 0.028):
            zz = hz + sgn * off_z
            mbd.add_box((hx + 0.012, 1.19, zz), (0.024, 2.30, 0.05), m['walnut'], bevel=0.004)
        for yy in (0.065, 2.315):
            mbd.add_box((hx + 0.012, yy, z_mid), (0.024, 0.05, door_w - 0.10), m['walnut'], bevel=0.004)
        # Inner panel backing + vertical flutes (same walnut material)
        mbd.add_box((hx + 0.008, 1.19, z_mid), (0.012, 2.20, door_w - 0.095), m['walnut'], bevel=0.002)
        n_fl = 10
        for k in range(n_fl):
            zz = hz + sgn * (0.055 + (k + 0.5) * ((door_w - 0.11) / n_fl))
            mbd.add_box((hx + 0.015, 1.19, zz), (0.010, 2.18, 0.018), m['walnut'], bevel=0.002)
        # Brass vertical pull handle on front face (x ~ -3.848), near meeting stile
        hz_off = z_far - sgn * 0.075
        mbd.add_cylinder((hx + 0.036, 1.10, hz_off), 0.006, 0.40, m['brass'], axis='y', segments=10)
        for hy in (0.92, 1.28):
            mbd.add_cylinder((hx + 0.024, hy, hz_off), 0.005, 0.022, m['brass'], axis='x', segments=8)
        dob = mbd.build_object(f'wardrobe_door_{di}', piv)
        ctx.reg(dob, 'wardrobe', hinge=piv, axis=[0, 1, 0], doorSign=(1 if sgn > 0 else -1),
                openAngle=(1.13 if sgn > 0 else -1.13))
        ctx.expect(f'wardrobe_door_{di}', list(piv))

    # ==================================================================
    # Arched floor mirror leaning gently + high-reflectance mirror surface
    # ==================================================================
    mir_o = (-2.55, 0.0, 3.85)
    tilt = 0.085
    Rm = three_rot(tilt, 0, 0)
    mbm = MeshBuilder((0.0, 0.0, 0.0))  # local coords relative to mirror bottom center, world transform below
    # Arch outline in local Three (x, y, z=0): width 0.68 (half 0.34), straight height 1.41 + radius 0.34 -> 1.75
    pts_arch = arch_points_xz(0.0, 0.0, 0.0, 0.68, 1.75, n_arc=28)
    frame_path = [(p[0], p[1], -0.01) for p in pts_arch]
    mbm.add_tube(frame_path, 0.018, m['brass'], sides=12)
    # Back board (dark walnut arch slab) in local Three coords around (0,0,0)
    back_poly = [Vector((p[0] * 0.98, p[1] * 0.995, 0.02)) for p in pts_arch]
    faces_b = []
    ctr = Vector((0.0, 0.85, 0.02))
    n_b = len(back_poly)
    for i in range(n_b):
        p0, p1 = back_poly[i], back_poly[(i + 1) % n_b]
        faces_b.append([p0, p1, Vector((p1.x, p1.y, 0.045)), Vector((p0.x, p0.y, 0.045))])
        faces_b.append([ctr + Vector((0, 0, 0.025)), p0, p1])
    mbm._emit_custom(faces_b, (0, 0, 0), m['walnut'], None, smooth=False)
    mbm.add_box((0.0, 0.02, 0.0), (0.66, 0.04, 0.07), m['walnut'], bevel=0.01)
    Rm = three_rot(tilt, 0, 0)
    mf = mbm.build_object('mirror_floor', mir_o, rot_three=Rm)
    ctx.reg(mf, 'mirror', size=[0.68, 1.75, 0.08], tiltDeg=round(math.degrees(tilt), 2), facing=[0, -1])
    ctx.expect('mirror_floor', list(mir_o))

    # Mirror surface polygon in local mirror coords around (0,0,0), object placed at world mir_o with same Rm
    ms_pts = [Vector((p[0] * 0.94, p[1] * 0.985 + 0.012, -0.016)) for p in pts_arch]
    mbs = MeshBuilder((0.0, 0.0, 0.0))
    faces_ms = []
    cm = Vector((0.0, 0.88, -0.016))
    for i in range(len(ms_pts)):
        p0, p1 = ms_pts[i], ms_pts[(i + 1) % len(ms_pts)]
        faces_ms.append([cm, p0, p1])
    mbs._emit_custom(faces_ms, (0, 0, 0), m['mirror'], None, smooth=False)
    ms = mbs.build_object('mirror_surface', mir_o, rot_three=Rm, parent=mf)
    ctx.reg(ms, 'mirror', material='Mat_Mirror')
    ctx.expect('mirror_surface', list(mir_o))
    # Fairy star beads along mirror frame -> merged into ceiling_cove LightStrip material (0 extra prims)
    for i in range(0, len(pts_arch), 3):
        p = pts_arch[i]
        wp = Rm @ Vector((p[0], p[1], -0.026)) + Vector(mir_o)
        ctx.batches['lightstrip_static'].add_sphere(wp, 0.007, m['lightstrip'], scale=(1, 1, 1), segments=6, rings=4)

    # ==================================================================
    # Curved desk, drawers, paper, lamp, crystal podium, arched wall shelf, chair
    # ==================================================================
    dk_o = (4.05, 0.0, -3.05)
    mbk = MeshBuilder(dk_o)
    # Walnut rim band under cream top (x in ~[3.66,4.45], z in [-3.83,-2.27])
    pts_top = superellipse_pts(4.055, -3.05, 0.395, 0.79, exp=3.2, n=64, wobble=0.018, phase=0.7)
    extrude_plan(mbk, pts_top, 0.696, 0.74, m['cream'])
    # Walnut under-rim & curved waterfall legs (walnut material slot 2)
    extrude_plan(mbk, superellipse_pts(4.06, -3.05, 0.39, 0.785, exp=3.2, n=64), 0.682, 0.699, m['walnut'])
    # Curved waterfall side panels at north (z~-3.78) and south (z~-2.32) with gentle taper
    for (za, zb) in [(-3.82, -3.77), (-2.33, -2.28)]:
        mbk.add_box((4.06, 0.341, (za + zb) / 2.0), (0.68, 0.682, 0.042), m['walnut'], bevel=0.012)
    # Under-desk drawer cabinet rails on east side (leave open bays for drawers along -x)
    for zz in (-3.78, -3.19, -2.91, -2.31):
        mbk.add_box((4.25, 0.636, zz), (0.38, 0.095, 0.02), m['walnut'], bevel=0.003)
    mbk.add_box((4.425, 0.636, -3.05), (0.02, 0.095, 1.50), m['walnut'], bevel=0.002)
    desk = mbk.build_object('desk', dk_o)
    ctx.reg(desk, 'desk', size=[0.80, 0.74, 1.60], topY=0.74, facing=[1, 0])
    ctx.expect('desk', list(dk_o))

    for idx, dz_c in [(1, -3.48), (2, -2.62)]:
        dp = (4.23, 0.595, dz_c)
        mbd = MeshBuilder(dp)
        # Box panels y 0.595..0.688, x 4.05..4.41, width z 0.50
        mbd.add_box((4.23, 0.600, dz_c), (0.36, 0.01, 0.50), m['walnut'], bevel=0.002)
        for zz in (dz_c - 0.245, dz_c + 0.245):
            mbd.add_box((4.23, 0.642, zz), (0.36, 0.09, 0.01), m['walnut'], bevel=0.001)
        mbd.add_box((4.405, 0.642, dz_c), (0.01, 0.09, 0.50), m['walnut'], bevel=0.001)
        # Front panel facing -x at x~4.048
        mbd.add_box((4.05, 0.642, dz_c), (0.018, 0.096, 0.52), m['walnut'], bevel=0.004)
        # Recessed brass-free finger pull lip in walnut
        mbd.add_box((4.042, 0.682, dz_c), (0.012, 0.014, 0.22), m['walnut'], bevel=0.003)
        dobj = mbd.build_object(f'desk_drawer_{idx}', dp)
        ctx.reg(dobj, 'drawer', slideAxis=[-1, 0, 0], openOffset=-0.24)
        ctx.expect(f'desk_drawer_{idx}', list(dp))

    # Writing paper with gently curled corner (origin exact (4.00, 0.745, -3.05))
    nu_p, nv_p = 10, 14
    ppg, pup = [], []
    for i in range(nu_p + 1):
        u = i / nu_p
        row_p, row_u = [], []
        for j in range(nv_p + 1):
            v = j / nv_p
            x = 4.00 + (u - 0.5) * 0.22
            z = -3.05 + (v - 0.5) * 0.30
            curl = 0.011 * (max(0.0, u - 0.65) / 0.35) ** 2 * (max(0.0, v - 0.6) / 0.4) ** 2
            y = 0.741 + curl + 0.0012 * math.sin(u * 5)
            row_p.append((x, y, z))
            row_u.append((u, v))
        ppg.append(row_p)
        pup.append(row_u)
    paper = make_grid_object('paper_sheet', ppg, pup, 0.0014, m['paper'], (4.00, 0.745, -3.05), parent=desk)
    ctx.reg(paper, 'decor', role='writingPaper', size=[0.22, 0.002, 0.30])
    ctx.expect('paper_sheet', [4.00, 0.745, -3.05])

    # Brass pen on desk at penPad [4.12, 0.745, -2.95]
    ctx.batches['brass'].add_cylinder((4.12, 0.747, -2.95), 0.004, 0.14, m['brass'], axis='z', segments=10)

    # Desk lamp at (4.18, 0.74, -3.62) with gooseneck & mushroom shade + glowing bulb child
    dl_o = (4.18, 0.74, -3.62)
    mbl = MeshBuilder(dl_o)
    mbl.add_cylinder((4.18, 0.754, -3.62), 0.072, 0.028, m['brass'], axis='y', segments=28)
    neck_pts = []
    for i in range(25):
        u = i / 24.0
        # Bezier from base (4.18,0.76) up & over to shade neck (4.12,1.05)
        x = (1 - u) ** 2 * 4.18 + 2 * (1 - u) * u * 4.19 + u * u * 4.12
        y = (1 - u) ** 2 * 0.76 + 2 * (1 - u) * u * 1.14 + u * u * 1.06
        neck_pts.append((x, y, -3.62))
    mbl.add_tube(neck_pts, 0.008, m['brass'], sides=10)
    # Mushroom dome shade around (4.12, 1.045, -3.62)
    shade_prof = [(0.0, 1.09), (0.045, 1.085), (0.09, 1.06), (0.106, 1.032), (0.098, 1.032), (0.04, 1.055), (0.0, 1.06)]
    # Shade profile already in absolute y; center xz offset via emit at center (4.12,0,-3.62) with local points x relative:
    # Build shade directly using explicit world points lathe helper:
    lathe_at(mbl, shade_prof, (4.12, 0.0, -3.62), m['brass'], segments=32)
    dlamp = mbl.build_object('desk_lamp', dl_o, parent=desk)
    ctx.reg(dlamp, 'light', switchPos=[4.12, 0.98, -3.58])
    ctx.expect('desk_lamp', list(dl_o))

    mbg2 = MeshBuilder((4.12, 1.0, -3.62))
    mbg2._ellipsoid((4.12, 1.015, -3.62), 0.058, (1.0, 0.72, 1.0), m['desk_glow'], 20, 10)
    dlg = mbg2.build_object('desk_lamp_glow', (4.12, 1.0, -3.62), parent=dlamp)
    ctx.reg(dlg, 'light', material='Mat_DeskLampGlow', groups=['desk'])
    ctx.expect('desk_lamp_glow', [4.12, 1.0, -3.62])

    # Product crystal podium on desk (4.05, 0.74, -2.50) diameter 0.26 height 0.11
    pod_o = (4.05, 0.74, -2.50)
    mbpod = MeshBuilder(pod_o)
    mbpod.add_cylinder((4.05, 0.74 + 0.043, -2.50), 0.13, 0.086, m['marble'], axis='y', segments=36)
    # Top transparent prism pad (0.024 thick from y=0.826 to 0.85)
    mbpod.add_cylinder((4.05, 0.838, -2.50), 0.124, 0.024, m['crystal'], axis='y', segments=8)
    ctx.batches['brass'].add_torus((4.05, 0.828, -2.50), 0.128, 0.003, m['brass'], axis='y', major=36, minor=6)
    podium = mbpod.build_object('product_podium', pod_o, parent=desk)
    ctx.reg(podium, 'portal', role='productHolopad', topY=0.85)
    ctx.expect('product_podium', list(pod_o))

    # Snow globe on desk (4.16, 0.74, -3.36)
    sg_o = (4.16, 0.74, -3.36)
    mbsg = MeshBuilder(sg_o)
    mbsg.add_cylinder((4.16, 0.754, -3.36), 0.052, 0.028, m['walnut'], axis='y', segments=24)
    # Tiny wooden snow chalet inside (base + pitched roof via prism boxes rotated)
    mbsg.add_box((4.16, 0.795, -3.36), (0.042, 0.034, 0.036), m['walnut'], bevel=0.002)
    mbsg.add_box((4.16, 0.820, -3.36), (0.048, 0.012, 0.042), m['walnut'], bevel=0.002, rot=three_rot(0.55, 0, 0))
    # Crystal glass globe sphere radius 0.075 centered at y=0.828
    mbsg._ellipsoid((4.16, 0.828, -3.36), 0.075, (1, 1, 1), m['glass'], 16, 10)
    sglobe = mbsg.build_object('snow_globe', sg_o, parent=desk)
    ctx.reg(sglobe, 'appliance', season=['winter', 'snow'], kind='snowGlobe')
    ctx.expect('snow_globe', list(sg_o))

    # Wall shelf arched niche at center (4.37, 1.62, -3.05)
    ws_o = (4.37, 1.62, -3.05)
    mbws = MeshBuilder(ws_o)
    # Arched back panel in YZ plane at x 4.48..4.50: width along z 1.50 (z -3.80..-2.30), y 1.15..2.15
    # Build arch outline in (z, y) mapped to points (x=4.49, y, z)
    r_n = 0.75
    straight_top = 2.15 - r_n  # 1.40
    outline_zy = [(-3.80, 1.15), (-3.80, straight_top)]
    for i in range(1, 24):
        a = math.pi - math.pi * i / 24
        # z = -3.05 + r*cos(a), y = straight_top + r*sin(a) -> at a=pi z=-3.80, at a=0 z=-2.30
        outline_zy.append((-3.05 + r_n * math.cos(a), straight_top + r_n * math.sin(a)))
    outline_zy += [(-2.30, straight_top), (-2.30, 1.15)]
    # Extrude along x from 4.48 to 4.50 via custom quads
    n_o = len(outline_zy)
    x0p, x1p = 4.48, 4.50
    f_arch = []
    for i in range(n_o):
        z0, y0 = outline_zy[i]
        z1, y1 = outline_zy[(i + 1) % n_o]
        f_arch.append([Vector((x0p, y0, z0)), Vector((x1p, y0, z0)), Vector((x1p, y1, z1)), Vector((x0p, y1, z1))])
        f_arch.append([Vector((x1p, y0, z0)), Vector((x1p, y1, z1)), Vector((x0p, y1, z1)), Vector((x0p, y0, z0))])
    mbws._emit_custom(f_arch, (0, 0, 0), m['walnut'], None, smooth=False)
    # Arch molding rim tube along outline on front x=4.475
    tube_pts = [(4.474, y, z) for (z, y) in outline_zy]
    mbws.add_tube(tube_pts, 0.011, m['walnut'], sides=8, closed=True)
    # 3 curved walnut floating shelves with tops at exact y=1.22, 1.56, 1.90
    for ytop in (1.22, 1.56, 1.90):
        # Plan outline in XZ: back at x=4.485, curved front reaching x=4.20 at center
        poly_s = [(4.485, -3.77), (4.24, -3.77)]
        for i in range(25):
            u = i / 24.0
            zz = -3.77 + u * 1.44
            xx = 4.24 - 0.04 * math.sin(math.pi * u)  # bows out gently to 4.20
            poly_s.append((xx, zz))
        poly_s += [(4.24, -2.33), (4.485, -2.33)]
        extrude_plan(mbws, poly_s, ytop - 0.028, ytop, m['walnut'])
    wshelf = mbws.build_object('wall_shelf_desk', ws_o)
    ctx.reg(wshelf, 'shelf', center=[4.37, 1.62, -3.05], shelfTops=[1.22, 1.56, 1.90])
    ctx.expect('wall_shelf_desk', list(ws_o))
    # Fix book heights on wall shelf to exact shelf tops (books were added in arch at 1.22 etc. -> exact!)

    # Small crystal & books decor on wall shelves: Sculta crystal cluster miniature on middle shelf top y=1.56
    msc = MeshBuilder((4.30, 1.56, -2.42))
    if 'crystal' in sc:
        emit_imported(msc, sc['crystal'][0], sc['crystal'][1], (4.30, 1.56, -2.47), m['crystal'], scale=0.42, smooth=False)
        csh = msc.build_object('wall_shelf_crystal', (4.30, 1.56, -2.47))
        ctx.reg(csh, 'decor', role='crystalDecor')
        ctx.expect('wall_shelf_crystal', [4.30, 1.56, -2.47])

    # Desk chair: brass star base root + swivel upholstered seat/back child pivot (3.22, 0.43, -3.05)
    dc_o = (3.22, 0.0, -3.05)
    mdcb = MeshBuilder(dc_o)
    mdcb.add_cylinder((3.22, 0.21, -3.05), 0.024, 0.34, m['brass'], axis='y', segments=16)
    for k in range(5):
        a = 2 * math.pi * k / 5.0
        ca, sa = math.cos(a), math.sin(a)
        pts_leg = [(3.22, 0.08, -3.05), (3.22 + ca * 0.24, 0.055, -3.05 + sa * 0.24)]
        mdcb.add_tube(pts_leg, 0.013, m['brass'], sides=8)
        mdcb.add_sphere((3.22 + ca * 0.24, 0.028, -3.05 + sa * 0.24), 0.028, m['brass'], scale=(0.8, 1, 0.8), segments=10, rings=6)
    dcbase = mdcb.build_object('desk_chair', dc_o)
    ctx.reg(dcbase, 'chair', seatHeight=0.44, facing=[1, 0], seatSurface=[3.22, 0.44, -3.05])
    ctx.expect('desk_chair', list(dc_o))

    sw_piv = (3.22, 0.43, -3.05)
    mbsw = MeshBuilder(sw_piv)
    # Seat cushion superellipse slab y 0.345..0.44 (exact seat top 0.44), centered slightly toward +x
    seat_pts = superellipse_pts(3.235, -3.05, 0.235, 0.235, exp=3.4, n=48)
    extrude_plan(mbsw, seat_pts, 0.345, 0.44, m['boucle'])
    # Plump seat crown (rounded top cap superellipsoid flattened at seat top)
    mbsw._ellipsoid((3.23, 0.412, -3.05), 0.225, (1.0, 0.13, 1.02), m['boucle'], 28, 10)
    # Wrap-around backrest shell on -x side (facing +x): partial lathe around chair center (3.22,-3.05)
    prof_back = [(0.21, 0.36), (0.265, 0.37), (0.275, 0.56), (0.268, 0.80), (0.245, 0.86), (0.20, 0.865), (0.185, 0.82), (0.19, 0.60)]
    # Angle in shell_tub: x = cx + r*sin(a), z = cz + r*cos(a). Back at -x -> angle a around -pi/2 (since sin(-pi/2)=-1 -> x=cx-r)
    shell_tub(mbsw, (3.22, -3.05), prof_back, -math.pi / 2, math.radians(125), m['boucle'], segments=36)
    # Soft rounded armrests on z sides rising to 0.63
    for az in (-0.235, 0.235):
        mbsw.add_box((3.22, 0.60, -3.05 + az), (0.28, 0.06, 0.07), m['boucle'], bevel=0.028)
    dsw = mbsw.build_object('desk_chair_swivel', sw_piv, parent=dcbase)
    ctx.reg(dsw, 'chair', role='swivelSeat', pivot=sw_piv, seatHeight=0.44)
    ctx.expect('desk_chair_swivel', list(sw_piv))

    # ==================================================================
    # Fireplace with recessed firebox, glowing ember bed, crossed flame ribbons & mantel decor
    # ==================================================================
    fp_o = (1.77, 0.0, -3.62)
    mbfp = MeshBuilder(fp_o)
    # Walnut cabinet parts around opening (opening x 1.46..2.08 width 0.62, y 0.24..0.64 height 0.40)
    mbfp.add_box((1.395, 0.45, -3.62), (0.13, 0.90, 0.40), m['walnut'], bevel=0.006)   # left pier x 1.33..1.46
    mbfp.add_box((2.145, 0.45, -3.62), (0.13, 0.90, 0.40), m['walnut'], bevel=0.006)   # right pier x 2.08..2.21
    mbfp.add_box((1.77, 0.12, -3.62), (0.88, 0.24, 0.40), m['walnut'], bevel=0.006)    # hearth base y 0..0.24
    mbfp.add_box((1.77, 0.775, -3.62), (0.88, 0.25, 0.40), m['walnut'], bevel=0.006)   # lintel y 0.64..0.89
    # Mantel shelf slab exact top y=0.95
    mbfp.add_box((1.77, 0.922, -3.615), (0.88, 0.056, 0.41), m['walnut'], bevel=0.008) # top at 0.95
    # Slate stone firebox lining & surround trim
    mbfp.add_box((1.77, 0.44, -3.775), (0.62, 0.40, 0.02), m['slate'], bevel=0.0)      # firebox back
    mbfp.add_box((1.77, 0.246, -3.60), (0.62, 0.012, 0.32), m['slate'], bevel=0.0)     # firebox floor
    # Slate inner jamb reveals & surround frame on front face z=-3.42
    for xx in (1.458, 2.082):
        mbfp.add_box((xx, 0.44, -3.55), (0.014, 0.40, 0.24), m['slate'], bevel=0.002)
    mbfp.add_box((1.77, 0.642, -3.415), (0.68, 0.028, 0.018), m['slate'], bevel=0.003)
    mbfp.add_box((1.44, 0.44, -3.415), (0.028, 0.42, 0.018), m['slate'], bevel=0.003)
    mbfp.add_box((2.10, 0.44, -3.415), (0.028, 0.42, 0.018), m['slate'], bevel=0.003)
    fireplace = mbfp.build_object('fireplace', fp_o)
    ctx.reg(fireplace, 'fireplace', size=[0.88, 0.95, 0.40], opening=[0.62, 0.40])
    ctx.expect('fireplace', list(fp_o))

    # Mantel decor into global static batches (candles, small clock, CC0 vases)
    for cx_m, ch in [(1.42, 0.14), (2.12, 0.11)]:
        ctx.batches['ceramic'].add_cylinder((cx_m, 0.95 + ch / 2, -3.56), 0.022, ch, m['cup'], axis='y', segments=16)
        ctx.batches['brass'].add_cylinder((cx_m, 0.95 + 0.012, -3.56), 0.032, 0.024, m['brass'], axis='y', segments=16)
        ctx.batches['lightstrip_static'].add_sphere((cx_m, 0.95 + ch + 0.01, -3.56), 0.007, m['lightstrip'], scale=(0.7, 1.6, 0.7), segments=8, rings=6)
    # Mantel clock
    ctx.batches['brass'].add_cylinder((1.58, 1.04, -3.60), 0.065, 0.026, m['brass'], axis='z', segments=24)
    ctx.batches['ceramic'].add_cylinder((1.58, 1.04, -3.584), 0.055, 0.006, m['cup'], axis='z', segments=24)
    ctx.batches['brass'].add_box((1.58, 0.968, -3.60), (0.08, 0.035, 0.04), m['brass'], bevel=0.005)
    if 'cc0_brass_vase' in sc:
        emit_imported(ctx.batches['brass'], sc['cc0_brass_vase'][0], sc['cc0_brass_vase'][1],
                      (1.96, 0.95, -3.60), m['brass'], scale=0.82 / max(1e-6, sc['cc0_brass_vase'][2][1]), smooth=True)

    # Embers coal bed node
    mbe = MeshBuilder((1.77, 0.25, -3.58))
    erng = random.Random(88)
    for i in range(24):
        ex = erng.uniform(1.49, 2.05)
        ez = erng.uniform(-3.70, -3.49)
        ey = 0.26 + erng.uniform(0.0, 0.035)
        mbe._ellipsoid((ex, ey, ez), erng.uniform(0.022, 0.042), (1.2, 0.65, 1.0), m['embers'], 10, 6,
                       rot=three_rot(0, erng.uniform(0, 3.14), 0))
    emb = mbe.build_object('fireplace_embers', (1.77, 0.25, -3.58), parent=fireplace)
    ctx.reg(emb, 'fireplace', material='Mat_Embers')
    ctx.expect('fireplace_embers', [1.77, 0.25, -3.58])

    # Flame ribbons crossed & angled toward SE camera (5 tongues, 1 material Mat_Flame)
    mbfm = MeshBuilder((1.77, 0.28, -3.57))
    fl_specs = [(1.56, -3.57, 0.25, 0.065, -0.45), (1.66, -3.53, 0.33, 0.08, 0.3),
                (1.78, -3.58, 0.35, 0.085, -0.15), (1.89, -3.52, 0.29, 0.075, 0.55),
                (1.98, -3.57, 0.23, 0.06, -0.3)]
    for fi, (fx, fz, fh, fw, yaw_off) in enumerate(fl_specs):
        base_yaw = math.atan2(0.55, 0.83) + yaw_off  # facing roughly SE toward default camera
        nu_f, nv_f = 5, 12
        pg_f, ug_f = [], []
        for i in range(nu_f + 1):
            u = i / nu_f  # across width
            row_p, row_u = [], []
            for j in range(nv_f + 1):
                v = j / nv_f  # up height
                hw = fw * 0.5 * math.sin(math.pi * min(1.0, v * 0.92 + 0.08)) ** 0.7 * (1 - 0.75 * (v ** 3))
                lat = (u - 0.5) * 2 * hw
                bend = 0.035 * math.sin(v * 5.5 + fi * 1.7) * (v ** 1.2)
                dx_local = lat * math.cos(base_yaw) + (bend) * math.sin(base_yaw)
                dz_local = -lat * math.sin(base_yaw) + (bend) * math.cos(base_yaw)
                y = 0.275 + fh * v
                row_p.append((fx + dx_local, y, fz + dz_local))
                row_u.append((u, v))
            pg_f.append(row_p)
            pg_u = row_u
            ug_f.append(row_u)
        # Append grid faces directly into mbfm with Mat_Flame (no solidify needed -> 1 prim)
        slot_f = mbfm._slot(m['flame'])
        off_f = mbfm._local(Vector((1.77, 0.28, -3.57)))  # we will offset using _emit_custom? Use direct points with center=(0,0,0)
        # Direct convert points to mesh local via _local on each point
        vids = {}
        for i in range(nu_f + 1):
            for j in range(nv_f + 1):
                q = Vector(pg_f[i][j]) - Vector(mbfm.origin)
                vids[(i, j)] = mbfm.bm.verts.new(B(q))
        for i in range(nu_f):
            for j in range(nv_f):
                q = [vids[(i, j)], vids[(i + 1, j)], vids[(i + 1, j + 1)], vids[(i, j + 1)]]
                try:
                    f = mbfm.bm.faces.new(q)
                    f.material_index = slot_f
                    f.smooth = True
                except ValueError:
                    pass
    fl = mbfm.build_object('fireplace_flame', (1.77, 0.28, -3.57), parent=fireplace)
    ctx.reg(fl, 'fireplace', material='Mat_Flame')
    ctx.expect('fireplace_flame', [1.77, 0.28, -3.57])

    # Winter heater beside fireplace at (2.62, 0, -3.52)
    wh_o = (2.62, 0.0, -3.52)
    mbwh = MeshBuilder(wh_o)
    mbwh.add_box((2.62, 0.22, -3.52), (0.32, 0.40, 0.17), m['cream'], bevel=0.03)
    mbwh.add_box((2.62, 0.016, -3.52), (0.28, 0.032, 0.15), m['walnut'], bevel=0.008)
    heater = mbwh.build_object('winter_heater', wh_o)
    ctx.reg(heater, 'appliance', season=['winter'], size=[0.32, 0.42, 0.18])
    ctx.expect('winter_heater', list(wh_o))

    mgh = MeshBuilder((2.62, 0.23, -3.432))
    for k in range(5):
        yy = 0.13 + k * 0.05
        mgh.add_cylinder((2.62, yy, -3.432), 0.006, 0.25, m['heater_glow'], axis='x', segments=10)
    hg = mgh.build_object('heater_glow', (2.62, 0.23, -3.432), parent=heater)
    ctx.reg(hg, 'light', material='Mat_HeaterGlow', defaultHidden=False, groups=['heater', 'winter'])
    ctx.expect('heater_glow', [2.62, 0.23, -3.432])

    # ==================================================================
    # Reading nook: cloud tub chair, arc floor lamp, marble side table, star lamp,
    # water cup, spring blossom vase, cloud/layered rug
    # ==================================================================
    rc_o = (1.85, 0.0, -1.25)
    mbrc = MeshBuilder(rc_o)
    # Rounded upholstered cloud base y 0.10..0.32
    base_pts = superellipse_pts(1.85, -1.25, 0.375, 0.37, exp=2.6, n=56)
    extrude_plan(mbrc, base_pts, 0.10, 0.32, m['boucle'])
    # Plump seat cushion with top exact y=0.43
    seat_pts2 = superellipse_pts(1.85, -1.26, 0.31, 0.29, exp=2.6, n=48)
    extrude_plan(mbrc, seat_pts2, 0.30, 0.43, m['boucle'])
    # Continuous curved tub shell: inner R=0.28, outer R=0.365, back height 0.86 tapering to arms 0.58
    prof_shell = []
    # Outer wall bottom->top (for each angle top varies -> build custom shell below)
    na = 48
    a0, a1 = -math.radians(78), math.radians(78)  # back at +z -> angle 0 gives +z
    rings_in, rings_out = [], []
    prof_loop_levels = [0, 1, 2, 3, 4, 5]
    # Cross section points parameterized along perimeter of closed cross-section (u_cross in 0..1)
    grid_shell = []
    for i in range(na + 1):
        a = a0 + (a1 - a0) * i / na
        top_y = 0.60 + 0.26 * (max(0.0, math.cos(a / (math.radians(78)) * math.pi / 2))) ** 1.4
        cross = [
            (0.365, 0.11), (0.368, top_y - 0.06), (0.355, top_y - 0.008),
            (0.285, top_y - 0.008), (0.274, top_y - 0.06), (0.275, 0.31),
        ]
        row = []
        for (r, y) in cross:
            row.append(Vector((1.85 + r * math.sin(a), y, -1.25 + r * math.cos(a))))
        grid_shell.append(row)
    faces_sh = []
    ncr = 6
    for i in range(na):
        for j in range(ncr):
            j2 = (j + 1) % ncr
            faces_sh.append([grid_shell[i][j], grid_shell[i + 1][j], grid_shell[i + 1][j2], grid_shell[i][j2]])
    faces_sh.append(list(reversed(grid_shell[0])))
    faces_sh.append(grid_shell[-1])
    mbrc._emit_custom(faces_sh, (0, 0, 0), m['boucle'], None, smooth=True)
    read_chair = mbrc.build_object('read_chair', rc_o)
    # Walnut short tapered legs into global walnut batch (static on floor)
    for dx, dz in [(-0.26, -0.25), (0.26, -0.25), (-0.26, 0.25), (0.26, 0.25)]:
        ctx.batches['walnut'].add_cylinder((1.85 + dx, 0.06, -1.25 + dz), 0.022, 0.12, m['walnut'], axis='y', segments=12, r_top=0.016)
    ctx.reg(read_chair, 'chair', seatHeight=0.43, facing=[0, -1], facingDir=[0, 0, -1], seatSurface=[1.85, 0.43, -1.25])
    ctx.expect('read_chair', list(rc_o))
    # Lumbar pillow on read chair into static lilac soft batch
    pillow_add(ctx.batches['soft'], (1.85, 0.565, -1.04), (0.28, 0.14, 0.38), m['velvet_lilac'],
               rot=three_rot(1.25, 0, 0))

    # Floor arc lamp at (2.56, 0, -1.72) height ~1.58
    fl_o = (2.56, 0.0, -1.72)
    mbfl = MeshBuilder(fl_o)
    mbfl.add_cylinder((2.56, 0.015, -1.72), 0.15, 0.03, m['brass'], axis='y', segments=32)
    stem_pts = [(2.56, 0.03, -1.72), (2.56, 0.9, -1.72), (2.55, 1.40, -1.72)]
    for i in range(17):
        t = i / 16.0
        # Curved neck from (2.55,1.40) to shade top (2.27,1.53)
        x = (1 - t) ** 2 * 2.55 + 2 * (1 - t) * t * 2.47 + t * t * 2.28
        y = (1 - t) ** 2 * 1.40 + 2 * (1 - t) * t * 1.62 + t * t * 1.55
        stem_pts.append((x, y, -1.72))
    mbfl.add_tube(stem_pts, 0.010, m['brass'], sides=12)
    # Bell shade at (2.28, 1.51) height 0.12
    lathe_loop_closed(mbfl, [(0.018, 0.12), (0.065, 0.10), (0.115, 0.015), (0.12, 0.0), (0.112, 0.0), (0.06, 0.085), (0.014, 0.105)],
                      (2.28, 1.45, -1.72), m['brass'], segments=28)
    fl_lamp = mbfl.build_object('lamp_floor_read', fl_o)
    ctx.reg(fl_lamp, 'light', height=1.58, switchPos=[2.50, 1.1, -1.72])
    ctx.expect('lamp_floor_read', list(fl_o))

    mbflg = MeshBuilder((2.28, 1.47, -1.72))
    mbflg._ellipsoid((2.28, 1.47, -1.72), 0.052, (1, 0.85, 1), m['floor_glow'], 20, 10)
    flg = mbflg.build_object('lamp_floor_glow', (2.28, 1.47, -1.72), parent=fl_lamp)
    ctx.reg(flg, 'light', material='Mat_FloorLampGlow', groups=['floor', 'readLamp'])
    ctx.expect('lamp_floor_glow', [2.28, 1.47, -1.72])

    # All-marble pedestal side table at (2.62, 0, -0.98), top exact 0.52 diameter 0.44
    ts_o = (2.62, 0.0, -0.98)
    mbts = MeshBuilder(ts_o)
    mbts.add_cylinder((2.62, 0.507, -0.98), 0.22, 0.026, m['marble'], axis='y', segments=40)
    mbts.add_cylinder((2.62, 0.25, -0.98), 0.055, 0.49, m['marble'], axis='y', segments=28, r_top=0.075)
    mbts.add_cylinder((2.62, 0.02, -0.98), 0.15, 0.04, m['marble'], axis='y', segments=32)
    side_t = mbts.build_object('table_side_read', ts_o)
    ctx.reg(side_t, 'table', size=[0.44, 0.52, 0.44], topY=0.52)
    ctx.expect('table_side_read', list(ts_o))

    # Star lamp on side table: brass base/cradle (1 mat) + glowing star core child
    sl_o = (2.56, 0.52, -1.02)
    mbsl = MeshBuilder(sl_o)
    mbsl.add_cylinder((2.56, 0.535, -1.02), 0.042, 0.03, m['brass'], axis='y', segments=20)
    mbsl.add_cylinder((2.56, 0.60, -1.02), 0.006, 0.11, m['brass'], axis='y', segments=10)
    # Crescent cradle ring
    mbsl.add_torus((2.56, 0.665, -1.02), 0.062, 0.0045, m['brass'], axis='z', major=24, minor=6)
    star_l = mbsl.build_object('star_lamp', sl_o)
    ctx.reg(star_l, 'light', kind='starLamp', height=0.24)
    ctx.expect('star_lamp', list(sl_o))

    # 5-point rounded star glow orb at (2.56, 0.665, -1.02), radius 0.085 -> top ~0.75 (total 0.23m)
    mbg_st = MeshBuilder((2.56, 0.665, -1.02))
    star_pts = []
    for i in range(10):
        r = 0.082 if i % 2 == 0 else 0.044
        a = math.pi / 2 + i * math.pi / 5
        star_pts.append((r * math.cos(a), r * math.sin(a)))
    # Build star prism thickness 0.05 along z facing SE (yaw to camera ~0.55 rad)
    Ryaw = three_rot(0, -0.55, 0)
    c_st = Vector((2.56, 0.665, -1.02))
    # Front/back fan triangles & side quads with smooth normals + center sphere core for plumpness
    faces_st = []
    n_st = len(star_pts)
    for i in range(n_st):
        p0 = Vector((star_pts[i][0], star_pts[i][1], 0.022))
        p1 = Vector((star_pts[(i + 1) % n_st][0], star_pts[(i + 1) % n_st][1], 0.022))
        q0 = Vector((star_pts[i][0] * 0.86, star_pts[i][1] * 0.86, -0.022))
        q1 = Vector((star_pts[(i + 1) % n_st][0] * 0.86, star_pts[(i + 1) % n_st][1] * 0.86, -0.022))
        faces_st.append([c_st + Vector((0, 0, 0.03)), c_st + (Ryaw @ p1), c_st + (Ryaw @ p0)])
        faces_st.append([c_st + Vector((0, 0, -0.03)), c_st + (Ryaw @ q0), c_st + (Ryaw @ q1)])
        faces_st.append([c_st + (Ryaw @ p0), c_st + (Ryaw @ p1), c_st + (Ryaw @ Vector((star_pts[(i + 1) % n_st][0], star_pts[(i + 1) % n_st][1], -0.022))), c_st + (Ryaw @ Vector((star_pts[i][0], star_pts[i][1], -0.022)))])
    mbg_st._emit_custom(faces_st, (0, 0, 0), m['star_glow'], None, smooth=True)
    mbg_st._ellipsoid(c_st, 0.048, (1, 1, 0.8), m['star_glow'], 16, 10)
    slg = mbg_st.build_object('star_lamp_glow', (2.56, 0.665, -1.02), parent=star_l)
    ctx.reg(slg, 'light', material='Mat_StarLampGlow', groups=['starLamp'])
    ctx.expect('star_lamp_glow', [2.56, 0.665, -1.02])

    # Water cup home at (2.70, 0.52, -0.90)
    wc_o = (2.70, 0.52, -0.90)
    mbwc = MeshBuilder(wc_o)
    lathe_loop_closed(mbwc, [(0.023, 0.0), (0.032, 0.012), (0.036, 0.065), (0.033, 0.068), (0.029, 0.014), (0.0, 0.008)],
                      wc_o, m['cup'], segments=24)
    # Handle loop on +x side
    handle_pts = []
    for i in range(13):
        a = -math.pi * 0.55 + math.pi * 1.1 * i / 12.0
        handle_pts.append((2.70 + 0.034 + 0.022 * math.cos(a), 0.556 + 0.024 * math.sin(a), -0.90))
    mbwc.add_tube(handle_pts, 0.0038, m['cup'], sides=8)
    wcup = mbwc.build_object('water_cup_home', wc_o)
    ctx.reg(wcup, 'decor', role='waterCup', home=[2.70, 0.52, -0.90], capacity='warmTea')
    ctx.expect('water_cup_home', list(wc_o))

    # Spring vase & blossoms on side table (2.50, 0.52, -1.08)
    sv_o = (2.50, 0.52, -1.08)
    mbsv = MeshBuilder(sv_o)
    lathe_loop_closed(mbsv, [(0.024, 0), (0.032, 0.03), (0.03, 0.09), (0.014, 0.135), (0.01, 0.135), (0.024, 0.08), (0.02, 0.01)],
                      sv_o, m['cup'], segments=20)
    srng = random.Random(303)
    for b in range(4):
        ang = b * 1.65 + 0.3
        top = Vector((2.50 + math.cos(ang) * 0.075, 0.78 + srng.uniform(-0.04, 0.07), -1.08 + math.sin(ang) * 0.075))
        ctx.batches['walnut'].add_tube([(2.50, 0.60, -1.08), ((2.50 + top.x) / 2, 0.70, (-1.08 + top.z) / 2), top], 0.0022, m['walnut'], sides=5)
        for k in range(4):
            p = Vector((2.50 + (top.x - 2.50) * (k + 1) / 4.5, 0.66 + (top.y - 0.66) * (k + 1) / 4.5, -1.08 + (top.z + 1.08) * (k + 1) / 4.5))
            for pet in range(5):
                pa = pet * 2 * math.pi / 5
                mbsv.add_sphere(p + Vector((0.011 * math.cos(pa), 0.003, 0.011 * math.sin(pa))), 0.009,
                                m['flower_pink'], scale=(1, 0.45, 1), segments=6, rings=4)
    sf = mbsv.build_object('spring_vase_flowers', sv_o)
    ctx.reg(sf, 'appliance', season=['spring'])
    ctx.expect('spring_vase_flowers', list(sv_o))

    # Two-tone organic cloud rug at center (2.15, 0.008, 1.05), 3.2 x 2.8
    rg_o = (2.15, 0.008, 1.05)
    mbrg = MeshBuilder(rg_o)
    pts_rug = superellipse_pts(2.15, 1.05, 1.60, 1.40, exp=2.3, n=96, wobble=0.045, phase=0.9)
    extrude_plan(mbrg, pts_rug, 0.0, 0.016, m['rug_cream'])
    # Inner lilac cloud inlay patch slightly raised (1mm) on rug top
    pts_rug2 = superellipse_pts(2.22, 1.02, 1.24, 1.06, exp=2.3, n=80, wobble=0.04, phase=0.9)
    extrude_plan(mbrg, pts_rug2, 0.015, 0.019, m['rug_lilac'])
    rug = mbrg.build_object('rug_main', rg_o)
    ctx.reg(rug, 'decor', role='rug', size=[3.2, 0.018, 2.8])
    ctx.expect('rug_main', list(rg_o))

    # Brand display pedestal & Sculta crystal at (3.25, 0, 0.25)
    bp_o = (3.25, 0.0, 0.25)
    mbbp = MeshBuilder(bp_o)
    # Fluted marble cylinder with flutes
    segs_f = 64
    rings_f = []
    for y in (0.0, 0.04, 0.78, 0.82):
        ring = []
        for i in range(segs_f):
            a = 2 * math.pi * i / segs_f
            rr = 0.225 + (0.004 * math.cos(32 * a) if 0.04 < y < 0.78 else 0.0)
            if y in (0.0, 0.82):
                rr = 0.23
            ring.append(Vector((3.25 + rr * math.cos(a), y, 0.25 + rr * math.sin(a))))
        rings_f.append(ring)
    faces_f = []
    for r in range(len(rings_f) - 1):
        for i in range(segs_f):
            i2 = (i + 1) % segs_f
            faces_f.append([rings_f[r][i], rings_f[r + 1][i], rings_f[r + 1][i2], rings_f[r][i2]])
    faces_f.append(list(reversed(rings_f[0])))
    faces_f.append(rings_f[-1])
    mbbp._emit_custom(faces_f, (0, 0, 0), m['marble'], None, smooth=True)
    ctx.batches['brass'].add_torus((3.25, 0.05, 0.25), 0.227, 0.006, m['brass'], axis='y', major=40, minor=8)
    ctx.batches['brass'].add_torus((3.25, 0.79, 0.25), 0.227, 0.006, m['brass'], axis='y', major=40, minor=8)
    bped = mbbp.build_object('brand_pedestal', bp_o)
    ctx.reg(bped, 'decor', kind='brandPodium', topY=0.82)
    ctx.expect('brand_pedestal', list(bp_o))

    bc_o = (3.25, 0.82, 0.25)
    mbbc = MeshBuilder(bc_o)
    if 'crystal' in sc:
        emit_imported(mbbc, sc['crystal'][0], sc['crystal'][1], bc_o, m['crystal'], scale=1.0, smooth=False)
    bcrys = mbbc.build_object('brand_crystal', bc_o)
    ctx.reg(bcrys, 'portal', role='brandCrystal', spin=True, unlockShowcase=True)
    ctx.expect('brand_crystal', list(bc_o))

    # Potted plants
    p1_o = (4.12, 0.0, -1.35)
    mbp1 = MeshBuilder(p1_o)
    add_potted_plant(mbp1, p1_o, 0.32, 0.21, 0.155, 1.34, 0.34, 24, m['cream'], m['leaf'], 501)
    plant1 = mbp1.build_object('plant_01', p1_o)
    ctx.reg(plant1, 'plant', radius=0.29, height=1.38, species='rubberTree')
    ctx.expect('plant_01', list(p1_o))

    p2_o = (-0.82, 0.0, 1.05)
    mbp2 = MeshBuilder(p2_o)
    add_potted_plant(mbp2, p2_o, 0.25, 0.165, 0.12, 0.88, 0.30, 28, m['terracotta'], m['leaf'], 502)
    plant2 = mbp2.build_object('plant_02', p2_o)
    ctx.reg(plant2, 'plant', radius=0.24, height=0.96, species='fiddleFig')
    ctx.expect('plant_02', list(p2_o))

    # ==================================================================
    # Projector, head, lens, west wall star screen & beam cone
    # ==================================================================
    pr_o = (0.10, 2.26, -1.20)
    mbpr = MeshBuilder(pr_o)
    mbpr.add_cylinder(pr_o, 0.12, 0.048, m['brass'], axis='y', segments=32)
    mbpr.add_cylinder((0.10, 3.28, -1.20), 0.0035, 2.0, m['brass'], axis='y', segments=8)
    projector = mbpr.build_object('projector', pr_o)
    ctx.reg(projector, 'projector', role='housing')
    ctx.expect('projector', list(pr_o))

    ph_piv = (0.10, 2.22, -1.20)
    R_ph = three_rot(0, 0, 0.109)
    mbph = MeshBuilder(ph_piv)
    # Local lens axis along -x; build sphere housing in local coords around pivot then transform to world via R_ph
    # Use world positions computed with R_ph so origin exact
    mbph._ellipsoid(ph_piv, 0.055, (1.25, 1, 1), m['brass'], 20, 12, rot=R_ph)
    projector_head = mbph.build_object('projector_head', ph_piv, rot_three=Matrix.Identity(4), parent=projector)
    ctx.reg(projector_head, 'projector', role='head', aimAt=[-4.46, 1.72, -1.20], axis=[0, 0, 1])
    ctx.expect('projector_head', list(ph_piv))

    lens_c = Vector(ph_piv) + R_ph @ Vector((-0.072, 0, 0))
    mbpl = MeshBuilder(lens_c)
    mbpl.add_cylinder(lens_c, 0.028, 0.016, m['crystal'], axis='x', segments=20)
    plens = mbpl.build_object('projector_lens', tuple(lens_c), parent=projector_head)
    ctx.reg(plens, 'projector', role='lens')
    ctx.expect('projector_lens', list(lens_c))

    # West wall star projection screen x=-4.46, normal +x, right=(0,0,-1)
    screen = make_quad_object('projector_screen', (-4.46, 1.72, -1.20), (0, 0, -1), (0, 1, 0),
                              1.90, 1.00, m['star_screen'])
    ctx.reg(screen, 'projector', material='Mat_StarScreen', size=[1.90, 1.0], normal=[1, 0, 0])
    ctx.expect('projector_screen', [-4.46, 1.72, -1.20])

    # Soft additive light cone from lens toward west wall
    mbbeam = MeshBuilder((0.0, 2.21, -1.20))
    apex = Vector(lens_c) + R_ph @ Vector((-0.015, 0, 0))
    nseg_b = 36
    ring_b = []
    for i in range(nseg_b):
        a = 2 * math.pi * i / nseg_b
        ring_b.append(Vector((-4.445, 1.72 + 0.50 * math.sin(a), -1.20 + 0.94 * math.cos(a))))
    faces_beam = []
    for i in range(nseg_b):
        faces_beam.append([apex, ring_b[i], ring_b[(i + 1) % nseg_b]])
    # Both windings so visible from any side (material also double-sided)
    mbbeam._emit_custom(faces_beam, (0, 0, 0), m['beam'], None, smooth=False)
    beam = mbbeam.build_object('projector_beam', tuple(apex))
    ctx.reg(beam, 'projector', material='Mat_ProjectorBeam', role='beam', defaultHidden=True)
    ctx.expect('projector_beam', list(apex), tol=0.05)

    # ==================================================================
    # Mezzanine furnishings: low bookshelf, velvet cushion, low table, astrolabe, vine
    # ==================================================================
    mbs_o = (2.30, 2.55, -3.86)
    mbmb = MeshBuilder(mbs_o)
    # Size 1.45 x 0.85 x 0.28 (x 1.575..3.025, y 2.55..3.40, z -4.0..-3.72), front +z
    for xx in (1.59, 3.01):
        mbmb.add_box((xx, 2.975, -3.86), (0.03, 0.85, 0.28), m['walnut'], bevel=0.004)
    mbmb.add_box((2.30, 2.595, -3.86), (1.45, 0.03, 0.28), m['walnut'], bevel=0.003)  # bottom shelf top exact 2.61
    # Set bottom shelf top exact 2.61: center 2.595 thickness 0.03 -> top 2.61, bottom 2.58 above plinth
    # (Replace above center 2.565 -> rebuild bottom board at exact center 2.595; overlap negligible but adjust cleanly:)
    mbmb.add_box((2.30, 3.385, -3.86), (1.45, 0.03, 0.28), m['walnut'], bevel=0.004)  # top slab top 3.40
    mbmb.add_box((2.30, 2.975, -3.86), (1.42, 0.026, 0.26), m['walnut'], bevel=0.003)  # middle shelf top 2.988 (~2.99)
    # Back panel at z=-3.99
    mbmb.add_box((2.30, 2.975, -3.99), (1.45, 0.85, 0.02), m['walnut'], bevel=0.0)
    mezz_bs = mbmb.build_object('mezz_bookshelf', mbs_o)
    ctx.reg(mezz_bs, 'bookshelf', size=[1.45, 0.85, 0.28], facing=[0, 1], topY=3.40)
    ctx.expect('mezz_bookshelf', list(mbs_o))
    # Middle shelf top trim to exact 2.99 (books base at 2.99)
    ctx.batches['walnut'].add_box((2.30, 2.995, -3.86), (1.39, 0.014, 0.26), m['walnut'], bevel=0.002)

    # Sculta astrolabe on mezz bookshelf top + second on desk
    if 'astrolabe' in sc:
        verts_a, faces_a, _ = sc['astrolabe']
        mb_ast = MeshBuilder((2.62, 3.40, -3.83))
        # Separate brass vs core colors? Use brass for all rings with glowing core omitted or gold -> use Mat_Brass 1 prim!
        emit_imported(mb_ast, verts_a, faces_a, (2.62, 3.40, -3.83), m['brass'], scale=0.58, rot=three_rot(0, 0.4, 0), smooth=True)
        ast1 = mb_ast.build_object('mezz_astrolabe', (2.62, 3.40, -3.83))
        ctx.reg(ast1, 'decor', role='scultaAstrolabe', source='Sculta room-astrolabe.sculta')
        ctx.expect('mezz_astrolabe', [2.62, 3.40, -3.83], tol=0.05)
        mb_ast2 = MeshBuilder((4.28, 0.74, -2.92))
        emit_imported(mb_ast2, verts_a, faces_a, (4.28, 0.74, -2.92), m['brass'], scale=0.46, rot=three_rot(0, -0.5, 0), smooth=True)
        ast2 = mb_ast2.build_object('desk_astrolabe', (4.28, 0.74, -2.92), parent=desk)
        ctx.reg(ast2, 'decor', role='scultaAstrolabe', source='Sculta room-astrolabe.sculta')
        ctx.expect('desk_astrolabe', [4.28, 0.74, -2.92], tol=0.05)

    # Trailing pothos vine on mezz shelf (leaves on node, pot in ceramic batch)
    mv_o = (1.88, 3.40, -3.85)
    ctx.batches['ceramic'].add_cylinder((1.88, 3.445, -3.85), 0.055, 0.09, m['cup'], axis='y', segments=16)
    mbmv = MeshBuilder(mv_o)
    vrng = random.Random(99)
    for v_i in range(4):
        x0 = 1.82 + v_i * 0.04
        pts_v = []
        for k in range(8):
            s = k / 7.0
            p = (x0 + 0.03 * math.sin(s * 5 + v_i), 3.48 - s * 0.48, -3.78 + s * 0.10)
            pts_v.append(p)
            add_leaf_blade(mbmv, p, (0.3 * math.cos(v_i), -0.5, 0.8), 0.085, 0.05, 0.02, m['leaf'], twist=0.2)
        mbmv.add_tube(pts_v, 0.002, m['leaf'], sides=5)
    mvine = mbmv.build_object('mezz_vine', mv_o)
    ctx.reg(mvine, 'plant', role='trailingPothos')

    # Velvet floor cushion at (0.80, 2.55, -3.58) top exact 2.71
    mc_o = (0.80, 2.55, -3.58)
    mbmc = MeshBuilder(mc_o)
    prof_c = [(0.0, 0.0), (0.32, 0.0), (0.36, 0.035), (0.365, 0.09), (0.34, 0.145), (0.20, 0.16), (0.0, 0.158)]
    lathe_loop_closed(mbmc, prof_c, mc_o, m['velvet_lilac'], segments=40)
    mcush = mbmc.build_object('mezz_cushion', mc_o)
    ctx.reg(mcush, 'chair', kind='floorCushion', seatHeight=0.16, seatSurfaceY=2.71, seatHeightWorld=2.71, facing=[0, 1])
    ctx.expect('mezz_cushion', list(mc_o))
    # Small throw pillow beside cushion
    pillow_add(ctx.batches['soft'], (1.26, 2.66, -3.50), (0.15, 0.22, 0.32), m['velvet_lilac'], rot=three_rot(0.2, 0.3, 0.5))

    # Mezz low table at (0.80, 2.55, -2.82) top exact 2.83, r=0.26
    mlt_o = (0.80, 2.55, -2.82)
    mbmlt = MeshBuilder(mlt_o)
    mbmlt.add_cylinder((0.80, 2.815, -2.82), 0.26, 0.03, m['walnut'], axis='y', segments=36)
    for k in range(3):
        a = k * 2 * math.pi / 3.0 + 0.4
        mbmlt.add_tube([(0.80 + 0.19 * math.cos(a), 2.80, -2.82 + 0.19 * math.sin(a)),
                        (0.80 + 0.21 * math.cos(a), 2.55, -2.82 + 0.21 * math.sin(a))], 0.012, m['walnut'], sides=8)
    mlt = mbmlt.build_object('mezz_lowtable', mlt_o)
    ctx.reg(mlt, 'table', topY=2.83, size=[0.52, 0.28, 0.52])
    ctx.expect('mezz_lowtable', list(mlt_o))
    # Small tea bowl on mezz table
    ctx.batches['ceramic'].add_cylinder((0.72, 2.855, -2.86), 0.032, 0.05, m['cup'], axis='y', segments=18)

    # ==================================================================
    # Terrace furniture, tea set, chairs, poufs, water basin & wind chime
    # ==================================================================
    tt_o = (6.20, 0.0, 2.15)
    mbtt = MeshBuilder(tt_o)
    mbtt.add_cylinder((6.20, 0.665, 2.15), 0.36, 0.03, m['marble'], axis='y', segments=48)
    # Walnut apron & 3 legs (walnut material slot 2)
    lathe_loop_closed(mbtt, [(0.32, 0.64), (0.352, 0.64), (0.352, 0.57), (0.32, 0.57)], (6.20, 0.0, 2.15), m['walnut'], segments=40)
    for k in range(3):
        a = k * 2 * math.pi / 3.0 + 0.2
        mbtt.add_tube([(6.20 + 0.29 * math.cos(a), 0.60, 2.15 + 0.29 * math.sin(a)),
                       (6.20 + 0.31 * math.cos(a), 0.0, 2.15 + 0.31 * math.sin(a))], 0.018, m['walnut'], sides=10)
    ttable = mbtt.build_object('terrace_table', tt_o)
    ctx.reg(ttable, 'table', topY=0.68, diameter=0.72)
    ctx.expect('terrace_table', list(tt_o))
    ctx.batches['brass'].add_torus((6.20, 0.678, 2.15), 0.359, 0.0035, m['brass'], axis='y', major=48, minor=6)

    # Tea set tray node (parent of teapot & cups so moving tea_set carries them)
    ts_tray_o = (6.20, 0.68, 2.15)
    mbtr = MeshBuilder(ts_tray_o)
    lathe_loop_closed(mbtr, [(0.0, 0.0), (0.22, 0.0), (0.232, 0.01), (0.232, 0.02), (0.224, 0.02), (0.216, 0.012), (0.0, 0.012)],
                      ts_tray_o, m['walnut'], segments=40)
    tset = mbtr.build_object('tea_set', ts_tray_o, parent=ttable)
    ctx.reg(tset, 'tea', trayTopY=0.692, steamPos=[6.20, 0.84, 2.15])
    ctx.expect('tea_set', list(ts_tray_o))

    # Teapot bottom on tray top 0.692, top lid knob at 0.82 (steam origin 0.84)
    tp_o = (6.20, 0.692, 2.15)
    mbtp = MeshBuilder(tp_o)
    lathe_loop_closed(mbtp, [(0.03, 0.0), (0.048, 0.012), (0.056, 0.045), (0.048, 0.085), (0.028, 0.105), (0.022, 0.108),
                             (0.03, 0.118), (0.0, 0.126)], tp_o, m['cup'], segments=28)
    # Teapot lid finial knob reaching y=0.82 exact
    mbtp._ellipsoid((6.20, 0.816, 2.15), 0.008, (1, 1, 1), m['cup'], 10, 6)
    # Curved spout toward +x
    spout_pts = [(6.20 + 0.048, 0.732, 2.15), (6.20 + 0.078, 0.755, 2.15), (6.20 + 0.096, 0.79, 2.15)]
    mbtp.add_tube(spout_pts, 0.008, m['cup'], sides=8)
    # Handle loop on -x side
    hpts = []
    for i in range(15):
        a = math.pi * 0.62 + math.pi * 0.76 * i / 14.0
        hpts.append((6.20 - 0.048 + 0.034 * math.cos(a), 0.75 + 0.034 * math.sin(a), 2.15))
    mbtp.add_tube(hpts, 0.005, m['cup'], sides=8)
    teapot = mbtp.build_object('teapot', tp_o, parent=tset)
    ctx.reg(teapot, 'tea', kind='teapot', lidTopY=0.82, steamPos=[6.20, 0.84, 2.15])
    ctx.expect('teapot', list(tp_o))

    for cname, cpos in [('tea_cup_1', (6.05, 0.692, 2.05)), ('tea_cup_2', (6.37, 0.692, 2.27))]:
        mbtc = MeshBuilder(cpos)
        lathe_loop_closed(mbtc, [(0.018, 0.0), (0.028, 0.01), (0.030, 0.038), (0.027, 0.039), (0.024, 0.012), (0.0, 0.006)],
                          cpos, m['cup'], segments=22)
        # Amber tea liquid surface inside cup (same porcelain material -> cream tea sheen or amber? Keep porcelain rim & use tiny amber disc in material slot of tea? 1 mat keep)
        cup_o = mbtc.build_object(cname, cpos, parent=tset)
        ctx.reg(cup_o, 'tea', kind='teacup')
        ctx.expect(cname, list(cpos))

    # Terrace rattan chairs: 1 rattan material each, seat top 0.43, exact facing
    for cname, co, face_z in [('terrace_chair_1', (6.20, 0.0, 1.05), 1), ('terrace_chair_2', (6.20, 0.0, 3.25), -1)]:
        mbtc2 = MeshBuilder(co)
        cx, _, cz = co
        # Seat pad superellipse y 0.37..0.43 (top exact 0.43)
        spts = superellipse_pts(cx, cz, 0.28, 0.28, exp=2.5, n=44)
        extrude_plan(mbtc2, spts, 0.34, 0.43, m['rattan'])
        # Curved woven backrest shell on opposite side of facing direction:
        # chair_1 faces +z -> back at -z; chair_2 faces -z -> back at +z.
        # shell angle a with x = cx + r*sin(a), z = cz + r*cos(a): back at -z means a centered at pi; back at +z means a centered at 0.
        acen = math.pi if face_z > 0 else 0.0
        span = math.radians(130)
        na_c = 32
        grid_c = []
        for i in range(na_c + 1):
            a = acen - span / 2 + span * i / na_c
            # Height relative from back center to arms; angle offset from acen
            rel = (a - acen) / (span / 2)
            top_y = 0.52 + 0.28 * (max(0.0, math.cos(rel * math.pi / 2))) ** 1.2  # 0.80 back crest to 0.52 arm tips
            cross = [(0.295, 0.12), (0.30, top_y - 0.04), (0.28, top_y - 0.005), (0.245, top_y - 0.01), (0.24, 0.38)]
            row = [Vector((cx + r * math.sin(a), y, cz + r * math.cos(a))) for (r, y) in cross]
            grid_c.append(row)
        faces_c = []
        ncc = 5
        for i in range(na_c):
            for j in range(ncc - 1):
                faces_c.append([grid_c[i][j], grid_c[i + 1][j], grid_c[i + 1][j + 1], grid_c[i][j + 1]])
            # top rim bridge
            faces_c.append([grid_c[i][ncc - 1], grid_c[i + 1][ncc - 1], grid_c[i + 1][0], grid_c[i][0]])
        faces_c.append(grid_c[0])
        faces_c.append(list(reversed(grid_c[-1])))
        mbtc2._emit_custom(faces_c, (0, 0, 0), m['rattan'], None, smooth=True)
        # Rattan legs to floor
        for dx, dz in [(-0.22, -0.22), (0.22, -0.22), (-0.22, 0.22), (0.22, 0.22)]:
            mbtc2.add_cylinder((cx + dx, 0.18, cz + dz), 0.016, 0.36, m['rattan'], axis='y', segments=10)
        tco = mbtc2.build_object(cname, co)
        facing_vec = [0, 1] if face_z > 0 else [0, -1]
        ctx.reg(tco, 'chair', seatHeight=0.43, facing=facing_vec, facingDir=[0, 0, face_z], seatSurface=[co[0], 0.43, co[2]])
        ctx.expect(cname, list(co))

    # Knitted poufs (1 mat each)
    for pname, po, pmat in [('pouf_1', (5.45, 0.0, 3.55), m['knit']), ('pouf_2', (7.45, 0.0, 3.45), m['velvet_lilac'])]:
        mbpouf = MeshBuilder(po)
        segs_p, rings_p = 56, 12
        grid_p = []
        for k in range(rings_p + 1):
            t = k / rings_p
            # Profile from bottom center -> outer side -> top center button indent
            if t < 0.12:
                y = 0.0
                r = 0.22 + (t / 0.12) * 0.05
            elif t < 0.85:
                u = (t - 0.12) / 0.73
                y = 0.02 + u * 0.27
                r = 0.27 + 0.02 * math.sin(u * math.pi)
            else:
                u = (t - 0.85) / 0.15
                y = 0.29 + 0.03 * u - 0.015 * (u ** 2)
                r = 0.27 * (1 - u)
            ring = []
            for j in range(segs_p):
                a = 2 * math.pi * j / segs_p
                rr = r * (1.0 + 0.035 * math.cos(28 * a)) if r > 0.02 else r
                ring.append(Vector((po[0] + rr * math.cos(a), po[1] + y, po[2] + rr * math.sin(a))))
            grid_p.append(ring)
        faces_p = []
        for i in range(rings_p):
            for j in range(segs_p):
                j2 = (j + 1) % segs_p
                q = [grid_p[i][j], grid_p[i][j2], grid_p[i + 1][j2], grid_p[i + 1][j]]
                dedup = []
                for p in q:
                    if all((p - d).length > 1e-6 for d in dedup):
                        dedup.append(p)
                if len(dedup) >= 3:
                    fc = sum(dedup, Vector((0, 0, 0))) / len(dedup)
                    n = (dedup[1] - dedup[0]).cross(dedup[2] - dedup[0])
                    if n.dot(fc - Vector((po[0], po[1] + 0.16, po[2]))) < 0:
                        dedup.reverse()
                    faces_p.append(dedup)
        mbpouf._emit_custom(faces_p, (0, 0, 0), pmat, None, smooth=True)
        pouf = mbpouf.build_object(pname, po)
        ctx.reg(pouf, 'chair', kind='pouf', seatHeight=0.31, radius=0.28)
        ctx.expect(pname, list(po))

    # Water basin at (7.75, 0, 0.05) r=0.48, h=0.55 + water surface disc at y=0.53 r=0.44
    wb_o = (7.75, 0.0, 0.05)
    mbwb = MeshBuilder(wb_o)
    basin_prof = [(0.0, 0.0), (0.44, 0.0), (0.48, 0.04), (0.48, 0.525), (0.472, 0.55), (0.44, 0.55), (0.44, 0.46), (0.0, 0.46)]
    # Use closed loop shell (without pole axis points, connect last inner floor edge via ring at small r)
    lathe_loop_closed(mbwb, [(0.02, 0.01), (0.44, 0.01), (0.48, 0.05), (0.48, 0.525), (0.472, 0.55), (0.44, 0.55), (0.44, 0.46), (0.02, 0.46)],
                      wb_o, m['slate'], segments=48)
    # Bottom & inner floor discs (close solid)
    mbwb.add_cylinder((7.75, 0.005, 0.05), 0.445, 0.01, m['slate'], axis='y', segments=40)
    mbwb.add_cylinder((7.75, 0.455, 0.05), 0.442, 0.012, m['slate'], axis='y', segments=40)
    # Bamboo ladle resting across rim (walnut slot 2)
    mbwb.add_tube([(7.28, 0.565, -0.03), (7.75, 0.58, 0.05), (8.02, 0.595, 0.10)], 0.009, m['walnut'], sides=10)
    mbwb.add_cylinder((7.38, 0.57, -0.01), 0.032, 0.04, m['walnut'], axis='y', segments=16)
    # Brass rim band
    ctx.batches['brass'].add_torus((7.75, 0.548, 0.05), 0.462, 0.0045, m['brass'], axis='y', major=48, minor=8)
    basin = mbwb.build_object('water_basin', wb_o)
    ctx.reg(basin, 'water', radius=0.48, height=0.55)
    ctx.expect('water_basin', list(wb_o))

    # Water surface disc y=0.53 exact, radius 0.44, normal +y
    mbws2 = MeshBuilder((7.75, 0.53, 0.05))
    ring_w = []
    for i in range(64):
        a = -2 * math.pi * i / 64  # clockwise in (x,z) so normal +y
        ring_w.append(Vector((0.44 * math.cos(a), 0.0, 0.44 * math.sin(a))))
    faces_w = [[Vector((0, 0, 0)), ring_w[i], ring_w[(i + 1) % 64]] for i in range(64)]
    # Verify normal direction and flip if needed
    f0 = faces_w[0]
    n0 = (f0[1] - f0[0]).cross(f0[2] - f0[0])
    if n0.y < 0:
        faces_w = [list(reversed(f)) for f in faces_w]
    mbws2._emit_custom(faces_w, (7.75, 0.53, 0.05), m['water'], None, smooth=False)
    wsurf = mbws2.build_object('water_surface', (7.75, 0.53, 0.05), parent=basin)
    ctx.reg(wsurf, 'water', material='Mat_Water', radius=0.44, surfaceY=0.53)
    ctx.expect('water_surface', [7.75, 0.53, 0.05])

    # Wind chime bracket & swing pivot at (4.95, 2.25, 2.55)
    wc_piv = (4.95, 2.25, 2.55)
    mbwcb = MeshBuilder(wc_piv)
    mbwcb.add_cylinder((4.52, 2.25, 2.55), 0.028, 0.016, m['brass'], axis='x', segments=16)
    mbwcb.add_tube([(4.52, 2.25, 2.55), (4.97, 2.25, 2.55)], 0.0065, m['brass'], sides=10)
    mbwcb.add_tube([(4.52, 2.04, 2.55), (4.88, 2.25, 2.55)], 0.0045, m['brass'], sides=8)
    wch = mbwcb.build_object('wind_chime', wc_piv)
    ctx.reg(wch, 'windchime', pivot=wc_piv)
    ctx.expect('wind_chime', list(wc_piv))

    mbwcs = MeshBuilder(wc_piv)
    # Local coords around pivot: use world offsets added to wc_piv via explicit world positions, build relative
    mbs_local = MeshBuilder((0.0, 0.0, 0.0))
    mbs_local.add_tube([(0, 0, 0), (0, -0.11, 0)], 0.0025, m['walnut'], sides=6)
    mbs_local.add_cylinder((0, -0.112, 0), 0.072, 0.012, m['walnut'], axis='y', segments=24)
    lens_tube = [0.22, 0.28, 0.33, 0.26, 0.20]
    for k in range(5):
        a = 2 * math.pi * k / 5.0
        tx, tz = 0.05 * math.cos(a), 0.05 * math.sin(a)
        ln = lens_tube[k]
        # Hollow glass tube closed loop profile from local y=-0.12 down to -0.12-ln
        y_top, y_bot = -0.12, -0.12 - ln
        prof_t = [(0.0095, y_top), (0.0095, y_bot), (0.0075, y_bot), (0.0075, y_top)]
        lathe_loop_closed(mbs_local, prof_t, (tx, 0, tz), m['crystal'], segments=14)
        mbs_local.add_tube([(tx * 1.2, -0.12, tz * 1.2), (0, -0.08, 0)], 0.0015, m['walnut'], sides=5)
    # Central crystal prism pendant drop
    mbs_local._ellipsoid((0, -0.30, 0), 0.022, (0.7, 2.4, 0.7), m['crystal'], 6, 8)
    mbs_local.add_tube([(0, -0.12, 0), (0, -0.27, 0)], 0.0015, m['walnut'], sides=5)
    # Convert mbs_local (origin 0) into world offset from wc_piv: emit into mbwcs via copy of faces? Easier: build directly with parent & local mesh via helper
    chime_swing = mbs_local.build_object('wind_chime_swing', wc_piv, parent=wch)
    # After build_object origin wc_piv, vertices local were computed as q - self.origin = (local_pts + 0) - 0? Wait mbs_local.origin is (0,0,0) so q_local = p_local - 0 = p_local. build_object sets location wc_piv -> world = wc_piv + p_local EXACT!
    ctx.reg(chime_swing, 'windchime', pivot=wc_piv, axis='bothXZ', swingAxis1=[1, 0, 0], swingAxis2=[0, 0, 1], swingAmpRad=0.12)
    ctx.expect('wind_chime_swing', list(wc_piv))

    # ==================================================================
    # Pendant lamps, bedside wall sconces (brass hardware in global brass batch)
    # ==================================================================
    for pname, ppos in [('pendant_lamp_1', (2.90, 2.85, -0.55)), ('pendant_lamp_2', (3.30, 3.05, -0.85))]:
        mbp = MeshBuilder(ppos)
        # Teardrop glass shade centered around ppos (top neck +0.13, bottom bulb -0.13)
        px, py, pz = ppos
        prof_p = [(0.0, -0.135), (0.045, -0.12), (0.088, -0.075), (0.092, -0.02), (0.062, 0.05), (0.026, 0.11), (0.022, 0.13),
                  (0.018, 0.13), (0.05, 0.05), (0.082, -0.02), (0.08, -0.07), (0.04, -0.11), (0.0, -0.125)]
        lathe_loop_closed(mbp, prof_p, (px, py, pz), m['pendant_glow'], segments=32)
        # Cord & brass cap in static brass batch
        ctx.batches['brass'].add_cylinder((px, py + 0.14, pz), 0.026, 0.025, m['brass'], axis='y', segments=16)
        ctx.batches['brass'].add_cylinder((px, (py + 0.15 + 4.30) / 2.0, pz), 0.003, 4.30 - (py + 0.15), m['brass'], axis='y', segments=8)
        po = mbp.build_object(pname, ppos)
        ctx.reg(po, 'light', material='Mat_PendantGlow', groups=['pendant', 'cove'])
        ctx.expect(pname, list(ppos))

    for sname, spos in [('wall_sconce_bed_1', (-4.44, 1.55, -2.25)), ('wall_sconce_bed_2', (-4.44, 1.55, -0.15))]:
        mbs = MeshBuilder(spos)
        mbs._ellipsoid(spos, 0.062, (1.0, 1.0, 1.0), m['sconce_glow'], 20, 12)
        so = mbs.build_object(sname, spos)
        ctx.reg(so, 'light', material='Mat_SconceGlow', groups=['bed', 'sconce'])
        ctx.expect(sname, list(spos))
        sx, sy, sz = spos
        ctx.batches['brass'].add_cylinder((-4.485, sy, sz), 0.032, 0.014, m['brass'], axis='x', segments=16)
        ctx.batches['brass'].add_tube([(-4.48, sy - 0.035, sz), (sx - 0.03, sy - 0.055, sz), (sx, sy - 0.058, sz)], 0.005, m['brass'], sides=8)

    # CC0 antique ceramic vase on north nightstand / desk (real CC0 geometry via global batch)
    if 'cc0_ceramic_vase' in sc:
        v, f, dims = sc['cc0_ceramic_vase']
        emit_imported(ctx.batches['ceramic'], v, f, (4.32, 1.90, -3.15), m['cup'], scale=0.16 / max(1e-6, dims[1]), smooth=True)

    # Marker light empties (0 draw calls) for engine light positions
    light_markers = {
        'marker_light_ceiling': (0.0, 4.25, -2.6),
        'marker_light_bed': (-3.30, 1.15, -1.20),
        'marker_light_desk': (4.05, 1.18, -3.35),
        'marker_light_floor': (2.28, 1.44, -1.72),
        'marker_light_starLamp': (2.56, 0.67, -1.02),
        'marker_light_terrace': (6.50, 2.80, 2.0),
        'marker_light_fireplace': (1.77, 0.46, -3.40),
        'marker_light_mezz': (1.30, 2.31, -2.32),
        'marker_light_mirror': (-2.45, 1.45, 3.45),
        'marker_light_bedside_n': (-4.24, 0.78, -2.38),
        'marker_light_bedside_s': (-4.26, 0.78, -0.02),
    }
    for lname, lpos in light_markers.items():
        emp = bpy.data.objects.new(lname, None)
        bpy.context.collection.objects.link(emp)
        emp.location = (lpos[0], -lpos[2], lpos[1])
        ctx.marker_lights[lname] = list(lpos)


def lathe_at(mb, prof_abs_y, center_xz, mat, segments=28):
    """Emit closed lathe loop where profile has absolute y and radius r around center_xz=(cx, _, cz)."""
    cx, _, cz = center_xz
    rings = []
    for (r, y) in prof_abs_y:
        ring = []
        for j in range(segments):
            a = 2 * math.pi * j / segments
            ring.append(Vector((r * math.cos(a), y, r * math.sin(a))))
        rings.append(ring)
    np_ = len(prof_abs_y)
    faces = []
    for i in range(np_):
        i2 = (i + 1) % np_
        for j in range(segments):
            j2 = (j + 1) % segments
            faces.append([rings[i][j], rings[i][j2], rings[i2][j2], rings[i2][j]])
    mb._emit_custom(faces, (cx, 0.0, cz), mat, None, smooth=True)
