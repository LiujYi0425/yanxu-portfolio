"""Pure-math FK / Two-Bone IK / ROM guards and armature builder for PRISM heroine (02 spec exact pivots & roll).

Coordinate convention inside math: Blender armature space (Z-up, character faces -Y, char left = +X).
Bone local rotation q_local corresponds to Blender pose_bone.rotation_quaternion (Quaternion, wxyz).
"""
import math
import bpy
from mathutils import Vector, Matrix, Quaternion, Euler


def rad(d):
    return math.radians(d)


def deg(r):
    return math.degrees(r)


def euler_q(rx, ry, rz):
    return Euler((rad(rx), rad(ry), rad(rz)), 'XYZ').to_quaternion()


def sstep(e0, e1, x):
    if abs(e1 - e0) < 1e-12:
        return 1.0 if x >= e1 else 0.0
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def smoother(t):
    t = max(0.0, min(1.0, t))
    return t * t * t * (t * (t * 6 - 15) + 10)


def interior_angle(a, j, b):
    v1 = Vector(a) - Vector(j)
    v2 = Vector(b) - Vector(j)
    l1, l2 = v1.length, v2.length
    if l1 < 1e-8 or l2 < 1e-8:
        return 180.0
    c = max(-1.0, min(1.0, v1.dot(v2) / (l1 * l2)))
    return deg(math.acos(c))


def qmul_chain(qs):
    out = Quaternion((1, 0, 0, 0))
    for q in qs:
        out = out @ q
    return out


def set_bone_frame(eb, h, t, R):
    h, t = Vector(h), Vector(t)
    d = t - h
    L = d.length
    Y = d.normalized()
    R = Vector(R)
    X = (R - Y * R.dot(Y))
    if X.length < 1e-6:
        R2 = Vector((0, 0, 1)) if abs(Y.z) < 0.9 else Vector((1, 0, 0))
        X = R2 - Y * R2.dot(Y)
    X.normalize()
    Z = X.cross(Y).normalized()
    eb.head = h
    eb.tail = h + Y * L
    eb.align_roll(Z)
    return X, Y, Z


def create_armature(bone_table):
    ad = bpy.data.armatures.new('HeroineRigData')
    arm = bpy.data.objects.new('HeroineRig', ad)
    bpy.context.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    # Create parents first by sorting topologically
    order = []
    remaining = dict(bone_table)
    while remaining:
        progressed = False
        for name in list(remaining.keys()):
            parent = remaining[name][3]
            if parent is None or parent in order:
                order.append(name)
                del remaining[name]
                progressed = True
        if not progressed:
            raise RuntimeError('Cycle in bone table')
    expected_axes = {}
    for name in order:
        h, t, R, parent = bone_table[name]
        eb = ad.edit_bones.new(name)
        X, Y, Z = set_bone_frame(eb, h, t, R)
        expected_axes[name] = (Vector(h), Vector(t), X, Y, Z)
        if parent is not None:
            eb.parent = ad.edit_bones[parent]
        eb.use_connect = False
    bpy.ops.object.mode_set(mode='OBJECT')

    # Verify rest axes strictly per 02 rule
    max_axis_err = 0.0
    max_head_err = 0.0
    for name, (h, t, X, Y, Z) in expected_axes.items():
        b = arm.data.bones[name]
        ml = b.matrix_local
        cols = [ml.col[0].to_3d(), ml.col[1].to_3d(), ml.col[2].to_3d()]
        max_axis_err = max(max_axis_err, (cols[0] - X).length, (cols[1] - Y).length, (cols[2] - Z).length)
        max_head_err = max(max_head_err, (b.head_local - h).length, (b.tail_local - t).length)
    assert max_axis_err < 1e-4, f'Bone rest local axis mismatch max={max_axis_err}'
    assert max_head_err < 1e-4, f'Bone rest head/tail mismatch max={max_head_err}'

    for pb in arm.pose.bones:
        pb.rotation_mode = 'QUATERNION'
        pb.rotation_quaternion = Quaternion((1, 0, 0, 0))
        pb.location = (0, 0, 0)
    bpy.context.view_layer.update()
    return arm


# ---------------------------------------------------------------------------
# Pure-math FK mirroring Blender pose_bone.matrix
# ---------------------------------------------------------------------------

class RigMath:
    def __init__(self, arm):
        self.arm = arm
        self.bones = arm.data.bones
        self.rest = {b.name: b.matrix_local.copy() for b in self.bones}
        self.rest_rot = {b.name: b.matrix_local.to_3x3().normalized() for b in self.bones}
        self.rest_inv = {b.name: b.matrix_local.inverted() for b in self.bones}
        self.rest_rot_inv = {b.name: self.rest_rot[b.name].inverted() for b in self.bones}
        self.parent = {b.name: (b.parent.name if b.parent else None) for b in self.bones}
        self.length = {b.name: b.length for b in self.bones}
        self.head_rest = {b.name: b.head_local.copy() for b in self.bones}
        self.tail_rest = {b.name: b.tail_local.copy() for b in self.bones}
        self.hips_rest_head = self.head_rest['hips'].copy()
        self.order = []
        seen = set()

        def visit(n):
            if n in seen:
                return
            p = self.parent[n]
            if p is not None:
                visit(p)
            seen.add(n)
            self.order.append(n)

        for n in self.rest:
            visit(n)
        self.neutral_q = {n: Quaternion((1, 0, 0, 0)) for n in self.order}
        self.R_hips_inv = self.rest_rot['hips'].inverted()

    def hips_local_loc(self, hips_off_bl):
        return self.R_hips_inv @ Vector(hips_off_bl)

    def fk(self, q_map, hips_off_bl=(0.0, 0.0, 0.0)):
        M = {}
        hips_off_bl = Vector(hips_off_bl)
        for n in self.order:
            q = q_map.get(n)
            if q is None:
                q = self.neutral_q[n]
            basis = Matrix.Translation(self.hips_local_loc(hips_off_bl) if n == 'hips' else Vector((0, 0, 0))) @ q.to_matrix().to_4x4()
            p = self.parent[n]
            if p is None:
                M[n] = self.rest[n] @ basis
            else:
                M[n] = M[p] @ self.rest_inv[p] @ self.rest[n] @ basis
        return M

    def apply_to_blender(self, q_map, hips_off_bl=(0, 0, 0)):
        hl = self.hips_local_loc(hips_off_bl)
        for pb in self.arm.pose.bones:
            q = q_map.get(pb.name)
            if q is None:
                q = self.neutral_q[pb.name]
            pb.rotation_quaternion = q.normalized()
            pb.location = hl if pb.name == 'hips' else Vector((0, 0, 0))

    def verify_against_blender(self, q_map, hips_off_bl=(0, 0, 0)):
        self.apply_to_blender(q_map, hips_off_bl)
        bpy.context.view_layer.update()
        mf = self.fk(q_map, hips_off_bl)
        err = 0.0
        for pb in self.arm.pose.bones:
            err = max(err, (pb.matrix.translation - mf[pb.name].translation).length)
            r1 = pb.matrix.to_3x3().normalized()
            r2 = mf[pb.name].to_3x3().normalized()
            err = max(err, (r1 - r2).to_quaternion().rotation_difference(Quaternion((1, 0, 0, 0))).length if False else sum(abs(r1[i][j] - r2[i][j]) for i in range(3) for j in range(3)))
        return err

    def bone_len_pair(self, bA, bB):
        L1 = (self.tail_rest[bA] - self.head_rest[bA]).length
        L2 = (self.tail_rest[bB] - self.head_rest[bB]).length
        return L1, L2

    def aim_local_quat(self, M_parent_pose, bname, target_dir_arm, q_cur_local):
        # M_chain_rel = rest_inv[p] @ rest[bname] (rotation part constant for fixed parent pose)
        p = self.parent[bname]
        rel_rot = (self.rest_rot[p].inverted() @ self.rest_rot[bname]) if p is not None else self.rest_rot[bname]
        R_parent = M_parent_pose.to_3x3().normalized()
        R_chain = R_parent @ rel_rot
        d_local_des = (R_chain.inverted() @ Vector(target_dir_arm).normalized()).normalized()
        cur_dir_pre = q_cur_local.to_matrix() @ Vector((0, 1, 0))
        q_swing_local_pre = cur_dir_pre.normalized().rotation_difference(d_local_des)
        q_new = (q_swing_local_pre @ q_cur_local).normalized()
        # Guard hemisphere continuity with previous quaternion handled by caller
        return q_new

    def two_bone_ik(self, q_map, hips_off_bl, bA, bB, target_end_pos, pole_dir_arm, d_min=None, d_max_factor=0.9972):
        """Solve local quats of bones bA, bB so joint A->J->B_end reaches target_end_pos (armature space)."""
        L1, L2 = self.bone_len_pair(bA, bB)
        M0 = self.fk(q_map, hips_off_bl)
        P_A = M0[bA].translation.copy()
        u = Vector(target_end_pos) - P_A
        d_raw = u.length
        d_max = (L1 + L2) * d_max_factor
        d_min_eff = d_min if d_min is not None else max(0.08, abs(L1 - L2) + 0.03)
        d = max(d_min_eff, min(d_max, d_raw))
        dir_AB = u.normalized() if u.length > 1e-9 else Vector((0, 0, -1))
        v_pole = Vector(pole_dir_arm)
        n = v_pole - dir_AB * v_pole.dot(dir_AB)
        if n.length < 1e-6:
            n = Vector((0, -1, 0)) - dir_AB * Vector((0, -1, 0)).dot(dir_AB)
        n.normalize()
        a1 = (L1 * L1 - L2 * L2 + d * d) / (2 * d)
        h = math.sqrt(max(1e-8, L1 * L1 - a1 * a1))
        P_J = P_A + dir_AB * a1 + n * h
        P_B_actual = P_A + dir_AB * d  # along u direction at clamped distance

        qA_old = q_map.get(bA, self.neutral_q[bA])
        qA_new = self.aim_local_quat(M0[self.parent[bA]], bA, P_J - P_A, qA_old)
        q_tmp = dict(q_map)
        q_tmp[bA] = qA_new
        M1 = self.fk(q_tmp, hips_off_bl)
        # Joint J now at M1[bB].translation
        P_J_now = M1[bB].translation.copy()
        qB_old = q_tmp.get(bB, self.neutral_q[bB])
        qB_new = self.aim_local_quat(M1[bA], bB, P_B_actual - P_J_now, qB_old)
        out = {bA: qA_new, bB: qB_new}
        M2 = self.fk({**q_tmp, bB: qB_new}, hips_off_bl)
        end_b = self.bone_end_pos(M2, bB)
        flex = 180.0 - interior_angle(M2[bA].translation, M2[bB].translation, end_b)
        return out, flex

    def bone_end_pos(self, M, bname):
        # Tail position in armature space: bone local (0, length, 0)
        return (M[bname] @ Vector((0, self.length[bname], 0)).to_4d()).to_3d()

    def flex_angles(self, q_map, hips_off_bl=(0, 0, 0)):
        M = self.fk(q_map, hips_off_bl)
        out = {}
        for sfx in ('L', 'R'):
            out[f'knee_{sfx}'] = 180.0 - interior_angle(M[f'thigh_{sfx}'].translation, M[f'shin_{sfx}'].translation, self.bone_end_pos(M, f'shin_{sfx}'))
            # Elbow uses hand head (wrist) = tail of forearm
            out[f'elbow_{sfx}'] = 180.0 - interior_angle(M[f'upper_arm_{sfx}'].translation, M[f'forearm_{sfx}'].translation, self.bone_end_pos(M, f'forearm_{sfx}'))
        return out


# ---------------------------------------------------------------------------
# Quaternion helpers
# ---------------------------------------------------------------------------

def align_q_list(qs):
    out = []
    prev = None
    for q in qs:
        q = q.normalized()
        if prev is not None and prev.dot(q) < 0:
            q = -q
        out.append(q.copy())
        prev = q
    return out


def slerp(a, b, t):
    a = a.normalized()
    b = b.normalized()
    if a.dot(b) < 0:
        b = -b
    return a.slerp(b, t).normalized()


def q_interp_dict(q0_map, q1_map, t, bones=None):
    keys = bones or list(set(q0_map) | set(q1_map))
    out = {}
    for b in keys:
        q0 = q0_map.get(b, Quaternion((1, 0, 0, 0)))
        q1 = q1_map.get(b, Quaternion((1, 0, 0, 0)))
        out[b] = slerp(q0, q1, t)
    return out


# ---------------------------------------------------------------------------
# Finger curl toward palm normal (orientation-independent)
# ---------------------------------------------------------------------------

FINGER_BASE_NAMES = ['thumb_01', 'index_01', 'middle_01', 'ring_01', 'pinky_01']


def finger_curl_q(rig, hand_bone_pose_mat, finger_bone_name, angle_deg):
    """Local quaternion bending finger toward its palm normal by angle_deg (from rest finger orientation)."""
    sfx = 'L' if finger_bone_name.endswith('_L') else 'R'
    hand_name = f'hand_{sfx}'
    # Palm normal in hand-bone local coordinates at rest T-pose: palm faces -Z_bl in world rest
    hand_rest_rot = rig.rest_rot[hand_name]
    palm_local = hand_rest_rot.inverted() @ Vector((0, 0, -1))
    # Current hand pose orientation in armature space (relative to rest):
    # Transform palm_local to current armature space via current hand pose rotation:
    R_hand_cur = hand_bone_pose_mat.to_3x3().normalized()
    palm_arm_cur = (R_hand_cur @ palm_local).normalized()
    # Finger rest direction in finger-bone local: (0,1,0); current finger local rotation q_f maps to pre-chain local
    # Compute finger current armature direction from hand bone pose (approx for computing local axis):
    # Use finger rest local Y rotated by current finger q_local relative to hand:
    # Exact: finger bone local rotation q_f produces local rest Y -> q_f @ (0,1,0) in finger rest local space; convert to world via hand chain
    # Simpler: compute rotation axis in hand space from rest geometry, then express in finger local:
    # Direction of finger at rest in armature = rest_rot[finger] @ (0,1,0)
    f_rest_R = rig.rest_rot[finger_bone_name]
    f_dir_arm_rest = (f_rest_R @ Vector((0, 1, 0))).normalized()
    # Current hand rotation delta relative to rest in armature: Q_hand_delta = R_hand_cur @ hand_rest_rot^-1
    Q_hand_delta = R_hand_cur @ hand_rest_rot.inverted()
    f_dir_arm_cur_approx = (Q_hand_delta @ f_dir_arm_rest).normalized()
    target_dir_arm = (f_dir_arm_cur_approx * math.cos(rad(angle_deg)) + palm_arm_cur * math.sin(rad(angle_deg))).normalized()
    R_f_approx = Q_hand_delta @ f_rest_R
    # q_local maps finger local Y to (R_parent_chain^-1 @ world dir):
    # Using local conjugation from hand rest -> current is enough for building curl Euler-like local quats:
    # Compute exact local axis in finger local coordinates corresponding to curl rotation:
    # Axis of rotation for bending finger toward palm is perpendicular to finger direction and palm normal:
    axis_arm = f_dir_arm_cur_approx.cross(target_dir_arm)
    if axis_arm.length < 1e-7:
        return Quaternion((1, 0, 0, 0))
    axis_arm.normalize()
    axis_local = R_f_approx.inverted() @ axis_arm
    return Quaternion(axis_local, rad(angle_deg)).normalized()
