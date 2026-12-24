import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

interface ManifestProp {
  gripOffset?: number[];
  gripEulerDeg?: number[];
  tipOffset?: number[];
}

export interface CharacterManifest {
  clips?: Record<string, { duration?: number; loop?: 'repeat' | 'once' }>;
  subclips?: Record<string, [number, number]>;
  placement?: {
    seatContactLocalY?: number;
    seatContactLocalZ?: number;
    sleepContactLocalY?: number;
    sleepModelYaw?: number;
    seatModelYaw?: number;
    [key: string]: unknown;
  };
  props?: Record<string, ManifestProp>;
  morphNames?: string[];
  walkSpeed?: number;
  footstepPhase?: number[];
}

interface PropState {
  obj: THREE.Object3D;
  page?: THREE.Object3D | null;
  homePos: THREE.Vector3;
  homeQuat: THREE.Quaternion;
  holdWeight: number;
  visibleAlwaysAtHome: boolean;
}

export interface FrameExpression {
  target: Record<string, number>;
  facsClose: number;
  blush: number;
  pupilScale: number;
}

const FACS_MORPH_NAMES = [
  'browInnerUp', 'browOuterUp', 'browDown', 'eyeWide', 'cheekSquint', 'eyeSquint',
  'eyeBlinkLeft', 'eyeBlinkRight', 'mouthSmileLeft', 'mouthSmileRight',
  'mouthDimple', 'mouthFrown', 'mouthPucker', 'lipPress', 'lipsPart', 'jawOpen',
  'chinRaise', 'noseSneer', 'mouthStretch',
];

const DEFAULT_SUBCLIPS: Record<string, [number, number]> = {
  Sit_Down: [0, 1.2],
  Sit_Idle: [1.2, 4.8],
  Stand_Up: [4.8, 6.0],
  Sleep_Enter: [0, 2.5],
  Sleep_Loop: [2.5, 12.0],
};

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export class CharacterRig {
  readonly root = new THREE.Group();
  private scene: THREE.Scene;
  private model: THREE.Group | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private clips = new Map<string, THREE.AnimationClip>();
  private subclipClips = new Map<string, THREE.AnimationClip>();
  private actions = new Map<string, THREE.AnimationAction>();
  private currentAction: THREE.AnimationAction | null = null;
  private currentKey = '';
  currentClip = '';
  currentSubclip = '';
  private bones = new Map<string, THREE.Object3D>();
  private morphMeshes: Array<{ mesh: THREE.Mesh; dict: Record<string, number>; inf: number[] }> = [];
  private morphNamesAll: string[] = FACS_MORPH_NAMES.slice();
  private morphSmooth: Record<string, number> = {};
  private blushUniform = { value: 0 };
  private pupilUniform = { value: 1 };
  private secondaryBones: Array<{ bone: THREE.Object3D; sx: number; sz: number; vx: number; vz: number; seed: number; amp: number }> = [];
  private paperSurfaceY: number | null = null;
  private starCoreBone: THREE.Object3D | null = null;
  private jointSigns: Record<string, number> = {};
  private eyeBones: THREE.Object3D[] = [];
  private neckBone: THREE.Object3D | null = null;
  private spineBone: THREE.Object3D | null = null;
  private props = new Map<string, PropState>();
  private manifest: CharacterManifest = {};
  private prevRootPos = new THREE.Vector3();
  private localVel = new THREE.Vector3();
  private lookYaw = 0;
  private lookPitch = 0;
  lookTarget: THREE.Vector3 | null = null;
  onEvent?: (type: string) => void;
  private finishedListener?: () => void;
  private prevNorm = 0;
  private modelScale = 1;
  loaded = false;
  modelForwardOffset = 0;
  private innerModelYaw = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.root.name = 'HeroineRoot';
    this.scene.add(this.root);
  }

  async load(url: string): Promise<void> {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.loadAsync(url);
    try {
      const mResp = await fetch(url.replace(/\.glb$/i, '-manifest.json'));
      if (mResp.ok) this.manifest = (await mResp.json()) as CharacterManifest;
    } catch {
      this.manifest = {};
    }

    const model = gltf.scene as THREE.Group;
    this.model = model;
    this.root.add(model);
    model.updateMatrixWorld(true);

    // Normalize height to ~1.66m if authoring scale differs
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    box.getSize(size);
    const h = size.y;
    if (h > 0.5 && (h < 1.45 || h > 1.95)) {
      this.modelScale = 1.66 / h;
      model.scale.multiplyScalar(this.modelScale);
    }
    this.root.updateMatrixWorld(true);

    // Collect bones & meshes
    model.traverse((o) => {
      const bName = o.name;
      this.bones.set(bName, o);
      if ((o as THREE.Bone).isBone || o.type === 'Object3D') {
        const short = bName.replace(/\./g, '_');
        if (!this.bones.has(short)) this.bones.set(short, o);
      }
      if ((o as THREE.SkinnedMesh).isSkinnedMesh || (o as THREE.Mesh).isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        o.frustumCulled = false;
      }
    });

    const bone = (names: string[]) => {
      for (const n of names) {
        const found = this.bones.get(n) || model.getObjectByName(n);
        if (found) return found;
      }
      return null;
    };
    this.neckBone = bone(['neck']);
    this.spineBone = bone(['spine_upper', 'spineUpper', 'spine_mid']);
    ['eye_L', 'eye_R', 'eyeL', 'eyeR'].forEach((n) => {
      const b = bone([n]);
      if (b && !this.eyeBones.includes(b)) this.eyeBones.push(b);
    });

    // Collect ALL morph target meshes (Head exports 5 material primitives -> each is a separate Mesh with all 19 targets)
    model.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || !mesh.morphTargetDictionary || !mesh.morphTargetInfluences) return;
      const dict = mesh.morphTargetDictionary;
      if (dict.mouthSmileLeft === undefined && dict.browInnerUp === undefined && dict.jawOpen === undefined) return;
      this.morphMeshes.push({ mesh, dict, inf: mesh.morphTargetInfluences });
    });
    if (this.morphMeshes.length > 0) {
      const wanted = (this.manifest.morphNames && this.manifest.morphNames.length > 0 ? this.manifest.morphNames : FACS_MORPH_NAMES);
      this.morphNamesAll = wanted.slice();
      // Blush shader ONLY on Mat_FaceSkin material, with UV centers matching face_tex blush at x=+-0.030, zl=0.004:
      // u = 0.5 +- 0.030/0.16 = 0.6875 / 0.3125; v_gltf = 0.5 - (0.004 - 0.02)/0.24 = 0.56667
      const skinMats = new Set<THREE.MeshStandardMaterial>();
      for (const entry of this.morphMeshes) {
        const mats = Array.isArray(entry.mesh.material) ? entry.mesh.material : [entry.mesh.material];
        for (const m of mats) {
          const sm = m as THREE.MeshStandardMaterial;
          if (sm && sm.isMeshStandardMaterial && sm.name === 'Mat_FaceSkin') skinMats.add(sm);
        }
      }
      skinMats.forEach((m) => {
        m.onBeforeCompile = (shader) => {
          shader.uniforms.uBlush = this.blushUniform;
          shader.fragmentShader = `uniform float uBlush;\n${shader.fragmentShader}`.replace(
            '#include <map_fragment>',
            `#include <map_fragment>
            #ifdef USE_MAP
              float bd1 = length((vMapUv - vec2(0.6875, 0.5667)) * vec2(1.0, 1.85));
              float bd2 = length((vMapUv - vec2(0.3125, 0.5667)) * vec2(1.0, 1.85));
              float bw = exp(-bd1 * bd1 / 0.0032) + exp(-bd2 * bd2 / 0.0032);
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.42, 0.53), clamp(uBlush * bw * 0.30, 0.0, 0.46));
              // Tear mole on painted mole UV (u=0.77808, v=pixelY/H=0.51001 in flipY=false UV; world y~1.5225 below her left eye +X)
              float md = length((vMapUv - vec2(0.77808, 0.51001)) * vec2(1.0, 1.49));
              float moleMask = 1.0 - smoothstep(0.0045, 0.0058, md);
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.11, 0.035, 0.055), moleMask * 0.90);
            #endif`,
          );
        };
        m.customProgramCacheKey = () => 'prism-face-blush-v2-uvfix';
        m.needsUpdate = true;
      });
      // Disable self-shadow receiving on facial skin (prevents harsh nose/bang shadow smudges on philtrum and lips); she still casts shadows onto floor.
      for (const entry of this.morphMeshes) {
        const mats = Array.isArray(entry.mesh.material) ? entry.mesh.material : [entry.mesh.material];
        if (mats.some((m) => (m as THREE.Material)?.name === 'Mat_FaceSkin')) entry.mesh.receiveShadow = false;
      }
      // Soft mist-lilac tint on star bodice so heart neckline and white pearl trim read clearly in Three lighting
      model.traverse((obj) => {
        if (!(obj as THREE.Mesh).isMesh) return;
        const mesh = obj as THREE.Mesh;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (m && m.name === 'Mat_BodiceStar') (m as THREE.MeshStandardMaterial).color.set('#E2D5F7');
          if (m && m.name === 'Mat_Stocking') {
            const ms = m as THREE.MeshStandardMaterial;
            ms.opacity = 0.62;
            ms.roughness = 0.78;
          }
          if (m && m.name === 'Mat_HairLilac') {
            const mh = m as THREE.MeshPhysicalMaterial;
            mh.roughness = 0.58;
            if ('clearcoat' in mh) { mh.clearcoat = 0.08; mh.clearcoatRoughness = 0.65; }
          }
        }
      });
    }

    // Secondary physics bones: ribbon/skirt/hair chains (amplitude smaller near root so chains never whip into legs)
    model.traverse((o) => {
      const n = o.name.toLowerCase();
      if (!/^(ribbon_|skirt_|hair_)/.test(n)) return;
      const mIdx = n.match(/(\d+)$/);
      const idxNum = mIdx ? parseInt(mIdx[1], 10) : 2;
      const amp = idxNum <= 1 ? 0.18 : idxNum === 2 ? 0.36 : idxNum === 3 ? 0.58 : 0.78;
      if (this.secondaryBones.length < 42) {
        this.secondaryBones.push({ bone: o, sx: 0, sz: 0, vx: 0, vz: 0, seed: this.secondaryBones.length * 1.37, amp });
      }
    });

    this.starCoreBone = model.getObjectByName('star_core') ?? null;

    // Animations
    this.mixer = new THREE.AnimationMixer(model);
    gltf.animations.forEach((clip) => {
      this.clips.set(clip.name, clip);
    });
    this.mixer.addEventListener('finished', () => {
      this.finishedListener?.();
    });

    // Props detached into world space for clean hand-home interpolation
    const propNames = ['prop_cup', 'prop_book', 'prop_pen', 'prop_snack', 'prop_blanket'];
    propNames.forEach((name) => {
      const obj = model.getObjectByName(name) || gltf.scene.getObjectByName(name);
      if (obj) {
        this.root.updateMatrixWorld(true);
        this.scene.attach(obj);
        const page = obj.getObjectByName('prop_book_page') || obj.children.find((c) => c.name.toLowerCase().includes('page')) || null;
        const homePos = new THREE.Vector3();
        obj.getWorldPosition(homePos);
        const homeQuat = new THREE.Quaternion();
        obj.getWorldQuaternion(homeQuat);
        this.props.set(name, {
          obj, page: page || null, homePos, homeQuat, holdWeight: 0,
          visibleAlwaysAtHome: name === 'prop_cup' || name === 'prop_pen',
        });
      }
    });

    this.prevRootPos.copy(this.root.position);
    this.loaded = true;
    // Pre-roll natural idle immediately so very first rendered frame is never T-pose
    this.play('Idle_Breath', { loop: 'repeat', fade: 0.0 });
    if (this.mixer) {
      this.mixer.update(0.05);
      this.root.updateMatrixWorld(true);
      this.prevRootPos.copy(this.root.position);
    }
  }

  getManifest(): CharacterManifest {
    return this.manifest;
  }

  getBones(): Map<string, THREE.Object3D> {
    return this.bones;
  }

  getBoneWorld(name: string): THREE.Vector3 | null {
    const b = this.bones.get(name) || this.bones.get(name.replace(/\./g, '_'));
    if (!b) return null;
    const v = new THREE.Vector3();
    b.getWorldPosition(v);
    return v;
  }

  getSocketBone(side: 'L' | 'R'): THREE.Object3D | null {
    const names = side === 'R'
      ? ['handSocketR', 'handSocket.R', 'hand_R', 'hand_R']
      : ['handSocketL', 'handSocket.L', 'hand_L'];
    for (const n of names) {
      const b = this.bones.get(n) || this.bones.get(n.replace('.', '_'));
      if (b) return b;
    }
    return null;
  }

  getEyeWorld(): THREE.Vector3 {
    const head = this.getBoneWorld('head');
    if (head) return head.add(new THREE.Vector3(0, 0.05, 0));
    return this.root.position.clone().add(new THREE.Vector3(0, 1.5, 0));
  }

  getRootScale(): number {
    return this.modelScale;
  }

  private getSubclipRange(name: string): [number, number] | null {
    const fromManifest = this.manifest.subclips?.[name];
    if (Array.isArray(fromManifest) && fromManifest.length === 2) return [fromManifest[0], fromManifest[1]];
    return DEFAULT_SUBCLIPS[name] || null;
  }

  private getAction(clipName: string, subclip?: string): { action: THREE.AnimationAction | null; key: string; duration: number } {
    if (!this.mixer) return { action: null, key: '', duration: 1 };
    let clip = this.clips.get(clipName);
    if (!clip) {
      // Common fallback chain
      clip = this.clips.get('Idle_Breath') || this.clips.values().next().value;
    }
    if (!clip) return { action: null, key: '', duration: 1 };
    const effectiveName = this.clips.has(clipName) ? clipName : clip.name;
    const key = `${effectiveName}::${subclip || ''}`;
    let cached = this.actions.get(key);
    if (!cached) {
      let clipToUse = clip;
      if (subclip) {
        const range = this.getSubclipRange(subclip);
        if (range) {
          const subKey = `${clip.name}@${subclip}`;
          let sc = this.subclipClips.get(subKey);
          if (!sc) {
            const fps = 30;
            const startFrame = Math.max(0, Math.round(range[0] * fps));
            const endFrame = Math.min(Math.round(clip.duration * fps), Math.max(startFrame + 1, Math.round(range[1] * fps)));
            sc = THREE.AnimationUtils.subclip(clip, subKey, startFrame, endFrame, fps);
            this.subclipClips.set(subKey, sc);
          }
          clipToUse = sc;
        }
      }
      cached = this.mixer.clipAction(clipToUse);
      this.actions.set(key, cached);
    }
    return { action: cached, key, duration: cached.getClip().duration };
  }

  play(clipName: string, opts: { subclip?: string; loop?: 'repeat' | 'once'; fade?: number; force?: boolean; overlay?: string } = {}): string {
    if (!this.mixer) return clipName;
    const loop = opts.loop ?? 'repeat';
    const fade = opts.fade ?? 0.35;
    const effectivePlay = opts.overlay && this.clips.has(opts.overlay) ? opts.overlay : clipName;
    const { action, key } = this.getAction(effectivePlay, opts.subclip);
    if (!action) return clipName;
    if (this.currentKey === key && !opts.force) {
      action.setLoop(loop === 'once' ? THREE.LoopOnce : THREE.LoopRepeat, loop === 'once' ? 1 : Infinity);
      action.clampWhenFinished = loop === 'once';
      return key;
    }
    const prev = this.currentAction;
    action.reset();
    action.enabled = true;
    action.setLoop(loop === 'once' ? THREE.LoopOnce : THREE.LoopRepeat, loop === 'once' ? 1 : Infinity);
    action.clampWhenFinished = loop === 'once';
    action.setEffectiveTimeScale(1);
    action.setEffectiveWeight(1);
    if (prev && prev !== action) {
      prev.fadeOut(fade);
      action.fadeIn(fade);
    } else if (prev === action) {
      action.fadeIn(0.05);
    }
    action.play();
    this.currentAction = action;
    this.currentKey = key;
    this.currentClip = effectivePlay;
    this.currentSubclip = opts.subclip || '';
    this.prevNorm = 0;
    return key;
  }

  setFinishedHandler(fn: (() => void) | undefined) {
    this.finishedListener = fn;
  }

  getNormalizedTime(): number {
    if (!this.currentAction) return 0;
    const dur = this.currentAction.getClip().duration || 1;
    if (this.currentAction.paused) return Math.min(1, Math.max(0, this.currentAction.time / dur));
    return Math.min(1, Math.max(0, (this.currentAction.time % dur) / dur));
  }

  setPropHome(name: string, posArr: number[], quat?: [number, number, number, number]) {
    const p = this.props.get(name);
    if (!p) return;
    p.homePos.set(posArr[0], posArr[1], posArr[2]);
    if (quat) p.homeQuat.set(quat[0], quat[1], quat[2], quat[3]);
    else p.homeQuat.identity();
  }

  setPaperSurfaceY(y: number | null) {
    this.paperSurfaceY = typeof y === 'number' && Number.isFinite(y) ? y : null;
  }

  setPlacementOffsets(seatY: number | null, bedY: number | null, seatXZ?: [number, number], sleepXZ?: [number, number]) {
    const pl = this.manifest.placement || {};
    const seatLocalY = typeof pl.seatContactLocalY === 'number' ? pl.seatContactLocalY : 0.43;
    const sleepLocalY = typeof pl.sleepContactLocalY === 'number' ? pl.sleepContactLocalY : 0.08;
    if (!this.model) return;
    const seatLocalZ = typeof pl.seatContactLocalZ === 'number' ? pl.seatContactLocalZ : 0;
    if (seatY !== null && seatXZ) {
      // Root placed so local contact point sits on seat surface; offset local z of contact
      const yaw = this.root.rotation.y;
      const ox = Math.sin(yaw) * seatLocalZ;
      const oz = Math.cos(yaw) * seatLocalZ;
      this.root.position.set(seatXZ[0] - ox, seatY - seatLocalY, seatXZ[1] - oz);
    }
    if (bedY !== null && sleepXZ) {
      this.root.position.set(sleepXZ[0], bedY - sleepLocalY, sleepXZ[1]);
    }
  }

  resetInnerModelTransform() {
    if (!this.model) return;
    this.model.rotation.set(0, this.innerModelYaw, 0);
  }

  setInnerModelYaw(yawLocal: number) {
    this.innerModelYaw = yawLocal;
    if (this.model) this.model.rotation.set(0, yawLocal, 0);
  }

  setSleepOrientation(yawLocal: number) {
    this.setInnerModelYaw(yawLocal);
  }

  update(dt: number, elapsed: number, expr: FrameExpression, propsWanted: { cup?: boolean; book?: boolean; pen?: boolean; snack?: boolean; blanket?: boolean } = {}, ridingBonePose = false) {
    if (!this.loaded || !this.mixer || !this.model) return;
    const clampedDt = Math.min(0.08, Math.max(0.001, dt));

    // Root horizontal velocity measured before mixer update for walk cycle timeScale sync (prevents skating)
    const frameVel = this.root.position.clone().sub(this.prevRootPos).divideScalar(clampedDt);
    this.prevRootPos.copy(this.root.position);
    if (this.currentClip === 'Walk_Locomotion' && this.currentAction) {
      const baseW = this.manifest.walkSpeed || 0.5758;
      const horizSpeed = Math.hypot(frameVel.x, frameVel.z);
      const ts = horizSpeed > 0.04 ? Math.max(0.5, Math.min(2.0, horizSpeed / baseW)) : 1.0;
      this.currentAction.setEffectiveTimeScale(ts);
    }

    // Pre-clear morph slots across ALL Head primitive meshes so mixer morph tracks can be read cleanly
    for (const e of this.morphMeshes) {
      for (const n of this.morphNamesAll) {
        const idx = e.dict[n];
        if (typeof idx === 'number' && idx < e.inf.length) e.inf[idx] = 0;
      }
    }
    this.mixer.update(clampedDt);

    // Synthesize shared morph weights ONCE per frame, then write identical weights to every Head primitive mesh
    if (this.morphMeshes.length > 0) {
      const keys = new Set<string>();
      for (const e of this.morphMeshes) for (const k of Object.keys(e.dict)) keys.add(k);
      const first = this.morphMeshes[0];
      const wOut: Record<string, number> = {};
      const alpha = 1 - Math.exp(-clampedDt * 12);
      for (const name of keys) {
        const idx0 = first.dict[name];
        const mixerVal = (typeof idx0 === 'number' ? first.inf[idx0] : 0) || 0;
        const target = expr.target[name] ?? 0;
        if (name === 'eyeBlinkLeft' || name === 'eyeBlinkRight') {
          const close = Math.min(1, Math.max(expr.facsClose, target, mixerVal));
          wOut[name] = close;
          this.morphSmooth[name] = close;
        } else {
          const prev = this.morphSmooth[name] ?? 0;
          const next = prev + (Math.max(target, mixerVal * 0.92) - prev) * alpha;
          this.morphSmooth[name] = next;
          wOut[name] = Math.max(0, Math.min(1, next));
        }
      }
      for (const e of this.morphMeshes) {
        for (const [name, val] of Object.entries(wOut)) {
          const idx = e.dict[name];
          if (typeof idx === 'number' && idx < e.inf.length) e.inf[idx] = val;
        }
      }
    }
    this.blushUniform.value += (expr.blush - this.blushUniform.value) * Math.min(1, dt * 8);
    this.pupilUniform.value += (expr.pupilScale - this.pupilUniform.value) * Math.min(1, dt * 8);

    if (!ridingBonePose) {
      this.model.rotation.y = this.innerModelYaw;
    }

    // Secondary spring with fixed 1/120s semi-implicit substeps and k=90, c=11.2 (02 spec zeta~0.59 -> OS~10%)
    const worldVel = frameVel.length() > 8 ? new THREE.Vector3() : frameVel;
    const yaw = this.root.rotation.y;
    const localVx = worldVel.x * Math.cos(yaw) - worldVel.z * Math.sin(yaw);
    const localVz = worldVel.x * Math.sin(yaw) + worldVel.z * Math.cos(yaw);
    this.localVel.x += (localVx - this.localVel.x) * Math.min(1, dt * 8);
    this.localVel.z += (localVz - this.localVel.z) * Math.min(1, dt * 8);

    const kSpring = 90;
    const cDamp = 11.2;
    const steps = Math.max(1, Math.min(8, Math.ceil(clampedDt * 120)));
    const h = clampedDt / steps;
    for (const sb of this.secondaryBones) {
      const driveX = Math.max(-0.09, Math.min(0.09, (this.localVel.z * 0.018 + Math.sin(elapsed * 1.6 + sb.seed) * 0.02) * sb.amp));
      const driveZ = Math.max(-0.09, Math.min(0.09, (-this.localVel.x * 0.018 + Math.cos(elapsed * 1.4 + sb.seed) * 0.02) * sb.amp));
      for (let st = 0; st < steps; st += 1) {
        sb.vx += (-kSpring * (sb.sx - driveX) - cDamp * sb.vx) * h;
        sb.vz += (-kSpring * (sb.sz - driveZ) - cDamp * sb.vz) * h;
        sb.sx = Math.max(-0.1, Math.min(0.1, sb.sx + sb.vx * h));
        sb.sz = Math.max(-0.1, Math.min(0.1, sb.sz + sb.vz * h));
      }
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(sb.sx, 0, sb.sz, 'XYZ'));
      sb.bone.quaternion.multiply(q);
    }

    if (this.starCoreBone) {
      this.starCoreBone.rotateY(dt * 0.55);
      this.starCoreBone.position.y += Math.sin(elapsed * 1.8) * 0.007;
    }

    // Head/neck gentle gaze toward look target
    if (this.neckBone) {
      let targetYaw = 0;
      let targetPitch = 0;
      const bakedHeadClips = new Set(['Write_Note', 'Read_Book', 'Act_Drink', 'Eat_Snack', 'Sleep_Bed', 'Sleep_Turn', 'Arrange_Books', 'Piano_Air', 'Fan_Self', 'Warm_Hands']);
      if (this.lookTarget && !bakedHeadClips.has(this.currentClip)) {
        const headPos = this.getEyeWorld();
        const dx = this.lookTarget.x - headPos.x;
        const dz = this.lookTarget.z - headPos.z;
        const dy = this.lookTarget.y - headPos.y;
        targetYaw = Math.max(-0.38, Math.min(0.38, wrapAngle(Math.atan2(dx, dz) - yaw) * 0.5));
        targetPitch = Math.max(-0.18, Math.min(0.22, -Math.atan2(dy, Math.hypot(dx, dz)) * 0.4));
      }
      this.lookYaw += (targetYaw - this.lookYaw) * Math.min(1, dt * 4);
      this.lookPitch += (targetPitch - this.lookPitch) * Math.min(1, dt * 4);
      const qg = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.lookPitch, this.lookYaw, 0, 'YXZ'));
      this.neckBone.quaternion.multiply(qg);
    }
    if (this.spineBone && this.currentClip !== 'Sleep_Bed') {
      const breath = Math.sin(elapsed * 1.7) * 0.012;
      this.spineBone.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(breath, 0, 0)));
    }
    // Gentle chin-lift polish on forward-bent desk clips so face stays readable from fixed camera while hands/pen stay untouched
    const headObj = this.bones.get('head');
    if (headObj && (this.currentClip === 'Write_Note' || this.currentClip === 'Read_Book' || this.currentClip === 'Idle_Breath')) {
      const baseAngle = this.currentClip === 'Write_Note' ? -0.45 : this.currentClip === 'Read_Book' ? -0.14 : -0.26;
      const w = Math.min(1, Math.max(0, this.currentAction ? this.currentAction.getEffectiveWeight() : 1));
      headObj.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), baseAngle * w));
    }

    this.enforceRomGuard();

    // Footstep & page-turn & sip event cues by normalized time crossing
    const nt = this.getNormalizedTime();
    if (this.currentClip === 'Walk_Locomotion') {
      const phase = nt;
      const cross = (mark: number) => (this.prevNorm <= mark && phase >= mark) || (this.prevNorm > phase && (this.prevNorm <= mark || phase >= mark));
      if (cross(0.08) || cross(0.58)) {
        this.onEvent?.('footstep');
      }
    } else if (this.currentClip === 'Read_Book') {
      const cross = (mark: number) => (this.prevNorm <= mark && nt >= mark) || (this.prevNorm > nt && (this.prevNorm <= mark || nt >= mark));
      if (cross(0.1875) || cross(0.6875)) this.onEvent?.('page-turn');
    }
    this.prevNorm = nt;

    this.updateProps(clampedDt, propsWanted);
  }

  private measureInterior(a: THREE.Object3D | null, j: THREE.Object3D | null, b: THREE.Object3D | null): number | null {
    if (!a || !j || !b) return null;
    const pa = a.getWorldPosition(new THREE.Vector3());
    const pj = j.getWorldPosition(new THREE.Vector3());
    const pb = b.getWorldPosition(new THREE.Vector3());
    const v1 = pa.sub(pj);
    const v2 = pb.sub(pj);
    if (v1.lengthSq() < 1e-10 || v2.lengthSq() < 1e-10) return null;
    v1.normalize(); v2.normalize();
    return THREE.MathUtils.radToDeg(Math.acos(Math.max(-1, Math.min(1, v1.dot(v2)))));
  }

  private measureFlex(a: string, j: string, b: string): number | null {
    const interior = this.measureInterior(this.bones.get(a) || null, this.bones.get(j) || null, this.bones.get(b) || null);
    return interior === null ? null : 180 - interior;
  }

  private flexSignOf(boneName: string, a: string, j: string, b: string): number {
    const key = `${boneName}:${a}`;
    if (this.jointSigns[key] !== undefined) return this.jointSigns[key];
    const bone = this.bones.get(boneName);
    if (!bone) return 1;
    this.root.updateMatrixWorld(true);
    const f0 = this.measureFlex(a, j, b);
    if (f0 === null) return 1;
    const qOrig = bone.quaternion.clone();
    bone.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.04));
    this.root.updateMatrixWorld(true);
    const f1 = this.measureFlex(a, j, b);
    bone.quaternion.copy(qOrig);
    this.root.updateMatrixWorld(true);
    const sign = f1 !== null && f1 > f0 ? 1 : -1;
    this.jointSigns[key] = sign;
    return sign;
  }

  private enforceRomGuard() {
    this.root.updateMatrixWorld(true);
    for (let pass = 0; pass < 2; pass += 1) {
      let changed = false;
      for (const side of ['L', 'R']) {
        const th = `thigh_${side}`, sh = `shin_${side}`, ft = `foot_${side}`;
        const kFlex = this.measureFlex(th, sh, ft);
        if (kFlex !== null && (kFlex < 2.2 || kFlex > 144)) {
          const needDeg = kFlex < 2.2 ? 2.8 - kFlex : 142 - kFlex;
          const sign = this.flexSignOf(sh, th, sh, ft);
          const sb = this.bones.get(sh)!;
          sb.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), THREE.MathUtils.degToRad(needDeg * sign)));
          this.root.updateMatrixWorld(true);
          changed = true;
        }
        const ua = `upper_arm_${side}`, fa = `forearm_${side}`, ha = `hand_${side}`;
        const eFlex = this.measureFlex(ua, fa, ha);
        if (eFlex !== null && (eFlex < 3.2 || eFlex > 149)) {
          const needDeg = eFlex < 3.2 ? 4.0 - eFlex : 147 - eFlex;
          const sign = this.flexSignOf(fa, ua, fa, ha);
          const fb = this.bones.get(fa)!;
          fb.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), THREE.MathUtils.degToRad(needDeg * sign)));
          this.root.updateMatrixWorld(true);
          changed = true;
        }
      }
      if (!changed) break;
    }
    this.root.updateMatrixWorld(true);
  }

  private bonePosAndQuat(bone: THREE.Object3D | null): { pos: THREE.Vector3; quat: THREE.Quaternion } | null {
    if (!bone) return null;
    bone.updateMatrixWorld(true);
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    bone.matrixWorld.decompose(pos, quat, scl);
    return { pos, quat };
  }

  private updateProps(dt: number, wanted: { cup?: boolean; book?: boolean; pen?: boolean; snack?: boolean; blanket?: boolean }) {
    const nt = this.getNormalizedTime();
    const clip = this.currentClip;
    const rate = Math.min(1, dt / 0.16);

    const attachToHand = (p: PropState, side: 'L' | 'R', active: boolean, localOffset: [number, number, number], localEuler: [number, number, number], tiltSip = 0, manifestKey?: string) => {
      const handBone = this.getSocketBone(side);
      const hp = this.bonePosAndQuat(handBone);
      p.holdWeight += ((active ? 1 : 0) - p.holdWeight) * rate;
      const w = p.holdWeight;
      if (w < 0.01) {
        p.obj.position.copy(p.homePos);
        p.obj.quaternion.copy(p.homeQuat);
        p.obj.visible = p.visibleAlwaysAtHome;
        return;
      }
      p.obj.visible = true;
      const mp = manifestKey ? this.manifest.props?.[manifestKey] : undefined;
      const useOffset: [number, number, number] = Array.isArray(mp?.gripOffset) && mp!.gripOffset!.length === 3
        ? [mp!.gripOffset![0], mp!.gripOffset![1], mp!.gripOffset![2]]
        : localOffset;
      let useEuler: [number, number, number] = localEuler;
      if (Array.isArray(mp?.gripEulerDeg) && mp!.gripEulerDeg!.length === 3) {
        useEuler = [
          THREE.MathUtils.degToRad(mp!.gripEulerDeg![0]),
          THREE.MathUtils.degToRad(mp!.gripEulerDeg![1]),
          THREE.MathUtils.degToRad(mp!.gripEulerDeg![2]),
        ];
      }
      if (hp) {
        const off = new THREE.Vector3(useOffset[0], useOffset[1], useOffset[2]).applyQuaternion(hp.quat);
        const targetPos = hp.pos.clone().add(off);
        const targetQuat = hp.quat.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(useEuler[0] - tiltSip, useEuler[1], useEuler[2])));
        p.obj.position.copy(p.homePos).lerp(targetPos, w);
        p.obj.quaternion.copy(p.homeQuat).slerp(targetQuat, w);
      } else {
        p.obj.position.copy(p.homePos);
      }
    };

    // Cup (during Act_Drink follows 03 handoff window [0.16, 0.90] so cup leaves table at 0.18 and returns by 0.88)
    const cup = this.props.get('prop_cup');
    if (cup) {
      const sipWindow = clip === 'Act_Drink' && nt >= 0.16 && nt <= 0.9;
      const sipTilt = clip === 'Act_Drink' ? Math.sin(Math.max(0, Math.min(1, (nt - 0.22) / 0.56)) * Math.PI) * 0.75 : 0;
      const cupActive = clip === 'Act_Drink' ? sipWindow : Boolean(wanted.cup);
      attachToHand(cup, 'R', cupActive, [0.0, 0.045, 0.025], [0, 0, 0], sipTilt, 'cup');
    }

    // Book
    const book = this.props.get('prop_book');
    if (book) {
      const active = Boolean(wanted.book) || clip === 'Read_Book';
      book.holdWeight += ((active ? 1 : 0) - book.holdWeight) * rate;
      if (book.holdWeight < 0.01) {
        book.obj.position.copy(book.homePos);
        book.obj.quaternion.copy(book.homeQuat);
        book.obj.visible = false;
      } else {
        book.obj.visible = true;
        const pL = this.bonePosAndQuat(this.getSocketBone('L'));
        const pR = this.bonePosAndQuat(this.getSocketBone('R'));
        let targetPos: THREE.Vector3;
        if (pL && pR) {
          targetPos = pL.pos.clone().lerp(pR.pos, 0.38);
          targetPos.y += 0.02;
        } else {
          targetPos = this.root.position.clone().add(new THREE.Vector3(0, 1.0, 0.3).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.root.rotation.y));
        }
        const charYaw = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, this.root.rotation.y, 0));
        const tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.42, 0, 0));
        const targetQuat = charYaw.clone().multiply(tilt);
        book.obj.position.copy(book.homePos).lerp(targetPos, book.holdWeight);
        book.obj.quaternion.copy(book.homeQuat).slerp(targetQuat, book.holdWeight);
        if (book.page && clip === 'Read_Book') {
          const pulse = (center: number) => {
            const d = (nt - center) / 0.03;
            return Math.abs(d) < 2.2 ? Math.exp(-d * d) : 0;
          };
          book.page.rotation.z = pulse(0.1875) * Math.PI * 0.95 + pulse(0.6875) * Math.PI * 0.95;
        } else if (book.page) {
          book.page.rotation.z = 0;
        }
      }
    }

    // Pen: prop_pen origin is barrel MIDPOINT (cone tip offset along local -Y, read from manifest tipOffset).
    // Shift the whole pen by tip height error so the REAL geometric cone tip lands on paper while barrel stays in hand.
    const pen = this.props.get('prop_pen');
    if (pen) {
      const active = Boolean(wanted.pen) || clip === 'Write_Note';
      attachToHand(pen, 'R', active, [0.0, 0.02, 0.03], [0.8, 0, 0], 0, 'pen');
      if (clip === 'Write_Note' && this.paperSurfaceY !== null && pen.holdWeight > 0.05) {
        const tipArr = this.manifest.props?.pen?.tipOffset;
        const tipLocal = Array.isArray(tipArr) && tipArr.length === 3 ? tipArr : [0, -0.0705, 0];
        const lift = nt >= 0.45 && nt <= 0.55 ? Math.sin(((nt - 0.45) / 0.10) * Math.PI) * 0.0035 : 0;
        const tipOffWorld = new THREE.Vector3(tipLocal[0], tipLocal[1], tipLocal[2]).applyQuaternion(pen.obj.quaternion);
        const curTipY = pen.obj.position.y + tipOffWorld.y;
        const targetTipY = this.paperSurfaceY + 0.0015 + lift;
        pen.obj.position.y += (targetTipY - curTipY) * Math.min(1, pen.holdWeight);
        pen.obj.updateMatrixWorld(true);
      }
    }

    // Snack
    const snack = this.props.get('prop_snack');
    if (snack) {
      const active = Boolean(wanted.snack) || (clip === 'Eat_Snack' && nt < 0.85);
      attachToHand(snack, 'R', active, [0, 0.06, 0.05], [0, 0, 0], 0, 'snack');
      if (clip === 'Eat_Snack' && nt > 0.28 && nt < 0.8) snack.obj.scale.setScalar(0.62);
      else snack.obj.scale.setScalar(1);
    }

    // Blanket over shoulders
    const blanket = this.props.get('prop_blanket');
    if (blanket) {
      const active = Boolean(wanted.blanket);
      blanket.holdWeight += ((active ? 1 : 0) - blanket.holdWeight) * Math.min(1, dt / 0.2);
      const spine = this.bonePosAndQuat(this.bones.get('spine_upper') || null);
      blanket.obj.visible = blanket.holdWeight > 0.05;
      if (spine && blanket.holdWeight > 0.05) {
        const back = new THREE.Vector3(0, -0.08, -0.14).applyQuaternion(spine.quat);
        blanket.obj.position.copy(spine.pos).addScaledVector(back, blanket.holdWeight);
        blanket.obj.quaternion.slerp(spine.quat, 0.4);
      }
    }
  }

  dispose() {
    this.mixer?.stopAllAction();
    if (this.model) {
      this.model.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          m.geometry.dispose();
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          mats.forEach((mm) => mm.dispose());
        }
      });
    }
    this.props.forEach((p) => this.scene.remove(p.obj));
    this.scene.remove(this.root);
  }
}
