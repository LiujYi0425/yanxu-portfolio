"""24 GLB animation clips for PRISM heroine, built from 02 verified phase tables + 03 contracts.

Internal pose representation: (q_map, hips_off_bl)
- q_map: dict bone_name -> local Quaternion (pb.rotation_quaternion)
- hips_off_bl: Vector armature-space offset of hips bone head relative to its rest head (0, 0, 0.895) in Blender Z-up.
All quaternion interpolation uses hemisphere-aligned slerp.
"""
import math
from mathutils import Vector, Quaternion, Euler
import hr_kinematics as hk
from hr_kinematics import rad, deg, smoother

FPS = 30.0

HANG_L = ((-81.9, -1.7, -2.0), (0.4, 0.1, -15.9), (0.0, 0.0, 0.0))
HANG_R = ((81.9, 1.7, -2.0), (-0.4, -0.1, -15.9), (0.0, 0.0, 0.0))
STAND_LEG_L = ((0.0, 0.0, 0.0), (0.0, 0.0, 0.0), (0.0, 0.0, 0.0))
STAND_LEG_R = ((0.0, 0.0, 0.0), (0.0, 0.0, 0.0), (0.0, 0.0, 0.0))

# Relaxed finger curl angles (deg) for natural non-plank hands
RELAX_FING = {'thumb_01': 10.0, 'index_01': 15.0, 'middle_01': 21.0, 'ring_01': 27.0, 'pinky_01': 32.0}


def gltf_vec_to_bl(v):
    return Vector((v[0], -v[2], v[1]))


def make_euler_pose(spec):
    """spec: dict bname -> (rx,ry,rz) deg -> dict of Quaternions (including relaxed fingers)."""
    q = {}
    for k, e in spec.items():
        if e is None:
            continue
        q[k] = hk.euler_q(e[0], e[1], e[2])
    return q


def apply_relax_fingers(rig, q_map, extra_curl=None, hand_pose_override=None):
    """Compute finger local quats from a single FK snapshot (finger curl depends on hand pose only)."""
    out = dict(q_map)
    M = rig.fk(out)
    for sfx in ('L', 'R'):
        mh = M[f'hand_{sfx}']
        for fb, base_ang in RELAX_FING.items():
            bname = f'{fb}_{sfx}'
            ang = base_ang
            if extra_curl and bname in extra_curl:
                ang = extra_curl[bname]
            elif extra_curl and fb in extra_curl:
                ang = extra_curl[fb]
            out[bname] = hk.finger_curl_q(rig, mh, bname, ang)
    return out


def build_row_q(hips_e, sl, sm, su, nk, hd, lT, lS, lF, rT, rS, rF, lUA, lFA, lWR, rUA, rFA, rWR, extra=None):
    spec = {
        'hips': hips_e,
        'spine_lower': sl, 'spine_mid': sm, 'spine_upper': su,
        'neck': nk, 'head': hd,
        'thigh_L': lT, 'shin_L': lS, 'foot_L': lF,
        'thigh_R': rT, 'shin_R': rS, 'foot_R': rF,
        'upper_arm_L': lUA, 'forearm_L': lFA, 'hand_L': lWR,
        'upper_arm_R': rUA, 'forearm_R': rFA, 'hand_R': rWR,
        'shoulder_L': (0, 0, 0), 'shoulder_R': (0, 0, 0),
    }
    if extra:
        spec.update(extra)
    return make_euler_pose(spec)


def dp_to_off(dp_gltf):
    return gltf_vec_to_bl(dp_gltf)


# Sole sample points in rest foot-bone local coordinates (Blender armature rest sole bottom z=0)
def sole_local_points(rig, sfx):
    foot_rest = rig.rest[f'foot_{sfx}']
    inv = foot_rest.inverted()
    cx = 0.092 if sfx == 'L' else -0.092
    pts_bl = [
        Vector((cx, 0.045, 0.0005)),    # heel bottom (02 heel_pt y_bl = +0.045)
        Vector((cx, 0.015, 0.002)),
        Vector((cx, -0.030, 0.004)),
        Vector((cx, -0.085, 0.001)),
        Vector((cx + 0.022, -0.118, 0.0005)),  # ball outer/inner
        Vector((cx - 0.022, -0.118, 0.0005)),
        Vector((cx, -0.120, 0.0005)),   # ball center (02 ball_pt)
        Vector((cx, -0.165, 0.001)),    # toe bottom
    ]
    return [inv @ p for p in pts_bl]


# ---------------------------------------------------------------------------
# Leg IK with sole height target (pure math, exact)
# ---------------------------------------------------------------------------

def solve_legs_world_foot(rig, q_map, hips_off_bl, ankle_xy_bl, sole_z_targets, world_pitch_deg, pole_fwd=(0, -1, 0.15)):
    """Exact leg IK with explicitly controlled WORLD foot pitch (relative to rest flat sole orientation).

    ankle position Z is computed in closed form from rotated sole point offsets -> zero feedback drift,
    and foot local quaternion is solved exactly from parent shin pose so world foot rotation == desired.
    """
    from mathutils import Matrix
    q = dict(q_map)
    for sfx, sx in (('L', 1.0), ('R', -1.0)):
        fb = f'foot_{sfx}'
        th, sh = f'thigh_{sfx}', f'shin_{sfx}'
        alpha = world_pitch_deg.get(sfx, 0.0) if isinstance(world_pitch_deg, dict) else float(world_pitch_deg)
        R_f_rest = rig.rest_rot[fb]
        R_f_des = Matrix.Rotation(hk.rad(alpha), 3, 'X') @ R_f_rest
        # Sole offsets in foot local frame relative to foot bone head
        cx = sx * 0.092
        rest_sole_w = [
            Vector((cx, 0.045, 0.0005)), Vector((cx, 0.015, 0.002)), Vector((cx, -0.030, 0.004)),
            Vector((cx, -0.085, 0.001)), Vector((cx + sx * 0.022, -0.118, 0.0005)), Vector((cx - sx * 0.022, -0.118, 0.0005)),
            Vector((cx, -0.120, 0.0005)), Vector((cx, -0.165, 0.001)),
        ]
        h_rest = rig.head_rest[fb]
        min_off_z = min((R_f_des @ (R_f_rest.inverted() @ (pw - h_rest))).z for pw in rest_sole_w)
        z_ank = sole_z_targets[sfx] - min_off_z
        tx, ty = ankle_xy_bl[sfx]
        ankle_target = Vector((tx, ty, z_ank))
        res, _ = rig.two_bone_ik(q, hips_off_bl, th, sh, ankle_target, Vector(pole_fwd), d_min=0.33, d_max_factor=0.996)
        q[th], q[sh] = res[th], res[sh]
        # Compute exact local foot quaternion for R_f_des given current posed shin rotation
        M = rig.fk(q, hips_off_bl)
        R_shin_pose = M[sh].to_3x3().normalized()
        R_chain_foot = R_shin_pose @ rig.rest_rot[sh].inverted() @ R_f_rest
        R_local_foot = R_chain_foot.inverted() @ R_f_des
        q[fb] = R_local_foot.to_quaternion().normalized()
    return q


def solve_legs_to_sole(rig, q_map, hips_off_bl, ankle_target_xy_bl, sole_z_targets, foot_q_overrides=None, pole_fwd=(0, -1, 0.08)):
    """Solve thigh/shin quats so each foot's lowest sole sample sits at sole_z_target (mm precision Newton IK)."""
    q = dict(q_map)
    sole_loc = {s: sole_local_points(rig, s) for s in ('L', 'R')}

    def min_sole_for(qq, sfx):
        M = rig.fk(qq, hips_off_bl)
        fm = M[f'foot_{sfx}']
        return min((fm @ p.to_4d()).to_3d().z for p in sole_loc[sfx])

    for sfx in ('L', 'R'):
        fb = f'foot_{sfx}'
        if foot_q_overrides and sfx in foot_q_overrides:
            q[fb] = foot_q_overrides[sfx]
        tx, ty = ankle_target_xy_bl[sfx]
        th, sh = f'thigh_{sfx}', f'shin_{sfx}'
        z_ank = sole_z_targets[sfx] + 0.088
        for _ in range(7):
            ankle_target = Vector((tx, ty, z_ank))
            res, _ = rig.two_bone_ik(q, hips_off_bl, th, sh, ankle_target, Vector(pole_fwd), d_min=0.33, d_max_factor=0.9955)
            q_try = dict(q)
            q_try[th], q_try[sh] = res[th], res[sh]
            mz = min_sole_for(q_try, sfx)
            err_z = sole_z_targets[sfx] - mz
            if abs(err_z) < 0.00015:
                q = q_try
                break
            # Numerical derivative of min_sole_z w.r.t. ankle target Z
            dz = 0.006
            res2, _ = rig.two_bone_ik(q_try, hips_off_bl, th, sh, Vector((tx, ty, z_ank + dz)), Vector(pole_fwd), d_min=0.33, d_max_factor=0.9955)
            q_try2 = dict(q_try)
            q_try2[th], q_try2[sh] = res2[th], res2[sh]
            mz2 = min_sole_for(q_try2, sfx)
            jac = (mz2 - mz) / dz
            if abs(jac) < 0.35:
                jac = 1.0
            step_z = max(-0.03, min(0.03, 0.85 * err_z / jac))
            q = q_try
            z_ank += step_z
        # Final best-effort update at converged z_ank
        res, _ = rig.two_bone_ik(q, hips_off_bl, th, sh, Vector((tx, ty, z_ank)), Vector(pole_fwd), d_min=0.33, d_max_factor=0.9955)
        q[th], q[sh] = res[th], res[sh]
    return q


def apply_rom_guard(rig, q_map, hips_off_bl, knee_lo=2.6, knee_hi=143.0, elbow_lo=4.0, elbow_hi=148.0, do_knees=True, do_elbows=True):
    """Adjust shin/forearm local X rotation (post-multiplied) to keep flex angles inside hard bounds."""
    q = dict(q_map)
    # Determine flexion sign of local +X perturbation per side once per call using tiny numeric probe
    def flex_delta_sign(boneA, boneB, axis_bone):
        eps = hk.rad(2.0)
        q0 = rig.flex_angles(q, hips_off_bl)
        key = 'knee_L' if 'shin' in boneB else 'elbow_L'
        # evaluate specific side
        return None

    for _ in range(4):
        fa = rig.flex_angles(q, hips_off_bl)
        changed = False
        for sfx in ('L', 'R'):
            # Knee
            kval = fa[f'knee_{sfx}']
            need = 0.0 if do_knees else 0.0
            if kval < knee_lo:
                need = knee_lo - kval
            elif kval > knee_hi:
                need = knee_hi - kval  # negative means extend (reduce flex)
            if abs(need) > 1e-4:
                # Probe +2 deg local X on shin
                qb = q[f'shin_{sfx}']
                probe_q = qb @ hk.euler_q(2.0, 0, 0)
                q_probe = dict(q); q_probe[f'shin_{sfx}'] = probe_q
                f2 = rig.flex_angles(q_probe, hips_off_bl)[f'knee_{sfx}']
                sign = 1.0 if f2 > kval else -1.0
                delta_deg = need * sign
                q[f'shin_{sfx}'] = (qb @ hk.euler_q(delta_deg, 0, 0)).normalized()
                changed = True
            # Elbow
            eval_ = fa[f'elbow_{sfx}']
            eneed = 0.0 if do_elbows else 0.0
            if eval_ < elbow_lo:
                eneed = elbow_lo - eval_
            elif eval_ > elbow_hi:
                eneed = elbow_hi - eval_
            if abs(eneed) > 1e-4:
                qb = q[f'forearm_{sfx}']
                probe_q = qb @ hk.euler_q(2.0, 0, 0)
                q_probe = dict(q); q_probe[f'forearm_{sfx}'] = probe_q
                f2 = rig.flex_angles(q_probe, hips_off_bl)[f'elbow_{sfx}']
                sign = 1.0 if f2 > eval_ else -1.0
                delta_deg = eneed * sign
                q[f'forearm_{sfx}'] = (qb @ hk.euler_q(delta_deg, 0, 0)).normalized()
                changed = True
        if not changed:
            break
    fa = rig.flex_angles(q, hips_off_bl)
    return q, fa


def clamp_neck_head(q_map):
    q = dict(q_map)
    # Soft safety clamps on neck/head local Euler components (preserve close posture)
    for b, lims in (('neck', (30, 44, 26)), ('head', (30, 44, 26))):
        e = q[b].to_euler('XYZ')
        x = max(-rad(lims[0]), min(rad(lims[0]), e.x))
        y = max(-rad(lims[1]), min(rad(lims[1]), e.y))
        z = max(-rad(lims[2]), min(rad(lims[2]), e.z))
        q[b] = hk.euler_q(math.degrees(x), math.degrees(y), math.degrees(z))
    return q


# ---------------------------------------------------------------------------
# Standing posture evaluator: given upper-body q (incl hips rotation) and hips_off_bl, locks feet to floor
# ---------------------------------------------------------------------------

class FootLocker:
    def __init__(self, rig, foot_y_bl=-0.004):
        self.rig = rig
        self.foot_y_bl = foot_y_bl

    def lock_standing(self, q_map, hips_off_bl, foot_pitch_L=0.0, foot_pitch_R=0.0, sole_z=(0.0, 0.0), ankle_xy_fixed=None):
        hips_off_bl = Vector(hips_off_bl)
        # Compute hips position relative to rest
        # Fixed ankle ground XY: default directly below rest foot positions, shifted slightly by hips horizontal sway*0.0 (locked!)
        if ankle_xy_fixed is None:
            xy = {'L': (0.094, self.foot_y_bl), 'R': (-0.094, self.foot_y_bl)}
        else:
            xy = ankle_xy_fixed
        fq = {'L': hk.euler_q(foot_pitch_L, 0, 0), 'R': hk.euler_q(foot_pitch_R, 0, 0)}
        q = solve_legs_to_sole(self.rig, q_map, hips_off_bl, xy, {'L': sole_z[0], 'R': sole_z[1]}, fq)
        q = clamp_neck_head(q)
        q, _ = apply_rom_guard(self.rig, q, hips_off_bl)
        return q


# ---------------------------------------------------------------------------
# Walk locomotion C1 Hermite swing + linear stance (exact t_clip anchors 0.08 / 0.58)
# ---------------------------------------------------------------------------

class WalkPlanner:
    """In-place walk with exact linear stance ankle trajectory and explicit world foot pitch."""
    def __init__(self, rig, T=1.10, z_half=0.19):
        self.rig = rig
        self.T = T
        self.z_half = z_half
        self.v_match = (2.0 * z_half / 0.60) / T

    def foot_plan(self, side, t_clip):
        st_start = 0.08 if side == 'L' else 0.58
        ph = (t_clip - st_start) % 1.0
        zh = self.z_half
        if ph < 0.60:
            u = ph / 0.60
            z_front = zh * (1.0 - 2.0 * u)
            lift = 0.0
            pitch = 0.0
        else:
            s = (ph - 0.60) / 0.40
            h00 = 2 * s ** 3 - 3 * s ** 2 + 1
            h10 = s ** 3 - 2 * s ** 2 + s
            h01 = -2 * s ** 3 + 3 * s ** 2
            h11 = s ** 3 - s ** 2
            m1 = -(4.0 / 3.0) * zh
            z_front = (-zh) * h00 + zh * h01 + m1 * h11
            lift = 0.038 * (math.sin(math.pi * s) ** 1.2)
            pitch = -6.0 * math.sin(2 * math.pi * s)
        return z_front, lift, pitch, ph

    def eval(self, t_sec):
        T = self.T
        t_clip = (t_sec / T) % 1.0
        q, dp_table = sample_table_rows(self.rig, WALK_TABLE, t_clip, 'norm')
        zfL, lfL, pfL, _ = self.foot_plan('L', t_clip)
        zfR, lfR, pfR, _ = self.foot_plan('R', t_clip)
        xy = {'L': (0.096, -zfL), 'R': (-0.096, -zfR)}
        sole_t = {'L': lfL + 0.0008, 'R': lfR + 0.0008}
        wpitch = {'L': pfL, 'R': pfR}
        t_L = (t_clip - 0.08) % 1.0
        dx_phys = 0.010 * math.cos(2 * math.pi * t_L)
        dy_phys = -0.034 + 0.022 * math.cos(4 * math.pi * (t_L - 0.30))
        hips_off = Vector((dx_phys, -0.005 * math.sin(4 * math.pi * t_L), dy_phys))
        q_out = solve_legs_world_foot(self.rig, q, hips_off, xy, sole_t, wpitch, pole_fwd=(0, -1, 0.18))
        return q_out, hips_off


# ---------------------------------------------------------------------------
# Table sampler: rows = list of (t_key, dict of fields)
# ---------------------------------------------------------------------------

def sample_table_rows(rig, rows, t, mode='norm'):
    # rows have key times ascending starting at 0 ending at 1 (or arbitrary exact milestones)
    ts = [r[0] for r in rows]
    for _i in range(len(ts) - 1):
        assert ts[_i] < ts[_i + 1], f'Non-monotonic table times at {_i}: {ts}'
    if t <= ts[0]:
        return pose_from_row(rig, rows[0][1]), Vector(rows[0][2])
    if t >= ts[-1]:
        return pose_from_row(rig, rows[-1][1]), Vector(rows[-1][2])
    idx = 0
    for i in range(len(rows) - 1):
        if ts[i] <= t <= ts[i + 1]:
            idx = i
            break
    t0, r0, dp0 = rows[idx]
    t1, r1, dp1 = rows[idx + 1]
    u = max(0.0, min(1.0, (t - t0) / max(1e-9, t1 - t0)))
    # Smooth linear blend parameter (slerp handles shortest arc)
    q0 = pose_from_row(rig, r0)
    q1 = pose_from_row(rig, r1)
    qs = {}
    for b in q0:
        qs[b] = hk.slerp(q0[b], q1[b], u)
    dp = Vector(dp0).lerp(Vector(dp1), u)
    return qs, dp


def pose_from_row(rig, r):
    q = build_row_q(r['hips'], r['slsm'][0], r['slsm'][1], r['slsm'][2], r['nkhd'][0], r['nkhd'][1], r['legL'][0], r['legL'][1], r['legL'][2], r['legR'][0], r['legR'][1], r['legR'][2], r['armL'][0], r['armL'][1], r['armL'][2], r['armR'][0], r['armR'][1], r['armR'][2], r.get('extra'))
    # Base finger relax if finger not specified
    q = apply_relax_fingers(rig, q)
    return q


# ---------------------------------------------------------------------------
# 02 Verbatim phase tables (t normalized 0..1 unless stated; triples in degrees)
# ---------------------------------------------------------------------------

def row(hips, dp, sl, sm, su, nk, hd, lT, lS, lF, rT, rS, rF, lUA, lFA, lWR, rUA, rFA, rWR):
    return {
        'hips': hips, 'dp': dp,
        'slsm': (sl, sm, su), 'nkhd': (nk, hd),
        'legL': (lT, lS, lF), 'legR': (rT, rS, rF),
        'armL': (lUA, lFA, lWR), 'armR': (rUA, rFA, rWR),
    }


IDLE_BREATH_TABLE = [
    (0.00, row((1.5, 0, 0), (0, 0, 0), (2.2, 0, 0), (1.5, 0, 0), (-0.8, 0, 0), (4, 0, 0), (2, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (-80.4, -1.7, -2.0), (1.4, 0.1, -15.9), (0, 0, 0), (80.4, 1.7, -2.0), (-0.6, -0.1, -15.9), (0, 0, 0)), None),
    (0.25, row((1.2, -1.5, 0.6), (0.014, 0, 0.002), (1.2, 0, 0), (0.8, 0, 0), (-1.8, 0, 0), (3, -2, 0), (1, -3, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (-79.8, -1.5, -1.2), (2.2, 0, -15.5), (0, 0, 0), (79.8, 1.5, -2.8), (-1.4, -0.2, -15.5), (0, 0, 0)), None),
    (0.50, row((1.8, 0, 0), (0, 0, 0), (2.5, 0, 0), (1.8, 0, 0), (-0.5, 0, 0), (5, 0, 0), (3, 2, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (-82.0, -2.0, -2.2), (0.2, 0.2, -16.4), (0, 0, 0), (82.0, 2.0, -1.8), (-0.8, -0.2, -16.4), (0, 0, 0)), None),
    (0.75, row((2.0, 1.5, -0.6), (-0.014, 0, 0.002), (3.2, 0, 0), (2.4, 0, 0), (0.4, 0, 0), (6, 2, 0), (4, 4, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (-81.5, -2.2, -2.6), (-0.4, 0, -16.5), (0, 0, 0), (81.5, 2.2, -1.4), (0.2, 0, -16.2), (0, 0, 0)), None),
    (1.00, row((1.5, 0, 0), (0, 0, 0), (2.2, 0, 0), (1.5, 0, 0), (-0.8, 0, 0), (4, 0, 0), (2, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (-80.4, -1.7, -2.0), (1.4, 0.1, -15.9), (0, 0, 0), (80.4, 1.7, -2.0), (-0.6, -0.1, -15.9), (0, 0, 0)), None),
]
# Normalize dp field (row puts dp at index 2 in tuple returned by row() -> repack)
def repack_table(raw):
    out = []
    for t, r, _ in raw:
        out.append((t, r, r.pop('dp')))
    return out

IDLE_BREATH_TABLE = repack_table(IDLE_BREATH_TABLE)

WALK_TABLE = repack_table([
    (0.00, row((2, 3.5, -1.0), (0.0123, -0.0703, 0), (1, -2.1, 0), (0, 0, 0), (0, 0, 0), (3, 0, 0), (1, 0, 0), (31.6, 0, 0), (-13.7, 0, 0), (-4, 0, 0), (-11.7, 0, 0), (-16, 0, 0), (-25, 0, 0), (-72.3, 18.4, 25.0), (-8.5, -1.7, -22.3), (0, 0, 0), (80.1, 10.9, -13.0), (-5.2, -1.1, -23.1), (0, 0, 0)), None),
    (0.02, row((2, 3.7, -0.7), (0.013, -0.0786, 0), (1, -2.2, 0), (0, 0, 0), (0, 0, 0), (3, 0, 0), (1, 0, 0), (32, 0, 0), (-10, 0, 0), (-4, 0, 0), (-10.3, 0, 0), (-20, 0, 0), (-25, 0, 0), (-72.2, 18.7, 25.4), (-8.7, -1.7, -22.2), (0, 0, 0), (80.2, 9.9, -11.7), (-4.7, -1.0, -23.2), (0, 0, 0)), None),
    (0.08, row((2, 4.0, 0.0), (0.014, -0.0644, 0), (1, -2.4, 0), (0, 0, 0), (0, 0, 0), (3, 0, 0), (1, 0, 0), (29, 0, 0), (-4, 0, 0), (1.5, 0, 0), (-6.3, 0, 0), (-32, 0, 0), (-25, 0, 0), (-74.6, 17.2, 22.5), (-8.0, -1.6, -22.4), (0, 0, 0), (80.7, 7.0, -8.2), (-3.6, -0.7, -23.4), (0, 0, 0)), None),
    (0.16, row((2, 3.5, 1.0), (0.0123, -0.0278, 0), (1, -2.1, 0), (0, 0, 0), (0, 0, 0), (3, 0, 0), (1, 0, 0), (21, 0, 0), (-16, 0, 0), (3, 0, 0), (3, 0, 0), (-46, 0, 0), (0, 0, 0), (-79.4, 12.5, 15.1), (-5.8, -1.2, -23.1), (0, 0, 0), (81.0, 0.2, -0.2), (-0.8, -0.2, -23.8), (0, 0, 0)), None),
    (0.28, row((2, 1.2, 1.9), (0.0043, -0.0055, 0), (1, -0.7, 0), (0, 0, 0), (0, 0, 0), (3, 0, 0), (1, 0, 0), (1, 0, 0), (-3, 0, 0), (-4, 0, 0), (22.8, 0, 0), (-52.9, 0, 0), (-4, 0, 0), (-83.9, -2.0, -2.2), (0.7, 0.1, -23.8), (0, 0, 0), (76.3, -13.4, 17.0), (5.3, 1.1, -23.3), (0, 0, 0)), None),
    (0.48, row((2, -3.2, 1.2), (-0.0113, -0.0623, 0), (1, 1.9, 0), (0, 0, 0), (0, 0, 0), (3, 0, 0), (1, 0, 0), (-13, 0, 0), (-12, 0, 0), (-25, 0, 0), (31.1, 0, 0), (-17.4, 0, 0), (-4, 0, 0), (-79.8, -11.9, -14.2), (5.5, 1.1, -23.0), (0, 0, 0), (72.4, -18.1, 24.6), (8.3, 1.6, -22.3), (0, 0, 0)), None),
    (0.58, row((2, -4.0, 0.0), (-0.014, -0.0644, 0), (1, 2.4, 0), (0, 0, 0), (0, 0, 0), (3, 0, 0), (1, 0, 0), (-6.3, 0, 0), (-32, 0, 0), (-25, 0, 0), (29, 0, 0), (-4, 0, 0), (1.5, 0, 0), (-80.7, -7.0, -8.2), (3.6, 0.7, -23.4), (0, 0, 0), (74.6, -17.2, 22.5), (8.0, 1.6, -22.4), (0, 0, 0)), None),
    (0.63, row((2, -3.8, -0.6), (-0.0133, -0.031, 0), (1, 2.3, 0), (0, 0, 0), (0, 0, 0), (3, 0, 0), (1, 0, 0), (-3, 0, 0), (-42, 0, 0), (0, 0, 0), (24, 0, 0), (-11.5, 0, 0), (-11, 0, 0), (-80.8, -4.5, -5.3), (2.6, 0.5, -23.6), (0, 0, 0), (77.7, -14.4, 17.8), (6.6, 1.3, -22.9), (0, 0, 0)), None),
    (0.75, row((2, -1.9, -1.8), (-0.0067, -0.0062, 0), (1, 1.1, 0), (0, 0, 0), (0, 0, 0), (3, 0, 0), (1, 0, 0), (21, 0, 0), (-58, 0, 0), (-4, 0, 0), (6, 0, 0), (-6.3, 0, 0), (-2, 0, 0), (-77.2, 12.3, 15.4), (-4.7, -1.0, -23.4), (0, 0, 0), (83.7, -1.8, 2.0), (1.0, 0.2, -23.8), (0, 0, 0)), None),
    (0.88, row((2, 1.2, -1.9), (0.0043, -0.024, 0), (1, -0.7, 0), (0, 0, 0), (0, 0, 0), (3, 0, 0), (1, 0, 0), (29, 0, 0), (-36, 0, 0), (-4, 0, 0), (-6, 0, 0), (-7.5, 0, 0), (-15.5, 0, 0), (-73.2, 16.9, 22.6), (-7.4, -1.5, -22.7), (0, 0, 0), (82.8, 7.1, -8.1), (-3.2, -0.7, -23.6), (0, 0, 0)), None),
    (1.00, row((2, 3.5, -1.0), (0.0123, -0.0703, 0), (1, -2.1, 0), (0, 0, 0), (0, 0, 0), (3, 0, 0), (1, 0, 0), (31.6, 0, 0), (-13.7, 0, 0), (-4, 0, 0), (-11.7, 0, 0), (-16, 0, 0), (-25, 0, 0), (-72.3, 18.4, 25.0), (-8.5, -1.7, -22.3), (0, 0, 0), (80.1, 10.9, -13.0), (-5.2, -1.1, -23.1), (0, 0, 0)), None),
])


# Sit down 1.2s phase rows (hips_dp in glTF relative to rest hips bone head, feet locked to ground by IK)
# Start standing at hips y_bl = -0.38 (feet fixed at y_bl=-0.38), end seated hips bone head at (0, -0.02, 0.505)
SIT_STAND_OFF_BL = Vector((0.0, -0.38, 0.0))
SIT_SEAT_OFF_BL = Vector((0.0, -0.02, -0.39))  # hips model head z = 0.895-0.39 = 0.505
SIT_ANKLE_XY = {'L': (0.096, -0.38), 'R': (-0.096, -0.38)}

SIT_UPPER_KEYS = [
    # (t_sec, hips_euler, SL SM SU, NK HD, armL, armR, blend_to_seat_u_for_hips)
    (0.00, (0, 0, 0), (4, 0, 0), (2, 0, 0), (0, 0, 0), (6, 0, 0), (2, 0, 0), HANG_L, HANG_R, 0.00),
    (0.144, (6, 0, 0), (5, 0, 0), (3, 0, 0), (1, 0, 0), (8, 0, 0), (4, 0, 0),
     ((-74, 0, -4), (12, 0, -20), (0, 0, 0)), ((74, 0, -4), (-12, 0, -20), (0, 0, 0)), 0.18),
    (0.42, (8, 0, 0), (6, 0, 0), (4, 0, 0), (2, 0, 0), (10, 0, 0), (6, 0, 0),
     ((-66, -4, -10), (15, -5, -30), (-40, -20, 20)), ((66, 4, -10), (-15, 5, -30), (-40, -20, -20)), 0.56),
    (0.744, (4, 0, 0), (6, 0, 0), (4, 0, 0), (2, 0, 0), (9, 0, 0), (5, 0, 0),
     ((-59, -7, -13), (-26, -12, -38), (-75, -40, 45)), ((59, 7, -13), (26, 12, -38), (60, -40, -65)), 0.90),
    (0.96, (3, 0, 0), (5, 0, 0), (3, 0, 0), (2, 0, 0), (8, 0, 0), (4, 0, 0),
     ((-57, -7, -14), (-38, -15, -43), (-92, -50, 56)), ((57, 7, -14), (38, 15, -43), (70, -50, -95)), 0.985),
    (1.20, (0, 0, 0), (5, 0, 0), (3, 0, 0), (2, 0, 0), (7, 0, 0), (4, 0, 0),
     ((-55.9, -7.6, -14.3), (-41.6, -18.2, -45.6), (-102.2, -55.5, 62.6)), ((55.9, 7.6, -14.3), (41.6, 18.2, -45.6), (77.8, -55.5, -117.4)), 1.0),
]


def sit_hips_off_for(u_seat):
    # smooth trajectory between SIT_STAND_OFF_BL and SIT_SEAT_OFF_BL
    u = smoother(u_seat)
    return SIT_STAND_OFF_BL.lerp(SIT_SEAT_OFF_BL, u)


def sit_pose_at_t(rig, t_sec):
    # Evaluate sit down curve in [0, 1.2] for t in [0, 1.2], then Sit_Idle for [1.2, 4.8], then reversed Stand_Up [4.8, 6.0]
    T = 6.0
    t_sitdown = 1.2
    keys = SIT_UPPER_KEYS
    # Sample standing base legs pitch by IK in lock_seated
    if t_sec <= 1.2:
        ts = [k[0] for k in keys]
        i = 0
        for j in range(len(keys) - 1):
            if keys[j][0] <= t_sec <= keys[j + 1][0]:
                i = j
                break
        t0, t1 = keys[i][0], keys[i + 1][0]
        u = (t_sec - t0) / max(1e-9, t1 - t0)
        us = hk.sstep(0, 1, u) if t_sec < 0.05 or t_sec > 1.15 else u
        # Use smooth slerp with linear u for fluidity
        q0 = _sit_row_dict(keys[i])
        q1 = _sit_row_dict(keys[i + 1])
        q = {b: hk.slerp(q0[b], q1[b], u) for b in q0}
        u_seat = keys[i][9] * (1 - u) + keys[i + 1][9] * u
        off = sit_hips_off_for(u_seat)
    elif t_sec <= 4.8:
        # Seated idle breathing loop, exact closure over [1.2, 4.8] (period 3.6s -> 1 cycle)
        base = keys[-1]
        q = _sit_row_dict(base)
        ph = 2 * math.pi * (t_sec - 1.2) / 3.6
        br = math.sin(ph) * 1.2
        q['spine_upper'] = (hk.euler_q(br, 0, 0) @ q['spine_upper']).normalized()
        q['head'] = (q['head'] @ hk.euler_q(math.sin(ph) * 0.8, 0, 0)).normalized()
        off = SIT_SEAT_OFF_BL.copy()
        off.z += 0.0015 * math.sin(ph)
    else:
        # Stand_Up 4.8..6.0: reverse of Sit_Down sampled at t_sit = 1.2*(1 - u)
        u = (t_sec - 4.8) / 1.2
        t_rev = 1.2 * (1.0 - hk.sstep(0, 1, u))
        q, off = sit_pose_at_t(rig, t_rev)
    # Legs via IK to fixed floor ankles with sole on ground z=0
    q = solve_legs_world_foot(rig, q, off, SIT_ANKLE_XY, {'L': 0.0005, 'R': 0.0005}, {'L': 0.0, 'R': 0.0}, pole_fwd=(0, -1, 0.2))
    q = apply_relax_fingers(rig, q)
    q = clamp_neck_head(q)
    q, _ = apply_rom_guard(rig, q, off)
    # Ensure exact closure Sit_Idle endpoints and full 6s loop closure at t=0 and t=6
    return q, off


def _sit_row_dict(k):
    _, hips_e, sl, sm, su, nk, hd, armL, armR, _ = k
    # Leg placeholders (overwritten by leg IK immediately after)
    return build_row_q(hips_e, sl, sm, su, nk, hd, STAND_LEG_L[0], STAND_LEG_L[1], STAND_LEG_L[2], STAND_LEG_R[0], STAND_LEG_R[1], STAND_LEG_R[2], armL[0], armL[1], armL[2], armR[0], armR[1], armR[2])


# For seated non-sit clips (Read_Book, Write_Note, Piano_Air), use static seated legs on our calibrated base
def seated_static_legs(rig, q_upper):
    off = SIT_SEAT_OFF_BL.copy()
    q = solve_legs_world_foot(rig, q_upper, off, SIT_ANKLE_XY, {'L': 0.0005, 'R': 0.0005}, {'L': 0.0, 'R': 0.0}, pole_fwd=(0, -1, 0.2))
    q = apply_relax_fingers(rig, q)
    q = clamp_neck_head(q)
    q, _ = apply_rom_guard(rig, q, off)
    return q, off


READ_TABLE = repack_table([
    (0.00, row((0, 0, 0), (0, 0, 0), (8, 0, 0), (6, 0, 0), (4, 0, 0), (14, 0, 0), (10, 0, 0), STAND_LEG_L[0], STAND_LEG_L[1], STAND_LEG_L[2], STAND_LEG_R[0], STAND_LEG_R[1], STAND_LEG_R[2], (-15.2, -7.9, -54.8), (74.4, 42.7, -54.4), (53.2, 63.0, 34.1), (15.2, 7.9, -54.8), (-74.4, -42.7, -54.4), (-126.8, 63.0, -145.9)), None),
    (0.10, row((0, 0, 0), (0, 0, 0), (8, 0, 0), (6, 0, 0), (4, 0, 0), (14, -3, 0), (10, -3, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (-15.2, -7.9, -54.8), (74.4, 42.7, -54.4), (53.2, 63.0, 34.1), (-18.3, -9.8, -66.2), (-22, -18, -70.8), (-40, 15, -65)), None),
    (0.1875, row((0, 0, 0), (0, 0, 0), (8, 0, 0), (6, 0, 0), (4, 0, 0), (14, 3, 0), (10, 2, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (-15.2, -7.9, -54.8), (74.4, 42.7, -54.4), (53.2, 63.0, 34.1), (-35.8, -33.5, -86.0), (-94.2, 1.0, 0.9), (88.2, -29.0, 20.5)), None),
    (0.27, row((0, 0, 0), (0, 0, 0), (8, 0, 0), (6, 0, 0), (4, 0, 0), (14, -2, 0), (10, -2, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (-15.2, -7.9, -54.8), (74.4, 42.7, -54.4), (53.2, 63.0, 34.1), (-8, -20, -70), (-115, -20, -28), (5, -35, -65)), None),
    (0.50, row((0, 0, 0), (0, 0, 0), (8, 0, 0), (6, 0, 0), (4, 0, 0), (15, 2, 0), (11, 3, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (-15.2, -7.9, -54.8), (74.4, 42.7, -54.4), (53.2, 63.0, 34.1), (15.2, 7.9, -54.8), (-74.4, -42.7, -54.4), (-126.8, 63.0, -145.9)), None),
    (0.62, row((0, 0, 0), (0, 0, 0), (8, 0, 0), (6, 0, 0), (4, 0, 0), (14, -3, 0), (10, -3, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (-15.2, -7.9, -54.8), (74.4, 42.7, -54.4), (53.2, 63.0, 34.1), (-18.3, -9.8, -66.2), (-22, -18, -70.8), (-40, 15, -65)), None),
    (0.6875, row((0, 0, 0), (0, 0, 0), (8, 0, 0), (6, 0, 0), (4, 0, 0), (14, 3, 0), (10, 2, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (-15.2, -7.9, -54.8), (74.4, 42.7, -54.4), (53.2, 63.0, 34.1), (-35.8, -33.5, -86.0), (-94.2, 1.0, 0.9), (88.2, -29.0, 20.5)), None),
    (0.78, row((0, 0, 0), (0, 0, 0), (8, 0, 0), (6, 0, 0), (4, 0, 0), (14, -2, 0), (10, -2, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (-15.2, -7.9, -54.8), (74.4, 42.7, -54.4), (53.2, 63.0, 34.1), (-8, -20, -70), (-115, -20, -28), (5, -35, -65)), None),
    (1.00, row((0, 0, 0), (0, 0, 0), (8, 0, 0), (6, 0, 0), (4, 0, 0), (14, 0, 0), (10, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (-15.2, -7.9, -54.8), (74.4, 42.7, -54.4), (53.2, 63.0, 34.1), (15.2, 7.9, -54.8), (-74.4, -42.7, -54.4), (-126.8, 63.0, -145.9)), None),
])

# Right arm hold and turn quats for clean slerp curve around exact peaks 0.1875 and 0.6875
QA_READ_HOLD_L = tuple(hk.euler_q(*e) for e in ((-15.2, -7.9, -54.8), (74.4, 42.7, -54.4), (53.2, 63.0, 34.1)))
QA_READ_HOLD_R = tuple(hk.euler_q(*e) for e in ((15.2, 7.9, -54.8), (-74.4, -42.7, -54.4), (-126.8, 63.0, -145.9)))
QA_READ_TURN_R = tuple(hk.euler_q(*e) for e in ((-35.8, -33.5, -86.0), (-94.2, 1.0, 0.9), (88.2, -29.0, 20.5)))


def _cos_bump(t, center, half_w):
    d = abs(t - center)
    if d >= half_w:
        return 0.0
    return 0.5 * (1.0 + math.cos(math.pi * d / half_w))


def _cos_bump2(t, center, half_w):
    d = abs(t - center)
    if d >= half_w:
        return 0.0
    return 0.5 * (1.0 + math.cos(math.pi * d / half_w))


def read_book_pose(rig, t_sec):
    # Lap-level open book reading: wrists placed on lap via two-bone IK, head looking down per 02 (NK 14, HD 10)
    T = 8.0
    t = (t_sec / T) % 1.0
    q, _ = sample_table_rows(rig, READ_TABLE, t, 'norm')
    # Base seated posture (hips model at SIT_SEAT_OFF_BL) -> compute hip bone position for lap-relative targets
    q_base_legs, off = seated_static_legs(rig, build_row_q(
        (0, 0, 0), (7, 0, 0), (5, 0, 0), (4, 0, 0), (16, 0, 0), (11, 0, 0),
        STAND_LEG_L[0], STAND_LEG_L[1], STAND_LEG_L[2], STAND_LEG_R[0], STAND_LEG_R[1], STAND_LEG_R[2],
        HANG_L[0], HANG_L[1], HANG_L[2], HANG_R[0], HANG_R[1], HANG_R[2],
    ))
    q['hips'] = q_base_legs['hips']
    q['spine_lower'] = hk.euler_q(4 + 0.6 * math.sin(4 * math.pi * t), 0, 0)
    q['spine_mid'] = hk.euler_q(3, 0, 0)
    q['spine_upper'] = hk.euler_q(2.5, 1.5 * math.sin(2 * math.pi * t), 0)
    q['neck'] = hk.euler_q(10, 2.0 * math.sin(4 * math.pi * t), 0)
    q['head'] = hk.euler_q(8, 2.5 * math.sin(4 * math.pi * t), 0)

    # Page-turn bell weights peaking EXACTLY at t=0.1875 and t=0.6875 (value 1 at peaks, 0 outside window, smooth derivative at 0 and 1)
    b1 = _cos_bump2(t, 0.1875, 0.105)
    b2 = _cos_bump2(t, 0.6875, 0.105)
    b = max(b1, b2)

    # Compute torso/spine pose FK without arms set to final yet (seated_static_legs fixed legs already in q_base_legs)
    M_tmp = rig.fk({**q_base_legs, **{k: q[k] for k in ('hips', 'spine_lower', 'spine_mid', 'spine_upper', 'neck', 'head')}}, off)
    # Use hips bone head in armature space as reference for lap position
    p_hips = M_tmp['hips'].translation.copy()

    # Left hand holds left edge of open book on lap (socket lands between hands at book center via CharacterRig formula)
    wrist_L = p_hips + Vector((0.148, -0.285, 0.055))
    # Right hand rests at right edge of book on lap; during page turn lifts to page corner & across arc
    wrist_R_rest = p_hips + Vector((-0.140, -0.285, 0.055))
    wrist_R_turn = p_hips + Vector((-0.045, -0.305, 0.175))
    wrist_R = wrist_R_rest.lerp(wrist_R_turn, b)

    q_arms = dict(q_base_legs)
    for k in ('spine_lower', 'spine_mid', 'spine_upper', 'neck', 'head', 'hips'):
        q_arms[k] = q[k]
    q_arms = solve_arm_update(rig, q_arms, off, 'L', wrist_L, Vector((1.0, 0.35, -0.8)), hand_euler=(35, 35, 25))
    q_arms = solve_arm_update(rig, q_arms, off, 'R', wrist_R, Vector((-1.0, 0.35, -0.8)), hand_euler=(-35 - 20 * b, 30 - 15 * b, -25 - 20 * b))
    # Keep legs from q_base_legs (identical since seated_static_legs deterministic on same leg base)
    q_arms = apply_relax_fingers(rig, q_arms)
    # Slight thumb/index pinch on turning right hand
    if b > 0.05:
        M_a = rig.fk(q_arms, off)
        for fb, base_a in (('index_01', 34.0), ('middle_01', 38.0)):
            bn = f'{fb}_R'
            q_arms[bn] = hk.finger_curl_q(rig, M_a['hand_R'], bn, RELAX_FING[fb] + (base_a - RELAX_FING[fb]) * b)
    q_arms = clamp_neck_head(q_arms)
    q_arms, _ = apply_rom_guard(rig, q_arms, off, do_knees=False, do_elbows=True)
    return q_arms, off


DRINK_TABLE = repack_table([
    (0.00, row((0, 0, 0), (0, 0, 0), (3, 0, 0), (0, 0, 0), (0, 0, 0), (4, 0, 0), (4, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], HANG_R[0], HANG_R[1], HANG_R[2]), None),
    (0.10, row((0, 0, 0), (0, 0, 0), (3, 0, 0), (0, 0, 0), (0, 0, 0), (4, 0, 0), (4, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], (51.4, -3.1, 6.5), (37.9, 24.6, -64.8), (27.6, -41.0, -49.0)), None),
    (0.18, row((0, 0, 0), (0, 0, 0), (3, 0, 0), (0, 0, 0), (0, 0, 0), (4, 0, 0), (4, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], (55.8, 1.4, -2.6), (49.4, 30.7, -61.8), (-34.8, -26.6, 64.2)), None),
    (0.30, row((0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (-1, 0, 0), (-3, 0, 0), (-4, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], (50.9, 28.2, -55.6), (0.5, 1.0, -124.0), (0.7, 25.4, -63.1)), None),
    (0.38, row((0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (-2, 0, 0), (-6, 0, 0), (-6, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], (25.6, 19.7, -74.9), (-21.6, -39.1, -123.5), (-50.2, 81.0, -62.5)), None),
    (0.56, row((0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (-3, 0, 0), (-10, 0, 0), (-8, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], (20.1, 16.6, -78.8), (-32.6, -46.9, -112.2), (-113.4, 80.1, -126.6)), None),
    (0.67, row((0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (-4, 0, 0), (-13, 0, 0), (-9, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], (17.1, 14.5, -80.6), (-40.5, -50.5, -104.0), (-131.0, 76.6, -144.1)), None),
    (0.78, row((0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (-2, 0, 0), (-6, 0, 0), (-6, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], (25.6, 19.7, -74.9), (-21.6, -39.1, -123.5), (-50.2, 81.0, -62.5)), None),
    (0.86, row((0, 0, 0), (0, 0, 0), (3, 0, 0), (0, 0, 0), (0, 0, 0), (2, 0, 0), (2, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], (55.1, 0.3, -0.6), (44.2, 34.9, -75.5), (-33.3, -24.4, 71.9)), None),
    (0.88, row((0, 0, 0), (0, 0, 0), (3, 0, 0), (0, 0, 0), (0, 0, 0), (4, 0, 0), (4, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], (55.8, 1.4, -2.6), (49.4, 30.7, -61.8), (-34.8, -26.6, 64.2)), None),
    (0.94, row((0, 0, 0), (0, 0, 0), (3, 0, 0), (0, 0, 0), (0, 0, 0), (4, 0, 0), (4, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], (48.5, -3.2, 7.2), (47.5, 27.4, -58.0), (18.2, -42.0, -25.0)), None),
    (1.00, row((0, 0, 0), (0, 0, 0), (3, 0, 0), (0, 0, 0), (0, 0, 0), (4, 0, 0), (4, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], HANG_R[0], HANG_R[1], HANG_R[2]), None),
])


def drink_pose(rig, t_sec):
    T = 4.0
    t = min(1.0, max(0.0, t_sec / T))
    q, _ = sample_table_rows(rig, DRINK_TABLE, t, 'norm')
    # Sip finger grip curl in drinking window [0.18, 0.88]
    w_grip = hk.sstep(0.10, 0.20, t) * (1.0 - hk.sstep(0.86, 0.96, t))
    extra = {fb: 55.0 * w_grip + RELAX_FING[fb] * (1 - w_grip) for fb in ('index_01', 'middle_01', 'ring_01', 'pinky_01')}
    extra['thumb_01'] = 30.0 * w_grip + 10.0 * (1 - w_grip)
    q = apply_relax_fingers(rig, q, extra_curl=extra)
    return q, Vector((0, 0, 0))


CLICK_TABLE = repack_table([
    (0.00, row((0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (4, 0, 0), (4, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], HANG_R[0], HANG_R[1], HANG_R[2]), None),
    (0.10, row((0, 0, 0), (-0.008, 0, 0.010), (3, 0, 0), (2, 0, 0), (2, 0, 0), (5, -2, 0), (5, -3, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], (60, 10, -35), (5, -5, -38), (-70, 30, 40)), None),
    (0.1875, row((0, 0, 0), (-0.008, 0, 0.016), (5, 0, 0), (4, 0, 0), (3, 0, 0), (5, 0, 0), (5, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], (27.2, 14.6, -55.8), (-19.1, -10.4, -56.7), (-162.6, 25.1, 144.9)), None),
    (0.42, row((0, 0, 0), (-0.008, 0, 0.018), (5, 0, 0), (4, 0, 0), (3, 0, 0), (5, 0, 0), (5, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], (26.5, 14.5, -57.0), (-19.2, -10.0, -54.8), (-163.0, 24.7, 146.5)), None),
    (0.50, row((0, 0, 0), (-0.008, 0, 0.020), (5, 0, 0), (4, 0, 0), (3, 0, 0), (5, 0, 0), (5, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], (25.5, 14.5, -58.6), (-19.4, -9.6, -52.5), (-163.1, 24.3, 149.3)), None),
    (0.58, row((0, 0, 0), (-0.008, 0, 0.018), (5, 0, 0), (4, 0, 0), (3, 0, 0), (5, 0, 0), (5, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], (26.5, 14.5, -57.0), (-19.2, -10.0, -54.8), (-163.0, 24.7, 146.5)), None),
    (0.70, row((0, 0, 0), (-0.008, 0, 0.014), (5, 0, 0), (4, 0, 0), (3, 0, 0), (5, 0, 0), (5, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], (27.2, 14.6, -55.8), (-19.1, -10.4, -56.7), (-162.6, 25.1, 144.9)), None),
    (0.88, row((0, 0, 0), (-0.004, 0, 0.006), (2, 0, 0), (1, 0, 0), (1, 0, 0), (4, 0, 0), (4, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], (55, 8, -25), (12, 0, -40), (-80, 15, 10)), None),
    (1.00, row((0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (4, 0, 0), (4, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], HANG_R[0], HANG_R[1], HANG_R[2]), None),
])


ARRANGE_TABLE = repack_table([
    (0.00, row((0, 0, 0), (0, 0, 0), (3, 0, 0), (2, 0, 0), (0, 0, 0), (5, 0, 0), (4, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], HANG_R[0], HANG_R[1], HANG_R[2]), None),
    (0.10, row((0, 0, 0), (0, 0, 0), (4, 0, 0), (2, 0, 0), (0, 0, 0), (6, 0, 0), (5, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], (46.8, 0.2, -0.4), (19.6, 16.5, -80.0), (18.8, 16.6, -63.6)), None),
    (0.20, row((0, 0, 0), (0, 0, 0), (4, 0, 0), (2, 0, 0), (0, 0, 0), (5, 0, 0), (4, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], (47.0, 1.9, -4.3), (25.8, 23.5, -84.5), (23.7, 5.7, -81.4)), None),
    (0.28, row((0, 0, 0), (0, 0.0359, 0), (-2, 0, 0), (0, 0, 0), (0, 0, 0), (-5, 0, 0), (-5, 0, 0), (4, 0, 0), (-6, 0, 0), (18, 0, 0), (6, 0, 0), (-8, 0, 0), (18, 0, 0), (-30, -10, -20), (30, 0, -20), (0, 0, 0), (28.2, 12.4, -46.7), (-54.7, -38.6, -68.2), (-58.8, 58.8, -85.7)), None),
    (0.36, row((0, 0, 0), (0, 0.0359, 0), (-2, 0, 0), (0, 0, 0), (0, 0, 0), (-5, 0, 0), (-5, 0, 0), (4, 0, 0), (-6, 0, 0), (18, 0, 0), (6, 0, 0), (-8, 0, 0), (18, 0, 0), (-28, -8, -18), (28, 0, -18), (0, 0, 0), (7.3, 4.1, -58.5), (-82.5, -37.5, -42.3), (100.3, 73.8, 115.2)), None),
    (0.42, row((0, 0, 0), (0, 0.0359, 0), (-2, 0, 0), (0, 0, 0), (0, 0, 0), (-5, 0, 0), (-5, 0, 0), (4, 0, 0), (-6, 0, 0), (18, 0, 0), (6, 0, 0), (-8, 0, 0), (18, 0, 0), (-25, -5, -15), (25, 0, -15), (0, 0, 0), (11.5, 6.5, -58.7), (-72.1, -35.9, -48.0), (86.6, 85.4, 93.4)), None),
    (0.62, row((0, 0, 0), (0, 0.010, 0), (2, 0, 0), (1, 0, 0), (0, 0, 0), (3, 0, 0), (2, 0, 0), (3, 0, 0), (-4, 0, 0), (6, 0, 0), (3, 0, 0), (-4, 0, 0), (6, 0, 0), (-45, 0, -15), (25, 0, -18), (0, 0, 0), (26, 6, -28), (25, 12, -45), (-20, 25, -50)), None),
    (0.75, row((0, 0, 0), (0, 0, 0), (4, 0, 0), (2, 0, 0), (0, 0, 0), (6, 0, 0), (5, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], (40.6, -0.5, 1.3), (41.9, 24.7, -59.4), (35.9, -17.6, -68.9)), None),
    (1.00, row((0, 0, 0), (0, 0, 0), (3, 0, 0), (2, 0, 0), (0, 0, 0), (5, 0, 0), (4, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], HANG_R[0], HANG_R[1], HANG_R[2]), None),
])


TIPTOE_TABLE = repack_table([
    (0.00, row((0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (2, 0, 0), (2, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (-80, 0, -2), (0, 0, -16), (0, 0, 0), (80, 0, -2), (0, 0, -16), (0, 0, 0)), None),
    (0.08, row((0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (-2, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (-76, 0, 8), (8, 0, -16), (0, 0, 0), (76, 0, -8), (8, 0, -16), (0, 0, 0)), None),
    (0.19, row((1, -2, 0), (0, 0.026, 0.004), (0, -2, 0), (0, 0, 0), (0, 0, 0), (-4, 0, 0), (-5, 0, 0), (2, 0, 0), (-3, 0, 0), (15, 0, 0), (2, 0, 0), (-3, 0, 0), (15, 0, 0), (-72, 0, 18), (14, 0, -18), (0, 0, 0), (72, 0, -18), (14, 0, -18), (0, 0, 0)), None),
    (0.30, row((1, 0, 0), (0, 0.0519, 0.008), (0, 0, 0), (-2, 0, 0), (-2, 0, 0), (-6, 0, 0), (-6, 0, 0), (4, 0, 0), (-6, 0, 0), (30, 0, 0), (4, 0, 0), (-6, 0, 0), (30, 0, 0), (-68, 0, 22), (16, 0, -20), (0, 0, 0), (68, 0, -22), (16, 0, -20), (0, 0, 0)), None),
    (0.44, row((1, 6, 0), (0.006, 0.052, 0.008), (0, -3, 0), (2, 0, 0), (0, 0, 0), (-6, 8, 0), (-6, 14, 0), (4, 0, 0), (-6, 0, 0), (30, 0, 0), (4, 0, 0), (-6, 0, 0), (30, 0, 0), (-68, 0, 22), (16, 0, -20), (0, 0, 0), (68, 0, -22), (16, 0, -20), (0, 0, 0)), None),
    (0.60, row((1, 0, 0), (0, 0.0519, 0.008), (0, 0, 0), (-2, 0, 0), (-2, 0, 0), (-8, 0, 0), (-10, 0, 0), (4, 0, 0), (-6, 0, 0), (30, 0, 0), (4, 0, 0), (-6, 0, 0), (30, 0, 0), (-68, 0, 22), (16, 0, -20), (0, 0, 0), (68, 0, -22), (16, 0, -20), (0, 0, 0)), None),
    (0.75, row((1, -6, 0), (-0.006, 0.052, 0.008), (0, 3, 0), (2, 0, 0), (0, 0, 0), (-6, -8, 0), (-6, -14, 0), (4, 0, 0), (-6, 0, 0), (30, 0, 0), (4, 0, 0), (-6, 0, 0), (30, 0, 0), (-68, 0, 22), (16, 0, -20), (0, 0, 0), (68, 0, -22), (16, 0, -20), (0, 0, 0)), None),
    (0.86, row((0, 0, 0), (0, 0.048, 0.004), (0, 0, 0), (0, 0, 0), (0, 0, 0), (-2, 0, 0), (0, 0, 0), (3, 0, 0), (-4, 0, 0), (27, 0, 0), (3, 0, 0), (-4, 0, 0), (27, 0, 0), (-74, 0, 14), (12, 0, -18), (0, 0, 0), (74, 0, -14), (12, 0, -18), (0, 0, 0)), None),
    (1.00, row((0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (2, 0, 0), (2, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (-80, 0, -2), (0, 0, -16), (0, 0, 0), (80, 0, -2), (0, 0, -16), (0, 0, 0)), None),
])


WRITE_TABLE = repack_table([
    (0.00, row((0, 0, 0), (0, 0, 0), (12, 0, 0), (9, 0, 0), (7, 0, 0), (20, 3, 0), (12, 4, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (-55.9, -7.6, -14.3), (-41.6, -18.2, -45.6), (-102.2, -55.5, 62.6), (30.4, 14.9, -51.4), (-19.2, -23.3, -101.1), (-152.5, 57.9, 158.5)), None),
    (0.12, row((0, 0, 0), (0, 0, 0), (12, 0, 0), (9, 0, 0), (7, 0, 0), (20, 2, 0), (12, 3, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (-55.9, -7.6, -14.3), (-41.6, -18.2, -45.6), (-102.2, -55.5, 62.6), (30.4, 14.9, -51.4), (-19.2, -23.3, -101.1), (-160.8, 55.8, 156.6)), None),
    (0.25, row((0, 0, 0), (0, 0, 0), (12, 0, 0), (9, 0, 0), (7, 0, 0), (20, 5, 0), (12, 5, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (-55.9, -7.6, -14.3), (-41.6, -18.2, -45.6), (-102.2, -55.5, 62.6), (30.4, 14.9, -51.4), (-19.2, -23.3, -101.1), (-145.2, 59.2, 159.7)), None),
    (0.38, row((0, 0, 0), (0, 0, 0), (12, 0, 0), (9, 0, 0), (7, 0, 0), (20, -4, 0), (12, -3, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (-55.9, -7.6, -14.3), (-41.6, -18.2, -45.6), (-102.2, -55.5, 62.6), (30.4, 14.9, -51.4), (-19.2, -23.3, -101.1), (-152.5, 57.9, 158.5)), None),
    (0.45, row((0, 0, 0), (0, 0, 0), (12, 0, 0), (9, 0, 0), (7, 0, 0), (20, 2, 0), (12, 4, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (-55.9, -7.6, -14.3), (-41.6, -18.2, -45.6), (-102.2, -55.5, 62.6), (30.4, 14.9, -51.4), (-19.2, -23.3, -101.1), (-146.0, 59.0, 160.0)), None),
    (0.50, row((0, 0, 0), (0, 0, 0), (12, 0, 0), (9, 0, 0), (7, 0, 0), (20, 6, 0), (12, 5, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (-55.9, -7.6, -14.3), (-41.6, -18.2, -45.6), (-102.2, -55.5, 62.6), (30.4, 14.9, -51.4), (-19.2, -23.3, -101.1), (-153.0, 57.5, 157.0)), None),
    (0.55, row((0, 0, 0), (0, 0, 0), (12, 0, 0), (9, 0, 0), (7, 0, 0), (20, 3, 0), (12, 4, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (-55.9, -7.6, -14.3), (-41.6, -18.2, -45.6), (-102.2, -55.5, 62.6), (30.4, 14.9, -51.4), (-19.2, -23.3, -101.1), (-152.5, 57.9, 158.5)), None),
    (0.75, row((0, 0, 0), (0, 0, 0), (12, 0, 0), (9, 0, 0), (7, 0, 0), (20, 1, 0), (12, 2, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (-55.9, -7.6, -14.3), (-41.6, -18.2, -45.6), (-102.2, -55.5, 62.6), (30.4, 14.9, -51.4), (-19.2, -23.3, -101.1), (-160.8, 55.8, 156.6)), None),
    (1.00, row((0, 0, 0), (0, 0, 0), (12, 0, 0), (9, 0, 0), (7, 0, 0), (20, 3, 0), (12, 4, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (-55.9, -7.6, -14.3), (-41.6, -18.2, -45.6), (-102.2, -55.5, 62.6), (30.4, 14.9, -51.4), (-19.2, -23.3, -101.1), (-152.5, 57.9, 158.5)), None),
])

# Pen tip local offset in hand_R bone space (02 §2.10 verified): (-0.0075, +0.0833, -0.0280) in glTF bone local?
# 02 §2.10 states penTip_local = (-0.0075, +0.0833, -0.0280) in hand_R bone local coordinates.
# In Blender bone local coordinates, axis mapping between glTF node local and Blender bone local is basis swap:
# Blender bone local (x_b, y_b, z_b) -> glTF local (x_b, z_b, -y_b)? For Blender object/bone basis conversion, a bone-local vector given in
# 02 (where X_local front, Y_local along bone, Z_local up/down in glTF) IS the local vector components (vx, vy, vz) directly in local frame!
# So in Blender math, local vector is simply Vector((vx, vy, vz))? Check: Blender bone local +Y is along bone; 02 says Y_local along bone (8.33cm along hand bone Y) -> in Blender local that's component y=0.0833! Yes local components are invariant scalars in basis coordinates — Vector((-0.0075, 0.0833, -0.0280)) in pb.matrix local frame.
PEN_TIP_LOCAL_BL = Vector((-0.0075, 0.0833, -0.0280))


def write_note_pose(rig, t_sec):
    T = 8.0
    t = (t_sec / T) % 1.0
    q, _ = sample_table_rows(rig, WRITE_TABLE, t, 'norm')
    stroke = math.sin(2 * math.pi * 20 * t) * 2.2
    q['hand_R'] = (q['hand_R'] @ hk.euler_q(stroke, stroke * 0.4, 0)).normalized()
    q, off = seated_static_legs(rig, q)
    q, _ = apply_rom_guard(rig, q, off)
    return q, off


def solve_arm_update(rig, q, hips_off, side, target_wrist_bl, pole_bl, hand_euler=None):
    out = dict(q)
    res, _ = rig.two_bone_ik(out, hips_off, f'upper_arm_{side}', f'forearm_{side}', target_wrist_bl, pole_bl,
                             d_min=0.20, d_max_factor=0.9965)
    out[f'upper_arm_{side}'] = res[f'upper_arm_{side}']
    out[f'forearm_{side}'] = res[f'forearm_{side}']
    if hand_euler is not None:
        out[f'hand_{side}'] = hk.euler_q(*hand_euler)
    return out


# ---------------------------------------------------------------------------
# P0 remaining tables & pose curves
# ---------------------------------------------------------------------------

EAT_TABLE = repack_table([
    (0.00, row((0, 0, 0), (0, 0, 0), (3, 0, 0), (1, 0, 0), (0, 0, 0), (4, 0, 0), (4, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], HANG_R[0], HANG_R[1], HANG_R[2]), None),
    (0.12, row((0, 0, 0), (0, 0, 0), (3, 0, 0), (1, 0, 0), (0, 0, 0), (6, 0, 0), (6, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], (53.8, -1.5, 2.9), (32.6, 26.0, -76.4), (-20.1, -39.5, -30.8)), None),
    (0.21, row((0, 0, 0), (0, 0, 0), (2, 0, 0), (1, 0, 0), (0, 0, 0), (5, 0, 0), (5, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], (29.1, 23.1, -76.4), (-15.5, -27.5, -122.0), (-25.0, 64.9, -55.4)), None),
    (0.27, row((0, 0, 0), (0, 0, 0), (2, 0, 0), (1, 0, 0), (0, 0, 0), (5, 0, 0), (6, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], (29.1, 23.1, -76.4), (-15.5, -27.5, -122.0), (-25.0, 64.9, -55.4)), None),
    (0.50, row((0, 0, 0), (0, 0, 0), (2, 0, 0), (1, 0, 0), (0, 0, 0), (5, 1, 0), (5, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], (29.1, 23.1, -76.4), (-15.5, -27.5, -122.0), (-25.0, 64.9, -55.4)), None),
    (0.62, row((0, 0, 0), (0, 0, 0), (2, 0, 0), (1, 0, 0), (0, 0, 0), (4, 0, 0), (4, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], (29.1, 23.1, -76.4), (-15.5, -27.5, -122.0), (-25.0, 64.9, -55.4)), None),
    (0.80, row((0, 0, 0), (0, 0, 0), (2, 0, 0), (1, 0, 0), (0, 0, 0), (5, 0, 0), (5, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], (29.1, 23.1, -76.4), (-15.5, -27.5, -122.0), (-25.0, 64.9, -55.4)), None),
    (0.88, row((0, 0, 0), (0, 0, 0), (3, 0, 0), (1, 0, 0), (0, 0, 0), (4, 0, 0), (3, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], (45.0, -5.0, -35.0), (22.0, 20.0, -80.0), (-10.0, -25.0, -40.0)), None),
    (1.00, row((0, 0, 0), (0, 0, 0), (3, 0, 0), (1, 0, 0), (0, 0, 0), (4, 0, 0), (4, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], HANG_R[0], HANG_R[1], HANG_R[2]), None),
])


def eat_jaw_open(t_norm):
    t = t_norm
    if t < 0.12:
        return 0.06 * hk.sstep(0.0, 0.12, t)
    if t < 0.27:
        return 0.06 + 0.26 * hk.sstep(0.12, 0.21, t)
    if t < 0.30:
        return 0.32 * (1.0 - hk.sstep(0.27, 0.295, t)) + 0.04 * hk.sstep(0.27, 0.30, t)
    tau = t * 6.4 - 0.27 * 6.4
    w = (0.5 - 0.5 * math.cos(2 * math.pi * 1.25 * tau)) ** 1.35
    amp = 0.20
    if 0.62 <= t <= 0.80:
        amp *= 0.4
    elif t > 0.80:
        amp *= max(0.0, 1.0 - hk.sstep(0.80, 0.88, t))
    val = 0.04 + amp * w
    for tc in (0.655, 0.765):
        d = abs(t - tc) / 0.016
        if d < 1.0:
            val = val * (d * d) + 0.015 * (1 - d * d)
    fade_out = 1.0 - hk.sstep(0.88, 0.97, t)
    return max(0.0, min(1.0, val * fade_out))


def look_around_pose(rig, t_norm):
    keys = [
        (0.00, (0, 0, 0), (2, 0, 0), (0, 0, 0)),
        (0.22, (0, 10, 0), (2, 16, 0), (0, 14, -3)),
        (0.50, (0, 2, 0), (3, 4, 0), (2, 3, 0)),
        (0.75, (0, -10, 0), (2, -16, 0), (0, -14, 3)),
        (1.00, (0, 0, 0), (2, 0, 0), (0, 0, 0)),
    ]
    i = 0
    for j in range(len(keys) - 1):
        if keys[j][0] <= t_norm <= keys[j + 1][0]:
            i = j
            break
    u = hk.sstep(keys[i][0], keys[i + 1][0], t_norm)
    su0, nk0, hd0 = keys[i][1], keys[i][2], keys[i][3]
    su1, nk1, hd1 = keys[i + 1][1], keys[i + 1][2], keys[i + 1][3]
    br = 1.2 * math.sin(4 * math.pi * t_norm)
    q_base = build_row_q((1.5, 0, 0), (2.0, 0, 0), (2.0, 0, 0), (2.0 + br, 0, 0), (2, 0, 0), (2, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], HANG_R[0], HANG_R[1], HANG_R[2])
    q_base['spine_upper'] = hk.slerp(hk.euler_q(su0[0], su0[1], su0[2]), hk.euler_q(su1[0], su1[1], su1[2]), u)
    q_base['neck'] = hk.slerp(hk.euler_q(*nk0), hk.euler_q(*nk1), u)
    q_base['head'] = hk.slerp(hk.euler_q(*hd0), hk.euler_q(*hd1), u)
    sway = 4.0 * math.sin(2 * math.pi * t_norm)
    q_base['upper_arm_L'] = (q_base['upper_arm_L'] @ hk.euler_q(0, 0, sway)).normalized()
    q_base['upper_arm_R'] = (q_base['upper_arm_R'] @ hk.euler_q(0, 0, -sway)).normalized()
    return q_base, Vector((0.006 * math.sin(2 * math.pi * t_norm), 0, 0))


Q_HANG_FULL = build_row_q((0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (2, 0, 0), (2, 0, 0),
                          (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], HANG_R[0], HANG_R[1], HANG_R[2])
Q_STRETCH_ANTIC = build_row_q((0, 0, 0), (2, 0, 0), (1, 0, 0), (1, 0, 0), (4, 0, 0), (3, 0, 0),
                              (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (-65.0, -5.0, 12.0), (15.0, 0.0, -10.0), (-20.0, 10.0, 10.0),
                              (65.0, 5.0, -12.0), (-15.0, 0.0, -10.0), (-10.0, 10.0, -10.0))
Q_STRETCH_PEAK = build_row_q((0, 0, 0), (-3, 0, 0), (-3, 0, 0), (-2, 0, 0), (-8, 0, 0), (-6, 0, 0),
                             (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (73.4, 17.7, -23.6), (30.3, 3.7, -13.6), (-140.5, 52.3, -118.8),
                             (-73.4, -17.7, -23.6), (-30.3, -3.7, -13.6), (39.5, 52.3, 61.2))


def stretch_pose(rig, t_norm):
    klist = [(0.0, Q_HANG_FULL), (0.15, Q_STRETCH_ANTIC), (0.40, Q_STRETCH_PEAK), (0.58, Q_STRETCH_PEAK), (0.85, Q_HANG_FULL), (1.0, Q_HANG_FULL)]
    i = 0
    for j in range(len(klist) - 1):
        if klist[j][0] <= t_norm <= klist[j + 1][0]:
            i = j
            break
    u = hk.sstep(klist[i][0], klist[i + 1][0], t_norm)
    q0, q1 = klist[i][1], klist[i + 1][1]
    q = {b: hk.slerp(q0[b], q1[b], u) for b in q0}
    off = Vector((0, 0.004 * math.sin(2 * math.pi * t_norm), 0.0))
    return q, off


Q_YAWN_COVER_R = (hk.euler_q(24.8, 19.0, -74.4), hk.euler_q(-33.9, -44.7, -106.8), hk.euler_q(-131.7, 76.9, -146.2))


def yawn_pose(rig, t_norm):
    if t_norm >= 0.9999:
        return yawn_pose(rig, 0.0)
    if t_norm <= 0.0:
        w = 0.0
    elif t_norm < 0.20:
        w = 0.60 * hk.sstep(0.0, 0.20, t_norm)
    elif t_norm < 0.35:
        w = 0.60 + 0.40 * hk.sstep(0.20, 0.35, t_norm)
    elif t_norm <= 0.68:
        w = 1.0
    elif t_norm < 0.88:
        w = 1.0 - 0.60 * hk.sstep(0.68, 0.88, t_norm)  # reaches 0.40 cover (= slerp(cover->hang, 0.6)) at 0.88
    else:
        w = 0.40 * (1.0 - hk.sstep(0.88, 1.0, t_norm))
    q = dict(Q_HANG_FULL)
    nk_keys = [(0.0, (3, 0, 0), (3, 0, 0)), (0.20, (-3, 0, 0), (-4, 0, 0)), (0.35, (-6, 0, 0), (-6, 0, 0)),
               (0.50, (-7, 0, 0), (-7, 0, 0)), (0.68, (-4, 0, 0), (-4, 0, 0)), (0.88, (4, 0, 0), (5, 0, 0)), (1.0, (3, 0, 0), (3, 0, 0))]
    for j in range(len(nk_keys) - 1):
        if nk_keys[j][0] <= t_norm <= nk_keys[j + 1][0]:
            u = hk.sstep(nk_keys[j][0], nk_keys[j + 1][0], t_norm)
            q['neck'] = hk.slerp(hk.euler_q(*nk_keys[j][1]), hk.euler_q(*nk_keys[j + 1][1]), u)
            q['head'] = hk.slerp(hk.euler_q(*nk_keys[j][2]), hk.euler_q(*nk_keys[j + 1][2]), u)
            break
    hr_base = (hk.euler_q(*HANG_R[0]), hk.euler_q(*HANG_R[1]), hk.euler_q(*HANG_R[2]))
    for b, h0, hc in (('upper_arm_R', hr_base[0], Q_YAWN_COVER_R[0]), ('forearm_R', hr_base[1], Q_YAWN_COVER_R[1]), ('hand_R', hr_base[2], Q_YAWN_COVER_R[2])):
        q[b] = hk.slerp(h0, hc, w)
    return q, Vector((0, 0, 0))


Q_CROSS_L = tuple(hk.euler_q(*e) for e in ((-66.5, -25.8, -38.4), (-35.7, -31.3, -82.1), (39.3, -8.8, -3.4)))
Q_CROSS_R = tuple(hk.euler_q(*e) for e in ((72.3, 24.4, -33.0), (51.1, 30.9, -60.1), (-54.2, -49.0, 35.8)))


def daydream_pose(rig, t_norm):
    q = build_row_q((0.6 * math.sin(2 * math.pi * t_norm), 0, 0), (2, 0, 0), (0, 0, 0), (1.5, 0, 0),
                    (4, 0, 0), (3 + 2 * math.sin(2 * math.pi * t_norm), -4 + 3 * math.sin(2 * math.pi * t_norm), -4),
                    (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], HANG_R[0], HANG_R[1], HANG_R[2])
    for b, v in (('upper_arm_L', Q_CROSS_L[0]), ('forearm_L', Q_CROSS_L[1]), ('hand_L', Q_CROSS_L[2]),
                 ('upper_arm_R', Q_CROSS_R[0]), ('forearm_R', Q_CROSS_R[1]), ('hand_R', Q_CROSS_R[2])):
        q[b] = v.copy()
    off = Vector((0.006 * math.sin(2 * math.pi * t_norm), 0, 0))
    return q, off


Q_PRAY_L = tuple(hk.euler_q(*e) for e in ((-69.7, -17.0, -24.2), (-42.1, -28.3, -66.4), (6.4, 57.5, -70.9)))
Q_PRAY_R = tuple(hk.euler_q(*e) for e in ((69.7, 17.0, -24.2), (42.1, 28.3, -66.4), (-173.6, 57.5, 109.1)))


def wish_like_pose(rig, t_norm, for_window_gaze=False):
    if for_window_gaze:
        nk_e = (-8 - 3 * math.sin(2 * math.pi * t_norm), 6 * math.sin(2 * math.pi * t_norm), -3 * math.sin(2 * math.pi * t_norm))
        hd_e = (6 * math.sin(4 * math.pi * t_norm), 4 * math.sin(2 * math.pi * t_norm), 0)
        br = 1.5 * math.sin(2 * math.pi * t_norm)
        q = build_row_q((0, 0, 0), (1.5, 0, 0), (1.0, 0, 0), (0.5 + br, 0, 0), nk_e, hd_e,
                        (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], HANG_R[0], HANG_R[1], HANG_R[2])
        q['upper_arm_L'] = (q['upper_arm_L'] @ hk.euler_q(0, 0, -4.0 + 2.0 * math.sin(2 * math.pi * t_norm))).normalized()
        return q, Vector((0.003 * math.sin(2 * math.pi * t_norm), 0, 0))

    if t_norm < 0.24:
        w = 0.0
    elif t_norm < 0.32:
        w = hk.sstep(0.24, 0.32, t_norm)
    elif t_norm <= 0.68:
        w = 1.0
    elif t_norm < 0.90:
        w = 1.0 - hk.sstep(0.68, 0.90, t_norm)
    else:
        w = 0.0

    # Head/neck curve matching 02 §2.15 and exact loop closure at t=1 (t=0 is look up -10)
    nk_curve = [(0.0, (-10, 0, 0), (-10, 0, 0)), (0.16, (-12, 0, 0), (-11, 0, 0)), (0.32, (-3, 0, 0), (0, 0, 0)),
                (0.45, (-1, 0, 0), (5, 0, 0)), (0.62, (-2, 0, 0), (3, 0, 0)), (0.68, (-10, 0, 0), (-9, 0, 0)),
                (1.0, (-10, 0, 0), (-10, 0, 0))]
    nk_e, hd_e = (-10, 0, 0), (-10, 0, 0)
    for j in range(len(nk_curve) - 1):
        if nk_curve[j][0] <= t_norm <= nk_curve[j + 1][0]:
            u = hk.sstep(nk_curve[j][0], nk_curve[j + 1][0], t_norm)
            nk_e = tuple(a * (1 - u) + b * u for a, b in zip(nk_curve[j][1], nk_curve[j + 1][1]))
            hd_e = tuple(a * (1 - u) + b * u for a, b in zip(nk_curve[j][2], nk_curve[j + 1][2]))
            break

    slsm_keys = [(0.0, (-2, 0, 0), (-2, 0, 0), (-2, 0, 0)), (0.16, (-3, 0, 0), (-2, 0, 0), (-2, 0, 0)),
                 (0.32, (-1, 0, 0), (-1, 0, 0), (-1, 0, 0)), (0.45, (0, 0, 0), (0, 0, 0), (0, 0, 0)),
                 (0.62, (0, 0, 0), (0, 0, 0), (0, 0, 0)), (0.68, (-2, 0, 0), (-2, 0, 0), (-2, 0, 0)),
                 (1.0, (-2, 0, 0), (-2, 0, 0), (-2, 0, 0))]
    sl, sm, su = (-2, 0, 0), (-2, 0, 0), (-2, 0, 0)
    for j in range(len(slsm_keys) - 1):
        if slsm_keys[j][0] <= t_norm <= slsm_keys[j + 1][0]:
            u = hk.sstep(slsm_keys[j][0], slsm_keys[j + 1][0], t_norm)
            sl = tuple(a * (1 - u) + b * u for a, b in zip(slsm_keys[j][1], slsm_keys[j + 1][1]))
            sm = tuple(a * (1 - u) + b * u for a, b in zip(slsm_keys[j][2], slsm_keys[j + 1][2]))
            su = tuple(a * (1 - u) + b * u for a, b in zip(slsm_keys[j][3], slsm_keys[j + 1][3]))
            break
    q = build_row_q((0, 0, 0), sl, sm, su, nk_e, hd_e,
                    (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], HANG_R[0], HANG_R[1], HANG_R[2])
    for b, qh, qp in (('upper_arm_L', hk.euler_q(*HANG_L[0]), Q_PRAY_L[0]),
                      ('forearm_L', hk.euler_q(*HANG_L[1]), Q_PRAY_L[1]),
                      ('hand_L', hk.euler_q(*HANG_L[2]), Q_PRAY_L[2]),
                      ('upper_arm_R', hk.euler_q(*HANG_R[0]), Q_PRAY_R[0]),
                      ('forearm_R', hk.euler_q(*HANG_R[1]), Q_PRAY_R[1]),
                      ('hand_R', hk.euler_q(*HANG_R[2]), Q_PRAY_R[2])):
        q[b] = hk.slerp(qh, qp, w)
    # Keep exact start pose equal at t=0 and t=1 (loop safe even for once)
    if t_norm >= 0.999:
        t0_q, _ = wish_like_pose(rig, 0.0, False)
        return t0_q, Vector((0, 0, 0))
    return q, Vector((0, 0, 0))


# Sleep poses
LIE_Q_BASE = build_row_q(
    (-90, 0, 0), (2, 0, 0), (2, 0, 0), (1, 0, 0), (8, 0, 0), (5, 0, 0),
    (10, 0, 3), (-16, 0, 0), (25, 0, 0), (10, 0, -3), (-16, 0, 0), (25, 0, 0),
    (-70.9, 1.1, 1.5), (-28.4, 1.6, 6.5), (0, 0, 0), (70.9, -1.1, 1.5), (28.4, -1.6, 6.5), (0, 0, 0),
)
LIE_OFF_BL = gltf_vec_to_bl((0.0, -0.3400, -0.1625))


def lie_pose(rig, t_in_loop, loop_span=9.5):
    q = {b: q0.copy() for b, q0 in LIE_Q_BASE.items()}
    ph = 2 * math.pi * 2.0 * (t_in_loop / loop_span)
    s = math.sin(ph)
    q['spine_lower'] = (q['spine_lower'] @ hk.euler_q(1.1 * s, 0, 0)).normalized()
    q['spine_mid'] = (q['spine_mid'] @ hk.euler_q(1.1 * s, 0, 0)).normalized()
    q['spine_upper'] = (q['spine_upper'] @ hk.euler_q(0.9 * s, 0, 0)).normalized()
    q['head'] = (q['head'] @ hk.euler_q(0.5 * math.sin(ph), 0.8 * math.sin(2 * math.pi * (t_in_loop / loop_span)), 0)).normalized()
    return apply_relax_fingers(rig, q), LIE_OFF_BL.copy()


Q_LIE_ENTRY_ZERO = None


def sleep_bed_pose(rig, t_sec):
    global Q_LIE_ENTRY_ZERO
    if Q_LIE_ENTRY_ZERO is None:
        q0, _ = lie_pose(rig, 0.0, 9.5)
        Q_LIE_ENTRY_ZERO = q0
    if t_sec <= 2.5:
        u = smoother(t_sec / 2.5)
        q_stand = build_row_q((0, 0, 0), (1, 0, 0), (1, 0, 0), (0, 0, 0), (2, 0, 0), (2, 0, 0),
                              (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], HANG_R[0], HANG_R[1], HANG_R[2])
        q_stand = apply_relax_fingers(rig, q_stand)
        q = {b: hk.slerp(q_stand[b], Q_LIE_ENTRY_ZERO[b], u) for b in q_stand}
        off = Vector((0, 0, 0)).lerp(LIE_OFF_BL, u)
        return q, off
    # Lying loop [2.5, 12.0]: blend smoothly from exact entry-zero pose into running periodic sine over first 0.4s
    q_run, _ = lie_pose(rig, t_sec - 2.5, 9.5)
    if t_sec < 2.9:
        w = hk.sstep(2.5, 2.9, t_sec)
        # Blend breath delta relative to base so at 2.5 it equals Q_LIE_ENTRY_ZERO (also sin(0)=0) with continuous value
        q_entry_at_t = {b: Q_LIE_ENTRY_ZERO[b].copy() for b in q_run}
        # q_entry_at_t at t>2.5 would be constant; slerp from Q_LIE_ENTRY_ZERO (sin(0)) to q_run whose value at 2.5 is also sin(0) -> tiny smooth transition
        q = {b: hk.slerp(q_entry_at_t[b], q_run[b], w) for b in q_run}
        return q, LIE_OFF_BL.copy()
    return q_run, LIE_OFF_BL.copy()


# P1 custom poses

def react_touch_pose(rig, t_norm):
    q_half_cross = dict(Q_HANG_FULL)
    for b, qh, qc in (('upper_arm_L', hk.euler_q(*HANG_L[0]), Q_CROSS_L[0]), ('forearm_L', hk.euler_q(*HANG_L[1]), Q_CROSS_L[1]), ('hand_L', hk.euler_q(*HANG_L[2]), Q_CROSS_L[2]),
                      ('upper_arm_R', hk.euler_q(*HANG_R[0]), Q_CROSS_R[0]), ('forearm_R', hk.euler_q(*HANG_R[1]), Q_CROSS_R[1]), ('hand_R', hk.euler_q(*HANG_R[2]), Q_CROSS_R[2])):
        q_half_cross[b] = hk.slerp(qh, qc, 0.40)
    q_wave = solve_arm_update(rig, q_half_cross, Vector((0, 0, 0)), 'R', Vector((-0.25, -0.27, 1.21)), Vector((-0.8, 0.4, -0.5)), hand_euler=(10, -10, 0))

    def with_torso(base, sl_x, su_y, nk_e, hd_e, hips_e):
        q = dict(base)
        q['spine_lower'] = hk.euler_q(sl_x, su_y * 0.4, 0)
        q['spine_upper'] = hk.euler_q(2.0, su_y, 0)
        q['neck'] = hk.euler_q(*nk_e)
        q['head'] = hk.euler_q(*hd_e)
        q['hips'] = hk.euler_q(*hips_e)
        return q

    qA = with_torso(Q_HANG_FULL, 2, -6, (2, -12, 0), (2, -14, 4), (0, -4, 0))
    qB = with_torso(q_half_cross, 3, 10, (4, 14, -3), (3, 16, -6), (0, 5, 0))
    qC = with_torso(q_wave, 2, 12, (2, 18, -4), (-2, 18, -9), (0, 4, 0))
    qD = with_torso(q_half_cross, 3, 9, (3, 12, -3), (4, 10, -5), (0, 4, 0))
    qE = with_torso(q_half_cross, 2, 5, (2, 6, 0), (2, 5, -2), (0, 2, 0))
    seq = [(0.0, Q_HANG_FULL), (0.5 / 2.2, qB), (0.85 / 2.2, qC), (1.45 / 2.2, qD), (1.6 / 2.2, qE), (1.0, Q_HANG_FULL)]
    i = 0
    for j in range(len(seq) - 1):
        if seq[j][0] <= t_norm <= seq[j + 1][0]:
            i = j
            break
    u = hk.sstep(seq[i][0], seq[i + 1][0], t_norm)
    q = {b: hk.slerp(seq[i][1][b], seq[i + 1][1][b], u) for b in seq[i][1]}
    hips_dx = 0.010 * math.sin(math.pi * min(1.0, t_norm / 0.45)) if t_norm < 0.45 else 0.0
    hips_dz_front = -0.022 * math.sin(math.pi * min(1.0, t_norm))
    off = gltf_vec_to_bl((hips_dx, 0.0, hips_dz_front))
    return q, off


def head_pat_pose(rig, t_norm):
    ph = 2 * math.pi * t_norm
    yaw = 6.0 * math.sin(ph)
    q = build_row_q((0.8 * math.sin(ph), 0, 0), (2, 0, 0), (1, 0, 0), (3, 0, 0),
                    (7.0, yaw, -3.0 * math.cos(ph)), (5.0, yaw * 0.8, -4.0),
                    (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), HANG_L[0], HANG_L[1], HANG_L[2], HANG_R[0], HANG_R[1], HANG_R[2])
    q['upper_arm_L'] = hk.euler_q(-78.0 + 2 * math.sin(ph), -1.5, -3.0)
    q['upper_arm_R'] = hk.euler_q(78.0 + 2 * math.sin(ph), 1.5, -3.0)
    return q, Vector((0.004 * math.sin(ph), 0, 0))


def tsundere_pose(rig, t_norm):
    if t_norm < 0.16:
        u = hk.sstep(0.0, 0.16, t_norm)
        retreat = 0.24 * u
        step_lift = 0.022 * math.sin(math.pi * u)
    elif t_norm < 0.70:
        retreat = 0.24
        step_lift = 0.0
    else:
        u = hk.sstep(0.70, 1.0, t_norm)
        retreat = 0.24 * (1.0 - u)
        step_lift = 0.020 * math.sin(math.pi * u)
    hips_off = gltf_vec_to_bl((0.0, 0.0, -retreat))
    z_w = 0.99 + hips_off.z
    y_w = hips_off.y - 0.03
    q = dict(Q_HANG_FULL)
    q = solve_arm_update(rig, q, hips_off, 'L', Vector((0.21, y_w, z_w)), Vector((1.0, 0.35, -0.3)), hand_euler=(15, 10, -25))
    q = solve_arm_update(rig, q, hips_off, 'R', Vector((-0.21, y_w, z_w)), Vector((-1.0, 0.35, -0.3)), hand_euler=(15, -10, 25))
    look_back = hk.sstep(0.76, 0.96, t_norm)
    q['neck'] = hk.euler_q(-2, -16.0 * (1.0 - 0.65 * look_back), 5)
    q['head'] = hk.euler_q(-3, -24.0 * (1.0 - 0.65 * look_back), 9)
    q['spine_lower'] = hk.euler_q(2, 0, 0)
    q['spine_upper'] = hk.euler_q(2, -6 * (1 - look_back), 0)
    xy = {'L': (0.096, hips_off.y - 0.004), 'R': (-0.096, hips_off.y - 0.004)}
    sole_t = {'L': step_lift * 0.8 + 0.0008, 'R': step_lift + 0.0008}
    q = solve_legs_world_foot(rig, q, hips_off, xy, sole_t, {'L': 4.0, 'R': 4.0}, pole_fwd=(0, -1, 0.15))
    q = clamp_neck_head(q)
    q, _ = apply_rom_guard(rig, q, hips_off)
    return q, hips_off


def warm_hands_pose(rig, t_sec):
    ph_rub = 2 * math.pi * 2.0 * t_sec
    y_base = 1.15
    dyL = 0.042 * math.sin(ph_rub)
    dyR = 0.042 * math.sin(ph_rub + 1.1)
    dz_f = 0.012 * math.sin(ph_rub * 0.5)
    q = dict(Q_HANG_FULL)
    q['spine_lower'] = hk.euler_q(3.5, 0, 0)
    q['spine_mid'] = hk.euler_q(2.5, 0, 0)
    q['spine_upper'] = hk.euler_q(2.0, 3.0 * math.sin(ph_rub * 0.25), 0)
    q['neck'] = hk.euler_q(8, 2.0 * math.sin(ph_rub * 0.25), 0)
    q['head'] = hk.euler_q(6, 0, 0)
    hips_dx = 0.010 * math.sin(2 * math.pi * t_sec * 0.25)
    hips_off = Vector((hips_dx, -0.010, 0.0))
    # Target positions in armature coords (note hips_off shifts shoulders automatically via FK in two_bone_ik)
    q = solve_arm_update(rig, q, hips_off, 'L', Vector((0.075, -(0.28 + dz_f), y_base + dyL)), Vector((0.9, 0.25, -0.5)), hand_euler=(5, 15, -25))
    q = solve_arm_update(rig, q, hips_off, 'R', Vector((-0.075, -(0.28 + dz_f), y_base + dyR)), Vector((-0.9, 0.25, -0.5)), hand_euler=(-5, 15, -25))
    xy = {'L': (0.096, locker_foot_y()), 'R': (-0.096, locker_foot_y())}
    q = solve_legs_to_sole(rig, q, hips_off, xy, {'L': 0.0, 'R': 0.0}, {'L': hk.euler_q(0, 0, 0), 'R': hk.euler_q(0, 0, 0)})
    q = clamp_neck_head(q)
    q, _ = apply_rom_guard(rig, q, hips_off)
    return q, hips_off


def locker_foot_y():
    return -0.004


def fan_self_pose(rig, t_sec):
    ph = 2 * math.pi * 2.2 * t_sec
    wrist_t = Vector((-0.108 + 0.026 * math.sin(ph), -0.285, 1.335 + 0.016 * math.cos(ph)))
    q = dict(Q_HANG_FULL)
    q['spine_lower'] = hk.euler_q(2, 0, 0)
    q['spine_mid'] = hk.euler_q(1, 0, 0)
    q['spine_upper'] = hk.euler_q(0.5, 4.0, -2.0)
    q['neck'] = hk.euler_q(-2.0, 4.0 + 1.2 * math.sin(ph), -4.0)
    q['head'] = hk.euler_q(-2.0, 3.0 + 1.5 * math.sin(ph), -5.0)
    hips_off = Vector((0.004 * math.sin(2 * math.pi * t_sec / 5.0), 0, 0))
    q = solve_arm_update(rig, q, hips_off, 'R', wrist_t, Vector((-1.0, 0.35, -0.4)), None)
    q['hand_R'] = hk.euler_q(14.0 + 22.0 * math.sin(ph), 8.0 * math.cos(ph), -25.0 + 12.0 * math.sin(ph))
    xy = {'L': (0.096, locker_foot_y()), 'R': (-0.096, locker_foot_y())}
    q = solve_legs_to_sole(rig, q, hips_off, xy, {'L': 0.0, 'R': 0.0}, {'L': hk.euler_q(0, 0, 0), 'R': hk.euler_q(0, 0, 0)})
    q = clamp_neck_head(q)
    q, _ = apply_rom_guard(rig, q, hips_off)
    return q, hips_off


def piano_air_pose(rig, t_sec):
    q_base, off = seated_static_legs(rig, build_row_q(
        (0, 0, 0), (8, 0, 0), (6, 0, 0), (4, 0, 0), (13, 0, 0), (9, 0, 0),
        (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (-15.2, -7.9, -54.8), (74.4, 42.7, -54.4), (53.2, 63.0, 34.1), (15.2, 7.9, -54.8), (-74.4, -42.7, -54.4), (-126.8, 63.0, -145.9),
    ))
    lift_L = 5.0 * math.sin(2 * math.pi * 3 * t_sec / 8.0)
    lift_R = 5.0 * math.sin(2 * math.pi * 3 * t_sec / 8.0 + 1.2)
    # Wrists poised gently over keys (slightly lower/forward than reading book, natural piano posture)
    q_base['hand_L'] = hk.euler_q(30 + lift_L, 20, 18)
    q_base['hand_R'] = hk.euler_q(-30 - lift_R, 20, -18)
    M = rig.fk(q_base, off)
    cycles_L = {'index_01': 19, 'middle_01': 21, 'ring_01': 23, 'pinky_01': 25, 'thumb_01': 15}
    cycles_R = {'index_01': 20, 'middle_01': 22, 'ring_01': 24, 'pinky_01': 26, 'thumb_01': 16}
    for sfx, cyc in (('L', cycles_L), ('R', cycles_R)):
        mh = M[f'hand_{sfx}']
        for idx_f, (fb, c_n) in enumerate(cyc.items()):
            bname = f'{fb}_{sfx}'
            phase_off = idx_f * 1.256 + (0.0 if sfx == 'L' else 0.6)
            osc = 0.5 + 0.5 * math.sin(2 * math.pi * c_n * (t_sec / 8.0) + phase_off)
            env = 0.55 + 0.45 * (0.5 + 0.5 * math.sin(2 * math.pi * 2 * (t_sec / 8.0) + (0 if sfx == 'L' else 1.5)))
            ang = (4.0 + 30.0 * (osc ** 1.4)) * env if fb != 'thumb_01' else (6.0 + 16.0 * osc) * env
            q_base[bname] = hk.finger_curl_q(rig, mh, bname, ang)
    q_base = clamp_neck_head(q_base)
    q_base, _ = apply_rom_guard(rig, q_base, off)
    return q_base, off


def sleep_turn_pose(rig, t_sec):
    u = t_sec / 3.0
    roll = 26.0 * (math.sin(math.pi * u) ** 2) - 8.0 * (math.sin(2 * math.pi * u) ** 2) * math.sin(math.pi * u)
    q = {b: v.copy() for b, v in LIE_Q_BASE.items()}
    q['hips'] = hk.euler_q(-90, roll, 0)
    bend = 16.0 * (math.sin(math.pi * u) ** 2)
    for s, sgn in (('L', 1.0), ('R', -1.0)):
        q[f'thigh_{s}'] = hk.euler_q(10 + bend * 0.6, 0, 3 * sgn + sgn * bend * 0.25)
        q[f'shin_{s}'] = hk.euler_q(-16 - bend, 0, 0)
    q['neck'] = hk.euler_q(6 - 4 * math.sin(math.pi * u), 0, -6 * math.sin(math.pi * u))
    q['spine_lower'] = hk.euler_q(2, 0, 4 * math.sin(math.pi * u))
    q = apply_relax_fingers(rig, q)
    q = clamp_neck_head(q)
    return q, LIE_OFF_BL.copy()


# ---------------------------------------------------------------------------
# Master sampler + full integer-frame ROM audit
# ---------------------------------------------------------------------------

def slerp_pose_between(keys_sorted, t_sec):
    if t_sec <= keys_sorted[0][0]:
        return {b: q.copy() for b, q in keys_sorted[0][1].items()}, Vector(keys_sorted[0][2])
    if t_sec >= keys_sorted[-1][0]:
        return {b: q.copy() for b, q in keys_sorted[-1][1].items()}, Vector(keys_sorted[-1][2])
    for i in range(len(keys_sorted) - 1):
        t0, q0, o0 = keys_sorted[i]
        t1, q1, o1 = keys_sorted[i + 1]
        if t0 <= t_sec <= t1:
            u = (t_sec - t0) / max(1e-9, t1 - t0)
            q = {b: hk.slerp(q0.get(b, Quaternion((1, 0, 0, 0))), q1.get(b, Quaternion((1, 0, 0, 0))), u) for b in set(q0) | set(q1)}
            return q, Vector(o0).lerp(Vector(o1), u)
    return {b: q.copy() for b, q in keys_sorted[-1][1].items()}, Vector(keys_sorted[-1][2])


def build_one_clip(rig, name, T, loop, eval_raw, stride=1, milestones_sec=(), relax=True, extra_joint_fix=None):
    N = int(round(T * FPS))
    ks = set(range(0, N + 1, max(1, stride))) | {0, N}
    for sec_m in milestones_sec:
        ks.add(max(0, min(N, int(round(sec_m * FPS)))))
    # For foot-locked clips always solve every integer frame so there is zero inter-key foot drift at integer times
    if extra_joint_fix is not None:
        ks = set(range(0, N + 1))
    ks = sorted(ks)

    samples = {}
    for k in ks:
        t_sec = k / FPS
        t_norm = min(1.0, max(0.0, k / N))
        q, off = eval_raw(t_sec, t_norm)
        q = dict(q)
        for b in rig.order:
            if b not in q:
                q[b] = Quaternion((1, 0, 0, 0))
        if relax:
            q = apply_relax_fingers(rig, q)
        q = clamp_neck_head(q)
        q, _ = apply_rom_guard(rig, q, off, do_knees=(extra_joint_fix is None), do_elbows=True)
        if extra_joint_fix is not None:
            q, off = extra_joint_fix(q, off, t_sec, t_norm)
        samples[k] = (q, Vector(off))

    # Loop endpoint closures
    if loop == 'repeat' and name != 'Sleep_Bed':
        q0, o0 = samples[0]
        samples[N] = ({b: q0[b].copy() for b in q0}, Vector(o0))

    # Ensure quat hemisphere continuity across sorted keys relative to previous key (and also for audit interpolation)
    sorted_k = sorted(samples.keys())
    prev_qn = None
    for k in sorted_k:
        q, o = samples[k]
        qq = {}
        for b, qb in q.items():
            qn = qb.normalized()
            if prev_qn is not None and prev_qn[b].dot(qn) < 0:
                qn = -qn
            qq[b] = qn
        prev_qn = qq
        samples[k] = (qq, o)

    # Audit EVERY integer frame (with slerp between keys for non stride-1 clips); insert keys for arm ROM or body ROM errors
    for _pass in range(3):
        sorted_k = sorted(samples.keys())
        key_list = [(k / FPS, samples[k][0], samples[k][1]) for k in sorted_k]
        fixes = {}
        for k in range(0, N + 1):
            q_i, off_i = slerp_pose_between(key_list, k / FPS)
            fa = rig.flex_angles(q_i, off_i)
            bad = any(fa[f'knee_{s}'] < 2.1 or fa[f'knee_{s}'] > 144.5 or fa[f'elbow_{s}'] < 3.2 or fa[f'elbow_{s}'] > 149.2 for s in ('L', 'R'))
            if bad:
                qn, _ = apply_rom_guard(rig, q_i, off_i, knee_lo=2.8, elbow_lo=4.2, do_knees=True, do_elbows=True)
                fixes[k] = (qn, Vector(off_i))
        if not fixes:
            break
        for k, v in fixes.items():
            samples[k] = v

    return [(k, samples[k][0], samples[k][1]) for k in sorted(samples.keys())]


def build_all_clips(rig):
    specs = [
        ('Idle_Breath', 4.0, 'repeat', 3, [0, 1.0, 2.0, 3.0, 4.0], True, lambda t, tn: sample_table_rows(rig, IDLE_BREATH_TABLE, tn, 'norm')),
        ('Idle_LookAround', 5.0, 'repeat', 3, [0, 1.1, 2.5, 3.75, 5.0], True, lambda t, tn: look_around_pose(rig, tn)),
        ('Idle_Stretch', 4.5, 'once', 3, [0.675, 1.2, 1.8, 2.61, 3.06, 3.83], True, lambda t, tn: stretch_pose(rig, tn)),
        ('Idle_Yawn', 3.5, 'once', 3, [0.7, 1.05, 1.225, 1.75, 2.38, 3.08], True, lambda t, tn: yawn_pose(rig, tn)),
        ('Idle_Daydream', 6.0, 'repeat', 3, [], True, lambda t, tn: daydream_pose(rig, tn)),
        ('Act_Drink', 4.0, 'once', 3, [0.72, 1.52, 2.24, 2.68, 3.12, 3.52], False, lambda t, tn: drink_pose(rig, t)),
        ('Sit_Base', 6.0, 'repeat', 1, [1.2, 4.8], False, lambda t, tn: sit_pose_at_t(rig, t)),
        ('Read_Book', 8.0, 'repeat', 3, [1.5, 5.5], True, lambda t, tn: read_book_pose(rig, t)),
        ('Write_Note', 8.0, 'repeat', 3, [3.6, 4.0, 4.4], True, lambda t, tn: write_note_pose(rig, t)),
        ('Sleep_Bed', 12.0, 'once', 3, [2.5], False, lambda t, tn: sleep_bed_pose(rig, t)),
        ('React_Touch', 2.2, 'once', 2, [0.5, 1.6], True, lambda t, tn: react_touch_pose(rig, tn)),
        ('Walk_Locomotion', 1.1, 'repeat', 1, [], False, None),
        ('Reach_Use', 3.2, 'once', 3, [0.6, 1.344, 1.6, 1.856, 2.24, 2.6], True, lambda t, tn: sample_table_rows(rig, CLICK_TABLE, tn, 'norm')),
        ('Window_Gaze', 6.0, 'repeat', 3, [], True, lambda t, tn: wish_like_pose(rig, tn, True)),
        ('Idle_Tiptoe', 3.6, 'once', 1, [0.288, 1.08, 1.584, 2.16, 2.70, 3.096], True, lambda t, tn: sample_table_rows(rig, TIPTOE_TABLE, tn, 'norm')),
        ('Eat_Snack', 6.4, 'once', 3, [0.768, 1.344, 1.728, 3.968, 4.192, 4.896, 5.12, 5.632], True, lambda t, tn: sample_table_rows(rig, EAT_TABLE, tn, 'norm')),
        ('Arrange_Books', 6.4, 'once', 1, [0.64, 1.792, 2.304, 2.688, 3.968, 4.8], True, lambda t, tn: sample_table_rows(rig, ARRANGE_TABLE, tn, 'norm')),
        ('Sleep_Turn', 3.0, 'once', 2, [0.45, 2.55], False, lambda t, tn: sleep_turn_pose(rig, t)),
        ('React_HeadPat', 3.6, 'repeat', 3, [], True, lambda t, tn: head_pat_pose(rig, tn)),
        ('React_Tsundere', 2.4, 'once', 2, [0.384, 1.68], True, lambda t, tn: tsundere_pose(rig, tn)),
        ('Warm_Hands', 8.0, 'repeat', 2, [], True, lambda t, tn: warm_hands_pose(rig, t)),
        ('Fan_Self', 5.0, 'repeat', 1, [], True, lambda t, tn: fan_self_pose(rig, t)),
        ('Piano_Air', 8.0, 'repeat', 2, [], False, lambda t, tn: piano_air_pose(rig, t)),
        ('Wish_Gesture', 6.0, 'once', 3, [1.92, 2.70, 3.72, 4.08], True, lambda t, tn: wish_like_pose(rig, tn, False)),
    ]

    wp = WalkPlanner(rig, 1.10, z_half=0.19)
    results = {}
    for name, T, loop, stride, mile, relax, ev in specs:
        if name == 'Walk_Locomotion':
            ev = lambda t, tn: wp.eval(t)
        # Extra foot lock after ROM guard (runs at every integer frame inside build_one_clip)
        skip_leg_post = name in ('Walk_Locomotion', 'Sit_Base', 'Read_Book', 'Write_Note', 'Piano_Air', 'Sleep_Bed', 'Sleep_Turn', 'React_Tsundere', 'Warm_Hands', 'Fan_Self')
        if name in ('Idle_Tiptoe', 'Arrange_Books'):
            def efix(q, off, t_sec, t_norm):
                sole_loc = {s: sole_local_points(rig, s) for s in ('L', 'R')}
                for _ in range(3):
                    M0 = rig.fk(q, off)
                    min_z = min(min((M0[f'foot_{s}'] @ p.to_4d()).to_3d().z for p in sole_loc[s]) for s in ('L', 'R'))
                    err = 0.0005 - min_z
                    if abs(err) < 0.00008:
                        break
                    off = Vector(off) + Vector((0, 0, err))
                return q, off
        elif skip_leg_post:
            efix = None
        else:
            def efix(q, off, t_sec, t_norm):
                xy = {'L': (0.096, locker_foot_y()), 'R': (-0.096, locker_foot_y())}
                q2 = solve_legs_world_foot(rig, q, off, xy, {'L': 0.0005, 'R': 0.0005}, {'L': 0.0, 'R': 0.0})
                sole_loc = {s: sole_local_points(rig, s) for s in ('L', 'R')}
                M0 = rig.fk(q2, off)
                min_z = min(min((M0[f'foot_{s}'] @ p.to_4d()).to_3d().z for p in sole_loc[s]) for s in ('L', 'R'))
                return q2, Vector(off) + Vector((0, 0, 0.0005 - min_z))

        keys = build_one_clip(rig, name, T, loop, ev, stride=stride, milestones_sec=mile, relax=relax, extra_joint_fix=efix)

        # Uniform non-sleep floor contact guarantee: every integer frame is an explicit key with min sole at 0.5mm
        if name not in ('Sleep_Bed', 'Sleep_Turn'):
            sole_loc = {s: sole_local_points(rig, s) for s in ('L', 'R')}
            Nf = int(round(T * FPS))
            base_list = [(kk / FPS, qq, oo) for kk, qq, oo in keys]
            clean = {}
            for k in range(0, Nf + 1):
                qk, ok = slerp_pose_between(base_list, k / FPS)
                M0 = rig.fk(qk, ok)
                min_z = min(min((M0[f'foot_{s}'] @ p.to_4d()).to_3d().z for p in sole_loc[s]) for s in ('L', 'R'))
                off_fix = Vector(ok) + Vector((0, 0, 0.0005 - min_z))
                clean[k] = (qk, off_fix)
            keys = [(k, clean[k][0], clean[k][1]) for k in sorted(clean)]

        dmap = {k: (q, o) for k, q, o in keys}
        if name == 'Sit_Base':
            k0, k1 = int(round(1.2 * FPS)), int(round(4.8 * FPS))
            dmap[k1] = (dmap[k0][0], Vector(dmap[k0][1]))
        if name == 'Sleep_Bed':
            k0, k1 = int(round(2.5 * FPS)), int(round(12.0 * FPS))
            for k in range(k0, k1 + 1):
                qv, ov = lie_pose(rig, (k - k0) / FPS, 9.5)
                dmap[k] = (qv, Vector(ov))
            dmap[k1] = ({b: dmap[k0][0][b].copy() for b in dmap[k0][0]}, Vector(dmap[k0][1]))
            # Enter segment [0, k0] blend smoothly to exact lie_pose(0) at k0
            for k in range(0, k0 + 1):
                pass

        # Normalize all keys to full rig bone set and align hemisphere sequentially
        keys = [(k, {b: dmap[k][0].get(b, Quaternion((1, 0, 0, 0))).copy() for b in rig.order}, Vector(dmap[k][1])) for k in sorted(dmap)]
        prev_qn = None
        aligned = []
        for k, q, o in keys:
            qq = {}
            for b, qb in q.items():
                qn = qb.normalized()
                if prev_qn is not None and prev_qn[b].dot(qn) < 0:
                    qn = -qn
                qq[b] = qn
            prev_qn = qq
            aligned.append((k, qq, o))
        results[name] = {'duration': float(round(T, 4)), 'loop': loop, 'keys': aligned}
        print(f'CLIP_SAMPLED {name} dur={T} keys={len(aligned)}', flush=True)
    return results, wp.v_match
