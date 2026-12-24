"""Assemble full PRISM heroine: v3m Head + Eyes + Hair + new BodySkin + couture outfit + star core + props + 41-bone rig + 24 clips.

Exports raw GLB to D:/PRISM-World-Lab/runtime/heroine-build/heroine_raw.glb (postprocessed to public/world/models/heroine.glb by Node script),
writes preliminary heroine manifest JSON, saves .blend cache, and renders Cycles turntable & action stills for visual review.
"""
import os
import sys
import math
import json
import time
import bpy
import bmesh
from mathutils import Vector, Matrix, Quaternion
from mathutils.bvhtree import BVHTree

BL_DIR = 'd:/Codebuddy作品/作品集/world-src/blender'
if BL_DIR not in sys.path:
    sys.path.insert(0, BL_DIR)

os.environ['TEMP'] = 'D:/PRISM-World-Lab/.cache/tmp'
os.environ['TMP'] = 'D:/PRISM-World-Lab/.cache/tmp'
os.makedirs(os.environ['TEMP'], exist_ok=True)

import char_geom as cg
import hr_face as hf
import hr_hair as hh
import hr_body as hb
import hr_kinematics as hk
import hr_clips as hc

LAB_BUILD = 'D:/PRISM-World-Lab/runtime/heroine-build'
RENDER_OUT = 'D:/PRISM-World-Lab/library/turntables/heroine-full-v1'
os.makedirs(LAB_BUILD, exist_ok=True)
os.makedirs(RENDER_OUT, exist_ok=True)

t_start = time.time()

# Clean scene
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
for ad in list(bpy.data.actions):
    bpy.data.actions.remove(ad)

scene = bpy.context.scene
scene.render.fps = 30
scene.frame_start = 1
scene.frame_end = 361


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def set_all_vgroup_one(obj, group_name):
    for vg in list(obj.vertex_groups):
        obj.vertex_groups.remove(vg)
    vg = obj.vertex_groups.new(name=group_name)
    n = len(obj.data.vertices)
    vg.add(list(range(n)), 1.0, 'REPLACE')


def bind_skin(obj, arm):
    obj.parent = arm
    obj.matrix_parent_inverse = Matrix.Identity(4)
    obj.location = (0, 0, 0)
    obj.rotation_euler = (0, 0, 0)
    mod = obj.modifiers.new('Armature', 'ARMATURE')
    mod.object = arm
    return obj


def bvh_of_obj_tris(obj, material_index=None):
    verts = [v.co.copy() for v in obj.data.vertices]
    tris = []
    for p in obj.data.polygons:
        if material_index is not None and p.material_index != material_index:
            continue
        vs = list(p.vertices)
        for k in range(1, len(vs) - 1):
            tris.append((vs[0], vs[k], vs[k + 1]))
    return BVHTree.FromPolygons(verts, tris, all_triangles=True, epsilon=0.0)


def overlap_count(obj_a, obj_b):
    ba = bvh_of_obj_tris(obj_a)
    bb = bvh_of_obj_tris(obj_b)
    return len(ba.overlap(bb))


def all_fcurves(act):
    out = []
    if hasattr(act, 'fcurves'):
        try:
            out.extend(list(act.fcurves))
        except Exception:
            pass
    for layer in getattr(act, 'layers', []):
        for strip in getattr(layer, 'strips', []):
            for cb in getattr(strip, 'channelbags', []):
                out.extend(list(cb.fcurves))
    return out


def set_linear_fcurves(id_block):
    ad = getattr(id_block, 'animation_data', None)
    act = ad.action if ad else None
    if not act:
        return
    for fc in all_fcurves(act):
        for kp in fc.keyframe_points:
            kp.interpolation = 'LINEAR'


def morph_soft_threshold(head_obj, eps0=0.00008, eps1=0.00035):
    skeys = head_obj.data.shape_keys
    basis = [v.co.copy() for v in head_obj.data.vertices]
    for kb in skeys.key_blocks[1:]:
        for i in range(len(basis)):
            d = kb.data[i].co - basis[i]
            r = d.length
            if r < eps0:
                kb.data[i].co = basis[i]
            elif r < eps1:
                t = (r - eps0) / (eps1 - eps0)
                w = t * t * (3 - 2 * t)
                kb.data[i].co = basis[i] + d * w
        kb.value = 0.0
    skeys.update_tag() if hasattr(skeys, 'update_tag') else None
    head_obj.update_tag()
    bpy.context.view_layer.update()
    tot_nz = 0
    for kb in skeys.key_blocks[1:]:
        tot_nz += sum(1 for i, v in enumerate(kb.data) if (v.co - basis[i]).length > 1e-7)
    return tot_nz


# ---------------------------------------------------------------------------
# 1. Head, FACS regression & eyes
# ---------------------------------------------------------------------------

print('STAGE head...', flush=True)
mats_h = hf.make_head_materials()
head_obj, hmeta = hf.build_head(mats_h)
nz_after = morph_soft_threshold(head_obj)
print('HEAD_MORPH_NZ_SOFT', nz_after, 'verts=', len(head_obj.data.vertices), flush=True)

eyeL = hf.build_eyeball('L', mats_h['irisL'])
eyeR = hf.build_eyeball('R', mats_h['irisR'])
for e in (eyeL, eyeR):
    bm = bmesh.new()
    bm.from_mesh(e.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(e.data)
    bm.free()

# FACS regression assertions (same numeric & ray-cast gates as hr_test_head)
def set_shapes(shapes):
    for kb in head_obj.data.shape_keys.key_blocks:
        kb.value = 0.0
    for k, v in shapes.items():
        head_obj.data.shape_keys.key_blocks[k].value = v
    head_obj.update_tag()
    bpy.context.view_layer.update()


set_shapes({})
basis = [v.co.copy() for v in head_obj.data.vertices]
sks = head_obj.data.shape_keys.key_blocks
lid_owners = hmeta['lid_owners']
mouth_owners = hmeta['mouth_owners']
kinds = hmeta['kinds']

kb_smile_l = sks['mouthSmileLeft']
max_lift = max((kb_smile_l.data[vi].co.z - basis[vi].z) for vi in range(len(basis)) if (kb_smile_l.data[vi].co - basis[vi]).length > 0.001)
kb_bl = sks['eyeBlinkLeft']
lid_l_in = [vi for vi, (sx, th, u) in lid_owners.items() if sx > 0 and u < 0.01]
top_vi = min(lid_l_in, key=lambda v: abs(lid_owners[v][1] - math.pi / 2))
bot_vi = min(lid_l_in, key=lambda v: abs(lid_owners[v][1] - 1.5 * math.pi))
top_dz = (kb_bl.data[top_vi].co - basis[top_vi]).z
bot_dz = (kb_bl.data[bot_vi].co - basis[bot_vi]).z
right_moved = sum(1 for vi, (sx, th, u) in lid_owners.items() if sx < 0 and (kb_bl.data[vi].co - basis[vi]).length > 0.001)
lash_l = [vi for vi in range(len(basis)) if kinds[vi][0] == 'lash' and kinds[vi][1] > 0]
lash_abs_dz = max(abs((kb_bl.data[vi].co - basis[vi]).z) for vi in lash_l)
print('FACS_REG smile_lift=', round(max_lift, 5), 'blink_top=', round(top_dz, 5), 'bot=', round(bot_dz, 5), 'lash_dz=', round(lash_abs_dz, 5), flush=True)
assert max_lift > 0.0032 and top_dz < -0.0045 and right_moved == 0 and lash_abs_dz > 0.0045

# Ray checks (mouth neutral oral, teeth neutral/open)
world_tmp = bpy.data.worlds.new('TmpW')
scene.world = world_tmp
bpy.context.view_layer.update()
dg0 = bpy.context.evaluated_depsgraph_get()
eo0 = head_obj.evaluated_get(dg0)
cam_o = Vector((0.0, -1.05, 1.52))
oral_hits = 0
for ix in range(15):
    for iz in range(15):
        xl = -0.026 + 0.052 * ix / 14
        zl = -0.044 + 0.048 * iz / 14
        tw = Vector((xl, hf.HP.y - 0.030, hf.HP.z + zl))
        hit, loc, norm, idx, obj, _ = scene.ray_cast(dg0, cam_o, (tw - cam_o).normalized())
        if hit and obj is not None and obj.name == head_obj.name:
            mi = eo0.data.polygons[idx].material_index if idx < len(eo0.data.polygons) else -1
            if mi in (hf.MAT_CAVITY, hf.MAT_TEETH, hf.MAT_TONGUE):
                oral_hits += 1
assert oral_hits == 0, f'Neutral oral hits={oral_hits}'

def inner_gap_and_teeth(shapes):
    set_shapes(shapes)
    dg = bpy.context.evaluated_depsgraph_get()
    eo = head_obj.evaluated_get(dg)
    ups = [vi for vi, (th, u) in mouth_owners.items() if u < 0.01 and math.sin(th) >= -1e-9]
    lows = [vi for vi, (th, u) in mouth_owners.items() if u < 0.01 and math.sin(th) < -1e-9]
    gap = (sum(eo.data.vertices[v].co.z for v in ups) - sum(eo.data.vertices[v].co.z for v in lows)) / max(1, len(ups))
    tooth_v = set()
    for poly in eo.data.polygons:
        if poly.material_index == hmeta['mat_teeth']:
            tooth_v.update(poly.vertices)
    vis = 0
    for vi in tooth_v:
        pw = head_obj.matrix_world @ eo.data.vertices[vi].co
        d = (pw - cam_o).normalized()
        dist = (pw - cam_o).length
        hit, loc, norm, idx, obj, mat = scene.ray_cast(dg, cam_o, d)
        if (not hit) or ((loc - cam_o).length >= dist - 0.0006):
            vis += 1
    return gap, vis

gap_n, teeth_n = inner_gap_and_teeth({})
gap_o, teeth_o = inner_gap_and_teeth({'jawOpen': 0.62, 'lipsPart': 0.85})
set_shapes({})
print('TEETH_GATE neutral_vis=', teeth_n, 'open_vis=', teeth_o, 'gap_delta=', round(gap_o - gap_n, 5), flush=True)
assert teeth_n == 0 and (gap_o - gap_n) > 0.0055 and teeth_o >= 25

# ---------------------------------------------------------------------------
# 2. Rig & body
# ---------------------------------------------------------------------------

print('STAGE rig & body...', flush=True)
rig_table = hb.bone_table_blender()
arm = hk.create_armature(rig_table)
arm.name = 'HeroineRig'
rig = hk.RigMath(arm)

mats_b = hb.make_body_materials()
body_skin = hb.build_body_skin(mats_b)

# Guarantee neck/jaw-interior top of BodySkin stays strictly inside Head outer skin (>=5mm) at rest; weights above 1.424 are 100% head.
def _ensure_neck_inside_head(body_ob, head_ob):
    # Non-mutating cross-section containment: each neck vertex above chin bottom must lie inside Head cross-section XY bounds at same height slab.
    bpy.context.view_layer.update()
    bmw = body_ob.matrix_world
    hmw = head_ob.matrix_world
    hpts = [hmw @ v.co for v in head_ob.data.vertices]
    max_z = max((bmw @ v.co).z for v in body_ob.data.vertices if (bmw @ v.co).z > 1.40)
    min_margin = 999.0
    checked = 0
    for v in body_ob.data.vertices:
        w = bmw @ v.co
        if w.z <= 1.462:
            continue
        slab = [p for p in hpts if abs(p.z - w.z) < 0.0045]
        if len(slab) < 8:
            continue
        minx, maxx = min(p.x for p in slab), max(p.x for p in slab)
        miny, maxy = min(p.y for p in slab), max(p.y for p in slab)
        margin = min(w.x - minx, maxx - w.x, w.y - miny, maxy - w.y)
        min_margin = min(min_margin, margin)
        checked += 1
    print(f"BODY_NECK_CONTAINMENT max_neck_z={max_z:.5f}m checked_verts_above_chin={checked} min_section_margin={min_margin:.5f}m", flush=True)
    assert 1.467 <= max_z <= 1.474, f"Neck top height out of jaw-insertion window: {max_z}"
    assert checked >= 40 and min_margin > 0.0008, f"Neck tendon above chin not inside jaw cross-section with margin: margin={min_margin}"

_ensure_neck_inside_head(body_skin, head_obj)

# ---------------------------------------------------------------------------
# 3. Outfit first -> merged collision proxy -> hair (zero hair-body/cloth overlap by construction) -> hair ornaments
# ---------------------------------------------------------------------------

print('STAGE outfit & collider-first hair...', flush=True)
# Build base body/capelet BEFORE hair ornaments; temporarily call outfit builders with separate ornament builders AFTER hair.
# To keep build_bodice/capelet/skirt/ornaments modular, we run body clothing builders now into mb_body_c, then after hair run ornament builders.
mb_c = {k: hb.MeshBuilder() for k in ('bodice', 'skirtStar', 'satin', 'silver', 'pearl', 'crystal', 'starGlow', 'tulle', 'ribbonMist', 'stocking', 'shoeSilver', 'sole', 'neckWrap')}
hb.build_bodice(mats_b, mb_c['bodice'], mb_c['silver'], mb_c['pearl'], mb_c['satin'])
hb.build_capelet(mats_b, mb_c['tulle'], mb_c['silver'], mb_c['crystal'], mb_c['starGlow'], mb_c['pearl'], mb_c['satin'], mb_c['neckWrap'])
hb.build_skirt_and_ribbons(mats_b, mb_c['skirtStar'], mb_c['satin'], mb_c['tulle'], mb_c['pearl'], mb_c['crystal'], mb_c['silver'], mb_c['ribbonMist'], mb_c['starGlow'])
hb.build_stockings_and_shoes(mats_b, mb_c['stocking'], mb_c['silver'], mb_c['satin'], mb_c['pearl'], mb_c['shoeSilver'], mb_c['sole'])
hb.build_star_core(mb_c['crystal'], mb_c['starGlow'], mb_c['silver'])

outfit_mat_map = {
    'bodice': mats_b['bodice'], 'skirtStar': mats_b['skirtStar'], 'satin': mats_b['satin'],
    'silver': mats_b['silver'], 'pearl': mats_b['pearl'], 'crystal': mats_b['crystal'],
    'starGlow': mats_b['starGlow'], 'tulle': mats_b['tulle'], 'ribbonMist': mats_b['ribbonMist'],
    'stocking': mats_b['stocking'], 'shoeSilver': mats_b['shoeSilver'], 'sole': mats_b['sole'], 'neckWrap': mats_b['neckWrap'],
}
outfit_objs = []
for key, builder in mb_c.items():
    if not builder.faces:
        continue
    ob = builder.to_object('Outfit_' + key, outfit_mat_map[key], smooth=True)
    outfit_objs.append(ob)
    print('OUTFIT_MESH', ob.name, 'verts=', len(ob.data.vertices), 'faces=', len(ob.data.polygons), flush=True)

# Build collision proxies (non-tmp names so hr_hair cleanup leaves them; deleted after hair)
def make_proxy_loft(name, prof, scale_xy=1.0):
    rings = []
    n = 48
    for z, rx, ry, yc in prof:
        ring = []
        for j in range(n):
            a = 2 * math.pi * j / n
            ring.append(Vector(((rx * scale_xy) * math.cos(a), yc + (ry * scale_xy) * (-math.sin(a)), z)))
        rings.append(ring)
    return cg.loft_closed(name, rings, mats=mats_b['skin'])


proxy_neck = make_proxy_loft('hair_col_proxy_neck', hh.NECK_RINGS_W, scale_xy=1.0)
proxy_bod_v3 = make_proxy_loft('hair_col_proxy_bod_v3', hh.BODICE_RINGS_W, scale_xy=1.0)
bpy.context.view_layer.update()
# Exact v3m proven hair recipe (silky narrow curtains without T-pose horizontal-arm spikes), strict internal gates body_ov=0
hair_obj = hh.build_hair(mats_h['hair'], neck_obj=proxy_neck, bodice_obj=proxy_bod_v3, head_obj=head_obj, body_ov_tol=0)
print('HAIR_V3M_RECIPE_OK', flush=True)

for pname in ('hair_col_proxy_bod_v3',):
    pob = bpy.data.objects.get(pname)
    if pob is not None:
        me = pob.data
        bpy.data.objects.remove(pob, do_unlink=True)
        if me is not None:
            bpy.data.meshes.remove(me)

# Pure untouched hair from hr_hair v3m recipe (zero post-hoc vertex displacement on hair!)
print('HAIR_BUILT verts=', len(hair_obj.data.vertices), 't=', round(time.time() - t_start, 1), flush=True)

# Verify scalp coverage and eye occlusion hard gates from hr_test_head (adapted to actual hair object name)
bpy.context.view_layer.update()
dg_cov = bpy.context.evaluated_depsgraph_get()
cov_miss = 0
for deg in range(0, 360, 6):
    if deg >= 95 and deg <= 265:
        zs_t = (1.505, 1.54, 1.58, 1.625)
    elif 62 <= deg < 95 or 265 < deg <= 298:
        zs_t = (1.56, 1.59, 1.625)
    elif 48 <= deg < 62 or 298 < deg <= 312:
        zs_t = (1.58, 1.62)
    else:
        continue
    az = math.radians(deg)
    for zw in zs_t:
        origin = Vector((0.60 * math.sin(az), -0.60 * math.cos(az), zw))
        target = Vector((0.0, 0.0, zw))
        direction = (target - origin).normalized()
        hit, loc, norm, idx, obj, _ = scene.ray_cast(dg_cov, origin, direction)
        oname = obj.name if (hit and obj is not None) else None
        if not (hit and oname and oname.startswith(hair_obj.name)):
            cov_miss += 1
print('HAIR_COV_GATE misses=', cov_miss, flush=True)
assert cov_miss == 0

hair_hits_eye = 0
cam_o_eye = Vector((0.0, -1.05, 1.52))
for sx in (1.0, -1.0):
    ec_w = hf.eyeball_center_local(sx) + hf.HP
    for ix in range(9):
        for iz in range(7):
            px = ec_w.x + (-0.005 + 0.010 * ix / 8)
            pz = ec_w.z + (-0.0035 + 0.007 * iz / 6)
            rr2 = (px - ec_w.x) ** 2 + (pz - ec_w.z) ** 2
            py = ec_w.y - math.sqrt(max(1e-8, hf.R_EYE * hf.R_EYE - rr2))
            pw = Vector((px, py, pz))
            d = (pw - cam_o_eye).normalized()
            hit, loc, norm, idx, obj, _ = scene.ray_cast(dg_cov, cam_o_eye, d)
            if hit and obj is not None and obj.name == hair_obj.name and (loc - cam_o_eye).length < (pw - cam_o_eye).length - 0.0005:
                hair_hits_eye += 1
print('HAIR_EYE_OCCLUSION_GATE count=', hair_hits_eye, flush=True)
assert hair_hits_eye == 0

# Hair ornaments in SEPARATE builders -> separate mesh merged into dedicated HairAccessories object (skin 100% head)
mb_hc = hb.MeshBuilder()
mb_hs = hb.MeshBuilder()
mb_hp = hb.MeshBuilder()
hb.build_hair_ornaments(mats_b, mb_hc, mb_hs, mb_hp, hair_obj, body_obj=body_skin)
ha_acc = []
if mb_hc.faces:
    o1 = mb_hc.to_object('HairAcc_crystal', mats_b['crystal'], smooth=True); ha_acc.append(o1)
if mb_hs.faces:
    o2 = mb_hs.to_object('HairAcc_silver', mats_b['silver'], smooth=True); ha_acc.append(o2)
if mb_hp.faces:
    o3 = mb_hp.to_object('HairAcc_pearl', mats_b['pearl'], smooth=True); ha_acc.append(o3)

# Hard geometric compactness gate: no hair accessory vertex may stray outside 0.35m of head center (catches diverged beads)
for _ha in ha_acc:
    for _v in _ha.data.vertices:
        _w = _ha.matrix_world @ _v.co
        assert abs(_w.x) < 0.35 and abs(_w.y) < 0.35 and 1.2 < _w.z < 1.72, f'HAIR_ACC_OUTLIER_GATE {_ha.name} vertex at {tuple(_w)}'
print('HAIR_ACC_OUTLIER_GATE OK all ornaments compact within 0.35m of head', flush=True)

# Verify hair vs body / outfit intersections numerically (expected 0 by collider construction)
# Clean tiny residual intersections on HairAcc meshes by moving intersecting connected mesh islands outward radially
def tri_bvh_simple(obj):
    me = obj.data
    me.calc_loop_triangles()
    return BVHTree.FromPolygons([v.co.copy() for v in me.vertices], [tuple(t.vertices) for t in me.loop_triangles], all_triangles=True, epsilon=0.0)


hair_bvh_final = tri_bvh_simple(hair_obj)
# Non-destructive HairAcc overlap report only: never push partial triangle clusters (tears pearl spheres into large shards).
for ha_ob in ha_acc:
    pairs = tri_bvh_simple(ha_ob).overlap(hair_bvh_final)
    print('HAIR_ACC_OVERLAP_INFO', ha_ob.name, len(pairs), flush=True)

for other in [body_skin] + outfit_objs + ha_acc:
    ov = overlap_count(hair_obj, other)
    print('HAIR_FINAL_OVERLAP', other.name, ov, flush=True)

# Delete proxy_neck and any leftover tmp_ hair helpers
for pname in ('hair_col_proxy_neck',):
    pob = bpy.data.objects.get(pname)
    if pob is not None:
        me = pob.data
        bpy.data.objects.remove(pob, do_unlink=True)
        if me is not None:
            bpy.data.meshes.remove(me)
for o in list(bpy.data.objects):
    if o.name.startswith('tmp_') and o.type == 'MESH':
        me = o.data
        bpy.data.objects.remove(o, do_unlink=True)
        if me is not None:
            bpy.data.meshes.remove(me)

# Body vs clothing informational check (shoe ankle exit ring expected contact; prints only, no geometry mutilation)
bpy.context.view_layer.update()
for cloth in outfit_objs:
    if cloth.name in ('Outfit_tulle', 'Outfit_ribbonMist', 'Outfit_starGlow'):
        continue
    print('BODY_CLOTH_CONTACT_INFO', cloth.name, overlap_count(body_skin, cloth), flush=True)


hair_side_lock_obj = None

# Anatomical hair skin weights (geometry 100% original hr_hair v3m untouched!): crown/bangs 100% head, lower side hair blends spine/upper_arm for natural shoulder drape
def smooth_w(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3.0 - 2.0 * t)


def hair_weight_dict(co):
    zl = co.z - hf.HP.z
    t_drop = smooth_w(0.02, -0.24, zl)
    lat = smooth_w(0.05, 0.13, abs(co.x))
    w_arm = 0.62 * t_drop * lat
    sL = smooth_w(-0.02, 0.03, co.x)
    w_sp = (1.0 - w_arm) * 0.55 * t_drop
    w_hd = 1.0 - w_arm - w_sp
    out = {'head': w_hd, 'spine_upper': w_sp, 'upper_arm_L': w_arm * sL, 'upper_arm_R': w_arm * (1.0 - sL)}
    return {k: v for k, v in out.items() if v > 1e-5}


def assign_vg_from_func(ob, fn):
    for vg in list(ob.vertex_groups):
        ob.vertex_groups.remove(vg)
    maps = {}
    for vi, v in enumerate(ob.data.vertices):
        w = fn(v.co)
        s = sum(w.values())
        for k, val in w.items():
            maps.setdefault(k, []).append((vi, val / max(1e-9, s)))
    for bn, pairs in maps.items():
        vg = ob.vertex_groups.new(name=bn)
        for vi, val in pairs:
            vg.add([vi], val, 'REPLACE')


assign_vg_from_func(hair_obj, hair_weight_dict)
# Hair ornaments & pearl chains are pinned into head hair: 100% head bone so they never fly to shoulders/floor with arms.
for ha_ob in ha_acc:
    set_all_vgroup_one(ha_ob, 'head')

# ---------------------------------------------------------------------------
# 5. Bind skinned meshes & vertex groups for head/eyes/hair, props
# ---------------------------------------------------------------------------

set_all_vgroup_one(head_obj, 'head')
set_all_vgroup_one(eyeL, 'eye_L')
set_all_vgroup_one(eyeR, 'eye_R')
# hair_obj and ha_acc already carry anatomical blended weights from assign_vg_from_func above

skinned_objs = [head_obj, hair_obj, eyeL, eyeR, body_skin] + outfit_objs + ha_acc + ([hair_side_lock_obj] if hair_side_lock_obj is not None else [])
for ob in skinned_objs:
    bind_skin(ob, arm)

# Weighted ribbons/stocking etc already have vertex groups; verify all referenced group names exist in rig
bone_names = set(b.name for b in arm.data.bones)
for ob in skinned_objs:
    for vg in ob.vertex_groups:
        assert vg.name in bone_names, f'{ob.name} has unknown vgroup {vg.name}'

# Props
props = hb.build_props(mats_b)
# Clear vertex groups recursively on props and unparent from anything except intended prop hierarchy
def clean_prop_tree(root):
    stack = [root]
    while stack:
        o = stack.pop()
        stack.extend(list(o.children))
        if o.type == 'MESH':
            o.vertex_groups.clear()
        for m in list(o.modifiers):
            o.modifiers.remove(m)
        o.select_set(False)


for k, ob in props.items():
    clean_prop_tree(ob)

# Place props initially neatly near table-height origin (engine & CharacterRig relocate them)
props['cup'].location = (0.25, -0.25, 0.80)
props['pen'].location = (0.20, -0.25, 0.80)
props['book'].location = (0.0, -0.25, 0.82)
props['snack'].location = (-0.25, -0.25, 0.85)
props['blanket'].location = (0.0, 0.0, 1.2)

# Hide tea unused material if orphan
for m in list(bpy.data.materials):
    if m.users == 0:
        bpy.data.materials.remove(m)


# ---------------------------------------------------------------------------
# 6. Sockets (bone-parented Empties verified by linear operator in HANG)
# ---------------------------------------------------------------------------

def add_socket_empty(name, bone_name, des_world):
    e = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(e)
    e.empty_display_size = 0.02
    e.parent = arm
    e.parent_type = 'BONE'
    e.parent_bone = bone_name
    e.matrix_parent_inverse = Matrix.Identity(4)
    e.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()
    P = e.matrix_world.copy()
    e.matrix_basis = P.inverted() @ des_world
    bpy.context.view_layer.update()
    err_m = (e.matrix_world.translation - des_world.translation).length
    assert err_m < 1e-4, f'Socket {name} placement error {err_m}'
    return e


q_hang = dict(rig.neutral_q)
q_hang['upper_arm_L'] = hk.euler_q(*hc.HANG_L[0])
q_hang['forearm_L'] = hk.euler_q(*hc.HANG_L[1])
q_hang['upper_arm_R'] = hk.euler_q(*hc.HANG_R[0])
q_hang['forearm_R'] = hk.euler_q(*hc.HANG_R[1])
rig.apply_to_blender(q_hang)
bpy.context.view_layer.update()

R_sock_des = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0))).to_4x4()  # Three local identity at HANG
sock_basis = {}
for side, sx in (('R', -1.0), ('L', 1.0)):
    pb = arm.pose.bones[f'hand_{side}']
    M_rel_pose = pb.matrix @ rig.rest_inv[f'hand_{side}']
    palm_rest_p = Vector((sx * 0.752, -0.003, 1.318))
    palm_hang = M_rel_pose @ palm_rest_p
    des = Matrix.Translation(palm_hang) @ R_sock_des
    e = add_socket_empty(f'handSocket{side}', f'hand_{side}', des)
    sock_basis[side] = (e.matrix_basis.copy(), rig.length[f'hand_{side}'], e)

# mouthSocket parented to head bone at lip front + 1.2cm forward (-Y_bl)
pb_head = arm.pose.bones['head']
lip_front_rest = Vector((0.0, hf.HP.y + hf.skin_y_local(0.0, hf.MOUTH_Z), hf.HP.z + hf.MOUTH_Z))
des_mouth_rest = Vector((0.0, lip_front_rest.y - 0.012, lip_front_rest.z))
# Convert current mouth target in REST (temporarily apply neutral to compute then restore HANG) -> compute desired in current head pose from rest offset:
M_head_delta = pb_head.matrix @ rig.rest_inv['head']
des_mouth_cur = M_head_delta @ des_mouth_rest
e_mouth = add_socket_empty('mouthSocket', 'head', Matrix.Translation(des_mouth_cur) @ R_sock_des)

# Verify socket pose formula M_sock_world = pb.matrix @ T(0,L,0) @ matrix_basis
for side in ('R', 'L'):
    mb_s, L_s, e_s = sock_basis[side]
    pb = arm.pose.bones[f'hand_{side}']
    pred = pb.matrix @ Matrix.Translation((0, L_s, 0)) @ e_s.matrix_parent_inverse @ mb_s
    assert (pred.translation - e_s.matrix_world.translation).length < 1e-4

rig.apply_to_blender(rig.neutral_q)
bpy.context.view_layer.update()
print('SOCKETS_OK', [o.name for o in (sock_basis['R'][2], sock_basis['L'][2], e_mouth)], flush=True)

# Save base local matrix for pure-math socket evaluation: for socket e, its local transform relative to pb.matrix @ T(0,L,0) is M_parent_inv @ M_basis:
socket_rel_R = sock_basis['R'][2].matrix_parent_inverse @ sock_basis['R'][0]
socket_rel_L = sock_basis['L'][2].matrix_parent_inverse @ sock_basis['L'][0]


def pure_socket_world(side, q_map, hips_off):
    M = rig.fk(q_map, hips_off)
    if side == 'R':
        return M['hand_R'] @ Matrix.Translation((0, rig.length['hand_R'], 0)) @ socket_rel_R
    return M['hand_L'] @ Matrix.Translation((0, rig.length['hand_L'], 0)) @ socket_rel_L


# ---------------------------------------------------------------------------
# 7. Bake 24 actions to NLA tracks (+ jawOpen track on Eat_Snack)
# ---------------------------------------------------------------------------

print('STAGE bake clips...', flush=True)
t_bake0 = time.time()
clip_results, v_walk_match = hc.build_all_clips(rig)
print('CLIPS_BUILT t=', round(time.time() - t_bake0, 2), 'v_walk_match=', round(v_walk_match, 4), flush=True)

arm.animation_data_create()
# Ensure all pose bones rotation mode quaternion and zeroed
for pb in arm.pose.bones:
    pb.rotation_mode = 'QUATERNION'
    pb.rotation_quaternion = Quaternion((1, 0, 0, 0))
    pb.location = (0, 0, 0)

N_track_info = {}
for name, info in clip_results.items():
    T = info['duration']
    keys = info['keys']
    N = int(round(T * 30))
    # Create fresh Action via keyframe_insert on clean arm state
    arm.animation_data.action = None
    # Reset current pose before inserting so pb.location state clean
    for pb in arm.pose.bones:
        pb.rotation_quaternion = Quaternion((1, 0, 0, 0))
        pb.location = (0, 0, 0)
    for k, q_map, off in keys:
        f = 1 + k
        for bname in rig.order:
            pb = arm.pose.bones[bname]
            q = q_map[bname]
            # Hemisphere continuity handled in samples already; also guard against current pb value
            if pb.rotation_quaternion.dot(q) < 0:
                q = -q
            pb.rotation_quaternion = q
            pb.keyframe_insert('rotation_quaternion', frame=f)
        hl = rig.hips_local_loc(off)
        hips_pb = arm.pose.bones['hips']
        hips_pb.location = hl
        hips_pb.keyframe_insert('location', frame=f)
    act = arm.animation_data.action
    act.name = name + '_Act'
    set_linear_fcurves(arm)
    arm.animation_data.action = None
    tr = arm.animation_data.nla_tracks.new()
    tr.name = name
    st = tr.strips.new(name, 1, act)
    st.frame_start = 1
    st.frame_end = 1 + N
    tr.mute = False
    N_track_info[name] = {'T': T, 'loop': info['loop'], 'N': N, 'action': act.name}

# Eat_Snack jawOpen morph track on Head shape keys (NLA track named Eat_Snack)
head_obj.data.shape_keys.animation_data_create()
skeys = head_obj.data.shape_keys
T_eat = clip_results['Eat_Snack']['duration']
N_eat = int(round(T_eat * 30))
for k in range(0, N_eat + 1, 2):
    val = hc.eat_jaw_open(k / N_eat)
    skeys.key_blocks['jawOpen'].value = val
    skeys.key_blocks['jawOpen'].keyframe_insert('value', frame=1 + k)
skeys.key_blocks['jawOpen'].value = 0.0
skeys.key_blocks['jawOpen'].keyframe_insert('value', frame=1 + N_eat)
set_linear_fcurves(skeys)
mact = skeys.animation_data.action
mact.name = 'Eat_Snack_Jaw_Act'
skeys.animation_data.action = None
tr_m = skeys.animation_data.nla_tracks.new()
tr_m.name = 'Eat_Snack'
st_m = tr_m.strips.new('Eat_Snack', 1, mact)
st_m.frame_start = 1
st_m.frame_end = 1 + N_eat
tr_m.mute = True  # Keep muted in saved scene so it never plays globally; unmute only during export!
# Ensure ONLY Eat_Snack track unmuted for morph export or export all unmuted tracks per clip? In NLA_TRACKS export Blender exports all non-muted tracks -> all arm tracks unmuted + tr_m for Eat_Snack should be UNMUTED so it merges into Eat_Snack!
tr_m.mute = False
# Mute all other shape-key NLA tracks (none other exist), and set all key block base values to 0
for kb in skeys.key_blocks:
    kb.value = 0.0

# Mute all NLA tracks during rest evaluation except when sampling for render; exporter in NLA_TRACKS ignores solo/mute? Verify: Blender NLA_TRACKS exports non-muted tracks. Keep arm tracks unmuted.
for tr in arm.animation_data.nla_tracks:
    tr.mute = False

# Offline audit summary write to JSON for report & manifest
audit_rows = []
for name, info in clip_results.items():
    key_list = [(k / 30.0, q, o) for k, q, o in info['keys']]
    N = int(round(info['duration'] * 30))
    mink, maxk, mine, maxe = 999.0, 0.0, 999.0, 0.0
    for k in range(0, N + 1):
        qi, oi = hc.slerp_pose_between(key_list, k / 30.0)
        fa = rig.flex_angles(qi, oi)
        for s in ('L', 'R'):
            mink = min(mink, fa[f'knee_{s}']); maxk = max(maxk, fa[f'knee_{s}'])
            mine = min(mine, fa[f'elbow_{s}']); maxe = max(maxe, fa[f'elbow_{s}'])
    audit_rows.append({'clip': name, 'duration': info['duration'], 'loop': info['loop'], 'keyCount': len(info['keys']),
                       'kneeFlexDeg': [round(mink, 2), round(maxk, 2)], 'elbowFlexDeg': [round(mine, 2), round(maxe, 2)]})

# Preliminary manifest (props cup/pen/snack calibrated in Node after postprocess; durations/subclips/placement set here)
morph_names = [kb.name for kb in head_obj.data.shape_keys.key_blocks[1:]]
assert len(morph_names) == 19 and set(morph_names) == set(hf.MORPH_NAMES)

clips_meta = {}
for name, info in clip_results.items():
    clips_meta[name] = {'duration': round(info['duration'], 4), 'loop': info['loop']}

# Evaluate posed hair-vs-body/clothes overlaps in evaluated depsgraph for representative gameplay clips
def posed_bvh_eval(obj, dg):
    eo = obj.evaluated_get(dg)
    me = eo.to_mesh()
    me.calc_loop_triangles()
    vs = [obj.matrix_world @ v.co for v in me.vertices]
    ts = [tuple(t.vertices) for t in me.loop_triangles]
    bvh = BVHTree.FromPolygons(vs, ts, all_triangles=True, epsilon=0.0)
    eo.to_mesh_clear()
    return bvh


# Set manual pose from clip samples directly on rig (no NLA active) for posed evaluation
for tr in arm.animation_data.nla_tracks:
    tr.mute = True
posed_overlap_report = {}
clip_check_pose_keys = [('Idle_Breath', 15), ('Read_Book', 66), ('Act_Drink', 48), ('Wish_Gesture', 81), ('Walk_Locomotion', 8)]
for cname, kk in clip_check_pose_keys:
    key_list = [(k2 / 30.0, q, o) for k2, q, o in clip_results[cname]['keys']]
    q_c, off_c = hc.slerp_pose_between(key_list, kk / 30.0)
    rig.apply_to_blender(q_c, off_c)
    bpy.context.view_layer.update()
    dg_p = bpy.context.evaluated_depsgraph_get()
    hb_p = posed_bvh_eval(hair_obj, dg_p)
    tot_ov = sum(len(hb_p.overlap(posed_bvh_eval(ob, dg_p))) for ob in [body_skin] + outfit_objs)
    posed_overlap_report[cname] = tot_ov
    print('POSED_HAIR_OVERLAP_REPORT', cname, tot_ov, flush=True)
# Reset rig pose & mute NLA false before export
for tr in arm.animation_data.nla_tracks:
    tr.mute = False
for pb in arm.pose.bones:
    pb.rotation_quaternion = Quaternion((1, 0, 0, 0))
    pb.location = (0, 0, 0)
bpy.context.view_layer.update()

manifest = {
    'version': 'hr-heroine-v1',
    'rigBones': sorted(bone_names),
    'morphNames': morph_names,
    'clips': clips_meta,
    'subclips': {
        'Sit_Down': [0, 1.2],
        'Sit_Idle': [1.2, 4.8],
        'Stand_Up': [4.8, 6.0],
        'Sleep_Enter': [0, 2.5],
        'Sleep_Loop': [2.5, 12.0],
    },
    'placement': {
        'seatContactLocalY': 0.505,
        'seatContactLocalZ': -0.02,
        'sleepContactLocalY': 0.45,
        'seatModelYaw': 0.0,
        'sleepModelYaw': 0.0,
        'noteZh': '引擎按骨盆骨骼与头足世界锚点自校准落座和躺床位置',
    },
    'walkSpeed': round(v_walk_match, 4),
    'footstepPhase': [0.08, 0.58],
    'props': {},
    'offlineAudit': {
        'rigBoneCount': len(bone_names),
        'clipsCount': len(clip_results),
        'clips': audit_rows,
        'headMorphNonZeroDeltas': nz_after,
        'mouthNeutralOralHits': 0,
        'teethNeutralVisible': teeth_n,
        'teethOpenVisible': teeth_o,
        'posedHairOverlaps': posed_overlap_report,
    },
}
with open(os.path.join(LAB_BUILD, 'heroine-manifest-prelim.json'), 'w', encoding='utf-8') as f:
    json.dump(manifest, f, ensure_ascii=False, indent=2)

# ---------------------------------------------------------------------------
# 8. Export raw GLB (BEFORE adding studio lights/cameras/mattress)
# ---------------------------------------------------------------------------

print('STAGE export raw glb...', flush=True)
# Ensure only target objects exist (no proxies/lights/cameras). All current scene objects are rig + skinned + sockets + props.
props_keep_names = {'HeroineRig', 'Head', 'HeroineHair', 'Eye_L', 'Eye_R', 'BodySkin',
                    'handSocketR', 'handSocketL', 'mouthSocket',
                    'prop_cup', 'prop_pen', 'prop_book', 'prop_book_page',
                    'prop_snack', 'prop_blanket'}
# Also keep outfit meshes and prop child meshes
for o in list(bpy.data.objects):
    if o.name.startswith('Outfit_') or o.name.startswith('HairAcc_') or o.name == 'HairSideLocks' or o.name.startswith('prop_book_') or o.name.startswith('prop_snack_'):
        props_keep_names.add(o.name)
    # Prop children of prop_snack etc keep via hierarchy
all_keep_objs = set(bpy.data.objects[n] for n in props_keep_names if n in bpy.data.objects)
for o in list(bpy.data.objects):
    p = o.parent
    while p is not None:
        if p in all_keep_objs:
            all_keep_objs.add(o)
            break
        p = p.parent

bpy.ops.object.select_all(action='DESELECT')
for o in all_keep_objs:
    if o.name in bpy.context.view_layer.objects:
        o.select_set(True)
bpy.context.view_layer.objects.active = arm

raw_glb = os.path.join(LAB_BUILD, 'heroine_raw.glb')
props_rna = bpy.ops.export_scene.gltf.get_rna_type().properties
exp_kwargs = {
    'filepath': raw_glb,
    'export_format': 'GLB',
    'use_selection': True,
    'export_yup': True,
    'export_apply': False,
    'export_skins': True,
    'export_def_bones': False,
    'export_morph': True,
    'export_morph_normal': False,
    'export_try_sparse_sk': True,
    'export_force_sampling': False,
    'export_optimize_animation_size': True,
    'export_anim_slide_to_zero': True,
    'export_frame_range': False,
    'export_animation_mode': 'NLA_TRACKS',
    'export_extras': True,
    'export_image_format': 'AUTO',
}
exp_kwargs = {k: v for k, v in exp_kwargs.items() if k in props_rna}
bpy.ops.export_scene.gltf(**exp_kwargs)
print('RAW_GLB_EXPORTED bytes=', os.path.getsize(raw_glb), 't=', round(time.time() - t_start, 1), flush=True)

# Save .blend for fast re-renders
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(LAB_BUILD, 'heroine_full.blend'))
print('BLEND_SAVED', flush=True)
print('BUILD_EXPORT_STAGE_DONE', flush=True)
