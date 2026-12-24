"""Render full-body and action review stills from saved heroine_full.blend using Cycles OPTIX.
Run: blender -b <heroine_full.blend> -P hr_render_review.py
"""
import os
import sys
import math
import bpy
from mathutils import Vector, Matrix, Quaternion, Euler

BL_DIR = 'd:/Codebuddy作品/作品集/world-src/blender'
if BL_DIR not in sys.path:
    sys.path.insert(0, BL_DIR)
os.environ['TEMP'] = 'D:/PRISM-World-Lab/.cache/tmp'
os.environ['TMP'] = 'D:/PRISM-World-Lab/.cache/tmp'

import char_geom as cg
import hr_face as hf

OUT = 'D:/PRISM-World-Lab/library/turntables/heroine-full-v6'
os.makedirs(OUT, exist_ok=True)

scene = bpy.context.scene
arm = bpy.data.objects['HeroineRig']
head = bpy.data.objects['Head']
skeys = head.data.shape_keys

# Remove any NLA playback interference by muting all NLA tracks; pose bones directly via action tracks? Instead use NLA track solo for chosen clip!
tracks = list(arm.animation_data.nla_tracks)
sk_tracks = list(skeys.animation_data.nla_tracks) if skeys.animation_data else []

# Reset pose helper: set all NLA tracks mute True then apply action via temporary active action on frame
clip_actions = {}
for tr in tracks:
    if tr.strips:
        clip_actions[tr.name] = tr.strips[0].action
    tr.mute = True
for tr in sk_tracks:
    tr.mute = True

for pb in arm.pose.bones:
    pb.rotation_mode = 'QUATERNION'


def play_pose(clip_name, t_sec, shapes=None):
    for tr in tracks:
        tr.mute = True
    # Use active action assignment on armature with NLA evaluation? Simpler: unmute ONLY target track and set scene frame to 1+t*30 (NLA track starts at 1)
    for tr in tracks:
        if tr.name == clip_name:
            tr.mute = False
    skeys.animation_data.action = None
    for kb in skeys.key_blocks:
        kb.value = 0.0
    for k, v in (shapes or {}).items():
        if k in skeys.key_blocks:
            skeys.key_blocks[k].value = v
    head.update_tag()
    scene.frame_set(1 + int(round(t_sec * 30.0)))
    bpy.context.view_layer.update()
    head.update_tag()
    bpy.context.view_layer.update()


def set_rest_neutral(shapes=None):
    for tr in tracks:
        tr.mute = True
    for pb in arm.pose.bones:
        pb.rotation_quaternion = Quaternion((1, 0, 0, 0))
        pb.location = (0, 0, 0)
    skeys.animation_data.action = None
    for kb in skeys.key_blocks:
        kb.value = 0.0
    for k, v in (shapes or {}).items():
        if k in skeys.key_blocks:
            skeys.key_blocks[k].value = v
    bpy.context.view_layer.update()
    head.update_tag()
    bpy.context.view_layer.update()


# Props list & children
prop_names = ['prop_cup', 'prop_book', 'prop_pen', 'prop_snack', 'prop_blanket']
all_prop_objs = []


def collect_tree(o):
    all_prop_objs.append(o)
    for c in o.children:
        collect_tree(c)


for pn in prop_names:
    ob = bpy.data.objects.get(pn)
    if ob:
        collect_tree(ob)


def hide_all_props():
    for o in all_prop_objs:
        o.hide_render = True
    # Only delete temporary stage furniture boxes (named Stage*), never studio lights/floor/camera
    for o in list(bpy.data.objects):
        if o.name.startswith('Stage') and o.get('stage_prop'):
            me = o.data if o.type == 'MESH' else None
            bpy.data.objects.remove(o, do_unlink=True)
            if me:
                bpy.data.meshes.remove(me)


# Basis conversion between Blender local axes and Three local axes (Three identity == Blender C0 rotation)
C0 = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0))).to_4x4()  # columns (1,0,0),(0,0,1),(0,-1,0)
C0_rot = C0.to_3x3()


def bl_vec_to_three(v):
    return Vector((v.x, v.z, -v.y))


def three_vec_to_bl(v):
    return Vector((v.x, -v.z, v.y))


def socket_three_pose(name):
    e = bpy.data.objects[name]
    mw = e.matrix_world
    R_bl = mw.to_3x3().normalized()
    R_three = C0_rot.inverted() @ R_bl
    p_three = bl_vec_to_three(mw.translation)
    return p_three, R_three.to_quaternion().normalized(), R_three


def set_obj_three_world(ob, pos_three, R_three):
    R_bl = C0_rot @ R_three @ C0_rot.inverted()
    p_bl = three_vec_to_bl(pos_three)
    # For prop_cup and prop_pen authored with +Z_bl = Three +Y, their Blender rest rotation is identity in Blender scene,
    # and exporter converts local Blender axes to glTF via basis; to place the Blender object in world so it looks right in Blender render,
    # apply R_bl relative to rest (rest identity) -> obj.matrix_world = T(p_bl) @ R_bl.to_4x4() directly!
    ob.matrix_world = Matrix.Translation(p_bl) @ R_bl.to_4x4()


def place_cup_like_three(tilt_sip=0.0, local_offset=(0.0, 0.045, 0.025)):
    cup = bpy.data.objects['prop_cup']
    for o in [cup] + list(cup.children_recursive):
        o.hide_render = False
    hp, hq, hr = socket_three_pose('handSocketR')
    off = Vector(local_offset)
    off_r = hr @ off
    pos_t = hp + off_r
    # Cup axis in Blender render: cup geometry +Z_bl up, so rotation of cup object in Blender around local X by (-tilt_sip in Three X == same angle around Blender X? Three +Y up = Blender +Z, Three local Z forward = Blender -Y -> Three R_x(theta) maps Y->Z; conjugating by C0 gives rotation around Blender C0*X = X axis by theta!)
    R_t = Matrix.Rotation(-tilt_sip, 3, 'X')
    R_bl_three_equiv = C0_rot @ R_t @ C0_rot.inverted()
    cup.matrix_world = Matrix.Translation(three_vec_to_bl(pos_t)) @ R_bl_three_equiv.to_4x4()


# Studio world & lights & floor
world = bpy.data.worlds.new('ReviewWorld')
scene.world = world
world.use_nodes = True
bg = next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND')
bg.inputs['Color'].default_value = (0.50, 0.46, 0.58, 1.0)
bg.inputs['Strength'].default_value = 0.34

floor_mat = cg.pbr_material('StudioFloorMat', color=(0.62, 0.58, 0.70), roughness=0.85)
bpy.ops.mesh.primitive_plane_add(size=30, location=(0, 0, 0.0))
floor = bpy.context.active_object
floor.name = 'StudioFloor'
floor.data.materials.append(floor_mat)
floor['stage_prop'] = True

def area_light(name, loc, energy, size, color, target, glossy=True):
    ld = bpy.data.lights.new(name, 'AREA')
    ld.energy = energy
    ld.size = size
    ld.color = color
    lo = bpy.data.objects.new(name, ld)
    bpy.context.collection.objects.link(lo)
    lo.location = loc
    lo.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    lo.visible_glossy = glossy
    lo['stage_prop'] = True
    return lo


area_light('Key', (-2.2, -3.0, 3.6), 150, 2.6, (1.0, 0.95, 0.92), (0, 0, 1.0), glossy=True)
area_light('Fill', (2.5, -2.8, 2.8), 85, 2.8, (0.90, 0.94, 1.0), (0, 0, 1.0), glossy=False)
area_light('FrontSoft', (0.0, -3.2, 1.6), 45, 3.0, (1.0, 0.97, 0.96), (0, 0, 1.0), glossy=False)
area_light('Rim', (1.8, 2.8, 3.4), 170, 2.2, (0.92, 0.86, 1.0), (0, 0, 1.1), glossy=False)
# Extra face closeup soft front fill (small)
area_light('FaceSoft', (0.4, -1.6, 1.8), 18, 1.2, (1.0, 0.95, 0.94), (0, -0.05, 1.48), glossy=False)

scene.render.engine = 'CYCLES'
scene.cycles.device = 'GPU'
prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.refresh_devices()
for d in prefs.devices:
    d.use = (d.type == 'OPTIX')
scene.cycles.samples = 56
scene.cycles.diffuse_bounces = 6
scene.cycles.max_bounces = 8
scene.cycles.transparent_max_bounces = 16
scene.cycles.use_denoising = True
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Base Contrast'
scene.view_settings.exposure = -0.30

cam_d = bpy.data.cameras.new('ReviewCam')
cam = bpy.data.objects.new('ReviewCam', cam_d)
bpy.context.collection.objects.link(cam)
scene.camera = cam
cam['stage_prop'] = True


def render(name, cam_pos, target, lens=70, res=(760, 980)):
    scene.render.resolution_x = res[0]
    scene.render.resolution_y = res[1]
    cam.data.lens = lens
    cam.location = cam_pos
    cam.rotation_euler = (Vector(target) - Vector(cam_pos)).to_track_quat('-Z', 'Y').to_euler()
    scene.render.filepath = os.path.join(OUT, name + '.png')
    bpy.ops.render.render(write_still=True)
    print('RENDERED', name, flush=True)


def make_box(name, loc, scale, mat):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    ob.data.materials.append(mat)
    bev = ob.modifiers.new('Bev', 'BEVEL')
    bev.width = 0.03
    bev.segments = 3
    bpy.ops.object.modifier_apply(modifier=bev.name)
    ob['stage_prop'] = True
    return ob


# 1. Natural standing full-body turntable in Idle_Breath (HANG arms down, gentle smile - NOT T-pose)
play_pose('Idle_Breath', 0.5, {'mouthSmileLeft': 0.30, 'mouthSmileRight': 0.30, 'cheekSquint': 0.14})
hide_all_props()
render('v6-full-front', (0.0, -3.7, 1.02), (0, 0, 0.86), lens=72)
render('v6-full-angle45', (2.4, -2.9, 1.10), (0, 0, 0.86), lens=72)
render('v6-full-side', (3.6, -0.25, 1.10), (0, 0, 0.86), lens=72)
render('v6-full-back', (0.3, 3.6, 1.15), (0, 0, 0.88), lens=72)

# 2. Bust & face closeups in natural standing pose
play_pose('Idle_Breath', 0.6, {'mouthSmileLeft': 0.58, 'mouthSmileRight': 0.52, 'cheekSquint': 0.30, 'mouthDimple': 0.25})
hide_all_props()
render('v6-bust-smile', (0.05, -1.15, 1.52), (0, -0.02, 1.41), lens=88, res=(800, 900))
render('v6-bust-angle', (0.78, -0.92, 1.54), (0, -0.01, 1.42), lens=88, res=(800, 900))
play_pose('Idle_Breath', 0.3, {'mouthSmileLeft': 0.18, 'mouthSmileRight': 0.18, 'headTurnDummy': 0.0})
render('v6-bust-neutral', (0.0, -1.15, 1.52), (0, -0.02, 1.42), lens=88, res=(800, 900))

# 3. Seated reading on lap with book & chair
play_pose('Read_Book', 2.2, {'browDown': 0.08, 'eyeSquint': 0.10, 'mouthSmileLeft': 0.12, 'mouthSmileRight': 0.12})
hide_all_props()
hips_w = arm.pose.bones['hips'].matrix.translation
seat_z = hips_w.z - 0.075
seat_cy = hips_w.y - 0.04
ch_mat = cg.pbr_material('ChairLilacVelvet', color=(0.42, 0.34, 0.60), roughness=0.7, sheen=0.5)
make_box('StageChairSeat', (hips_w.x, seat_cy, seat_z * 0.5), (0.46, 0.44, seat_z), ch_mat)
pL, _, _ = socket_three_pose('handSocketL')
pR, _, _ = socket_three_pose('handSocketR')
book_pos_t = pL.lerp(pR, 0.38) + Vector((0, 0.02, 0))
book = bpy.data.objects['prop_book']
for o in [book] + list(book.children_recursive):
    o.hide_render = False
R_book_t = Euler((-0.42, 0, 0), 'XYZ').to_matrix()
R_book_bl = C0_rot @ R_book_t @ C0_rot.inverted()
book.matrix_world = Matrix.Translation(three_vec_to_bl(book_pos_t)) @ R_book_bl.to_4x4()
bpy.context.view_layer.update()
render('v6-act-read-book', (1.5, -2.7, 2.05), (hips_w.x, hips_w.y - 0.18, 0.86), lens=66)
render('v6-act-read-front', (0.0, -2.9, 1.95), (hips_w.x, hips_w.y - 0.18, 0.85), lens=70)

# 4. Drink pose with cup
play_pose('Act_Drink', 1.60, {'eyeBlinkLeft': 0.4, 'eyeBlinkRight': 0.4, 'mouthSmileLeft': 0.2, 'mouthSmileRight': 0.2, 'lipsPart': 0.08})
hide_all_props()
place_cup_like_three(tilt_sip=math.sin(max(0, min(1, (0.4 - 0.22) / 0.56)) * math.pi) * 0.75)
render('v6-act-drink-front', (0.4, -3.0, 1.45), (0, 0, 1.18), lens=78)
render('v6-act-drink-side', (2.8, -1.2, 1.50), (0, -0.05, 1.25), lens=80)

# 5. Write note with pen over desk paper (desk top z=0.745)
play_pose('Write_Note', 2.0, {'browDown': 0.10, 'eyeSquint': 0.12, 'lipPress': 0.10})
hide_all_props()
hips_w = arm.pose.bones['hips'].matrix.translation
desk_mat = cg.pbr_material('StageDeskWood', color=(0.38, 0.28, 0.24), roughness=0.55)
paper_mat = cg.pbr_material('StagePaper', color=(0.95, 0.93, 0.88), roughness=0.85)
desk_top_z = 0.745
dy_desk = hips_w.y - 0.36
make_box('StageDeskTop', (hips_w.x, dy_desk, desk_top_z - 0.012), (0.86, 0.50, 0.024), desk_mat)
for lx in (-0.36, 0.36):
    for ly in (-0.20, 0.20):
        make_box('StageDeskLeg', (hips_w.x + lx, dy_desk + ly, (desk_top_z - 0.024) * 0.5), (0.04, 0.04, desk_top_z - 0.024), desk_mat)
# Pen placed by right hand socket per character.ts default formula
pen = bpy.data.objects['prop_pen']
for o in [pen] + list(pen.children_recursive):
    o.hide_render = False
hp, hq, hr = socket_three_pose('handSocketR')
pen_pos_t = hp + (hr @ Vector((0.0, 0.02, 0.03)))
R_pen_t = Euler((0.8, 0, 0), 'XYZ').to_matrix()
set_obj_three_world(pen, pen_pos_t, R_pen_t)
# Paper sheet under pen tip area on desk
pen_bl_pos = pen.matrix_world.translation
make_box('StagePaperSheet', (pen_bl_pos.x + 0.02, pen_bl_pos.y + 0.01, desk_top_z + 0.001), (0.26, 0.20, 0.002), paper_mat)
bpy.context.view_layer.update()
render('v6-act-write', (1.4, -2.7, 1.95), (hips_w.x, hips_w.y - 0.24, 0.88), lens=70)

# 6. Walk mid-stride
play_pose('Walk_Locomotion', 0.22, {'mouthSmileLeft': 0.18, 'mouthSmileRight': 0.18})
hide_all_props()
render('v6-act-walk', (2.6, -3.2, 1.15), (0, 0, 0.85), lens=72)

# 7. Wish prayer hands together
play_pose('Wish_Gesture', 2.7, {'eyeBlinkLeft': 1.0, 'eyeBlinkRight': 1.0, 'mouthSmileLeft': 0.35, 'mouthSmileRight': 0.35, 'cheekSquint': 0.30})
hide_all_props()
render('v6-act-wish', (1.8, -3.2, 1.45), (0, 0, 1.1), lens=75)

# 8. Sleep on mattress
play_pose('Sleep_Bed', 5.2, {'eyeBlinkLeft': 1.0, 'eyeBlinkRight': 1.0, 'mouthSmileLeft': 0.08, 'mouthSmileRight': 0.08})
hide_all_props()
bed_mat = cg.pbr_material('BedSheetLilac', color=(0.78, 0.72, 0.90), roughness=0.8, sheen=0.4)
pil_mat = cg.pbr_material('PillowCream', color=(0.95, 0.92, 0.98), roughness=0.75)
make_box('StageMattress', (0.0, 0.05, 0.225), (1.15, 2.05, 0.45), bed_mat)
h_w = arm.pose.bones['head'].matrix.translation
pil_cy = h_w.y + 0.06
make_box('StagePillow', (h_w.x, pil_cy, 0.49), (0.52, 0.34, 0.09), pil_mat)
render('v6-act-sleep', (2.2, -2.6, 2.6), (0.0, 0.05, 0.55), lens=55)

# 9. Tiptoe look
play_pose('Idle_Tiptoe', 1.6, {'browOuterUp': 0.3, 'eyeWide': 0.25, 'mouthSmileLeft': 0.15, 'mouthSmileRight': 0.15})
hide_all_props()
render('v6-act-tiptoe', (2.2, -3.0, 1.15), (0, 0, 0.9), lens=72)

# 10. Stretch peak
play_pose('Idle_Stretch', 1.8, {'mouthSmileLeft': 0.35, 'mouthSmileRight': 0.35, 'cheekSquint': 0.3, 'eyeBlinkLeft': 0.45, 'eyeBlinkRight': 0.45})
hide_all_props()
render('v6-act-stretch', (1.6, -3.5, 1.3), (0, 0, 1.05), lens=70)

print('REVIEW_RENDERS_DONE', flush=True)
