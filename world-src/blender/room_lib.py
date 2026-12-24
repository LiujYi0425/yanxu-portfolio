# -*- coding: utf-8 -*-
"""Geometry & PBR material helpers for room_build.py.

Coordinate convention:
  Three.js (x right, y up, z front) -> Blender (x, -z, y) via proper rotation C (Rx(+90 deg)).
  All MeshBuilder positions/sizes are specified in Three coordinates, relative to
  the target node origin (also in Three coordinates). Blender's glTF exporter with
  export_yup=True then writes exact Three coordinates.
"""
import math
import os
from mathutils import Vector, Matrix
import bpy
import bmesh

C4 = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
C4_INV = C4.inverted()


def B(x, y=None, z=None):
    """Three coordinate point -> Blender Vector."""
    if y is None:
        x, y, z = x[0], x[1], x[2]
    return Vector((x, -z, y))


def bl_from_three_mat(m):
    """Convert 4x4 Three matrix to Blender 4x4 matrix."""
    m = Matrix(m) if not isinstance(m, Matrix) else m
    return C4 @ m @ C4_INV


def three_rot(rx=0.0, ry=0.0, rz=0.0):
    """Three Euler rotation (XYZ order, radians) as 4x4 matrix."""
    mx = Matrix.Rotation(rx, 4, 'X')
    my = Matrix.Rotation(ry, 4, 'Y')
    mz = Matrix.Rotation(rz, 4, 'Z')
    return my @ mx @ mz


def srgb_to_lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgba(hex_str, alpha=1.0, linear=True):
    h = hex_str.lstrip('#')
    r, g, b = int(h[0:2], 16) / 255.0, int(h[2:4], 16) / 255.0, int(h[4:6], 16) / 255.0
    if linear:
        r, g, b = srgb_to_lin(r), srgb_to_lin(g), srgb_to_lin(b)
    return (r, g, b, alpha)


IMG_CACHE = {}
TEX_DIR = "D:/PRISM-World-Lab/runtime/room-textures"


def load_img(filename, non_color=False):
    path = os.path.join(TEX_DIR, filename)
    key = (path, non_color)
    if key in IMG_CACHE:
        return IMG_CACHE[key]
    existing = [im for im in bpy.data.images if im.filepath == path and (im.colorspace_settings.name == 'Non-Color') == non_color]
    if existing:
        IMG_CACHE[key] = existing[0]
        return existing[0]
    im = bpy.data.images.load(path, check_existing=True)
    if non_color:
        im.colorspace_settings.name = 'Non-Color'
    im.name = os.path.splitext(filename)[0]
    IMG_CACHE[key] = im
    return im


def make_mat(name, color="#EDE5DC", metallic=0.0, roughness=0.5, alpha=1.0,
             emission=None, emission_strength=0.0, sheen=0.0, coat=0.0,
             transmission=0.0, thin_film=None, double_sided=False,
             diff_tex=None, nor_tex=None, rough_tex=None, uv_scale=1.0,
             emissive_tex=None):
    """Create or reuse a uniquely named Principled material."""
    mat = bpy.data.materials.get(name)
    if mat is not None:
        return mat
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.diffuse_color = hex_rgba(color, alpha, linear=False)
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = hex_rgba(color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Alpha"].default_value = alpha
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = sheen
        bsdf.inputs["Sheen Roughness"].default_value = 0.55
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
        bsdf.inputs["Coat Roughness"].default_value = 0.12
    if "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = transmission
    if thin_film is not None and "Thin Film Thickness" in bsdf.inputs:
        bsdf.inputs["Thin Film Thickness"].default_value = thin_film
        bsdf.inputs["Thin Film IOR"].default_value = 1.42
    if emission is not None and emission_strength > 0:
        bsdf.inputs["Emission Color"].default_value = hex_rgba(emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    links = nt.links

    def add_uv_map():
        if uv_scale != 1.0:
            uv = nt.nodes.new("ShaderNodeUVMap")
            uv.uv_map = "UVMap"
            mapping = nt.nodes.new("ShaderNodeMapping")
            mapping.inputs["Scale"].default_value = (uv_scale, uv_scale, 1.0)
            links.new(uv.outputs["UV"], mapping.inputs["Vector"])
            return mapping.outputs["Vector"]
        uv = nt.nodes.new("ShaderNodeUVMap")
        uv.uv_map = "UVMap"
        return uv.outputs["UV"]

    uv_out = None
    if diff_tex:
        uv_out = uv_out or add_uv_map()
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = load_img(diff_tex, non_color=False)
        links.new(uv_out, t.inputs["Vector"])
        links.new(t.outputs["Color"], bsdf.inputs["Base Color"])
    if nor_tex:
        uv_out = uv_out or add_uv_map()
        tn = nt.nodes.new("ShaderNodeTexImage")
        tn.image = load_img(nor_tex, non_color=True)
        links.new(uv_out, tn.inputs["Vector"])
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nm.inputs["Strength"].default_value = 0.45
        links.new(tn.outputs["Color"], nm.inputs["Color"])
        links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    if rough_tex:
        uv_out = uv_out or add_uv_map()
        tr = nt.nodes.new("ShaderNodeTexImage")
        tr.image = load_img(rough_tex, non_color=True)
        links.new(uv_out, tr.inputs["Vector"])
        links.new(tr.outputs["Color"], bsdf.inputs["Roughness"])
    if emissive_tex:
        uv_out = uv_out or add_uv_map()
        te = nt.nodes.new("ShaderNodeTexImage")
        te.image = load_img(emissive_tex, non_color=False)
        links.new(uv_out, te.inputs["Vector"])
        links.new(te.outputs["Color"], bsdf.inputs["Emission Color"])

    if alpha < 1.0:
        try:
            mat.surface_render_method = 'BLENDED'
        except Exception:
            pass
    # Keep double-sided in glTF so procedural shells never show culled backfaces.
    mat.use_backface_culling = False
    return mat


def init_materials():
    m = {}
    # Woods and architecture
    m['walnut'] = make_mat('Mat_Walnut', color='#8C5D3B', roughness=0.52, diff_tex='walnut_diff.jpg',
                           nor_tex='walnut_nor.png', uv_scale=1.0)
    m['floor'] = make_mat('Mat_FloorWood', color='#A87448', roughness=0.48, diff_tex='floor_diff.jpg',
                          nor_tex='floor_nor.png', uv_scale=1.0)
    m['wall'] = make_mat('Mat_Wall', color='#EDE5DC', roughness=0.82, diff_tex='wall_diff.jpg',
                         nor_tex='wall_nor.png', uv_scale=1.5)
    m['cream'] = make_mat('Mat_CreamLacquer', color='#F1E8DC', roughness=0.34, coat=0.25)
    m['trim'] = make_mat('Mat_TrimWarm', color='#E5D8C8', roughness=0.62)
    m['charcoal'] = make_mat('Mat_CharcoalSteel', color='#2E2B2A', metallic=0.65, roughness=0.38)
    m['brass'] = make_mat('Mat_Brass', color='#D8B16E', metallic=0.92, roughness=0.30)
    m['brass_brush'] = make_mat('Mat_BrassSatin', color='#CFA968', metallic=0.88, roughness=0.38)
    m['marble'] = make_mat('Mat_Marble', color='#F3EEE6', roughness=0.22, coat=0.35,
                           diff_tex='marble_diff.jpg', uv_scale=1.0)
    m['slate'] = make_mat('Mat_SlateGreen', color='#3D5652', roughness=0.44,
                          diff_tex='slate_diff.jpg', uv_scale=1.0)
    m['terracotta'] = make_mat('Mat_Terracotta', color='#B97B5A', roughness=0.72)
    m['terrace_stone'] = make_mat('Mat_TerraceStone', color='#DED2C0', roughness=0.62,
                                  diff_tex='wall_diff.jpg', uv_scale=2.2)
    m['soil'] = make_mat('Mat_GardenSoil', color='#4C4336', roughness=0.95)

    # Fabrics (sheen 0.45-0.6, roughness 0.85)
    m['linen'] = make_mat('Mat_LinenCream', color='#F1E9DD', roughness=0.86, sheen=0.45,
                          diff_tex='linen_cream_diff.jpg', nor_tex='fabric_nor.png', uv_scale=2.0)
    m['duvet'] = make_mat('Mat_DuvetLinen', color='#F6EFE5', roughness=0.82, sheen=0.5,
                          diff_tex='linen_cream_diff.jpg', nor_tex='fabric_nor.png', uv_scale=1.4)
    m['pillow'] = make_mat('Mat_PillowCream', color='#FAF5EC', roughness=0.85, sheen=0.48,
                           diff_tex='linen_cream_diff.jpg', nor_tex='fabric_nor.png', uv_scale=1.2)
    m['velvet_lilac'] = make_mat('Mat_VelvetLilac', color='#A996BE', roughness=0.86, sheen=0.6,
                                 diff_tex='velvet_lilac_diff.jpg', nor_tex='fabric_nor.png', uv_scale=1.5)
    m['knit'] = make_mat('Mat_KnitOat', color='#D6B894', roughness=0.90, sheen=0.55,
                         diff_tex='knit_oat_diff.jpg', nor_tex='fabric_nor.png', uv_scale=2.5)
    m['rose_fabric'] = make_mat('Mat_FabricRose', color='#DCA9A8', roughness=0.88, sheen=0.5,
                                diff_tex='fabric_rose_diff.jpg', nor_tex='fabric_nor.png', uv_scale=1.8)
    m['boucle'] = make_mat('Mat_BoucleCream', color='#F3EBDD', roughness=0.88, sheen=0.55,
                           diff_tex='linen_cream_diff.jpg', nor_tex='fabric_nor.png', uv_scale=3.0)
    m['curtain'] = make_mat('Mat_CurtainSheer', color='#FAF4EA', roughness=0.85, sheen=0.4,
                            alpha=0.42, double_sided=True)

    # Rugs / books / leaves / flowers
    m['rug_cream'] = make_mat('Mat_RugCream', color='#EFE5D6', roughness=0.94, sheen=0.45,
                              nor_tex='fabric_nor.png', uv_scale=5.0)
    m['rug_lilac'] = make_mat('Mat_RugLilac', color='#C9B8D6', roughness=0.94, sheen=0.45,
                              nor_tex='fabric_nor.png', uv_scale=5.0)
    m['book_wine'] = make_mat('Mat_BookWine', color='#8D4A52', roughness=0.62)
    m['book_sage'] = make_mat('Mat_BookSage', color='#6F8B78', roughness=0.62)
    m['book_lilac'] = make_mat('Mat_BookLilac', color='#9380AE', roughness=0.62)
    m['book_ochre'] = make_mat('Mat_BookOchre', color='#C79752', roughness=0.62)
    m['book_navy'] = make_mat('Mat_BookNavy', color='#46587A', roughness=0.62)
    m['paper'] = make_mat('Mat_PaperWarm', color='#F7F0E2', roughness=0.88)
    m['leaf'] = make_mat('Mat_LeafGreen', color='#4E7A54', roughness=0.42, sheen=0.15, double_sided=True)
    m['leaf_light'] = make_mat('Mat_LeafSage', color='#7FA073', roughness=0.48, double_sided=True)
    m['flower_pink'] = make_mat('Mat_BlossomPink', color='#F3C6D0', roughness=0.65, sheen=0.3)
    m['maple'] = make_mat('Mat_MapleAmber', color='#C75C3B', roughness=0.58)
    m['moss'] = make_mat('Mat_Moss', color='#6B8A4F', roughness=0.92)

    # Glass, mirror, water, crystal
    m['glass'] = make_mat('Mat_Glass', color='#EAF4F8', roughness=0.05, metallic=0.0, alpha=0.20,
                          transmission=0.0, double_sided=True)
    m['glass_clear'] = make_mat('Mat_GlassClear', color='#F2F7FF', roughness=0.04, alpha=0.24,
                                double_sided=True)
    m['mirror'] = make_mat('Mat_Mirror', color='#EDEAF8', metallic=0.96, roughness=0.06)
    m['water'] = make_mat('Mat_Water', color='#6CB5C4', roughness=0.03, metallic=0.15, alpha=0.86,
                          coat=1.0, double_sided=True)
    m['crystal'] = make_mat('Mat_Crystal', color='#D2D4FF', metallic=0.15, roughness=0.06, alpha=0.88,
                            coat=1.0, thin_film=380.0, emission='#6C58B8', emission_strength=0.18)
    m['cup'] = make_mat('Mat_PorcelainCup', color='#FBF6EF', roughness=0.22, coat=0.5)

    # Named emissive / interactive materials (exact names, shared datablocks)
    m['lightstrip'] = make_mat('Mat_LightStrip', color='#FFE3BE', roughness=0.4,
                               emission='#FFB86C', emission_strength=2.2)
    m['desk_glow'] = make_mat('Mat_DeskLampGlow', color='#FFF0D6', roughness=0.3,
                              emission='#FFD294', emission_strength=2.4)
    m['floor_glow'] = make_mat('Mat_FloorLampGlow', color='#FFF0D6', roughness=0.3,
                               emission='#FFCE88', emission_strength=2.2)
    m['star_glow'] = make_mat('Mat_StarLampGlow', color='#E6DEFF', roughness=0.25,
                              emission='#BFA8FF', emission_strength=2.5)
    m['bedside_glow'] = make_mat('Mat_BedsideGlow', color='#FFEAD0', roughness=0.35,
                                 emission='#FFBE78', emission_strength=2.0)
    m['sconce_glow'] = make_mat('Mat_SconceGlow', color='#F2E6FF', roughness=0.3,
                                emission='#E2C6FF', emission_strength=1.8)
    m['pendant_glow'] = make_mat('Mat_PendantGlow', color='#FFE6C4', roughness=0.15, alpha=0.86,
                                 emission='#FFB768', emission_strength=2.2)
    m['amber_glow'] = make_mat('Mat_AmberGlow', color='#FFBF6E', roughness=0.16, alpha=0.88,
                               emission='#FF9E3D', emission_strength=2.6)
    m['flame'] = make_mat('Mat_Flame', color='#FF9A3C', roughness=0.5, alpha=0.80,
                          emission='#FF7A22', emission_strength=3.0, double_sided=True)
    m['embers'] = make_mat('Mat_Embers', color='#8E2C18', roughness=0.8,
                           emission='#FF3E14', emission_strength=1.6)
    m['heater_glow'] = make_mat('Mat_HeaterGlow', color='#FF6A28', roughness=0.5,
                                emission='#FF531A', emission_strength=2.4)
    m['star_screen'] = make_mat('Mat_StarScreen', color='#1D2856', roughness=0.7,
                                emission='#6C7FE0', emission_strength=1.2,
                                emissive_tex='starchart.jpg', diff_tex='starchart.jpg',
                                double_sided=False)
    m['beam'] = make_mat('Mat_ProjectorBeam', color='#B9C8FF', roughness=0.8, alpha=0.055,
                         emission='#9EB4FF', emission_strength=1.4, double_sided=True)
    m['portal_veil'] = make_mat('Mat_PortalVeil', color='#B9A6FF', roughness=0.25, alpha=0.20,
                                emission='#9B7BFF', emission_strength=1.5, double_sided=True)
    m['arch_glow'] = make_mat('Mat_ArchGlow', color='#E9D8FF', roughness=0.35, alpha=0.58,
                              emission='#C9A4FF', emission_strength=1.5, double_sided=True)
    m['art_placeholder'] = make_mat('Mat_ArtPlaceholder', color='#EDE4F2', roughness=0.55,
                                    diff_tex='art_placeholder.jpg')
    m['mint'] = make_mat('Mat_FanMint', color='#9CCBBF', roughness=0.38)

    # Material budget consolidation: share visually equivalent datablocks so the exported
    # GLB stays <= 48 materials and same-material faces merge into fewer primitives.
    m['trim'] = m['cream']          # Mat_TrimWarm -> Mat_CreamLacquer
    m['paper'] = m['cream']         # Mat_PaperWarm -> Mat_CreamLacquer
    m['pillow'] = m['duvet']        # Mat_PillowCream -> Mat_DuvetLinen (same linen texture)
    m['boucle'] = m['linen']        # Mat_BoucleCream -> Mat_LinenCream (cream woven fabric)
    m['moss'] = m['leaf']           # Mat_Moss -> Mat_LeafGreen (terrace ground cover)
    m['glass_clear'] = m['glass']   # Mat_GlassClear -> Mat_Glass (clear glazing)
    return m


class MeshBuilder:
    """Accumulates solid parts in Three-local coordinates, outputs one Blender mesh object."""

    def __init__(self, origin_three=(0.0, 0.0, 0.0)):
        self.origin = Vector(origin_three)
        self.bm = bmesh.new()
        self.mats = []
        self.mat_map = {}

    def _slot(self, mat):
        if mat.name not in self.mat_map:
            self.mat_map[mat.name] = len(self.mats)
            self.mats.append(mat)
        return self.mat_map[mat.name]

    def _merge_bmesh(self, tmp, matrix_three, mat, smooth=False, bevel_new_faces_only=False):
        slot = self._slot(mat)
        # Convert matrix_three (4x4) into Blender coordinate mapping of local Three points.
        m_bl = C4 @ matrix_three @ C4_INV
        vmap = {}
        for v in tmp.verts:
            p = m_bl @ v.co
            vmap[v] = self.bm.verts.new(p)
        orig_faces = set(f for f in tmp.faces if f.tag)
        self.bm.verts.ensure_lookup_table()
        for f in tmp.faces:
            try:
                nf = self.bm.faces.new([vmap[v] for v in f.verts])
                nf.material_index = slot
                if bevel_new_faces_only:
                    nf.smooth = True if not f.tag else False
                else:
                    nf.smooth = smooth or f.smooth
            except ValueError:
                pass

    def add_box(self, center, size, mat, bevel=0.004, rot=None):
        sx, sy, sz = size
        # Sub-2mm bevels and <12mm thick trim strips are subpixel at room scale: skip bevel.
        if bevel and (bevel < 0.0018 or min(sx, sy, sz) < 0.012):
            bevel = 0.0
        tmp = bmesh.new()
        bmesh.ops.create_cube(tmp, size=1.0)
        for v in tmp.verts:
            v.co = Vector((v.co.x * sx, v.co.y * sz, v.co.z * sy))
        if bevel and bevel > 0:
            edges = list(tmp.edges)
            res = bmesh.ops.bevel(tmp, geom=edges, offset=min(bevel, min(sx, sy, sz) * 0.4),
                                  segments=1, profile=0.5, affect='EDGES', clamp_overlap=True)
            new_faces = set(res['faces'])
            for f in tmp.faces:
                f.tag = (f not in new_faces)
        R = rot if rot is not None else Matrix.Identity(4)
        r_bl = C4 @ R @ C4_INV
        slot = self._slot(mat)
        vmap = {}
        off = B(self._local(center))
        for v in tmp.verts:
            vmap[v] = self.bm.verts.new(r_bl @ v.co + off)
        for f in tmp.faces:
            try:
                nf = self.bm.faces.new([vmap[v] for v in f.verts])
                nf.material_index = slot
                nf.smooth = (not f.tag) if bevel else False
            except ValueError:
                pass
        tmp.free()

    def add_lathe(self, profile, center=(0, 0, 0), mat=None, segments=24, axis='y', rot=None):
        """Revolve list of (r, h) pairs (h along axis 'y' default) around axis. Smooth closed solid if profile starts/ends at r=0 or forms closed loop.
        Profile must be ordered along axis from bottom to top; outer surface then inner if profile is a closed shell loop."""
        verts_local = []
        faces_local = []
        # Build rings
        rings = []
        for (r, h) in profile:
            ring = []
            for j in range(segments):
                a = 2.0 * math.pi * j / segments
                ca, sa = math.cos(a), math.sin(a)
                if axis == 'y':
                    p = Vector((r * ca, h, r * sa))
                elif axis == 'z':
                    p = Vector((r * ca, r * sa, h))
                else:
                    p = Vector((h, r * ca, r * sa))
                ring.append(p)
            rings.append(ring)
        # Quads between consecutive profile rows
        for i in range(len(profile) - 1):
            r0, r1 = profile[i][0], profile[i + 1][0]
            for j in range(segments):
                j2 = (j + 1) % segments
                quad = [rings[i][j], rings[i][j2], rings[i + 1][j2], rings[i + 1][j]]
                # Fix winding so normals point outward: for r0->r1 up along y, quad (i,j)->(i+1,j)->(i+1,j+1)->(i,j+1) faces outward?
                # At j=0 (point at +x), increasing angle moves toward +z; vector (0,0,r da) cross (0, dh,0) = (-dh*r da,0,0)? check:
                # (p[j2]-p[j]) = (0,0,+da*r); (p_next[j]-p[j]) = (0,+dh,0); cross((0,0,1),(0,1,0)) = (-1,0,0) inward.
                # So reverse order: [i,j], [i+1,j], [i+1,j2], [i,j2] gives (+1,0,0) outward.
                quad = [rings[i][j], rings[i + 1][j], rings[i + 1][j2], rings[i][j2]]
                # Remove degenerate vertices when r==0
                quad_clean = []
                for q in quad:
                    if q not in quad_clean and q.length > 1e-9:
                        quad_clean.append(q)
                # Also deduplicate by index proximity
                dedup = []
                for q in quad:
                    if all((q - d).length > 1e-7 for d in dedup):
                        dedup.append(q)
                if len(dedup) >= 3:
                    faces_local.append(dedup)
        self._emit_custom(faces_local, center, mat, rot)

    def _emit_custom(self, faces_local, center, mat, rot=None, smooth=True):
        """Emit faces defined as lists of Three-local Vector points (polygon point lists)."""
        R = rot if rot is not None else Matrix.Identity(4)
        slot = self._slot(mat)
        c = self._local(center)
        vmap_idx = {}

        def vid(p):
            key = (round(p.x, 6), round(p.y, 6), round(p.z, 6))
            if key not in vmap_idx:
                q = R @ p + Vector(c)
                vb = self.bm.verts.new(B(q))
                self.bm.verts.ensure_lookup_table() if False else None
                vmap_idx[key] = vb
            return vmap_idx[key]

        for face_pts in faces_local:
            vs = [vid(p) for p in face_pts]
            # dedup adjacent identical bmesh verts
            clean = []
            for v in vs:
                if not clean or v != clean[-1]:
                    clean.append(v)
            if len(clean) > 1 and clean[0] == clean[-1]:
                clean.pop()
            if len(clean) < 3:
                continue
            try:
                nf = self.bm.faces.new(clean)
                nf.material_index = slot
                nf.smooth = smooth
            except ValueError:
                pass

    def add_cylinder(self, center, radius, height, mat, axis='y', segments=20, r_top=None, rot=None, bevel=0.0):
        rt = radius if r_top is None else r_top
        # Closed lathe profile from axis bottom -> outer -> axis top (in r,h local coords centered at 0)
        b = -height / 2.0
        t = height / 2.0
        prof = [(0.0, b), (radius, b), (radius, t), (0.0, t)]
        if bevel > 0:
            bb = min(bevel, height * 0.3, radius * 0.4)
            prof = [(0.0, b), (radius - bb, b), (radius, b + bb), (rt, t - bb), (rt - bb, t), (0.0, t)]
        # Use direct ring triangles to avoid duplicate-point issues at r=0
        self._lathe_centered(prof, center, mat, segments, axis, rot)

    def _lathe_centered(self, prof, center, mat, segments, axis='y', rot=None, smooth=True):
        # Dedup consecutive points and weld rings of r=0 via center vertices
        clean_prof = []
        for r, h in prof:
            if not clean_prof or abs(r - clean_prof[-1][0]) > 1e-7 or abs(h - clean_prof[-1][1]) > 1e-7:
                clean_prof.append((r, h))
        rings = []
        for (r, h) in clean_prof:
            if r < 1e-6:
                rings.append(['POLE', h])
            else:
                ring = []
                for j in range(segments):
                    a = 2.0 * math.pi * j / segments
                    ca, sa = math.cos(a), math.sin(a)
                    if axis == 'y':
                        p = Vector((r * ca, h, r * sa))
                    elif axis == 'z':
                        p = Vector((r * ca, r * sa, h))
                    else:
                        p = Vector((h, r * ca, r * sa))
                    ring.append(p)
                rings.append(ring)

        faces = []
        hs = [p[1] for p in clean_prof]
        hmin, hmax = min(hs), max(hs)
        hmid = 0.5 * (hmin + hmax)
        a_vec = Vector((0, 1, 0)) if axis == 'y' else (Vector((0, 0, 1)) if axis == 'z' else Vector((1, 0, 0)))
        for i in range(len(rings) - 1):
            a_ring, b_ring = rings[i], rings[i + 1]
            if a_ring[0] == 'POLE' and b_ring[0] == 'POLE':
                continue
            for j in range(segments):
                j2 = (j + 1) % segments
                if a_ring[0] == 'POLE':
                    faces.append([axis_point(a_ring[1], axis), b_ring[j2], b_ring[j]])
                elif b_ring[0] == 'POLE':
                    faces.append([a_ring[j], a_ring[j2], axis_point(b_ring[1], axis)])
                else:
                    faces.append([a_ring[j], b_ring[j], b_ring[j2], a_ring[j2]])
        fixed_faces = []
        for f in faces:
            n = Vector((0, 0, 0))
            for k in range(len(f)):
                p0, p1 = f[k], f[(k + 1) % len(f)]
                n.x += (p0.y - p1.y) * (p0.z + p1.z)
                n.y += (p0.z - p1.z) * (p0.x + p1.x)
                n.z += (p0.x - p1.x) * (p0.y + p1.y)
            fc = sum(f, Vector((0, 0, 0))) / len(f)
            fh = fc.y if axis == 'y' else (fc.z if axis == 'z' else fc.x)
            span = max(max((p.y if axis == 'y' else (p.z if axis == 'z' else p.x)) for p in f),
                       min((p.y if axis == 'y' else (p.z if axis == 'z' else p.x)) for p in f)) - min(
                       (p.y if axis == 'y' else (p.z if axis == 'z' else p.x)) for p in f)
            if span < 1e-5:
                out_dir = a_vec * (1.0 if fh >= hmid else -1.0)
            else:
                out_dir = fc - axis_point(fh, axis)
            if n.dot(out_dir) < 0:
                f = list(reversed(f))
            fixed_faces.append(f)
        self._emit_custom(fixed_faces, center, mat, rot, smooth=smooth)

    def add_torus(self, center, R, r, mat, axis='y', major=32, minor=10, rot=None):
        grid = []
        for i in range(major):
            t = 2 * math.pi * i / major
            ring = []
            for j in range(minor):
                pa = 2 * math.pi * j / minor
                rr = R + r * math.cos(pa)
                u, v, w = rr * math.cos(t), r * math.sin(pa), rr * math.sin(t)
                if axis == 'y':
                    ring.append(Vector((u, v, w)))
                elif axis == 'z':
                    ring.append(Vector((u, w, v)))
                else:
                    ring.append(Vector((v, u, w)))
            grid.append(ring)
        faces = []
        for i in range(major):
            i2 = (i + 1) % major
            tm = 2 * math.pi * (i + 0.5) / major
            cc = Vector((R * math.cos(tm), 0, R * math.sin(tm)))
            if axis == 'z':
                cc = Vector((cc.x, cc.z, cc.y))
            elif axis == 'x':
                cc = Vector((cc.z, cc.x, cc.y)) if False else Vector((0, R * math.cos(tm), R * math.sin(tm)))
            for j in range(minor):
                j2 = (j + 1) % minor
                quad = [grid[i][j], grid[i2][j], grid[i2][j2], grid[i][j2]]
                fc = sum(quad, Vector((0, 0, 0))) / 4.0
                out = (fc - cc).normalized()
                n = (quad[1] - quad[0]).cross(quad[2] - quad[0])
                if n.dot(out) < 0:
                    quad.reverse()
                faces.append(quad)
        self._emit_custom(faces, center, mat, rot, smooth=True)

    def add_sphere(self, center, radius, mat, scale=(1.0, 1.0, 1.0), segments=20, rings=12, rot=None):
        prof = []
        for i in range(rings + 1):
            ang = -math.pi / 2 + math.pi * i / rings
            prof.append((math.cos(ang) * radius, math.sin(ang) * radius))
        # Apply ellipsoid scale into profile? Non-uniform scale needs custom ring scaling; handle by post scaling points:
        self._ellipsoid(center, radius, scale, mat, segments, rings, rot)

    def _ellipsoid(self, center, radius, scale, mat, segments, rings, rot=None):
        grid = []
        for i in range(rings + 1):
            a = -math.pi / 2 + math.pi * i / rings
            ring = []
            for j in range(segments):
                t = 2 * math.pi * j / segments
                ring.append(Vector((math.cos(a) * math.cos(t) * radius * scale[0],
                                    math.sin(a) * radius * scale[1],
                                    math.cos(a) * math.sin(t) * radius * scale[2])))
            grid.append(ring)
        faces = []
        for i in range(rings):
            for j in range(segments):
                j2 = (j + 1) % segments
                q = [grid[i][j], grid[i][j2], grid[i + 1][j2], grid[i + 1][j]]
                dedup = []
                for p in q:
                    if all((p - d).length > 1e-7 for d in dedup):
                        dedup.append(p)
                if len(dedup) >= 3:
                    fc = sum(dedup, Vector((0, 0, 0))) / len(dedup)
                    n = (dedup[1] - dedup[0]).cross(dedup[2] - dedup[0])
                    if n.dot(fc) < 0:
                        dedup.reverse()
                    faces.append(dedup)
        self._emit_custom(faces, center, mat, rot, smooth=True)

    def add_tube(self, points, radius, mat, sides=10, closed=False):
        """Polyline swept circular tube in Three coords."""
        pts = [Vector(p) for p in points]
        rings = []
        prev_u = None
        for i, p in enumerate(pts):
            if closed:
                tang = (pts[(i + 1) % len(pts)] - pts[(i - 1) % len(pts)]).normalized()
            elif i == 0:
                tang = (pts[1] - pts[0]).normalized()
            elif i == len(pts) - 1:
                tang = (pts[-1] - pts[-2]).normalized()
            else:
                tang = (pts[i + 1] - pts[i - 1]).normalized()
            if prev_u is None:
                ref = Vector((0, 1, 0)) if abs(tang.y) < 0.9 else Vector((1, 0, 0))
                u = tang.cross(ref).normalized()
            else:
                u = (prev_u - tang * prev_u.dot(tang)).normalized()
            v = tang.cross(u).normalized()
            prev_u = u
            rings.append([p + (u * math.cos(2 * math.pi * k / sides) + v * math.sin(2 * math.pi * k / sides)) * radius
                          for k in range(sides)])
        faces = []
        nseg = len(pts) if closed else len(pts) - 1
        for i in range(nseg):
            i2 = (i + 1) % len(pts)
            for k in range(sides):
                k2 = (k + 1) % sides
                q = [rings[i][k], rings[i2][k], rings[i2][k2], rings[i][k2]]
                # Check orientation outward from centerline midpoint
                mid = (rings[i][k] + rings[i2][k]) * 0.5
                n = (q[1] - q[0]).cross(q[2] - q[0])
                if n.dot(mid - (pts[i] + pts[i2]) * 0.5) < 0:
                    q.reverse()
                faces.append(q)
        if not closed:
            faces.append(list(reversed(rings[0])))
            faces.append(rings[-1])
        self._emit_custom(faces, (0, 0, 0), mat, None, smooth=True)

    def _local(self, center):
        return Vector(center) - self.origin

    def build_object(self, name, location_three=None, rot_three=None, parent=None, keep_uv=False):
        """Build object whose world position is location_three and world rotation is rot_three.
        MeshBuilder geometry is specified in Three coordinates (usually world coords when origin_three=location_three).
        """
        bmesh.ops.remove_doubles(self.bm, verts=self.bm.verts, dist=0.0002)
        me = bpy.data.meshes.new(name + "_mesh")
        self.bm.to_mesh(me)
        self.bm.free()
        for m in self.mats:
            me.materials.append(m)
        if not keep_uv:
            uv_layer = me.uv_layers.new(name="UVMap")
            for poly in me.polygons:
                n = poly.normal
                ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
                for li in poly.loop_indices:
                    vi = me.loops[li].vertex_index
                    co = me.vertices[vi].co
                    if az >= ax and az >= ay:
                        uv = (co.x, co.y)
                    elif ay >= ax:
                        uv = (co.x, co.z)
                    else:
                        uv = (co.y, co.z)
                    uv_layer.data[li].uv = (uv[0] * 1.8, uv[1] * 1.8)
        obj = bpy.data.objects.new(name, me)
        bpy.context.collection.objects.link(obj)
        loc = Vector(location_three) if location_three is not None else self.origin
        R = rot_three if rot_three is not None else Matrix.Identity(4)
        M_world_bl = C4 @ (Matrix.Translation(loc) @ R) @ C4_INV
        if parent is not None:
            bpy.context.view_layer.update()
            obj.parent = parent
            obj.matrix_parent_inverse = Matrix.Identity(4)
            obj.matrix_basis = parent.matrix_world.inverted() @ M_world_bl
        else:
            obj.matrix_basis = M_world_bl
        bpy.context.view_layer.update()
        return obj


def axis_point(h, axis):
    if axis == 'y':
        return Vector((0, h, 0))
    if axis == 'z':
        return Vector((0, 0, h))
    return Vector((h, 0, 0))


def make_quad_object(name, center_three, right_three, up_three, width, height, mat, parent=None, normal_hint=None):
    """Create a single quad with clean UVs (u along right, v along up) and correct normal."""
    c = Vector(center_three)
    r = Vector(right_three).normalized() * (width / 2.0)
    u = Vector(up_three).normalized() * (height / 2.0)
    # p00 bottom-left (u=0,v=0), p10 bottom-right (u=1,v=0), p11 top-right (u=1,v=1), p01 top-left
    pts_three = [c - r - u, c + r - u, c + r + u, c - r + u]
    verts = [B(p) for p in pts_three]
    me = bpy.data.meshes.new(name + "_mesh")
    me.from_pydata(verts, [], [(0, 1, 2, 3)])
    uv_layer = me.uv_layers.new(name="UVMap")
    uvs = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
    for li in range(4):
        uv_layer.data[li].uv = uvs[li]
    me.materials.append(mat)
    me.polygons[0].use_smooth = False
    obj = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(obj)
    local_verts = [B(p - c) for p in pts_three]
    for v, lv in zip(me.vertices, local_verts):
        v.co = lv
    desired_bl = Matrix.Translation(B(c))
    if parent is not None:
        bpy.context.view_layer.update()
        obj.parent = parent
        obj.matrix_parent_inverse = Matrix.Identity(4)
        obj.matrix_basis = parent.matrix_world.inverted() @ desired_bl
    else:
        obj.matrix_basis = desired_bl
    bpy.context.view_layer.update()
    return obj


def make_grid_object(name, points_grid, uvs_grid, thickness, mat, origin_three, parent=None, smooth=True):
    """Create a quad-grid surface with explicit UVs and optional solidify thickness (Three units)."""
    nu = len(points_grid)
    nv = len(points_grid[0])
    origin = Vector(origin_three)
    verts = []
    uvs = []
    for i in range(nu):
        for j in range(nv):
            p = Vector(points_grid[i][j]) - origin
            verts.append(B(p))
            uvs.append(uvs_grid[i][j])
    faces = []
    for i in range(nu - 1):
        for j in range(nv - 1):
            a = i * nv + j
            b = (i + 1) * nv + j
            c = (i + 1) * nv + (j + 1)
            d = i * nv + (j + 1)
            faces.append((a, b, c, d))
    me = bpy.data.meshes.new(name + "_mesh")
    me.from_pydata(verts, [], faces)
    me.materials.append(mat)
    uv_layer = me.uv_layers.new(name="UVMap")
    for poly in me.polygons:
        poly.use_smooth = smooth
        for li in poly.loop_indices:
            uv_layer.data[li].uv = uvs[me.loops[li].vertex_index]
    if thickness and thickness > 0:
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.solidify(bm, geom=list(bm.faces), thickness=thickness)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        bm.to_mesh(me)
        bm.free()
    obj = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(obj)
    desired_bl = Matrix.Translation(B(origin))
    if parent is not None:
        bpy.context.view_layer.update()
        obj.parent = parent
        obj.matrix_parent_inverse = Matrix.Identity(4)
        obj.matrix_basis = parent.matrix_world.inverted() @ desired_bl
    else:
        obj.matrix_basis = desired_bl
    bpy.context.view_layer.update()
    return obj
