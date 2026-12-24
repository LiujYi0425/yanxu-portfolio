import * as THREE from 'three';

interface Particle {
  alive: boolean;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  g: number; drag: number;
  age: number; life: number;
  size: number;
  r: number; gcol: number; b: number;
  alpha: number;
  cx: number; cy: number; cz: number;
  attract: number; swirl: number;
  shrink: boolean;
}

interface ActiveGroup {
  id: number;
  type: string;
  group: THREE.Group;
  age: number;
  life: number;
  materials: THREE.Material[];
  ownedGeometries: THREE.BufferGeometry[];
  update: (t: number, dt: number, elapsed: number) => void;
}

export interface ArtifactRecord {
  id: string;
  root: THREE.Group;
  phase: number;
  baseY: number;
}

export interface ScopeItem {
  id: string;
  center: [number, number, number];
  radius: number;
}

function easeOutBack(x: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const t = Math.max(0, Math.min(1, x)) - 1;
  return 1 + c3 * t * t * t + c1 * t * t;
}

function hexToRgb(hex: string): [number, number, number] {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
}

export class WorldFx {
  private scene: THREE.Scene;
  private maxParticles = 7200;
  private particles: Particle[] = [];
  private cursor = 0;
  private alphaCursor = 0;
  private addGeo: THREE.BufferGeometry;
  private alphaGeo: THREE.BufferGeometry;
  private addMat: THREE.ShaderMaterial;
  private alphaMat: THREE.ShaderMaterial;
  private addPositions = new Float32Array(this.maxParticles * 3);
  private addColors = new Float32Array(this.maxParticles * 3);
  private addSizes = new Float32Array(this.maxParticles);
  private addAlphas = new Float32Array(this.maxParticles);
  private alphaPositions = new Float32Array(this.maxParticles * 3);
  private alphaColors = new Float32Array(this.maxParticles * 3);
  private alphaSizes = new Float32Array(this.maxParticles);
  private alphaAlphas = new Float32Array(this.maxParticles);
  private alphaParticles: Particle[] = [];
  private active: ActiveGroup[] = [];
  private nextGroupId = 1;
  private geometries = new Map<string, THREE.BufferGeometry>();
  private artifacts = new Map<string, ArtifactRecord>();
  private scopeGroup = new THREE.Group();
  private scopeVisible = false;
  private hoverRing: THREE.Mesh;
  private pathGroup = new THREE.Group();
  private beacon: THREE.Group | null = null;
  private beaconAge = 0;
  private waterRipples: Array<{ mesh: THREE.Mesh; age: number; life: number; maxR: number }> = [];
  private loader = new THREE.TextureLoader();
  private history: Array<{ type: string; t: number }> = [];

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    for (let i = 0; i < this.maxParticles; i += 1) {
      this.particles.push({ alive: false, x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, g: 0, drag: 0, age: 0, life: 1, size: 1, r: 1, gcol: 1, b: 1, alpha: 0, cx: 0, cy: 0, cz: 0, attract: 0, swirl: 0, shrink: true });
      this.alphaParticles.push({ alive: false, x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, g: 0, drag: 0, age: 0, life: 1, size: 1, r: 1, gcol: 1, b: 1, alpha: 0, cx: 0, cy: 0, cz: 0, attract: 0, swirl: 0, shrink: false });
    }
    const buildPool = (pos: Float32Array, col: Float32Array, size: Float32Array, alpha: Float32Array, additive: boolean) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
      geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
      const mat = new THREE.ShaderMaterial({
        uniforms: { uScale: { value: Math.min(2, window.devicePixelRatio || 1) } },
        vertexShader: `
          attribute float aSize;
          attribute float aAlpha;
          uniform float uScale;
          varying vec3 vColor;
          varying float vAlpha;
          void main() {
            vColor = color;
            vAlpha = aAlpha;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = clamp(aSize * uScale * (260.0 / max(0.2, -mv.z)), 0.0, 96.0);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          varying vec3 vColor;
          varying float vAlpha;
          void main() {
            vec2 uv = gl_PointCoord - vec2(0.5);
            float d = length(uv);
            if (d > 0.5 || vAlpha <= 0.002) discard;
            float core = exp(-d * d * 26.0);
            float glow = exp(-d * d * 7.0) * 0.5;
            float a = (core + glow) * vAlpha;
            gl_FragColor = vec4(vColor * (0.75 + core * 1.1), a);
          }
        `,
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      });
      const points = new THREE.Points(geo, mat);
      points.frustumCulled = false;
      points.renderOrder = additive ? 12 : 11;
      this.scene.add(points);
      return { geo, mat };
    };
    const add = buildPool(this.addPositions, this.addColors, this.addSizes, this.addAlphas, true);
    this.addGeo = add.geo;
    this.addMat = add.mat;
    const alp = buildPool(this.alphaPositions, this.alphaColors, this.alphaSizes, this.alphaAlphas, false);
    this.alphaGeo = alp.geo;
    this.alphaMat = alp.mat;

    this.scene.add(this.scopeGroup, this.pathGroup);
    this.hoverRing = new THREE.Mesh(
      new THREE.RingGeometry(0.78, 0.92, 64),
      new THREE.MeshBasicMaterial({ color: 0xffdca8, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.hoverRing.visible = false;
    this.hoverRing.renderOrder = 8;
    this.scene.add(this.hoverRing);
  }

  setPixelRatio(dpr: number) {
    this.addMat.uniforms.uScale.value = Math.min(2, dpr);
    this.alphaMat.uniforms.uScale.value = Math.min(2, dpr);
  }

  private geo(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
    let g = this.geometries.get(key);
    if (!g) {
      g = make();
      this.geometries.set(key, g);
    }
    return g;
  }

  private emit(opts: {
    x: number; y: number; z: number;
    vx?: number; vy?: number; vz?: number;
    color: [number, number, number] | string;
    life?: number; size?: number; alpha?: number;
    g?: number; drag?: number;
    cx?: number; cy?: number; cz?: number;
    attract?: number; swirl?: number;
    alphaBlend?: boolean;
    shrink?: boolean;
  }) {
    const pool = opts.alphaBlend ? this.alphaParticles : this.particles;
    const idx = opts.alphaBlend ? this.alphaCursor : this.cursor;
    if (opts.alphaBlend) this.alphaCursor = (this.alphaCursor + 1) % this.maxParticles;
    else this.cursor = (this.cursor + 1) % this.maxParticles;
    const p = pool[idx];
    p.alive = true;
    p.x = opts.x; p.y = opts.y; p.z = opts.z;
    p.vx = opts.vx ?? 0; p.vy = opts.vy ?? 0; p.vz = opts.vz ?? 0;
    p.g = opts.g ?? 0; p.drag = opts.drag ?? 0.4;
    p.age = 0; p.life = opts.life ?? 1.8;
    p.size = opts.size ?? 0.09; p.alpha = opts.alpha ?? 0.95;
    if (typeof opts.color === 'string') {
      const [r, g, b] = hexToRgb(opts.color);
      p.r = r; p.gcol = g; p.b = b;
    } else {
      p.r = opts.color[0]; p.gcol = opts.color[1]; p.b = opts.color[2];
    }
    p.cx = opts.cx ?? opts.x; p.cy = opts.cy ?? opts.y; p.cz = opts.cz ?? opts.z;
    p.attract = opts.attract ?? 0;
    p.swirl = opts.swirl ?? 0;
    p.shrink = opts.shrink ?? true;
  }

  private burst(pos: THREE.Vector3, color: string, count: number, speed: number, size = 0.09, life = 1.5, g = -1.2) {
    const rgb = hexToRgb(color);
    const warm = hexToRgb('#FFE6B8');
    for (let i = 0; i < count; i += 1) {
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      const s = speed * (0.35 + Math.random() * 0.85);
      const c = i % 4 === 0 ? warm : rgb;
      this.emit({
        x: pos.x, y: pos.y, z: pos.z,
        vx: Math.sin(ph) * Math.cos(th) * s,
        vy: Math.cos(ph) * s * 0.9 + speed * 0.3,
        vz: Math.sin(ph) * Math.sin(th) * s,
        color: c, size: size * (0.6 + Math.random() * 0.8), life: life * (0.65 + Math.random() * 0.6), g, drag: 1.1,
      });
    }
  }

  private makeGroup(pos: THREE.Vector3): { group: THREE.Group; materials: THREE.Material[]; ownedGeometries: THREE.BufferGeometry[] } {
    const group = new THREE.Group();
    group.position.copy(pos);
    this.scene.add(group);
    return { group, materials: [], ownedGeometries: [] };
  }

  private track(mat: THREE.Material, arr: THREE.Material[]): THREE.Material {
    arr.push(mat);
    return mat;
  }

  spawn(type: string, posArr: [number, number, number] | THREE.Vector3, colorHex = '#F3B4D9', intensity = 1): string {
    const pos = Array.isArray(posArr) ? new THREE.Vector3(posArr[0], posArr[1], posArr[2]) : posArr.clone();
    const { group, materials, ownedGeometries } = this.makeGroup(pos);
    const k = Math.max(0.35, Math.min(2.5, intensity));
    let update: ActiveGroup['update'] = () => {};
    const glowMat = (color: string, opacity = 0.75) => this.track(new THREE.MeshBasicMaterial({
      color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
    }), materials) as THREE.MeshBasicMaterial;
    const physMat = (color: string, metalness = 0.3, roughness = 0.12) => this.track(new THREE.MeshPhysicalMaterial({
      color, metalness, roughness, clearcoat: 1, iridescence: 0.9, iridescenceIOR: 1.4, emissive: new THREE.Color(color).multiplyScalar(0.18),
    }), materials);

    const accent = colorHex || '#F3B4D9';
    const gold = '#F6D294';
    const cyan = '#8CE0D8';
    const violet = '#B49CFF';

    switch (type) {
      case 'liquid-rise': {
        const colGeo = this.geo('liquid-col', () => new THREE.CylinderGeometry(0.22, 0.46, 1.7, 32, 12, true));
        const colMat = this.track(new THREE.MeshPhysicalMaterial({
          color: accent, roughness: 0.05, metalness: 0.08, transmission: 0.5, thickness: 0.4, transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false, emissive: new THREE.Color(accent).multiplyScalar(0.2),
        }), materials) as THREE.MeshPhysicalMaterial;
        const col = new THREE.Mesh(colGeo, colMat);
        col.position.y = 0.65;
        group.add(col);
        const blobs: THREE.Mesh[] = [];
        const sGeo = this.geo('blob-sphere', () => new THREE.SphereGeometry(0.14, 20, 14));
        for (let i = 0; i < 7; i += 1) {
          const b = new THREE.Mesh(sGeo, colMat);
          blobs.push(b);
          group.add(b);
        }
        for (let i = 0; i < Math.round(90 * k); i += 1) {
          const a = Math.random() * Math.PI * 2;
          const r = 0.25 + Math.random() * 0.55;
          this.emit({
            x: pos.x + Math.cos(a) * r, y: pos.y + Math.random() * 0.2, z: pos.z + Math.sin(a) * r,
            vx: Math.cos(a + 1.4) * 0.35, vy: 1.3 + Math.random() * 1.4, vz: Math.sin(a + 1.4) * 0.35,
            color: i % 3 === 0 ? cyan : accent, size: 0.1 * k, life: 1.7 + Math.random() * 1.2, g: -0.5, drag: 0.5,
            cx: pos.x, cy: pos.y, cz: pos.z, swirl: 1.6,
          });
        }
        update = (t, dt, elapsed) => {
          const s = Math.min(1, t / 0.6);
          col.scale.set(0.4 + 0.6 * s * (1 + 0.08 * Math.sin(elapsed * 7)), Math.max(0.05, s * Math.sin(Math.min(1, t / 2.4) * Math.PI * 0.85)), 0.4 + 0.6 * s);
          col.rotation.y += dt * 1.2;
          blobs.forEach((b, i) => {
            const a = elapsed * 2.2 + i * 0.9;
            b.position.set(Math.cos(a) * (0.22 + i * 0.05), ((t * (0.7 + i * 0.11) + i * 0.2) % 1.8), Math.sin(a) * (0.22 + i * 0.05));
            const sc = 0.7 + 0.45 * Math.sin(elapsed * 5 + i);
            b.scale.set(sc, sc * 1.25, sc);
          });
          colMat.opacity = Math.max(0, Math.min(0.65, (1 - Math.max(0, t - 2.2) / 1.2) * 0.62));
        };
        break;
      }
      case 'droplet-bloom': {
        for (let i = 0; i < Math.round(120 * k); i += 1) {
          const a = Math.random() * Math.PI * 2;
          const s = (0.8 + Math.random() * 2.2) * k;
          this.emit({
            x: pos.x, y: pos.y + 0.15, z: pos.z,
            vx: Math.cos(a) * s * 0.55, vy: 1.6 + Math.random() * 2.8 * k, vz: Math.sin(a) * s * 0.55,
            color: i % 3 === 0 ? '#D8FCFF' : '#6CD4F2', size: 0.095 * k, life: 1.8 + Math.random(), g: -4.6, drag: 0.2,
          });
        }
        const ringGeo = this.geo('unit-ring', () => new THREE.RingGeometry(0.85, 1, 64));
        const rings: THREE.Mesh[] = [];
        for (let i = 0; i < 3; i += 1) {
          const r = new THREE.Mesh(ringGeo, glowMat(i % 2 ? cyan : accent, 0.7));
          r.rotation.x = -Math.PI / 2;
          group.add(r);
          rings.push(r);
        }
        update = (t) => {
          rings.forEach((r, i) => {
            const p = Math.max(0, Math.min(1, (t - i * 0.24) / 1.5));
            const rad = 0.12 + p * 2.1 * k;
            r.scale.set(rad, rad, 1);
            (r.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - p) * 0.65);
          });
        };
        break;
      }
      case 'particle-swarm': {
        for (let i = 0; i < Math.round(260 * k); i += 1) {
          const th = Math.random() * Math.PI * 2;
          const ph = Math.acos(2 * Math.random() - 1);
          const r = 1.7 + Math.random() * 1.8;
          this.emit({
            x: pos.x + Math.sin(ph) * Math.cos(th) * r, y: pos.y + Math.cos(ph) * r, z: pos.z + Math.sin(ph) * Math.sin(th) * r,
            color: i % 3 === 0 ? gold : (i % 3 === 1 ? accent : cyan), size: 0.085, life: 2.8, g: 0, drag: 0.9,
            cx: pos.x, cy: pos.y, cz: pos.z, attract: 5.5,
          });
        }
        break;
      }
      case 'prism-shatter': {
        const shardGeo = this.geo('shard', () => new THREE.OctahedronGeometry(0.13, 0));
        const shards: Array<{ m: THREE.Mesh; dir: THREE.Vector3; rot: THREE.Vector3 }> = [];
        for (let i = 0; i < Math.round(24 * k); i += 1) {
          const m = new THREE.Mesh(shardGeo, physMat([accent, gold, cyan, violet][i % 4], 0.38, 0.08));
          m.scale.set(0.6, 1.7, 0.6);
          const th = (i / 24) * Math.PI * 2 + Math.random() * 0.2;
          const dir = new THREE.Vector3(Math.cos(th), (Math.random() - 0.2) * 1.2, Math.sin(th)).normalize();
          shards.push({ m, dir, rot: new THREE.Vector3(Math.random() * 4, Math.random() * 5, Math.random() * 3) });
          group.add(m);
        }
        update = (t, dt) => {
          const spread = t < 1.4 ? (1 - Math.pow(1 - t / 1.4, 3)) * 1.45 : Math.max(0, (2.8 - t) / 1.4) * 1.45;
          shards.forEach((s) => {
            s.m.position.copy(s.dir).multiplyScalar(0.12 + spread * k);
            s.m.rotation.x += s.rot.x * dt;
            s.m.rotation.y += s.rot.y * dt;
          });
        };
        break;
      }
      case 'ripple-expand': {
        const ringGeo = this.geo('unit-ring', () => new THREE.RingGeometry(0.85, 1, 64));
        const rings: THREE.Mesh[] = [];
        for (let i = 0; i < 6; i += 1) {
          const r = new THREE.Mesh(ringGeo, glowMat(i % 2 ? accent : cyan, 0.6));
          r.rotation.x = -Math.PI / 2;
          group.add(r);
          rings.push(r);
        }
        update = (t, _dt, elapsed) => {
          rings.forEach((r, i) => {
            const p = ((t * 0.65 - i * 0.15) % 1 + 1) % 1;
            const rad = 0.15 + p * 2.8 * k;
            r.scale.set(rad, rad, 1);
            r.position.y = Math.sin(elapsed * 2 + i) * 0.03;
            (r.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - p) * 0.6);
          });
        };
        break;
      }
      case 'ribbon-unfurl': {
        const ribbons: THREE.Mesh[] = [];
        for (let r = 0; r < 4; r += 1) {
          const segs = 70;
          const verts: number[] = [];
          const indices: number[] = [];
          const cols: number[] = [];
          const c1 = new THREE.Color([accent, gold, cyan, violet][r]);
          const c2 = new THREE.Color('#FFF3D6');
          for (let i = 0; i <= segs; i += 1) {
            const u = i / segs;
            const a = u * Math.PI * 3.6 + r * (Math.PI / 2);
            const rad = 0.3 + u * 0.85;
            const x = Math.cos(a) * rad;
            const y = u * 2.1;
            const z = Math.sin(a) * rad;
            const w = 0.075 * Math.sin(u * Math.PI);
            verts.push(x - w, y, z, x + w, y, z);
            const cc = c1.clone().lerp(c2, u);
            cols.push(cc.r, cc.g, cc.b, cc.r, cc.g, cc.b);
            if (i < segs) {
              const b = i * 2;
              indices.push(b, b + 1, b + 3, b, b + 3, b + 2);
            }
          }
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
          geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
          geo.setIndex(indices);
          geo.computeVertexNormals();
          ownedGeometries.push(geo);
          const mat = this.track(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }), materials);
          const mesh = new THREE.Mesh(geo, mat);
          group.add(mesh);
          ribbons.push(mesh);
        }
        update = (t, dt) => {
          const s = easeOutBack(t / 1.1);
          ribbons.forEach((m, i) => {
            m.scale.setScalar(Math.max(0.01, s));
            m.rotation.y += dt * (0.8 + i * 0.15);
            (m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.85 * (1 - Math.max(0, t - 2.2)));
          });
        };
        break;
      }
      case 'levitate-zoom': {
        const ringGeo = this.geo('torus-ring', () => new THREE.TorusGeometry(0.65, 0.018, 10, 80));
        const r1 = new THREE.Mesh(ringGeo, glowMat(gold, 0.85));
        const r2 = new THREE.Mesh(ringGeo, glowMat(accent, 0.8));
        r2.scale.setScalar(0.75);
        group.add(r1, r2);
        const cone = new THREE.Mesh(
          this.geo('halo-cone', () => new THREE.CylinderGeometry(0.22, 0.75, 2.1, 32, 1, true)),
          glowMat(gold, 0.12),
        );
        cone.position.y = 0.4;
        group.add(cone);
        for (let i = 0; i < Math.round(80 * k); i += 1) {
          const a = Math.random() * Math.PI * 2;
          const r = Math.random() * 0.8;
          this.emit({
            x: pos.x + Math.cos(a) * r, y: pos.y - 0.4 + Math.random() * 0.5, z: pos.z + Math.sin(a) * r,
            vx: 0, vy: 0.8 + Math.random() * 1.2, vz: 0, color: i % 2 ? gold : accent, size: 0.08, life: 2.2, g: 0.2, drag: 0.4,
          });
        }
        update = (t, _dt, elapsed) => {
          r1.rotation.set(Math.PI / 2 + Math.sin(elapsed) * 0.35, t * 1.8, 0);
          r2.rotation.set(Math.PI / 2 - Math.cos(elapsed) * 0.35, -t * 2.2, 0);
          group.position.y = pos.y + Math.sin(elapsed * 2.5) * 0.08;
        };
        break;
      }
      case 'crystal-grow': {
        const bodyGeo = this.geo('crystal-body', () => new THREE.CylinderGeometry(0.07, 0.1, 0.55, 6));
        const tipGeo = this.geo('crystal-tip', () => new THREE.ConeGeometry(0.07, 0.24, 6));
        const crystals: THREE.Group[] = [];
        for (let i = 0; i < 9; i += 1) {
          const cg = new THREE.Group();
          const mat = physMat([accent, cyan, violet][i % 3], 0.25, 0.07);
          const body = new THREE.Mesh(bodyGeo, mat);
          const tip = new THREE.Mesh(tipGeo, mat);
          tip.position.y = 0.39;
          body.position.y = 0.275;
          cg.add(body, tip);
          const a = (i / 8) * Math.PI * 2;
          const dist = i === 0 ? 0 : 0.32 + (i % 2) * 0.12;
          cg.position.set(Math.cos(a) * dist, 0, Math.sin(a) * dist);
          if (i > 0) cg.rotation.set(Math.sin(a) * 0.42, a, -Math.cos(a) * 0.42);
          cg.scale.setScalar(0.001);
          cg.scale.multiplyScalar(i === 0 ? 1.5 : 0.75 + (i % 3) * 0.2);
          group.add(cg);
          crystals.push(cg);
        }
        this.burst(pos, cyan, 40, 1.3, 0.08, 1.8, -0.8);
        update = (t, dt, elapsed) => {
          crystals.forEach((c, i) => {
            const p = Math.max(0, Math.min(1, (t - i * 0.055) / 0.85));
            const s = easeOutBack(p) * (i === 0 ? 1.5 : 0.75 + (i % 3) * 0.2);
            c.scale.set(s, s * (0.9 + 0.1 * Math.sin(elapsed * 3 + i)), s);
          });
          group.rotation.y += dt * 0.7;
        };
        break;
      }
      case 'ink-wash': {
        for (let i = 0; i < Math.round(75 * k); i += 1) {
          const a = Math.random() * Math.PI * 2;
          const r = Math.random() * 0.45;
          this.emit({
            x: pos.x + Math.cos(a) * r, y: pos.y + (Math.random() - 0.5) * 0.4, z: pos.z + Math.sin(a) * r,
            vx: Math.cos(a) * (0.3 + Math.random() * 0.8), vy: 0.15 + Math.random() * 0.5, vz: Math.sin(a) * (0.3 + Math.random() * 0.8),
            color: i % 2 ? '#3B245E' : '#6C3D82', size: 0.62 * k, life: 2.4 + Math.random(), g: 0.08, drag: 1.4,
            alpha: 0.55, alphaBlend: true, shrink: false,
          });
        }
        for (let i = 0; i < 50; i += 1) {
          const a = Math.random() * Math.PI * 2;
          this.emit({
            x: pos.x, y: pos.y, z: pos.z, vx: Math.cos(a) * 1.4, vy: (Math.random() - 0.2) * 1.2, vz: Math.sin(a) * 1.4,
            color: gold, size: 0.07, life: 2.2, drag: 1.2, g: -0.3,
          });
        }
        break;
      }
      case 'meteor-fall': {
        const streakGeo = this.geo('streak-box', () => new THREE.BoxGeometry(0.025, 0.025, 0.85));
        const streakMat = glowMat(gold, 0.95);
        const streaks: Array<{ m: THREE.Mesh; dir: THREE.Vector3; offset: number; speed: number; origin: THREE.Vector3 }> = [];
        for (let i = 0; i < Math.round(22 * k); i += 1) {
          const m = new THREE.Mesh(streakGeo, streakMat);
          const dir = new THREE.Vector3((Math.random() - 0.5) * 0.8, -1, (Math.random() - 0.5) * 0.8).normalize();
          m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
          const origin = new THREE.Vector3(pos.x + (Math.random() - 0.5) * 4.5, pos.y + 2.4 + Math.random() * 2.4, pos.z + (Math.random() - 0.5) * 4.5);
          group.add(m);
          streaks.push({ m, dir, offset: Math.random() * 0.9, speed: 5 + Math.random() * 4, origin });
        }
        update = (t) => {
          streaks.forEach((s) => {
            const localT = Math.max(0, t - s.offset);
            const dist = localT * s.speed;
            s.m.position.copy(s.origin).addScaledVector(s.dir, dist).sub(pos);
            s.m.visible = dist < 5.8;
            if (localT > 0 && localT < 0.8) {
              const wp = s.m.position.clone().add(pos);
              this.emit({ x: wp.x, y: wp.y, z: wp.z, color: accent, size: 0.08, life: 0.45, g: 0, drag: 1 });
            }
          });
        };
        break;
      }
      case 'aurora-curtain': {
        const sheets: Array<{ m: THREE.Mesh; base: Float32Array; phase: number }> = [];
        for (let s = 0; s < 3; s += 1) {
          const geo = new THREE.PlaneGeometry(2.8, 1.9, 36, 10);
          const cols: number[] = [];
          const cBottom = new THREE.Color('#6EF2CF');
          const cMid = new THREE.Color(accent);
          const cTop = new THREE.Color(violet);
          const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
          for (let i = 0; i < posAttr.count; i += 1) {
            const v = (posAttr.getY(i) + 1.3) / 2.6;
            const c = v < 0.5 ? cBottom.clone().lerp(cMid, v * 2) : cMid.clone().lerp(cTop, (v - 0.5) * 2);
            cols.push(c.r, c.g, c.b);
          }
          geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
          ownedGeometries.push(geo);
          const mat = this.track(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }), materials);
          const m = new THREE.Mesh(geo, mat);
          m.position.y = 1.25;
          m.rotation.y = (s / 3) * Math.PI;
          m.translateZ(s * 0.18 - 0.2);
          group.add(m);
          sheets.push({ m, base: new Float32Array(posAttr.array as ArrayLike<number>), phase: s * 1.7 });
        }
        update = (_t, _dt, elapsed) => {
          sheets.forEach((sh) => {
            const attr = sh.m.geometry.getAttribute('position') as THREE.BufferAttribute;
            for (let i = 0; i < attr.count; i += 1) {
              const bx = sh.base[i * 3];
              const by = sh.base[i * 3 + 1];
              attr.setZ(i, Math.sin(bx * 2.2 + elapsed * 2.4 + sh.phase) * 0.22 + Math.cos(by * 2.5 + elapsed * 1.6) * 0.12);
            }
            attr.needsUpdate = true;
          });
        };
        break;
      }
      case 'vortex-swirl': {
        const torusGeo = this.geo('torus-ring', () => new THREE.TorusGeometry(0.65, 0.018, 10, 80));
        const t1 = new THREE.Mesh(torusGeo, glowMat(accent, 0.75));
        const t2 = new THREE.Mesh(torusGeo, glowMat(gold, 0.7));
        t1.rotation.x = Math.PI / 2.4;
        t2.rotation.x = Math.PI / 1.8;
        group.add(t1, t2);
        for (let i = 0; i < Math.round(240 * k); i += 1) {
          const a = Math.random() * Math.PI * 2;
          const r = 0.3 + Math.random() * 1.9;
          this.emit({
            x: pos.x + Math.cos(a) * r, y: pos.y + (Math.random() - 0.5) * 0.9, z: pos.z + Math.sin(a) * r,
            color: i % 3 === 0 ? gold : accent, size: 0.09, life: 2.6 + Math.random() * 0.6, g: 0, drag: 0.05,
            cx: pos.x, cy: pos.y, cz: pos.z, swirl: 3.2, attract: 0.55,
          });
        }
        update = (t, dt) => {
          t1.rotation.z += dt * 2.2;
          t2.rotation.z -= dt * 1.8;
          t1.scale.setScalar(Math.max(0.1, 1 + 0.15 * Math.sin(t * 4)));
        };
        break;
      }
      case 'petal-storm': {
        const petalGeo = this.geo('petal', () => new THREE.CircleGeometry(0.055, 6));
        const petalMat = this.track(new THREE.MeshBasicMaterial({ color: '#FFBBD8', side: THREE.DoubleSide, transparent: true, opacity: 0.92 }), materials) as THREE.MeshBasicMaterial;
        const count = Math.round(110 * k);
        const inst = new THREE.InstancedMesh(petalGeo, petalMat, count);
        inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        const seeds: Array<{ a: number; r: number; y: number; sp: number }> = [];
        for (let i = 0; i < count; i += 1) {
          seeds.push({ a: Math.random() * Math.PI * 2, r: 0.3 + Math.random() * 1.6, y: Math.random() * 2.6, sp: 1.5 + Math.random() * 2 });
        }
        group.add(inst);
        const dummy = new THREE.Object3D();
        update = (t, _dt, elapsed) => {
          seeds.forEach((s, i) => {
            const a = s.a + t * s.sp;
            dummy.position.set(Math.cos(a) * s.r, ((s.y + t * 0.65) % 2.8), Math.sin(a) * s.r);
            dummy.rotation.set(elapsed * 3 + i, a, elapsed * 2 + i * 0.3);
            dummy.updateMatrix();
            inst.setMatrixAt(i, dummy.matrix);
          });
          inst.instanceMatrix.needsUpdate = true;
          petalMat.opacity = Math.max(0, 0.92 * (1 - Math.max(0, t - 2.4)));
        };
        break;
      }
      case 'frost-crystal': {
        const flakeGeo = this.geo('flake-arm', () => new THREE.OctahedronGeometry(0.09, 0));
        const flakeMat = glowMat('#BFF6FF', 0.9);
        const flakes: THREE.Group[] = [];
        for (let i = 0; i < 7; i += 1) {
          const fg = new THREE.Group();
          for (let b = 0; b < 6; b += 1) {
            const arm = new THREE.Mesh(flakeGeo, flakeMat);
            arm.scale.set(0.35, 3.2, 0.35);
            const a = (b / 6) * Math.PI * 2;
            arm.rotation.z = a - Math.PI / 2;
            arm.position.set(Math.cos(a) * 0.24, Math.sin(a) * 0.24, 0);
            fg.add(arm);
          }
          fg.position.set((Math.random() - 0.5) * 1.6, i * 0.32 - 0.2, (Math.random() - 0.5) * 0.6);
          fg.lookAt(this.scene.position.clone().add(new THREE.Vector3(7, 6, 11)).sub(pos));
          group.add(fg);
          flakes.push(fg);
        }
        this.burst(pos, '#BFF6FF', 90, 1.6, 0.08, 2.2, -0.4);
        update = (t, dt) => {
          flakes.forEach((f, i) => {
            const s = easeOutBack(Math.max(0, Math.min(1, (t - i * 0.06) / 0.7))) * (i === 0 ? 1.4 : 0.7);
            f.scale.setScalar(Math.max(0.001, s));
            f.rotation.z += dt * (i % 2 ? 0.5 : -0.5);
          });
        };
        break;
      }
      case 'flame-spark':
      default: {
        for (let i = 0; i < Math.round(200 * k); i += 1) {
          const a = Math.random() * Math.PI * 2;
          const r = Math.random() * 0.35;
          this.emit({
            x: pos.x + Math.cos(a) * r, y: pos.y + Math.random() * 0.2, z: pos.z + Math.sin(a) * r,
            vx: (Math.random() - 0.5) * 1.1, vy: 1.4 + Math.random() * 2.8, vz: (Math.random() - 0.5) * 1.1,
            color: i % 3 === 0 ? '#FFF0B8' : (i % 3 === 1 ? '#FFB05E' : accent), size: 0.1, life: 1.4 + Math.random(), g: 1.1, drag: 0.7,
          });
        }
        const coneGeo = this.geo('flame-cone', () => new THREE.ConeGeometry(0.42, 1.3, 24, 1, true));
        const f1 = new THREE.Mesh(coneGeo, glowMat('#FFB15C', 0.45));
        f1.position.y = 0.45;
        const f2 = new THREE.Mesh(coneGeo, glowMat(accent, 0.3));
        f2.position.y = 0.35;
        f2.scale.set(1.35, 0.85, 1.35);
        group.add(f1, f2);
        update = (t, _dt, elapsed) => {
          const fl = 0.85 + 0.2 * Math.sin(elapsed * 19) + 0.1 * Math.sin(elapsed * 31);
          f1.scale.set(fl, fl * (0.8 + t * 0.2), fl);
          f2.scale.set(1.25 / fl, 0.8, 1.25 / fl);
          f1.rotation.y = elapsed * 1.4;
          (f1.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.5 * (1 - t / 3));
          (f2.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.32 * (1 - t / 3));
        };
        break;
      }
    }

    const id = `fx-${this.nextGroupId}`;
    this.active.push({ id: this.nextGroupId, type, group, age: 0, life: type === 'ribbon-unfurl' ? 3.0 : 3.4, materials, ownedGeometries, update });
    this.nextGroupId += 1;
    this.history.push({ type, t: performance.now() });
    if (this.history.length > 120) this.history.shift();
    return id;
  }

  burstStars(posArr: [number, number, number], color: string, count = 40, speed = 1.4) {
    this.burst(new THREE.Vector3(posArr[0], posArr[1], posArr[2]), color, count, speed, 0.09, 1.7, -0.8);
  }

  addArtifact(id: string, pos: [number, number, number], kind: 'work' | 'honor' | 'archive', colorHex: string, imageUrl?: string | null, texturePath?: string | null): THREE.Group {
    const existing = this.artifacts.get(id);
    if (existing) {
      existing.root.visible = true;
      return existing.root;
    }
    const root = new THREE.Group();
    root.position.set(pos[0], pos[1], pos[2]);
    root.userData.portfolioId = id;
    const accent = new THREE.Color(colorHex);
    const glowMat = new THREE.MeshPhysicalMaterial({
      color: accent, metalness: 0.25, roughness: 0.08, clearcoat: 1, iridescence: 1, iridescenceIOR: 1.35,
      emissive: accent.clone().multiplyScalar(0.25), transparent: true, opacity: 0.92,
    });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xf2c878, metalness: 0.92, roughness: 0.25, emissive: 0x5a3810, emissiveIntensity: 0.25 });
    const haloMat = new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });

    if (kind === 'honor') {
      const shape = new THREE.Shape();
      for (let i = 0; i < 10; i += 1) {
        const r = i % 2 === 0 ? 0.2 : 0.088;
        const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      }
      shape.closePath();
      const starGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.045, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2 });
      starGeo.center();
      const star = new THREE.Mesh(starGeo, goldMat);
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.055, 18, 14), glowMat);
      core.position.z = 0.04;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.008, 8, 64), haloMat);
      root.add(star, core, ring);
      star.lookAt(7.2, 6.0, 10.8);
    } else if (kind === 'archive') {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.42, 0.025), goldMat);
      const artMat = new THREE.MeshBasicMaterial({ color: 0xf4e6ff });
      if (texturePath) {
        this.loader.load(texturePath, (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          artMat.map = tex;
          artMat.needsUpdate = true;
        });
      } else if (imageUrl) {
        this.loader.load(imageUrl, (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          artMat.map = tex;
          artMat.needsUpdate = true;
        });
      }
      const card = new THREE.Mesh(new THREE.PlaneGeometry(0.51, 0.37), artMat);
      card.position.z = 0.015;
      root.add(frame, card);
      root.lookAt(7.2, 6.0, 10.8);
    } else {
      const idx = Math.abs(id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0)) % 4;
      const coreGeo = idx === 0
        ? new THREE.IcosahedronGeometry(0.19, 0)
        : idx === 1
          ? new THREE.OctahedronGeometry(0.22, 0)
          : idx === 2
            ? new THREE.TorusKnotGeometry(0.12, 0.038, 64, 10)
            : new THREE.DodecahedronGeometry(0.19, 0);
      const core = new THREE.Mesh(coreGeo, glowMat);
      const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.009, 8, 64), goldMat);
      const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.006, 8, 64), haloMat);
      ring1.rotation.x = Math.PI / 2.6;
      ring2.rotation.set(Math.PI / 1.7, 0.5, 0.3);
      root.add(core, ring1, ring2);
    }

    const floorRing = new THREE.Mesh(new THREE.RingGeometry(0.26, 0.29, 48), haloMat.clone());
    floorRing.rotation.x = -Math.PI / 2;
    floorRing.position.y = -0.36;
    root.add(floorRing);

    this.scene.add(root);
    this.artifacts.set(id, { id, root, phase: Math.random() * Math.PI * 2, baseY: pos[1] });
    return root;
  }

  removeArtifact(id: string) {
    const rec = this.artifacts.get(id);
    if (!rec) return;
    this.scene.remove(rec.root);
    rec.root.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => {
          if ('map' in m && (m as THREE.MeshBasicMaterial).map) (m as THREE.MeshBasicMaterial).map?.dispose();
          m.dispose();
        });
      }
    });
    this.artifacts.delete(id);
  }

  clearArtifacts() {
    for (const id of [...this.artifacts.keys()]) this.removeArtifact(id);
  }

  getArtifact(id: string): THREE.Group | undefined {
    return this.artifacts.get(id)?.root;
  }

  getArtifactCount(): number {
    let n = 0;
    this.artifacts.forEach((r) => { if (r.root.visible) n += 1; });
    return n;
  }

  buildScopeRings(items: ScopeItem[]) {
    while (this.scopeGroup.children.length) {
      const child = this.scopeGroup.children[0];
      this.scopeGroup.remove(child);
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }
    }
    items.forEach((it) => {
      const isWall = it.center[1] > 1.7;
      const radius = Math.max(0.22, Math.min(1.15, it.radius));
      const geo = new THREE.RingGeometry(radius * 0.84, radius, 56);
      const mat = new THREE.MeshBasicMaterial({ color: 0x8ce0d8, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
      const ring = new THREE.Mesh(geo, mat);
      ring.position.set(it.center[0], isWall ? it.center[1] : Math.min(0.04, it.center[1] + 0.03), it.center[2]);
      if (isWall) ring.lookAt(7.2, 6.0, 10.8);
      else ring.rotation.x = -Math.PI / 2;
      ring.userData.phase = Math.random() * 6;
      this.scopeGroup.add(ring);
    });
    this.scopeGroup.visible = this.scopeVisible;
  }

  setScopeVisible(v: boolean) {
    this.scopeVisible = v;
    this.scopeGroup.visible = v;
  }

  showHoverRing(pos: THREE.Vector3, radius: number, color = '#FFD8A8') {
    this.hoverRing.visible = true;
    this.hoverRing.position.copy(pos);
    this.hoverRing.position.y = Math.max(0.035, pos.y + 0.02);
    this.hoverRing.rotation.set(-Math.PI / 2, 0, 0);
    if (pos.y > 1.5) {
      this.hoverRing.position.copy(pos);
      this.hoverRing.lookAt(7.2, 6.0, 10.8);
    }
    const r = Math.max(0.22, Math.min(1.4, radius));
    this.hoverRing.scale.setScalar(r);
    (this.hoverRing.material as THREE.MeshBasicMaterial).color.set(color);
  }

  hideHoverRing() {
    this.hoverRing.visible = false;
  }

  showPath(points: Array<{ x: number; y: number; z: number }>) {
    while (this.pathGroup.children.length) {
      const c = this.pathGroup.children[0] as THREE.Mesh;
      this.pathGroup.remove(c);
      c.geometry.dispose();
      (c.material as THREE.Material).dispose();
    }
    const step = Math.max(1, Math.floor(points.length / 18));
    const geo = new THREE.RingGeometry(0.045, 0.075, 20);
    for (let i = 0; i < points.length; i += step) {
      const p = points[i];
      const mat = new THREE.MeshBasicMaterial({ color: 0xffe2a8, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
      const m = new THREE.Mesh(geo, mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(p.x, p.y + 0.03, p.z);
      m.userData.phase = i * 0.3;
      this.pathGroup.add(m);
    }
  }

  clearPath() {
    this.showPath([]);
  }

  triggerClueBeacon(pos: [number, number, number], color = '#F6D294') {
    if (this.beacon) {
      this.scene.remove(this.beacon);
      this.beacon.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
    }
    this.beacon = new THREE.Group();
    this.beacon.position.set(pos[0], pos[1], pos[2]);
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.22, 3.4, 24, 1, true),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    beam.position.y = 1.4;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.5, 0.018, 8, 64),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.15;
    this.beacon.add(beam, ring);
    this.scene.add(this.beacon);
    this.beaconAge = 0;
    this.burst(new THREE.Vector3(pos[0], pos[1] + 0.4, pos[2]), color, 50, 1.6, 0.1, 2.2, -0.4);
  }

  spawnWaterRipple(center: [number, number, number], maxR = 0.42) {
    const geo = new THREE.RingGeometry(0.92, 1, 64);
    const mat = new THREE.MeshBasicMaterial({ color: 0xcaf8ff, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(center[0], center[1] + 0.012, center[2]);
    this.scene.add(m);
    this.waterRipples.push({ mesh: m, age: 0, life: 1.6, maxR });
  }

  private updatePool(pool: Particle[], posArr: Float32Array, colArr: Float32Array, sizeArr: Float32Array, alphaArr: Float32Array, geo: THREE.BufferGeometry, dt: number) {
    for (let i = 0; i < this.maxParticles; i += 1) {
      const p = pool[i];
      if (!p.alive) {
        alphaArr[i] = 0;
        continue;
      }
      p.age += dt;
      if (p.age >= p.life) {
        p.alive = false;
        alphaArr[i] = 0;
        posArr[i * 3 + 1] = -999;
        continue;
      }
      if (p.attract > 0) {
        p.vx += (p.cx - p.x) * p.attract * dt;
        p.vy += (p.cy - p.y) * p.attract * dt;
        p.vz += (p.cz - p.z) * p.attract * dt;
      }
      if (p.swirl !== 0) {
        const dx = p.x - p.cx;
        const dz = p.z - p.cz;
        p.vx += -dz * p.swirl * dt;
        p.vz += dx * p.swirl * dt;
      }
      p.vy += p.g * dt;
      const damp = Math.max(0, 1 - p.drag * dt);
      p.vx *= damp; p.vy *= damp; p.vz *= damp;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const lifeP = p.age / p.life;
      const fadeIn = Math.min(1, p.age / 0.12);
      alphaArr[i] = p.alpha * fadeIn * (1 - lifeP * lifeP);
      posArr[i * 3] = p.x; posArr[i * 3 + 1] = p.y; posArr[i * 3 + 2] = p.z;
      colArr[i * 3] = p.r; colArr[i * 3 + 1] = p.gcol; colArr[i * 3 + 2] = p.b;
      sizeArr[i] = p.size * (p.shrink ? (1 - lifeP * 0.65) : (0.7 + lifeP * 0.9));
    }
    (geo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (geo.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
    (geo.getAttribute('aSize') as THREE.BufferAttribute).needsUpdate = true;
    (geo.getAttribute('aAlpha') as THREE.BufferAttribute).needsUpdate = true;
  }

  update(dt: number, elapsed: number) {
    this.updatePool(this.particles, this.addPositions, this.addColors, this.addSizes, this.addAlphas, this.addGeo, dt);
    this.updatePool(this.alphaParticles, this.alphaPositions, this.alphaColors, this.alphaSizes, this.alphaAlphas, this.alphaGeo, dt);

    for (let i = this.active.length - 1; i >= 0; i -= 1) {
      const a = this.active[i];
      a.age += dt;
      if (a.age >= a.life) {
        this.scene.remove(a.group);
        a.materials.forEach((m) => m.dispose());
        a.ownedGeometries.forEach((g) => g.dispose());
        this.active.splice(i, 1);
        continue;
      }
      a.update(a.age, dt, elapsed);
    }

    this.artifacts.forEach((rec) => {
      if (!rec.root.visible) return;
      rec.root.position.y = rec.baseY + Math.sin(elapsed * 1.7 + rec.phase) * 0.045;
      rec.root.rotation.y += dt * 0.55;
    });

    if (this.scopeGroup.visible) {
      this.scopeGroup.children.forEach((c) => {
        if (c instanceof THREE.Mesh) {
          const s = 1 + 0.06 * Math.sin(elapsed * 2.8 + (c.userData.phase || 0));
          c.scale.setScalar(s);
          (c.material as THREE.MeshBasicMaterial).opacity = 0.3 + 0.18 * Math.sin(elapsed * 3 + (c.userData.phase || 0));
        }
      });
    }

    if (this.hoverRing.visible) {
      const mat = this.hoverRing.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.55 + 0.3 * Math.sin(elapsed * 6);
    }

    this.pathGroup.children.forEach((c) => {
      if (c instanceof THREE.Mesh) {
        (c.material as THREE.MeshBasicMaterial).opacity = 0.45 + 0.35 * Math.sin(elapsed * 4 - (c.userData.phase || 0));
      }
    });

    for (let i = this.waterRipples.length - 1; i >= 0; i -= 1) {
      const r = this.waterRipples[i];
      r.age += dt;
      if (r.age >= r.life) {
        this.scene.remove(r.mesh);
        r.mesh.geometry.dispose();
        (r.mesh.material as THREE.Material).dispose();
        this.waterRipples.splice(i, 1);
        continue;
      }
      const p = r.age / r.life;
      const rad = 0.04 + p * r.maxR;
      r.mesh.scale.set(rad, rad, 1);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.85;
    }

    if (this.beacon) {
      this.beaconAge += dt;
      const ring = this.beacon.children[1];
      ring.scale.setScalar(1 + 0.5 * Math.sin(this.beaconAge * 5));
      if (this.beaconAge > 3.6) {
        this.scene.remove(this.beacon);
        this.beacon.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.geometry.dispose();
            (o.material as THREE.Material).dispose();
          }
        });
        this.beacon = null;
      }
    }
  }

  getStats() {
    return {
      activeGroups: this.active.length,
      activeTypes: this.active.map((a) => a.type),
      artifacts: this.getArtifactCount(),
      history: this.history.slice(-30),
    };
  }
}
