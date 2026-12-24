# Shared almond eye margin equations used by BOTH texture painter, 3D eyelid mesh, lashes and morphs.
# Convention: s in [-1, 1]; s = -1 is INNER canthus, s = +1 is OUTER canthus for BOTH eyes
# (caller computes dx = sx * s * HALF_W, where sx=+1 is character left (+X), sx=-1 is character right (-X)).
# dz is local Z offset relative to EYE_ZL around the eyeball center.
import math

EYE_X = 0.0300
EYE_ZL = 0.0310
HALF_W = 0.0122          # eye fissure width 24.4 mm; iris chord diameter 12.5 mm (~51% width, clips top/bottom)
IRIS_CHORD_R = 0.00625   # 12.5 mm horizontal iris diameter
EYE_R = 0.0118


def phi_iris():
    return math.asin(IRIS_CHORD_R / EYE_R)


def tilt(s):
    # gentle cat/fox canthal tilt: outer corner +0.85mm higher, inner corner -0.85mm
    return 0.00085 * s


def dz_up(s):
    can = max(0.0, 1.0 - s * s)
    return tilt(s) + 0.0056 * (can ** 0.72)


def dz_low(s):
    can = max(0.0, 1.0 - s * s)
    return tilt(s) - 0.0047 * (can ** 0.82)


def dz_closed(s):
    # closed palpebral fissure line: upper & lower margins meet on this EXACT curve at w=1
    can = max(0.0, 1.0 - s * s)
    return tilt(s) * 0.85 - 0.00055 + 0.00045 * can


MOUTH_SEAM_Z0 = -0.0342
MOUTH_CORNER_LIFT = 0.0030
MOUTH_HALF_W = 0.0168


def mouth_seam_z(x):
    return MOUTH_SEAM_Z0 + MOUTH_CORNER_LIFT * (x / MOUTH_HALF_W) ** 2
