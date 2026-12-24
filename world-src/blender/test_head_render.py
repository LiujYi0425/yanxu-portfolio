import bpy, sys, math, os
sys.path.insert(0, 'D:/PRISM-World-Lab/world-src-src')  # unused
sys.path.insert(0, 'd:/Codebuddy作品/作品集/world-src/blender')

from mathutils import Vector
import char_geom as cg
import char_face as cf

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)

skin_mat = cg.pbr_material('SkinFace', color=(0.99, 0.96, 0.94), roughness=0.46, tex_path=cf.TEX_DIR + '/face_tex.png', subsurface=0.22, coat=0.15)
# soft SSS radius scale for beauty skin
bpy.data.materials['SkinFace'].node_tree.nodes['Principled BSDF'].inputs['Subsurface Scale'].default_value = 0.012

irisL_mat = cg.pbr_material('IrisL', color=(1,1,1), roughness=0.08, tex_path=cf.TEX_DIR + '/iris_L.png', coat=1.0)
irisR_mat = cg.pbr_material('IrisR', color=(1,1,1), roughness=0.08, tex_path=cf.TEX_DIR + '/iris_R.png', coat=1.0)

head, lid_recs = cf.build_eyelids_and_combine()
head.data.materials.append(skin_mat)
cf.build_facs_morphs(head, lid_recs)

eyeL = cf.build_eyeball('L', 1.0, cf.TEX_DIR + '/iris_L.png', irisL_mat)
eyeR = cf.build_eyeball('R', -1.0, cf.TEX_DIR + '/iris_R.png', irisR_mat)

mouth_objs = []

# Neck & shoulders simple
neck_pts = [Vector((0, -0.004, 1.24)), Vector((0, -0.004, 1.32)), Vector((0, -0.006, 1.40)), Vector((0, -0.008, 1.46))]
neck_r = [0.047, 0.040, 0.038, 0.039]
neck = cg.loft_closed('Neck', [[Vector((p.x + r*math.sin(2*math.pi*j/32), p.y - r*math.cos(2*math.pi*j/32), p.z)) for j in range(32)] for p, r in zip(neck_pts, neck_r)], mats=cg.pbr_material('SkinBody', color=(0.97, 0.90, 0.86), roughness=0.5, subsurface=0.2))

# Hair smooth scalp cap (ellipsoid hugging skull)
hair_mat = cg.pbr_material('HairSilver', color=(0.74, 0.67, 0.90), roughness=0.32, metallic=0.12, coat=0.25, sheen=0.35, sheen_color=(0.95,0.9,1.0))
skin_body_mat = cg.pbr_material('SkinBody', color=(0.94, 0.84, 0.78), roughness=0.5, subsurface=0.15)
bpy.data.objects['Neck'].data.materials.clear()
bpy.data.objects['Neck'].data.materials.append(skin_body_mat)

HP = cf.HP
cap_pts = []
cap_faces = []
cap_uvs = []
zc_center = HP.z + 0.038
for i in range(36):
    phi = -0.05 + (math.pi/2 + 0.05) * (i / 35.0)
    for j in range(73):
        a = -math.pi + 2*math.pi*(j/72)
        # a=0 front (-Y), back is a=pi/-pi
        x = 0.070 * math.cos(phi) * math.sin(a)
        y = -0.088 * math.cos(phi) * math.cos(a)
        z = zc_center + 0.100 * math.sin(phi)
        # hairline: front lower edge higher in middle (z_local >0.078), sides go down to z_local ~0.015
        cap_pts.append((x+HP.x, y+HP.y, z))
        cap_uvs.append((j/72, i/35))
for i in range(35):
    for j in range(72):
        a = i*73+j
        vs=[cap_pts[a],cap_pts[a+1],cap_pts[a+74],cap_pts[a+73]]
        cy=sum(v[1] for v in vs)/4 - HP.y
        cz=sum(v[2] for v in vs)/4 - HP.z
        cx=abs(sum(v[0] for v in vs)/4 - HP.x)
        # front opening: leave face open above hairline curve (hairline z_local = 0.062 + 0.03*(|x|/0.06)^1.5 for temples higher? bangs cover forehead so cap front edge at z_local 0.062)
        skip = (cy < -0.055 and cz < 0.086 + 0.018 * (cx / 0.06) ** 2)
        if not skip:
            cap_faces.append((a, a+73, a+74, a+1))
cap = cg.make_obj('HairCap', cap_pts, cap_faces, uvs=cap_uvs, mats=hair_mat)
cg.apply_solidify(cap, 0.004, offset=0)

def hair_vcols_for(pts, base_tint=(0.86, 0.82, 0.96), tip_tint=(0.66, 0.56, 0.86), root_dark=(0.72, 0.65, 0.88)):
    vcols = []
    n = len(pts)
    # radii loop helper: vcols appended in ring order -> we build via object later easier
    return None

# Build hair locks with per-vertex color across ribbon width & length using tube_along_curve then assign Col attribute
def colored_lock(name, pts, radii, ratio=0.20):
    obj = cg.tube_along_curve(name, pts, radii, sides=10, thickness_ratio=ratio, mats=hair_mat, vcols=None)
    npts = len(pts)
    sides = 10
    ca = obj.data.color_attributes.new(name='Col', type='FLOAT_COLOR', domain='POINT')
    for i in range(npts):
        t = i / max(1, npts - 1)
        # silver-lilac root to mist violet tip gradient
        r = 0.82*(1-t) + 0.66*t
        g = 0.77*(1-t) + 0.56*t
        b = 0.96*(1-t) + 0.88*t
        for j in range(sides):
            a = 2*math.pi*j/sides
            # strand center brighter, edges slightly shaded (width axis j)
            band = 0.90 + 0.10 * math.cos(a)
            vi = i*sides + j
            ca.data[vi].color = (min(1, r*band), min(1, g*band), min(1, b*band), 1.0)
    return obj

hair_vcol_mat = cg.pbr_material('HairVCol', color=(1,1,1), roughness=0.30, metallic=0.10, coat=0.3, sheen=0.3, use_vertex_color=True)
hair_mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.80, 0.75, 0.94, 1.0)
# use vcol material on cap too
hair_mat.use_nodes = True

hair_vcol_mat = cg.pbr_material('HairVCol', color=(1,1,1), roughness=0.32, metallic=0.08, coat=0.25, sheen=0.35, use_vertex_color=True)
bangs = []
for k in range(19):
    t = k / 18.0
    x0 = 0.062 - 0.124 * t
    z_end = 0.068 + 0.005 * math.cos((t - 0.5) * 2.5)  # soft staggered tips above brows
    p0 = Vector((x0*0.5, -0.038, HP.z + 0.128))
    p1 = Vector((x0*0.82, -0.095, HP.z + 0.114))
    p2 = Vector((x0*1.05, -0.098, HP.z + 0.090))
    p3 = Vector((x0*1.0, -0.094, HP.z + z_end))
    pts = cg.bezier_cubic(p0, p1, p2, p3, 18)
    widths = [0.0155*((1 - (i/17.0))**1.2) + 0.0015 for i in range(18)]
    outs = [Vector((0, -1, 0)) for _ in pts]
    o = hair_lock_wrap(f'Bang{k}', pts, widths, outs)
    o.data.materials.append(hair_vcol_mat)
    bangs.append(o)

for sx in (1, -1):
    for k in range(5):
        # side locks start at temple behind outer bang, curve along cheek contour
        p0 = Vector((sx*(0.062 + k*0.004), -0.052 + k*0.010, HP.z + 0.100))
        p1 = Vector((sx*(0.070 + k*0.005), -0.082 + k*0.004, HP.z + 0.020))
        p2 = Vector((sx*(0.074 + k*0.006), -0.084 + k*0.006, HP.z - 0.080))
        p3 = Vector((sx*(0.062 + k*0.007), -0.082 + k*0.008, HP.z - 0.210 - k*0.016))
        pts = cg.bezier_cubic(p0, p1, p2, p3, 24)
        widths = [0.0145*((1 - (i/23.0))**1.25) + 0.0012 for i in range(24)]
        outs = [Vector((sx*0.6, -0.8, 0)).normalized() for _ in pts]
        o = hair_lock_wrap(f'SideLock{sx}_{k}', pts, widths, outs)
        o.data.materials.append(hair_vcol_mat)
        bangs.append(o)

back_hair = []
for k in range(76):
    th = math.pi * (0.50 + 1.0 * (k / 75.0))  # theta 0.5pi..1.5pi -> sin covers -1..1 back half
    x0 = 0.064 * math.sin(th)
    y0 = -0.086 * math.cos(th)
    spread = (k - 37.5) / 37.5
    p0 = Vector((x0*0.75, y0*0.75, HP.z + 0.118))
    p1 = Vector((x0*1.25, y0*1.35 + 0.012, HP.z - 0.08))
    p2 = Vector((x0*1.6 + spread*0.04, y0*1.5 + 0.04, HP.z - 0.35))
    p3 = Vector((x0*1.8 + spread*0.07, y0*1.4 + 0.06, HP.z - 0.62 - 0.04*(1-abs(spread))))
    pts = cg.bezier_cubic(p0, p1, p2, p3, 28)
    widths = [0.015*((1 - (i/27.0))**1.3) + 0.0012 for i in range(28)]
    outs = []
    for i in range(len(pts)):
        v = Vector((pts[i].x, pts[i].y, 0))
        outs.append(v.normalized() if v.length > 0.01 else Vector((0, 1, 0)))
    o = hair_lock_wrap(f'BackLock{k}', pts, widths, outs)
    o.data.materials.append(hair_vcol_mat)
    back_hair.append(o)

# hair cap material also use vertex-color-ish soft lavender
cap_mat = cg.pbr_material('HairCapMat', color=(0.80, 0.74, 0.95), roughness=0.34, metallic=0.08, sheen=0.3)
bpy.data.objects['HairCap'].data.materials.clear()
bpy.data.objects['HairCap'].data.materials.append(cap_mat)
# Studio lighting
world = bpy.data.worlds.new('StudioWorld')
bpy.context.scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes['Background']
bg.inputs['Color'].default_value = (0.78, 0.80, 0.86, 1.0)
bg.inputs['Strength'].default_value = 0.35

def area_light(name, loc, energy, size, color=(1,1,1), target=(0,-0.02,1.52)):
    ld = bpy.data.lights.new(name, 'AREA')
    ld.energy = energy
    ld.size = size
    ld.color = color
    lo = bpy.data.objects.new(name, ld)
    bpy.context.collection.objects.link(lo)
    lo.location = loc
    d = Vector(target) - Vector(loc)
    lo.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    return lo

area_light('Key', (-1.6, -2.2, 2.6), 95, 1.6, (1.0, 0.95, 0.92))
area_light('Fill', (1.8, -2.0, 2.0), 55, 1.8, (0.86, 0.92, 1.0))
area_light('Rim', (0.6, 1.6, 2.6), 110, 1.2, (0.9, 0.85, 1.0), target=(0, 0.02, 1.6))

# Cycles GPU settings
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'GPU'
prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.refresh_devices()
for d in prefs.devices:
    d.use = (d.type == 'OPTIX')
scene.cycles.samples = 48
scene.cycles.use_denoising = True
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.view_settings.exposure = -0.3

cam_d = bpy.data.cameras.new('Cam')
cam = bpy.data.objects.new('Cam', cam_d)
bpy.context.collection.objects.link(cam)
scene.camera = cam

os.makedirs('D:/PRISM-World-Lab/library/turntables', exist_ok=True)

def render(name, cam_pos, target, lens, shape_vals=None, res=(768, 960)):
    # reset morphs
    for kb in head.data.shape_keys.key_blocks:
        kb.value = 0.0
    if shape_vals:
        for k, v in shape_vals.items():
            head.data.shape_keys.key_blocks[k].value = v
    scene.render.resolution_x, scene.render.resolution_y = res
    cam.location = cam_pos
    cam.data.lens = lens
    direction = Vector(target) - Vector(cam_pos)
    cam.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    scene.render.filepath = f'D:/PRISM-World-Lab/library/turntables/{name}.png'
    bpy.ops.render.render(write_still=True)
    print('RENDERED', name)

render('face-front-neutral', (0.0, -1.05, 1.54), (0, -0.02, 1.525), 70, {})
render('face-front-smile', (0.0, -1.05, 1.54), (0, -0.02, 1.525), 70, {'mouthSmileLeft':0.65,'mouthSmileRight':0.65,'cheekSquint':0.45})
render('face-front-blink', (0.0, -1.05, 1.54), (0, -0.02, 1.525), 70, {'eyeBlinkLeft':1.0,'eyeBlinkRight':1.0,'mouthSmileLeft':0.35,'mouthSmileRight':0.35})
render('face-angle', (0.55, -0.95, 1.58), (0, -0.02, 1.525), 65, {})
