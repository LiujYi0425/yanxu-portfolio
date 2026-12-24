# -*- coding: utf-8 -*-
"""Architecture, mezzanine, stairs, doors, bay window, ceiling, terrace shell,
bookshelf + interactive books/frames, future star arches and portal."""
import math
from mathutils import Vector, Matrix
import bmesh
import bpy

from room_lib import B, C4, MeshBuilder, make_quad_object, make_grid_object, three_rot


def extrude_plan(mb, pts_xz, y0, y1, mat, center_offset=(0.0, 0.0)):
    """Extrude a 2D Three XZ polygon from y0 to y1 (coords relative to mb origin if desired)."""
    pts = [(float(x), float(z)) for (x, z) in pts_xz]
    area = 0.5 * sum(pts[i][0] * pts[(i + 1) % len(pts)][1] - pts[(i + 1) % len(pts)][0] * pts[i][1] for i in range(len(pts)))
    # For Three coords (x,y,z): polygon with positive (x,z) signed area has normal (0,-1,0).
    # We want top normal (0,+1,0) so area must be negative.
    if area > 0:
        pts.reverse()
    cx, cz = center_offset
    top = [Vector((x, y1, z)) for (x, z) in pts]
    bot = [Vector((x, y0, z)) for (x, z) in pts]
    faces = [top, list(reversed(bot))]
    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        faces.append([bot[i], bot[j], top[j], top[i]])
    mb._emit_custom(faces, (cx, 0.0, cz), mat, None, smooth=False)


def superellipse_pts(cx, cz, rx, rz, exp=2.5, n=64, wobble=0.0, phase=0.0):
    out = []
    for i in range(n):
        t = 2 * math.pi * i / n
        ct, st = math.cos(t), math.sin(t)
        w = 1.0 + wobble * (0.6 * math.sin(3 * t + phase) + 0.4 * math.cos(5 * t - phase))
        x = cx + math.copysign(abs(ct) ** (2.0 / exp), ct) * rx * w
        z = cz + math.copysign(abs(st) ** (2.0 / exp), st) * rz * w
        out.append((x, z))
    return out


def add_book(mb, x, y_base, z_center, thick_x, h_y, depth_z, mat, tilt_deg=0.0):
    """Hardcover book with spine facing -z (toward room) or +z, modeled in world coords relative to mb origin."""
    rot = three_rot(0, math.radians(tilt_deg), 0)
    # Slight lean rotates about z axis (lean left/right along shelf x) -> rotate around Three Z.
    rot = three_rot(0, 0, math.radians(tilt_deg))
    c = Vector((x, y_base + h_y / 2.0, z_center))
    mb.add_box(c, (thick_x, h_y, depth_z), mat, bevel=0.0022, rot=rot)
    # Raised spine bands (2 horizontal ribs near spine z front)
    for dy in (-h_y * 0.28, h_y * 0.30):
        p = Vector((0.0, dy, -depth_z / 2.0 + 0.004))
        pb = (rot @ p) + c
        mb.add_box(pb, (thick_x * 1.04, 0.008, 0.008), mat, bevel=0.001, rot=rot)


def arch_points_xz(cx, base_y, z_plane, width, height, n_arc=20):
    r = width / 2.0
    straight_h = height - r
    pts = [(cx - r, base_y), (cx - r, base_y + straight_h)]
    for i in range(1, n_arc):
        a = math.pi - math.pi * i / n_arc
        pts.append((cx + r * math.cos(a), base_y + straight_h + r * math.sin(a)))
    pts += [(cx + r, base_y + straight_h), (cx + r, base_y)]
    return [(p[0], p[1], z_plane) for p in pts]


def build(ctx):
    m = ctx.m
    nodes = ctx.nodes

    # ------------------------------------------------------------------
    # Floors & walls
    # ------------------------------------------------------------------
    mb = MeshBuilder((0.0, 0.0, 0.0))
    # Indoor floor slab top at exact y=0.0 (inner footprint x[-4.5,4.5], z[-4,4])
    mb.add_box((0.0, -0.07, 0.0), (9.0, 0.14, 8.0), m['floor'], bevel=0.003)
    floor = mb.build_object('floor_main', (0.0, 0.0, 0.0))
    ctx.reg(floor, 'floor', indoor=True)

    mb = MeshBuilder((0.0, 0.0, -4.06))
    mb.add_box((0.0, 2.40, -4.06), (9.24, 4.80, 0.12), m['wall'], bevel=0.002)
    # Warm baseboard along north wall inner face z=-3.99
    wn = mb.build_object('wall_north', (0.0, 0.0, -4.06))
    ctx.reg(wn, 'decor')

    mb = MeshBuilder((-4.56, 0.0, 0.0))
    mb.add_box((-4.56, 2.40, 0.0), (0.12, 4.80, 8.0), m['wall'], bevel=0.002)
    ww = mb.build_object('wall_west', (-4.56, 0.0, 0.0))
    ctx.reg(ww, 'decor')

    # South cutaway parapet (0.42m high) split around main door opening
    mb = MeshBuilder((0.0, 0.0, 4.06))
    mb.add_box((-3.0, 0.21, 4.06), (3.0, 0.42, 0.12), m['wall'], bevel=0.004)
    mb.add_box((1.25, 0.21, 4.06), (3.46, 0.42, 0.12), m['wall'], bevel=0.004)
    # South wall upper skirting cap trim
    ws = mb.build_object('wall_south_cut', (0.0, 0.0, 4.06))
    ctx.reg(ws, 'decor')
    ctx.batches['trim'].add_box((-3.0, 0.43, 4.03), (3.02, 0.025, 0.14), m['trim'], bevel=0.004)
    ctx.batches['trim'].add_box((1.25, 0.43, 4.03), (3.46, 0.025, 0.14), m['trim'], bevel=0.004)
    ctx.batches['trim'].add_box((0.0, 0.06, -3.985), (9.0, 0.12, 0.03), m['trim'], bevel=0.004)
    ctx.batches['trim'].add_box((-4.485, 0.06, 0.0), (0.03, 0.12, 8.0), m['trim'], bevel=0.004)

    # Wainscoting on west & north walls: dado rail + raised panel moldings
    for z0, z1 in [(-3.85, -2.85), (-2.85, -0.05), (0.35, 1.35), (1.35, 2.35)]:
        # Avoid behind bed headboard middle? Moldings above 1.18 height on west wall
        pass
    # West wall dado & upper wall picture-frame moldings (warm cream trim)
    ctx.batches['trim'].add_box((-4.485, 0.92, 0.0), (0.03, 0.045, 7.9), m['trim'], bevel=0.005)
    for (z_c, z_w) in [(-3.25, 1.1), (1.0, 1.2), (2.55, 1.15), (3.45, 0.8)]:
        y_c, ph, pw = 2.75, 2.3, z_w - 0.1
        ctx.batches['trim'].add_box((-4.485, y_c + ph / 2, z_c), (0.022, 0.03, pw), m['trim'], bevel=0.004)
        ctx.batches['trim'].add_box((-4.485, y_c - ph / 2, z_c), (0.022, 0.03, pw), m['trim'], bevel=0.004)
        ctx.batches['trim'].add_box((-4.485, y_c, z_c - pw / 2), (0.022, ph, 0.03), m['trim'], bevel=0.004)
        ctx.batches['trim'].add_box((-4.485, y_c, z_c + pw / 2), (0.022, ph, 0.03), m['trim'], bevel=0.004)
    # Walnut fluted slat feature panel behind bed headboard (z in [-2.35,-0.05])
    ctx.batches['walnut'].add_box((-4.49, 1.05, -1.20), (0.018, 2.10, 2.45), m['walnut'], bevel=0.002)
    for k in range(30):
        z = -2.40 + k * (2.40 / 29.0)
        ctx.batches['walnut'].add_box((-4.478, 1.05, z), (0.014, 2.08, 0.034), m['walnut'], bevel=0.004)
    # North wall upper crown molding & wainscot
    ctx.batches['trim'].add_box((0.0, 4.74, -3.975), (9.0, 0.12, 0.05), m['trim'], bevel=0.006)
    ctx.batches['trim'].add_box((-4.475, 4.74, 0.0), (0.05, 0.12, 8.0), m['trim'], bevel=0.006)

    # ------------------------------------------------------------------
    # Mezzanine slab, cove glow, glass rail, 15-riser stair
    # ------------------------------------------------------------------
    mb = MeshBuilder((1.40, 2.46, -3.15))
    mb.add_box((1.40, 2.46, -3.15), (3.60, 0.18, 1.70), m['walnut'], bevel=0.012)
    # Curved bullnose trim lip along front edge
    mb.add_box((1.40, 2.385, -2.305), (3.60, 0.035, 0.035), m['walnut'], bevel=0.012)
    mezz = mb.build_object('mezz_slab', (1.40, 2.46, -3.15))
    ctx.reg(mezz, 'decor', size=[3.60, 0.18, 1.70], topY=2.55)
    ctx.expect('mezz_slab', [1.40, 2.46, -3.15])

    mb = MeshBuilder((1.40, 2.365, -2.33))
    mb.add_box((1.40, 2.365, -2.33), (3.50, 0.012, 0.018), m['lightstrip'], bevel=0.003)
    mb.add_box((-0.405, 2.365, -3.15), (0.018, 0.012, 1.62), m['lightstrip'], bevel=0.003)
    mg = mb.build_object('mezz_cove_glow', (1.40, 2.365, -2.33))
    ctx.reg(mg, 'light', material='Mat_LightStrip')

    mb = MeshBuilder((1.825, 2.55, -2.30))
    # Glass panels from x=0.45 to 3.20, split into 3 panes for subtle joints
    for xa, xb in [(0.45, 1.36), (1.38, 2.28), (2.30, 3.20)]:
        mb.add_box(((xa + xb) / 2, 3.075, -2.30), (xb - xa, 1.00, 0.012), m['glass'], bevel=0.0)
    for x in [0.45, 1.37, 2.29, 3.20]:
        mb.add_cylinder((x, 3.095, -2.30), 0.011, 1.09, m['brass'], axis='y', segments=12)
    mb.add_tube([(0.44, 3.65, -2.30), (3.21, 3.65, -2.30)], 0.016, m['brass'], sides=12)
    rail = mb.build_object('mezz_rail_s', (1.825, 2.55, -2.30))
    ctx.reg(rail, 'decor', size=[2.75, 1.1, 0.03])

    # Stair 15 risers: 14 walnut treads + mezz landing as 15th step
    sx0, run_z0, going = 0.025, 1.62, 0.28
    mb = MeshBuilder((0.025, 0.0, -0.34))
    for k in range(1, 15):
        ytop = k * 0.17
        zc = run_z0 - (k - 1) * going - going / 2.0
        mb.add_box((sx0, ytop - 0.02, zc), (0.85, 0.04, 0.288), m['walnut'], bevel=0.005)
    # 15th riser board meeting mezzanine front face
    mb.add_box((sx0, 2.465, -2.312), (0.85, 0.17, 0.022), m['walnut'], bevel=0.003)
    # Twin dark steel stringers (sloped boxes)
    z_bot_s, z_top_s, y_bot_s, y_top_s = 1.56, -2.26, 0.06, 2.40
    L = math.hypot(z_bot_s - z_top_s, y_top_s - y_bot_s)
    theta = math.atan2(-(z_bot_s - z_top_s), y_top_s - y_bot_s)  # rot about X on local +Y
    rot_x = three_rot(theta, 0, 0)
    for xx in (-0.30, 0.35):
        mb.add_box((xx, (y_bot_s + y_top_s) / 2.0, (z_bot_s + z_top_s) / 2.0), (0.045, L, 0.13), m['charcoal'], bevel=0.004, rot=rot_x)
    # East handrail + charcoal balusters (outside x=0.44)
    rail_pts = []
    for i in range(25):
        u = i / 24.0
        zz = 1.58 + (-2.28 - 1.58) * u
        yy = 1.00 + (3.45 - 1.00) * u
        rail_pts.append((0.44, yy, zz))
    # Smooth walnut handrail (walnut material slot)
    mb.add_tube(rail_pts, 0.021, m['walnut'], sides=12)
    for k in range(1, 15):
        ytop = k * 0.17
        zc = run_z0 - (k - 1) * going - going / 2.0
        # Height of handrail at zc
        u = (zc - 1.58) / (-2.28 - 1.58)
        yh = 1.00 + (3.45 - 1.00) * u
        mb.add_cylinder((0.44, (ytop + yh) / 2.0, zc), 0.0085, max(0.05, yh - ytop), m['charcoal'], axis='y', segments=10)
    st = mb.build_object('stair_zone', (0.025, 0.0, -0.34))
    ctx.reg(st, 'stairs', stepCount=15, riser=0.17, going=0.28, width=0.85)

    mb = MeshBuilder((0.025, 0.13, 1.48))
    mb.add_box((0.025, 0.128, 1.44), (0.78, 0.01, 0.022), m['lightstrip'], bevel=0.002)
    mb.add_box((0.025, 0.298, 1.16), (0.78, 0.01, 0.022), m['lightstrip'], bevel=0.002)
    sg = mb.build_object('stair_glow', (0.025, 0.13, 1.48))
    ctx.reg(sg, 'light', material='Mat_LightStrip')

    # ------------------------------------------------------------------
    # Main south door & east sliding glass doors
    # ------------------------------------------------------------------
    mb = MeshBuilder((-1.00, 0.0, 3.98))
    # Frame outer width 1.10 (x from -1.55 to -0.45), height 2.28, narrow pillars & lintel
    for xx in (-1.52, -0.48):
        mb.add_box((xx, 1.14, 3.99), (0.08, 2.28, 0.12), m['walnut'], bevel=0.005)
        # Brass inner architrave line
        mb.add_box((xx, 1.14, 3.922), (0.016, 2.24, 0.012), m['brass'], bevel=0.002)
    mb.add_box((-1.00, 2.25, 3.99), (1.12, 0.08, 0.12), m['walnut'], bevel=0.005)
    mb.add_box((-1.00, 2.25, 3.922), (1.12, 0.016, 0.012), m['brass'], bevel=0.002)
    dm = mb.build_object('door_main', (-1.00, 0.0, 3.98))
    ctx.reg(dm, 'door', opening=[-1.48, -0.52], height=2.20)
    ctx.expect('door_main', [-1.00, 0.0, 3.98])

    # Door leaf pivot at hinge (-1.45, 0, 3.96), geometry extends local +x 0.90m
    mb = MeshBuilder((-1.45, 0.0, 3.96))
    mb.add_box((-1.45 + 0.45, 1.09, 3.96), (0.90, 2.14, 0.045), m['walnut'], bevel=0.004)
    # Two recessed shaker panels on both faces (slightly raised trim frames)
    for yy, ph in [(0.53, 0.78), (1.56, 0.82)]:
        for sx in (1.0, -1.0):
            zz = 3.96 + sx * 0.023
            # Frame moldings around panel
            pw = 0.66
            ctx.batches['walnut'] if False else None
            # Put panel moldings into same mesh via walnut material (same slot, 0 extra prims)
            mb.add_box((-1.45 + 0.45, yy + ph / 2, zz), (pw, 0.028, 0.008), m['walnut'], bevel=0.002)
            mb.add_box((-1.45 + 0.45, yy - ph / 2, zz), (pw, 0.028, 0.008), m['walnut'], bevel=0.002)
            mb.add_box((-1.45 + 0.45 - pw / 2, yy, zz), (0.028, ph, 0.008), m['walnut'], bevel=0.002)
            mb.add_box((-1.45 + 0.45 + pw / 2, yy, zz), (0.028, ph, 0.008), m['walnut'], bevel=0.002)
    # Brass long lever handle near free edge x local 0.80 (double-sided rose + stem + lever)
    for sx in (1.0, -1.0):
        mb.add_cylinder((-1.45 + 0.80, 1.04, 3.96 + sx * 0.028), 0.026, 0.012, m['brass'], axis='z', segments=16)
        mb.add_cylinder((-1.45 + 0.80, 1.04, 3.96 + sx * 0.045), 0.009, 0.032, m['brass'], axis='z', segments=12)
        mb.add_box((-1.45 + 0.73, 1.04, 3.96 + sx * 0.06), (0.16, 0.018, 0.018), m['brass'], bevel=0.005)
    # Hinges
    for hy in (0.25, 1.05, 1.90):
        mb.add_cylinder((-1.45, hy, 3.96), 0.009, 0.08, m['brass'], axis='y', segments=10)
    dl = mb.build_object('door_main_leaf', (-1.45, 0.0, 3.96))
    ctx.reg(dl, 'door', pivot=[-1.45, 0, 3.96], axis=[0, 1, 0], openAngle=1.5708, direction='inward -z')
    ctx.expect('door_main_leaf', [-1.45, 0.0, 3.96])

    # Terrace sliding door frame
    mb = MeshBuilder((4.50, 0.0, 0.90))
    for zz in (-0.62, 2.42):
        mb.add_box((4.50, 1.12, zz), (0.08, 2.24, 0.065), m['brass'], bevel=0.004)
    mb.add_box((4.50, 2.235, 0.90), (0.08, 0.05, 3.12), m['brass'], bevel=0.004)
    # Long top & bottom tracks for overlap parking from z=-2.85 to z=+3.90
    mb.add_box((4.50, 2.215, 0.52), (0.05, 0.022, 6.75), m['brass'], bevel=0.002)
    mb.add_box((4.50, 0.008, 0.52), (0.07, 0.016, 6.75), m['brass'], bevel=0.002)
    dt = mb.build_object('door_terrace', (4.50, 0.0, 0.90))
    ctx.reg(dt, 'door', openingZ=[-0.60, 2.40], height=2.20)
    ctx.expect('door_terrace', [4.50, 0.0, 0.90])

    for idx, zc in [(1, 0.15), (2, 1.65)]:
        mb = MeshBuilder((4.50, 0.0, zc))
        xoff = -0.016 if idx == 1 else 0.016
        xx = 4.50 + xoff
        # Glass panel
        mb.add_box((xx, 1.11, zc), (0.010, 2.06, 1.42), m['glass'], bevel=0.0)
        # Slim brass frame stiles and rails
        for zz in (zc - 0.735, zc + 0.735):
            mb.add_box((xx, 1.11, zz), (0.032, 2.18, 0.030), m['brass'], bevel=0.002)
        for yy in (0.025, 2.195):
            mb.add_box((xx, yy, zc), (0.032, 0.035, 1.50), m['brass'], bevel=0.002)
        # Vertical pull bar near meeting edge
        hz = zc + (0.68 if idx == 1 else -0.68)
        mb.add_cylinder((xx - 0.032, 1.02, hz), 0.009, 0.38, m['brass'], axis='y', segments=10)
        obj = mb.build_object(f'door_terrace_leaf_{idx}', (4.50, 0.0, zc))
        ctx.reg(obj, 'door', pivot=[4.50, 0.0, zc], slideAxis=[0, 0, 1],
                openOffset=-1.45 if idx == 1 else 1.45, closedZ=zc)
        ctx.expect(f'door_terrace_leaf_{idx}', [4.50, 0.0, zc])

    # East fixed glass sidelights (outboard x=4.56 to avoid sliding leaf overlap)
    mb = MeshBuilder((4.56, 0.0, 0.0))
    for za, zb in [(-3.98, -0.63), (2.43, 3.96)]:
        mb.add_box((4.56, 2.12, (za + zb) / 2.0), (0.010, 4.04, zb - za), m['glass'], bevel=0.0)
        mb.add_box((4.56, 2.12, za), (0.035, 4.24, 0.032), m['brass'], bevel=0.002)
        mb.add_box((4.56, 2.12, zb), (0.035, 4.24, 0.032), m['brass'], bevel=0.002)
        mb.add_box((4.56, 4.14, (za + zb) / 2.0), (0.035, 0.04, zb - za), m['brass'], bevel=0.002)
        mb.add_box((4.56, 0.07, (za + zb) / 2.0), (0.05, 0.14, zb - za), m['brass'], bevel=0.002)
    eg = mb.build_object('east_fixed_glass', (4.56, 0.0, 0.0))
    ctx.reg(eg, 'decor')

    # ------------------------------------------------------------------
    # SE curved glass curtain wall + champagne brass frames + cove light
    # ------------------------------------------------------------------
    arc_cx, arc_cz, R = 3.0, 2.5, 1.5
    th0, th1 = 0.0, math.pi / 2.0
    nu, nv = 44, 6
    pts_g, uvs_g = [], []
    for i in range(nu + 1):
        th = th0 + (th1 - th0) * i / nu
        row_p, row_u = [], []
        for j in range(nv + 1):
            y = 0.13 + (4.12 - 0.13) * j / nv
            row_p.append((arc_cx + R * math.cos(th), y, arc_cz + R * math.sin(th)))
            row_u.append((i / nu, j / nv))
        pts_g.append(row_p)
        uvs_g.append(row_u)
    gw = make_grid_object('bay_glass_tmp', pts_g, uvs_g, 0.012, m['glass'], (3.75, 0.0, 3.25))
    # Merge glass mesh with brass mullion tubes into window_curtain_wall via MeshBuilder copy
    mb = MeshBuilder((3.75, 0.0, 3.25))
    # Glass is kept in its own material slot on same object: append glass mesh into mb manually
    me_g = gw.data
    slot_g = mb._slot(m['glass'])
    vmap = {}
    for v in me_g.vertices:
        vmap[v.index] = mb.bm.verts.new(v.co)  # gw vertices are local to (3.75,0,3.25)
    # gw local vertices were offset by origin already; mb origin is same (3.75,0,3.25)
    for poly in me_g.polygons:
        try:
            f = mb.bm.faces.new([vmap[vi] for vi in poly.vertices])
            f.material_index = slot_g
            f.smooth = True
        except ValueError:
            pass
    bpy.data.objects.remove(gw, do_unlink=True)
    for k in range(7):
        th = th0 + (th1 - th0) * k / 6.0
        xx, zz = arc_cx + (R - 0.012) * math.cos(th), arc_cz + (R - 0.012) * math.sin(th)
        mb.add_box((xx, 2.13, zz), (0.028, 4.18, 0.028), m['brass'], bevel=0.003)
    # Top & bottom curved tracks and transom bar
    for yy, rad in [(0.12, 0.020), (4.12, 0.022), (2.22, 0.011)]:
        pts_arc = [(arc_cx + (R - 0.012) * math.cos(th0 + (th1 - th0) * i / 32.0), yy,
                    arc_cz + (R - 0.012) * math.sin(th0 + (th1 - th0) * i / 32.0)) for i in range(33)]
        mb.add_tube(pts_arc, rad, m['brass'], sides=10)
    wc = mb.build_object('window_curtain_wall', (3.75, 0.0, 3.25))
    ctx.reg(wc, 'window', arcCenter=[3.0, 2.5], radius=1.5)
    ctx.expect('window_curtain_wall', [3.75, 0.0, 3.25], horizontal_tol=0.08)

    # Pleated sheer curtains (9-10 waves/m), gathered at bay ends in default open pose
    for cname, thc, span_th, origin_th in [
        ('curtain_sheer_1', 0.115, 0.22, 0.115),
        ('curtain_sheer_2', math.pi / 2 - 0.115, 0.22, math.pi / 2 - 0.115),
    ]:
        nu_c, nv_c = 48, 10
        pg, ug = [], []
        for i in range(nu_c + 1):
            s = i / nu_c
            th = thc + (s - 0.5) * span_th
            row_p, row_u = [], []
            for j in range(nv_c + 1):
                v = j / nv_c
                y = 0.025 + 4.09 * v
                wave = math.sin(s * 2 * math.pi * 6.0 + 0.22 * math.sin(v * 3.0)) * 0.045
                rr = 1.42 + wave
                # Slightly fuller drape toward hem
                row_p.append((arc_cx + rr * math.cos(th), y, arc_cz + rr * math.sin(th)))
                row_u.append((s * 1.2, v * 3.5))
            pg.append(row_p)
            ug.append(row_u)
        ori = (arc_cx + 1.42 * math.cos(origin_th), 0.0, arc_cz + 1.42 * math.sin(origin_th))
        co = make_grid_object(cname, pg, ug, 0.004, m['curtain'], ori, smooth=True)
        ctx.reg(co, 'curtain', pleatsPerMeter=9.5, defaultState='gathered-open')
        ctx.expect(cname, ori)

    # ------------------------------------------------------------------
    # Floating ceiling cove ring & walnut slat coffer edge + pelmet LED strips
    # (Only along north & west edges + curved bay pelmet so default camera is never blocked)
    # ------------------------------------------------------------------
    mb = MeshBuilder((-1.4, 4.30, -3.5))
    # North soffit box z in [-4.0, -3.42], y 4.30..4.46
    mb.add_box((0.0, 4.38, -3.71), (9.0, 0.16, 0.58), m['walnut'], bevel=0.01)
    # West soffit box x in [-4.5, -3.92], z from -3.42 to 4.0
    mb.add_box((-4.21, 4.38, 0.29), (0.58, 0.16, 7.42), m['walnut'], bevel=0.01)
    # Walnut grille slats under north & west soffit (0.30m rhythm, square-cut edges)
    for k in range(29):
        xx = -4.35 + k * 0.30
        mb.add_box((xx, 4.292, -3.71), (0.035, 0.025, 0.50), m['walnut'], bevel=0.0)
    for k in range(24):
        zz = -3.30 + k * 0.30
        mb.add_box((-4.21, 4.292, zz), (0.50, 0.025, 0.035), m['walnut'], bevel=0.0)
    # Recessed warm LED strips along inner cove lips
    mb.add_box((0.0, 4.305, -3.405), (8.75, 0.014, 0.024), m['lightstrip'], bevel=0.003)
    mb.add_box((-3.905, 4.305, 0.30), (0.024, 0.014, 7.35), m['lightstrip'], bevel=0.003)
    # Curved bay pelmet (brass/walnut) + warm LED strip underneath along arc
    pts_pel = [(arc_cx + 1.47 * math.cos(th0 + (th1 - th0) * i / 24), 4.20,
                arc_cz + 1.47 * math.sin(th0 + (th1 - th0) * i / 24)) for i in range(25)]
    mb.add_tube(pts_pel, 0.028, m['walnut'], sides=8)
    pts_led = [(arc_cx + 1.44 * math.cos(th0 + (th1 - th0) * i / 24), 4.175,
                arc_cz + 1.44 * math.sin(th0 + (th1 - th0) * i / 24)) for i in range(25)]
    mb.add_tube(pts_led, 0.009, m['lightstrip'], sides=6)
    # Wall shelf under-shelf warm strips (desk shelf) merged into ceiling_cove LightStrip slot (0 extra prims)
    for yy in (1.187, 1.527, 1.867):
        mb.add_box((4.265, yy, -3.05), (0.12, 0.008, 1.38), m['lightstrip'], bevel=0.002)
    # Bookshelf picture-washer strips above each frame row merged into same LightStrip slot
    for yy in (1.445, 2.115):
        for xx in (0.42, 1.38):
            mb.add_box((xx, yy, 3.63), (0.60, 0.008, 0.014), m['lightstrip'], bevel=0.002)
    # Stair mezzanine underside cove return
    mb.add_box((1.40, 2.362, -3.97), (3.45, 0.010, 0.018), m['lightstrip'], bevel=0.002)
    cc = mb.build_object('ceiling_cove', (-1.4, 4.30, -3.5))
    ctx.reg(cc, 'light', material='Mat_LightStrip', groups=['ceiling', 'cove'])
    ctx.expect('ceiling_cove', [-1.4, 4.30, -3.5], horizontal_tol=0.05)

    # ------------------------------------------------------------------
    # Terrace architecture: floor, border garden, glass rail, canopy, string lights
    # ------------------------------------------------------------------
    mb = MeshBuilder((6.50, 0.0, 2.0))
    mb.add_box((6.50, -0.07, 2.0), (4.0, 0.14, 5.0), m['terrace_stone'], bevel=0.004)
    # Subtle expansion joint grid in brass/stone? Keep clean stone with thin border inlay
    tf = mb.build_object('terrace_floor', (6.50, 0.0, 2.0))
    ctx.reg(tf, 'floor')
    # Terrace stone tile grid seams via shallow grooves -> merged into walnut/charcoal? Keep floor clean.

    # Low garden border along outer x~8.35 and south z~4.35 (3 materials on one node)
    mb = MeshBuilder((7.0, 0.0, 4.2))
    # Dark soil base strips (moss material used as ground cover)
    mb.add_box((8.35, 0.035, 2.0), (0.32, 0.07, 4.8), m['moss'], bevel=0.01)
    mb.add_box((6.50, 0.035, 4.35), (3.7, 0.07, 0.32), m['moss'], bevel=0.01)
    # Moss mounds + smooth pebbles + tiny pink blossoms (procedural organic forms)
    import random
    rng = random.Random(77)
    for i in range(42):
        along_s = i < 26
        t = (i / 25.0) if along_s else ((i - 26) / 15.0)
        px = (8.35 + rng.uniform(-0.11, 0.11)) if along_s else (4.85 + t * 3.3)
        pz = (-0.35 + t * 4.65) if along_s else (4.35 + rng.uniform(-0.11, 0.11))
        # River pebbles (marble material, flattened spheres)
        mb.add_sphere((px, 0.075, pz), rng.uniform(0.028, 0.055), m['marble'],
                      scale=(1.25, 0.62, 1.0), segments=8, rings=5,
                      rot=three_rot(0, rng.uniform(0, 3.14), 0))
    for i in range(26):
        along_s = i < 16
        t = (i / 15.0) if along_s else ((i - 16) / 9.0)
        px = (8.35 + rng.uniform(-0.10, 0.10)) if along_s else (4.9 + t * 3.2)
        pz = (-0.30 + t * 4.6) if along_s else (4.35 + rng.uniform(-0.10, 0.10))
        mb.add_sphere((px, 0.085, pz), rng.uniform(0.045, 0.08), m['moss'], scale=(1.3, 0.65, 1.2), segments=8, rings=5)
        if i % 3 == 0:
            # Blossom cluster above moss (3 low-poly petals)
            for p in range(3):
                ang = p * 2 * math.pi / 3
                mb.add_sphere((px + 0.028 * math.cos(ang), 0.165 + rng.uniform(0, 0.03), pz + 0.028 * math.sin(ang)),
                              0.016, m['flower_pink'], scale=(1, 0.55, 1), segments=5, rings=3)
    # Two lush fern clumps on terrace corners (pinnate fronds built from curved ribbons)
    for fx, fz in [(8.28, 3.35), (8.25, -0.15)]:
        for f in range(8):
            ang = f * 2 * math.pi / 8 + 0.2
            length = rng.uniform(0.42, 0.58)
            frond_pts = []
            for s_i in range(10):
                s = s_i / 9.0
                rr = s * length
                yy = 0.08 + 0.42 * math.sin(s * math.pi * 0.82) * 0.85
                frond_pts.append(Vector((fx + rr * math.cos(ang), yy, fz + rr * math.sin(ang))))
            for s_i in range(1, 9):
                p = frond_pts[s_i]
                leaf_w = 0.085 * math.sin(s_i / 9.0 * math.pi)
                # Paired leaflet blades
                for side in (-1, 1):
                    dx = -math.sin(ang) * leaf_w * side
                    dz = math.cos(ang) * leaf_w * side
                    fwd = (frond_pts[min(9, s_i + 1)] - p) * 0.6
                    q = [p + Vector((0, 0, 0)),
                         p + Vector((dx, 0.012, dz)) * 0.5 + fwd * 0.4,
                         p + Vector((dx, 0.0, dz)) + fwd * 0.7,
                         p + fwd * 0.85]
                    mb._emit_custom([q], (0, 0, 0), m['moss'], None, smooth=True)
    gb = mb.build_object('terrace_garden_border', (7.0, 0.0, 4.2))
    ctx.reg(gb, 'plant')

    # Glass guardrails on x=8.5 (east), z=4.5 (south), z=-0.5 (north), height 1.1
    mb = MeshBuilder((8.5, 0.0, 2.0))
    for za, zb in [(-0.5, 0.85), (0.87, 2.2), (2.22, 3.55), (3.57, 4.5)]:
        mb.add_box((8.5, 0.60, (za + zb) / 2.0), (0.012, 1.0, zb - za), m['glass'], bevel=0.0)
    # South rail panes
    for xa, xb in [(4.55, 5.85), (5.87, 7.18), (7.20, 8.5)]:
        mb.add_box(((xa + xb) / 2.0, 0.60, 4.5), (xb - xa, 1.0, 0.012), m['glass'], bevel=0.0)
    # North rail panes (from x=6.55 to 8.5; inner part covered by wall)
    for xa, xb in [(6.55, 7.5), (7.52, 8.5)]:
        mb.add_box(((xa + xb) / 2.0, 0.60, -0.5), (xb - xa, 1.0, 0.012), m['glass'], bevel=0.0)
    for (px, pz) in [(8.5, -0.5), (8.5, 0.86), (8.5, 2.21), (8.5, 3.56), (8.5, 4.5),
                     (7.19, 4.5), (5.86, 4.5), (4.55, 4.5), (7.51, -0.5), (6.55, -0.5)]:
        mb.add_cylinder((px, 0.56, pz), 0.011, 1.12, m['brass'], axis='y', segments=12)
    mb.add_tube([(8.5, 1.11, -0.5), (8.5, 1.11, 4.5), (4.55, 1.11, 4.5)], 0.015, m['brass'], sides=12)
    mb.add_tube([(6.55, 1.11, -0.5), (8.5, 1.11, -0.5)], 0.015, m['brass'], sides=12)
    tr = mb.build_object('terrace_railing', (8.5, 0.0, 2.0))
    ctx.reg(tr, 'decor')

    # Airy curved pergola ribs + narrow transparent glass canopy ribbons along outer strip
    mb = MeshBuilder((6.8, 3.2, 2.0))
    # Perimeter curved ring beam around outer edge at y~3.12 and arch ribs rising to 3.42
    for k in range(6):
        z = -0.35 + k * 0.90
        pts = []
        for i in range(21):
            u = i / 20.0
            # Arch from x=4.75,y=2.95 to x=8.45,y=3.15 with crest 3.45
            x = 4.75 + (8.45 - 4.75) * u
            y = 2.95 + 0.20 * u + 0.42 * math.sin(math.pi * u)
            pts.append((x, y, z))
        mb.add_tube(pts, 0.016, m['brass'], sides=10)
    # Outer curved fascia beams
    mb.add_tube([(4.75, 2.95, -0.35), (4.75, 2.95, 4.15)], 0.018, m['brass'], sides=10)
    mb.add_tube([(8.45, 3.15, -0.35), (8.45, 3.15, 4.15)], 0.018, m['brass'], sides=10)
    mb.add_tube([(8.45, 3.15, -0.35), (4.75, 2.95, -0.35)], 0.016, m['brass'], sides=10)
    mb.add_tube([(8.45, 3.15, 4.15), (4.75, 2.95, 4.15)], 0.016, m['brass'], sides=10)
    # Transparent glass strip along outer edge x in [7.2,8.45] (keeps inner terrace completely open to sky/camera)
    for j in range(12):
        z0 = -0.35 + j * (4.5 / 12.0)
        z1 = -0.35 + (j + 1) * (4.5 / 12.0) - 0.01
        u0 = (7.2 - 4.75) / (8.45 - 4.75)
        u1 = (8.45 - 4.75) / (8.45 - 4.75)
        x0, x1 = 7.2, 8.45
        y0 = 2.95 + 0.20 * u0 + 0.42 * math.sin(math.pi * u0)
        y1 = 2.95 + 0.20 * u1 + 0.42 * math.sin(math.pi * u1)
        mb._emit_custom([[Vector((x0, y0, z0)), Vector((x1, y1, z0)), Vector((x1, y1, z1)), Vector((x0, y0, z1))]],
                        (0, 0, 0), m['glass'], None, smooth=False)
    tc = mb.build_object('terrace_canopy', (6.8, 3.2, 2.0))
    ctx.reg(tc, 'decor')

    # Amber glass teardrop string lights along graceful catenary swags (10 drops)
    mb = MeshBuilder((6.60, 2.85, 2.0))
    # Hang from front/south rib & inner curved swag lines so visible and charming
    swag_defs = [
        ((4.85, 2.95, 0.55), (8.35, 3.15, 0.55), 0.20),
        ((4.85, 2.95, 3.55), (8.35, 3.15, 3.55), 0.22),
    ]
    cord_index = 0
    for p_a, p_b, sag in swag_defs:
        cord_pts = []
        for i in range(41):
            u = i / 40.0
            x = p_a[0] + (p_b[0] - p_a[0]) * u
            z = p_a[2] + (p_b[2] - p_a[2]) * u
            y = p_a[1] + (p_b[1] - p_a[1]) * u - sag * math.sin(math.pi * u)
            cord_pts.append((x, y, z))
        ctx.batches['brass'].add_tube(cord_pts, 0.0028, m['brass'], sides=6)
        for i in (4, 12, 20, 28, 36):
            if True:
                x, y, z = cord_pts[i]
                # Amber teardrop glass bulb: lathe profile around y axis hanging below cord
                prof = [(0.0, -0.15), (0.022, -0.13), (0.036, -0.09), (0.032, -0.055), (0.012, -0.025), (0.0, -0.022)]
                mb._lathe_centered(prof, (x, y, z), m['amber_glow'], segments=14, axis='y')
                # Brass socket cap into static brass batch
                ctx.batches['brass'].add_cylinder((x, y - 0.015, z), 0.014, 0.025, m['brass'], axis='y', segments=10)
    am = mb.build_object('amber_string_lights', (6.60, 2.85, 2.0))
    ctx.reg(am, 'light', material='Mat_AmberGlow', groups=['terrace'])
    ctx.expect('amber_string_lights', [6.60, 2.85, 2.0], horizontal_tol=0.05)

    # ------------------------------------------------------------------
    # Main bookshelf + 24 interactive books + 4 frame slots + art quads
    # ------------------------------------------------------------------
    bs_origin = (0.90, 0.0, 3.80)
    mb = MeshBuilder(bs_origin)
    # Outer posts and top/bottom boards (z from 3.61 to 3.99)
    for xx in (-0.28, 2.08):
        mb.add_box((xx, 1.10, 3.80), (0.04, 2.20, 0.38), m['walnut'], bevel=0.004)
    for yy in (0.03, 2.19):
        mb.add_box((0.90, yy, 3.80), (2.40, 0.03, 0.38), m['walnut'], bevel=0.004)
    # Side tower inner dividers at x=0.0 and x=1.80
    for xx in (0.0, 1.80):
        mb.add_box((xx, 1.10, 3.80), (0.03, 2.20, 0.36), m['walnut'], bevel=0.003)
    # Tower shelf boards top at y = 0.10, 0.52, 0.94, 1.36, 1.78
    shelf_tops = [0.10, 0.52, 0.94, 1.36, 1.78]
    for st_y in shelf_tops:
        for cx_t in (-0.14, 1.94):
            mb.add_box((cx_t, st_y - 0.013, 3.80), (0.25, 0.026, 0.36), m['walnut'], bevel=0.003)
    # Back panel for towers (dark walnut) and central niche backing
    mb.add_box((0.90, 1.10, 3.975), (2.36, 2.18, 0.02), m['walnut'], bevel=0.0)
    # Bottom center 2 rows (shelf tops y=0.10 and y=0.46)
    mb.add_box((0.90, 0.46 - 0.013, 3.80), (1.78, 0.026, 0.36), m['walnut'], bevel=0.003)
    # Central gallery niches: shelves supporting frame rows (tops at y=0.87 and y=1.56)
    for sy in (0.87, 1.56):
        mb.add_box((0.90, sy - 0.014, 3.775), (1.78, 0.028, 0.41), m['walnut'], bevel=0.004)
    # Central header below/above niches & center divider
    mb.add_box((0.90, 2.155, 3.80), (1.78, 0.05, 0.37), m['walnut'], bevel=0.004)
    mb.add_box((0.90, 0.78, 3.80), (1.78, 0.035, 0.37), m['walnut'], bevel=0.003)  # shelf just below frames bottom area (top 0.797 < frame bottom 0.87)
    mb.add_box((0.90, 1.485, 3.80), (1.78, 0.03, 0.37), m['walnut'], bevel=0.003)  # horizontal divider between rows (top 1.50 < 1.56 shelf)
    # Vertical mullions between pairs of niches and around frame outer edges
    for xx in (0.012, 0.90, 1.788):
        mb.add_box((xx, 1.50, 3.80), (0.022, 1.26, 0.36), m['walnut'], bevel=0.003)
    bsm = mb.build_object('bookshelf_main', bs_origin)
    ctx.reg(bsm, 'bookshelf', size=[2.40, 2.20, 0.38], facing=[0, -1])
    ctx.expect('bookshelf_main', bs_origin)

    # 24 interactive books in side towers (3 per shelf x 4 shelves x 2 towers)
    import random
    brng = random.Random(1234)
    book_mats = [m['book_wine'], m['book_sage'], m['book_ochre'], m['book_navy']]
    static_book_mats = [m['book_wine'], m['book_sage'], m['book_navy']]
    bidx = 1
    tower_xs = [(-0.225, -0.165, -0.105), (1.85, 1.915, 1.98)]
    for side in range(2):
        for tier in range(4):
            yb = shelf_tops[tier]
            for j, bx in enumerate(tower_xs[side]):
                thick = brng.uniform(0.030, 0.040)
                bh = brng.uniform(0.26, 0.34)
                bd = brng.uniform(0.21, 0.245)
                tilt = brng.uniform(-3.0, 3.0)
                mat_b = book_mats[(bidx * 3 + tier + side) % len(book_mats)]
                # Pivot at bottom center of book: mesh built around pivot with local offset z center
                origin_b = (bx, yb, 3.745)
                mbb = MeshBuilder(origin_b)
                add_book(mbb, bx, yb, 3.745, thick, bh, bd, mat_b, tilt_deg=tilt)
                bo = mbb.build_object(f'book_{bidx:02d}', origin_b)
                ctx.reg(bo, 'book', pullDirection=[0, 0, -1], pullDistance=0.18,
                        shelfIndex=tier, spineOut=True)
                ctx.expect(f'book_{bidx:02d}', list(origin_b))
                bidx += 1

    # Background decorative books -> global static batches by cover material (4-5 shared colors)
    def fill_static_books(xa, xb, yb, zc, count, seed_off):
        rr = random.Random(seed_off)
        span = xb - xa
        step = span / count
        for k in range(count):
            cx_b = xa + (k + 0.5) * step
            th = min(step * 0.86, rr.uniform(0.026, 0.042))
            bh = rr.uniform(0.24, 0.33)
            bd = rr.uniform(0.20, 0.24)
            mat_b = static_book_mats[(k + seed_off) % len(static_book_mats)]
            # Use helper function directly on global builder
            add_book_global(ctx.batches['books'], cx_b, yb, zc, th, bh, bd, mat_b)

    for tier in range(5):
        yb = shelf_tops[tier]
        # 2-3 static books filling remaining side tower slots + top tier full
        if tier < 4:
            for bx in (-0.06, 2.04):
                add_book_global(ctx.batches['books'], bx, yb, 3.75, 0.03, brng.uniform(0.25, 0.32), 0.22,
                                static_book_mats[(tier + int(bx * 10)) % len(static_book_mats)])
        else:
            add_book_global(ctx.batches['books'], -0.05, yb, 3.75, 0.03, 0.28, 0.22, m['book_wine'])
            add_book_global(ctx.batches['books'], 2.04, yb, 3.75, 0.032, 0.30, 0.22, m['book_sage'])
    # Bottom center horizontal & vertical stacks on y=0.10 and y=0.46 shelves
    for row_y, sd in [(0.10, 11), (0.46, 22)]:
        rr = random.Random(sd)
        xx = 0.06
        while xx < 1.70:
            th = rr.uniform(0.032, 0.05)
            bh = rr.uniform(0.23, 0.31)
            add_book_global(ctx.batches['books'], xx + th / 2, row_y, 3.76, th, bh, rr.uniform(0.21, 0.25),
                            static_book_mats[int(rr.randrange(len(static_book_mats)))], tilt=rr.uniform(-4, 4))
            xx += th + 0.006
            if rr.random() < 0.18:
                xx += 0.06  # breathing gap with horizontal stack
        # Small horizontal book stacks on ledges
    for (hx, hy) in [(0.34, 0.87), (1.46, 0.87), (0.28, 1.56), (1.52, 1.56)]:
        # Avoid overlapping frame footprints horizontally (frame spans x 0.03..0.81 etc.) -> place on side gaps? Skip ledge stacks under frames.
        pass
    # Mezzanine low bookshelf books (front +z toward mezz interior)
    for sh_y in (2.61, 2.99):
        xx = 1.64
        rr = random.Random(int(sh_y * 100))
        while xx < 2.94:
            th = rr.uniform(0.030, 0.048)
            bh = rr.uniform(0.23, 0.30)
            # Rotate book 180 around y so spine faces +z: build book with spine toward +z via negative depth offset trick
            add_book_global(ctx.batches['books'], xx + th / 2, sh_y, -3.85, th, bh, 0.22,
                            static_book_mats[int(rr.randrange(len(static_book_mats)))], spine_sign=1)
            xx += th + 0.007
    # Books on wall_shelf_desk (along x thickness? Books lined along z on east wall shelves, spine facing -x)
    for sh_y in (1.22, 1.56, 1.90):
        for z_b in (-3.56, -3.49, -3.42, -2.68, -2.61):
            add_book_global_side(ctx.batches['books'], 4.32, sh_y, z_b, 0.03, 0.24, 0.20, m['book_sage'])

    # Four brass frames and art quads
    frame_centers = [(0.42, 1.15), (1.38, 1.15), (0.42, 1.85), (1.38, 1.85)]
    for idx, (fx, fy) in enumerate(frame_centers, 1):
        mb = MeshBuilder((fx, fy, 3.59))
        # Outer 0.78 x 0.56, inner 0.72 x 0.50, border 0.03, depth 0.026 (front z=3.577)
        mb.add_box((fx, fy + 0.265, 3.59), (0.78, 0.03, 0.026), m['brass'], bevel=0.003)
        mb.add_box((fx, fy - 0.265, 3.59), (0.78, 0.03, 0.026), m['brass'], bevel=0.003)
        mb.add_box((fx - 0.375, fy, 3.59), (0.03, 0.50, 0.026), m['brass'], bevel=0.003)
        mb.add_box((fx + 0.375, fy, 3.59), (0.03, 0.50, 0.026), m['brass'], bevel=0.003)
        fr = mb.build_object(f'frame_slot_{idx:02d}', (fx, fy, 3.59))
        ctx.reg(fr, 'frame', slot=idx, facing=[0, -1])
        ctx.expect(f'frame_slot_{idx:02d}', [fx, fy, 3.59])
        art = make_quad_object(f'art_{idx:02d}', (fx, fy, 3.585), (-1, 0, 0), (0, 1, 0),
                               0.72, 0.50, m['art_placeholder'], parent=fr)
        ctx.reg(art, 'art', slot=idx, defaultHidden=True, textureFile=f'/world/textures/art/art-{idx:02d}.jpg')
        ctx.expect(f'art_{idx:02d}', [fx, fy, 3.585])

    # ------------------------------------------------------------------
    # Future room star gate reliefs on north wall (thickness <= 0.02m, z=-3.985)
    # ------------------------------------------------------------------
    for aname, acx, ah in [('arch_study', -2.55, 2.35), ('arch_garden', 0.70, 2.30), ('arch_workshop', 2.85, 2.30)]:
        mb = MeshBuilder((acx, 0.0, -3.985))
        zp = -3.985
        pts1 = arch_points_xz(acx, 0.06, zp + 0.006, 1.00, ah, n_arc=24)
        mb.add_tube(pts1, 0.011, m['arch_glow'], sides=10, closed=False)
        pts2 = arch_points_xz(acx, 0.10, zp + 0.006, 0.90, ah - 0.07, n_arc=24)
        mb.add_tube(pts2, 0.005, m['arch_glow'], sides=8, closed=False)
        # Arched thin light membrane (closed polygon extruded 0.004m thick at zp)
        r = 0.45
        straight = (ah - 0.07) - r - 0.06
        poly = []
        poly.append((acx - r, 0.08, zp))
        poly.append((acx - r, 0.06 + straight, zp))
        for i in range(1, 20):
            a = math.pi - math.pi * i / 20
            poly.append((acx + r * math.cos(a), 0.06 + straight + r * math.sin(a), zp))
        poly.append((acx + r, 0.06 + straight, zp))
        poly.append((acx + r, 0.08, zp))
        # Build thin planar arch fan using center point triangles (front and back for visibility)
        cxm, cym = acx, 0.06 + straight * 0.55
        faces_mem = []
        for i in range(len(poly) - 1):
            faces_mem.append([Vector((poly[i][0] - acx, poly[i][1], 0.0)),
                              Vector((poly[i + 1][0] - acx, poly[i + 1][1], 0.0)),
                              Vector((0.0, cym, 0.0))])
            faces_mem.append([Vector((poly[i + 1][0] - acx, poly[i + 1][1], 0.0)),
                              Vector((poly[i][0] - acx, poly[i][1], 0.0)),
                              Vector((0.0, cym, 0.0))])
        # Offset membrane slightly behind tubes
        faces_mem_local = [[p + Vector((0, 0, -0.002)) for p in f] for f in faces_mem]
        mb._emit_custom(faces_mem_local, (acx, 0.0, zp), m['arch_glow'], None, smooth=False)
        ao = mb.build_object(aname, (acx, 0.0, -3.985))
        ctx.reg(ao, 'arch', unlockHint=True, thickness=0.02)
        ctx.expect(aname, [acx, 0.0, -3.985])

    # ------------------------------------------------------------------
    # Portal frame above bookshelf + portal veil (facing -z)
    # ------------------------------------------------------------------
    p_center = (0.90, 3.05, 3.96)
    mb = MeshBuilder(p_center)
    # Outer brass torus in XY plane facing Z (axis='z')
    mb.add_torus(p_center, 0.565, 0.014, m['brass'], axis='z', major=64, minor=10)
    mb.add_torus(p_center, 0.525, 0.005, m['brass'], axis='z', major=64, minor=8)
    # Sculta star crest integrated (build hollow star ring directly matching Sculta design in Three XZ? Build in XY plane)
    star_outer, star_inner = [], []
    for i in range(16):
        r1 = 0.505 if i % 2 == 0 else 0.468
        r2 = 0.486 if i % 2 == 0 else 0.449
        a = math.pi / 2 + i * math.pi / 8
        star_outer.append(Vector((r1 * math.cos(a), r1 * math.sin(a), 0.0)))
        star_inner.append(Vector((r2 * math.cos(a), r2 * math.sin(a), 0.0)))
    # Hollow star frame as quads between outer and inner star rings (front & back)
    star_faces = []
    for i in range(16):
        j = (i + 1) % 16
        for dz in (-0.006, 0.006):
            q = [star_outer[i] + Vector((0, 0, dz)), star_inner[i] + Vector((0, 0, dz)),
                 star_inner[j] + Vector((0, 0, dz)), star_outer[j] + Vector((0, 0, dz))]
            if dz < 0:
                q.reverse()
            star_faces.append(q)
        # Side edges along outer & inner contour
        star_faces.append([star_outer[i] + Vector((0, 0, -0.006)), star_outer[j] + Vector((0, 0, -0.006)),
                           star_outer[j] + Vector((0, 0, 0.006)), star_outer[i] + Vector((0, 0, 0.006))])
        star_faces.append([star_inner[j] + Vector((0, 0, -0.006)), star_inner[i] + Vector((0, 0, -0.006)),
                           star_inner[i] + Vector((0, 0, 0.006)), star_inner[j] + Vector((0, 0, 0.006))])
    # Star ring placed around p_center
    mb._emit_custom(star_faces, p_center, m['brass'], None, smooth=False)
    portal_obj = mb.build_object('portal_frame', p_center)
    ctx.reg(portal_obj, 'portal', unlockHint=True)
    ctx.expect('portal_frame', list(p_center))

    # Circular veil disc radius 0.50 in plane facing -z (normal -z via right=-x)
    ve = MeshBuilder((0.90, 3.05, 3.972))
    # Use make_quad_object? Circle: build n-gon with center & perimeter points
    cpts = []
    for i in range(48):
        a = 2 * math.pi * i / 48
        cpts.append(Vector((0.50 * math.cos(a), 0.50 * math.sin(a), 0.0)))
    # In XY local plane (x,y,z_bl)? Use Three points around center:
    ring_pts = [Vector((0.50 * math.cos(2 * math.pi * i / 48), 0.50 * math.sin(2 * math.pi * i / 48), 0.0)) for i in range(48)]
    # Map x -> -x so normal -z
    ring_pts = [Vector((-p.x, p.y, 0.0)) for p in ring_pts]
    c_v = Vector((0.0, 0.0, 0.0))
    faces_v = [[c_v, ring_pts[i], ring_pts[(i + 1) % 48]] for i in range(48)]
    # Check normal: ring_pts[0]=(-0.5,0,0), ring_pts[1] near (-0.49,+0.06,0): (ring0-c)x(ring1-c) = (-0.5,0,0)x(-0.49,0.06,0) = (0,0,-0.03) -> normal -z!
    ve._emit_custom(faces_v, (0.90, 3.05, 3.972), m['portal_veil'], None, smooth=False)
    pv = ve.build_object('portal_veil', (0.90, 3.05, 3.972))
    ctx.reg(pv, 'portal', material='Mat_PortalVeil', normal=[0, 0, -1])
    ctx.expect('portal_veil', [0.90, 3.05, 3.972])


def add_book_global(mb, x, y_base, z_center, thick_x, h_y, depth_z, mat, tilt=0.0, spine_sign=-1):
    """Static background book: single chamfered block (7mm spine ribs omitted at batch scale)."""
    R = three_rot(0, 0, math.radians(tilt))
    c = Vector((x, y_base + h_y / 2.0, z_center))
    mb.add_box(c, (thick_x, h_y, depth_z), mat, bevel=0.002, rot=R)


def add_book_global_side(mb, x_center, y_base, z, thick_z, h_y, depth_x, mat):
    """Static book on east-wall shelf with spine facing -x (single chamfered block)."""
    c = Vector((x_center, y_base + h_y / 2.0, z))
    mb.add_box(c, (depth_x, h_y, thick_z), mat, bevel=0.002)
