"""Render review views of exported room.glb using Cycles OPTIX (no GLB modification)."""
import bpy
import math
import os
from mathutils import Vector

os.environ['TEMP'] = 'D:/PRISM-World-Lab/.cache/tmp'
os.environ['TMP'] = 'D:/PRISM-World-Lab/.cache/tmp'
OUT_DIR = 'D:/PRISM-World-Lab/library/turntables'
os.makedirs(OUT_DIR, exist_ok=True)

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)

GLB = 'd:/Codebuddy作品/作品集/public/world/models/room.glb'
bpy.ops.import_scene.gltf(filepath=GLB)
print('IMPORTED ROOM OBJECTS', len(bpy.context.scene.objects))


def three_to_bl(p):
    # Three (x, y_up, z_front) -> Blender (x, -z_front, y_up)
    return Vector((p[0], -p[2], p[1]))


def set_all_vcols_off():
    for o in bpy.context.scene.objects:
        if o.type == 'MESH':
            o.hide_render = False


# Apply initial scene state: default hidden nodes hidden, seasonal props choose spring/visible demo states
HIDE_DEFAULT = ['art_01', 'art_02', 'art_03', 'art_04', 'wardrobe_inner_glow', 'projector_beam']
SEASON_DEFAULT_HIDE = [
    'winter_heater', 'heater_glow', 'winter_blanket_extra', 'snow_globe',
    'summer_fan', 'summer_fan_blades', 'spring_vase_flowers', 'autumn_leaf_branch',
]

for name in HIDE_DEFAULT + SEASON_DEFAULT_HIDE:
    o = bpy.data.objects.get(name)
    if o:
        o.hide_render = True
        for ch in o.children_recursive:
            ch.hide_render = True

# Also apply seasonal props recursively hidden (Blender hide_render on parent empty may not hide children mesh in render)
for name in SEASON_DEFAULT_HIDE:
    o = bpy.data.objects.get(name)
    if o:
        o.hide_render = True
        stack = list(o.children)
        while stack:
            c = stack.pop()
            c.hide_render = True
            stack.extend(c.children)


def set_glow_emissive(name_contains, strength):
    for m in bpy.data.materials:
        if name_contains in m.name and m.use_nodes:
            bsdf = m.node_tree.nodes.get('Principled BSDF')
            if bsdf:
                bsdf.inputs['Emission Strength'].default_value = strength
                if bsdf.inputs['Emission Color'].default_value[:3] == (0, 0, 0):
                    bsdf.inputs['Emission Color'].default_value = (1.0, 0.72, 0.4, 1.0)


# World lighting: soft sky ambient + key sun + window area fill
world = bpy.data.worlds.new('ReviewWorld')
bpy.context.scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes['Background']
bg.inputs['Color'].default_value = (0.56, 0.60, 0.78, 1.0)
bg.inputs['Strength'].default_value = 0.55


def area_light(name, loc_bl, energy, size, color, target_bl):
    ld = bpy.data.lights.new(name, 'AREA')
    ld.energy = energy
    ld.size = size
    ld.color = color
    lo = bpy.data.objects.new(name, ld)
    bpy.context.scene.collection.objects.link(lo)
    lo.location = loc_bl
    d = target_bl - loc_bl
    lo.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    return lo


def sun_light(name, energy, color, rot_euler_deg):
    ld = bpy.data.lights.new(name, 'SUN')
    ld.energy = energy
    ld.color = color
    lo = bpy.data.objects.new(name, ld)
    bpy.context.scene.collection.objects.link(lo)
    lo.rotation_euler = tuple(math.radians(a) for a in rot_euler_deg)
    return lo


# Warm soft sun through windows + interior fills so shadows are legible and not plastic-flat
sun_light('SunKey', 2.6, (1.0, 0.90, 0.78), (38, -24, 128))
area_light('FillFront', Vector((7.0, -9.0, 7.5)), 900, 7.0, (1.0, 0.95, 0.90), Vector((0.0, 0.0, 1.0)))
area_light('FillEastWindow', Vector((7.5, 2.0, 4.5)), 650, 5.0, (0.82, 0.90, 1.0), Vector((1.0, 0.5, 1.0)))
area_light('FillTop', Vector((0.0, 0.5, 8.5)), 450, 8.0, (0.95, 0.92, 1.0), Vector((0.0, 0.5, 0.0)))
area_light('FireWarm', three_to_bl([1.77, 0.5, -3.1]), 80, 1.0, (1.0, 0.62, 0.30), three_to_bl([1.77, 0.4, -2.0]))

# Reference 1.66m character proxy (cylinder + head + skirt) placed on open rug area
def make_ref_person():
    mat_body = bpy.data.materials.new('RefProxyMat')
    mat_body.use_nodes = True
    bsdf = mat_body.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (0.62, 0.42, 0.78, 1.0)
    bsdf.inputs['Roughness'].default_value = 0.6
    objs = []
    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.15, depth=1.05, location=(0.75, -0.85, 0.62))
    body = bpy.context.active_object
    body.data.materials.append(mat_body)
    objs.append(body)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=0.115, location=(0.75, -0.85, 1.38))
    hd = bpy.context.active_object
    hd.data.materials.append(mat_body)
    objs.append(hd)
    for o in objs:
        for poly in o.data.polygons:
            poly.use_smooth = True
    return objs


scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'GPU'
prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.refresh_devices()
for d in prefs.devices:
    d.use = (d.type == 'OPTIX')
scene.cycles.samples = 36
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 6
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.view_settings.exposure = 0.15

cam_d = bpy.data.cameras.new('ReviewCam')
cam = bpy.data.objects.new('ReviewCam', cam_d)
bpy.context.scene.collection.objects.link(cam)
scene.camera = cam

def render(name, cam_three, target_three, fov=38, res=(1280, 800), hide_ref=None):
    cam.location = three_to_bl(cam_three)
    direction = three_to_bl(target_three) - cam.location
    cam.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    cam.data.lens = 36.0 / (2.0 * math.tan(math.radians(fov) * 0.5)) * (res[1] / res[0]) if False else 38.0
    # FOV in Blender camera angle_x corresponds horizontal fit by default
    cam.data.lens_unit = 'FOV'
    cam.data.angle_x = math.radians(fov * 1.35)  # compensate 16:10 wider frame
    scene.render.resolution_x, scene.render.resolution_y = res
    if hide_ref is not None:
        for o in hide_ref:
            o.hide_render = True
    scene.render.filepath = os.path.join(OUT_DIR, name + '.png')
    bpy.ops.render.render(write_still=True)
    print('RENDERED', name, flush=True)

ref_objs = make_ref_person()
render('room-default-cam-ref', [7.2, 6.0, 10.8], [0.3, 1.0, -0.4], fov=38, hide_ref=None)
for o in ref_objs:
    o.hide_render = True
render('room-default-clean', [7.2, 6.0, 10.8], [0.3, 1.0, -0.4], fov=38, hide_ref=ref_objs)
render('room-bed-corner', [-0.4, 2.5, 2.8], [-3.3, 0.65, -1.2], fov=46, hide_ref=ref_objs)
render('room-desk-nook', [1.4, 2.3, -0.3], [4.0, 1.0, -3.05], fov=46, hide_ref=ref_objs)
render('room-mezz-stairs', [3.9, 3.1, 3.2], [1.1, 1.5, -2.2], fov=50, hide_ref=ref_objs)
render('room-terrace', [3.3, 2.7, 5.5], [6.9, 0.85, 1.4], fov=52, hide_ref=ref_objs)

# Evening warm lamps review
for key in ['Glow', 'LightStrip', 'Flame', 'Amber']:
    set_glow_emissive(key, 3.2)
scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.12
scene.view_settings.exposure = 0.5
render('room-evening-mood', [7.2, 6.0, 10.8], [0.3, 1.0, -0.4], fov=38, hide_ref=ref_objs)
print('ALL_ROOM_RENDERS_DONE', flush=True)
