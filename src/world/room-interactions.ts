import * as THREE from 'three';

interface Tween {
  get: () => number;
  set: (v: number) => void;
  from: number;
  to: number;
  t: number;
  dur: number;
  onDone?: () => void;
}

export interface ChairSpotInfo {
  nodeId: string;
  labelZh: string;
  seatPos: [number, number, number];
  facing: [number, number];
  approach: [number, number];
  layer: 'ground' | 'mezz';
  mode: 'sit' | 'read';
}

function easeInOutCubic(x: number): number {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export const CHAIR_SPOTS: ChairSpotInfo[] = [
  { nodeId: 'desk_chair', labelZh: '书桌软包椅', seatPos: [3.22, 0.44, -3.05], facing: [1, 0], approach: [2.62, -3.05], layer: 'ground', mode: 'sit' },
  { nodeId: 'read_chair', labelZh: '炉火旁扶手单椅', seatPos: [1.85, 0.43, -1.25], facing: [-0.12, -1], approach: [1.85, -0.58], layer: 'ground', mode: 'read' },
  { nodeId: 'terrace_chair_1', labelZh: '露台北侧藤椅', seatPos: [6.2, 0.43, 1.05], facing: [0, 1], approach: [5.35, 1.05], layer: 'ground', mode: 'sit' },
  { nodeId: 'terrace_chair_2', labelZh: '露台南侧藤椅', seatPos: [6.2, 0.43, 3.25], facing: [0, -1], approach: [5.35, 3.25], layer: 'ground', mode: 'sit' },
  { nodeId: 'mezz_cushion', labelZh: '半层雾紫蒲团', seatPos: [0.8, 2.71, -3.58], facing: [0.15, 1], approach: [0.8, -2.95], layer: 'mezz', mode: 'read' },
  { nodeId: 'pouf_1', labelZh: '露台圆坐墩', seatPos: [5.45, 0.32, 3.55], facing: [0.3, -1], approach: [5.1, 3.1], layer: 'ground', mode: 'sit' },
  { nodeId: 'pouf_2', labelZh: '露台东侧圆坐墩', seatPos: [7.45, 0.32, 3.45], facing: [-0.4, -1], approach: [6.95, 3.05], layer: 'ground', mode: 'sit' },
];

export class RoomInteractions {
  private room: THREE.Object3D;
  private tweens: Tween[] = [];
  private basePos = new Map<string, THREE.Vector3>();
  private manifest: Record<string, unknown> = {};
  private inwardSign = new Map<string, number>();
  private openStates = {
    wardrobe: false,
    doorMain: false,
    doorTerrace: false,
    curtains: true,
    drawers: new Map<string, boolean>(),
    books: new Map<string, boolean>(),
  };
  private windChime = { angle: 0, vel: 0, active: false };
  private chairSwivel = { angle: 0, active: false };
  private swayNodes: Array<{ obj: THREE.Object3D; baseRot: THREE.Euler; phase: number }> = [];
  private chimeMeshes: THREE.Object3D[] = [];
  private waterSurface: THREE.Object3D | null = null;
  private bounces: Array<{ obj: THREE.Object3D; t: number; dur: number; base: THREE.Vector3; amp: number }> = [];

  constructor(room: THREE.Object3D, manifest?: Record<string, unknown>) {
    this.room = room;
    this.manifest = manifest || {};
    const names = [
      'door_main_leaf', 'door_terrace_leaf_1', 'door_terrace_leaf_2',
      'wardrobe_door_1', 'wardrobe_door_2', 'wardrobe_door_3', 'wardrobe_door_4',
      'desk_drawer_1', 'desk_drawer_2', 'nightstand_s_drawer',
      'curtain_sheer_1', 'curtain_sheer_2', 'desk_chair', 'desk_chair_swivel',
    ];
    for (let i = 1; i <= 24; i += 1) names.push(`book_${String(i).padStart(2, '0')}`);
    names.forEach((n) => {
      const o = this.room.getObjectByName(n);
      if (o) this.basePos.set(n, o.position.clone());
    });

    // Empirical inward swing direction for hinged doors
    const testDoor = (nodeName: string, roomFocusXZ: [number, number], manifestSign?: unknown) => {
      const o = this.room.getObjectByName(nodeName);
      if (!o) return;
      if (typeof manifestSign === 'number' && manifestSign !== 0) {
        this.inwardSign.set(nodeName, manifestSign > 0 ? 1 : -1);
        return;
      }
      o.updateMatrixWorld(true);
      const c0 = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
      const r0 = o.rotation.y;
      o.rotation.y = r0 + 0.35;
      o.updateMatrixWorld(true);
      const c1 = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
      o.rotation.y = r0;
      o.updateMatrixWorld(true);
      const toRoom = new THREE.Vector3(roomFocusXZ[0] - c0.x, 0, roomFocusXZ[1] - c0.z);
      const moved = new THREE.Vector3(c1.x - c0.x, 0, c1.z - c0.z);
      this.inwardSign.set(nodeName, moved.dot(toRoom) >= 0 ? 1 : -1);
    };

    const mDoors = (manifest?.doorSign && typeof manifest.doorSign === 'object' ? manifest.doorSign : {}) as Record<string, unknown>;
    testDoor('door_main_leaf', [-1.0, 2.4], mDoors.door_main_leaf);
    ['1', '2', '3', '4'].forEach((k) => testDoor(`wardrobe_door_${k}`, [-3.2, 2.7], mDoors[`wardrobe_door_${k}`]));

    const wc = this.room.getObjectByName('wind_chime_swing') || this.room.getObjectByName('wind_chime');
    if (wc) {
      this.chimeMeshes.push(wc);
      this.swayNodes.push({ obj: wc, baseRot: wc.rotation.clone(), phase: 0 });
    }

    this.waterSurface = this.room.getObjectByName('water_surface') || this.room.getObjectByName('water_basin') || null;

    // Gentle sway on hanging plants / string lights subtle
    const lights = this.room.getObjectByName('amber_string_lights');
    if (lights) this.swayNodes.push({ obj: lights, baseRot: lights.rotation.clone(), phase: 1.3 });
  }

  private animCfg(key: string): Record<string, unknown> {
    const a = this.manifest.animations;
    if (a && typeof a === 'object') {
      const sub = (a as Record<string, unknown>)[key];
      if (sub && typeof sub === 'object') return sub as Record<string, unknown>;
    }
    return {};
  }

  get isDoorTerraceOpen(): boolean {
    return this.openStates.doorTerrace;
  }

  private tweenProp(obj: THREE.Object3D, kind: 'rotation' | 'position' | 'scale', axis: 'x' | 'y' | 'z', to: number, dur = 0.8, onDone?: () => void) {
    const target = obj[kind] as THREE.Euler | THREE.Vector3;
    const tag = `${obj.uuid}:${kind}:${axis}`;
    for (let i = this.tweens.length - 1; i >= 0; i -= 1) {
      if ((this.tweens[i] as unknown as { tag?: string }).tag === tag) this.tweens.splice(i, 1);
    }
    const get = () => target[axis];
    const set = (v: number) => { target[axis] = v; };
    const tw: Tween & { tag?: string } = { get, set, from: get(), to, t: 0, dur: Math.max(0.05, dur), onDone, tag };
    this.tweens.push(tw);
  }

  toggleMainDoor(): boolean {
    this.openStates.doorMain = !this.openStates.doorMain;
    const leaf = this.room.getObjectByName('door_main_leaf');
    const anim = this.animCfg('door_main_leaf');
    const openAngle = typeof anim.openAngleY === 'number' ? anim.openAngleY : (this.inwardSign.get('door_main_leaf') ?? 1) * 1.28;
    if (leaf) this.tweenProp(leaf, 'rotation', 'y', this.openStates.doorMain ? openAngle : 0, 1.05);
    return this.openStates.doorMain;
  }

  toggleTerraceDoor(): boolean {
    this.openStates.doorTerrace = !this.openStates.doorTerrace;
    const l1 = this.room.getObjectByName('door_terrace_leaf_1');
    const l2 = this.room.getObjectByName('door_terrace_leaf_2');
    const b1 = this.basePos.get('door_terrace_leaf_1');
    const b2 = this.basePos.get('door_terrace_leaf_2');
    const leavesCfg = this.animCfg('door_terrace_leaves');
    const l1c = leavesCfg.door_terrace_leaf_1 as Record<string, unknown> | undefined;
    const l2c = leavesCfg.door_terrace_leaf_2 as Record<string, unknown> | undefined;
    const z1Closed = typeof l1c?.closedZ === 'number' ? l1c.closedZ : (b1?.z ?? 0.15);
    const z1Open = typeof l1c?.openZ === 'number' ? l1c.openZ : z1Closed - 1.45;
    const z2Closed = typeof l2c?.closedZ === 'number' ? l2c.closedZ : (b2?.z ?? 1.65);
    const z2Open = typeof l2c?.openZ === 'number' ? l2c.openZ : z2Closed + 1.45;
    if (l1) this.tweenProp(l1, 'position', 'z', this.openStates.doorTerrace ? z1Open : z1Closed, 1.2);
    if (l2) this.tweenProp(l2, 'position', 'z', this.openStates.doorTerrace ? z2Open : z2Closed, 1.2);
    return this.openStates.doorTerrace;
  }

  toggleWardrobe(forceOpen?: boolean): boolean {
    this.openStates.wardrobe = forceOpen ?? !this.openStates.wardrobe;
    const targetOpen = this.openStates.wardrobe;
    ['1', '2', '3', '4'].forEach((k, idx) => {
      const name = `wardrobe_door_${k}`;
      const leaf = this.room.getObjectByName(name);
      const angles = this.animCfg('wardrobe_doors').angles;
      const angleCfg = angles && typeof angles === 'object' ? (angles as Record<string, unknown>)[name] : undefined;
      const sign = this.inwardSign.get(name) ?? (idx % 2 === 0 ? 1 : -1);
      const targetAngle = typeof angleCfg === 'number' ? angleCfg : sign * 1.13;
      if (leaf) this.tweenProp(leaf, 'rotation', 'y', targetOpen ? targetAngle : 0, 0.95 + idx * 0.08);
    });
    const glow = this.room.getObjectByName('wardrobe_inner_glow');
    if (glow) {
      glow.visible = targetOpen;
      glow.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach((m) => {
            const sm = m as THREE.MeshStandardMaterial;
            if ('emissiveIntensity' in sm) sm.emissiveIntensity = targetOpen ? 2.4 : 0.0;
          });
        }
      });
    }
    return targetOpen;
  }

  get isWardrobeOpen(): boolean {
    return this.openStates.wardrobe;
  }

  toggleDrawer(name: string): boolean {
    const node = this.room.getObjectByName(name);
    const base = this.basePos.get(name);
    if (!node || !base) return false;
    const next = !(this.openStates.drawers.get(name) || false);
    this.openStates.drawers.set(name, next);
    const drawersCfg = this.animCfg('drawers');
    const dc = drawersCfg[name] as Record<string, unknown> | undefined;
    const dOff = Array.isArray(dc?.offset) ? (dc.offset as unknown[]) : null;
    const travel = dOff && typeof dOff[0] === 'number' ? dOff[0] : (name.startsWith('desk_') ? -0.24 : 0.22);
    this.tweenProp(node, 'position', 'x', base.x + (next ? travel : 0), 0.65);
    return next;
  }

  pullBook(name: string): boolean {
    const book = name === 'bookshelf_main' ? this.room.getObjectByName('book_03') : this.room.getObjectByName(name);
    if (!book) return false;
    const key = book.name;
    const base = this.basePos.get(key) || book.position.clone();
    if (!this.basePos.has(key)) this.basePos.set(key, base.clone());
    const next = !(this.openStates.books.get(key) || false);
    this.openStates.books.set(key, next);
    this.tweenProp(book, 'position', 'z', base.z + (next ? -0.18 : 0), 0.5);
    this.tweenProp(book, 'rotation', 'x', next ? -0.2 : 0, 0.5);
    if (next) {
      // Auto re-shelve gently after 3.2s
      const restoreAt = performance.now() + 3200;
      setTimeout(() => {
        if (performance.now() >= restoreAt - 60 && this.openStates.books.get(key)) {
          this.openStates.books.set(key, false);
          this.tweenProp(book, 'position', 'z', base.z, 0.6);
          this.tweenProp(book, 'rotation', 'x', 0, 0.6);
        }
      }, 3250);
    }
    return next;
  }

  toggleCurtains(): boolean {
    this.openStates.curtains = !this.openStates.curtains;
    const tParam = this.openStates.curtains ? 0 : 1; // manifest: t=0 open gathered, t=1 closed
    const curtainsCfg = this.manifest.curtains && typeof this.manifest.curtains === 'object' ? (this.manifest.curtains as Record<string, unknown>) : {};
    ['curtain_sheer_1', 'curtain_sheer_2'].forEach((name) => {
      const c = this.room.getObjectByName(name);
      const base = this.basePos.get(name);
      if (!c || !base) return;
      const cfg = curtainsCfg[name] as Record<string, unknown> | undefined;
      const off = Array.isArray(cfg?.closeOffsetThree) ? (cfg.closeOffsetThree as unknown[]) : [];
      const ox = typeof off[0] === 'number' ? off[0] : 0;
      const oz = typeof off[2] === 'number' ? off[2] : 0;
      this.tweenProp(c, 'position', 'x', base.x + ox * tParam, 1.3);
      this.tweenProp(c, 'position', 'z', base.z + oz * tParam, 1.3);
    });
    return this.openStates.curtains;
  }

  get areCurtainsOpen(): boolean {
    return this.openStates.curtains;
  }

  swingWindChime(strength = 1) {
    this.windChime.vel += 3.4 * strength;
    this.windChime.active = true;
  }

  spinChair() {
    this.chairSwivel.active = true;
  }

  bouncyScale(name: string, amount = 0.1) {
    const o = this.room.getObjectByName(name);
    if (!o) return;
    this.bounces = this.bounces.filter((b) => b.obj !== o);
    this.bounces.push({ obj: o, t: 0, dur: 0.85, base: o.scale.clone(), amp: amount });
  }

  getWaterSurface(): THREE.Object3D | null {
    return this.waterSurface;
  }

  resetAll() {
    this.openStates.wardrobe = false;
    this.openStates.doorMain = false;
    this.openStates.doorTerrace = false;
    this.openStates.curtains = true;
    this.toggleWardrobe(false);
    if (this.openStates.doorMain) this.toggleMainDoor();
    const leaf = this.room.getObjectByName('door_main_leaf');
    if (leaf) this.tweenProp(leaf, 'rotation', 'y', 0, 0.7);
    const l1 = this.room.getObjectByName('door_terrace_leaf_1');
    const l2 = this.room.getObjectByName('door_terrace_leaf_2');
    const b1 = this.basePos.get('door_terrace_leaf_1');
    const b2 = this.basePos.get('door_terrace_leaf_2');
    if (l1 && b1) this.tweenProp(l1, 'position', 'z', b1.z, 0.7);
    if (l2 && b2) this.tweenProp(l2, 'position', 'z', b2.z, 0.7);
    ['curtain_sheer_1', 'curtain_sheer_2'].forEach((name) => {
      const c = this.room.getObjectByName(name);
      const base = this.basePos.get(name);
      if (!c || !base) return;
      this.tweenProp(c, 'position', 'x', base.x, 0.9);
      this.tweenProp(c, 'position', 'z', base.z, 0.9);
    });
  }

  update(dt: number, elapsed: number) {
    for (let i = this.tweens.length - 1; i >= 0; i -= 1) {
      const tw = this.tweens[i];
      tw.t += dt;
      const p = Math.min(1, tw.t / tw.dur);
      tw.set(tw.from + (tw.to - tw.from) * easeInOutCubic(p));
      if (p >= 1) {
        this.tweens.splice(i, 1);
        tw.onDone?.();
      }
    }

    if (this.windChime.active || Math.abs(this.windChime.angle) > 0.001) {
      // Damped pendulum: ζ ≈ 0.12 for glass chime long ring decay
      const omega = 6.2;
      const zeta = 0.09;
      const acc = -omega * omega * this.windChime.angle - 2 * zeta * omega * this.windChime.vel;
      this.windChime.vel += acc * dt;
      this.windChime.angle += this.windChime.vel * dt;
      this.windChime.angle = Math.max(-0.42, Math.min(0.42, this.windChime.angle));
      for (const obj of this.chimeMeshes) {
        obj.rotation.z = this.windChime.angle;
        obj.rotation.x = Math.sin(elapsed * 2.2) * this.windChime.angle * 0.35;
      }
      if (Math.abs(this.windChime.angle) < 0.0005 && Math.abs(this.windChime.vel) < 0.001) {
        this.windChime.active = false;
      }
    }

    if (this.chairSwivel.active) {
      const c = this.room.getObjectByName('desk_chair_swivel') || this.room.getObjectByName('desk_chair');
      if (c) {
        this.chairSwivel.angle += dt * 3.2;
        c.rotation.y = Math.sin(this.chairSwivel.angle) * 0.55;
        if (this.chairSwivel.angle > Math.PI * 2) {
          this.chairSwivel.angle = 0;
          this.chairSwivel.active = false;
          this.tweenProp(c, 'rotation', 'y', 0, 0.5);
        }
      } else {
        this.chairSwivel.active = false;
      }
    }

    for (let i = this.bounces.length - 1; i >= 0; i -= 1) {
      const b = this.bounces[i];
      b.t += dt;
      if (b.t >= b.dur) {
        b.obj.scale.copy(b.base);
        this.bounces.splice(i, 1);
        continue;
      }
      const p = b.t / b.dur;
      const wave = Math.sin(p * Math.PI * 4) * Math.exp(-p * 4) * b.amp;
      b.obj.scale.set(b.base.x * (1 - wave * 0.6), b.base.y * (1 + wave), b.base.z * (1 - wave * 0.6));
    }

    // Subtle ambient breeze on chime and hanging lights
    this.swayNodes.forEach((s, idx) => {
      if (this.windChime.active && idx === 0) return;
      s.obj.rotation.z = s.baseRot.z + Math.sin(elapsed * 0.9 + s.phase) * 0.025;
    });
  }
}
