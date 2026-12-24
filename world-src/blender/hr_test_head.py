"""Head beauty prototype v3e render & numeric + ray-cast morph validation (Cycles OPTIX)."""
import bpy
import sys
import math
import os
from mathutils import Vector

sys.path.insert(0, 'd:/Codebuddy作品/作品集/world-src/blender')
os.environ['TEMP'] = 'D:/PRISM-World-Lab/.cache/tmp'
os.environ['TMP'] = 'D:/PRISM-World-Lab/.cache/tmp'

import char_geom as cg
import hr_face as hf
import hr_hair as hh

print('MODULE_FILE', hf.__file__, 'STAMP', hf.BUILD_STAMP, flush=True)
assert 'v3e12' in hf.BUILD_STAMP, f'Unexpected module stamp: {hf.BUILD_STAMP}'

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)

mats = hf.make_head_materials()
head, meta = hf.build_head(mats)
kinds = meta['kinds']
lid_owners = meta['lid_owners']
mouth_owners = meta['mouth_owners']

eyeL = hf.build_eyeball('L', mats['irisL'])  # +X character left -> violet
eyeR = hf.build_eyeball('R', mats['irisR'])  # -X character right -> ice blue
hair_obj = None  # built after neck/bodice collision bodies exist
print('MESH_STATS head verts=', len(head.data.vertices), 'polys=', len(head.data.polygons), flush=True)

# Slender natural neck + soft lilac portrait bodice for context
neck_mat = cg.pbr_material('SkinBodyV3', color=(0.88, 0.68, 0.60), roughness=0.50, subsurface=0.15)
neck_mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (
    hf.srgb_to_lin(243 / 255.0), hf.srgb_to_lin(215 / 255.0), hf.srgb_to_lin(204 / 255.0), 1.0,
)
neck_mat.node_tree.nodes['Principled BSDF'].inputs['Subsurface Scale'].default_value = 0.0018

neck_mat = cg.pbr_material('SkinBodyV3', color=(0.88, 0.68, 0.60), roughness=0.50, subsurface=0.15)
neck_mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (
    hf.srgb_to_lin(243 / 255.0), hf.srgb_to_lin(215 / 255.0), hf.srgb_to_lin(204 / 255.0), 1.0,
)
neck_mat.node_tree.nodes['Principled BSDF'].inputs['Subsurface Scale'].default_value = 0.0018
dress_mat = cg.pbr_material('BodiceHintLilac', color=(0.50, 0.40, 0.68), roughness=0.42, sheen=0.35)
neck, bodice = hh.build_bust_meshes(neck_mat, dress_mat)

# Build hair with hard BVHTree non-intersection & coverage gates (raises if not clean)
hair_obj = hh.build_hair(mats['hair'], neck_obj=neck, bodice_obj=bodice, head_obj=head)
print('MESH_STATS hair verts=', len(hair_obj.data.vertices), 'polys=', len(hair_obj.data.polygons), flush=True)

# Studio backdrop & soft lights
world = bpy.data.worlds.new('W')
bpy.context.scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes['Background']
bg.inputs['Color'].default_value = (0.52, 0.48, 0.58, 1.0)
bg.inputs['Strength'].default_value = 0.58

def area(name, loc, energy, size, color, target):
    ld = bpy.data.lights.new(name, 'AREA')
    ld.energy = energy
    ld.size = size
    ld.color = color
    lo = bpy.data.objects.new(name, ld)
    bpy.context.collection.objects.link(lo)
    lo.location = loc
    lo.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return lo

area('Key', (-0.85, -1.35, 1.95), 34, 1.15, (1.0, 0.95, 0.92), (0, -0.04, 1.50))
fill_o = area('Fill', (1.05, -1.25, 1.62), 30, 1.5, (0.90, 0.94, 1.0), (0, -0.04, 1.50))
front_o = area('FrontSoft', (0.0, -1.5, 1.52), 22, 1.7, (1.0, 0.96, 0.95), (0, -0.05, 1.50))
front_o.visible_glossy = False
rim_o = area('Rim', (0.65, 0.95, 1.95), 48, 0.95, (0.94, 0.86, 1.0), (0, 0.0, 1.55))
fill_o.visible_glossy = False
rim_o.visible_glossy = False

scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'GPU'
prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.refresh_devices()
for d in prefs.devices:
    d.use = (d.type == 'OPTIX')
scene.cycles.samples = 56
scene.cycles.diffuse_bounces = 6
scene.cycles.max_bounces = 8
scene.cycles.use_denoising = True
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Base Contrast'
scene.view_settings.exposure = 0.0

# Anatomical scalp coverage ray test: hair must cover skull scalp above natural hairline (neck/jaw naturally bare skin)
bpy.context.view_layer.update()
dg_cov = bpy.context.evaluated_depsgraph_get()
cov_total = 0
cov_miss = []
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
        cov_total += 1
        oname = obj.name if (hit and obj is not None) else None
        if not (hit and oname and oname.startswith('HeroineHair')):
            cov_miss.append((deg, zw, oname))
print('HAIR_COVERAGE total=', cov_total, 'misses=', len(cov_miss), 'sample=', cov_miss[:10], flush=True)
assert len(cov_miss) == 0, f'Skull scalp exposed to {len(cov_miss)} anatomical hair-zone rays!'

cam_d = bpy.data.cameras.new('Cam')
cam = bpy.data.objects.new('Cam', cam_d)
bpy.context.collection.objects.link(cam)
scene.camera = cam
cam.data.lens = 102
scene.render.resolution_x = 800
scene.render.resolution_y = 920

# ---------------- Hard numeric & ray-cast assertions ----------------
def set_shapes(shapes):
    for kb in head.data.shape_keys.key_blocks:
        kb.value = 0.0
    for k, v in shapes.items():
        head.data.shape_keys.key_blocks[k].value = v
    head.update_tag()
    bpy.context.view_layer.update()

basis = [v.co.copy() for v in head.data.vertices]
set_shapes({})
sks = head.data.shape_keys.key_blocks

# A. Front face mouth/chin ray grid: neutral mouth interior must NEVER be hit first
set_shapes({})
dg0 = bpy.context.evaluated_depsgraph_get()
eo0 = head.evaluated_get(dg0)
cam_o = Vector((0.0, -1.05, 1.52))
oral_hits = []
for ix in range(21):
    for iz in range(19):
        xl = -0.026 + 0.052 * ix / 20
        zl = -0.044 + 0.048 * iz / 18
        target_w = Vector((xl, hf.HP.y - 0.030, hf.HP.z + zl))
        d = (target_w - cam_o).normalized()
        hit, loc, norm, idx, obj, _ = scene.ray_cast(dg0, cam_o, d)
        if hit and obj is not None and obj.name == 'Head':
            mi = eo0.data.polygons[idx].material_index if idx < len(eo0.data.polygons) else -1
            # Use evaluated polygon material via hit polygon index in original mesh (same order for shape keys)
            if mi in (hf.MAT_CAVITY, hf.MAT_TEETH, hf.MAT_TONGUE):
                oral_hits.append((round(xl, 4), round(zl, 4), mi))
print('MOUTH_NEUTRAL_ORAL_HITS count=', len(oral_hits), 'sample=', oral_hits[:8], flush=True)
assert len(oral_hits) == 0, f'Oral interior pokes through closed mouth skin in {len(oral_hits)} rays!'

# B. Eye iris rays from camera must never hit hair (bangs never cover eyes)
hair_hits_eye = 0
for sx in (1.0, -1.0):
    ec_w = hf.eyeball_center_local(sx) + hf.HP
    for ix in range(9):
        for iz in range(7):
            px = ec_w.x + (-0.005 + 0.010 * ix / 8)
            pz = ec_w.z + (-0.0035 + 0.007 * iz / 6)
            # Point on front of eyeball sphere
            rr2 = (px - ec_w.x) ** 2 + (pz - ec_w.z) ** 2
            py = ec_w.y - math.sqrt(max(1e-8, hf.R_EYE * hf.R_EYE - rr2))
            pw = Vector((px, py, pz))
            d = (pw - cam_o).normalized()
            hit, loc, norm, idx, obj, _ = scene.ray_cast(dg0, cam_o, d)
            if hit and obj is not None and obj.name.startswith('HeroineHair') and (loc - cam_o).length < (pw - cam_o).length - 0.0005:
                hair_hits_eye += 1
print('EYE_IRIS_HAIR_OCCLUSIONS count=', hair_hits_eye, flush=True)
assert hair_hits_eye == 0, f'Hair occludes eyes in {hair_hits_eye} rays!'




# 1. Smile lift
kb_smile_l = sks['mouthSmileLeft']
max_lift = max((kb_smile_l.data[vi].co.z - basis[vi].z) for vi in range(len(basis)) if (kb_smile_l.data[vi].co - basis[vi]).length > 0.001)
print('CHECK smile max lift (m):', round(max_lift, 5))
assert max_lift > 0.0032, f'Smile too weak: {max_lift}'

# 2. Blink closure & side isolation
kb_bl = sks['eyeBlinkLeft']
lid_l_in = [vi for vi, (sx, th, u) in lid_owners.items() if sx > 0 and u < 0.01]
top_vi = min(lid_l_in, key=lambda v: abs(lid_owners[v][1] - math.pi / 2))
bot_vi = min(lid_l_in, key=lambda v: abs(lid_owners[v][1] - 1.5 * math.pi))
top_dz = (kb_bl.data[top_vi].co - basis[top_vi]).z
bot_dz = (kb_bl.data[bot_vi].co - basis[bot_vi]).z
right_inner_moved = sum(1 for vi, (sx, th, u) in lid_owners.items() if sx < 0 and (kb_bl.data[vi].co - basis[vi]).length > 0.001)
print('CHECK blink top dz=', round(top_dz, 5), 'bottom dz=', round(bot_dz, 5), 'right inner moved=', right_inner_moved)
assert top_dz < -0.0045, f'Blink insufficient: {top_dz}'
assert right_inner_moved == 0

# 3. Lash follow blink (lashes must move >4.5mm and never cross side)
lash_l = [vi for vi in range(len(basis)) if kinds[vi][0] == 'lash' and kinds[vi][1] > 0]
lash_r = [vi for vi in range(len(basis)) if kinds[vi][0] == 'lash' and kinds[vi][1] < 0]
lash_l_max_dz = max((kb_bl.data[vi].co - basis[vi]).z for vi in lash_l)  # negative dz
lash_l_abs_dz = max(abs((kb_bl.data[vi].co - basis[vi]).z) for vi in lash_l)
lash_r_moved = sum(1 for vi in lash_r if (kb_bl.data[vi].co - basis[vi]).length > 0.001)
print('CHECK lash left max abs dz=', round(lash_l_abs_dz, 5), 'lash right cross-side moved=', lash_r_moved)
assert lash_l_abs_dz > 0.0045, f'Lashes do not follow blink: {lash_l_abs_dz}'
assert lash_r_moved == 0

# 4. Mouth opening delta & ray-cast tooth occlusion from actual cameras
def inner_mouth_gap():
    ups = [vi for vi, (th, u) in mouth_owners.items() if u < 0.01 and math.sin(th) >= -1e-9]
    lows = [vi for vi, (th, u) in mouth_owners.items() if u < 0.01 and math.sin(th) < -1e-9]
    dg = bpy.context.evaluated_depsgraph_get()
    eo = head.evaluated_get(dg)
    z_top = sum(eo.data.vertices[v].co.z for v in ups) / len(ups)
    z_bot = sum(eo.data.vertices[v].co.z for v in lows) / len(lows)
    return (z_top - z_bot)

set_shapes({})
gap_neutral = inner_mouth_gap()

def visible_teeth_from(cam_origin):
    dg = bpy.context.evaluated_depsgraph_get()
    eo = head.evaluated_get(dg)
    tooth_v = set()
    for poly in eo.data.polygons:
        if poly.material_index == meta['mat_teeth']:
            tooth_v.update(poly.vertices)
    vis = 0
    for vi in tooth_v:
        pw = head.matrix_world @ eo.data.vertices[vi].co
        d = (pw - cam_origin).normalized()
        dist = (pw - cam_origin).length
        hit, loc, norm, idx, obj, mat = scene.ray_cast(dg, cam_origin, d)
        # Visible iff ray reaches tooth vertex unimpeded (no other surface closer than tooth - 0.6mm)
        if (not hit) or ((loc - cam_origin).length >= dist - 0.0006):
            vis += 1
    return vis, len(tooth_v)

cam_neu_pos = Vector((0.0, -1.05, 1.52))
vis_n, tot_t = visible_teeth_from(cam_neu_pos)
print('CHECK teeth neutral visible/total =', vis_n, '/', tot_t, 'lip gap=', round(gap_neutral, 6))
assert vis_n == 0, f'Closed mouth exposes {vis_n} teeth vertices!'

set_shapes({'jawOpen': 0.62, 'lipsPart': 0.85})
gap_open = inner_mouth_gap()
vis_o, _ = visible_teeth_from(Vector((0.0, -1.05, 1.52)))
print('CHECK teeth openmouth visible=', vis_o, 'lip gap=', round(gap_open, 6))
assert gap_open - gap_neutral > 0.0055, f'Mouth opening delta too small: {gap_open - gap_neutral}'
assert vis_o >= 25, f'Open mouth teeth not visible enough: {vis_o}'

# ---------------- Render six views ----------------
OUT = 'D:/PRISM-World-Lab/library/turntables/heroine-v3'
os.makedirs(OUT, exist_ok=True)

def render(name, cam_pos, target, shapes):
    set_shapes(shapes)
    scene.render.filepath = os.path.join(OUT, name + '.png')
    cam.location = cam_pos
    cam.rotation_euler = (Vector(target) - Vector(cam_pos)).to_track_quat('-Z', 'Y').to_euler()
    bpy.ops.render.render(write_still=True)
    print('RENDERED', name, flush=True)

render('v3m-neutral', (0.0, -1.24, 1.53), (0, -0.02, 1.495), {})
render('v3m-smile', (0.0, -1.24, 1.53), (0, -0.02, 1.495), {'mouthSmileLeft': 0.88, 'mouthSmileRight': 0.88, 'cheekSquint': 0.68, 'mouthDimple': 0.40, 'lipsPart': 0.06})
render('v3m-blink', (0.0, -1.24, 1.53), (0, -0.02, 1.495), {'eyeBlinkLeft': 1.0, 'eyeBlinkRight': 1.0, 'mouthSmileLeft': 0.28, 'mouthSmileRight': 0.28})
render('v3m-angle', (0.72, -1.02, 1.55), (0, -0.02, 1.495), {'mouthSmileLeft': 0.24, 'mouthSmileRight': 0.14})
render('v3m-openmouth', (0.0, -1.24, 1.53), (0, -0.02, 1.495), {'jawOpen': 0.62, 'lipsPart': 0.85})
render('v3m-back', (0.32, 1.28, 1.62), (0, 0.0, 1.49), {})
set_shapes({})
print('V3E_HEAD_RENDERS_DONE', flush=True)
