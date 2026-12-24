import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { WorldFx } from './fx';
import { EnvironmentRig } from './environment';
import { CharacterRig } from './character';
import { CelestialAtriumFx } from './celestial';
import { LightArcCursor } from './cursor';
import { RoomInteractions, CHAIR_SPOTS, type ChairSpotInfo } from './room-interactions';
import { WorldUi, pureZh } from './ui';
import { createAudioEngine, type WorldAudio } from './audio';
import {
  SCENE_ORDER, getScene, sceneSignature, type SceneId,
  PORTFOLIO_ENTRIES, createUnlockState, unlockEntry, getEntryByContainer, regionEffectForNode,
  type PortfolioEntry,
  createRng, createPetState, tickPet, triggerPetEvent, handlePetMessage, PET_STATE_MAP, PET_MONOLOGUES_ZH,
  type PetRuntimeState, type PetAction, type PetPart,
  adaptFacsToMorphTargets, blinkCurveAt, auForFacsCode,
  findPath, groundHeightAt, isWalkable, type PointXYZ, type Layer,
} from './domain/index';

type Vec3Arr = [number, number, number];

interface SeatAnchor {
  kind: 'sit' | 'sleep';
  seatPos?: Vec3Arr;
  facing?: [number, number];
  headTarget?: Vec3Arr;
  footTarget?: Vec3Arr;
}

interface PoseSpec {
  clip: string;
  subclip?: string;
  overlay?: string;
  loop: 'repeat' | 'once';
  labelZh: string;
  durationMs: number;
  seatAnchor?: SeatAnchor | null;
  props?: { cup?: boolean; book?: boolean; pen?: boolean; snack?: boolean; blanket?: boolean };
}

interface CameraPreset {
  id: string;
  focus: Vec3Arr;
  zoom: number;
}

interface InteractionRecord {
  node: string;
  effectType: string;
  effectNameZh: string;
  sfx: string;
  t: number;
  unlockedId?: string;
}

const CAMERA_PRESETS: Record<string, CameraPreset> = {
  overview: { id: 'overview', focus: [0.3, 1.0, -0.6], zoom: 1.0 },
  bed: { id: 'bed', focus: [-2.2, 1.0, -0.8], zoom: 0.66 },
  desk: { id: 'desk', focus: [2.6, 1.15, -2.7], zoom: 0.62 },
  mezz: { id: 'mezz', focus: [1.2, 2.5, -2.9], zoom: 0.68 },
  terrace: { id: 'terrace', focus: [6.2, 1.0, 1.9], zoom: 0.68 },
};

const INTERACTIVE_NAMES = new Set<string>([
  'bed', 'nightstand_n', 'nightstand_s', 'nightstand_s_drawer', 'wardrobe', 'wardrobe_door_1', 'wardrobe_door_2', 'wardrobe_door_3', 'wardrobe_door_4',
  'mirror_floor', 'desk', 'desk_drawer_1', 'desk_drawer_2', 'desk_chair', 'desk_lamp', 'product_podium', 'wall_shelf_desk',
  'fireplace', 'read_chair', 'lamp_floor_read', 'table_side_read', 'star_lamp', 'rug_main', 'bookshelf_main',
  'frame_slot_01', 'frame_slot_02', 'frame_slot_03', 'frame_slot_04', 'frame_slot_05', 'frame_slot_06', 'frame_slot_07', 'frame_slot_08', 'portal_frame', 'brand_pedestal', 'plant_01', 'plant_02',
  'projector', 'projector_screen', 'mezz_bookshelf', 'mezz_cushion', 'mezz_lowtable', 'stair_zone', 'mezz_rail_s',
  'door_main', 'door_main_leaf', 'door_terrace', 'door_terrace_leaf_1', 'door_terrace_leaf_2',
  'arch_study', 'arch_garden', 'arch_workshop', 'terrace_table', 'tea_set', 'terrace_chair_1', 'terrace_chair_2',
  'water_basin', 'water_surface', 'wind_chime', 'amber_string_lights', 'terrace_canopy', 'terrace_garden_border',
  'winter_heater', 'winter_blanket_extra', 'summer_fan', 'spring_vase_flowers', 'autumn_leaf_branch', 'snow_globe',
  'curtain_sheer_1', 'curtain_sheer_2', 'window_curtain_wall', 'pendant_lamp_1', 'pendant_lamp_2', 'wall_sconce_bed_1', 'wall_sconce_bed_2', 'ceiling_cove',
]);
for (let i = 1; i <= 24; i += 1) INTERACTIVE_NAMES.add(`book_${String(i).padStart(2, '0')}`);
for (let i = 1; i <= 8; i += 1) INTERACTIVE_NAMES.add(`art_0${i}`);

const NODE_LABEL_ZH: Record<string, string> = {
  bed: '云朵软包床', nightstand_n: '北侧床头柜', nightstand_s: '南侧床头柜', nightstand_s_drawer: '床头柜抽屉',
  wardrobe: '四门胡桃衣柜', wardrobe_door_1: '衣柜门扇', wardrobe_door_2: '衣柜门扇', wardrobe_door_3: '衣柜门扇', wardrobe_door_4: '衣柜门扇',
  mirror_floor: '黄铜落地穿衣镜', desk: '弧形悬浮书桌', desk_drawer_1: '书桌抽屉', desk_drawer_2: '书桌抽屉', desk_chair: '书桌扶手椅',
  desk_lamp: '黄铜台灯', product_podium: '棱镜展示台', wall_shelf_desk: '拱顶壁龛层板', fireplace: '水雾仿真壁炉',
  read_chair: '炉火旁扶手椅', lamp_floor_read: '弧形落地灯', table_side_read: '花瓣边几', star_lamp: '星光灯',
  rug_main: '云朵厚织地毯', bookshelf_main: '胡桃木大书架', portal_frame: '棱镜星门光环', brand_pedestal: '星晶展台',
  plant_01: '窗边绿植', plant_02: '楼梯旁绿植', projector: '星图投影仪', projector_screen: '墙上星图幕', mezz_bookshelf: '半层低书柜',
  mezz_cushion: '半层软蒲团', mezz_lowtable: '半层小矮几', stair_zone: '十五级书廊楼梯', mezz_rail_s: '半层玻璃护栏',
  door_main: '南侧木门', door_main_leaf: '南侧木门扇', door_terrace: '露台玻璃推拉门', door_terrace_leaf_1: '玻璃推拉门叶', door_terrace_leaf_2: '玻璃推拉门叶',
  arch_study: '未来书房星门', arch_garden: '未来花房星门', arch_workshop: '未来工坊星门', terrace_table: '露台圆桌',
  tea_set: '云雾茶具', terrace_chair_1: '露台圆椅', terrace_chair_2: '露台圆椅', water_basin: '镜面水钵', water_surface: '水面涟漪',
  wind_chime: '玻璃风铃', amber_string_lights: '琥珀玻璃灯串', terrace_canopy: '露台拱肋顶棚', terrace_garden_border: '苔藓小花带',
  winter_heater: '陶瓷暖炉电器', winter_blanket_extra: '加厚针织毛毯', summer_fan: '复古小台扇', spring_vase_flowers: '春日樱花枝',
  autumn_leaf_branch: '秋日红枫枝', snow_globe: '水晶雪球', curtain_sheer_1: '波浪纱帘', curtain_sheer_2: '波浪纱帘',
  window_curtain_wall: '半圆弧形玻璃幕墙', pendant_lamp_1: '黄铜水滴吊灯', pendant_lamp_2: '黄铜水滴吊灯',
  wall_sconce_bed_1: '床头水晶壁灯', wall_sconce_bed_2: '床头水晶壁灯', ceiling_cove: '悬浮灯槽环',
};

const CN_NUMS = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十', '二十一', '二十二', '二十三', '二十四'];

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function easeInOut(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export class WorldEngine {
  private shell: HTMLElement;
  private stage: HTMLElement;
  private baseUrl: string;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private composer!: EffectComposer;
  private bloomPass!: UnrealBloomPass;
  private fx!: WorldFx;
  private env!: EnvironmentRig;
  private celestial: CelestialAtriumFx | null = null;
  private character!: CharacterRig;
  private cursor!: LightArcCursor;
  private roomActions!: RoomInteractions;
  private ui!: WorldUi;
  private audio: WorldAudio;
  private room: THREE.Group | null = null;
  private roomManifest: Record<string, unknown> = {};

  private raf = 0;
  private lastTime = performance.now();
  private elapsed = 0;
  private started = false;
  ready = false;

  private cameraOffset = new THREE.Vector3(6.9, 5.0, 11.2);
  private cameraBaseQuat = new THREE.Quaternion();
  private cameraFocus = new THREE.Vector3(0.3, 1.0, -0.4);
  private cameraFocusTarget = new THREE.Vector3(0.3, 1.0, -0.4);
  private cameraZoom = 1.0;
  private cameraZoomTarget = 1.0;
  private cameraPresetId = 'overview';

  private currentSceneId: SceneId = 'dawn';
  private petState: PetRuntimeState;
  private lastPetAction: PetAction | null = null;
  private rng: () => number = createRng(20261224);
  private petAccum = 0;
  private lastHandledEpoch = -1;

  private walkPath: Array<{ x: number; y: number; z: number }> = [];
  private onWalkArrive: (() => void) | null = null;
  private currentLayer: Layer = 'ground';
  private seatAnchor: SeatAnchor | null = null;
  private overridePose: (PoseSpec & { untilMs: number }) | null = null;
  private heldDirs = new Set<string>();
  private manualOverrideLabel = '';

  private unlockState: Record<string, boolean> = createUnlockState();
  private interactionLog: InteractionRecord[] = [];
  private clickCount = 0;
  private expressBoost: { until: number; au: Record<string, number> } | null = null;
  private lookBoostUntil = 0;
  private lookBoostPoint = new THREE.Vector3();
  private lastPropsWanted: { cup?: boolean; book?: boolean; pen?: boolean; snack?: boolean; blanket?: boolean } = {};

  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private interactiveRoots: THREE.Object3D[] = [];
  private artTextures = new Map<number, THREE.Texture>();
  private textureLoader = new THREE.TextureLoader();
  private hoveredInfo: { name: string; label: string; point: THREE.Vector3; radius: number } | null = null;
  private pointerDownPos: { x: number; y: number } | null = null;
  private draggingView = false;
  private dragLast = { x: 0, y: 0 };
  private lastHoverCheck = 0;
  private scopeRingsBuilt = false;

  private frameTimes: number[] = [];
  private fpsValue = 60;
  private rendererFailed = false;

  constructor(shell: HTMLElement) {
    this.shell = shell;
    this.stage = shell.querySelector('[data-world-stage]') as HTMLElement;
    this.baseUrl = shell.dataset.base || '/';
    if (!this.baseUrl.endsWith('/')) this.baseUrl += '/';
    this.petState = createPetState(20261224);
    if (!this.petState.monologue) this.petState.monologue = '薄雾吻醒云海，今天想先去哪一处看看呢。';
    this.audio = createAudioEngine({ baseUrl: this.baseUrl });
    try {
      const saved = localStorage.getItem('prism:world:unlocked-v1');
      if (saved) {
        const parsed = JSON.parse(saved) as Record<string, unknown>;
        for (const e of PORTFOLIO_ENTRIES) {
          if (parsed[e.id] === true) this.unlockState[e.id] = true;
        }
      }
    } catch {
      // storage unavailable — keep session state
    }
  }

  async init(): Promise<void> {
    const ui = new WorldUi(this.shell, {
      onScene: (id) => this.setScene(id),
      onSoundToggle: () => this.toggleSound(),
      onScopeToggle: (on) => {
        this.fx?.setScopeVisible(on);
        if (on && !this.scopeRingsBuilt) this.buildScopeRings();
      },
      onCameraPreset: (id) => this.setCameraPreset(id),
      onAction: (id) => this.runActionButton(id),
      onPetPat: () => this.clickCharacterPart('head'),
      onPetTalk: () => this.sayRandomMonologue(),
      onPetWish: () => this.doWish(),
      onKeysToggle: () => this.audio.playTrigger('panel-open', { volume: 0.6 }),
      onCluePulse: () => this.pulseClue(),
      onLockReset: () => this.resetLocks(),
      onUnlockViaKey: (id) => this.unlockById(id, true),
      onRevealReplay: () => this.replayCurrentReveal(),
      onRevealNext: () => {
        this.ui.closeReveal();
        this.pulseClue(true);
      },
      onRevealClose: () => this.audio.playTrigger('panel-close'),
      onMoveStart: (dir) => this.setMoveDir(dir, true),
      onMoveEnd: (dir) => this.setMoveDir(dir, false),
      onBubbleClick: () => this.sayRandomMonologue(),
    });
    this.ui = ui;
    ui.setScenesMeta(SCENE_ORDER.map((id) => getScene(id)), 'dawn');
    ui.updateUnlockProgress(PORTFOLIO_ENTRIES, this.unlockState);
    ui.setSoundState(this.audio.isMuted(), false);
    ui.setProgress(6, '正在初始化三维渲染管线');

    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', alpha: false });
    } catch {
      this.rendererFailed = true;
      ui.setProgress(100, '当前浏览器未开启硬件三维加速，请开启后刷新');
      return;
    }
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(this.stage.clientWidth || window.innerWidth, this.stage.clientHeight || window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.info.autoReset = false;
    const canvas = this.renderer.domElement;
    canvas.setAttribute('role', 'application');
    canvas.setAttribute('aria-label', '拾光棱室三维交互画布，点击地面行走，点击家具互动');
    canvas.tabIndex = 0;
    this.stage.appendChild(canvas);

    this.scene = new THREE.Scene();
    const defaultCam = this.readDefaultCamera();
    this.camera = new THREE.PerspectiveCamera(defaultCam.fov, window.innerWidth / window.innerHeight, 0.1, 220);
    this.camera.position.set(defaultCam.position[0], defaultCam.position[1], defaultCam.position[2]);
    const target = new THREE.Vector3(defaultCam.target[0], defaultCam.target[1], defaultCam.target[2]);
    this.camera.lookAt(target);
    this.cameraBaseQuat.copy(this.camera.quaternion);
    this.cameraOffset.copy(this.camera.position).sub(target);
    this.cameraFocus.copy(target);
    this.cameraFocusTarget.copy(target);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.12, 0.25, 1.15);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this.fx = new WorldFx(this.scene);
    this.env = new EnvironmentRig(this.scene, this.renderer);
    this.celestial = new CelestialAtriumFx(this.scene, this.cameraBaseQuat);
    this.env.applyScene(getScene('dawn'), undefined, true);
    this.character = new CharacterRig(this.scene);
    this.roomActions = new RoomInteractions(new THREE.Group());
    this.character.onEvent = (type) => {
      this.audio.playTrigger(type === 'footstep' ? 'footstep' : type, { volume: type === 'footstep' ? 0.55 : 0.7 });
    };

    this.cursor = new LightArcCursor(
      this.shell,
      this.shell.querySelector('[data-cursor-canvas]') as HTMLCanvasElement,
      this.shell.querySelector('[data-cursor-aura]') as HTMLElement,
      (x, y) => this.handleCursorSample(x, y),
    );

    ui.setProgress(20, '正在加载卧室与云端露台几何');
    const loader = new GLTFLoader();
    let roomLoaded = true;
    try {
      const gltf = await loader.loadAsync(`${this.baseUrl}world/models/room.glb`);
      this.room = gltf.scene as THREE.Group;
      this.scene.add(this.room);
    } catch {
      roomLoaded = false;
    }

    try {
      const mResp = await fetch(`${this.baseUrl}world/models/room-manifest.json`);
      if (mResp.ok) this.roomManifest = (await mResp.json()) as Record<string, unknown>;
    } catch {
      this.roomManifest = {};
    }

    // Apply verified manifest defaultCamera now that room-manifest.json has arrived (before first frame; quaternion then stays fixed forever)
    const manifestCam = this.readDefaultCamera();
    this.camera.fov = manifestCam.fov;
    this.camera.position.set(manifestCam.position[0], manifestCam.position[1], manifestCam.position[2]);
    const manifestTarget = new THREE.Vector3(manifestCam.target[0], manifestCam.target[1], manifestCam.target[2]);
    this.camera.lookAt(manifestTarget);
    this.camera.updateProjectionMatrix();
    this.cameraBaseQuat.copy(this.camera.quaternion);
    this.cameraOffset.copy(this.camera.position).sub(manifestTarget);
    this.cameraFocus.copy(manifestTarget);
    this.cameraFocusTarget.copy(manifestTarget);
    this.cameraZoom = 1;
    this.cameraZoomTarget = 1;

    if (this.room) {
      this.prepareRoomMeshes(this.room);
      this.roomActions = new RoomInteractions(this.room, this.roomManifest);
      const lightsMap = this.readManifestLights();
      this.env.bindRoom(this.room, lightsMap, this.roomManifest);
      this.env.applyScene(getScene(this.currentSceneId), undefined, true);
      this.buildExtraArchiveFrames();
      this.collectInteractiveRoots();
      this.applyInitialHiddenVisuals();
      this.rebuildUnlockedVisualsAfterLoad();
      ui.setProgress(56, '正在铺设灯光、水面与互动节点');
    } else {
      ui.setProgress(56, '房间模型未就绪，已生成基础地面供探索');
      this.buildFallbackFloor();
    }

    ui.setProgress(64, '正在唤醒拾星的骨骼与表情');
    try {
      await this.character.load(`${this.baseUrl}world/models/heroine.glb`);
    } catch {
      // Character fallback handled below
    }
    if (!this.character.loaded) {
      this.buildFallbackHeroine();
    } else {
      this.character.root.position.set(1.05, groundHeightAt(1.05, 0.85), 0.85);
      this.character.root.rotation.y = 0.58;
      this.petState.position = { x: 1.05, z: 0.85 };
      this.setupCharacterPropHomes();
      this.character.setFinishedHandler(() => {
        if (this.overridePose && this.overridePose.loop === 'once') {
          // Keep final pose briefly; tick loop handles duration
        }
      });
      // Pre-play idle immediately so she breathes from frame one
      this.character.play('Idle_Breath', { loop: 'repeat', fade: 0.2 });
    }

    ui.setProgress(88, '正在编织十二时序天象与声景');
    this.bindInputEvents(canvas);
    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.handleVisibility);

    this.audio.setScene(this.currentSceneId);
    this.audio.ready().then(() => {
      this.ui.setSoundState(this.audio.isMuted(), this.audioUnlocked);
    }).catch(() => {});

    this.ready = true;
    this.ui.setPetStatus('自在呼吸', this.currentNeedsArray(), '你终于推开云海的门了。要替我找找藏在房间里的星星吗？', performance.now());
    this.ui.showMonologue('你终于推开云海的门了。要替我找找藏在房间里的星星吗？', performance.now(), false, 7800);
    this.ui.finishLoading();
    this.started = true;
    this.lastTime = performance.now();
    this.raf = requestAnimationFrame(this.loop);
    this.exposeApi();
    void roomLoaded;
  }

  private readDefaultCamera(): { position: Vec3Arr; target: Vec3Arr; fov: number } {
    const dc = (this.roomManifest.defaultCamera || {}) as Record<string, unknown>;
    const pos = Array.isArray(dc.position) && dc.position.length === 3 ? (dc.position as number[]) : [7.2, 6.0, 10.8];
    const tar = Array.isArray(dc.target) && dc.target.length === 3 ? (dc.target as number[]) : [0.3, 1.0, -0.4];
    const fov = typeof dc.fov === 'number' ? dc.fov : 38;
    return { position: [pos[0], pos[1], pos[2]], target: [tar[0], tar[1], tar[2]], fov };
  }

  private readManifestLights(): Record<string, number[]> {
    const out: Record<string, number[]> = {};
    const lm = this.roomManifest.lights;
    if (lm && typeof lm === 'object') {
      const obj = lm as Record<string, unknown>;
      const groups = (obj.groups && typeof obj.groups === 'object' ? obj.groups : {}) as Record<string, string[]>;
      const aliases: Record<string, string[]> = {
        desk: ['desk', 'marker_light_desk'], read: ['read', 'floor', 'marker_light_read', 'marker_light_floor'],
        starLamp: ['starLamp', 'star_lamp', 'marker_light_starLamp', 'marker_light_star_lamp'],
        terrace: ['terrace', 'marker_light_terrace'], fireplace: ['fireplace', 'marker_light_fireplace'],
        bed: ['bed', 'bedUnder', 'marker_light_bed_under', 'marker_light_bed'],
        ceiling: ['ceiling', 'marker_light_ceiling'], mezz: ['mezz', 'cove', 'marker_light_mezz'],
      };
      Object.entries(aliases).forEach(([key, keys]) => {
        const groupList = Array.isArray(groups[key]) ? groups[key] : [];
        for (const k of [...groupList, ...keys]) {
          const v = obj[k];
          if (Array.isArray(v) && v.length === 3) {
            out[key] = [Number(v[0]), Number(v[1]), Number(v[2])];
            break;
          }
        }
      });
    }
    return out;
  }

  private prepareRoomMeshes(room: THREE.Object3D) {
    room.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.frustumCulled = true;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const n = mesh.name.toLowerCase();
      const isGlass = n.includes('glass') || n.includes('window') || mats.some((m) => (m as THREE.MeshStandardMaterial).transparent);
      let emissiveLike = false;
      mats.forEach((m) => {
        const sm = m as THREE.MeshStandardMaterial;
        if (sm.name && /Glow|Flame|LightStrip|Veil|Water|Beam|Crystal/i.test(sm.name)) emissiveLike = true;
        if ('envMapIntensity' in sm) sm.envMapIntensity = emissiveLike ? 1.2 : 0.85;
        if (sm.transparent) sm.depthWrite = false;
      });
      mesh.castShadow = !isGlass && !emissiveLike && !n.includes('rug') && !n.includes('art_');
      mesh.receiveShadow = !emissiveLike;
      if (n.startsWith('art_')) mesh.visible = false;
    });
  }

  private collectInteractiveRoots() {
    this.interactiveRoots = [];
    if (!this.room) return;
    const addByName = (name: string) => {
      const o = this.room?.getObjectByName(name);
      if (!o) return;
      // Skip if an ancestor already in interactiveRoots and this node isn't a more specific top-level group
      let p = o.parent;
      while (p && p !== this.room) {
        if (this.interactiveRoots.includes(p)) return;
        p = p.parent;
      }
      if (!this.interactiveRoots.includes(o)) this.interactiveRoots.push(o);
    };
    INTERACTIVE_NAMES.forEach((n) => addByName(n));
    this.buildScopeRings();
  }

  private buildScopeRings() {
    if (!this.room || this.scopeRingsBuilt) return;
    const items: Array<{ id: string; center: Vec3Arr; radius: number }> = [];
    for (const name of INTERACTIVE_NAMES) {
      if (name.startsWith('book_') || name.startsWith('wardrobe_door_') || name.startsWith('door_terrace_leaf')) continue;
      const o = this.room.getObjectByName(name);
      if (!o) continue;
      const box = new THREE.Box3().setFromObject(o);
      if (box.isEmpty()) continue;
      const c = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const r = Math.max(0.25, Math.min(1.3, Math.max(size.x, size.z) * 0.55));
      items.push({ id: name, center: [c.x, box.min.y < 0.2 ? 0.03 : c.y, c.z], radius: r });
    }
    this.fx.buildScopeRings(items);
    this.scopeRingsBuilt = true;
  }

  private buildExtraArchiveFrames() {
    if (!this.room || this.room.getObjectByName('frame_slot_05')) return;
    const boardMat = new THREE.MeshStandardMaterial({ color: '#6B4B3A', roughness: 0.62, metalness: 0.08 });
    const brassMat = new THREE.MeshStandardMaterial({ color: '#C8A46C', roughness: 0.32, metalness: 0.55 });
    const velvetMat = new THREE.MeshStandardMaterial({ color: '#2E2347', roughness: 0.85, metalness: 0.04 });
    const board = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.74, 0.035), boardMat);
    board.name = 'gallery_wall_board_05_08';
    board.position.set(-0.875, 1.05, -3.895);
    board.castShadow = true;
    board.receiveShadow = true;
    this.room.add(board);

    const spots: Array<[number, number, number]> = [
      [-2.5, 1.05, -3.85],
      [-1.5, 1.05, -3.85],
      [-0.25, 1.05, -3.85],
      [0.75, 1.05, -3.85],
    ];
    spots.forEach(([x, y, z], idx) => {
      const slotNum = idx + 5;
      const group = new THREE.Group();
      group.name = 'frame_slot_0' + slotNum;
      group.position.set(x, y, z);
      const w = 0.78;
      const h = 0.56;
      const bar = 0.048;
      const depth = 0.05;
      const mkBar = (bx: number, by: number, bw: number, bh: number) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, depth), brassMat);
        m.position.set(bx, by, 0);
        m.castShadow = true;
        m.receiveShadow = true;
        group.add(m);
      };
      mkBar(0, h * 0.5 - bar * 0.5, w, bar);
      mkBar(0, -h * 0.5 + bar * 0.5, w, bar);
      mkBar(-w * 0.5 + bar * 0.5, 0, bar, h - bar * 2);
      mkBar(w * 0.5 - bar * 0.5, 0, bar, h - bar * 2);
      const backing = new THREE.Mesh(new THREE.BoxGeometry(w - bar * 2, h - bar * 2, 0.01), velvetMat);
      backing.position.set(0, 0, -0.004);
      backing.receiveShadow = true;
      group.add(backing);
      const artMat = new THREE.MeshStandardMaterial({ color: '#3A2C56', roughness: 0.58, transparent: true, opacity: 1 });
      const art = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.44), artMat);
      art.name = 'art_0' + slotNum;
      art.position.set(0, 0, 0.014);
      art.visible = false;
      group.add(art);
      this.room!.add(group);
      group.updateMatrixWorld(true);
    });
  }

  private applyInitialHiddenVisuals() {
    const defaults = Array.isArray(this.roomManifest.defaultHiddenNodes) ? (this.roomManifest.defaultHiddenNodes as string[]) : [];
    const artNames = Array.from({ length: 8 }, (_, i) => 'art_0' + (i + 1));
    for (const name of [...defaults, ...artNames]) {
      const obj = this.room?.getObjectByName(name);
      if (obj) obj.visible = false;
    }
    for (let i = 1; i <= 8; i += 1) {
      const slot = this.room?.getObjectByName('frame_slot_0' + i);
      if (slot) slot.visible = true;
    }
    // Honor/work hidden nodes are never placed before unlock; containers remain visible furniture.
  }

  private rebuildUnlockedVisualsAfterLoad() {
    for (const e of PORTFOLIO_ENTRIES) {
      if (this.unlockState[e.id]) {
        this.spawnUnlockedRepresentation(e, false);
      }
    }
  }

  private buildFallbackFloor() {
    const mat = new THREE.MeshStandardMaterial({ color: '#D8C3AC', roughness: 0.7 });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(9, 0.12, 8), mat);
    floor.position.set(0, -0.06, 0);
    floor.receiveShadow = true;
    this.scene.add(floor);
    const back = new THREE.Mesh(new THREE.BoxGeometry(9, 4.8, 0.12), new THREE.MeshStandardMaterial({ color: '#EAE0D5', roughness: 0.9 }));
    back.position.set(0, 2.4, -4);
    back.receiveShadow = true;
    this.scene.add(back);
  }

  private buildFallbackHeroine() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.95, 8, 16), new THREE.MeshStandardMaterial({ color: '#C9B4F2', roughness: 0.5 }));
    body.position.y = 0.85;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 24, 18), new THREE.MeshStandardMaterial({ color: '#F7DCD2', roughness: 0.5 }));
    head.position.y = 1.5;
    g.add(body, head);
    this.scene.add(g);
  }

  private setupCharacterPropHomes() {
    const anchors = (this.roomManifest.anchors || {}) as Record<string, Record<string, unknown>>;
    // Hide static room cup mesh so the live pickup-able prop_cup replaces it cleanly without z-fighting
    const staticCup = this.room?.getObjectByName('water_cup_home');
    if (staticCup) staticCup.visible = false;

    const wc = anchors['anchor.water_cup'];
    const cupPos = Array.isArray(wc?.pos) && (wc?.pos as number[]).length === 3 ? (wc?.pos as number[]) : [2.7, 0.52, -0.9];
    // Cup Group origin is at cup vertical midpoint (real rim at +0.048m above origin, bottom at -0.048m): raycast table surface so bottom rests flush
    let cupSurfaceY = cupPos[1];
    if (this.room) {
      this.raycaster.set(new THREE.Vector3(cupPos[0], cupPos[1] + 0.35, cupPos[2]), new THREE.Vector3(0, -1, 0));
      this.raycaster.far = 0.8;
      const tableHits = this.raycaster.intersectObject(this.room, true).filter((h) => {
        let vis = true;
        let cur: THREE.Object3D | null = h.object;
        while (cur) { if (!cur.visible) { vis = false; break; } cur = cur.parent; }
        return vis;
      });
      if (tableHits.length) cupSurfaceY = tableHits[0].point.y;
    }
    this.character.setPropHome('prop_cup', [cupPos[0], cupSurfaceY + 0.048, cupPos[2]]);

    // Bring notebook sheet closer to chair edge of desk (ergonomic reach) once, then derive paper center & top height from actual mesh bbox
    const paperObj = this.room?.getObjectByName('paper_sheet');
    if (paperObj && !paperObj.userData.__movedNearer) {
      paperObj.position.x -= 0.18;
      paperObj.userData.__movedNearer = true;
      paperObj.updateMatrixWorld(true);
    }
    let paperCx = 3.82;
    let paperCz = -3.05;
    let paperTopY = 0.752;
    if (paperObj) {
      const pbox = new THREE.Box3().setFromObject(paperObj);
      const center = pbox.getCenter(new THREE.Vector3());
      paperCx = center.x;
      paperCz = center.z;
      paperTopY = pbox.max.y;
    }
    const deskA = (anchors['anchor.desk'] || {}) as Record<string, unknown>;
    void deskA;
    this.character.setPropHome('prop_pen', [paperCx + 0.16, paperTopY + 0.0048, paperCz], [0, 0, -0.70710678, 0.70710678]);
    this.character.setPropHome('prop_book', [paperCx, paperTopY + 0.012, paperCz]);
    this.character.setPaperSurfaceY(paperTopY);
  }

  private isPropHidden(node: THREE.Object3D): boolean {
    if (node === this.character.root || node === this.character.root.parent) return false;
    let p: THREE.Object3D | null = node;
    while (p && p !== this.scene) {
      if (!p.visible) return true;
      p = p.parent;
    }
    return false;
  }

  private findInteractiveChain(obj: THREE.Object3D | null): string[] {
    const chain: string[] = [];
    let cur = obj;
    while (cur && cur !== this.scene) {
      if (INTERACTIVE_NAMES.has(cur.name)) chain.push(cur.name);
      cur = cur.parent;
    }
    return chain;
  }

  private isCharacterObject(obj: THREE.Object3D): boolean {
    if (!this.character?.loaded) return false;
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (cur === this.character.root) return true;
      cur = cur.parent;
    }
    return false;
  }

  private raycastAtScreen(x: number, y: number) {
    this.pointerNdc.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const targets: THREE.Object3D[] = [...this.interactiveRoots];
    if (this.character?.loaded) targets.push(this.character.root);
    targets.push(...this.env.getIslandRoots());
    PORTFOLIO_ENTRIES.forEach((e) => {
      if (this.unlockState[e.id]) {
        const art = this.fx.getArtifact(e.id);
        if (art) targets.push(art);
      }
    });
    const hits = this.raycaster.intersectObjects(targets, true);
    for (const h of hits) {
      if (this.isPropHidden(h.object)) continue;
      return h;
    }
    return null;
  }

  private handleCursorSample(x: number, y: number) {
    if (!this.ready || this.rendererFailed) return;
    this.pointerNdc.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const planeHit = new THREE.Vector3();
    const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    if (this.raycaster.ray.intersectPlane(floorPlane, planeHit)) {
      this.env.setCursorWorldPoint(planeHit.add(new THREE.Vector3(0, 0.5, 0)));
    }
    this.character.lookTarget = null;
    if (!this.ui.isModalOpen() && performance.now() - this.lastHoverCheck > 55) {
      this.lastHoverCheck = performance.now();
      const overUi = this.elementAtIsUi(x, y);
      if (overUi) {
        this.hoveredInfo = null;
        this.fx.hideHoverRing();
        this.ui.setHoverTip(null);
        this.cursor.setHover(false);
      } else {
        this.updateHover(x, y);
      }
    }
  }

  private elementAtIsUi(x: number, y: number): boolean {
    const el = document.elementFromPoint(x, y);
    if (!el) return false;
    if (el === this.renderer.domElement || el === this.stage) return false;
    return true;
  }

  private updateHover(x: number, y: number) {
    const hit = this.raycastAtScreen(x, y);
    if (!hit) {
      this.hoveredInfo = null;
      this.fx.hideHoverRing();
      this.ui.setHoverTip(null);
      this.cursor.setHover(false);
      return;
    }
    if (hit.object.userData.portfolioId || this.hasPortfolioAncestor(hit.object)) {
      this.cursor.setHover(true);
      this.fx.hideHoverRing();
      this.ui.setHoverTip('已唤醒的秘境藏品 · 点击查看档案', x, y);
      return;
    }
    const chain = this.findInteractiveChain(hit.object);
    if (chain.length > 0) {
      const topName = chain[chain.length - 1];
      const specific = chain[0];
      const label = this.labelForNode(specific || topName);
      const nodeObj = this.room?.getObjectByName(specific);
      const box = nodeObj ? new THREE.Box3().setFromObject(nodeObj) : null;
      const center = box && !box.isEmpty() ? box.getCenter(new THREE.Vector3()) : hit.point.clone();
      const size = box && !box.isEmpty() ? box.getSize(new THREE.Vector3()) : new THREE.Vector3(0.5, 0.5, 0.5);
      const radius = Math.max(0.25, Math.min(1.4, Math.max(size.x, size.z) * 0.6));
      const ringPos = box && box.min.y > 0.2 ? center : new THREE.Vector3(center.x, 0.04, center.z);
      this.fx.showHoverRing(ringPos, radius);
      this.ui.setHoverTip(`${label} · 轻触有惊喜`, x, y);
      this.cursor.setHover(true);
      this.hoveredInfo = { name: specific, label, point: hit.point.clone(), radius };
    } else if (this.isCharacterObject(hit.object)) {
      this.fx.hideHoverRing();
      this.ui.setHoverTip('拾星 · 轻触与她互动，轻抚发顶有回应', x, y);
      this.cursor.setHover(true);
      this.hoveredInfo = null;
      this.character.lookTarget = hit.point.clone();
    } else {
      const island = hit.object.userData.interactiveGroup as THREE.Object3D | undefined;
      this.cursor.setHover(Boolean(island));
      this.ui.setHoverTip(island ? '远方漂浮晶岛 · 轻触唤星' : null, x, y);
      if (!island) this.fx.hideHoverRing();
    }
  }

  private hasPortfolioAncestor(obj: THREE.Object3D): boolean {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (cur.userData?.portfolioId) return true;
      cur = cur.parent;
    }
    return false;
  }

  private labelForNode(name: string): string {
    if (/^book_\d+$/.test(name)) {
      const n = parseInt(name.split('_')[1], 10);
      return `精装书 · 第${CN_NUMS[Math.max(0, Math.min(23, n - 1))]}册`;
    }
    if (/^art_0\d$/.test(name)) return '挂画壁龛 · 封印的画框';
    if (/^frame_slot_0\d$/.test(name)) return '画框壁龛 · 藏着灵感画面';
    return NODE_LABEL_ZH[name] || '室内陈设';
  }

  private bindInputEvents(canvas: HTMLCanvasElement) {
    canvas.addEventListener('pointerdown', (e) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
      this.dragLast = { x: e.clientX, y: e.clientY };
      this.draggingView = false;
      // First gesture unlocks Web Audio gracefully
      void this.unlockAudioOnce();
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.pointerDownPos) return;
      if (this.ui.isModalOpen()) return;
      const totalDist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      if (totalDist > 8) this.draggingView = true;
      if (this.draggingView) {
        // Translate focus in the fixed camera's screen plane — quaternion NEVER changes
        const dx = e.clientX - this.dragLast.x;
        const dy = e.clientY - this.dragLast.y;
        this.dragLast = { x: e.clientX, y: e.clientY };
        const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.cameraBaseQuat);
        const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.cameraBaseQuat);
        const scale = 0.0045 * this.cameraZoom;
        this.cameraFocusTarget.addScaledVector(right, -dx * scale).addScaledVector(up, dy * scale);
        this.clampFocusTarget();
      }
    });

    window.addEventListener('pointerup', (e) => {
      const down = this.pointerDownPos;
      this.pointerDownPos = null;
      const wasDrag = this.draggingView;
      this.draggingView = false;
      if (!down || wasDrag || this.ui.isModalOpen()) return;
      if (e.target !== canvas) return;
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 9) return;
      this.handleWorldClick(e.clientX, e.clientY);
    });

    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.cameraZoomTarget = Math.max(0.42, Math.min(1.28, this.cameraZoomTarget * (1 + Math.sign(e.deltaY) * 0.06)));
    }, { passive: false });

    window.addEventListener('keydown', (e) => {
      const tgt = e.target as HTMLElement | null;
      if (tgt && (tgt instanceof HTMLInputElement || tgt instanceof HTMLTextAreaElement || tgt instanceof HTMLButtonElement || tgt instanceof HTMLAnchorElement || tgt instanceof HTMLSelectElement || tgt.isContentEditable || Boolean(tgt.closest('button, a, select, [role="button"], [contenteditable="true"]')))) return;
      if (this.ui.isModalOpen()) return;
      const dirMap: Record<string, string> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right' };
      if (dirMap[e.code]) {
        e.preventDefault();
        this.setMoveDir(dirMap[e.code], true);
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) this.doSpaceInteract();
        return;
      }
      if (e.code === 'Enter' && !e.repeat) {
        if (this.hoveredInfo) this.interactWithNode(this.hoveredInfo.name, this.hoveredInfo.point.toArray() as Vec3Arr);
        else this.pulseClue(true);
        return;
      }
      const digitScenes: Record<string, SceneId> = {
        Digit1: 'dawn', Digit2: 'noon', Digit3: 'night', Digit4: 'rain', Digit5: 'spring', Digit6: 'summer',
        Digit7: 'autumn', Digit8: 'winter', Digit9: 'snow', Digit0: 'polar-day', Minus: 'polar-night', Equal: 'meteor',
        Numpad1: 'dawn', Numpad2: 'noon', Numpad3: 'night', Numpad4: 'rain', Numpad5: 'spring', Numpad6: 'summer',
        Numpad7: 'autumn', Numpad8: 'winter', Numpad9: 'snow', Numpad0: 'polar-day',
      };
      const sid = digitScenes[e.code];
      if (sid && !e.repeat) this.setScene(sid);
    });

    window.addEventListener('keyup', (e) => {
      const dirMap: Record<string, string> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right' };
      if (dirMap[e.code]) this.setMoveDir(dirMap[e.code], false);
    });

    window.addEventListener('blur', () => {
      this.heldDirs.clear();
    });
  }

  private audioUnlocked = false;
  private async unlockAudioOnce() {
    try {
      await this.audio.ready();
      await this.audio.unlock();
      this.audioUnlocked = true;
      this.audio.setScene(this.currentSceneId);
      this.ui.setSoundState(this.audio.isMuted(), true);
    } catch {
      // Graceful fallback without audio
    }
  }

  private soundToggleBusy = false;

  private toggleSound() {
    if (this.soundToggleBusy) return;
    this.soundToggleBusy = true;
    const wasUnlocked = this.audioUnlocked;
    const prevMuted = this.audio.isMuted();
    void this.unlockAudioOnce().then(() => {
      // First click on "开启声音" must turn sound ON (never immediately mute); later clicks toggle mute cleanly.
      const muted = wasUnlocked ? !prevMuted : false;
      this.audio.setMuted(muted);
      this.ui.setSoundState(muted, true);
      this.ui.showToast(muted ? '声音已经轻轻收起' : '环境声与互动声已经开启');
    }).finally(() => {
      this.soundToggleBusy = false;
    });
  }

  private clampFocusTarget() {
    const base = CAMERA_PRESETS[this.cameraPresetId]?.focus || CAMERA_PRESETS.overview.focus;
    const dx = this.cameraFocusTarget.x - base[0];
    const dz = this.cameraFocusTarget.z - base[2];
    const r = Math.hypot(dx, dz);
    if (r > 3.8) {
      this.cameraFocusTarget.x = base[0] + (dx / r) * 3.8;
      this.cameraFocusTarget.z = base[2] + (dz / r) * 3.8;
    }
    this.cameraFocusTarget.y = Math.max(0.4, Math.min(3.4, this.cameraFocusTarget.y));
  }

  private handleResize = () => {
    if (!this.renderer || !this.camera) return;
    const w = this.stage.clientWidth || window.innerWidth;
    const h = this.stage.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.fx.setPixelRatio(this.renderer.getPixelRatio());
  };

  private handleVisibility = () => {
    if (document.hidden) this.audio.suspend();
    else this.audio.resume();
  };

  setCameraPreset(id: string) {
    const p = CAMERA_PRESETS[id] || CAMERA_PRESETS.overview;
    this.cameraPresetId = p.id;
    this.cameraFocusTarget.set(p.focus[0], p.focus[1], p.focus[2]);
    this.cameraZoomTarget = p.zoom;
    this.ui.setCameraPresetActive(p.id);
    this.audio.playTrigger('particle-bloom', { volume: 0.45 });
  }

  setScene(id: SceneId, bypassWeatherChain = false) {
    if (!SCENE_ORDER.includes(id)) return false;
    this.currentSceneId = id;
    const def = getScene(id);
    this.shell.dataset.scene = id;
    this.env.applyScene(def, undefined, false);
    this.ui.setScenesMeta(SCENE_ORDER.map((s) => getScene(s)), id);
    this.ui.playSceneTransition(def);
    this.audio.setScene(id);
    this.audio.playTrigger('weather-change', { volume: 0.7 });
    if (id === 'meteor') this.env.burstMeteors(14);

    if (!bypassWeatherChain) {
      const res = triggerPetEvent(this.petState, { type: 'weather', scene: id, priority: 72 }, performance.now(), this.rng);
      this.petState = res.state;
      this.lastPetAction = res.action;
      if (res.action.monologue) this.ui.showMonologue(res.action.monologue, performance.now(), false);
      if (res.action.soundEvent) this.audio.playTrigger(res.action.soundEvent, { volume: 0.7 });
      // Weather-specific expressive overlay
      const lookDir: Record<string, [number, number, number]> = {
        rain: [4.6, 1.6, 2.5], snow: [4.6, 1.6, 2.5], meteor: [1.0, 6.5, -6.0], 'polar-night': [4.6, 4.2, 1.8], dawn: [5.0, 2.4, 3.0], night: [1.0, 4.5, -4.0],
      };
      const lp = lookDir[id];
      if (lp) {
        this.lookBoostPoint.set(lp[0], lp[1], lp[2]);
        this.lookBoostUntil = performance.now() + 5200;
      }
    }
    this.ui.showToast(`时序已切换 · ${def.nameZh} · ${def.fx.transitionNameZh}`, 2400);
    return true;
  }

  private setMoveDir(dir: string, down: boolean) {
    if (down) {
      this.heldDirs.add(dir);
      this.walkPath = [];
      this.onWalkArrive = null;
      this.seatAnchor = null;
      this.overridePose = null;
    } else {
      this.heldDirs.delete(dir);
    }
  }

  private manualDirectionVector(): THREE.Vector3 | null {
    if (this.heldDirs.size === 0) return null;
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.cameraBaseQuat);
    right.y = 0;
    right.normalize();
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.cameraBaseQuat);
    fwd.y = 0;
    fwd.normalize();
    const v = new THREE.Vector3();
    if (this.heldDirs.has('up')) v.add(fwd);
    if (this.heldDirs.has('down')) v.sub(fwd);
    if (this.heldDirs.has('right')) v.add(right);
    if (this.heldDirs.has('left')) v.sub(right);
    return v.lengthSq() > 1e-6 ? v.normalize() : null;
  }

  private handleWorldClick(x: number, y: number) {
    if (!this.ready || this.rendererFailed) return;
    this.clickCount += 1;
    this.cursor.pulse(x, y);
    const hit = this.raycastAtScreen(x, y);

    if (hit) {
      // Click on unlocked 3D artifact → reopen its panel
      let cur: THREE.Object3D | null = hit.object;
      let portfolioId: string | null = null;
      while (cur) {
        if (typeof cur.userData?.portfolioId === 'string') {
          portfolioId = cur.userData.portfolioId as string;
          break;
        }
        cur = cur.parent;
      }
      if (portfolioId) {
        const entry = PORTFOLIO_ENTRIES.find((e) => e.id === portfolioId);
        if (entry) {
          this.fx.spawn(entry.effectType, entry.anchorPos, entry.accentHex, 0.7);
          this.audio.playTrigger(entry.sfxTrigger);
          this.openEntryPanel(entry, entry.effectNameZh, 1);
          return;
        }
      }

      const chain = this.findInteractiveChain(hit.object);
      if (chain.length > 0) {
        this.interactWithNode(chain[0], hit.point.toArray() as Vec3Arr, chain);
        return;
      }

      if (this.isCharacterObject(hit.object)) {
        const part = this.classifyBodyPart(hit.point);
        this.clickCharacterPart(part, hit.point.toArray() as Vec3Arr);
        return;
      }

      const islandGroup = hit.object.userData.interactiveGroup as THREE.Object3D | undefined;
      if (islandGroup) {
        this.fx.spawn('particle-swarm', hit.point.toArray() as Vec3Arr, '#D9C2FF', 0.9);
        this.fx.burstStars(hit.point.toArray() as Vec3Arr, '#FFE3A8', 40);
        this.audio.playTrigger('wind-chime');
        this.ui.showToast('远方的漂浮晶岛回应了一束星辉');
        this.ui.showMonologue('看见远处那座发光的小岛了吗？以后也想带你去那里看看。');
        return;
      }
    }

    // Empty click → try floor walk; else sky/star interaction
    this.pointerNdc.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const planeY = this.currentLayer === 'mezz' ? 2.55 : 0;
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -planeY);
    const pt = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(plane, pt)) {
      if (isWalkable(pt.x, pt.z, { layer: this.currentLayer, radius: 0.2, doorsOpen: this.roomActions.isDoorTerraceOpen })) {
        this.walkCharacterTo(pt.x, pt.z, this.currentLayer);
        return;
      }
    }
    // Sky / window sky click → meteor or starburst & wish
    const skyPt = this.raycaster.ray.at(16, new THREE.Vector3());
    this.fx.spawn(this.currentSceneId === 'meteor' ? 'meteor-fall' : 'droplet-bloom', [skyPt.x * 0.45, 3.6, skyPt.z * 0.45], '#FFE3A8', 0.8);
    if (this.currentSceneId === 'meteor' || this.currentSceneId === 'night' || this.currentSceneId === 'polar-night') {
      this.env.burstMeteors(4);
      this.audio.playTrigger('meteor-wish');
      this.doWish(false);
    } else {
      this.audio.playTrigger('particle-bloom');
      this.ui.showToast('指尖掠过空气，散开一圈星尘涟漪');
    }
  }

  private classifyBodyPart(point: THREE.Vector3): PetPart {
    const rootP = this.character.root.position;
    const localY = point.y - rootP.y;
    const head = this.character.getBoneWorld('head');
    if (head && point.distanceTo(head) < 0.14) {
      return point.y > head.y + 0.02 ? 'head' : 'face';
    }
    const handR = this.character.getBoneWorld('hand_R');
    const handL = this.character.getBoneWorld('hand_L');
    if ((handR && point.distanceTo(handR) < 0.12) || (handL && point.distanceTo(handL) < 0.12)) return 'hand';
    if (localY < 0.32) return 'foot';
    if (localY < 0.96) return 'skirt';
    return 'body';
  }

  clickCharacterPart(part: PetPart, pointArr?: Vec3Arr) {
    const now = performance.now();
    const res = triggerPetEvent(this.petState, { type: 'tap', part, priority: part === 'skirt' ? 82 : 78, point: pointArr }, now, this.rng);
    this.petState = res.state;
    this.lastPetAction = res.action;
    this.walkPath = [];
    this.onWalkArrive = null;
    this.seatAnchor = null;
    this.character.setInnerModelYaw(0);

    const clip = res.action.clip || 'React_Touch';
    const durMs = part === 'head' ? 2600 : 2400;
    this.overridePose = {
      clip,
      subclip: res.action.subclip,
      loop: 'once',
      labelZh: res.action.monologue ? partLabelZh(part) : '与你互动',
      durationMs: durMs,
      untilMs: now + durMs,
      seatAnchor: null,
      props: res.action.props,
    };
    const p: Vec3Arr = pointArr || (() => {
      const w = this.character.getEyeWorld();
      return [w.x, w.y - 0.25, w.z];
    })();
    const color = part === 'head' ? '#FFB8D9' : part === 'skirt' ? '#B49CFF' : '#8CE0D8';
    this.fx.spawn(part === 'skirt' ? 'vortex-swirl' : part === 'hand' ? 'particle-swarm' : 'petal-storm', p, color, 0.55);
    this.fx.burstStars(p, '#FFE2B8', 30, 1.1);
    const sEv = res.action.soundEvent || 'star-core';
    this.audio.playTrigger(sEv);
    const msg = res.action.monologue || this.pickFromPartTexts(part);
    this.ui.showMonologue(msg, now, false);
    this.ui.setPetStatus(partLabelZh(part), this.currentNeedsArray(), msg, now);
    if (part === 'head' || part === 'hair' || part === 'face') {
      this.expressBoost = { until: now + 2800, au: { AU12: 0.55, AU6: 0.35, Blush: 0.65 } };
    }
    this.lookBoostPoint.copy(this.camera.position);
    this.lookBoostUntil = now + 2200;
  }

  private pickFromPartTexts(part: PetPart): string {
    const list = PET_MONOLOGUES_ZH;
    const idx = (Math.floor(this.rng() * list.length) + part.length * 7) % Math.max(1, list.length);
    return list[idx] || '星光落在肩上啦。';
  }

  private sayRandomMonologue() {
    const idx = Math.floor(this.rng() * PET_MONOLOGUES_ZH.length);
    const text = pureZh(PET_MONOLOGUES_ZH[idx] || '今晚的云也睡得安稳。', '今晚的云也睡得安稳。');
    this.ui.showMonologue(text, performance.now(), false);
    this.audio.playTrigger('panel-open', { volume: 0.35 });
    this.expressBoost = { until: performance.now() + 1800, au: { AU12: 0.3 } };
  }

  private doSpaceInteract() {
    const p = this.character.root.position;
    this.fx.spawn('particle-swarm', [p.x, p.y + 1.0, p.z], '#F3B4D9', 0.85);
    this.fx.burstStars([p.x, p.y + 1.2, p.z], '#FFE3A8', 45, 1.5);
    this.audio.playTrigger('star-core');
    this.doPetCommandByClip('React_Touch', 2.2);
    this.ui.showMonologue('在呢在呢——星光已经接住你的呼唤啦。');
  }

  private doWish(switchSceneToMeteor = true) {
    if (switchSceneToMeteor && this.currentSceneId !== 'meteor') {
      this.setScene('meteor');
    }
    this.env.burstMeteors(18);
    this.celestial?.burstWish();
    this.fx.spawn('meteor-fall', [1.05, 2.3, -0.2], '#FFE3A8', 1.1);
    this.audio.playTrigger('meteor-wish');
    const wishHome: [number, number] = [0.95, 0.55];
    const fxDirX = this.cameraOffset.x;
    const fxDirZ = this.cameraOffset.z;
    this.startStationPose(
      {
        clip: 'Wish_Gesture',
        loop: 'once',
        labelZh: '合十许愿',
        durationMs: 6400,
        seatAnchor: null,
      },
      {
        approach: wishHome,
        layer: 'ground',
        faceTarget: [wishHome[0] + fxDirX * 0.4, wishHome[1] + fxDirZ * 0.4],
      },
    );
    this.ui.showMonologue('愿每一颗流星都替我记得——你是认真来找过我的人。');
    this.expressBoost = { until: performance.now() + 2500, au: { AU43: 0.82, AU12: 0.38 } };
  }

  private doPetCommandByClip(clip: string, durSec: number): PetAction | null {
    // Find matching state id by clip to keep FSM and status label consistent
    const entry = Object.values(PET_STATE_MAP).find((s) => s.clip === clip);
    const now = performance.now();
    void durSec;
    if (entry) {
      const res = handlePetMessage(this.petState, { msg: 21200, data: { targetType: 'state', id: entry.id, priority: 95 } }, { nowMs: now, rng: this.rng, scene: this.currentSceneId });
      this.petState = res.state;
      if (res.action) {
        this.lastPetAction = { ...res.action, clip: clip as PetAction['clip'] };
        return this.lastPetAction;
      }
    }
    const stateIdFallback = entry?.id || 'IdleBreath';
    const res = triggerPetEvent(this.petState, { type: 'command', stateId: stateIdFallback, priority: 95 }, now, this.rng);
    this.petState = res.state;
    this.lastPetAction = { ...res.action, clip: clip as PetAction['clip'] };
    return this.lastPetAction;
  }

  runActionButton(actionId: string) {
    this.unlockAudioOnce();
    this.audio.playTrigger('panel-open', { volume: 0.45 });
    const labelMap: Record<string, string> = {
      walk: '自由漫步', sit: '坐下小憩', read: '静心阅读', sleep: '上床睡觉', drink: '喝水润喉', click: '轻触回应',
      arrange: '整理书架', tiptoe: '踮脚张望', write: '伏案写字', eat: '品尝点心', daydream: '托腮走神', wish: '流星许愿',
    };
    if (actionId === 'wish') {
      this.doWish(true);
      return;
    }
    if (actionId === 'walk') {
      // Pick a pleasant reachable station different from current position
      const pick = Math.floor(this.rng() * 6);
      const stations: Array<[number, number, Layer]> = [[0.9, 3.0, 'ground'], [1.62, -2.42, 'ground'], [-2.0, -1.2, 'ground'], [3.8, 1.6, 'ground'], [6.6, 0.9, 'ground'], [0.0, 0.6, 'ground']];
      const target = stations[pick % stations.length];
      if (target[2] === 'ground' && !this.roomActions.isDoorTerraceOpen && target[0] > 4.5) {
        this.roomActions.toggleTerraceDoor();
      }
      this.walkCharacterTo(target[0], target[1], target[2], labelMap.walk);
      return;
    }

    switch (actionId) {
      case 'sit':
        this.commandChair(0, 'sit');
        break;
      case 'read':
        this.commandChair(1, 'read');
        break;
      case 'sleep': {
        this.doPetCommandByClip('Sleep_Bed', 18);
        this.startStationPose(
          { clip: 'Sleep_Bed', subclip: 'Sleep_Loop', loop: 'repeat', labelZh: '枕星入眠', durationMs: 18000 },
          {
            approach: [-1.82, -1.2], layer: 'ground',
            sleep: { headTarget: [-4.02, 0.63, -1.2], footTarget: [-2.58, 0.58, -1.2] },
          },
        );
        break;
      }
      case 'drink':
        this.doPetCommandByClip('Act_Drink', 4.5);
        this.startStationPose(
          { clip: 'Act_Drink', loop: 'once', labelZh: '捧杯喝水', durationMs: 5800, props: { cup: true } },
          { approach: [0.95, 0.55], layer: 'ground', faceTarget: [1.35, 2.8] },
        );
        break;
      case 'click':
        this.doPetCommandByClip('Reach_Use', 3.5);
        this.startStationPose(
          { clip: 'Reach_Use', loop: 'once', labelZh: '伸手轻触', durationMs: 4000 },
          { approach: [0.95, 0.55], layer: 'ground', faceTarget: [1.35, 2.8] },
        );
        break;
      case 'arrange':
        this.doPetCommandByClip('Arrange_Books', 6.5);
        this.startStationPose(
          { clip: 'Arrange_Books', loop: 'repeat', labelZh: '整理书架', durationMs: 9600, props: { book: true } },
          { approach: [0.9, 3.05], layer: 'ground', faceTarget: [0.9, 3.8] },
        );
        break;
      case 'tiptoe':
        this.doPetCommandByClip('Idle_Tiptoe', 3.6);
        this.startStationPose(
          { clip: 'Idle_Tiptoe', loop: 'repeat', labelZh: '踮脚张望', durationMs: 4800 },
          { approach: [0.95, 0.55], layer: 'ground', faceTarget: [1.35, 2.8] },
        );
        break;
      case 'write':
        this.doPetCommandByClip('Write_Note', 8);
        this.startStationPose(
          { clip: 'Write_Note', loop: 'repeat', labelZh: '伏案写字', durationMs: 12000, props: { pen: true } },
          { approach: [2.55, -3.12], layer: 'ground', seat: { seatPos: [3.426, 0.44, -3.24], facing: [1, 0] } },
        );
        break;
      case 'eat':
        this.doPetCommandByClip('Eat_Snack', 6.5);
        this.startStationPose(
          { clip: 'Eat_Snack', loop: 'once', labelZh: '品尝点心', durationMs: 7000, props: { snack: true } },
          { approach: [2.3, -0.6], layer: 'ground', faceTarget: [2.62, -0.98] },
        );
        break;
      case 'daydream':
        this.doPetCommandByClip('Idle_Daydream', 6);
        this.startStationPose(
          { clip: 'Idle_Daydream', loop: 'repeat', labelZh: '走神发呆', durationMs: 9800 },
          { approach: [1.85, -0.58], layer: 'ground', faceTarget: [1.85, -1.25] },
        );
        break;
      default:
        this.doSpaceInteract();
    }
  }

  private commandChair(index: number, mode: 'sit' | 'read') {
    const c: ChairSpotInfo = CHAIR_SPOTS[Math.max(0, Math.min(CHAIR_SPOTS.length - 1, index))];
    if (c.layer === 'ground' && c.seatPos[0] > 4.5 && !this.roomActions.isDoorTerraceOpen) {
      this.roomActions.toggleTerraceDoor();
    }
    const clip = mode === 'read' ? 'Read_Book' : 'Sit_Base';
    const subclip = mode === 'read' ? undefined : 'Sit_Idle';
    this.doPetCommandByClip(clip, 14);
    this.startStationPose(
      {
        clip, subclip, loop: 'repeat',
        labelZh: mode === 'read' ? '坐下阅读' : '坐下小憩',
        durationMs: mode === 'read' ? 16000 : 14000,
        props: mode === 'read' ? { book: true } : {},
      },
      { approach: c.approach, layer: c.layer, seat: { seatPos: c.seatPos, facing: c.facing }, faceTarget: [c.seatPos[0] + c.facing[0], c.seatPos[2] + c.facing[1]] },
    );
  }

  private startStationPose(
    spec: PoseSpec,
    station?: { approach: [number, number]; layer: Layer; seat?: { seatPos: Vec3Arr; facing: [number, number] }; sleep?: { headTarget: Vec3Arr; footTarget: Vec3Arr }; faceTarget?: [number, number] },
  ) {
    this.walkPath = [];
    this.onWalkArrive = null;
    this.seatAnchor = null;
    this.character.setInnerModelYaw(0);

    const applySeat = () => {
      if (station?.seat) {
        this.seatAnchor = { kind: 'sit', seatPos: station.seat.seatPos, facing: station.seat.facing };
      } else if (station?.sleep) {
        this.seatAnchor = { kind: 'sleep', headTarget: station.sleep.headTarget, footTarget: station.sleep.footTarget };
      } else {
        this.seatAnchor = null;
      }
      this.currentLayer = station?.layer || this.currentLayer;
    };

    const beginPose = () => {
      applySeat();
      this.character.lookTarget = null;
      this.overridePose = { ...spec, untilMs: performance.now() + spec.durationMs };
      this.character.play(spec.clip, { subclip: spec.subclip, loop: spec.loop, fade: 0.38, overlay: spec.overlay });
      this.ui.setPetStatus(spec.labelZh, this.currentNeedsArray(), undefined, performance.now());
      if (station?.faceTarget && !this.seatAnchor) {
        const dx = station.faceTarget[0] - this.character.root.position.x;
        const dz = station.faceTarget[1] - this.character.root.position.z;
        this.character.root.rotation.y = Math.atan2(dx, dz);
      }
    };

    if (!station) {
      beginPose();
      return;
    }

    const pos = this.character.root.position;
    const dist = Math.hypot(pos.x - station.approach[0], pos.z - station.approach[1]);
    const layerDiff = (pos.y > 1.4 ? 'mezz' : 'ground') !== station.layer;
    if (dist > 0.48 || layerDiff) {
      // Set provisional override label during approach
      this.overridePose = { ...spec, labelZh: `前往${spec.labelZh}`, untilMs: performance.now() + spec.durationMs + 12000 };
      this.walkTo(station.approach[0], station.approach[1], station.layer, beginPose);
    } else {
      beginPose();
    }
  }

  walkCharacterTo(x: number, z: number, layer: Layer, labelZh = '走向目标') {
    this.overridePose = null;
    this.seatAnchor = null;
    this.character.setInnerModelYaw(0);
    this.manualOverrideLabel = labelZh;
    this.walkTo(x, z, layer, () => {
      this.manualOverrideLabel = '';
      this.overridePose = {
        clip: 'Idle_Breath', loop: 'repeat', labelZh: '驻足呼吸',
        durationMs: 4200, untilMs: performance.now() + 4200, seatAnchor: null,
      };
    });
  }

  private walkTo(x: number, z: number, layer: Layer, onArrive: () => void) {
    this.seatAnchor = null;
    this.character.setInnerModelYaw(0);
    const pos = this.character.root.position;
    const fromLayer: Layer = pos.y > 1.4 ? 'mezz' : this.currentLayer;
    const doorsOpen = this.roomActions.isDoorTerraceOpen;
    const path = findPath(
      { x: pos.x, z: pos.z, layer: fromLayer },
      { x, z, layer },
      { startLayer: fromLayer, endLayer: layer, doorsOpen },
    );
    this.currentLayer = layer;
    if (!path || path.length === 0) {
      // Try with door opened automatically (magical convenience: door opens for her)
      if (!doorsOpen) {
        this.roomActions.toggleTerraceDoor();
        this.audio.playTrigger('door-open');
        const retry = findPath({ x: pos.x, z: pos.z, layer: fromLayer }, { x, z, layer }, { startLayer: fromLayer, endLayer: layer, doorsOpen: true });
        if (retry && retry.length) {
          this.walkPath = retry.map((p) => ({ x: p.x, y: p.y, z: p.z }));
          this.onWalkArrive = onArrive;
          this.fx.showPath(this.walkPath);
          return;
        }
      }
      // Fallback in-place arrival callback (never strand action)
      onArrive();
      return;
    }
    this.walkPath = path.map((p: PointXYZ) => ({ x: p.x, y: p.y, z: p.z }));
    this.onWalkArrive = onArrive;
    this.fx.showPath(this.walkPath);
  }

  private followWalkPath(dt: number): boolean {
    if (!this.walkPath.length) return false;
    const root = this.character.root;
    const speed = 0.9;
    const wp = this.walkPath[0];
    const dx = wp.x - root.position.x;
    const dz = wp.z - root.position.z;
    const dist = Math.hypot(dx, dz);
    const step = Math.min(dist, speed * dt);
    if (dist > 1e-4) {
      const nx = root.position.x + (dx / dist) * step;
      const nz = root.position.z + (dz / dist) * step;
      root.position.x = nx;
      root.position.z = nz;
      const targetYaw = Math.atan2(dx, dz);
      root.rotation.y += wrapAngle(targetYaw - root.rotation.y) * Math.min(1, dt * 11);
    }
    // Smooth vertical toward waypoint height & ground surface
    const groundY = groundHeightAt(root.position.x, root.position.z, root.position.y);
    const targetY = Math.max(groundY, wp.y);
    root.position.y += (targetY - root.position.y) * Math.min(1, dt * 14);
    if (dist < 0.13) {
      this.walkPath.shift();
      if (this.walkPath.length === 0) {
        root.position.y = groundHeightAt(root.position.x, root.position.z, root.position.y);
        this.fx.clearPath();
        this.character.play('Idle_Breath', { loop: 'repeat', fade: 0.35 });
        const cb = this.onWalkArrive;
        this.onWalkArrive = null;
        cb?.();
      }
    }
    return true;
  }

  private moveManual(dt: number, dir: THREE.Vector3): boolean {
    const root = this.character.root;
    const speed = 0.9;
    const nx = root.position.x + dir.x * speed * dt;
    const nz = root.position.z + dir.z * speed * dt;
    const layer = root.position.y > 1.4 ? 'mezz' : this.currentLayer;
    const doorsOpen = this.roomActions.isDoorTerraceOpen;
    const canFull = isWalkable(nx, nz, { layer, radius: 0.2, doorsOpen });
    const canX = isWalkable(nx, root.position.z, { layer, radius: 0.2, doorsOpen });
    const canZ = isWalkable(root.position.x, nz, { layer, radius: 0.2, doorsOpen });
    if (canFull) {
      root.position.x = nx; root.position.z = nz;
    } else if (canX) {
      root.position.x = nx;
    } else if (canZ) {
      root.position.z = nz;
    }
    root.position.y += (groundHeightAt(root.position.x, root.position.z, root.position.y) - root.position.y) * Math.min(1, dt * 12);
    const targetYaw = Math.atan2(dir.x, dir.z);
    root.rotation.y += wrapAngle(targetYaw - root.rotation.y) * Math.min(1, dt * 12);
    return true;
  }

  private alignAndPinToSeat(dt: number) {
    const anchor = this.seatAnchor;
    if (!anchor || !this.character.loaded) return;
    const root = this.character.root;
    const damp = 1 - Math.exp(-dt * 6.5);
    if (anchor.kind === 'sit' && anchor.seatPos && anchor.facing) {
      const hips = this.character.getBoneWorld('hips');
      if (!hips) return;
      // Compute current body forward from hips->foot or model facing
      const foot = this.character.getBoneWorld('foot_L') || this.character.getBoneWorld('foot_R');
      const targetYaw = Math.atan2(anchor.facing[0], anchor.facing[1]);
      let nextYaw = targetYaw;
      if (foot) {
        const fx = foot.x - hips.x;
        const fz = foot.z - hips.z;
        if (Math.hypot(fx, fz) > 0.12) {
          // Local vector relative to current root yaw
          const localAngle = Math.atan2(fx, fz) - root.rotation.y;
          nextYaw = wrapAngle(targetYaw - localAngle);
          // Wrap to nearest equivalent angle relative to current root rotation
          nextYaw = root.rotation.y + wrapAngle(nextYaw - root.rotation.y);
        }
      }
      root.rotation.y += wrapAngle(nextYaw - root.rotation.y) * damp;
      const hipOffset = hips.clone().sub(root.position);
      const targetHip = new THREE.Vector3(anchor.seatPos[0], anchor.seatPos[1] + 0.075, anchor.seatPos[2]);
      const desiredRoot = targetHip.sub(hipOffset);
      root.position.lerp(desiredRoot, damp);
      const groundY = groundHeightAt(root.position.x, root.position.z, root.position.y);
      const footR = this.character.getBoneWorld('foot_R');
      const minFootY = Math.min(foot?.y ?? 999, footR?.y ?? 999);
      if (minFootY < groundY + 0.055) {
        root.position.y += (groundY + 0.055 - minFootY) * damp;
      }
    } else if (anchor.kind === 'sleep' && anchor.headTarget && anchor.footTarget) {
      const head = this.character.getBoneWorld('head');
      const foot = this.character.getBoneWorld('foot_L') || this.character.getBoneWorld('foot_R') || hipsFallback(this.character);
      if (!head || !foot) return;
      const curDx = head.x - foot.x;
      const curDz = head.z - foot.z;
      const tarDx = anchor.headTarget[0] - anchor.footTarget[0];
      const tarDz = anchor.headTarget[2] - anchor.footTarget[2];
      if (Math.hypot(curDx, curDz) > 0.25) {
        const targetYaw = root.rotation.y + wrapAngle(Math.atan2(tarDx, tarDz) - Math.atan2(curDx, curDz));
        root.rotation.y += wrapAngle(targetYaw - root.rotation.y) * Math.min(1, dt * 5);
      }
      const hOff = head.clone().sub(root.position);
      const fOff = foot.clone().sub(root.position);
      const rootX = anchor.headTarget[0] - hOff.x;
      const rootZ = anchor.headTarget[2] - hOff.z;
      const yFromHead = anchor.headTarget[1] - hOff.y;
      const yFromFoot = anchor.footTarget[1] - fOff.y;
      const targetPos = new THREE.Vector3(rootX, (yFromHead + yFromFoot) * 0.5, rootZ);
      root.position.lerp(targetPos, damp);
    }
  }

  private currentNeedsArray(): number[] {
    const n = this.petState.needs;
    return [n.energy, n.mood, n.thirst, n.focus, n.curiosity, n.affinity];
  }

  private tickPetLogic(dt: number, nowMs: number) {
    this.petAccum += dt;
    if (this.petAccum < 0.1) return null;
    const step = this.petAccum;
    this.petAccum = 0;
    const rootP = this.character.root.position;
    const atAnchor = this.walkPath.length === 0;
    const res = tickPet(this.petState, step, {
      scene: this.currentSceneId,
      nowMs,
      rng: this.rng,
      atAnchor,
      doorsOpen: this.roomActions.isDoorTerraceOpen,
      position: { x: rootP.x, z: rootP.z },
    });
    this.petState = res.state;
    this.lastPetAction = res.action;
    if (res.action.soundEvent && !this.overridePose && this.walkPath.length === 0) {
      if (res.action.soundEvent === 'footstep' && this.lastPetAction !== res.action) {
        // avoid double step; locomotion handles footstep sounds
      } else if (res.changed) {
        this.audio.playTrigger(res.action.soundEvent, { volume: 0.65 });
      }
    }
    if (res.action.monologue && res.changed) {
      this.ui.showMonologue(res.action.monologue, nowMs, false);
    }
    for (const ev of res.emitEvents) {
      if (ev.type === 'bubble' && typeof ev.text === 'string') {
        this.ui.showMonologue(ev.text, nowMs, false);
      }
    }
    return res;
  }

  private driveAutonomousCharacter(dt: number, nowMs: number, petRes: ReturnType<typeof tickPet> | null) {
    // Expire override
    if (this.overridePose && nowMs > this.overridePose.untilMs) {
      this.overridePose = null;
      this.seatAnchor = null;
      this.lastHandledEpoch = -1; // allow current FSM state placement to apply
    }

    // Manual movement highest priority
    const manual = this.manualDirectionVector();
    if (manual) {
      if (this.walkPath.length) {
        this.walkPath = [];
        this.fx.clearPath();
      }
      this.seatAnchor = null;
      this.overridePose = null;
      this.moveManual(dt, manual);
      this.character.play('Walk_Locomotion', { loop: 'repeat', fade: 0.25 });
      this.ui.setPetStatus('自由漫步中', this.currentNeedsArray(), undefined, nowMs);
      return { clip: 'Walk_Locomotion', props: {} };
    }

    // Path following
    if (this.walkPath.length > 0) {
      this.followWalkPath(dt);
      if (this.walkPath.length > 0) {
        this.character.play('Walk_Locomotion', { loop: 'repeat', fade: 0.28 });
        this.ui.setPetStatus(this.manualOverrideLabel || '漫步探索', this.currentNeedsArray(), undefined, nowMs);
        return { clip: 'Walk_Locomotion', props: {} };
      }
      // Path just finished this frame: continue into override/FSM pose below (don't return)
    }

    // Override pose active
    if (this.overridePose) {
      const o = this.overridePose;
      if (this.seatAnchor === null && o.seatAnchor) this.seatAnchor = o.seatAnchor;
      this.character.play(o.clip, { subclip: o.subclip, loop: o.loop, fade: 0.35, overlay: o.overlay });
      if (!this.seatAnchor) {
        this.seatAnchor = o.seatAnchor || null;
      }
      const label = o.labelZh;
      this.ui.setPetStatus(label, this.currentNeedsArray(), undefined, nowMs);
      return { clip: o.clip, props: o.props || {} };
    }

    // Autonomous FSM state handling once per epoch
    const action = this.lastPetAction || petRes?.action || null;
    if (!action) return { clip: 'Idle_Breath', props: {} };
    if (this.lastHandledEpoch !== this.petState.epoch) {
      this.lastHandledEpoch = this.petState.epoch;
      const sid = this.petState.stateId;
      if (sid === 'WalkToTarget' || action.moveTarget || (this.petState.moveTarget && action.loop === 'repeat' && action.clip === 'Walk_Locomotion')) {
        const mt = action.moveTarget || this.petState.moveTarget;
        if (mt) {
          const layer = mt.layer || 'ground';
          if (layer === 'ground' && mt.x > 4.5 && !this.roomActions.isDoorTerraceOpen) {
            this.roomActions.toggleTerraceDoor();
          }
          this.walkTo(mt.x, mt.z, layer, () => {
            this.petState = { ...this.petState, stateElapsedSec: this.petState.durationSec + 0.2 };
          });
        }
      } else {
        const mapped = this.autonomousStationFor(sid, action.anchorKey || this.petState.targetAnchor || undefined);
        if (mapped) {
          const pos = this.character.root.position;
          const dist = Math.hypot(pos.x - mapped.approach[0], pos.z - mapped.approach[1]);
          const layerDiff = (pos.y > 1.4 ? 'mezz' : 'ground') !== mapped.layer;
          if (dist > 0.6 || layerDiff) {
            const spec: PoseSpec = {
              clip: action.clip,
              subclip: action.subclip,
              loop: action.loop,
              labelZh: PET_STATE_MAP[sid]?.nameZh || '专注时刻',
              durationMs: Math.max(6000, (this.petState.durationSec - this.petState.stateElapsedSec) * 1000),
              seatAnchor: this.seatAnchorFromStation(mapped),
              overlay: PET_STATE_MAP[sid]?.overlayClip,
              props: action.props,
            };
            this.walkTo(mapped.approach[0], mapped.approach[1], mapped.layer, () => {
              this.seatAnchor = spec.seatAnchor || null;
              this.overridePose = { ...spec, untilMs: performance.now() + spec.durationMs };
              if (mapped.faceTarget) {
                const dx = mapped.faceTarget[0] - this.character.root.position.x;
                const dz = mapped.faceTarget[1] - this.character.root.position.z;
                this.character.root.rotation.y = Math.atan2(dx, dz);
              }
            });
          } else {
            this.seatAnchor = this.seatAnchorFromStation(mapped);
            if (mapped.faceTarget && !this.seatAnchor) {
              this.character.root.rotation.y = Math.atan2(mapped.faceTarget[0] - pos.x, mapped.faceTarget[1] - pos.z);
            }
          }
        } else {
          this.seatAnchor = null;
        }
      }
    }

    if (this.walkPath.length === 0) {
      const st = PET_STATE_MAP[this.petState.stateId];
      const sub = action.subclip;
      this.character.play(action.clip, { subclip: sub, loop: action.loop, fade: action.crossfadeSec || 0.35, overlay: st?.overlayClip });
      if (!this.seatAnchor && this.character.currentClip !== 'Sleep_Bed') {
        const targetY = groundHeightAt(this.character.root.position.x, this.character.root.position.z, this.character.root.position.y);
        this.character.root.position.y += (targetY - this.character.root.position.y) * Math.min(1, dt * 5);
      }
      const labelZh = st?.nameZh || '自在呼吸';
      this.ui.setPetStatus(labelZh, this.currentNeedsArray(), undefined, nowMs);
      return { clip: action.clip, props: action.props || {} };
    }

    this.character.play('Walk_Locomotion', { loop: 'repeat', fade: 0.3 });
    return { clip: 'Walk_Locomotion', props: {} };
  }

  private seatAnchorFromStation(m: { seat?: { seatPos: Vec3Arr; facing: [number, number] }; sleep?: { headTarget: Vec3Arr; footTarget: Vec3Arr } }): SeatAnchor | null {
    if (m.seat) return { kind: 'sit', seatPos: m.seat.seatPos, facing: m.seat.facing };
    if (m.sleep) return { kind: 'sleep', headTarget: m.sleep.headTarget, footTarget: m.sleep.footTarget };
    return null;
  }

  private autonomousStationFor(sid: string, anchorKey?: string): {
    approach: [number, number]; layer: Layer;
    seat?: { seatPos: Vec3Arr; facing: [number, number] };
    sleep?: { headTarget: Vec3Arr; footTarget: Vec3Arr };
    faceTarget?: [number, number];
  } | null {
    switch (sid) {
      case 'SleepInBed':
        return { approach: [-1.82, -1.2], layer: 'ground', sleep: { headTarget: [-4.02, 0.63, -1.2], footTarget: [-2.58, 0.58, -1.2] } };
      case 'SleepTurn':
        if (this.character.root.position.y < 1.0 && this.character.root.position.x > -2.5) {
          return { approach: [-1.82, -1.2], layer: 'ground', sleep: { headTarget: [-4.02, 0.63, -1.2], footTarget: [-2.58, 0.58, -1.2] } };
        }
        return null;
      case 'ReadBook': {
        const useMezz = this.currentSceneId === 'night' || this.currentSceneId === 'meteor' || this.currentSceneId === 'polar-night';
        const useLounge = this.currentSceneId === 'rain' || this.currentSceneId === 'winter' || this.currentSceneId === 'autumn';
        if (useMezz) return { approach: [0.8, -2.95], layer: 'mezz', seat: { seatPos: [0.8, 2.71, -3.58], facing: [0.15, 1] } };
        if (useLounge) return { approach: [1.85, -0.58], layer: 'ground', seat: { seatPos: [1.85, 0.43, -1.25], facing: [-0.12, -1] } };
        return { approach: [2.62, -3.05], layer: 'ground', seat: { seatPos: [3.22, 0.44, -3.05], facing: [1, 0] } };
      }
      case 'WriteNote':
        return { approach: [2.55, -3.12], layer: 'ground', seat: { seatPos: [3.426, 0.44, -3.24], facing: [1, 0] } };
      case 'Sit':
      case 'PianoHumFingers':
        return { approach: [2.62, -3.05], layer: 'ground', seat: { seatPos: [3.22, 0.44, -3.05], facing: [1, 0] } };
      case 'WarmByFire':
      case 'BlanketCocoon':
        return { approach: [1.62, -2.42], layer: 'ground', faceTarget: [1.77, -3.62] };
      case 'WatchRain':
      case 'EnjoySnow':
      case 'StargazeWish':
      case 'TiptoeLook':
        return { approach: [3.85, 1.05], layer: 'ground', faceTarget: [5.5, 1.8] };
      case 'ArrangeBooks':
        return { approach: [0.9, 3.05], layer: 'ground', faceTarget: [0.9, 3.8] };
      case 'DrinkWater':
      case 'EatSnack':
        if (anchorKey === 'anchor.desk') return { approach: [2.62, -3.05], layer: 'ground', seat: { seatPos: [3.22, 0.44, -3.05], facing: [1, 0] } };
        return { approach: [2.3, -0.6], layer: 'ground', faceTarget: [2.62, -0.98] };
      default:
        break;
    }
    if (anchorKey && anchorKey === 'anchor.bed') {
      return { approach: [-1.82, -1.2], layer: 'ground' };
    }
    return null;
  }

  private interactWithNode(primaryName: string, hitPoint: Vec3Arr, chain?: string[]): void {
    const now = performance.now();
    const names = chain && chain.length ? chain : [primaryName];

    // Find portfolio entry bound to most specific matching name in chain
    let entry: PortfolioEntry | undefined;
    for (const n of names) {
      const found = getEntryByContainer(n, this.unlockState);
      if (found) { entry = found; break; }
    }

    // Execute physical furniture-specific animation + effect
    const furn = this.performFurnitureResponse(primaryName, names, hitPoint);

    let unlockedId: string | undefined;
    let effectType: string;
    let effectNameZh: string;
    let sfx: string;

    if (entry) {
      const res = unlockEntry(this.unlockState, entry.id, this.currentSceneId);
      this.unlockState = res.nextState;
      unlockedId = entry.id;
      effectType = res.effectType;
      effectNameZh = res.effectNameZh;
      sfx = res.sfxTrigger;
      this.fx.spawn(res.effectType, res.anchorPos || entry.anchorPos, res.accentHex || entry.accentHex, res.intensity);
      if (res.openContainerFirst === 'wardrobe' || entry.containerNode === 'wardrobe') {
        this.roomActions.toggleWardrobe(true);
      }
      if (!res.alreadyUnlocked) {
        this.spawnUnlockedRepresentation(entry, true);
        this.persistUnlocks();
        this.ui.updateUnlockProgress(PORTFOLIO_ENTRIES, this.unlockState);
        if (res.intensity > 1.2) {
          this.fx.spawn('particle-swarm', [(res.anchorPos || entry.anchorPos)[0], (res.anchorPos || entry.anchorPos)[1] + 0.4, (res.anchorPos || entry.anchorPos)[2]], entry.accentHex, 0.8);
          if (this.currentSceneId === 'meteor') this.env.burstMeteors(12);
        }
      } else {
        // Already unlocked: still replay effect and reveal frame
        this.revealFrameArt(entry);
      }
      this.audio.playTrigger(sfx);
      this.openEntryPanel(entry, res.effectNameZh, res.intensity);
      this.expressBoost = { until: now + 3200, au: { AU12: 0.62, AU6: 0.4, Blush: 0.25 } };
      this.lookBoostPoint.set(entry.anchorPos[0], entry.anchorPos[1], entry.anchorPos[2]);
      this.lookBoostUntil = now + 3200;
      this.ui.showToast(`唤醒成功 · ${pureZh(entry.titleZh, '秘境星藏')} · 共鸣「${res.effectNameZh}」`, 3200);
    } else {
      // Region effect distinct for non-portfolio furniture + physical response already done
      const reg = regionEffectForNode(names);
      const useCustom = furn.customEffectType || (furn.alreadySpawnedFx ? null : (furn.effectType || reg.effectType));
      effectType = useCustom || furn.effectType || reg.effectType;
      effectNameZh = furn.effectNameZh || reg.effectNameZh;
      const ePos: Vec3Arr = furn.effectPos || hitPoint;
      if (useCustom) {
        this.fx.spawn(useCustom, ePos, furn.colorHex || reg.accentHex, furn.intensity || 0.85);
      } else {
        this.fx.burstStars(ePos, furn.colorHex || reg.accentHex, 42, 1.5);
      }
      fxBurstFallback(this.fx, ePos, furn.colorHex || reg.accentHex);
      sfx = furn.sfx || reg.sfxTrigger;
      this.audio.playTrigger(sfx);
      this.ui.showToast(`${furn.labelZh || this.labelForNode(primaryName)} · ${reg.labelZh} · ${furn.effectNameZh || reg.effectNameZh}`);
    }

    this.interactionLog.push({
      node: primaryName, effectType, effectNameZh, sfx, t: now,
      unlockedId,
    });
    if (this.interactionLog.length > 120) this.interactionLog.shift();
  }

  private performFurnitureResponse(name: string, chain: string[], hitPoint: Vec3Arr): {
    effectPos?: Vec3Arr; effectType?: string; effectNameZh?: string; sfx?: string; labelZh?: string;
    colorHex?: string; intensity?: number; alreadySpawnedFx?: boolean; customEffectType?: string;
  } {
    const inChain = (s: string) => chain.includes(s) || name === s || name.startsWith(s);
    const labelZh = this.labelForNode(name);

    if (inChain('door_main') || name === 'door_main_leaf') {
      const open = this.roomActions.toggleMainDoor();
      return { effectPos: hitPoint, sfx: 'door-open', effectNameZh: open ? '木门轻启金尘' : '木门合拢暖光', effectType: 'levitate-zoom', labelZh };
    }
    if (inChain('door_terrace')) {
      const open = this.roomActions.toggleTerraceDoor();
      return { effectPos: [4.5, 1.2, 0.9], sfx: 'door-open', effectNameZh: open ? '海风涌入流光' : '玻璃门合涟漪', effectType: 'droplet-bloom', labelZh };
    }
    if (name === 'wardrobe' || name.startsWith('wardrobe_door_')) {
      const open = this.roomActions.toggleWardrobe();
      return { effectPos: [-3.5, 1.3, 2.7], sfx: 'door-open', effectNameZh: open ? '柜门轻启星光' : '衣柜合拢暖尘', effectType: 'levitate-zoom', labelZh };
    }
    if (name.startsWith('desk_drawer_') || name.startsWith('nightstand_s_drawer')) {
      const open = this.roomActions.toggleDrawer(name);
      return { sfx: 'drawer-open', effectNameZh: open ? '抽屉滑出星点' : '抽屉归位轻光', effectType: 'droplet-bloom', colorHex: '#F6D294', labelZh };
    }
    if (name.startsWith('book_')) {
      this.roomActions.pullBook(name);
      return { sfx: 'book-open', effectNameZh: '书页符文飘散', effectType: 'ribbon-unfurl', colorHex: '#F3B4D9', intensity: 0.55, labelZh };
    }
    if (name === 'bookshelf_main') {
      this.roomActions.pullBook('bookshelf_main');
      this.runActionButton('arrange');
      return { sfx: 'book-place', effectNameZh: '书脊微光排布', effectType: 'ribbon-unfurl', alreadySpawnedFx: true, labelZh };
    }
    if (name === 'desk_lamp') {
      this.env.setLampOverride('deskLamp', !this.env.isLampEffective('deskLamp'));
      return { effectPos: [4.18, 1.05, -3.62], sfx: 'light-switch', effectNameZh: '台灯暖芒明灭', effectType: 'levitate-zoom', labelZh };
    }
    if (name === 'lamp_floor_read') {
      this.env.setLampOverride('floorLamp', !this.env.isLampEffective('floorLamp'));
      return { effectPos: [2.56, 1.45, -1.72], sfx: 'light-switch', effectNameZh: '落地灯月晕开合', effectType: 'frost-crystal', labelZh };
    }
    if (name === 'star_lamp') {
      this.env.setLampOverride('starLamp', !this.env.isLampEffective('starLamp'));
      return { effectPos: [2.62, 0.68, -0.98], sfx: 'star-core', effectNameZh: '星光灯芯呼吸', effectType: 'particle-swarm', labelZh };
    }
    if (name === 'pendant_lamp_1' || name === 'pendant_lamp_2') {
      this.env.setLampOverride('pendant', !this.env.isLampEffective('pendant'));
      return { effectPos: hitPoint, sfx: 'light-switch', effectNameZh: '水滴吊灯流光', effectType: 'droplet-bloom', labelZh };
    }
    if (name.startsWith('wall_sconce_bed')) {
      this.env.setLampOverride('sconce', !this.env.isLampEffective('sconce'));
      return { sfx: 'light-switch', effectNameZh: '水晶壁灯闪烁', effectType: 'levitate-zoom', labelZh };
    }
    if (name === 'fireplace') {
      this.env.toggleFireplace();
      return { effectPos: [1.77, 0.45, -3.45], sfx: 'fireplace-ignite', effectNameZh: '炉火火星升腾', effectType: 'flame-spark', labelZh };
    }
    if (name === 'winter_heater') {
      this.env.setLampOverride('heaterGlow', !this.env.isLampEffective('heaterGlow'));
      return { sfx: 'light-switch', effectNameZh: '暖炉热浪轻涌', effectType: 'flame-spark', labelZh };
    }
    if (name === 'curtain_sheer_1' || name === 'curtain_sheer_2' || name === 'window_curtain_wall') {
      if (name === 'window_curtain_wall') {
        this.fx.spawnWaterRipple([3.6, 0.05, 2.6], 1.2);
        return { effectPos: [3.7, 1.4, 2.6], sfx: 'water-drop', effectNameZh: '玻璃雨珠轻敲', effectType: 'droplet-bloom', labelZh };
      }
      this.roomActions.toggleCurtains();
      return { sfx: 'curtain-slide', effectNameZh: '纱帘波浪轻拢', effectType: 'ribbon-unfurl', labelZh };
    }
    if (name === 'water_basin' || name === 'water_surface') {
      this.fx.spawnWaterRipple([7.75, 0.535, 0.05], 0.44);
      this.fx.spawnWaterRipple([7.75 + (Math.random() - 0.5) * 0.2, 0.535, 0.05 + (Math.random() - 0.5) * 0.2], 0.36);
      return { effectPos: [7.75, 0.56, 0.05], sfx: 'water-drop', effectNameZh: '水滴跃起成冠', effectType: 'droplet-bloom', labelZh };
    }
    if (name === 'wind_chime') {
      this.roomActions.swingWindChime(1.3);
      return { effectPos: [4.95, 1.85, 2.55], sfx: 'wind-chime', effectNameZh: '玻璃音波扩散', effectType: 'ripple-expand', labelZh };
    }
    if (name === 'tea_set') {
      this.fx.burstStars([6.2, 0.85, 2.15], '#FFF4DC', 30, 0.6);
      return { effectPos: [6.2, 0.95, 2.15], sfx: 'water-pour', effectNameZh: '茶烟液态成雾', effectType: 'liquid-rise', labelZh };
    }
    if (name === 'bed' || name === 'winter_blanket_extra') {
      this.roomActions.bouncyScale('bed', 0.06);
      return { effectPos: [-3.2, 0.75, -1.2], sfx: 'liquid-magic', effectNameZh: '床品云朵回弹', effectType: 'fade-reveal', colorHex: '#F6D294', labelZh };
    }
    if (name === 'mirror_floor') {
      return { effectPos: [-2.55, 1.1, 3.6], sfx: 'star-core', effectNameZh: '镜面折光星屑', effectType: 'prism-shatter', labelZh };
    }
    if (name === 'brand_pedestal') {
      this.fx.spawn('vortex-swirl', [3.25, 1.35, 0.25], '#C4B0FF', 1);
      return { sfx: 'star-core', effectNameZh: '星晶旋涡自转', effectType: 'particle-swarm', alreadySpawnedFx: true, labelZh };
    }
    if (name === 'portal_frame') {
      return { effectPos: [0.9, 2.85, 3.75], sfx: 'liquid-magic', effectNameZh: '星门旋涡涟漪', effectType: 'vortex-swirl', labelZh };
    }
    if (name.startsWith('arch_')) {
      const namesZh: Record<string, string> = {
        arch_study: '未来书房星门 · 已预留书房扩展接口，本期先在卧室自由探索',
        arch_garden: '未来花房星门 · 已预留花房扩展接口，极光花房等待下一季开启',
        arch_workshop: '未来工坊星门 · 已预留星工坊扩展接口，更多房间正在酝酿',
      };
      this.ui.showMonologue(name.startsWith('arch_study') ? '这道光门后面，以后会是堆满画稿的小书房呢。' : name.startsWith('arch_garden') ? '花房的门还锁着雾，但已经能闻到花香啦。' : '等工坊点亮那天，我们一起造更多会发光的东西。');
      return { effectPos: hitPoint, sfx: 'liquid-magic', effectNameZh: '次元星门涡光', effectType: 'aurora-curtain', labelZh: namesZh[name] || labelZh };
    }
    if (name === 'projector' || name === 'projector_screen') {
      this.env.setLampOverride('projector', !this.env.isLampEffective('projector'));
      return { effectPos: [-4.2, 1.72, -1.2], sfx: 'star-core', effectNameZh: '星图投影撒落', effectType: 'particle-swarm', labelZh };
    }
    if (name.startsWith('plant_') || name === 'terrace_garden_border' || name === 'spring_vase_flowers' || name === 'autumn_leaf_branch') {
      this.roomActions.bouncyScale(name === 'plant_01' || name === 'plant_02' ? name : 'plant_01', 0.08);
      return { effectPos: hitPoint, sfx: 'particle-bloom', effectNameZh: '花粉萤光飘散', effectType: 'petal-storm', colorHex: '#C8F29A', labelZh };
    }
    if (name === 'summer_fan') {
      return { effectPos: hitPoint, sfx: 'curtain-slide', effectNameZh: '扇叶清风流转', effectType: 'ripple-expand', labelZh };
    }
    if (name === 'snow_globe') {
      return { effectPos: [4.16, 0.85, -3.36], sfx: 'wind-chime', effectNameZh: '雪球霜晶纷扬', effectType: 'frost-crystal', labelZh };
    }
    const chair = CHAIR_SPOTS.find((c) => c.nodeId === name);
    if (chair) {
      this.commandChair(CHAIR_SPOTS.indexOf(chair), chair.mode);
      return { effectPos: [chair.seatPos[0], chair.seatPos[1] + 0.3, chair.seatPos[2]], sfx: 'particle-bloom', effectNameZh: '邀请落座星尘', effectType: 'levitate-zoom', intensity: 0.6, alreadySpawnedFx: true, labelZh };
    }
    if (name === 'stair_zone') {
      const onMezz = this.character.root.position.y > 1.4;
      this.walkCharacterTo(onMezz ? 0.02 : 0.8, onMezz ? 1.85 : -2.95, onMezz ? 'ground' : 'mezz', onMezz ? '下楼到卧室' : '登上半层书廊');
      return { effectPos: [0.025, 0.4, 1.4], sfx: 'footstep', effectNameZh: '楼梯灯带逐阶亮', effectType: 'ripple-expand', alreadySpawnedFx: false, labelZh };
    }
    if (name === 'mezz_cushion') {
      // handled by CHAIR_SPOTS above
      return { sfx: 'particle-bloom', effectType: 'levitate-zoom' };
    }

    return { effectPos: hitPoint, effectType: 'particle-swarm', effectNameZh: '星尘轻绽', sfx: 'particle-bloom', colorHex: '#F3B4D9', intensity: 0.6 };
  }

  private spawnUnlockedRepresentation(entry: PortfolioEntry, revealNow: boolean) {
    const imgUrl = entry.previewImage ? `${this.baseUrl}${entry.previewImage.replace(/^\/+/, '')}` : null;
    const artUrl = entry.artTextureIndex ? `${this.baseUrl}world/textures/art/art-0${entry.artTextureIndex}.jpg` : null;
    this.fx.addArtifact(entry.id, entry.anchorPos, entry.kind, entry.accentHex, imgUrl, artUrl);
    this.revealFrameArt(entry, revealNow);
  }

  private revealFrameArt(entry: PortfolioEntry, animate = true) {
    if (!this.room) return;
    const frameMatch = /frame_slot_0(\d)/.exec(entry.containerNode);
    if (!frameMatch && !entry.artTextureIndex) return;
    const num = frameMatch ? Number(frameMatch[1]) : Math.min(8, Math.max(1, entry.artTextureIndex || 1));
    const artNode = this.room.getObjectByName(`art_0${num}`) as THREE.Mesh | undefined;
    if (!artNode) return;
    const applyTex = (tex: THREE.Texture) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      const mats = Array.isArray(artNode.material) ? artNode.material : [artNode.material];
      mats.forEach((m) => {
        const sm = m as THREE.MeshStandardMaterial;
        sm.map = tex;
        if ('emissiveMap' in sm) {
          sm.emissiveMap = tex;
          sm.emissive = new THREE.Color('#FFF6EE');
          sm.emissiveIntensity = 0.18;
        }
        sm.transparent = true;
        sm.needsUpdate = true;
      });
      artNode.visible = true;
      if (animate) {
        mats.forEach((m) => { m.opacity = 0; });
        const start = performance.now();
        const fade = () => {
          const p = Math.min(1, (performance.now() - start) / 900);
          mats.forEach((m) => { m.opacity = easeInOut(p); });
          if (p < 1) requestAnimationFrame(fade);
        };
        requestAnimationFrame(fade);
      } else {
        mats.forEach((m) => { m.opacity = 1; });
      }
    };
    const idx = entry.artTextureIndex && entry.artTextureIndex >= 1 && entry.artTextureIndex <= 8 ? entry.artTextureIndex : num;
    const cached = this.artTextures.get(idx);
    if (cached) {
      applyTex(cached);
    } else {
      this.textureLoader.load(`${this.baseUrl}world/textures/art/art-0${idx}.jpg`, (tex) => {
        this.artTextures.set(idx, tex);
        applyTex(tex);
      });
    }
  }

  private currentRevealEntry: PortfolioEntry | null = null;
  private currentRevealMeta = { effectNameZh: '', intensity: 1 };

  private openEntryPanel(entry: PortfolioEntry, effectNameZh: string, intensity: number) {
    this.currentRevealEntry = entry;
    this.currentRevealMeta = { effectNameZh, intensity };
    const imgUrl = entry.previewImage ? `${this.baseUrl}${entry.previewImage.replace(/^\/+/, '')}` : null;
    const imageUrl = entry.artTextureIndex
      ? `${this.baseUrl}world/textures/art/art-0${entry.artTextureIndex}.jpg`
      : entry.kind === 'archive' && entry.previewImage && /art-0\d\.jpg/.test(entry.previewImage)
        ? `${this.baseUrl}${entry.previewImage.replace(/^\/+/, '')}`
        : null;
    this.ui.openReveal({
      entry,
      effectNameZh,
      intensity,
      previewUrl: imgUrl,
      imageUrl: entry.kind === 'archive' ? (imageUrl || (entry.artTextureIndex ? `${this.baseUrl}world/textures/art/art-0${entry.artTextureIndex}.jpg` : null)) : null,
    });
    this.audio.playTrigger('panel-open');
  }

  private replayCurrentReveal() {
    const e = this.currentRevealEntry;
    if (!e) return;
    this.fx.spawn(e.effectType, e.anchorPos, e.accentHex, Math.max(1, this.currentRevealMeta.intensity));
    this.fx.burstStars(e.anchorPos, e.accentHex, 45, 1.8);
    this.audio.playTrigger(e.sfxTrigger);
    this.ui.showToast(`再次共鸣 · ${e.effectNameZh}`);
  }

  unlockById(id: string, viaButton = false): boolean {
    const entry = PORTFOLIO_ENTRIES.find((e) => e.id === id);
    if (!entry) return false;
    if (!viaButton) {
      this.unlockById(id, true);
      return true;
    }
    // Exact same path as 3D click on its container node
    this.interactWithNode(entry.containerNode, entry.anchorPos, [entry.containerNode]);
    return true;
  }

  triggerContainer(name: string): boolean {
    const entry = getEntryByContainer(name, this.unlockState);
    if (!entry) {
      // Still run furniture interaction if node exists in interactive set
      if (INTERACTIVE_NAMES.has(name)) {
        const obj = this.room?.getObjectByName(name);
        const p = obj ? new THREE.Box3().setFromObject(obj).getCenter(new THREE.Vector3()) : new THREE.Vector3();
        this.clickCount += 1;
        this.interactWithNode(name, [p.x, p.y, p.z]);
        return true;
      }
      return false;
    }
    this.clickCount += 1;
    this.interactWithNode(entry.containerNode, entry.anchorPos, [entry.containerNode]);
    return true;
  }

  private pulseClue(forceFirst = false) {
    const locked = PORTFOLIO_ENTRIES.filter((e) => !this.unlockState[e.id] && e.kind !== 'archive');
    const list = locked.length ? locked : PORTFOLIO_ENTRIES.filter((e) => !this.unlockState[e.id]);
    if (!list.length) {
      this.ui.showToast('所有秘境藏品都已经被你唤醒啦！');
      return;
    }
    const target = forceFirst ? list[0] : list[Math.floor(this.rng() * list.length)];
    this.fx.triggerClueBeacon(target.anchorPos, target.accentHex);
    this.audio.playTrigger('star-core');
    this.ui.showToast(`线索感应：留意「${(this.labelForNode(target.containerNode))}」附近的光束`);
    this.character.lookTarget = new THREE.Vector3(target.anchorPos[0], target.anchorPos[1], target.anchorPos[2]);
    this.lookBoostPoint.copy(this.character.lookTarget);
    this.lookBoostUntil = performance.now() + 2800;
  }

  private resetLocks() {
    for (const id of Object.keys(this.unlockState)) this.unlockState[id] = false;
    for (const e of PORTFOLIO_ENTRIES) this.fx.removeArtifact(e.id);
    for (let i = 1; i <= 8; i += 1) {
      const art = this.room?.getObjectByName(`art_0${i}`);
      if (art) art.visible = false;
    }
    try { localStorage.removeItem('prism:world:unlocked-v1'); } catch { /* ignore */ }
    this.ui.closeReveal();
    this.ui.updateUnlockProgress(PORTFOLIO_ENTRIES, this.unlockState);
    this.audio.playTrigger('panel-close');
    this.ui.showToast('所有作品、荣誉与画框画面已重新封印隐藏');
  }

  private persistUnlocks() {
    try {
      localStorage.setItem('prism:world:unlocked-v1', JSON.stringify(this.unlockState));
    } catch { /* ignore */ }
  }

  private loop = (nowMs: number) => {
    if (!this.started) return;
    this.raf = requestAnimationFrame(this.loop);
    const rawDt = (nowMs - this.lastTime) / 1000;
    this.lastTime = nowMs;
    const dt = Math.max(0.001, Math.min(0.06, rawDt));
    this.elapsed += dt;

    this.frameTimes.push(rawDt * 1000);
    if (this.frameTimes.length > 90) this.frameTimes.shift();
    if (this.frameTimes.length >= 20) {
      const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
      this.fpsValue = avg > 0 ? Math.min(240, 1000 / avg) : 60;
    }

    // Camera position moves but orientation quaternion is strictly constant
    const cDamp = 1 - Math.exp(-dt * 4.2);
    this.cameraFocus.lerp(this.cameraFocusTarget, cDamp);
    this.cameraZoom += (this.cameraZoomTarget - this.cameraZoom) * cDamp;
    this.camera.position.copy(this.cameraFocus).addScaledVector(this.cameraOffset, this.cameraZoom);
    this.camera.quaternion.copy(this.cameraBaseQuat);

    // Environment & interactions
    this.env.update(dt, this.elapsed);
    this.roomActions.update(dt, this.elapsed);
    this.fx.update(dt, this.elapsed);
    this.celestial?.update(dt, this.elapsed, this.currentSceneId);

    // Pet & character
    if (this.character.loaded) {
      const petRes = this.tickPetLogic(dt, nowMs);
      const driven = this.driveAutonomousCharacter(dt, nowMs, petRes);

      // Eye/head look target
      if (this.lookBoostUntil > nowMs) {
        this.character.lookTarget = this.lookBoostPoint;
      } else if (!this.cursor || !this.hoveredInfo) {
        this.character.lookTarget = null;
      }

      const facsCode = this.petState.facsOverride || this.petState.facsCode || PET_STATE_MAP[this.petState.stateId]?.facs || 'NEUTRAL';
      const petActionAu = this.lastPetAction?.facs;
      const au = petActionAu && Object.keys(petActionAu).length > 0 ? { ...petActionAu } : auForFacsCode(facsCode);
      if (this.expressBoost && this.expressBoost.until > nowMs) {
        Object.entries(this.expressBoost.au).forEach(([k, v]) => { au[k] = Math.max(au[k] || 0, v); });
      }
      const bCurve = blinkCurveAt(this.elapsed, 0.37);
      const adapted = adaptFacsToMorphTargets(au, bCurve, true);

      this.character.update(dt, this.elapsed, {
        target: adapted.morph,
        facsClose: adapted.morph.eyeBlinkLeft || 0,
        blush: adapted.uniforms.uBlush,
        pupilScale: adapted.uniforms.uPupilScale,
      }, driven.props || this.lastPropsWanted);

      this.alignAndPinToSeat(dt);
      this.lastPropsWanted = driven.props || {};

      // Project bubble near head
      const eyePos = this.character.getEyeWorld().add(new THREE.Vector3(0, 0.14, 0));
      eyePos.project(this.camera);
      const sx = (eyePos.x * 0.5 + 0.5) * window.innerWidth;
      const sy = (-eyePos.y * 0.5 + 0.5) * window.innerHeight;
      this.ui.updateBubblePosition(sx, sy);
    }

    this.renderer.info.reset();
    this.composer.render();
  };

  private exposeApi() {
    const api = {
      get ready() { return true; },
      version: 'prism-world-1',
      setScene: (id: string) => this.setScene(id as SceneId),
      getCameraState: () => ({
        position: this.camera.position.toArray(),
        quaternion: this.camera.quaternion.toArray(),
        fov: this.camera.fov,
        fixedDirection: true,
        preset: this.cameraPresetId,
      }),
      setCameraPreset: (id: string) => this.setCameraPreset(id),
      getSceneState: () => {
        const ind = this.env.getIndoorState();
        const def = getScene(this.currentSceneId);
        return {
          current: this.currentSceneId,
          nameZh: def.nameZh,
          lights: ind.lights,
          props: ind.props,
          propsVisible: ind.propsVisible,
          indoorSignature: ind.signature,
          presetSignature: sceneSignature(this.currentSceneId),
        };
      },
      getUnlockState: () => {
        const unlocked = { ...this.unlockState };
        const count = Object.values(unlocked).filter(Boolean).length;
        let visibleArtFrames = 0;
        for (let i = 1; i <= 8; i += 1) {
          if (this.room?.getObjectByName(`art_0${i}`)?.visible) visibleArtFrames += 1;
        }
        return { unlocked, count, total: PORTFOLIO_ENTRIES.length, visibleArtifacts: this.fx.getArtifactCount(), visibleArtFrames };
      },
      unlockById: (id: string) => this.unlockById(id),
      triggerContainer: (name: string) => this.triggerContainer(name),
      interactNode: (name: string) => this.triggerContainer(name),
      getInteractions: () => ({ count: this.clickCount, log: this.interactionLog.slice(-50) }),
      getFxStats: () => this.fx.getStats(),
      getCharacterState: () => {
        const p = this.character.root.position;
        const hips = this.character.getBoneWorld('hips');
        const angle = (a: THREE.Vector3 | null, b: THREE.Vector3 | null, c: THREE.Vector3 | null) => {
          if (!a || !b || !c) return null;
          const v1 = a.clone().sub(b).normalize();
          const v2 = c.clone().sub(b).normalize();
          return (Math.acos(Math.max(-1, Math.min(1, v1.dot(v2)))) * 180) / Math.PI;
        };
        const hipL = this.character.getBoneWorld('thigh_L') || hips;
        const kneeLB = this.character.getBoneWorld('shin_L');
        const ankleL = this.character.getBoneWorld('foot_L');
        const hipR = this.character.getBoneWorld('thigh_R') || hips;
        const kneeRB = this.character.getBoneWorld('shin_R');
        const ankleR = this.character.getBoneWorld('foot_R');
        const shL = this.character.getBoneWorld('shoulder_L') || this.character.getBoneWorld('upper_arm_L');
        const elL = this.character.getBoneWorld('forearm_L');
        const wrL = this.character.getBoneWorld('hand_L');
        const st = PET_STATE_MAP[this.petState.stateId];
        return {
          pos: p.toArray(),
          yaw: this.character.root.rotation.y,
          stateId: this.petState.stateId,
          stateNameZh: st?.nameZh || '自在呼吸',
          clip: this.character.currentClip,
          subclip: this.character.currentSubclip,
          innerYaw: 0,
          kneeAngleLeftDeg: angle(hipL, kneeLB, ankleL),
          kneeAngleRightDeg: angle(hipR, kneeRB, ankleR),
          elbowAngleLeftDeg: angle(shL, elL, wrL),
          hipsY: hips?.y ?? null,
          monologue: this.petState.monologue,
          moving: this.walkPath.length > 0,
          needs: this.petState.needs,
          epoch: this.petState.epoch,
        };
      },
      commandAction: (id: string) => this.runActionButton(id),
      clickPart: (part: string) => this.clickCharacterPart(part as PetPart),
      moveTo: (x: number, z: number) => this.walkCharacterTo(x, z, (x > 4.5 ? 'ground' : this.currentLayer)),
      dispatchPet: (msg: { msg: number; msgId?: number; data?: Record<string, unknown> }) => {
        const r = handlePetMessage(this.petState, msg, { nowMs: performance.now(), rng: this.rng, scene: this.currentSceneId });
        this.petState = r.state;
        if (r.action) this.lastPetAction = r.action;
        this.overridePose = null;
        this.lastHandledEpoch = -1;
        return { ok: r.ok, reason: r.reason, stateId: r.state.stateId };
      },
      getPerformance: () => ({
        fps: Number(this.fpsValue.toFixed(1)),
        drawCalls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
        textures: this.renderer.info.memory.textures,
        geometries: this.renderer.info.memory.geometries,
        pixelRatio: this.renderer.getPixelRatio(),
      }),
      getAudioState: () => ({
        muted: this.audio.isMuted(),
        unlocked: this.audioUnlocked,
      }),
      getUIAudit: () => this.ui.auditDom(),
      getVisibleState: () => ({ text: (this.shell.innerText || '').slice(0, 5000) }),
      revealPanelOpen: () => ({
        open: !((this.shell.querySelector('[data-reveal-backdrop]') as HTMLElement | null)?.hidden ?? true),
        title: this.ui.getRevealTitle(),
      }),
      resetLocks: () => this.resetLocks(),
      setScopeVisible: (on: boolean) => {
        this.fx.setScopeVisible(on);
        this.ui.setScopeState(on);
      },
      doWish: () => this.doWish(true),
    };
    (window as unknown as Record<string, unknown>).__PRISM_WORLD__ = api;
  }

  dispose() {
    this.started = false;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    this.cursor?.dispose();
    this.audio.dispose();
    this.celestial?.dispose();
    this.celestial = null;
    this.fx?.clearArtifacts();
    this.composer?.dispose();
    this.renderer?.dispose();
    this.renderer?.domElement.remove();
  }
}

function hipsFallback(c: CharacterRig): THREE.Vector3 | null {
  return c.getBoneWorld('hips');
}

function fxBurstFallback(fx: WorldFx, pos: Vec3Arr, color: string) {
  fx.burstStars(pos, color, 36, 1.25);
}

function partLabelZh(part: string): string {
  const map: Record<string, string> = {
    head: '发顶轻抚回应', hair: '发丝轻拢回应', face: '脸颊轻戳回应', hand: '手心轻触回应',
    skirt: '裙摆轻碰回应', body: '衣角轻碰回应', foot: '鞋尖轻碰回应', blank: '抬头看向光点',
  };
  return map[part] || '温柔互动回应';
}
