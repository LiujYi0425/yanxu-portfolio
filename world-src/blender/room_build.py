# -*- coding: utf-8 -*-
"""Master Blender build entry for 拾光棱室 · 云海枕星 room.glb.

Run:
  export TEMP=/d/PRISM-World-Lab/.cache/tmp TMP=/d/PRISM-World-Lab/.cache/tmp
  /d/Blender/blender.exe -b --factory-startup --offline-mode -P world-src/blender/room_build.py

Coordinate mapping inside Blender: Three (X, Y, Z) -> Blender (X, -Z, Y).
Export uses glTF export_yup=True so GLB node coordinates are exact Three coordinates.
"""
import json
import math
import os
import struct
import sys
from collections import OrderedDict

import bpy
import bmesh
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import room_lib as rl
import room_arch
import room_furnish

GLB_OUT = os.path.join(ROOT, "public", "world", "models", "room.glb")
MANIFEST_OUT = os.path.join(ROOT, "public", "world", "models", "room-manifest.json")
SCULTA_DIR = "D:/PRISM-World-Lab/runtime/sculta-out"
CC0_MODELS = "D:/PRISM-World-Lab/library/cc0/models"
VIS_REPORT_OUT = "D:/PRISM-World-Lab/runtime/room-visibility.json"


def to_three_v(bv):
    return Vector((bv.x, bv.z, -bv.y))


def extract_single_glb(path, combine=True, only_names=None):
    before = set(bpy.data.objects)
    before_mats = set(bpy.data.materials)
    before_imgs = set(bpy.data.images)
    bpy.ops.import_scene.gltf(filepath=path)
    new_objs = [o for o in bpy.data.objects if o not in before]
    meshes = [o for o in new_objs if o.type == 'MESH']
    if only_names is not None:
        meshes = [o for o in meshes if o.name.split('.')[0] in only_names]
    all_v, all_f = [], []
    for o in meshes:
        bpy.context.view_layer.update()
        W = o.matrix_world
        base = len(all_v)
        for v in o.data.vertices:
            vb = W @ v.co
            all_v.append(Vector((vb.x, vb.z, -vb.y)))
        for poly in o.data.polygons:
            all_f.append([base + idx for idx in poly.vertices])
    # Cleanup objects and orphan datablocks so zero imported material/image leakage remains.
    for o in new_objs:
        bpy.data.objects.remove(o, do_unlink=True)
    for me in list(bpy.data.meshes):
        if me.users == 0:
            bpy.data.meshes.remove(me)
    for mat in list(bpy.data.materials):
        if mat not in before_mats and mat.users == 0:
            bpy.data.materials.remove(mat)
    for im in list(bpy.data.images):
        if im not in before_imgs and im.users == 0:
            bpy.data.images.remove(im)
    if not all_v:
        return [], []
    xs = [v.x for v in all_v]
    ys = [v.y for v in all_v]
    zs = [v.z for v in all_v]
    dims = [max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs)]
    return all_v, all_f, dims


class BuildContext:
    def __init__(self):
        self.m = None
        self.sculta = {}
        self.nodes = {}
        self.meta = OrderedDict()
        self.expected = OrderedDict()
        self.marker_lights = {}
        self.batches = {
            'walnut': rl.MeshBuilder((0, 0, 0)),
            'brass': rl.MeshBuilder((0, 0, 0)),
            'ceramic': rl.MeshBuilder((0, 0, 0)),
            'trim': rl.MeshBuilder((0, 0, 0)),
            'soft': rl.MeshBuilder((0, 0, 0)),
            'books': rl.MeshBuilder((0, 0, 0)),
            'lightstrip_static': rl.MeshBuilder((0, 0, 0)),
        }

    def reg(self, obj, itype, **kw):
        assert obj.name not in self.meta, f"Duplicate named object {obj.name}"
        assert '.' not in obj.name, f"Non-unique object name {obj.name}"
        self.meta[obj.name] = dict(type=itype, **kw)
        obj['itype'] = itype
        obj['interactive'] = True
        obj['specPos'] = [round(v, 5) for v in rl.B(obj.matrix_world.translation).to_tuple()] if False else None
        # Set explicit Three world position extra after view_layer update
        bpy.context.view_layer.update()
        p_three = to_three_v(obj.matrix_world.translation)
        obj['specPos'] = [round(p_three.x, 5), round(p_three.y, 5), round(p_three.z, 5)]
        return obj

    def expect(self, name, pos, tol=0.03, horizontal_tol=None):
        self.expected[name] = {'pos': [float(p) for p in pos], 'tol': tol,
                               'horizontalTol': horizontal_tol if horizontal_tol is not None else tol}


def load_sources(ctx):
    cv, cf, _ = extract_single_glb(os.path.join(SCULTA_DIR, "room-crystals.glb"))
    ctx.sculta['crystal'] = (cv, cf, None)
    av, af, adims = extract_single_glb(os.path.join(SCULTA_DIR, "room-astrolabe.glb"))
    ctx.sculta['astrolabe'] = (av, af, adims)
    bv, bf, bdims = extract_single_glb(os.path.join(CC0_MODELS, "brass_vase_03", "brass_vase_03_1k.gltf"))
    ctx.sculta['cc0_brass_vase'] = (bv, bf, bdims)
    vcv, vcf, vcdims = extract_single_glb(os.path.join(CC0_MODELS, "antique_ceramic_vase_01", "antique_ceramic_vase_01_1k.gltf"))
    ctx.sculta['cc0_ceramic_vase'] = (vcv, vcf, vcdims)
    print(f"Loaded Sculta & CC0 sources: crystal v={len(cv)}, astrolabe v={len(av)}, brass_vase v={len(bv)}, vase v={len(vcv)}")


def world_bbox_three(obj):
    bpy.context.view_layer.update()
    pts = [obj.matrix_world @ Vector(c) for c in obj.bound_box]
    xs = [p.x for p in pts]
    ys = [p.z for p in pts]
    zs = [-p.y for p in pts]
    return [min(xs), min(ys), min(zs)], [max(xs), max(ys), max(zs)]


def compute_visibility_from_camera():
    """Raycast from default camera in Three coords against opaque meshes (skip glass/sheers/light)."""
    deps = bpy.context.evaluated_depsgraph_get()
    cam_t = Vector((7.2, 6.0, 10.8))
    cam_b = rl.B(cam_t)
    targets = {
        'bed_head': (-3.4, 0.7, -1.2),
        'bed_foot': (-2.4, 0.5, -1.2),
        'desk_surface': (4.0, 0.74, -3.05),
        'desk_chair': (3.22, 0.5, -3.05),
        'read_chair': (1.85, 0.5, -1.25),
        'fireplace_front': (1.77, 0.45, -3.42),
        'bookshelf_frames': (0.9, 1.5, 3.59),
        'stair_mid': (0.025, 1.2, 0.0),
        'mezz_cushion': (0.80, 2.71, -3.58),
        'terrace_table': (6.20, 0.68, 2.15),
        'water_basin': (7.75, 0.53, 0.05),
        'wardrobe_front': (-3.86, 1.2, 2.7),
    }
    transparent_mats = {'Mat_Glass', 'Mat_GlassClear', 'Mat_CurtainSheer', 'Mat_PortalVeil', 'Mat_ProjectorBeam',
                        'Mat_Crystal', 'Mat_Water'}
    results = {}
    for k, t in targets.items():
        tb = rl.B(Vector(t))
        d = (tb - cam_b)
        dist = d.length
        dn = d.normalized()
        cur_o = cam_b.copy()
        cur_dist = 0.0
        blockers = []
        for _ in range(8):
            ok, loc, norm, idx, obj, mat = bpy.context.scene.ray_cast(deps, cur_o, dn, distance=max(0.01, dist - cur_dist - 0.05))
            if not ok:
                break
            # Ancestor names
            names = []
            p = obj
            while p is not None and len(names) < 4:
                names.append(p.name)
                p = p.parent
            mnames = [m.name for m in obj.data.materials if m] if obj.type == 'MESH' else []
            is_trans = any(mn in transparent_mats for mn in mnames)
            if not is_trans:
                # Ignore floor hits right at target foot
                blockers.append({'object': names, 'mats': mnames, 'dist': round(cur_dist + (loc - cur_o).length, 3)})
            step = (loc - cur_o).length + 0.03
            cur_o = loc + dn * 0.03
            cur_dist += step
            if cur_dist >= dist - 0.08:
                break
        results[k] = blockers
    return results


def build_manifest(ctx, glb_json, glb_bytes, prim_count, tri_count):
    expected_pos = {k: v['pos'] for k, v in ctx.expected.items()}
    # Backfill actual world positions of named nodes via Blender objects
    actual_world = {}
    for name in ctx.meta:
        o = bpy.data.objects.get(name)
        if o is not None:
            actual_world[name] = [round(v, 5) for v in to_three_v(o.matrix_world.translation).to_tuple()]
    nodes_map = {}
    gltf_node_names = set(n.get('name') for n in glb_json.get('nodes', []))
    for name in ctx.meta:
        nodes_map[name] = name in gltf_node_names

    # Interactive node names grouped
    interactive_by_type = OrderedDict()
    for name, meta in ctx.meta.items():
        interactive_by_type.setdefault(meta['type'], []).append(name)
    interactive_names = [n for n in ctx.meta if ctx.meta[n]['type'] != 'floor']

    # Furniture AABBs from evaluated Blender objects
    furniture_aabbs = {}
    for name in ['bed', 'nightstand_n', 'nightstand_s', 'wardrobe', 'mirror_floor', 'desk', 'desk_chair', 'fireplace',
                 'read_chair', 'lamp_floor_read', 'table_side_read', 'bookshelf_main', 'brand_pedestal', 'plant_01',
                 'plant_02', 'winter_heater', 'terrace_table', 'terrace_chair_1', 'terrace_chair_2', 'pouf_1', 'pouf_2',
                 'water_basin', 'mezz_bookshelf', 'mezz_lowtable']:
        o = bpy.data.objects.get(name)
        if o is not None:
            mn, mx = world_bbox_three(o)
            furniture_aabbs[name] = {
                'min': [round(v, 3) for v in mn],
                'max': [round(v, 3) for v in mx],
            }

    # Stair path: bottom approach -> 14 tread centers -> landing (15th riser height) -> mezz path
    stair_path = [[0.025, 0.0, 1.85], [0.025, 0.0, 1.62]]
    for k in range(1, 15):
        zc = 1.62 - (k - 1) * 0.28 - 0.14
        stair_path.append([0.025, round(k * 0.17, 4), round(zc, 4)])
    stair_path += [[0.025, 2.55, -2.45], [0.025, 2.55, -2.65], [0.80, 2.55, -2.95]]

    manifest = {
        'name': '拾光棱室 · 云海枕星',
        'version': '1.0.0',
        'coordinateSystem': 'Three.js Y-up right-handed. Blender authored via (x_three, -z_three, y_three).',
        'modelFile': '/world/models/room.glb',
        'roomGlbBytes': glb_bytes,
        'roomGlbMB': round(glb_bytes / (1024 * 1024), 3),
        'drawCalls': prim_count,
        'primitiveCount': prim_count,
        'triangleCount': tri_count,
        'drawCallBudget': 190,
        'roomBounds': {
            'indoor': {'minX': -4.5, 'maxX': 4.5, 'minZ': -4.0, 'maxZ': 4.0, 'height': 4.8},
            'terrace': {'minX': 4.5, 'maxX': 8.5, 'minZ': -0.5, 'maxZ': 4.5, 'height': 0.0},
        },
        'defaultCamera': {'position': [7.2, 6.0, 10.8], 'target': [0.3, 1.0, -0.4], 'fov': 38},
        'anchors': {
            'anchor.bed': {
                'pos': [-2.05, 0.0, -1.20], 'facing': [-1, 0],
                'sleepSpot': {'pos': [-3.35, 0.54, -1.20], 'facingAxis': 'x', 'headDir': [-1, 0, 0]},
                'bedEdge': {'pos': [-2.42, 0.54, -1.20], 'seatHeightWorld': 0.54},
            },
            'anchor.desk': {
                'pos': [3.22, 0.0, -3.05], 'facing': [1, 0],
                'chairSpot': {'pos': [3.22, 0.44, -3.05], 'seatHeight': 0.44, 'facing': [1, 0]},
                'approach': [2.62, 0.0, -3.05],
                'writeSurface': [4.00, 0.745, -3.05],
                'cupPad': [3.95, 0.745, -2.82],
                'penPad': [4.12, 0.745, -2.95],
            },
            'anchor.read': {
                'pos': [1.85, 0.0, -0.65], 'facing': [0, -1],
                'chairSpot': {'pos': [1.85, 0.43, -1.25], 'seatHeight': 0.43, 'facing': [-0.2, -1]},
                'approach': [1.85, 0.0, -0.65],
            },
            'anchor.water_cup': {'pos': [2.70, 0.52, -0.90], 'node': 'water_cup_home', 'cupHome': [2.70, 0.52, -0.90]},
            'anchor.bookshelf': {'pos': [0.90, 0.0, 3.00], 'facing': [0, 1]},
            'anchor.wardrobe': {'pos': [-3.25, 0.0, 2.15], 'facing': [-1, 0]},
            'anchor.lamp': {'pos': [3.00, 0.0, -3.45], 'switchPoint': [4.12, 0.98, -3.58], 'facing': [1, 0]},
            'anchor.window_main': {'pos': [3.85, 0.0, 2.95], 'facing': [0.7, 0.7]},
            'anchor.window_rain': {'pos': [3.45, 0.0, 3.15], 'facing': [0.6, 0.8]},
            'anchor.window_snow': {'pos': [3.95, 0.0, 3.30], 'facing': [0.6, 0.8]},
            'anchor.window_stars': {'pos': [3.60, 0.0, 2.65], 'facing': [0.75, 0.66]},
            'anchor.terrace_door': {'pos': [3.85, 0.0, 0.90], 'inside': [3.85, 0.0, 0.90], 'outside': [5.10, 0.0, 0.90], 'facing': [1, 0]},
            'anchor.terrace_table': {'pos': [5.35, 0.0, 2.15], 'teaSpot': [5.55, 0.0, 2.15], 'facing': [1, 0]},
            'anchor.terrace_chair_1': {'pos': [6.20, 0.0, 1.05], 'seatPos': [6.20, 0.43, 1.05], 'seatHeight': 0.43, 'facing': [0, 1]},
            'anchor.terrace_chair_2': {'pos': [6.20, 0.0, 3.25], 'seatPos': [6.20, 0.43, 3.25], 'seatHeight': 0.43, 'facing': [0, -1]},
            'anchor.water_basin': {'pos': [6.85, 0.0, 0.05], 'facing': [1, 0]},
            'anchor.fireplace': {'pos': [1.62, 0.0, -2.42], 'facing': [0, -1]},
            'anchor.mezz': {
                'pos': [1.65, 2.55, -2.85],
                'stairsBottom': [0.025, 0.0, 1.85],
                'stairsTop': [0.025, 2.55, -2.45],
                'cushionSpot': {'pos': [0.80, 2.55, -3.58], 'seatSurfaceY': 2.71, 'seatHeight': 0.16, 'facing': [0, 1]},
                'mezzStand': [1.65, 2.55, -2.85],
            },
        },
        'stairPath': stair_path,
        'stairSpec': {'risers': 15, 'riserHeight': 0.17, 'going': 0.28, 'width': 0.85,
                      'bottomEdgeZ': 1.62, 'topLandingZ': -2.30, 'topLandingY': 2.55,
                      'treadCentersZ': [round(1.62 - (k - 0.5) * 0.28, 4) for k in range(1, 15)],
                      'rampHeightAtZ': 'y(t)=2.55*clamp((1.62-z)/3.92,0,1)'},
        'lights': {
            **ctx.marker_lights,
            'groups': {
                'ceiling': ['marker_light_ceiling'],
                'bed': ['marker_light_bed', 'marker_light_bedside_n', 'marker_light_bedside_s'],
                'desk': ['marker_light_desk'],
                'floor': ['marker_light_floor'],
                'starLamp': ['marker_light_starLamp'],
                'terrace': ['marker_light_terrace'],
                'fireplace': ['marker_light_fireplace'],
                'mezz': ['marker_light_mezz'],
                'mirror': ['marker_light_mirror'],
            },
        },
        'lightMaterials': {
            'ceiling': ['Mat_LightStrip'],
            'cove': ['Mat_LightStrip'],
            'mezz': ['Mat_LightStrip'],
            'bedStrip': ['Mat_LightStrip'],
            'wardrobe': ['Mat_LightStrip'],
            'stair': ['Mat_LightStrip'],
            'bed': ['Mat_BedsideGlow', 'Mat_SconceGlow'],
            'bedside': ['Mat_BedsideGlow'],
            'sconce': ['Mat_SconceGlow'],
            'desk': ['Mat_DeskLampGlow'],
            'floor': ['Mat_FloorLampGlow'],
            'starLamp': ['Mat_StarLampGlow'],
            'pendant': ['Mat_PendantGlow'],
            'terrace': ['Mat_AmberGlow'],
            'fireplace': ['Mat_Flame', 'Mat_Embers'],
            'heater': ['Mat_HeaterGlow'],
            'projector': ['Mat_StarScreen', 'Mat_ProjectorBeam'],
            'portal': ['Mat_PortalVeil'],
            'arch': ['Mat_ArchGlow'],
            'star': ['Mat_StarLampGlow', 'Mat_SconceGlow'],
        },
        'lightNodeGroups': {
            'cove': ['ceiling_cove', 'mezz_cove_glow', 'static_lightstrip_batch'],
            'bed': ['bed_under_glow', 'bedside_lamp_glow', 'bedside_lamp_glow_s', 'wall_sconce_bed_1', 'wall_sconce_bed_2'],
            'wardrobe': ['wardrobe_inner_glow'],
            'stair': ['stair_glow'],
            'desk': ['desk_lamp_glow'],
            'floor': ['lamp_floor_glow'],
            'starLamp': ['star_lamp_glow'],
            'pendant': ['pendant_lamp_1', 'pendant_lamp_2'],
            'terrace': ['amber_string_lights'],
            'fireplace': ['fireplace_flame', 'fireplace_embers'],
            'heater': ['heater_glow'],
            'projector': ['projector_screen', 'projector_beam'],
            'portal': ['portal_veil'],
            'arch': ['arch_study', 'arch_garden', 'arch_workshop'],
        },
        'doorSign': {
            'door_main_leaf': 1,
            'wardrobe_door_1': 1, 'wardrobe_door_2': -1,
            'wardrobe_door_3': 1, 'wardrobe_door_4': -1,
        },
        'defaultHiddenNodes': ['art_01', 'art_02', 'art_03', 'art_04', 'wardrobe_inner_glow', 'projector_beam'],
        'seasonalNodes': {
            'winter': ['winter_heater', 'heater_glow', 'winter_blanket_extra', 'snow_globe'],
            'snow': ['winter_heater', 'heater_glow', 'winter_blanket_extra', 'snow_globe'],
            'summer': ['summer_fan', 'summer_fan_blades'],
            'spring': ['spring_vase_flowers'],
            'autumn': ['autumn_leaf_branch'],
            'allSeason': [],
        },
        'seasonalVisibilityNote': 'All seasonal props are exported visible. Engine must hide seasonalAllHiddenGroups not matching active season/weather at startup.',
        'seasonalVisibilityRules': {
            'default': ['winter_heater', 'heater_glow', 'winter_blanket_extra', 'snow_globe', 'summer_fan', 'summer_fan_blades',
                        'spring_vase_flowers', 'autumn_leaf_branch'],
        },
        'seats': {
            'desk_chair': {'seatHeight': 0.44, 'worldSeatY': 0.44, 'facing': [1, 0], 'facingDir': [1, 0, 0],
                           'swivelNode': 'desk_chair_swivel', 'pivot': [3.22, 0.43, -3.05]},
            'read_chair': {'seatHeight': 0.43, 'worldSeatY': 0.43, 'facing': [-0.2, -1], 'facingDir': [0, 0, -1]},
            'mezz_cushion': {'seatHeight': 0.16, 'worldSeatY': 2.71, 'facing': [0, 1], 'facingDir': [0, 0, 1]},
            'terrace_chair_1': {'seatHeight': 0.43, 'worldSeatY': 0.43, 'facing': [0, 1], 'facingDir': [0, 0, 1]},
            'terrace_chair_2': {'seatHeight': 0.43, 'worldSeatY': 0.43, 'facing': [0, -1], 'facingDir': [0, 0, -1]},
            'pouf_1': {'seatHeight': 0.31, 'worldSeatY': 0.31, 'facing': [0.5, -1], 'facingDir': [0.45, 0, -0.89]},
            'pouf_2': {'seatHeight': 0.31, 'worldSeatY': 0.31, 'facing': [-0.4, -1], 'facingDir': [-0.37, 0, -0.93]},
        },
        'teaSteamPos': [6.20, 0.84, 2.15],
        'teaSet': {'trayNode': 'tea_set', 'teapot': 'teapot', 'cups': ['tea_cup_1', 'tea_cup_2'], 'cupSurfaceY': 0.692},
        'cupHome': [2.70, 0.52, -0.90],
        'waterBasin': {'basinNode': 'water_basin', 'surfaceNode': 'water_surface', 'center': [7.75, 0.53, 0.05], 'radius': 0.44},
        'curtains': {
            'curtain_sheer_1': {'mode': 'translate', 'closeOffsetThree': [-0.24, 0.0, 0.66], 'axis': 'worldXZ',
                                'closedBy': 'position + t * closeOffsetThree (t=0 open gathered, t=1 closed)'},
            'curtain_sheer_2': {'mode': 'translate', 'closeOffsetThree': [0.68, 0.0, -0.25], 'axis': 'worldXZ',
                                'closedBy': 'position + t * closeOffsetThree (t=0 open gathered, t=1 closed)'},
        },
        'animations': {
            'convention': 'All angles in radians in Three.js local object space. rotation.y follows right-hand rule about local +Y.',
            'door_main_leaf': {'kind': 'hinge', 'axisLocal': [0, 1, 0], 'openAngleY': 1.5708, 'openAngleRange': [0, 1.5708],
                               'closedEuler': [0, 0, 0], 'openEuler': [0, 1.5708, 0],
                               'explain': 'Leaf extends local +X; Ry(+90deg) rotates +X to -Z (room interior).'},
            'wardrobe_doors': {'kind': 'hinge', 'axisLocal': [0, 1, 0],
                              'angles': {'wardrobe_door_1': 1.13, 'wardrobe_door_2': -1.13, 'wardrobe_door_3': 1.13, 'wardrobe_door_4': -1.13},
                              'explain': 'Positive doorSign rotates +1.13 rad about local +Y; doorSign -1 rotates -1.13 rad. All swing +X into room.'},
            'door_terrace_leaves': {
                'kind': 'slide', 'axisLocal': [0, 0, 1],
                'door_terrace_leaf_1': {'closedZ': 0.15, 'openZ': -1.30, 'offsetZ': -1.45},
                'door_terrace_leaf_2': {'closedZ': 1.65, 'openZ': 3.10, 'offsetZ': 1.45},
            },
            'drawers': {
                'nightstand_s_drawer': {'kind': 'slide', 'axisLocal': [1, 0, 0], 'offset': [0.22, 0, 0]},
                'desk_drawer_1': {'kind': 'slide', 'axisLocal': [-1, 0, 0], 'offset': [-0.24, 0, 0]},
                'desk_drawer_2': {'kind': 'slide', 'axisLocal': [-1, 0, 0], 'offset': [-0.24, 0, 0]},
            },
            'books': {'namesPattern': 'book_01..book_24', 'kind': 'slide', 'axisLocal': [0, 0, -1], 'offset': [0, 0, -0.18],
                      'pullDirWorld': [0, 0, -1]},
            'curtains': 'See manifest.curtains (world-XZ translation toward bay center to close).',
            'summer_fan_blades': {'kind': 'spin', 'axisLocal': [1, 0, 0], 'eulerKey': 'rotation.x', 'speedRadPerSec': 9.0, 'sign': 1},
            'wind_chime_swing': {'kind': 'pendulum', 'axesLocal': [[1, 0, 0], [0, 0, 1]], 'eulerKeys': ['rotation.x', 'rotation.z'],
                                 'ampRad': 0.12, 'freqHz': 0.55},
            'desk_chair_swivel': {'kind': 'spin', 'axisLocal': [0, 1, 0], 'eulerKey': 'rotation.y'},
            'projector_head': {'kind': 'aimYawPitch', 'axesLocal': [[0, 1, 0], [0, 0, 1]]},
            'brand_crystal': {'kind': 'floatSpin', 'axisLocal': [0, 1, 0], 'bobAmp': 0.04},
        },
        'interactiveNodes': sorted(interactive_names),
        'interactiveNodesByType': interactive_by_type,
        'interactionTypes': {name: ctx.meta[name]['type'] for name in ctx.meta},
        'interactions': {name: ctx.meta[name] for name in ctx.meta},
        'expectedNodePositions': expected_pos,
        'measuredNodePositions': actual_world,
        'extraObstacles': [
            {'node': 'plant_01', 'min': [3.84, 0.0, -1.64], 'max': [4.40, 1.4, -1.06]},
            {'node': 'plant_02', 'min': [-1.06, 0.0, 0.81], 'max': [-0.58, 1.0, 1.29]},
            {'node': 'brand_pedestal', 'min': [3.01, 0.0, 0.01], 'max': [3.49, 0.85, 0.49]},
            {'node': 'winter_heater', 'min': [2.46, 0.0, -3.62], 'max': [2.78, 0.43, -3.42], 'seasonal': 'winter'},
            {'node': 'pouf_1', 'min': [5.17, 0.0, 3.27], 'max': [5.73, 0.32, 3.83]},
            {'node': 'pouf_2', 'min': [7.17, 0.0, 3.17], 'max': [7.73, 0.32, 3.73]},
        ],
        'nonBlockingProps': ['rug_main', 'curtain_sheer_1', 'curtain_sheer_2', 'window_curtain_wall', 'arch_study',
                             'arch_garden', 'arch_workshop', 'portal_frame', 'portal_veil', 'projector', 'projector_screen',
                             'projector_beam', 'wind_chime', 'wind_chime_swing', 'pendant_lamp_1', 'pendant_lamp_2',
                             'amber_string_lights', 'wall_sconce_bed_1', 'wall_sconce_bed_2', 'art_01', 'art_02', 'art_03', 'art_04',
                             'frame_slot_01', 'frame_slot_02', 'frame_slot_03', 'frame_slot_04'],
        'furnitureAABBs': furniture_aabbs,
        'nodes': nodes_map,
        'materialNames': sorted(list(set(m.get('name', '') for m in glb_json.get('materials', [])))),
        'textureCountEmbedded': len(glb_json.get('images', [])),
        'artGallery': {
            'basePath': '/world/textures/art/',
            'ledger': '/world/textures/art/art-ledger.json',
            'files': [f'art-{i:02d}.jpg' for i in range(1, 9)],
            'mappedSlots': {'art_01': 1, 'art_02': 2, 'art_03': 3, 'art_04': 4},
            'unlockPool': [f'art-{i:02d}.jpg' for i in range(5, 9)],
        },
        'cc0Credits': [
            {'asset': 'american_walnut_veneer / knitted_fleece / beige_wall_001', 'source': 'Poly Haven CC0 1.0'},
            {'asset': 'brass_vase_03 / antique_ceramic_vase_01', 'authors': 'Poly Haven contributors (CC0 1.0), see docs/world-lab/cc0-ledger.json'},
        ],
        'scultaParts': [
            {'file': 'world-src/sculta/room-crystals.sculta', 'usedIn': ['brand_crystal', 'wall_shelf_crystal']},
            {'file': 'world-src/sculta/room-astrolabe.sculta', 'usedIn': ['mezz_astrolabe', 'desk_astrolabe']},
            {'file': 'world-src/sculta/room-portal-crest.sculta', 'usedIn': ['inspiration geometry verified via Sculta; final portal crest integrated in Blender']},
        ],
    }
    return manifest


def run_gltf_postprocess(raw_bytes):
    """Lossless geometry/mesh dedup, bitwise vertex weld and orphan prune via @gltf-transform.
    Preserves every node name/pivot, all vertex attributes (POSITION/NORMAL/TEXCOORD_0) and
    indices (indices are rebuilt only by bitwise-identical vertex merge). No mesh compression
    extensions or decoder payloads are added. Also syncs node-dependent manifest-free stats.
    """
    import subprocess
    js = r'''
import fs from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld } from '@gltf-transform/functions';
const file = process.argv[1];
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(file);
const beforeNodes = new Set(doc.getRoot().listNodes().map(n => n.getName()));
const beforePrims = doc.getRoot().listMeshes().reduce((s, m) => s + m.listPrimitives().length, 0);
await doc.transform(
  weld({ overwrite: true }),
  dedup(),
  prune({ keepLeaves: true, keepAttributes: true, keepIndices: true }),
);
const afterNodes = new Set(doc.getRoot().listNodes().map(n => n.getName()));
const missing = [...beforeNodes].filter(n => !afterNodes.has(n));
if (missing.length) throw new Error('Postprocess lost nodes: ' + missing.join(', '));
for (const nm of ['art_01', 'art_02', 'art_03', 'art_04']) {
  const node = doc.getRoot().listNodes().find(n => n.getName() === nm);
  if (!node || !node.getMesh()) throw new Error('Missing art node mesh: ' + nm);
  for (const p of node.getMesh().listPrimitives()) {
    if (!p.getAttribute('TEXCOORD_0') || !p.getAttribute('NORMAL')) {
      throw new Error('art primitive lost UV or NORMAL: ' + nm);
    }
  }
}
await io.write(file, doc);
const afterPrims = doc.getRoot().listMeshes().reduce((s, m) => s + m.listPrimitives().length, 0);
console.log(JSON.stringify({ beforePrims, afterPrims, materials: doc.getRoot().listMaterials().length }));
'''
    proc = subprocess.run(['node', '--input-type=module', '-e', js, GLB_OUT],
                          cwd=ROOT, check=True, capture_output=True, text=True)
    print(f"GLTF POSTPROCESS raw={raw_bytes} -> post: {proc.stdout.strip()} {proc.stderr.strip()[:300]}")


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.scale_length = 1.0

    ctx = BuildContext()
    ctx.m = rl.init_materials()
    load_sources(ctx)

    # Ensure zero leftover materials from imports remain in bpy.data.materials except our shared ones
    our_mats = set(m.name for m in ctx.m.values())
    for m in list(bpy.data.materials):
        if m.name not in our_mats and m.users == 0:
            bpy.data.materials.remove(m)

    room_arch.build(ctx)
    room_furnish.build(ctx)

    # Build consolidated static batches (keeps total primitives low)
    batch_specs = [
        ('walnut', 'static_walnut_batch', 'decor'),
        ('brass', 'static_brass_batch', 'decor'),
        ('ceramic', 'static_ceramic_batch', 'decor'),
        ('trim', 'static_trim_batch', 'decor'),
        ('soft', 'static_soft_batch', 'decor'),
        ('books', 'books_static_batch', 'book'),
        ('lightstrip_static', 'static_lightstrip_batch', 'light'),
    ]
    for key, name, itype in batch_specs:
        mb = ctx.batches[key]
        if len(mb.bm.verts) > 0:
            o = mb.build_object(name, (0.0, 0.0, 0.0))
            ctx.reg(o, itype, role='staticBatch')
        else:
            mb.bm.free()

    # Check material name hygiene (no .001 duplicates in use)
    used_mats = sorted(set(m.name for o in bpy.data.objects if o.type == 'MESH' for m in o.data.materials if m))
    bad_mats = [n for n in used_mats if '.' in n]
    assert not bad_mats, f"Duplicate/unnamed material suffixes found: {bad_mats}"
    print(f"MATERIALS used ({len(used_mats)}): {used_mats}")

    # Verify world node positions before export
    bpy.context.view_layer.update()
    max_err = 0.0
    for name, exp in ctx.expected.items():
        obj = bpy.data.objects.get(name)
        assert obj is not None, f"Missing expected object {name}"
        pt = to_three_v(obj.matrix_world.translation)
        err = (pt - Vector(exp['pos'])).length
        if name == 'ceiling_cove' or exp.get('horizontalTol'):
            # check X/Z primarily
            dxz = math.hypot(pt.x - exp['pos'][0], pt.z - exp['pos'][2])
            err = max(dxz if dxz > 1e-4 else 0.0, abs(pt.y - exp['pos'][1]) * 0.1)
        max_err = max(max_err, err)
        if err > 0.002:
            print(f"POSITION MISMATCH {name}: actual={tuple(round(v,4) for v in pt)} expected={exp['pos']} err={err:.4f}")
    print(f"Pre-export max position error: {max_err:.5f} m")

    # Key heights check
    for nm in ['bed_mattress', 'mezz_slab', 'desk_chair_swivel', 'read_chair', 'table_side_read', 'mezz_cushion', 'water_surface']:
        obj = bpy.data.objects.get(nm)
        mn, mx = world_bbox_three(obj)
        print(f"BBOX {nm}: min={[round(v,3) for v in mn]} max={[round(v,3) for v in mx]}")

    # Visibility raycast check
    vis = compute_visibility_from_camera()
    with open(VIS_REPORT_OUT, 'w', encoding='utf-8') as f:
        json.dump(vis, f, ensure_ascii=False, indent=2)
    for k, bl in vis.items():
        if bl:
            print(f"CAMERA RAY {k}: blockers={[(b['object'][0], b['dist']) for b in bl]}")
        else:
            print(f"CAMERA RAY {k}: CLEAR")

    # Clean unused meshes/materials/images not referenced by scene objects
    scene_objs = set(bpy.context.scene.objects)
    for o in list(bpy.data.objects):
        if o not in scene_objs:
            bpy.data.objects.remove(o, do_unlink=True)
    for me in list(bpy.data.meshes):
        if me.users == 0:
            bpy.data.meshes.remove(me)
    for m in list(bpy.data.materials):
        if m.users == 0:
            bpy.data.materials.remove(m)
    for im in list(bpy.data.images):
        if im.users == 0:
            bpy.data.images.remove(im)

    os.makedirs(os.path.dirname(GLB_OUT), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=GLB_OUT, export_format='GLB', export_yup=True, export_apply=True,
        export_animations=False, export_cameras=False, export_lights=False,
        export_image_format='WEBP', export_image_quality=80, export_extras=True,
    )
    raw_bytes = os.path.getsize(GLB_OUT)
    run_gltf_postprocess(raw_bytes)
    glb_bytes = os.path.getsize(GLB_OUT)
    with open(GLB_OUT, 'rb') as f:
        raw = f.read()
    jlen = struct.unpack_from('<I', raw, 12)[0]
    gj = json.loads(raw[20:20 + jlen].decode('utf-8'))
    prim_count = sum(len(m.get('primitives', [])) for m in gj.get('meshes', []))
    tri_count = 0
    for m in gj.get('meshes', []):
        for p in m.get('primitives', []):
            if 'indices' in p:
                tri_count += gj['accessors'][p['indices']]['count'] // 3
    manifest = build_manifest(ctx, gj, glb_bytes, prim_count, tri_count)
    with open(MANIFEST_OUT, 'w', encoding='utf-8') as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)
    print(f"EXPORT DONE: GLB={glb_bytes} bytes ({glb_bytes/1048576:.3f} MB), primitives={prim_count}, tris={tri_count}, images={len(gj.get('images', []))}")


if __name__ == '__main__':
    main()
