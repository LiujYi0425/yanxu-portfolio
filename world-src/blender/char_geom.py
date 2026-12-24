"""Geometry, material and curve helpers for PRISM 3D heroine (Blender 5.2 Python).
Coordinate convention: Blender Z-up, character faces -Y, character left is +X.
Mesh vertices are authored in character/world coordinates with object matrix = Identity.
"""
import bpy
import math
import numpy as np
from mathutils import Vector, Matrix, Quaternion

TEX_DIR = 'D:/PRISM-World-Lab/runtime/model-textures'


def catmull_rom(p0, p1, p2, p3, t):
    t2, t3 = t * t, t * t * t
    return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)


def interp_profile(profile, z):
    """profile: sorted list of (z, val_tuple_or_scalar). Catmull-Rom in z."""
    zs = [p[0] for p in profile]
    if z <= zs[0]:
        v = profile[0][1]
        return v if isinstance(v, (tuple, list)) else float(v)
    if z >= zs[-1]:
        v = profile[-1][1]
        return v if isinstance(v, (tuple, list)) else float(v)
    idx = 0
    for i in range(len(zs) - 1):
        if zs[i] <= z <= zs[i + 1]:
            idx = i
            break
    t = (z - zs[idx]) / max(1e-9, (zs[idx + 1] - zs[idx]))
    v0 = profile[max(0, idx - 1)][1]
    v1 = profile[idx][1]
    v2 = profile[idx + 1][1]
    v3 = profile[min(len(profile) - 1, idx + 2)][1]
    if isinstance(v1, (tuple, list)):
        return tuple(catmull_rom(a, b, c, d, t) for a, b, c, d in zip(v0, v1, v2, v3))
    return catmull_rom(v0, v1, v2, v3, t)


def bezier_cubic(p0, p1, p2, p3, n):
    p0, p1, p2, p3 = [Vector(p) for p in (p0, p1, p2, p3)]
    pts = []
    for i in range(n):
        t = i / (n - 1)
        s = 1 - t
        pts.append(p0 * (s ** 3) + p1 * (3 * s * s * t) + p2 * (3 * s * t * t) + p3 * (t ** 3))
    return pts


def smooth_path(control_pts, samples_per_seg=8):
    """Catmull-Rom spline through list of Vector control points."""
    pts = [Vector(p) for p in control_pts]
    out = []
    n = len(pts)
    for i in range(n - 1):
        p0 = pts[max(0, i - 1)]
        p1 = pts[i]
        p2 = pts[i + 1]
        p3 = pts[min(n - 1, i + 2)]
        cnt = samples_per_seg if i < n - 2 else samples_per_seg + 1
        for k in range(cnt):
            if i < n - 2 and k == samples_per_seg:
                continue
            t = k / samples_per_seg
            out.append(catmull_rom(p0, p1, p2, p3, t) if not isinstance(p1, float) else p1)
    return out


def parallel_frames(pts):
    """Compute twist-free tangent/normal/binormal frames along polyline."""
    frames = []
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
            if n.length < 1e-6:
                n = Vector((1, 0, 0))
            n.normalize()
        b = t.cross(n).normalized()
        frames.append((t, n, b))
        prev_n = n
    return frames


def make_obj(name, verts, faces, uvs=None, vcols=None, mats=None, mat_indices=None, vgroups=None, smooth=True):
    mesh = bpy.data.meshes.new(name + '_mesh')
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)

    if uvs is not None:
        uv_layer = mesh.uv_layers.new(name='UVMap')
        for poly in mesh.polygons:
            for li in poly.loop_indices:
                vi = mesh.loops[li].vertex_index
                uv_layer.data[li].uv = uvs[vi]

    if vcols is not None:
        ca = mesh.color_attributes.new(name='Col', type='FLOAT_COLOR', domain='POINT')
        for i, c in enumerate(vcols):
            if len(c) == 3:
                ca.data[i].color = (c[0], c[1], c[2], 1.0)
            else:
                ca.data[i].color = c

    if mats is not None:
        if not isinstance(mats, (list, tuple)):
            mats = [mats]
        for m in mats:
            mesh.materials.append(m)

    if mat_indices is not None:
        for poly, mi in zip(mesh.polygons, mat_indices):
            poly.material_index = mi

    for poly in mesh.polygons:
        poly.use_smooth = smooth

    if vgroups:
        for bname, weights in vgroups.items():
            vg = obj.vertex_groups.new(name=bname)
            for vi, w in weights:
                if w > 1e-5:
                    vg.add([int(vi)], float(min(1.0, max(0.0, w))), 'REPLACE')
    return obj


def apply_solidify(obj, thickness=0.002, offset=0.0):
    bpy.context.view_layer.objects.active = obj
    mod = obj.modifiers.new(name='Solidify', type='SOLIDIFY')
    mod.thickness = thickness
    mod.offset = offset
    mod.use_even_offset = True
    bpy.ops.object.modifier_apply(modifier=mod.name)
    for p in obj.data.polygons:
        p.use_smooth = True


def apply_bevel_mesh(obj, width=0.003, segments=2):
    bpy.context.view_layer.objects.active = obj
    mod = obj.modifiers.new(name='Bevel', type='BEVEL')
    mod.width = width
    mod.segments = segments
    mod.limit_method = 'ANGLE'
    mod.angle_limit = math.radians(38)
    bpy.ops.object.modifier_apply(modifier=mod.name)
    for p in obj.data.polygons:
        p.use_smooth = True


def join_objects(objs, name):
    objs = [o for o in objs if o is not None]
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    objs[0].name = name
    objs[0].data.name = name + '_mesh'
    return objs[0]


def loft_closed(name, rings, uvs_param=None, closed_loop=True, cap_bottom=True, cap_top=True, **kw):
    """rings: list of lists of Vector (each ring has N points in same cyclic order).
    uvs_param: None (auto planar/pipe UV) or custom per-vertex uv list."""
    verts = []
    N = len(rings[0])
    for r in rings:
        verts.extend([tuple(v) for v in r])
    faces = []
    nR = len(rings)
    for i in range(nR - 1):
        for j in range(N if closed_loop else N - 1):
            j2 = (j + 1) % N
            a = i * N + j
            b = i * N + j2
            c = (i + 1) * N + j2
            d = (i + 1) * N + j
            faces.append((a, b, c, d))
    if cap_bottom:
        faces.append(tuple(reversed([j for j in range(N)])))
    if cap_top:
        faces.append(tuple([(nR - 1) * N + j for j in range(N)]))
    if uvs_param is None:
        uvs = []
        for i in range(nR):
            v = i / max(1, nR - 1)
            for j in range(N):
                u = j / N
                uvs.append((u, v))
    else:
        uvs = uvs_param
    return make_obj(name, verts, faces, uvs=uvs, **kw)


def tube_along_curve(name, pts, radii_xy, sides=8, thickness_ratio=0.5, cap=True, **kw):
    """Tapered elliptical tube along pts with width=radii_xy[i] and thickness=radii_xy[i]*thickness_ratio."""
    frames = parallel_frames(pts)
    rings = []
    for i, p in enumerate(pts):
        t, n, b = frames[i]
        w = radii_xy[i] if isinstance(radii_xy, (list, tuple)) else radii_xy
        h = w * thickness_ratio
        ring = []
        for j in range(sides):
            a = 2 * math.pi * j / sides
            # n is binormal-ish width dir, b other axis; flatten cross section
            ring.append(p + b * (math.cos(a) * w) + n * (math.sin(a) * h))
        rings.append(ring)
    return loft_closed(name, rings, closed_loop=True, cap_bottom=cap, cap_top=cap, **kw)


def ribbon_along_curve(name, pts, widths, normal_hint=(0, 1, 0), **kw):
    """Flat ribbon strip (open surface, call apply_solidify after) with UV u across width, v along length."""
    verts = []
    uvs = []
    frames = parallel_frames(pts)
    nh = Vector(normal_hint).normalized()
    n = len(pts)
    for i, p in enumerate(pts):
        t = frames[i][0]
        side = t.cross(nh)
        if side.length < 1e-5:
            side = Vector((1, 0, 0))
        side.normalize()
        w = widths[i]
        verts.append(tuple(p - side * w * 0.5))
        verts.append(tuple(p + side * w * 0.5))
        v = i / max(1, n - 1)
        uvs.append((0.0, v))
        uvs.append((1.0, v))
    faces = []
    for i in range(n - 1):
        a = i * 2
        faces.append((a, a + 1, a + 3, a + 2))
    return make_obj(name, verts, faces, uvs=uvs, **kw)


def sphere_uv(name, center, radius, seg_u=32, seg_v=20, custom_uv=None, **kw):
    """UV sphere; if custom_uv is a function(local_unit_vec)->(u,v), uses that for UV mapping."""
    verts = []
    uvs = []
    center = Vector(center)
    for i in range(seg_v + 1):
        v = i / seg_v
        phi = -math.pi / 2 + v * math.pi
        for j in range(seg_u + 1):
            u = j / seg_u
            th = u * 2 * math.pi
            dirv = Vector((math.cos(phi) * math.sin(th), -math.cos(phi) * math.cos(th), math.sin(phi)))
            # th=0 is front (-Y)
            verts.append(tuple(center + dirv * radius))
            if custom_uv:
                uvs.append(custom_uv(dirv))
            else:
                uvs.append((u, v))
    faces = []
    stride = seg_u + 1
    for i in range(seg_v):
        for j in range(seg_u):
            a = i * stride + j
            faces.append((a, a + 1, a + stride + 1, a + stride))
    return make_obj(name, verts, faces, uvs=uvs, **kw)


def pbr_material(name, color=(0.8, 0.8, 0.8), metallic=0.0, roughness=0.5, tex_path=None, alpha=1.0,
                 sheen=0.0, sheen_color=(1, 1, 1), coat=0.0, transmission=0.0, ior=1.45,
                 emission=None, emission_strength=0.0, use_vertex_color=False, thin_film=0.0,
                 subsurface=0.0, normal_tex=None, rough_tex=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get('Principled BSDF') or next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if bsdf is None:
        bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Base Color'].default_value = (*color, 1.0)
    bsdf.inputs['Metallic'].default_value = metallic
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['IOR'].default_value = ior
    bsdf.inputs['Alpha'].default_value = alpha
    bsdf.inputs['Sheen Weight'].default_value = sheen
    bsdf.inputs['Sheen Roughness'].default_value = 0.45
    bsdf.inputs['Sheen Tint'].default_value = (*sheen_color, 1.0)
    bsdf.inputs['Coat Weight'].default_value = coat
    bsdf.inputs['Coat Roughness'].default_value = 0.06
    bsdf.inputs['Transmission Weight'].default_value = transmission
    if subsurface > 0:
        bsdf.inputs['Subsurface Weight'].default_value = subsurface
        bsdf.inputs['Subsurface Radius'].default_value = (1.0, 0.42, 0.28)
        bsdf.inputs['Subsurface Scale'].default_value = 0.008
    if emission is not None and emission_strength > 0:
        bsdf.inputs['Emission Color'].default_value = (*emission, 1.0)
        bsdf.inputs['Emission Strength'].default_value = emission_strength
    if thin_film > 0:
        bsdf.inputs['Thin Film Thickness'].default_value = thin_film

    if use_vertex_color:
        vc = nt.nodes.new('ShaderNodeVertexColor')
        vc.layer_name = 'Col'
        if tex_path:
            # multiply tex with vertex color via Mix
            img = bpy.data.images.load(tex_path, check_existing=True)
            tex = nt.nodes.new('ShaderNodeTexImage')
            tex.image = img
            mix = nt.nodes.new('ShaderNodeMix')
            mix.data_type = 'RGBA'
            mix.blend_type = 'MULTIPLY'
            mix.inputs['Factor'].default_value = 1.0
            nt.links.new(tex.outputs['Color'], mix.inputs['A'])
            nt.links.new(vc.outputs['Color'], mix.inputs['B'])
            nt.links.new(mix.outputs['Result'], bsdf.inputs['Base Color'])
        else:
            nt.links.new(vc.outputs['Color'], bsdf.inputs['Base Color'])
    elif tex_path:
        img = bpy.data.images.load(tex_path, check_existing=True)
        tex = nt.nodes.new('ShaderNodeTexImage')
        tex.image = img
        nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])

    if normal_tex:
        img = bpy.data.images.load(normal_tex, check_existing=True)
        img.colorspace_settings.name = 'Non-Color'
        tex = nt.nodes.new('ShaderNodeTexImage')
        tex.image = img
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nm.inputs['Strength'].default_value = 0.8
        nt.links.new(tex.outputs['Color'], nm.inputs['Color'])
        nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])

    if alpha < 1.0:
        mat.surface_render_method = 'BLENDED'
        if hasattr(mat, 'use_transparency_overlap'):
            mat.use_transparency_overlap = False
    return mat
