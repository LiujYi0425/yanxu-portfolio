"""Full-body anatomy, identity-anchored couture outfit, hair ornaments and props for PRISM heroine.

Coordinate convention: Blender Z-up, character faces -Y, character left = +X, character right = -X.
Bone rest pivots follow 02 spec section 1.2 converted p_bl = (x, -z_gltf, y_gltf).
Hair itself is built by hr_hair; Head/Eyes by hr_face. All visible body/outfit meshes are skinned to the rig.
"""
import math
import numpy as np
import bpy
from mathutils import Vector, Matrix, Quaternion

import char_geom as cg
import hr_face as hf

TEX_V1 = 'D:/PRISM-World-Lab/runtime/model-textures'
TEX_V2 = 'D:/PRISM-World-Lab/runtime/model-textures-v2'
HP = hf.HP


def srgb_lin(hex_s):
    h = hex_s.lstrip('#')
    return tuple(hf.srgb_to_lin(int(h[i:i + 2], 16) / 255.0) for i in (0, 2, 4))


def smoothstep(e0, e1, x):
    if e0 == e1:
        return 1.0 if x >= e1 else 0.0
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3.0 - 2.0 * t)


def norm_weights(w):
    out = {k: float(v) for k, v in w.items() if v > 1e-5}
    items = sorted(out.items(), key=lambda kv: -kv[1])[:4]
    s = sum(v for _, v in items)
    return {k: v / s for k, v in items} if s > 1e-9 else {'hips': 1.0}


# ---------------------------------------------------------------------------
# Materials
# ---------------------------------------------------------------------------

def _alpha_tex_material(name, tex_path, rough=0.62, sheen=0.45):
    mat = cg.pbr_material(name, color=(1, 1, 1), roughness=rough, tex_path=tex_path, alpha=1.0, sheen=sheen,
                          sheen_color=(0.95, 0.90, 1.0))
    nt = mat.node_tree
    bsdf = nt.nodes['Principled BSDF']
    tex_node = next(n for n in nt.nodes if n.type == 'TEX_IMAGE')
    nt.links.new(tex_node.outputs['Alpha'], bsdf.inputs['Alpha'])
    mat.surface_render_method = 'BLENDED'
    if hasattr(mat, 'use_transparency_overlap'):
        mat.use_transparency_overlap = False
    mat.use_backface_culling = False
    return mat


def make_body_materials():
    skin_c = srgb_lin('#F3D8CC')
    skin = cg.pbr_material('Mat_BodySkin', color=skin_c, roughness=0.50, subsurface=0.16, coat=0.03)
    bsdf = skin.node_tree.nodes.get('Principled BSDF') or next(n for n in skin.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Subsurface Scale'].default_value = 0.0018
    bsdf.inputs['Subsurface Radius'].default_value = (1.0, 0.45, 0.34)

    bodice = cg.pbr_material('Mat_BodiceStar', color=(1, 1, 1), roughness=0.40, tex_path=TEX_V1 + '/bodice_tex.png',
                             coat=0.15, sheen=0.30, sheen_color=(0.95, 0.92, 1.0))
    skirt_star = cg.pbr_material('Mat_SkirtStar', color=(1, 1, 1), roughness=0.44, tex_path=TEX_V2 + '/skirt_pleat.png',
                                 sheen=0.55, sheen_color=(0.94, 0.88, 1.0))
    skirt_star.use_backface_culling = False

    satin = cg.pbr_material('Mat_SatinLilac', color=srgb_lin('#BFA8EC'), roughness=0.38, coat=0.12,
                            sheen=0.55, sheen_color=(0.94, 0.88, 1.0))
    satin.use_backface_culling = False
    silver = cg.pbr_material('Mat_SilverMetal', color=srgb_lin('#F5F3FF'), metallic=0.62, roughness=0.19, coat=0.55,
                             sheen=0.2)
    pearl = cg.pbr_material('Mat_Pearl', color=srgb_lin('#FFF9F5'), roughness=0.21, coat=0.75, sheen=0.25, thin_film=280)
    crystal = cg.pbr_material('Mat_CrystalSnow', color=srgb_lin('#F2F8FF'), metallic=0.12, roughness=0.06, coat=1.0,
                              emission=(0.62, 0.78, 1.0), emission_strength=0.22, thin_film=420)
    cb = crystal.node_tree.nodes.get('Principled BSDF') or next(n for n in crystal.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    cb.inputs['Coat Roughness'].default_value = 0.03
    star_glow = cg.pbr_material('Mat_StarGlow', color=(1.0, 0.93, 0.80), roughness=0.28,
                                emission=(1.0, 0.86, 0.62), emission_strength=1.35)
    tulle = _alpha_tex_material('Mat_TulleStars', TEX_V2 + '/tulle_stars.png', rough=0.62, sheen=0.45)

    ribbon_mist = _alpha_tex_material('Mat_RibbonMist', TEX_V2 + '/ribbon_mist.png', rough=0.42, sheen=0.55)
    stocking = cg.pbr_material('Mat_Stocking', color=srgb_lin('#DFD4F8'), roughness=0.48, alpha=0.48,
                               sheen=0.40, sheen_color=(0.96, 0.92, 1.0))
    stocking.surface_render_method = 'BLENDED'
    if hasattr(stocking, 'use_transparency_overlap'):
        stocking.use_transparency_overlap = False
    stocking.use_backface_culling = False

    cup = cg.pbr_material('Mat_CupPorcelain', color=srgb_lin('#FAF5FF'), roughness=0.22, coat=0.6, thin_film=180)
    cup_in = cg.pbr_material('Mat_CupTea', color=srgb_lin('#B87B4B'), roughness=0.14, coat=0.5)
    book_cov = cg.pbr_material('Mat_BookCover', color=srgb_lin('#5E4B8C'), roughness=0.46, sheen=0.45, coat=0.15)
    paper = cg.pbr_material('Mat_PaperCream', color=srgb_lin('#FBF6EA'), roughness=0.78)
    pen = cg.pbr_material('Mat_PenSilverLilac', color=srgb_lin('#CFC4EC'), metallic=0.72, roughness=0.24)
    snack = cg.pbr_material('Mat_SnackCookie', color=srgb_lin('#E7B985'), roughness=0.62, subsurface=0.05)
    icing = cg.pbr_material('Mat_SnackIcing', color=srgb_lin('#E6D4FA'), roughness=0.38, coat=0.2)
    blanket = cg.pbr_material('Mat_BlanketKnit', color=(1, 1, 1), roughness=0.82, tex_path=TEX_V1 + '/blanket_tex.png',
                              sheen=0.5)

    shoe_silver = cg.pbr_material('Mat_ShoeSilver', color=srgb_lin('#CFC2F2'), metallic=0.78, roughness=0.20, coat=0.75)
    ssb = shoe_silver.node_tree.nodes.get('Principled BSDF') or next(n for n in shoe_silver.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    ssb.inputs['Coat Roughness'].default_value = 0.08
    sole_mat = cg.pbr_material('Mat_ShoeSole', color=srgb_lin('#6A5594'), metallic=0.25, roughness=0.40)
    neck_wrap_mat = cg.pbr_material('Mat_NeckWrapPearl', color=srgb_lin('#F4EEFF'), roughness=0.40, alpha=0.86, sheen=0.75, sheen_color=(1.0, 0.96, 1.0), coat=0.2)
    neck_wrap_mat.surface_render_method = 'BLENDED'
    neck_wrap_mat.use_backface_culling = False

    return {
        'skin': skin, 'bodice': bodice, 'skirtStar': skirt_star, 'satin': satin, 'silver': silver,
        'pearl': pearl, 'crystal': crystal, 'starGlow': star_glow, 'tulle': tulle, 'ribbonMist': ribbon_mist,
        'stocking': stocking, 'cup': cup, 'cupTea': cup_in, 'bookCover': book_cov, 'paper': paper,
        'pen': pen, 'snack': snack, 'icing': icing, 'blanket': blanket,
        'shoeSilver': shoe_silver, 'sole': sole_mat, 'neckWrap': neck_wrap_mat,
    }


# ---------------------------------------------------------------------------
# Low-level MeshBuilder (accumulates components + per-vertex weights)
# ---------------------------------------------------------------------------

def _uv_sphere_verts(center, radius, seg_u=10, seg_v=7, scale=(1.0, 1.0, 1.0), uvs_center=(0.5, 0.5)):
    c = Vector(center)
    sc = Vector(scale)
    verts, uvs = [], []
    for i in range(seg_v + 1):
        v = i / seg_v
        phi = -math.pi / 2 + v * math.pi
        for j in range(seg_u + 1):
            u = j / seg_u
            th = u * 2 * math.pi
            d = Vector((math.cos(phi) * math.sin(th), -math.cos(phi) * math.cos(th), math.sin(phi)))
            p = c + Vector((d.x * sc.x, d.y * sc.y, d.z * sc.z)) * radius
            verts.append(p)
            uvs.append((uvs_center[0] + (u - 0.5) * 0.02, uvs_center[1] + (v - 0.5) * 0.02))
    faces = []
    stride = seg_u + 1
    for i in range(seg_v):
        for j in range(seg_u):
            a = i * stride + j
            faces.append((a, a + 1, a + stride + 1, a + stride))
    # Orient outward from center
    p0, p1, p2 = (Vector(verts[k]) for k in faces[0][:3])
    if (p1 - p0).cross(p2 - p0).dot((p0 + p1 + p2) / 3.0 - c) < 0:
        faces = [tuple(reversed(f)) for f in faces]
    return verts, faces, uvs


def _orient_faces(verts, faces, axis_ref):
    # axis_ref: callable(center_vec) -> outward hint vector
    v = [Vector(p) for p in verts]
    score = 0.0
    for f in faces:
        if len(f) < 3:
            continue
        p0 = v[f[0]]
        n = Vector((0, 0, 0))
        for k in range(1, len(f) - 1):
            n += (v[f[k]] - p0).cross(v[f[k + 1]] - p0)
        c = sum((v[i] for i in f), Vector((0, 0, 0))) * (1.0 / len(f))
        score += n.dot(axis_ref(c))
    if score < 0:
        return [tuple(reversed(f)) for f in faces]
    return [tuple(f) for f in faces]


class MeshBuilder:
    def __init__(self):
        self.verts = []
        self.uvs = []
        self.faces = []
        self.weights = []

    def add_raw(self, verts, faces, uvs=None, weight_fn=None, fixed_w=None, orient_fn=None):
        base = len(self.verts)
        if uvs is None:
            uvs = [(0.5, 0.5)] * len(verts)
        self.verts.extend([tuple(v) for v in verts])
        self.uvs.extend(uvs)
        fs = orient_fn and _orient_faces(verts, faces, orient_fn) or [tuple(f) for f in faces]
        for f in fs:
            self.faces.append(tuple(i + base for i in f))
        for v in verts:
            if weight_fn is not None:
                w = weight_fn(Vector(v)) if callable(weight_fn) else weight_fn
                self.weights.append(norm_weights(w))
            elif fixed_w is not None:
                w = fixed_w(Vector(v)) if callable(fixed_w) else fixed_w
                self.weights.append(norm_weights(w))
            else:
                self.weights.append({'hips': 1.0})

    def add_sphere(self, center, radius, weight_fn=None, fixed_w=None, scale=(1, 1, 1), seg_u=10, seg_v=7):
        v, f, uv = _uv_sphere_verts(center, radius, seg_u, seg_v, scale)
        self.add_raw(v, f, uv, weight_fn=weight_fn, fixed_w=fixed_w)

    def add_loft(self, rings, weight_fn=None, fixed_w=None, u_range=(0.0, 1.0), v_range=(0.0, 1.0),
                 cap_start=False, cap_end=False, axis_ref=None, uv_mode='wrap'):
        # rings: list of nR lists of nC Vector (nC unique points around closed loop, no duplicate seam needed)
        nR = len(rings)
        nC = len(rings[0])
        verts, uvs, faces = [], [], []
        # Duplicate seam column so u goes cleanly 0..1 (or u_range)
        for i in range(nR):
            t = i / max(1, nR - 1)
            for j in range(nC + 1):
                jj = j % nC
                verts.append(rings[i][jj])
                u = u_range[0] + (u_range[1] - u_range[0]) * (j / nC)
                if uv_mode == 'wrap':
                    v = v_range[0] + (v_range[1] - v_range[0]) * t
                else:
                    v = (u_range[0] + (u_range[1] - u_range[0]) * (j / nC)) * 0.05 + v_range[0] + (v_range[1] - v_range[0]) * t
                uvs.append((u, v))
        stride = nC + 1
        for i in range(nR - 1):
            for j in range(nC):
                a = i * stride + j
                faces.append((a, a + 1, a + stride + 1, a + stride))
        if cap_start:
            c_idx = len(verts)
            c0 = sum(rings[0], Vector((0, 0, 0))) * (1.0 / nC)
            verts.append(c0)
            uvs.append((0.5 * u_range[1], v_range[0]))
            for j in range(nC):
                faces.append((c_idx, j + 1, j))
        if cap_end:
            c_idx = len(verts)
            c1 = sum(rings[-1], Vector((0, 0, 0))) * (1.0 / nC)
            verts.append(c1)
            uvs.append((0.5 * u_range[1], v_range[1]))
            off = (nR - 1) * stride
            for j in range(nC):
                faces.append((c_idx, off + j, off + j + 1))
        if axis_ref is not None:
            faces = _orient_faces(verts, faces, axis_ref)
        self.add_raw(verts, faces, uvs, weight_fn=weight_fn, fixed_w=fixed_w)

    def add_patch(self, grid, uvs=None, weight_fn=None, fixed_w=None, normal_hint=None, two_sided=True):
        # grid: nR x nC vertices (open or closed boundary; edges not welded between patches)
        nR = len(grid)
        nC = len(grid[0])
        verts, faces = [], []
        uv_out = []
        for i in range(nR):
            for j in range(nC):
                verts.append(grid[i][j])
                if uvs is not None:
                    uv_out.append(uvs[i][j])
                else:
                    uv_out.append((j / max(1, nC - 1), i / max(1, nR - 1)))
        for i in range(nR - 1):
            for j in range(nC - 1):
                a = i * nC + j
                faces.append((a, a + 1, a + nC + 1, a + nC))
        if normal_hint is not None:
            faces = _orient_faces(verts, faces, normal_hint if callable(normal_hint) else (lambda c, h=Vector(normal_hint): h))
        if two_sided:
            rev = [tuple(reversed(f)) for f in faces]
            # For double-sided material render we do NOT duplicate geometry; material is doubleSided
            pass
        self.add_raw(verts, faces, uv_out, weight_fn=weight_fn, fixed_w=fixed_w)

    def to_object(self, name, mat, smooth=True, double_sided=None):
        vg_map = {}
        for vi, w in enumerate(self.weights):
            for b, val in w.items():
                if val > 1e-5:
                    vg_map.setdefault(b, []).append((vi, val))
        obj = cg.make_obj(name, self.verts, self.faces, uvs=self.uvs, mats=mat, vgroups=vg_map, smooth=smooth)
        if double_sided is not None:
            mat.use_backface_culling = not double_sided
        return obj


# ---------------------------------------------------------------------------
# Anatomical profile functions (torso + neck unified, legs, arms)
# ---------------------------------------------------------------------------

# (z, rx, ry, yc)
TORSO_PROFILE = [
    (0.825, 0.105, 0.080, 0.005),
    (0.855, 0.146, 0.098, 0.004),
    (0.880, 0.150, 0.099, 0.004),
    (0.915, 0.143, 0.095, 0.002),
    (0.960, 0.130, 0.088, 0.000),
    (1.010, 0.115, 0.080, -0.001),
    (1.045, 0.112, 0.079, -0.002),
    (1.090, 0.121, 0.086, -0.003),
    (1.140, 0.135, 0.096, -0.004),
    (1.195, 0.145, 0.103, -0.005),
    (1.245, 0.150, 0.100, -0.006),
    (1.285, 0.152, 0.094, -0.004),
    (1.315, 0.148, 0.088, 0.000),
    (1.335, 0.118, 0.080, 0.004),
    (1.350, 0.068, 0.052, 0.006),
    # Neck (fits inside hair liner collar and skull base; jaw emerges cleanly above)
    (1.365, 0.0300, 0.0280, 0.004),
    (1.390, 0.0272, 0.0258, 0.004),
    (1.425, 0.0258, 0.0248, 0.005),
    (1.440, 0.0248, 0.0236, -0.0070),
    (1.452, 0.0200, 0.0185, -0.0075),
    (1.460, 0.0140, 0.0135, -0.0080),
    (1.466, 0.0112, 0.0108, -0.0080),
    (1.471, 0.0105, 0.0102, -0.0080),
]


def interp_cols(table, z):
    if z <= table[0][0]:
        return table[0][1:]
    if z >= table[-1][0]:
        return table[-1][1:]
    for i in range(len(table) - 1):
        if table[i][0] <= z <= table[i + 1][0]:
            t = (z - table[i][0]) / (table[i + 1][0] - table[i][0])
            ts = t * t * (3.0 - 2.0 * t)
            return tuple(table[i][1 + k] * (1 - ts) + table[i + 1][1 + k] * ts for k in range(len(table[i]) - 1))
    return table[-1][1:]


def torso_radius_at(z, a):
    rx, ry, yc = interp_cols(TORSO_PROFILE, z)
    return rx, ry, yc


# Exact v3m proxy profiles (must match hr_hair.NECK_RINGS_W / BODICE_RINGS_W)
PROXY_NECK_EXACT = [
    (1.352, 0.058, 0.047, -0.008),
    (1.368, 0.036, 0.034, -0.009),
    (1.388, 0.031, 0.031, -0.010),
    (1.425, 0.0295, 0.0295, -0.010),
    (1.460, 0.029, 0.030, -0.010),
    (1.495, 0.030, 0.031, -0.010),
]
PROXY_BOD_EXACT = [
    (1.10, 0.174, 0.102, -0.003), (1.16, 0.182, 0.105, -0.003), (1.22, 0.186, 0.106, -0.003),
    (1.270, 0.178, 0.101, -0.003), (1.305, 0.150, 0.088, -0.004), (1.330, 0.108, 0.070, -0.006),
    (1.352, 0.058, 0.047, -0.008),
]
NECK_PROXY_PROFILE = PROXY_NECK_EXACT


def proxy_radii(z, is_neck=False):
    prof = PROXY_NECK_EXACT if is_neck else PROXY_BOD_EXACT
    rx, ry, yc = interp_cols(prof, z)
    return rx, ry, yc


def proxy_surface_point(z, a, frac=0.95, is_neck=False):
    rx, ry, yc = proxy_radii(z, is_neck)
    sa, ca = math.sin(a), math.cos(a)
    # Above proxy neck max z (1.495) cap shrink inside skull
    if z > 1.495:
        t = min(1.0, (z - 1.495) / 0.009)
        rx *= (1.0 - 0.55 * t)
        ry *= (1.0 - 0.50 * t)
    return Vector((rx * frac * sa, yc - ry * frac * ca, z))


def torso_radii_yc(z):
    # Skin profile: natural torso below 1.295, inside proxies (0.86 neck / 0.89 bod) to 1.430, then exact tapered skull-entry tendon above
    if z < 1.290:
        return interp_cols(TORSO_PROFILE, z)
    if z > 1.430:
        return interp_cols(TORSO_PROFILE, min(z, 1.471))
    rx_n, ry_n, yc_n = interp_cols(TORSO_PROFILE, z)
    if z <= 1.352:
        prx, pry, pyc = proxy_radii(z, False)
        lim_x, lim_y = 0.89 * prx, 0.89 * pry
        skin_rx, skin_ry = min(rx_n, lim_x), min(ry_n, lim_y)
        t_y = smoothstep(1.295, 1.310, z)
        yc_s = yc_n * (1 - t_y) + pyc * t_y
        return (skin_rx, skin_ry, yc_s)
    prx, pry, pyc = proxy_radii(z, True)
    lim_x, lim_y = 0.86 * prx, 0.86 * pry
    # Smoothly blend proxy neck radii into exact TORSO_PROFILE over 1.40 -> 1.43
    t = smoothstep(1.400, 1.430, z)
    t_rx, t_ry, t_yc = interp_cols(TORSO_PROFILE, z)
    out_rx = (lim_x * (1 - t) + t_rx * t) if z > 1.400 else lim_x
    out_ry = (lim_y * (1 - t) + t_ry * t) if z > 1.400 else lim_y
    out_yc = (pyc * (1 - t) + t_yc * t) if z > 1.400 else pyc
    return (out_rx, out_ry, out_yc)


def torso_point(z, a, offset=0.0):
    # a=0 front (-Y), a=+pi/2 left (+X), a=pi back, a=-pi/2 right (-X)
    rx, ry, yc = torso_radii_yc(z)
    sa, ca = math.sin(a), math.cos(a)
    x = rx * sa
    y = yc - ry * ca
    # Soft natural bust fullness (front only, smoothly peaked around two bust centers)
    bust = 0.0
    if ca > 0:
        for sx in (1.0, -1.0):
            # distance in angle to bust peak angle +-0.46 rad
            da = a - sx * 0.46
            bust += 0.0155 * math.exp(-((da / 0.34) ** 2 + ((z - 1.205) / 0.048) ** 2))
        bust *= smoothstep(0.15, 0.75, ca)
    y -= bust
    # Outward normal approx
    nx = sa / max(1e-4, rx)
    ny = -ca / max(1e-4, ry)
    nl = math.hypot(nx, ny) or 1.0
    return Vector((x + nx / nl * offset, y + ny / nl * offset, z))


def torso_wf(co):
    z = co.z
    knots = [
        (0.94, {'hips': 1.0}),
        (0.995, {'spine_lower': 1.0}),
        (1.070, {'spine_lower': 1.0}),
        (1.118, {'spine_mid': 1.0}),
        (1.230, {'spine_mid': 1.0}),
        (1.275, {'spine_upper': 1.0}),
        (1.326, {'spine_upper': 1.0}),
        (1.372, {'neck': 1.0}),
        (1.505, {'neck': 1.0}),
    ]
    w = {'hips': 1.0}
    for i in range(len(knots) - 1):
        z0, w0 = knots[i]
        z1, w1 = knots[i + 1]
        if z <= z0:
            w = dict(w0)
            break
        if z <= z1:
            t = smoothstep(z0, z1, z)
            keys = set(w0) | set(w1)
            w = {k: w0.get(k, 0.0) * (1 - t) + w1.get(k, 0.0) * t for k in keys}
            break
    w_head = smoothstep(1.430, 1.462, z)
    if w_head > 0:
        w = {k: v * (1 - w_head) for k, v in w.items() if v * (1 - w_head) > 1e-5}
        w['head'] = w.get('head', 0.0) + w_head
    return w


LEG_PROFILE = [
    (0.910, 0.064, 0.066, 0.000, 0.0885),
    (0.865, 0.068, 0.070, 0.000, 0.0885),
    (0.780, 0.064, 0.066, -0.001, 0.0890),
    (0.660, 0.053, 0.055, -0.003, 0.0895),
    (0.540, 0.043, 0.046, -0.005, 0.0900),
    (0.455, 0.0385, 0.041, -0.009, 0.0905),
    (0.440, 0.0385, 0.041, -0.010, 0.0905),
    (0.395, 0.042, 0.047, -0.002, 0.0910),
    (0.330, 0.039, 0.043, 0.001, 0.0915),
    (0.240, 0.031, 0.034, 0.004, 0.0920),
    (0.150, 0.025, 0.027, 0.006, 0.0920),
    (0.095, 0.0235, 0.0255, 0.008, 0.0920),
    (0.062, 0.0225, 0.0245, 0.008, 0.0920),
]


def leg_point(sx, z, a, offset=0.0):
    rx, ry, dy_c, xc = interp_cols(LEG_PROFILE, z)
    sa, ca = math.sin(a), math.cos(a)
    cx = sx * xc
    cy = dy_c
    nx, ny = sa / max(rx, 1e-4), -ca / max(ry, 1e-4)
    nl = math.hypot(nx, ny) or 1.0
    return Vector((cx + rx * sa + nx / nl * offset, cy - ry * ca + ny / nl * offset, z))


def leg_wf(sx):
    b_th, b_sh, b_ft = f'thigh_{"L" if sx > 0 else "R"}', f'shin_{"L" if sx > 0 else "R"}', f'foot_{"L" if sx > 0 else "R"}'

    def wf(co):
        z = co.z
        w_th = smoothstep(0.92, 0.84, z)  # 0 at pelvis top -> 1 on thigh
        w_sh = smoothstep(0.482, 0.398, z)
        w_ft = smoothstep(0.118, 0.070, z)
        # combine
        w_hips = 1.0 - w_th
        rem = w_th
        r_th = rem * (1.0 - w_sh)
        r_sh = rem * w_sh
        w_shin = r_sh * (1.0 - w_ft)
        w_foot = r_sh * w_ft + rem * w_sh * 0.0
        # Below knee, foot blend also affects lower shin near ankle; add small foot blend on upper shin ankle band only
        return {b_th: r_th, b_sh: w_shin, b_ft: w_foot + w_hips * 0.0, 'hips': w_hips}
    return wf


# Use a cleaner sequential leg blend to avoid overlap weights confusion:
def leg_skin_wf(sx):
    b_th, b_sh, b_ft = f'thigh_{"L" if sx > 0 else "R"}', f'shin_{"L" if sx > 0 else "R"}', f'foot_{"L" if sx > 0 else "R"}'

    def wf(co):
        z = co.z
        # sequential state vector over [thigh, shin, foot] starting on thigh
        w = np.array([1.0, 0.0, 0.0])
        # knee blend
        t_k = smoothstep(0.486, 0.396, z)
        w = np.array([w[0] * (1 - t_k), w[0] * t_k + w[1], w[2]])
        # ankle blend shin->foot
        t_a = smoothstep(0.118, 0.070, z)
        w = np.array([w[0], w[1] * (1 - t_a), w[2] + w[1] * t_a])
        # top hip blend thigh->hips
        t_h = smoothstep(0.925, 0.845, z)
        w_hip = 1.0 - t_h
        arr = w * t_h
        return {'hips': float(w_hip), b_th: float(arr[0]), b_sh: float(arr[1]), b_ft: float(arr[2])}
    return wf


ARM_X_PROFILE = [
    (0.118, 0.0295, 0.033, 1.320),
    (0.150, 0.041, 0.045, 1.320),
    (0.195, 0.042, 0.046, 1.320),
    (0.290, 0.039, 0.042, 1.320),
    (0.415, 0.032, 0.034, 1.320),
    (0.468, 0.032, 0.033, 1.320),
    (0.505, 0.035, 0.035, 1.320),
    (0.565, 0.031, 0.030, 1.320),
    (0.650, 0.025, 0.024, 1.320),
    (0.713, 0.022, 0.0185, 1.320),
    (0.735, 0.030, 0.014, 1.320),
    (0.775, 0.033, 0.013, 1.320),
    (0.800, 0.030, 0.0115, 1.320),
]


FINGER_SPECS = [
    # name prefix, y_bl offset at root, x_root, x_tail, z_off_root, r0, r1
    ('thumb_01', -0.036, 0.748, 0.798, 1.314, 0.0115, 0.0084),
    ('index_01', -0.024, 0.792, 0.836, 1.318, 0.0092, 0.0072),
    ('middle_01', -0.008, 0.798, 0.847, 1.318, 0.0095, 0.0074),
    ('ring_01', +0.009, 0.795, 0.839, 1.318, 0.0088, 0.0068),
    ('pinky_01', +0.025, 0.788, 0.824, 1.317, 0.0078, 0.0061),
]


def arm_point(sx, x_rel, a, extra_off=0.0):
    ry, rz, zc = interp_cols(ARM_X_PROFILE, x_rel)
    # a=0 front (-Y), a=pi/2 top (+Z)
    sa, ca = math.sin(a), math.cos(a)
    return Vector((sx * x_rel, -ry * sa, zc + rz * ca))


def arm_skin_wf(sx):
    sfx = 'L' if sx > 0 else 'R'
    b_sh, b_ua, b_fa, b_ha = f'shoulder_{sfx}', f'upper_arm_{sfx}', f'forearm_{sfx}', f'hand_{sfx}'

    def wf(co):
        xr = sx * co.x
        # Along arm chain
        t_el = smoothstep(0.424, 0.512, xr)
        t_wr = smoothstep(0.680, 0.744, xr)
        w_ua = 1.0 - t_el
        w_fa = t_el * (1.0 - t_wr)
        w_ha = t_el * t_wr
        # Shoulder blend with spine_upper (and tiny shoulder_L clavicle)
        w_torso = 1.0 - smoothstep(0.120, 0.185, xr)
        arm_part = 1.0 - w_torso
        # Finger blend beyond knuckles
        w_fg = smoothstep(0.784, 0.804, xr)
        out = {b_ua: arm_part * w_ua * (1.0 - w_fg), b_fa: arm_part * w_fa * (1.0 - w_fg), b_ha: arm_part * (w_ha + (w_ua + w_fa) * w_fg) * 0.0 + arm_part * w_ha}
        # Fingers inherit hand share + finger extension share
        # Simpler explicit finger assignment below overrides out when xr > 0.79
        if xr > 0.788 and xr <= 0.850:
            best = min(FINGER_SPECS[1:], key=lambda fs: abs(co.y - fs[1]))
            fb = f"{best[0]}_{sfx}"
            w_in = smoothstep(0.786, 0.806, xr)
            out[b_ha] = out.get(b_ha, 0.0) * (1.0 - w_in) + arm_part * w_in
            out[fb] = arm_part * w_in
        elif xr > 0.745:
            # thumb blend zone
            t_th = math.exp(-((co.y - (-0.036)) / 0.020) ** 2)
            w_th = smoothstep(0.748, 0.772, xr) * t_th
            out[b_ha] = out.get(b_ha, 0.0) * (1.0 - w_th)
            out[f'thumb_01_{sfx}'] = arm_part * w_th
        # Remove tiny zero keys
        out = {k: v for k, v in out.items() if v > 1e-5}
        out[b_ha] = out.get(b_ha, 0.0)
        spine_w = w_torso
        out['spine_upper'] = spine_w
        return out
    return wf


def build_body_skin(mats):
    mb = MeshBuilder()
    # 1. Torso + neck loft
    zs = []
    for a, b, n in [(0.825, 1.315, 32), (1.315, 1.372, 22), (1.372, 1.44, 14), (1.44, 1.471, 10)]:
        for i in range(n):
            zs.append(a + (b - a) * (i / n))
    zs.append(1.471)
    rings = []
    nA = 56
    for z in zs:
        rings.append([torso_point(z, 2 * math.pi * j / nA) for j in range(nA)])
    mb.add_loft(rings, weight_fn=torso_wf, cap_start=True, cap_end=True,
                axis_ref=lambda c: Vector((c.x, c.y - interp_cols(TORSO_PROFILE, min(1.502, max(0.825, c.z)))[2], 0.0)))

    # 2. Legs
    leg_zs = []
    for a, b, n in [(0.062, 0.42, 18), (0.42, 0.50, 10), (0.50, 0.91, 20)]:
        for i in range(n):
            leg_zs.append(a + (b - a) * (i / n))
    leg_zs.append(0.91)
    for sx in (1.0, -1.0):
        lwf = leg_skin_wf(sx)
        l_rings = []
        nL = 36
        for z in leg_zs:
            l_rings.append([leg_point(sx, z, 2 * math.pi * j / nL) for j in range(nL)])
        mb.add_loft(l_rings, weight_fn=lwf, cap_start=True, cap_end=True,
                    axis_ref=lambda c, sx=sx: Vector((c.x - sx * 0.09, c.y, 0.0)))

    # 3. Arms (rings in YZ plane at x_rel stations)
    xrs = []
    for a, b, n in [(0.118, 0.44, 14), (0.44, 0.50, 6), (0.50, 0.70, 12), (0.70, 0.80, 10)]:
        for i in range(n):
            xrs.append(a + (b - a) * (i / n))
    xrs.append(0.800)
    for sx in (1.0, -1.0):
        awf = arm_skin_wf(sx)
        a_rings = []
        nArm = 28
        for xr in xrs:
            a_rings.append([arm_point(sx, xr, 2 * math.pi * j / nArm) for j in range(nArm)])
        mb.add_loft(a_rings, weight_fn=awf, cap_start=True, cap_end=True,
                    axis_ref=lambda c, sx=sx: Vector((0.0, c.y, c.z - 1.320)))

        # 4. Five fingers per hand
        for fname, yb, x0, x1, z0, r0, r1 in FINGER_SPECS:
            # curved finger centerline (slight natural downward tip droop)
            pts = []
            nSeg = 8
            for i in range(nSeg):
                t = i / (nSeg - 1)
                xx = x0 + (x1 - x0) * t
                yy = yb + (-0.008 * t if fname == 'thumb_01' else -0.0015 * t)
                zz = z0 - (0.006 * t * t if fname == 'thumb_01' else 0.003 * t * t)
                pts.append((sx * xx, yy, zz))
            f_rings = []
            for i, p in enumerate(pts):
                t = i / (nSeg - 1)
                r = r0 * (1 - t) + r1 * t
                ring = []
                for j in range(12):
                    ang = 2 * math.pi * j / 12
                    ring.append(Vector((p[0], p[1] + r * math.cos(ang), p[2] + r * 0.88 * math.sin(ang))))
                f_rings.append(ring)
            fb = f'{fname}_{"L" if sx > 0 else "R"}'
            hb = f'hand_{"L" if sx > 0 else "R"}'

            def fwf(co, fb=fb, hb=hb, x0=x0, sx=sx):
                w = smoothstep(sx * x0 - 0.004, sx * x0 + 0.010, sx * co.x)
                return {fb: w, hb: 1.0 - w}

            mb.add_loft(f_rings, weight_fn=fwf, cap_start=False, cap_end=True,
                        axis_ref=lambda c, cx=sx * x0, cy=yb, cz=z0: Vector((0, c.y - cy, c.z - cz)))
            tip_c = Vector(pts[-1])
            mb.add_sphere(tip_c, r1 * 0.98, weight_fn=fwf, scale=(1.05, 1.0, 0.88), seg_u=12, seg_v=8)

    body = mb.to_object('BodySkin', mats['skin'], smooth=True)
    return body


# ---------------------------------------------------------------------------
# Rig pivot definitions (shared with hr_rig_anim)
# ---------------------------------------------------------------------------

def bone_table_blender():
    """Return dict bone_name -> (head_blender, tail_blender, ref_vec_blender, parent_name)."""
    def p(x, y_up, z_front):
        return Vector((x, -z_front, y_up))

    T = {}

    def add(name, h, t, R, parent):
        T[name] = (Vector(h), Vector(t), Vector(R), parent)

    add('hips', p(0, 0.895, 0), p(0, 0.960, 0), (1, 0, 0), None)
    add('spine_lower', p(0, 0.960, 0), p(0, 1.075, -0.010), (1, 0, 0), 'hips')
    add('spine_mid', p(0, 1.075, -0.010), p(0, 1.235, -0.012), (1, 0, 0), 'spine_lower')
    add('spine_upper', p(0, 1.235, -0.012), p(0, 1.355, -0.030), (1, 0, 0), 'spine_mid')
    add('neck', p(0, 1.355, -0.030), p(0, 1.505, -0.010), (1, 0, 0), 'spine_upper')
    add('head', p(0, 1.505, -0.010), p(0, 1.660, -0.015), (1, 0, 0), 'neck')
    # Eyes at exact eyeball centers from hr_face, Y along forward gaze (-Y_bl = +Z_gltf)
    ec_l = hf.eyeball_center_local(1.0) + HP
    ec_r = hf.eyeball_center_local(-1.0) + HP
    add('eye_L', ec_l, ec_l + Vector((0, -0.025, 0)), (1, 0, 0), 'head')
    add('eye_R', ec_r, ec_r + Vector((0, -0.025, 0)), (1, 0, 0), 'head')

    for sfx, sx in (('L', 1.0), ('R', -1.0)):
        add(f'shoulder_{sfx}', p(sx * 0.030, 1.345, -0.025), p(sx * 0.160, 1.320, 0.000), (0, -1, 0), 'spine_upper')
        add(f'upper_arm_{sfx}', p(sx * 0.160, 1.320, 0.000), p(sx * 0.468, 1.320, 0.000), (0, -1, 0), f'shoulder_{sfx}')
        add(f'forearm_{sfx}', p(sx * 0.468, 1.320, 0.000), p(sx * 0.713, 1.320, 0.000), (0, -1, 0), f'upper_arm_{sfx}')
        add(f'hand_{sfx}', p(sx * 0.713, 1.320, 0.000), p(sx * 0.800, 1.320, 0.005), (0, -1, 0), f'forearm_{sfx}')
        # Finger bones along rest finger centerlines
        for fname, yb, x0, x1, z0, _, _ in FINGER_SPECS:
            if fname == 'thumb_01':
                h = Vector((sx * x0, yb, z0))
                t = Vector((sx * (x1 - 0.006), yb - 0.008, z0 - 0.006))
                add(f'{fname}_{sfx}', h, t, (0, 0, 1), f'hand_{sfx}')
            else:
                h = Vector((sx * x0, yb, z0))
                t = Vector((sx * x1, yb - 0.0015, z0 - 0.003))
                add(f'{fname}_{sfx}', h, t, (0, -1, 0), f'hand_{sfx}')

        add(f'thigh_{sfx}', p(sx * 0.088, 0.865, 0.000), p(sx * 0.090, 0.440, 0.010), (-1, 0, 0), 'hips')
        add(f'shin_{sfx}', p(sx * 0.090, 0.440, 0.010), p(sx * 0.092, 0.088, -0.008), (-1, 0, 0), f'thigh_{sfx}')
        add(f'foot_{sfx}', p(sx * 0.092, 0.088, -0.008), p(sx * 0.092, 0.018, 0.120), (1, 0, 0), f'shin_{sfx}')

    # Secondary ribbon chains (4 links per long ribbon) along the ribbon curve
    for sfx, sx in (('L', 1.0), ('R', -1.0)):
        curve = ribbon_centerline(sx)
        idxs = [0, 10, 20, 29]
        for k in range(4):
            i0 = idxs[k]
            i1 = idxs[k + 1] if k < 3 else min(len(curve) - 1, idxs[k] + 10)
            h = curve[i0]
            t = curve[min(len(curve) - 1, i1)]
            parent = 'hips' if k == 0 else f'ribbon_{sfx}0{k}'
            add(f'ribbon_{sfx}0{k + 1}', h, t, (1, 0, 0), parent)

    # Star core floating bone (child of spine_upper), Y vertical for clean local spin
    sc_pos = Vector((-0.238, 0.018, 1.405))
    add('star_core', sc_pos, sc_pos + Vector((0, 0, 0.06)), (1, 0, 0), 'spine_upper')
    return T


# ---------------------------------------------------------------------------
# Outfit builders
# ---------------------------------------------------------------------------

def _add_star4_gem(mb, center, r, w_front=None, fixed_w=None, weight_fn=None):
    # Flat diamond-shaped four-point star stud with slight 3D ridge (10 tris/8 quads -> compact)
    c = Vector(center)
    nf = Vector(w_front or (0, -1, 0)).normalized()
    t1 = Vector((1, 0, 0)) if abs(nf.x) < 0.9 else Vector((0, 1, 0))
    u = (t1 - nf * t1.dot(nf)).normalized()
    v = nf.cross(u).normalized()
    pts2d = [(0, 1.0), (0.24, 0.24), (1.0, 0), (0.24, -0.24), (0, -1.0), (-0.24, -0.24), (-1.0, 0), (-0.24, 0.24)]
    verts = [c + nf * (r * 0.18)]
    for px, py in pts2d:
        verts.append(c + u * (px * r) + v * (py * r))
    faces = []
    for i in range(8):
        faces.append((0, 1 + i, 1 + (i + 1) % 8))
    mb.add_raw(verts, faces, weight_fn=weight_fn, fixed_w=fixed_w,
               orient_fn=lambda cc: nf)


def _add_curve_tube(mb, pts, radius, weight_fn=None, fixed_w=None, sides=8):
    # Simple parallel-transport tube along pts
    pts = [Vector(p) for p in pts]
    rings = []
    prev_n = None
    for i, p in enumerate(pts):
        if i == 0:
            t = (pts[1] - pts[0]).normalized()
        elif i == len(pts) - 1:
            t = (pts[-1] - pts[-2]).normalized()
        else:
            t = (pts[i + 1] - pts[i - 1]).normalized()
        if prev_n is None:
            ref = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
            n = (ref - t * ref.dot(t)).normalized()
        else:
            n = (prev_n - t * prev_n.dot(t))
            n = n.normalized() if n.length > 1e-6 else Vector((1, 0, 0))
        b = t.cross(n).normalized()
        prev_n = n
        r = radius[i] if isinstance(radius, (list, tuple)) else radius
        rings.append([p + n * (r * math.cos(2 * math.pi * j / sides)) + b * (r * math.sin(2 * math.pi * j / sides))
                      for j in range(sides)])
    mb.add_loft(rings, weight_fn=weight_fn, fixed_w=fixed_w, cap_start=True, cap_end=True)


def build_bodice(mats_b, mb_bod, mb_silver, mb_pearl, mb_satin):
    # Sweetheart bodice outer surface (single layer with doubleSided material? bodice texture material single side -> make thin closed shell!)
    nA = 84
    a_vals = [-math.pi + 2 * math.pi * j / nA for j in range(nA)]  # exclusive seam

    def z_top(a):
        u = abs(a)
        if u <= 0.46:
            return 1.246 + 0.030 * (math.sin(u / 0.46 * math.pi * 0.5) ** 0.75)
        if u <= 1.15:
            return 1.276 - 0.048 * smoothstep(0.46, 1.15, u)
        return 1.228 - 0.042 * smoothstep(1.15, 3.1416, u)

    # Build closed watertight shell between outer and inner surfaces via explicit loft rings: outer rings bottom->top, inner rings top->bottom
    shell_rings = []
    nT = 22
    for i in range(nT):
        t = i / (nT - 1)
        ring = []
        for a in a_vals:
            z = 1.012 + (z_top(a) - 1.012) * t
            # Boning vertical channel subtle relief
            bon = 0.0007 * (math.cos(a * 8) ** 8) * math.sin(math.pi * t)
            ring.append(torso_point(z, a, 0.0046 + bon))
        shell_rings.append(ring)
    for i in range(nT - 1, -1, -1):
        t = i / (nT - 1)
        ring = []
        for a in a_vals:
            z = 1.012 + (z_top(a) - 1.012) * t
            ring.append(torso_point(z, a, 0.0022))
        shell_rings.append(ring)
    # Close the ring stack by appending first ring at end (toroidal closed strip)
    shell_rings_closed = shell_rings + [shell_rings[0]]
    # Use MeshBuilder.add_loft with rings of nA points, then it closes start/end caps if requested -> instead build directly
    nR = len(shell_rings_closed)
    verts, faces, uvs = [], [], []
    for i, ring in enumerate(shell_rings_closed):
        for j in range(nA + 1):
            verts.append(ring[j % nA])
            # outer half v from 0..1, inner back
            seg = i / (nR - 1)
            uvs.append((j / nA * 2.0, min(1.0, seg * 2.0)))
    stride = nA + 1
    for i in range(nR - 1):
        for j in range(nA):
            a0 = i * stride + j
            faces.append((a0, a0 + 1, a0 + stride + 1, a0 + stride))
    mb_bod.add_raw(verts, faces, uvs, weight_fn=torso_wf,
                   orient_fn=lambda c: Vector((c.x, c.y - interp_cols(TORSO_PROFILE, min(1.4, max(0.9, c.z)))[2], 0)))

    # Neckline silver piping + pearls
    pipe_pts = [torso_point(z_top(a) + 0.001, a, 0.0072) for a in [-math.pi + 2 * math.pi * j / 120 for j in range(121)]]
    _add_curve_tube(mb_silver, pipe_pts, 0.0016, weight_fn=torso_wf, sides=8)

    # Pearl beads along sweetheart front arc
    nPearl = 46
    for k in range(nPearl + 1):
        a = -1.18 + 2.36 * (k / nPearl)
        p = torso_point(z_top(a) - 0.002, a, 0.0076)
        mb_pearl.add_sphere(p, 0.0024, weight_fn=torso_wf, seg_u=10, seg_v=6)

    # Princess seam silver threads + constellation beads on front cups
    for a_seam in (-0.46, 0.46, -0.92, 0.92):
        pts = [torso_point(1.018 + (z_top(a_seam) - 1.024 - 1.018) * (i / 20), a_seam, 0.0064) for i in range(21)]
        _add_curve_tube(mb_silver, pts, 0.00075, weight_fn=torso_wf, sides=6)

    # Star constellation lines & pearl nodes on front of bodice (mirroring master ref celestial embroidery)
    left_nodes = [(-0.78, 1.095), (-0.52, 1.165), (-0.22, 1.130), (-0.44, 1.225), (-0.80, 1.215)]
    for side_sign in (1.0, -1.0):
        pts3 = []
        for a_ang, zz in left_nodes:
            aa = side_sign * a_ang
            zz_safe = min(zz, z_top(aa) - 0.014)
            pts3.append(torso_point(zz_safe, aa, 0.0068))
        for i in range(len(pts3)):
            _add_curve_tube(mb_silver, [pts3[i], pts3[(i + 1) % len(pts3)]], 0.00065, weight_fn=torso_wf, sides=6)
        for p in pts3:
            mb_pearl.add_sphere(p + Vector((0, -0.0008, 0)), 0.0028, weight_fn=torso_wf, seg_u=10, seg_v=6)
        # 3D star stud on each cup
        sp = torso_point(1.205, side_sign * 0.44, 0.0082)
        _add_star4_gem(mb_silver, sp, 0.0075, w_front=(0, -1, 0), weight_fn=torso_wf)
        mb_pearl.add_sphere(sp + Vector((0, -0.0012, 0)), 0.0016, weight_fn=torso_wf, seg_u=8, seg_v=6)

    # Waist cinch satin belt (closed torus shell band around waist z 1.012..1.062)
    nB = 64
    outer = [[torso_point(z, 2 * math.pi * j / nB, 0.0075) for j in range(nB)] for z in (1.012, 1.020, 1.048, 1.062)]
    inner = [[torso_point(z, 2 * math.pi * j / nB, 0.0032) for j in range(nB)] for z in (1.062, 1.048, 1.020, 1.012)]
    band_rings = outer + inner
    band_rings.append(band_rings[0])
    # Build directly without duplicate wrap cap
    bv, bf, buv = [], [], []
    nrb = len(band_rings)
    for i, r in enumerate(band_rings):
        for j in range(nB + 1):
            bv.append(r[j % nB])
            buv.append((j / nB, i / (nrb - 1)))
    for i in range(nrb - 1):
        for j in range(nB):
            a0 = i * (nB + 1) + j
            bf.append((a0, a0 + 1, a0 + nB + 2, a0 + nB + 1))
    mb_satin.add_raw(bv, bf, buv, weight_fn=torso_wf,
                     orient_fn=lambda c: Vector((c.x, c.y, 0.0)))

    # Front tiny silver star buckle on belt
    buckle_c = torso_point(1.037, 0.0, 0.0092)
    _add_star4_gem(mb_silver, buckle_c, 0.011, w_front=(0, -1, 0), weight_fn=torso_wf)
    mb_crystal_center = torso_point(1.037, 0.0, 0.0102)
    mb_pearl.add_sphere(mb_crystal_center, 0.0032, weight_fn=torso_wf, seg_u=10, seg_v=6)

    # Back cross silver straps over low scoop back (smooth ellipse-exact paths, zero wobble)
    def back_surf(x, z, off=0.008):
        rx, ry, yc = torso_radii_yc(z)
        u = min(0.92, abs(x) / max(1e-4, rx))
        yy = yc + ry * math.sqrt(max(0.05, 1.0 - u * u))
        return Vector((x, yy + off, z))

    for sgn in (-1.0, 1.0):
        ctrl = [
            back_surf(-sgn * 0.066, 1.330, 0.008),
            back_surf(-sgn * 0.036, 1.272, 0.009 + (0.0012 if sgn > 0 else 0.0)),
            back_surf(0.0, 1.232, 0.010 + (0.0012 if sgn > 0 else 0.0)),
            back_surf(sgn * 0.040, 1.198, 0.009),
            back_surf(sgn * 0.072, 1.172, 0.007),
        ]
        smooth = _catmull(ctrl, 8)
        widths = [0.011] * len(smooth)
        _add_ribbon_strip(mb_silver, smooth, widths, normal_hint=(0, 1, 0), weight_fn=torso_wf, double_layer=True)

    # Neck-back bow at (0, back neck, 1.338)
    bow_center = torso_point(1.336, math.pi, 0.010)
    _add_bow(mb_satin, mb_silver, bow_center, size=0.026, facing=Vector((0, 1, 0)), weight_fn=torso_wf)


def _catmull(pts, per_seg=8):
    out = []
    n = len(pts)
    for i in range(n - 1):
        p0, p1 = pts[max(0, i - 1)], pts[i]
        p2, p3 = pts[i + 1], pts[min(n - 1, i + 2)]
        for k in range(per_seg):
            t = k / per_seg
            t2, t3 = t * t, t * t * t
            v = 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
            out.append(v)
    out.append(Vector(pts[-1]))
    return out


def _add_ribbon_strip(mb, pts, widths, normal_hint=(0, -1, 0), weight_fn=None, fixed_w=None, double_layer=True, thickness=0.0012):
    pts = [Vector(p) for p in pts]
    nh = Vector(normal_hint).normalized()
    # Local normals per point for strip orientation
    lefts, rights, norms = [], [], []
    for i, p in enumerate(pts):
        if i == 0:
            t = (pts[1] - pts[0]).normalized()
        elif i == len(pts) - 1:
            t = (pts[-1] - pts[-2]).normalized()
        else:
            t = (pts[i + 1] - pts[i - 1]).normalized()
        side = t.cross(nh)
        if side.length < 1e-5:
            side = Vector((1, 0, 0))
        side.normalize()
        nloc = side.cross(t).normalized()
        if nloc.dot(nh) < 0:
            nloc = -nloc
        w = widths[i] if isinstance(widths, (list, tuple)) else widths
        lefts.append(p - side * (w * 0.5))
        rights.append(p + side * (w * 0.5))
        norms.append(nloc)
    # Grid top: columns [left, mid, right]
    top = [[lefts[i], (lefts[i] + rights[i]) * 0.5, rights[i]] for i in range(len(pts))]
    if not double_layer:
        uvs = [[(j / 2.0, i / max(1, len(pts) - 1)) for j in range(3)] for i in range(len(pts))]
        mb.add_patch(top, uvs=uvs, weight_fn=weight_fn, fixed_w=fixed_w, normal_hint=lambda c: nh)
        return
    bot = [[lefts[i] - norms[i] * thickness, (lefts[i] + rights[i]) * 0.5 - norms[i] * thickness, rights[i] - norms[i] * thickness]
           for i in range(len(pts))]
    # Build closed ribbon slab manually (top + bottom + side edge quads)
    verts, faces, uvs = [], [], []
    nR = len(pts)
    for layer in (top, bot):
        for i, r in enumerate(layer):
            for j, p in enumerate(r):
                verts.append(p)
                uvs.append((j / 2.0, i / max(1, nR - 1)))
    stride = 3 * nR
    for i in range(nR - 1):
        for j in range(2):
            a = i * 3 + j
            faces.append((a, a + 1, a + 4, a + 3))
            b = stride + i * 3 + j
            faces.append((b + 3, b + 4, b + 1, b))
        # side edges left (j=0) and right (j=2)
        faces.append((i * 3, (i + 1) * 3, stride + (i + 1) * 3, stride + i * 3))
        faces.append((i * 3 + 2, stride + i * 3 + 2, stride + (i + 1) * 3 + 2, (i + 1) * 3 + 2))
    # end caps
    faces.append((0, stride, stride + 1, 1))
    faces.append((1, stride + 1, stride + 2, 2))
    e = (nR - 1) * 3
    faces.append((e, e + 1, stride + e + 1, stride + e))
    faces.append((e + 1, e + 2, stride + e + 2, stride + e + 1))
    mb.add_raw(verts, faces, uvs, weight_fn=weight_fn, fixed_w=fixed_w,
               orient_fn=lambda c: nh)


def _add_bow(mb_satin, mb_silver, center, size, facing, weight_fn=None, fixed_w=None):
    c = Vector(center)
    f = Vector(facing).normalized()
    up = Vector((0, 0, 1))
    side = up.cross(f).normalized()
    up = f.cross(side).normalized()
    # Two loops as pinched elliptical loops (closed ribbon rings flattened)
    for sgn in (-1.0, 1.0):
        pts = []
        for i in range(25):
            t = 2 * math.pi * i / 24
            # Loop extending outward from knot and returning
            rr = 0.5 - 0.5 * math.cos(t)
            px = sgn * size * 0.95 * (math.sin(t * 0.5) ** 0.85 if False else math.sin(t)) * 0.62
            # Use param ellipse loop pinched at t=0:
            xoff = sgn * size * 0.9 * math.sin(t * 0.5) ** 2 * 1.2
            zoff = size * 0.42 * math.sin(t)
            ypush = size * 0.22 * math.sin(t * 0.5)
            px = sgn * size * 1.15 * math.sin(t * 0.5) ** 1.4 * (1 if math.sin(t * 0.5) >= 0 else -1)
            # Simpler clean loop param t in [0, 2pi]:
            ang = t
            px = sgn * size * (0.55 * math.sin(ang) ** 2 * 2 * (1 if math.cos(ang) >= 0 else 1))
            # Explicit param loop:
            lx = sgn * size * (0.5 - 0.5 * math.cos(ang)) * 1.15
            lz = size * 0.42 * math.sin(ang) * (0.6 + 0.4 * math.sin(ang * 0.5) ** 2)
            ly = -size * 0.20 * math.sin(ang)
            pts.append(c + side * lx + up * lz + f * (0.002 + ly * 0.2))
        # Ribbon loop built as closed tube with elliptical wide cross-section
        loop_pts = pts[:24] + [pts[0]]
        # Use tube around loop path with flat ribbon profile
        _add_loop_ribbon(mb_satin, loop_pts, width=size * 0.44, normal_hint=f, weight_fn=weight_fn, fixed_w=fixed_w)
    # Two ribbon tails hanging slightly down-out
    for sgn in (-1.0, 1.0):
        ctrl = [
            c,
            c + side * (sgn * size * 0.35) - up * (size * 0.45) + f * 0.004,
            c + side * (sgn * size * 0.55) - up * (size * 1.05) + f * 0.006,
        ]
        tpts = _catmull(ctrl, 6)
        ws = [size * 0.26 * (1.0 - 0.35 * (i / (len(tpts) - 1))) for i in range(len(tpts))]
        _add_ribbon_strip(mb_satin, tpts, ws, normal_hint=f, weight_fn=weight_fn, fixed_w=fixed_w, double_layer=True, thickness=0.0009)
    # Knot center + silver star pin
    mb_satin.add_sphere(c + f * 0.0025, size * 0.145, weight_fn=weight_fn, fixed_w=fixed_w, scale=(1.15, 0.8, 0.9), seg_u=12, seg_v=8)


def _add_loop_ribbon(mb, loop_pts, width, normal_hint, weight_fn=None, fixed_w=None):
    # Flat ribbon following closed loop_pts (last == first not duplicated in grid? loop_pts closed -> drop last and wrap)
    pts = loop_pts[:-1] if (Vector(loop_pts[0]) - Vector(loop_pts[-1])).length < 1e-6 else loop_pts
    n = len(pts)
    nh = Vector(normal_hint).normalized()
    rows = []
    for i in range(n):
        p = Vector(pts[i])
        t = (Vector(pts[(i + 1) % n]) - Vector(pts[(i - 1) % n])).normalized()
        sdir = t.cross(nh)
        if sdir.length < 1e-6:
            sdir = Vector((0, 0, 1))
        sdir.normalize()
        rows.append([p - sdir * width * 0.5, p, p + sdir * width * 0.5])
    rows.append(rows[0])
    # Single-sided grid (double-sided material satin has use_backface_culling False)
    uvs = [[(j / 2.0, i / n) for j in range(3)] for i in range(len(rows))]
    mb.add_patch(rows, uvs=uvs, weight_fn=weight_fn, fixed_w=fixed_w, normal_hint=lambda c: nh)


# ---------------------------------------------------------------------------
# Tulle off-shoulder capelet + front crystal bow brooch + stars
# ---------------------------------------------------------------------------

def build_capelet(mats, mb_tulle, mb_silver, mb_crystal, mb_glow, mb_pearl, mb_satin=None, mb_wrap=None):
    def cape_wf(co):
        base = torso_wf(co)
        xr = abs(co.x)
        w_arm = smoothstep(0.115, 0.18, xr) * smoothstep(1.335, 1.28, co.z) * 0.6
        sfx = 'L' if co.x >= 0 else 'R'
        out = {k: v * (1 - w_arm) for k, v in base.items()}
        out[f'upper_arm_{sfx}'] = w_arm
        return out

    # Sheer star-tulle off-shoulder shawl covering upper chest/decolletage and draping over shoulders
    # Lies INSIDE proxy_bod boundary (frac 0.968 < 1) and ABOVE skin/bodice (skin <=0.89 proxy) -> zero hair & skin overlap by geometry!
    nA = 88
    nR = 14
    rings = []
    bot_ring_pts = []
    for i in range(nR):
        s_t = i / (nR - 1)
        ring = []
        for j in range(nA):
            a = -math.pi + 2 * math.pi * j / nA
            u = abs(a)
            # Top edge: front center 1.300 covering bare upper chest above sweetheart peak (1.276), rising to 1.345 on shoulders, 1.326 back
            z_top = 1.300 + 0.045 * (math.sin(min(1.0, u / 1.5) * math.pi * 0.5) ** 1.2) - 0.004 * smoothstep(2.0, math.pi, u)
            z_bot = z_top - (0.052 + 0.016 * math.exp(-((u - 1.5) / 0.5) ** 2))
            z = z_top * (1 - s_t) + z_bot * s_t
            p = proxy_surface_point(z, a, frac=0.968, is_neck=False)
            ring.append(p)
            if i == nR - 1:
                bot_ring_pts.append(proxy_surface_point(z, a, frac=0.972, is_neck=False))
        rings.append(ring)
    mb_tulle.add_loft(rings, weight_fn=cape_wf, u_range=(0, 3.0), v_range=(0, 1.0),
                      axis_ref=lambda c: Vector((c.x, c.y, 0.0)))

    # Fine silver trim cord along bottom edge of star-tulle shawl (delicate border, visible silhouette)
    bot_closed = bot_ring_pts + [bot_ring_pts[0]]
    _add_curve_tube(mb_silver, bot_closed, 0.0009, weight_fn=cape_wf, sides=6)

    # Delicate silver collarbone necklace with tiny star pendant (thin chain on skin, no thick collar pipe!)
    chain_pts = []
    for j in range(65):
        a = -0.95 + 1.90 * (j / 64)
        zc = 1.318 + 0.024 * ((abs(a) / 0.95) ** 1.6)
        # Chain sits just outside skin neck/chest surface and inside proxy boundary
        p_skin = torso_point(zc, a, 0.0032)
        p_lim = proxy_surface_point(zc, a, frac=0.965, is_neck=False)
        # Pick point closer to skin but still inside proxy: interpolate conservative
        px = p_skin.x * 0.55 + p_lim.x * 0.45
        py = p_skin.y * 0.55 + p_lim.y * 0.45
        chain_pts.append(Vector((px, py, zc)))
    _add_curve_tube(mb_silver, chain_pts, 0.00065, weight_fn=lambda co: torso_wf(co), sides=6)
    pend_c = chain_pts[len(chain_pts) // 2] + Vector((0, -0.0025, -0.004))
    _add_star4_gem(mb_crystal, pend_c, 0.0062, w_front=(0, -1, 0), weight_fn=lambda co: torso_wf(co))

    # Star sparkles on outer star-tulle shawl
    for k in range(34):
        a = -math.pi + 2 * math.pi * ((k * 0.6180339887) % 1.0)
        s_v = 0.25 + 0.70 * (((k * 0.3819660113) % 1.0))
        u = abs(a)
        z_top = 1.300 + 0.045 * (math.sin(min(1.0, u / 1.5) * math.pi * 0.5) ** 1.2) - 0.004 * smoothstep(2.0, math.pi, u)
        z_bot = z_top - (0.052 + 0.016 * math.exp(-((u - 1.5) / 0.5) ** 2))
        z = z_top * (1 - s_v) + z_bot * s_v
        p = proxy_surface_point(z, a, frac=0.975, is_neck=False)
        nf = Vector((math.sin(a), -math.cos(a), 0.12)).normalized()
        _add_star4_gem(mb_glow, p, 0.0036 + 0.0018 * ((k * 3) % 4) / 3.0, w_front=nf, weight_fn=cape_wf)

    # Pearl-white satin bow brooch with crystal diamond centerpiece at front of shawl (clean, bright, jewel-like)
    brooch_base = proxy_surface_point(1.292, 0.0, frac=0.96, is_neck=False) + Vector((0, -0.008, 0))
    _add_bow(mb_pearl, mb_silver, brooch_base, size=0.029, facing=Vector((0, -1, 0)), weight_fn=lambda co: torso_wf(co))
    gc = brooch_base + Vector((0, -0.0065, 0))
    gem_verts = []
    for zc, rr, n in ((0.005, 0.0045, 8), (0.0008, 0.0092, 8), (-0.005, 0.0010, 8)):
        for j in range(n):
            ang = 2 * math.pi * j / n
            gem_verts.append(gc + Vector((rr * math.cos(ang), -zc, rr * math.sin(ang))))
    gem_faces = []
    for j in range(8):
        gem_faces.append((j, (j + 1) % 8, 8 + (j + 1) % 8, 8 + j))
        gem_faces.append((8 + j, 8 + (j + 1) % 8, 16 + (j + 1) % 8, 16 + j))
    gem_faces.append(tuple(range(7, -1, -1)))
    mb_crystal.add_raw(gem_verts, gem_faces, weight_fn=lambda co: torso_wf(co), orient_fn=lambda c: (c - gc).normalized())


# ---------------------------------------------------------------------------
# Multi-layer petal skirt + water-drop tassels + back waist bow + star-mist ribbons
# ---------------------------------------------------------------------------

def _skirt_weight_fn(co, ref_drop):
    t = max(0.0, min(1.0, (1.05 - co.z) / max(0.15, ref_drop)))
    leg_mix = smoothstep(0.05, 0.90, t)
    front_factor = smoothstep(0.12, -0.10, co.y)
    eff_leg = leg_mix * (0.18 + 0.82 * front_factor) * 0.62  # max ~0.62 thigh influence -> skirt drapes softly instead of snapping flat
    wL = smoothstep(-0.065, 0.085, co.x)
    wR = 1.0 - wL
    return {'hips': 1.0 - eff_leg, 'thigh_L': eff_leg * wL, 'thigh_R': eff_leg * wR}


def skirt_bell_point(s_b, a, offset=0.0, drop=0.405, z_waist=1.048, flare_amt=0.122):
    z = z_waist - drop * s_b
    rx = 0.122 + flare_amt * (s_b ** 1.28)
    ry = 0.090 + (flare_amt * 0.86) * (s_b ** 1.28)
    pleat = (0.0016 + 0.0125 * (s_b ** 1.15)) * math.cos(22 * a)
    r_x = rx + pleat + offset
    r_y = ry + pleat * 0.9 + offset
    return Vector((r_x * math.sin(a), -0.003 - r_y * math.cos(a), z))


def _bell_petal(a_k, da_half, drop, offset, phase, z_waist=1.048, flare_amt=0.122):
    # Rounded flower petal lying on common fluted bell -> hugs skirt, soft scalloped bottom & rounded petal tip
    nS = 16
    nU = 11
    rows = []
    for i in range(nS):
        s = 0.975 * i / (nS - 1)
        # Wide overlapping root -> generous belly -> rounded taper near tip
        half_w = da_half * (math.sin(math.pi * (0.20 + 0.78 * s)) ** 0.62)
        row = []
        for j in range(nU):
            u = -1.0 + 2.0 * j / (nU - 1)
            a = a_k + u * half_w
            # Soft rounded scallop bottom (center drops full length, edges rise in smooth curve)
            s_eff = s * (1.0 - 0.18 * (u * u) * (s ** 2))
            # Map petal length s into bell parameter relative to reference bell drop so petals hug exact bell surface
            s_b = (s_eff * drop) / 0.405
            p = skirt_bell_point(s_b, a, offset=offset, drop=0.405, z_waist=z_waist, flare_amt=flare_amt)
            row.append(p)
        rows.append(row)
    # Rounded tip apex vertex
    a_tip = a_k
    s_b_tip = drop / 0.405
    tip = skirt_bell_point(s_b_tip, a_tip, offset=offset, drop=0.405, z_waist=z_waist, flare_amt=flare_amt)
    return rows, tip


def _add_bell_petal(mb, rows, tip, weight_fn, tex_uv=True, phase=0.0):
    nS = len(rows)
    nU = len(rows[0])
    verts = [p for r in rows for p in r]
    uvs = []
    for i in range(nS):
        s = i / (nS - 1)
        for j in range(nU):
            if tex_uv:
                u = j / (nU - 1)
                # Waist -> v=0.98 (pale top of skirt_pleat), tip -> v=0.02 (silver double trim border!)
                v = 0.98 - 0.96 * s
                uvs.append(((u * 0.32 + phase * 0.071) % 0.98, v))
            else:
                uvs.append((j / (nU - 1), s))
    tip_idx = len(verts)
    verts.append(tip)
    uvs.append((0.5, 0.02) if tex_uv else (0.5, 1.0))
    faces = []
    for i in range(nS - 1):
        for j in range(nU - 1):
            a = i * nU + j
            faces.append((a, a + 1, a + nU + 1, a + nU))
    last_off = (nS - 1) * nU
    for j in range(nU - 1):
        faces.append((last_off + j, last_off + j + 1, tip_idx))
    mb.add_raw(verts, faces, uvs, weight_fn=weight_fn,
               orient_fn=lambda c: Vector((c.x, c.y, 0.05)))


def build_skirt_and_ribbons(mats, mb_skirt_tex, mb_satin, mb_tulle, mb_pearl, mb_crystal, mb_silver, mb_ribbon_mist, mb_glow):
    # 1. Continuous inner fluted satin bell (opaque rich lilac so folds read softly; also prevents see-through)
    nI = 132
    in_rings = []
    nIR = 28
    for i in range(nIR):
        s_b = i / (nIR - 1)
        # Inner bell slightly longer & wider flare for graceful A-line hem below petals
        ring = []
        for j in range(nI):
            a = 2 * math.pi * j / nI
            ring.append(skirt_bell_point(s_b, a, offset=0.003, drop=0.372, z_waist=1.044, flare_amt=0.132))
        in_rings.append(ring)
    mb_satin.add_loft(in_rings, weight_fn=lambda co: _skirt_weight_fn(co, 0.372), u_range=(0, 1.0), v_range=(0, 1.0),
                      axis_ref=lambda c: Vector((c.x, c.y, 0.02)))

    # 2. Middle rounded petal tier in solid lilac satin (12 wide overlapping petals on bell, offset +0.011)
    nMid = 12
    for k in range(nMid):
        a_k = -math.pi + 2 * math.pi * (k + 0.5) / nMid
        drop = 0.382 + (0.010 if k % 2 == 0 else -0.006)
        rows, tip = _bell_petal(a_k, (math.pi / nMid) * 1.58, drop, 0.0078, k * 0.6, z_waist=1.048, flare_amt=0.124)
        _add_bell_petal(mb_satin, rows, tip, lambda co: _skirt_weight_fn(co, drop), tex_uv=False, phase=k)

    # 3. Outer star-textured rounded petal tier (14 wide overlapping petals on bell, offset +0.021 with shingle spacing)
    nOut = 14
    for k in range(nOut):
        a_k = -math.pi + 2 * math.pi * k / nOut
        drop = 0.400 + (0.014 if k % 2 == 0 else -0.010)
        rows, tip = _bell_petal(a_k, (math.pi / nOut) * 1.62, drop, 0.0122 + 0.0004 * (k % 3), k * 1.0, z_waist=1.050, flare_amt=0.118)
        _add_bell_petal(mb_skirt_tex, rows, tip, lambda co: _skirt_weight_fn(co, drop), tex_uv=True, phase=k)

        # Water-drop tassel hanging directly below each outer petal tip
        wf_tip = _skirt_weight_fn(tip, drop)
        t_top = tip + Vector((0, 0, -0.002))
        for b in range(2):
            bc = t_top + Vector((0, 0, -0.0055 * (b + 1)))
            mb_silver.add_sphere(bc, 0.0015, fixed_w=wf_tip, seg_u=8, seg_v=5)
        drop_c = t_top + Vector((0, 0, -0.017))
        mb_pearl.add_sphere(drop_c, 0.0040, fixed_w=wf_tip, scale=(0.90, 0.90, 1.30), seg_u=12, seg_v=8)
        dir_out = Vector((tip.x, tip.y + 0.003, 0)).normalized()
        _add_star4_gem(mb_silver, drop_c + dir_out * 0.0038, 0.0032, w_front=dir_out, fixed_w=wf_tip)

    # 4. Waistband satin belt covering bodice hem & petal roots cleanly
    nW = 80
    w_rings = []
    for i in range(6):
        t = i / 5
        z = 1.008 + 0.052 * t
        off = 0.0145 if 0 < i < 5 else 0.0115
        w_rings.append([torso_point(z, 2 * math.pi * j / nW, off) for j in range(nW)])
    mb_satin.add_loft(w_rings, weight_fn=torso_wf, cap_start=False, cap_end=False,
                      axis_ref=lambda c: Vector((c.x, c.y, 0)))
    for zc in (1.012, 1.056):
        pts = [torso_point(zc, 2 * math.pi * j / 80, 0.0150) for j in range(81)]
        _add_curve_tube(mb_silver, pts, 0.0013, weight_fn=torso_wf, sides=8)

    # 5. Grand back waist bow placed on outer surface of back waistband/skirt top + tails lying along outer bell
    bow_c = skirt_bell_point(0.02, math.pi, offset=0.026, drop=0.405, z_waist=1.048, flare_amt=0.12) + Vector((0, 0.012, 0.0))
    bw_w = lambda co: {'hips': 1.0}
    _add_bow(mb_satin, mb_silver, bow_c, size=0.052, facing=Vector((0, 1, 0)), weight_fn=bw_w)
    # Star crystal center on back bow
    mb_pearl.add_sphere(bow_c + Vector((0, 0.010, 0)), 0.008, fixed_w=bw_w, seg_u=12, seg_v=8)
    for sgn in (-1.0, 1.0):
        pts = []
        for i in range(18):
            s_t = i / 17
            s_b = 0.03 + 0.38 * s_t
            p = skirt_bell_point(s_b, math.pi + sgn * (0.10 + 0.06 * s_t), offset=0.034 - 0.010 * s_t, drop=0.405, z_waist=1.048, flare_amt=0.125)
            pts.append(p)
        ws = [0.026 * (1.0 - 0.30 * (i / (len(pts) - 1))) for i in range(len(pts))]
        _add_ribbon_strip(mb_satin, pts, ws, normal_hint=(0, 1, 0), weight_fn=bw_w, double_layer=True, thickness=0.0012)

    # 6. Two long ankle-length star-mist ribbons (keep outside skirt envelope)
    for sx in (1.0, -1.0):
        sfx = 'L' if sx > 0 else 'R'
        curve = ribbon_centerline(sx)
        rows_top = []
        rows_uv = []
        nC = len(curve)
        from mathutils import Matrix as _Mtx
        for i, p in enumerate(curve):
            s = i / (nC - 1)
            w = 0.056 * (1.0 - 0.32 * s) + 0.010
            tang = (curve[min(nC - 1, i + 1)] - curve[max(0, i - 1)]).normalized()
            rad = Vector((p.x, p.y - 0.002, 0)).normalized()
            side0 = tang.cross(rad).normalized()
            twist_ang = 1.4 * s + sx * 0.25
            side_dir = (_Mtx.Rotation(twist_ang, 3, tang) @ side0).normalized()
            n_loc = tang.cross(side_dir).normalized()
            rows_top.append([p - side_dir * w * 0.5, p + n_loc * 0.0022, p + side_dir * w * 0.5])
            v_bl = 1.0 - (s * 0.985 + 0.01)
            rows_uv.append([(0.0, v_bl), (0.5, v_bl), (1.0, v_bl)])

        def rwf(co, curve=curve, sfx=sfx):
            best_i = min(range(len(curve)), key=lambda ii: (curve[ii] - co).length_squared)
            # Monotonic smooth partition across ribbon_01..04 along curve [0..N-1] (never falls back to tip bone near waist)
            p = (float(best_i) / max(1.0, float(len(curve) - 1))) * 3.0
            arr = [0.0, 0.0, 0.0, 0.0]
            if p >= 3.0:
                arr[3] = 1.0
            else:
                k = int(math.floor(p))
                f = smoothstep(0.0, 1.0, p - k)
                arr[k] = 1.0 - f
                arr[k + 1] = f
            return {f'ribbon_{sfx}0{i + 1}': float(arr[i]) for i in range(4) if arr[i] > 1e-6}

        mb_ribbon_mist.add_patch(rows_top, uvs=rows_uv, weight_fn=rwf, normal_hint=lambda c: Vector((c.x, c.y, 0)))

        for kstar in range(7):
            idx = 3 + kstar * 4
            p = curve[idx]
            n_out = Vector((p.x, p.y, 0)).normalized()
            _add_star4_gem(mb_glow, p + n_out * 0.003, 0.0052, w_front=n_out, weight_fn=lambda co, rwf=rwf: rwf(co))


def ribbon_centerline(sx):
    # Gravity drape along outer petal skirt down to skirt hem (z~0.65), then straight vertical fall below skirt to ankle height (no inward hook!)
    pts = []
    n = 40
    z_hem_eff = 0.655
    for i in range(n):
        s = i / (n - 1)
        z = 1.035 - (1.035 - 0.135) * s
        z_eff = max(z, z_hem_eff)
        s_b = max(0.0, min(1.0, (1.050 - z_eff) / 0.405))
        phi = sx * (2.32 - 0.22 * s)  # back-side meridian (~133 deg -> ~120 deg), gentle flow
        p_sk = skirt_bell_point(s_b, phi, offset=0.021, drop=0.405, z_waist=1.048, flare_amt=0.122)
        # For z below skirt hem, skirt_bell_point at z_eff gives constant hem radius -> straight vertical drop!
        # Override z coordinate to actual falling z (point moves straight down below hem):
        x = p_sk.x + sx * 0.006 * math.sin(2 * math.pi * s)
        y = p_sk.y - 0.002
        pts.append(Vector((x, y, z)))
    return pts


# ---------------------------------------------------------------------------
# Stockings & silver cross-strap low-heel shoes
# ---------------------------------------------------------------------------

def build_stockings_and_shoes(mats, mb_stock, mb_silver, mb_satin, mb_pearl, mb_shoe=None, mb_sole=None):
    mb_shoe_use = mb_shoe if mb_shoe is not None else mb_silver
    mb_sole_use = mb_sole if mb_sole is not None else mb_satin
    for sx in (1.0, -1.0):
        lwf = leg_skin_wf(sx)
        # Knee-high lace stocking z from 0.068 (inside shoe) to 0.415 below knee
        zs = []
        for i in range(22):
            zs.append(0.068 + (0.415 - 0.068) * i / 21)
        s_rings = []
        for z in zs:
            s_rings.append([leg_point(sx, z, 2 * math.pi * j / 36, offset=0.0026) for j in range(36)])
        mb_stock.add_loft(s_rings, weight_fn=lwf, cap_start=False, cap_end=False,
                          axis_ref=lambda c, sx=sx: Vector((c.x - sx * 0.09, c.y, 0)))

        # Scalloped lace top band at z=0.518..0.532 (slightly thicker pearl-satin band)
        lace_rings = []
        for z in (0.405, 0.410, 0.415, 0.419):
            ring = []
            for j in range(72):
                a = 2 * math.pi * j / 72
                bump = 0.0011 * abs(math.sin(24 * a))
                ring.append(leg_point(sx, z, a, offset=0.0028 + bump))
            lace_rings.append(ring)
        mb_satin.add_loft(lace_rings, weight_fn=lwf, axis_ref=lambda c, sx=sx: Vector((c.x - sx * 0.09, c.y, 0)))

        # Tiny garter bow on outer side of stocking top (outer side is x = sx*(leg_r + off))
        top_z = 0.412
        bow_side_c = leg_point(sx, top_z, math.pi * 0.5 * sx, offset=0.0045)
        # Note a for +X outer is sin(a)=1 -> a=+pi/2 for L(sx=+1), a=-pi/2 for R(sx=-1) = math.pi*0.5*sx ✓
        _add_bow(mb_satin, mb_silver, bow_side_c, size=0.012, facing=Vector((sx, 0, 0)), weight_fn=lwf)

        # Shoe: foot bone frame head (sx*0.092, +0.008, 0.088)
        fxf = {'foot_L': 1.0} if sx > 0 else {'foot_R': 1.0}
        # Build shoe upper as longitudinal loft along y stations from heel back +0.062 to toe front -0.182
        # Cross-section is superellipse around sole bottom z_sole(y) up to upper height h_top(y)
        y_stations = []
        for i in range(28):
            y_stations.append(0.062 + (-0.182 - 0.062) * i / 27)
        cx_f = sx * 0.092
        # Half width profile along shoe length
        def shoe_half_w(y):
            # Heel narrow (0.029) -> ball widest (0.040 at y=-0.115) -> rounded almond toe tip tapering cleanly
            if y > -0.04:
                t = (0.062 - y) / 0.102
                base = 0.031 + 0.011 * smoothstep(0.0, 1.0, t)
            else:
                t = (-0.04 - y) / 0.142
                base = 0.040 - 0.007 * (t ** 2.0)
            if y < -0.140:
                u = min(1.0, max(0.0, (-0.140 - y) / 0.042))
                return max(0.0025, base * math.sqrt(max(0.0, 1.0 - u * u)))
            return base

        def shoe_top_z(y):
            # Low-cut ballet/pump topline BELOW ankle strap so ankle skin & cross straps are visible above shoe line
            if y >= -0.012:
                t = (0.062 - y) / 0.074
                return 0.088 - 0.012 * math.sin(math.pi * min(1.0, max(0.0, t)))
            t = (-0.012 - y) / 0.170
            return 0.076 - 0.046 * (smoothstep(0.0, 1.0, t) ** 0.85)

        def shoe_sole_z(y):
            # Forefoot pad flat at z=0.001, gentle arch rise toward heel breast (heel block separate bottom at z=0)
            if y >= -0.055:
                t = (y - (-0.055)) / (0.035 + 0.055)
                return 0.001 + 0.010 * math.sin(math.pi * min(1.0, t)) + 0.018 * smoothstep(-0.01, 0.05, y)
            return 0.001

        nU = 24
        # Build closed shoe upper surface as parametric ring (bottom sole perimeter -> side -> topline collar -> vamp?)
        # Cleaner: build shoe body as cross-section closed loop in XZ for each y station:
        # outer loop = rounded arch from left bottom (-w, z_sole) over top (+w) back to (+w, z_sole) plus bottom chord closing -> use superellipse dome cross-section!
        u_rings = []
        for y in y_stations:
            w = shoe_half_w(y)
            zb = shoe_sole_z(y)
            zt = shoe_top_z(y)
            h = max(0.006, zt - zb)
            ring = []
            # Closed cross-section around perimeter: parameter phi in [0, 2pi)
            # x = w*sign(sin)*|sin|^0.8, z = zb + h*0.5*(1 - cos)*... use half-superellipse for top + flat bottom:
            for j in range(nU):
                phi = 2 * math.pi * j / nU
                # phi=0 bottom center? Let's map phi in [0, pi] across top from -x to +x and phi in [pi, 2pi] flat bottom:
                if phi <= math.pi:
                    s = phi / math.pi  # 0..1 from -w side to +w side
                    ang = math.pi - s * math.pi  # pi -> 0
                    xx = -w * math.cos(s * math.pi)  # -w -> +w
                    zz = zb + h * (math.sin(s * math.pi) ** 0.72)
                else:
                    s = (phi - math.pi) / math.pi
                    xx = w * (1 - 2 * s)
                    zz = zb
                ring.append(Vector((cx_f + xx, y, zz)))
            u_rings.append(ring)
        mb_shoe_use.add_loft(u_rings, fixed_w=fxf, cap_start=True, cap_end=True,
                           axis_ref=lambda c, yv=0.0: Vector((c.x - cx_f, 0.0, c.z - 0.03)))

        # Separate satin/sole bottom insert for neat sole color (thin slab just below shoe bottom, z down to 0.000)
        sole_rings = []
        for y in y_stations:
            w = shoe_half_w(y) * 0.96
            zb = shoe_sole_z(y)
            z_low = 0.000 if (y <= -0.055 or y >= 0.030) else zb - 0.002
            ring = [
                Vector((cx_f - w, y, zb - 0.0005)),
                Vector((cx_f, y, zb - 0.0005)),
                Vector((cx_f + w, y, zb - 0.0005)),
                Vector((cx_f + w, y, z_low)),
                Vector((cx_f, y, z_low)),
                Vector((cx_f - w, y, z_low)),
            ]
            sole_rings.append(ring)
        # Closed perimeter per station for sole loft
        sole_rings_c = []
        for r in sole_rings:
            # ring order around cross-section: use 8 points around rectangle perimeter
            xl, xr = r[0].x, r[2].x
            y = r[0].y
            zt, zl = r[0].z, r[3].z
            sole_rings_c.append([
                Vector((xl, y, zt)), Vector((cx_f, y, zt)), Vector((xr, y, zt)), Vector((xr, y, (zt + zl) * 0.5)),
                Vector((xr, y, zl)), Vector((cx_f, y, zl)), Vector((xl, y, zl)), Vector((xl, y, (zt + zl) * 0.5)),
            ])
        mb_sole_use.add_loft(sole_rings_c, fixed_w=fxf, cap_start=True, cap_end=True,
                          axis_ref=lambda c: Vector((c.x - cx_f, 0, c.z - 0.008)))

        # Low block heel under heel breast (y in [0.022, 0.060], z from 0 to shoe_sole_z)
        heel_rings = []
        for z in (0.0, 0.004, 0.014, 0.028):
            ring = []
            for j in range(24):
                a = 2 * math.pi * j / 24
                # Rounded heel block footprint
                ring.append(Vector((cx_f + 0.025 * math.sin(a), 0.042 + 0.020 * (-math.cos(a)), z)))
            heel_rings.append(ring)
        mb_shoe_use.add_loft(heel_rings, fixed_w=fxf, cap_start=True, cap_end=True,
                           axis_ref=lambda c: Vector((c.x - cx_f, c.y - 0.042, 0)))

        # Crisscross silver ankle straps + ankle strap band + outer star buckle
        # Band around ankle above shoe collar
        band_rings = []
        for i in range(5):
            t = i / 4
            ring = []
            for j in range(36):
                a = 2 * math.pi * j / 36
                zz = 0.096 + 0.006 * (t - 0.5) + 0.002 * math.cos(a)
                ring.append(Vector((cx_f + 0.0265 * math.sin(a), 0.006 - 0.0275 * math.cos(a), zz)))
            band_rings.append(ring)
        mb_satin.add_loft(band_rings, fixed_w=fxf, axis_ref=lambda c: Vector((c.x - cx_f, c.y - 0.006, 0)))

        # Two crossing straps wrapping ankle above low shoe topline and crossing onto vamp
        for sgn in (1.0, -1.0):
            pts = []
            nP = 18
            for i in range(nP):
                t = i / (nP - 1)
                xx = cx_f + sgn * (0.0245 * (1 - t) - 0.019 * t)
                yy = 0.008 - 0.064 * t
                zz = 0.098 - 0.034 * math.sin(t * math.pi * 0.5)
                zz = max(zz, shoe_top_z(yy) + 0.0025)
                pts.append(Vector((xx, yy, zz)))
            sp = _catmull(pts[::2], 4)
            ws = [0.0072] * len(sp)
            _add_ribbon_strip(mb_silver, sp, ws, normal_hint=(0, -0.5, 0.8), fixed_w=fxf, double_layer=True, thickness=0.001)

        # Star buckle on outer ankle side
        buckle_p = Vector((cx_f + sx * 0.0275, 0.004, 0.097))
        _add_star4_gem(mb_silver, buckle_p, 0.0068, w_front=(sx, 0, 0), fixed_w=fxf)
        mb_pearl.add_sphere(buckle_p + Vector((sx * 0.0015, 0, 0)), 0.0018, fixed_w=fxf, seg_u=8, seg_v=6)


# ---------------------------------------------------------------------------
# Snowflake hair ornaments + pearl chains (skin 100% to head bone so zero drift)
# ---------------------------------------------------------------------------

def _snowflake_geo(center, normal, up_hint, radius, spike_ratio=1.0):
    """Return (verts, faces) for a detailed 6-point snowflake crystal with barbs and inner hex ring."""
    c = Vector(center)
    n = Vector(normal).normalized()
    up = Vector(up_hint)
    u = (up - n * up.dot(n)).normalized()
    v = n.cross(u).normalized()
    verts = []
    faces = []
    thick = radius * 0.085

    def prism(p0, p1, w0, w1, depth=thick):
        # 4-sided flat diamond cross-section perpendicular to segment
        d = (Vector(p1) - Vector(p0)).normalized()
        side = d.cross(n)
        if side.length < 1e-7:
            side = u.copy()
        side.normalize()
        base = len(verts)
        for p, w in ((Vector(p0), w0), (Vector(p1), w1)):
            verts.extend([
                p + side * w,
                p + n * (depth * 0.5),
                p - side * w,
                p - n * (depth * 0.5),
            ])
        faces.extend([
            (base + 0, base + 1, base + 5, base + 4),
            (base + 1, base + 2, base + 6, base + 5),
            (base + 2, base + 3, base + 7, base + 6),
            (base + 3, base + 0, base + 4, base + 7),
            (base + 4, base + 5, base + 6, base + 7),
        ])

    # Central hexagonal plate
    hex_v = []
    for j in range(6):
        ang = j * math.pi / 3
        dvec = u * math.cos(ang) + v * math.sin(ang)
        hex_v.append(c + dvec * (radius * 0.20) + n * (thick * 0.3))
        hex_v.append(c + dvec * (radius * 0.20) - n * (thick * 0.3))
    base_hex = len(verts)
    verts.extend(hex_v)
    verts.append(c + n * thick)
    top_c = len(verts) - 1
    for j in range(6):
        a0 = base_hex + 2 * j
        a1 = base_hex + 2 * ((j + 1) % 6)
        faces.append((a0, a1, top_c))
        faces.append((a0 + 1, top_c, a1 + 1))

    # Six main branches with V barbs and pointed crystal tips
    for k in range(6):
        ang = k * math.pi / 3 + math.pi / 6
        d = u * math.cos(ang) + v * math.sin(ang)
        p_root = c + d * (radius * 0.12)
        p_mid = c + d * (radius * 0.62 * spike_ratio)
        p_tip = c + d * (radius * spike_ratio)
        prism(p_root, p_mid, radius * 0.068, radius * 0.048)
        prism(p_mid, p_tip, radius * 0.048, radius * 0.006)
        # V side barbs at 45 deg
        for b_ang in (0.72, -0.72):
            ca, sa = math.cos(b_ang), math.sin(b_ang)
            d2 = u * (math.cos(ang) * ca - math.sin(ang) * sa) + v * (math.sin(ang) * ca + math.cos(ang) * sa)
            b_root = c + d * (radius * 0.46 * spike_ratio)
            b_tip = b_root + d2 * (radius * 0.30 * spike_ratio)
            prism(b_root, b_tip, radius * 0.040, radius * 0.005)
        # Smaller outer barbs
        for b_ang in (0.85, -0.85):
            ca, sa = math.cos(b_ang), math.sin(b_ang)
            d2 = u * (math.cos(ang) * ca - math.sin(ang) * sa) + v * (math.sin(ang) * ca + math.cos(ang) * sa)
            b_root = c + d * (radius * 0.70 * spike_ratio)
            b_tip = b_root + d2 * (radius * 0.19 * spike_ratio)
            prism(b_root, b_tip, radius * 0.030, radius * 0.004)
    return verts, faces


def build_hair_ornaments(mats, mb_crystal, mb_silver, mb_pearl, hair_obj, body_obj=None):
    from mathutils.bvhtree import BVHTree
    _start_counts = (len(mb_crystal.verts), len(mb_silver.verts), len(mb_pearl.verts))
    # Build BVH of HeroineHair to place ornaments ON the hair outer surface (ray-cast from outside toward head center)
    hv = [v.co.copy() for v in hair_obj.data.vertices]
    hf_list = [tuple(p.vertices) for p in hair_obj.data.polygons]
    bvh = BVHTree.FromPolygons(hv, hf_list)

    hw = {'head': 1.0}

    def ray_hair(origin, target):
        o = Vector(origin)
        t = Vector(target)
        d = (t - o).normalized()
        loc, norm, idx, dist = bvh.ray_cast(o, d)
        return loc, (norm if norm is not None else -d)

    def place_flake(surface_hint_dir, z_w, radius, spin_deg=0.0, barb_scale=1.0, face_dir=None):
        # Ray from far outside horizontally inward at height z_w
        dh = Vector((surface_hint_dir[0], surface_hint_dir[1], 0.0)).normalized()
        origin = Vector((dh.x * 0.45, dh.y * 0.45 - 0.010, z_w))
        target = Vector((0.0, -0.010, z_w))
        loc, nrm = ray_hair(origin, target)
        if loc is None:
            loc = origin * 0.2 + Vector((dh.x * 0.09, dh.y * 0.09, z_w))
            nrm = dh
        # Orient snowflake flat face toward viewer (face_dir) while sitting on hair outer surface
        nf = Vector(face_dir if face_dir is not None else (dh.x, dh.y, 0.08)).normalized()
        c = loc + nf * (radius * 0.20 + 0.0075)
        up_rot = Quaternion(nf, math.radians(spin_deg)) @ Vector((0, 0, 1))
        verts, faces = _snowflake_geo(c, nf, up_rot, radius, spike_ratio=barb_scale)
        # Recenter local prism offset so flake plane sits nicely on c: shift slightly toward hair by thickness
        mb_crystal.add_raw(verts, faces, fixed_w=hw, orient_fn=lambda cc: dh)
        # Silver backing clip tiny disc behind flake center
        # Pearl at snowflake heart (front side)
        mb_pearl.add_sphere(c + dh * 0.0032, radius * 0.13, fixed_w=hw, seg_u=10, seg_v=6)
        return c

    # Character LEFT (+X): large six-point snowflake facing viewer + satellite flake + long pearl strand
    left_c = place_flake((0.85, -0.5, 0), 1.588, 0.0225, spin_deg=8.0, face_dir=(0.44, -0.90, 0.06))
    sat_l = place_flake((0.80, -0.25, 0), 1.622, 0.0115, spin_deg=22.0, face_dir=(0.40, -0.91, 0.08))

    # Character RIGHT (-X): medium snowflake facing viewer + two satellites + wrap-around pearl chain
    right_c = place_flake((-0.85, -0.5, 0), 1.592, 0.0190, spin_deg=-12.0, barb_scale=0.98, face_dir=(-0.44, -0.90, 0.06))
    sat_r1 = place_flake((-0.80, -0.2, 0), 1.620, 0.0105, spin_deg=16.0, face_dir=(-0.40, -0.91, 0.08))
    sat_r2 = place_flake((-0.85, -0.6, 0), 1.562, 0.0085, spin_deg=6.0, face_dir=(-0.35, -0.93, 0.05))

    # Pearl chains: place along arcs OUTSIDE hair, collision-checked against hair and body so never sink into hair/body
    def pearl_chain(ctrl_pts, spacing=0.0072, r_pearl=0.0034, star_every=4, push_out_dir=(0, -0.3, 0)):
        path = _catmull(ctrl_pts, 12)
        dists = [0.0]
        for i in range(1, len(path)):
            dists.append(dists[-1] + (path[i] - path[i - 1]).length)
        total = dists[-1]
        spacing_eff = min(spacing, r_pearl * 1.92)
        n_b = max(2, int(total / spacing_eff))
        placed = []
        for k in range(n_b + 1):
            d_target = total * k / n_b
            idx = min(len(dists) - 2, max(0, next((ii for ii in range(len(dists) - 1) if dists[ii + 1] >= d_target), len(dists) - 2)))
            t = (d_target - dists[idx]) / max(1e-9, dists[idx + 1] - dists[idx])
            p = path[idx].lerp(path[idx + 1], t)
            radial = Vector((p.x, p.y + 0.010, 0.0)).normalized()
            origin = Vector((radial.x * 0.45, radial.y * 0.45 - 0.010, p.z))
            is_silver = bool(star_every and k % star_every == 0 and k not in (0, n_b))
            r_b = (r_pearl * 0.85) if is_silver else r_pearl
            # Closed-form deterministic placement on outer hair surface along horizontal radial ray (no iterative feedback divergence)
            hit = bvh.ray_cast(origin, -radial)
            loc = hit[0] if hit[0] is not None else None
            if loc is not None:
                # radial points OUTWARD from head center -> place pearl outside hair surface along +radial
                p = Vector((loc.x + radial.x * (r_b + 0.0026), loc.y + radial.y * (r_b + 0.0026), p.z))
            else:
                # Below hair tips or gap: keep gentle curve point but bound within 0.22m of head axis (never diverge)
                rel = Vector((p.x, p.y + 0.010, 0.0))
                if rel.length > 0.22:
                    rel.normalize()
                    p = Vector((rel.x * 0.22, rel.y * 0.22 - 0.010, p.z))
            # Safety bound: every bead center must stay within 0.24m of head center in XY
            rel_check = Vector((p.x, p.y + 0.010, 0.0))
            if rel_check.length > 0.24:
                rel_check.normalize()
                p = Vector((rel_check.x * 0.24, rel_check.y * 0.24 - 0.010, p.z))
            if is_silver:
                mb_silver.add_sphere(p, r_b, fixed_w=hw, seg_u=10, seg_v=7)
            else:
                mb_pearl.add_sphere(p, r_b, fixed_w=hw, seg_u=10, seg_v=7)
            placed.append(p)

    # Left long hanging pearl strand from left snowflake sweeping down beside cheek (outside hair/jaw, clear of shoulder)
    pearl_chain([
        left_c + Vector((0.012, -0.004, -0.008)),
        Vector((0.088, -0.072, 1.545)),
        Vector((0.078, -0.088, 1.488)),
        Vector((0.070, -0.095, 1.432)),
        Vector((0.062, -0.094, 1.382)),
    ], spacing=0.0085, r_pearl=0.0036, star_every=5)
    # Second shorter strand
    pearl_chain([
        left_c + Vector((-0.004, -0.010, -0.012)),
        Vector((0.068, -0.076, 1.540)),
        Vector((0.058, -0.086, 1.486)),
        Vector((0.054, -0.088, 1.448)),
    ], spacing=0.0082, r_pearl=0.0030, star_every=0)

    # Right wrap-around pearl chain along side hair curving toward back
    pearl_chain([
        sat_r1 + Vector((-0.006, 0.0, -0.004)),
        right_c + Vector((-0.014, -0.002, -0.004)),
        Vector((-0.092, -0.035, 1.545)),
        Vector((-0.090, 0.005, 1.520)),
        Vector((-0.082, 0.048, 1.505)),
    ], spacing=0.0085, r_pearl=0.0033, star_every=3)
    # Right short drop strand
    pearl_chain([
        right_c + Vector((-0.010, -0.008, -0.010)),
        Vector((-0.084, -0.068, 1.540)),
        Vector((-0.076, -0.078, 1.496)),
        Vector((-0.070, -0.082, 1.462)),
    ], spacing=0.0082, r_pearl=0.0031, star_every=4)




# ---------------------------------------------------------------------------
# Floating prism star core (weighted to star_core bone)
# ---------------------------------------------------------------------------

def build_star_core(mb_crystal, mb_glow, mb_silver):
    sc_bone_h = Vector((-0.238, 0.018, 1.405))
    fw = {'star_core': 1.0}
    # Outer faceted crystal prism: 6-sided elongated bipyramid with waist bevel ring
    n = 6
    verts = []
    rings_spec = [(0.038, 0.0015), (0.013, 0.020), (-0.013, 0.020), (-0.038, 0.0015)]
    for zz, rr in rings_spec:
        for j in range(n):
            ang = 2 * math.pi * j / n
            verts.append(sc_bone_h + Vector((rr * math.cos(ang), rr * math.sin(ang), zz)))
    faces = []
    for r in range(len(rings_spec) - 1):
        for j in range(n):
            a = r * n + j
            b = r * n + (j + 1) % n
            c = (r + 1) * n + (j + 1) % n
            d = (r + 1) * n + j
            faces.append((a, b, c, d))
    faces.append(tuple(range(n - 1, -1, -1)))
    off_last = (len(rings_spec) - 1) * n
    faces.append(tuple(off_last + j for j in range(n)))
    mb_crystal.add_raw(verts, faces, fixed_w=fw, orient_fn=lambda c: (c - sc_bone_h).normalized())

    # Inner glowing star seed
    mb_glow.add_sphere(sc_bone_h, 0.0085, fixed_w=fw, seg_u=12, seg_v=8)

    # Tilted silver halo ring around crystal (2.2cm radius? 3.2cm radius halo)
    ring_pts = []
    for j in range(49):
        a = 2 * math.pi * j / 48
        # Tilted plane normal ~(0.3, 1, 0.35)
        p = Vector((0.034 * math.cos(a), 0.034 * math.sin(a) * 0.86, 0.034 * math.sin(a) * 0.35))
        ring_pts.append(sc_bone_h + p)
    _add_curve_tube(mb_silver, ring_pts, 0.0011, fixed_w=fw, sides=6)


# ---------------------------------------------------------------------------
# Props: separate objects with clean local origins for CharacterRig world-space holding
# ---------------------------------------------------------------------------

def _parent_keep_local(obj, parent_obj, local_matrix):
    obj.parent = parent_obj
    obj.matrix_parent_inverse = Matrix.Identity(4)
    obj.matrix_basis = local_matrix


def build_props(mats):
    """Create prop_cup, prop_book (+ prop_book_page child), prop_pen, prop_snack, prop_blanket at identity-armature origin.
    Each prop mesh is built in its own local modeling coordinates (Y-up in glTF = Z-up in Blender local):
    - prop_cup: origin at CUP BOTTOM CENTER, local +Z_bl (up in Three) = cup axis; handle on -X side.
      Cup height 0.095 m, outer radius 0.039 m.
    - prop_pen: origin at PEN TIP, barrel along local +Z_bl (so in Three local +Y from tip to tail); length 0.138 m.
    - prop_book: origin at book center bottom, pages/cover in local XY_bl plane -> glTF XZ plane, thickness along local Z_bl (glTF +Y).
    - prop_book_page: child object with local origin at spine hinge (x=0, z=page_stack_top), page extends local +X and local Y.
    - prop_snack: origin at snack geometry center (star cookie + lilac icing + tiny stars).
    - prop_blanket: curved shawl shell centered at origin.
    """
    props = []

    # --- Cup ---
    cup_mb = MeshBuilder()
    tea_mb = MeshBuilder()
    # Profile (radius, z_height): outer base z=0 -> lip z=0.095 -> inner down to bottom inner z=0.008
    prof_outer = [(0.030, 0.0), (0.034, 0.008), (0.037, 0.030), (0.039, 0.065), (0.0392, 0.095),
                  (0.0378, 0.095), (0.0368, 0.064), (0.0345, 0.030), (0.030, 0.010),
                  (0.0002, 0.010), (0.0002, 0.0)]
    nC = 36
    rings = [[Vector((r * math.cos(2 * math.pi * j / nC), r * math.sin(2 * math.pi * j / nC), zz)) for j in range(nC)]
             for r, zz in prof_outer]
    # Close profile loop (last inner bottom -> first outer bottom) by appending ring 0
    rings.append(rings[0])
    verts, faces, uvs = [], [], []
    for i, ring in enumerate(rings):
        for j in range(nC + 1):
            verts.append(ring[j % nC])
            uvs.append((j / nC, i / (len(rings) - 1)))
    for i in range(len(rings) - 1):
        for j in range(nC):
            a = i * (nC + 1) + j
            faces.append((a, a + 1, a + nC + 2, a + nC + 1))
    cup_mb.add_raw(verts, faces, uvs, fixed_w={'hips': 1.0}, orient_fn=lambda c: Vector((c.x, c.y, 0.0)))

    # Handle on -X side: graceful C loop
    h_pts = []
    for i in range(25):
        a = -math.pi * 0.58 + math.pi * 1.16 * (i / 24)
        # loop center at x=-0.039, spans z 0.024..0.076
        hx = -0.039 - 0.022 * math.cos(a)
        hz = 0.050 + 0.028 * math.sin(a)
        h_pts.append(Vector((hx, 0.0, hz)))
    # Tube along handle
    h_rings = []
    for i, p in enumerate(h_pts):
        t = (h_pts[min(len(h_pts) - 1, i + 1)] - h_pts[max(0, i - 1)]).normalized()
        n1 = Vector((0, 1, 0))
        n2 = t.cross(n1).normalized()
        h_rings.append([p + n1 * (0.0048 * math.cos(2 * math.pi * j / 10)) + n2 * (0.0048 * math.sin(2 * math.pi * j / 10)) for j in range(10)])
    cup_mb.add_loft(h_rings, fixed_w={'hips': 1.0}, cap_start=True, cap_end=True,
                   axis_ref=lambda c: Vector((0, c.y, c.z - 0.05)))
    # Silver rim ring & star emblem on cup front
    rim_pts = [Vector((0.0393 * math.cos(2 * math.pi * j / 48), 0.0393 * math.sin(2 * math.pi * j / 48), 0.094)) for j in range(49)]
    rim_mb = MeshBuilder()
    r_rings = []
    for i, p in enumerate(rim_pts[:-1]):
        r_rings.append([p + Vector((0.0015 * math.cos(2 * math.pi * j / 8), 0.0015 * math.sin(2 * math.pi * j / 8), 0)) for j in range(8)])
    r_rings.append(r_rings[0])
    rv, rf = [], []
    for i, r in enumerate(r_rings):
        rv.extend([tuple(v) for v in r])
    for i in range(len(r_rings) - 1):
        for j in range(8):
            a = i * 8 + j
            rf.append((a, i * 8 + (j + 1) % 8, (i + 1) * 8 + (j + 1) % 8, (i + 1) * 8 + j))
    rim_mb.add_raw(rv, rf, fixed_w={'hips': 1.0}, orient_fn=lambda c: Vector((c.x, c.y, 0)))
    _add_star4_gem(rim_mb, Vector((0, -0.0396, 0.058)), 0.011, w_front=(0, -1, 0), fixed_w={'hips': 1.0})
    # Tea surface disc inside cup
    tea_mb.add_loft([[Vector((0.0355 * math.cos(2 * math.pi * j / 32), 0.0355 * math.sin(2 * math.pi * j / 32), 0.076)) for j in range(32)]],
                    fixed_w={'hips': 1.0}, cap_start=False, cap_end=True) if False else None
    tea_ring = [[Vector((0.0355 * math.cos(2 * math.pi * j / 32), 0.0355 * math.sin(2 * math.pi * j / 32), 0.076)) for j in range(32)],
                [Vector((0.0005 * math.cos(2 * math.pi * j / 32), 0.0005 * math.sin(2 * math.pi * j / 32), 0.076)) for j in range(32)]]
    tea_mb.add_loft(tea_ring, fixed_w={'hips': 1.0}, cap_end=False)

    # Build cup objects joined by parenting children to root empty named prop_cup so prop_cup is ONE node with child meshes
    # Simpler for glTF & CharacterRig: merge cup + rim into one mesh with 2 material slots, plus tea? Keep 1 mesh with 2 materials!
    cup_obj = _merge_builders_multi('prop_cup', [(cup_mb, mats['cup']), (rim_mb, mats['silver'])])

    # Tea surface merged into cup_obj as second material? Skip tea surface to keep cup simple and avoid morph/mesh split (cup visible interior hollow nice; add tea disc into cup material? Better include tea as third material slot - fine, 3 primitives on tiny cup; skip tea mesh entirely to save draw call).
    bpy.data.objects.remove(tea_mb.to_object('tmp_tea', mats['cupTea']), do_unlink=True)

    # --- Pen ---
    pen_mb = MeshBuilder()
    # Pen tip at origin (0,0,0); tip cone from z=0 to z=0.014; barrel from z=0.014 to z=0.134; finial to z=0.140; clip
    pen_rings = []
    for zz, rr in ((0.0, 0.0004), (0.004, 0.0024), (0.014, 0.0046), (0.130, 0.0048), (0.137, 0.0050), (0.141, 0.0022)):
        pen_rings.append([Vector((rr * math.cos(2 * math.pi * j / 16), rr * math.sin(2 * math.pi * j / 16), zz)) for j in range(16)])
    pen_mb.add_loft(pen_rings, fixed_w={'hips': 1.0}, cap_start=True, cap_end=True, axis_ref=lambda c: Vector((c.x, c.y, 0)))
    # Silver clip band on pen barrel (torus-like ring) and clip strip
    clip_rings = []
    for zz in (0.118, 0.125):
        clip_rings.append([Vector((0.0054 * math.cos(2 * math.pi * j / 16), 0.0054 * math.sin(2 * math.pi * j / 16), zz)) for j in range(16)])
    pen_mb.add_loft(clip_rings, fixed_w={'hips': 1.0}, axis_ref=lambda c: Vector((c.x, c.y, 0)))
    _add_star4_gem(pen_mb, Vector((0, -0.0052, 0.121)), 0.004, w_front=(0, -1, 0), fixed_w={'hips': 1.0})
    pen_obj = pen_mb.to_object('prop_pen', mats['pen'], smooth=True)

    # --- Book (cover body + pages child prop_book_page) ---
    book_root = bpy.data.objects.new('prop_book', None)
    bpy.context.collection.objects.link(book_root)
    book_root.location = (0, 0, 0)
    # Cover open double-spread in local XZ (glTF XZ plane? Remember Blender local (x, y_bl, z_bl): want book surface in Blender XY plane with thickness along Blender Z!)
    # WAIT: In Blender, glTF exporter maps Blender (x, y, z) -> glTF (x, z, -y). So a flat book lying in Three XZ plane (normal +Y_gltf) is a flat book in Blender XY plane (normal +Z_bl)!
    # Model book in Blender local XY plane (width along X, page length along Y, thickness along Z), and set object rotation_euler=(0,0,0) -> Three book has normal +Y_gltf and local +Y_gltf = Blender +Z_bl!
    # Then page hinge rotation in Three is page.rotation.z (around local Z axis in Three = Blender local Y axis!).
    # To keep Python math trivial, define Three-space page pivot geometry then rotate parent object data by -90 deg about X so Blender local axes match!
    # Simplest: build directly in Three/glTF coordinates (x, y_up, z) and convert each point via to_bl = (x, -z, y_up) when creating Blender mesh!
    # That makes prop geometry axes match Three local axes 1:1 (no mental rotation flips!).
    return _finish_props_three_convention(cup_obj, pen_obj, mats)


def _to_bl(p):
    # Convert glTF/Three (x, y_up, z_front) -> Blender (x, -z_front, y_up)
    return Vector((p[0], -p[2], p[1]))


def _merge_builders_multi(name, pairs):
    # pairs: list of (MeshBuilder, material)
    verts, faces, uvs, mat_idx, w_all, mats_list = [], [], [], [], [], []
    for mb, mat in pairs:
        off = len(verts)
        verts.extend(mb.verts)
        uvs.extend(mb.uvs)
        w_all.extend(mb.weights)
        faces.extend([tuple(i + off for i in f) for f in mb.faces])
        mats_list.append(mat)
        mat_idx.extend([len(mats_list) - 1] * len(mb.faces))
    mesh = bpy.data.meshes.new(name + '_mesh')
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    for m in mats_list:
        mesh.materials.append(m)
    for poly, mi in zip(mesh.polygons, mat_idx):
        poly.material_index = mi
        poly.use_smooth = True
    uv_layer = mesh.uv_layers.new(name='UVMap')
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            vi = mesh.loops[li].vertex_index
            uv_layer.data[li].uv = uvs[vi]
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def _finish_props_three_convention(cup_obj, pen_obj, mats):
    # Convert cup_obj & pen_obj meshes from our Blender modeling coords to Three convention baked as Blender coords:
    # We modeled cup with +Z_bl = up and pen with +Z_bl = up: that ALREADY maps to Three +Y_gltf = up via glTF export!
    # So leave cup_obj and pen_obj in Blender coords (z up -> Three y up). Their local glTF axes have +Y up.
    # For prop_book and prop_book_page, author points in Three local coordinates (x right, y up, z front) and map via _to_bl.

    # Book root mesh: covers + page block in Three local (x, y_up, z_front) coords -> converted via _to_bl.
    b_verts, b_faces, b_mi = [], [], []

    def box3(x0, x1, y0, y1, z0, z1, mi):
        base = len(b_verts)
        cs = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
        b_verts.extend([_to_bl(c) for c in cs])
        for q in ((0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
            b_faces.append(tuple(base + i for i in q))
            b_mi.append(mi)

    box3(-0.108, -0.001, -0.011, -0.0065, -0.126, 0.126, 0)
    box3(0.001, 0.108, -0.011, -0.0065, -0.126, 0.126, 0)
    box3(-0.003, 0.003, -0.012, -0.005, -0.127, 0.127, 0)
    box3(-0.100, -0.0015, -0.0065, -0.002, -0.119, 0.119, 1)
    box3(0.0015, 0.100, -0.0065, -0.002, -0.119, 0.119, 1)
    # Star emblem on front cover? Cover top faces up; add small 4-point star stud on front/left cover or spine medallion (put on spine +x0)
    bmesh_obj = bpy.data.meshes.new('prop_book_mesh')
    bmesh_obj.from_pydata(b_verts, [], b_faces)
    bmesh_obj.update()
    bmesh_obj.materials.append(mats['bookCover'])
    bmesh_obj.materials.append(mats['paper'])
    for p, mi in zip(bmesh_obj.polygons, b_mi):
        p.material_index = mi
        p.use_smooth = False
    book_obj = bpy.data.objects.new('prop_book_body', bmesh_obj)
    bpy.context.collection.objects.link(book_obj)
    book_obj.parent = bpy.data.objects['prop_book']
    book_obj.location = (0, 0, 0)

    # prop_book_page: child node with origin at spine hinge, local rotation.z rotates page around hinge.
    # Hinge axis in Three local page node = local Z axis -> in Blender local coordinates (export_yup maps Blender Y -> -Z_gltf so Blender +Y maps to -Z_gltf;
    # glTF exporter handles object local rotation channels directly so rotating page around Blender local Y axis equals rotating around glTF local Z axis? Check:
    # p_gltf = (x_b, z_b, -y_b) -> Blender axis (0,1,0) maps to glTF (0,0,-1). Rotation angle sign: Blender +Y rotation maps to glTF -Z rotation!
    # To make Three page.rotation.z positive lift +X page upward (+Y_gltf), we must verify with glTF roundtrip or put prop_book_page as an EMPTY node whose child mesh rotates?
    # Cleanest: make prop_book_page an EMPTY node at hinge with child mesh 'prop_book_page_mesh'; CharacterRig rotates page Object3D (Empty) rotation.z in Three space directly!
    # Because Empty rotation happens in Three.js after loading, local Z of prop_book_page in Three is standard glTF node local Z. We set its Blender local rest orientation = identity
    # so glTF node local rotation is identity and local Z in Three is well-defined; then Three rotation.z = +phi lifts points at (x>0) toward +y_gltf if local coordinates match.
    # Let's ensure Empty has identity local basis relative to parent and child mesh vertices placed at Blender coords corresponding to desired Three offsets relative to hinge.
    page_pivot = bpy.data.objects.new('prop_book_page', None)
    bpy.context.collection.objects.link(page_pivot)
    page_pivot.parent = book_obj.parent  # parent under prop_book root empty
    # Position hinge in Blender local of book root: Three hinge at (0, -0.0012, 0) -> Blender local (0, 0, -0.0012)? Since _to_bl(0,-0.0012,0) = (0, 0, -0.0012) ✓
    page_pivot.location = _to_bl((0.0, -0.0012, 0.0))
    page_pivot.rotation_euler = (0, 0, 0)

    pv, pf, puv, pmi = [], [], [], []

    def page_box(x0, x1, y0, y1, z0, z1, mi):
        base = len(pv)
        cs = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
        # offset relative to hinge: hinge is at y=-0.0012 in book space, so local y relative to hinge = y - (-0.0012) = y + 0.0012
        pv.extend([Vector((x, -z, (y + 0.0012))) for (x, y, z) in cs])
        for q in ((0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
            pf.append(tuple(base + i for i in q))
            pmi.append(mi)

    page_box(0.0015, 0.0985, 0.0, 0.0014, -0.117, 0.117, 0)
    pme = bpy.data.meshes.new('prop_book_page_mesh')
    pme.from_pydata(pv, [], pf)
    pme.update()
    pme.materials.append(mats['paper'])
    pm_ob = bpy.data.objects.new('prop_book_page_leaf', pme)
    bpy.context.collection.objects.link(pm_ob)
    pm_ob.parent = page_pivot
    pm_ob.location = (0, 0, 0)
    # Check mapping: point (x>0, y_three_rel=0, z) -> Blender vector (x, -z, 0). Rotate around Blender local axis? We will verify Three rotation.z via node local axes!
    # In glTF node local space, Blender local vector (x, -z, 0) converts via exporter basis (x_b, z_b, -y_b) -> (x, 0, z). Yes! Point becomes (x_gltf = x, y_gltf = 0, z_gltf = z)!
    # And Blender local Y rotation axis (0,1,0) maps to glTF (0,0,-1): since page_pivot rotation is identity and parent identity, Three rotation.z operates on glTF local coords directly,
    # so R_z(+phi) maps (x, 0, 0) -> (x cos phi, x sin phi, 0) lifting +y_gltf! Perfect - Three rotation.z is applied to the glTF node transform directly, independent of Blender export basis!

    # --- Snack: star-shaped frosted cookie centered at origin (local Three (0,0,0)) ---
    s_verts, s_faces = [], []
    # Star outline 10 points (5 tips) in horizontal XZ plane (Three y thickness)
    nT = 10
    top_c = _to_bl((0, 0.007, 0))
    bot_c = _to_bl((0, -0.007, 0))
    s_verts.extend([top_c, bot_c])
    for i in range(nT):
        ang = 2 * math.pi * i / nT
        r = 0.026 if i % 2 == 0 else 0.0145
        s_verts.append(_to_bl((r * math.cos(ang), 0.0065, r * math.sin(ang))))
        s_verts.append(_to_bl((r * math.cos(ang), -0.0065, r * math.sin(ang))))
    for i in range(nT):
        j = (i + 1) % nT
        i_top, i_bot = 2 + 2 * i, 3 + 2 * i
        j_top, j_bot = 2 + 2 * j, 3 + 2 * j
        s_faces.append((0, j_top, i_top))
        s_faces.append((1, i_bot, j_bot))
        s_faces.append((i_top, j_top, j_bot, i_bot))
    s_me = bpy.data.meshes.new('prop_snack_mesh')
    s_me.from_pydata(s_verts, [], s_faces)
    s_me.update()
    s_me.materials.append(mats['snack'])
    s_ob = bpy.data.objects.new('prop_snack', s_me)
    bpy.context.collection.objects.link(s_ob)
    for p in s_me.polygons:
        p.use_smooth = True
    # Icing smaller star on top as child mesh (keeps under prop_snack node so scale affects both)
    ic_v, ic_f = [], []
    ic_v.append(_to_bl((0, 0.0095, 0)))
    ic_v.append(_to_bl((0, 0.0062, 0)))
    for i in range(nT):
        ang = 2 * math.pi * i / nT
        r = (0.026 if i % 2 == 0 else 0.0145) * 0.80
        ic_v.append(_to_bl((r * math.cos(ang), 0.0092, r * math.sin(ang))))
        ic_v.append(_to_bl((r * math.cos(ang), 0.0065, r * math.sin(ang))))
    for i in range(nT):
        j = (i + 1) % nT
        ic_f.append((0, 2 + 2 * j, 2 + 2 * i))
        ic_f.append((3 + 2 * i, 3 + 2 * j, 2 + 2 * j, 2 + 2 * i))
    ic_me = bpy.data.meshes.new('prop_snack_icing_mesh')
    ic_me.from_pydata(ic_v, [], ic_f)
    ic_me.update()
    ic_me.materials.append(mats['icing'])
    ic_ob = bpy.data.objects.new('prop_snack_icing', ic_me)
    bpy.context.collection.objects.link(ic_ob)
    ic_ob.parent = s_ob

    # --- Blanket: soft draped shawl shell over shoulders in Three local coords around spine_upper ---
    bl_mb = MeshBuilder()
    rings = []
    for i in range(14):
        t = i / 13
        # Local Three coords: x width, y down, z front-back. Build wrap around torso upper chest
        ring = []
        for j in range(32):
            # arc around front and sides from -2.2 to +2.2 rad leaving back partially open or closed wrap: closed wrap nicer
            a = -math.pi + 2 * math.pi * j / 32
            rx = 0.165 + 0.035 * t
            rz = 0.125 + 0.030 * t
            y_three = -0.02 - 0.24 * t + 0.015 * math.cos(4 * a) * t
            # Three (x, y, z) -> Blender (x, -z, y)
            ring.append(_to_bl((rx * math.sin(a), y_three, -rz * math.cos(a))))
        rings.append(ring)
    bl_mb.add_loft(rings, fixed_w={'hips': 1.0}, u_range=(0, 2), v_range=(0, 1.5),
                  axis_ref=lambda c: Vector((c.x, c.y, 0)))
    bl_obj = bl_mb.to_object('prop_blanket', mats['blanket'], smooth=True)
    mats['blanket'].use_backface_culling = False

    return {
        'cup': cup_obj, 'pen': pen_obj, 'book': bpy.data.objects['prop_book'], 'pagePivot': page_pivot,
        'snack': s_ob, 'blanket': bl_obj,
    }
