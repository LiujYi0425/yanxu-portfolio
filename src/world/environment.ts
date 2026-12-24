import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export interface SceneLike {
  id: string;
  sky: {
    zenith: string; horizon: string; nadir: string;
    fogColor: string; fogDensity: number;
    sunColor: string; sunIntensity: number; sunDir: [number, number, number];
    hemiSky: string; hemiGround: string; hemiIntensity: number;
    ambientIntensity: number; exposure: number;
  };
  particles: object;
  indoor: {
    lights: object;
    props: object;
  };
}

interface GlowNode {
  node: THREE.Object3D;
  materials: THREE.MeshStandardMaterial[];
  lightKey: string;
  scaleBoost: number;
}

const PROP_MAP: Record<string, string> = {
  winterHeater: 'winter_heater',
  winterBlanket: 'winter_blanket_extra',
  summerFan: 'summer_fan',
  springFlowers: 'spring_vase_flowers',
  autumnBranch: 'autumn_leaf_branch',
  snowGlobe: 'snow_globe',
};

const NODE_LIGHT_KEY: Record<string, string> = {
  bed_under_glow: 'bedUnder',
  mezz_cove_glow: 'cove',
  stair_glow: 'cove',
  static_lightstrip_batch: 'cove',
  ceiling_cove: 'cove',
  desk_lamp_glow: 'deskLamp',
  lamp_floor_glow: 'floorLamp',
  star_lamp_glow: 'starLamp',
  amber_string_lights: 'amberString',
  fireplace_flame: 'fireplace',
  fireplace_embers: 'fireplace',
  heater_glow: 'heaterGlow',
  bedside_lamp_glow: 'bedside',
  bedside_lamp_glow_s: 'bedside',
  wall_sconce_bed_1: 'sconce',
  wall_sconce_bed_2: 'sconce',
  pendant_lamp_1: 'pendant',
  pendant_lamp_2: 'pendant',
  projector_lens: 'projector',
};

function makeStarChartTexture(meteorMode: boolean, seed: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 640;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(512, 320, 40, 512, 320, 640);
    grad.addColorStop(0, meteorMode ? '#1d1652' : '#141c48');
    grad.addColorStop(1, '#070a24');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 640);

    let s = seed || 97;
    const rnd = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    // Milky way wash
    for (let i = 0; i < 70; i += 1) {
      const x = rnd() * 1024;
      const y = 200 + Math.sin(x / 150) * 90 + (rnd() - 0.5) * 140;
      const r = 35 + rnd() * 70;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(150, 130, 255, 0.06)');
      g.addColorStop(1, 'rgba(150, 130, 255, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 420; i += 1) {
      const x = rnd() * 1024;
      const y = rnd() * 640;
      const r = rnd() < 0.08 ? 2.4 : 0.9 + rnd() * 0.9;
      ctx.fillStyle = i % 5 === 0 ? 'rgba(255, 224, 160, 0.92)' : 'rgba(225, 238, 255, 0.85)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Constellations with golden lines
    for (let c = 0; c < 7; c += 1) {
      const cx = 120 + rnd() * 780;
      const cy = 100 + rnd() * 440;
      const pts: Array<[number, number]> = [];
      const count = 5 + Math.floor(rnd() * 3);
      for (let k = 0; k < count; k += 1) {
        pts.push([cx + (rnd() - 0.5) * 180, cy + (rnd() - 0.5) * 140]);
      }
      ctx.strokeStyle = 'rgba(255, 214, 140, 0.62)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      pts.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.stroke();
      pts.forEach(([x, y]) => {
        ctx.fillStyle = '#ffe6ae';
        ctx.shadowColor = '#ffd27a';
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(x, y, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      });
    }
    // Circular astrolabe rings
    ctx.strokeStyle = 'rgba(170, 210, 255, 0.22)';
    ctx.lineWidth = 1.2;
    [180, 240, 292].forEach((r) => {
      ctx.beginPath();
      ctx.arc(512, 320, r, 0, Math.PI * 2);
      ctx.stroke();
    });
    if (meteorMode) {
      for (let m = 0; m < 26; m += 1) {
        const x = rnd() * 1024;
        const y = rnd() * 400;
        const g = ctx.createLinearGradient(x, y, x + 90, y - 55);
        g.addColorStop(0, 'rgba(255, 240, 190, 0.95)');
        g.addColorStop(1, 'rgba(255, 180, 220, 0)');
        ctx.strokeStyle = g;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 90, y - 55);
        ctx.stroke();
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const NOISE_GLSL = `
  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 5; i++) {
      v += a * vnoise(p);
      p = p * 2.03 + vec2(17.1, 31.7);
      a *= 0.5;
    }
    return v;
  }
`;

export class EnvironmentRig {
  private scene: THREE.Scene;
  private renderer: THREE.WebGLRenderer;
  private skyMat: THREE.ShaderMaterial;
  private cloudMats: THREE.ShaderMaterial[] = [];
  private hemi: THREE.HemisphereLight;
  private sun: THREE.DirectionalLight;
  private roomLights: Record<string, THREE.PointLight> = {};
  private cursorLight: THREE.PointLight;
  private rainMat: THREE.ShaderMaterial;
  private snowMat: THREE.ShaderMaterial;
  private petalMat: THREE.ShaderMaterial;
  private leafMat: THREE.ShaderMaterial;
  private fireflyMat: THREE.ShaderMaterial;
  private mistMeshes: THREE.Mesh[] = [];
  private mistMat: THREE.MeshBasicMaterial;
  private islands: Array<{ group: THREE.Group; baseY: number; phase: number }> = [];
  private islandRoots: THREE.Object3D[] = [];
  private meteors: Array<{ mesh: THREE.Mesh; t: number; dur: number; from: THREE.Vector3; dir: THREE.Vector3; speed: number }> = [];
  private meteorMat: THREE.MeshBasicMaterial;
  private meteorTimer = 0;
  private dropletOverlays: THREE.Mesh[] = [];
  private dropletMat: THREE.ShaderMaterial;
  private lightningLines: THREE.LineSegments;
  private lightningTimer = 4.5;
  private lightningFlash = 0;
  private snowCovers: THREE.Mesh[] = [];
  private snowCoverMat: THREE.MeshStandardMaterial;
  private glowNodes: GlowNode[] = [];
  private propNodes: Record<string, { node: THREE.Object3D; baseScale: THREE.Vector3; shown: boolean; pop: number }> = {};
  private manualLamps = new Map<string, boolean>();
  private currentLightsTarget: Record<string, number> = {};
  private currentPropsTarget: Record<string, boolean> = {};
  private fanBlades: THREE.Object3D[] = [];
  private projectorScreenMat: THREE.MeshStandardMaterial | null = null;
  private projectorScreenNode: THREE.Object3D | null = null;
  private projectorBeamNode: THREE.Object3D | null = null;
  private portalVeilMats: THREE.MeshStandardMaterial[] = [];
  private starTexCalm: THREE.CanvasTexture;
  private starTexMeteor: THREE.CanvasTexture;
  private starTexPort: THREE.CanvasTexture;
  private fireplaceOn = true;
  private targetExposure = 1.0;
  private targetSky = {
    zenith: new THREE.Color('#C9D8F2'),
    horizon: new THREE.Color('#F6D8CF'),
    nadir: new THREE.Color('#B7B6D8'),
    sun: new THREE.Color('#FFE0B2'),
    hemiSky: new THREE.Color('#DCE8FF'),
    hemiGround: new THREE.Color('#8C7698'),
    sunDir: new THREE.Vector3(0.4, 0.7, 0.5),
  };
  private targetFogColor = new THREE.Color('#E7D8E8');
  private targetFogDensity = 0.008;
  private targetEnvIntensity = 0.32;
  private targetHemiScale = 1.0;
  private hemiScale = 1.0;
  private moteMat!: THREE.ShaderMaterial;
  private targetMoteColor = new THREE.Color('#FFE1B0');
  private targetMoteOpacity = 0.38;
  private targetMoteDirY = -0.4;
  private targetMoteSize = 0.065;
  private targetMoteSpeed = 0.8;
  private targets = { sun: 2.0, hemi: 0.85, ambient: 0.5, stars: 0, aurora: 0, rain: 0, snow: 0, petals: 0, leaves: 0, fireflies: 0, mist: 0, meteors: 0, windowRain: 0, frost: 0, lightning: 0 };

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
    this.scene = scene;
    this.renderer = renderer;
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new RoomEnvironment();
    const rt = pmrem.fromScene(envScene, 0.04);
    scene.environment = rt.texture;
    scene.environmentIntensity = 0.34;
    if (typeof (envScene as unknown as { dispose?: () => void }).dispose === 'function') {
      (envScene as unknown as { dispose: () => void }).dispose();
    }
    pmrem.dispose();

    scene.fog = new THREE.FogExp2(0xe7d8e8, 0.008);

    // Sky dome
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uZenith: { value: this.targetSky.zenith.clone() },
        uHorizon: { value: this.targetSky.horizon.clone() },
        uNadir: { value: this.targetSky.nadir.clone() },
        uSunColor: { value: this.targetSky.sun.clone() },
        uSunDir: { value: new THREE.Vector3(0.4, 0.6, -0.6).normalize() },
        uTime: { value: 0 },
        uStars: { value: 0 },
        uAurora: { value: 0 },
        uSunDisc: { value: 1 },
        uLightning: { value: 0 },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vDir = normalize(wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uZenith;
        uniform vec3 uHorizon;
        uniform vec3 uNadir;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        uniform float uTime;
        uniform float uStars;
        uniform float uAurora;
        uniform float uSunDisc;
        uniform float uLightning;
        varying vec3 vDir;
        float hash3(vec3 p) {
          p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }
        void main() {
          vec3 d = normalize(vDir);
          vec3 col = mix(uNadir, uHorizon, smoothstep(-0.28, 0.08, d.y));
          col = mix(col, uZenith, smoothstep(0.08, 0.68, d.y));
          // Sun / moon disc + soft halo
          float c = dot(d, normalize(uSunDir));
          col += uSunColor * pow(max(0.0, c), 18.0) * 0.32 * uSunDisc;
          col += uSunColor * smoothstep(0.9968, 0.9991, c) * 1.6 * uSunDisc;
          // Milky way
          float band = exp(-pow(dot(d, normalize(vec3(0.55, 0.45, -0.55))) * 4.0, 2.0));
          col += vec3(0.24, 0.2, 0.42) * band * uStars * 0.45;
          // Stars
          vec3 cell = floor(d * 310.0);
          float h = hash3(cell);
          float star = step(0.9965, h) * smoothstep(0.0, 0.15, d.y);
          float twinkle = 0.65 + 0.35 * sin(uTime * 2.5 + h * 500.0);
          col += vec3(1.0, 0.96, 0.9) * star * twinkle * uStars * 1.4;
          // Aurora curtains
          if (uAurora > 0.01) {
            float ang = atan(d.z, d.x);
            float curtainY = 0.34 + 0.09 * sin(ang * 4.0 + uTime * 0.32) + 0.04 * sin(ang * 11.0 - uTime * 0.55);
            float ribbon = exp(-pow((d.y - curtainY) * 7.5, 2.0));
            float rays = 0.55 + 0.45 * sin(ang * 46.0 + uTime * 1.2 + sin(ang * 13.0) * 3.0);
            vec3 ac = mix(vec3(0.22, 0.98, 0.74), vec3(0.72, 0.38, 1.0), 0.5 + 0.5 * sin(ang * 6.0 + uTime * 0.4));
            ac = mix(ac, vec3(1.0, 0.52, 0.76), 0.25 * sin(d.y * 9.0 + uTime));
            col += ac * ribbon * rays * uAurora * smoothstep(0.02, 0.22, d.y) * 0.85;
          }
          col += vec3(0.75, 0.85, 1.0) * uLightning * 0.65;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(96, 48, 32), this.skyMat);
    sky.frustumCulled = false;
    sky.renderOrder = -10;
    this.scene.add(sky);

    // Layered cloud sea below room and horizon
    const cloudGeo = new THREE.CircleGeometry(95, 72);
    [ -1.3, -3.6, -6.2 ].forEach((y, idx) => {
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uLight: { value: new THREE.Color('#FFF4EA') },
          uDark: { value: new THREE.Color('#A99CC8') },
          uHorizon: { value: new THREE.Color('#E7D8E8') },
          uOffset: { value: new THREE.Vector2(idx * 13.7, idx * 7.3) },
          uLayerAlpha: { value: idx === 0 ? 0.88 : 0.62 },
        },
        transparent: true,
        depthWrite: false,
        vertexShader: `
          varying vec3 vWorld;
          varying vec2 vUv;
          void main() {
            vUv = uv;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorld = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform vec3 uLight;
          uniform vec3 uDark;
          uniform vec3 uHorizon;
          uniform vec2 uOffset;
          uniform float uLayerAlpha;
          varying vec3 vWorld;
          varying vec2 vUv;
          ${NOISE_GLSL}
          void main() {
            vec2 p = vWorld.xz * 0.075 + uOffset + vec2(uTime * 0.022, uTime * 0.011);
            float n = fbm(p + fbm(p * 1.7 + uTime * 0.015) * 0.9);
            float crest = smoothstep(0.34, 0.78, n);
            vec3 col = mix(uDark, uLight, crest);
            col += vec3(1.0, 0.94, 0.86) * pow(crest, 3.0) * 0.22;
            float dist = length(vWorld.xz);
            col = mix(col, uHorizon, smoothstep(26.0, 88.0, dist));
            float edge = 1.0 - smoothstep(85.0, 95.0, dist);
            gl_FragColor = vec4(col, uLayerAlpha * edge);
          }
        `,
      });
      const m = new THREE.Mesh(cloudGeo, mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(4, y, 0);
      m.renderOrder = -5 + idx * 0.01;
      this.scene.add(m);
      this.cloudMats.push(mat);
    });

    // Distant floating crystal islands
    const rockMat = new THREE.MeshStandardMaterial({ color: '#5E4E78', roughness: 0.88, metalness: 0.08, flatShading: true });
    const topMat = new THREE.MeshStandardMaterial({ color: '#B8C6A6', roughness: 0.82, metalness: 0.05 });
    const crystalMat = new THREE.MeshPhysicalMaterial({
      color: '#D8C2FF', roughness: 0.08, metalness: 0.2, iridescence: 1, emissive: '#9B7BFF', emissiveIntensity: 0.55, flatShading: true,
    });
    const islandCoords: Array<[number, number, number, number]> = [
      [-20, 4.5, -26, 2.6], [10, 7.5, -34, 3.2], [26, 5.2, -18, 2.2], [32, 8.5, 10, 2.9],
      [-32, 7.8, -6, 3.1], [-24, 3.2, 22, 2.1], [18, 3.4, 34, 2.4], [-6, 11, -42, 3.6],
    ];
    islandCoords.forEach(([x, y, z, r], i) => {
      const g = new THREE.Group();
      const rock = new THREE.Mesh(new THREE.ConeGeometry(r, r * 1.5, 7, 2), rockMat);
      rock.rotation.x = Math.PI;
      rock.position.y = -r * 0.7;
      const top = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.95, r, r * 0.24, 9), topMat);
      top.position.y = 0;
      const spire = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.36, 0), crystalMat);
      spire.scale.set(0.7, 2.4, 0.7);
      spire.position.set(0, r * 0.85, 0);
      const halo = new THREE.Mesh(new THREE.TorusGeometry(r * 0.7, 0.025, 8, 48), new THREE.MeshBasicMaterial({ color: '#FFE0A8', transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.rotation.x = Math.PI / 2.2;
      halo.position.y = r * 0.5;
      g.add(rock, top, spire, halo);
      g.position.set(x, y, z);
      g.userData.islandIndex = i;
      g.traverse((o) => { o.userData.interactiveGroup = g; });
      this.scene.add(g);
      this.islands.push({ group: g, baseY: y, phase: i * 1.7 });
      this.islandRoots.push(g);
    });

    // Lights
    this.hemi = new THREE.HemisphereLight('#DCE8FF', '#8C7698', 0.85);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#FFE0B2', 2.0);
    this.sun.position.set(8, 16, 10);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.left = -12;
    this.sun.shadow.camera.right = 12;
    this.sun.shadow.camera.top = 12;
    this.sun.shadow.camera.bottom = -12;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 48;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.025;
    this.sun.target.position.set(0.5, 0, -0.5);
    this.scene.add(this.sun, this.sun.target);

    const makePoint = (color: string, intensity: number, distance: number, pos: [number, number, number], decay = 1.6) => {
      const l = new THREE.PointLight(color, intensity, distance, decay);
      l.position.set(pos[0], pos[1], pos[2]);
      this.scene.add(l);
      return l;
    };
    this.roomLights = {
      ceiling: makePoint('#FFE2B8', 0, 15, [0.8, 3.4, -0.3], 1.4),
      bedUnder: makePoint('#FFB878', 0, 5.5, [-3.1, 0.2, -1.2], 1.8),
      deskLamp: makePoint('#FFDCA8', 0, 6, [4.0, 1.2, -3.45], 1.6),
      floorLamp: makePoint('#FFD6A0', 0, 7, [2.56, 1.42, -1.72], 1.6),
      fireplace: makePoint('#FF9D4D', 0, 7, [1.77, 0.5, -3.2], 1.7),
      starLamp: makePoint('#C8B8FF', 0, 4.5, [2.62, 0.72, -0.98], 1.6),
      terrace: makePoint('#FFC882', 0, 11, [6.3, 2.6, 2.1], 1.5),
      bedside: makePoint('#FFD49A', 0, 5, [-4.05, 0.9, 0.0], 1.7),
      cove: makePoint('#FFD9B0', 0, 12, [0.8, 3.6, -2.0], 1.5),
    };
    this.cursorLight = makePoint('#E9D2FF', 0.55, 3.2, [0, 1.5, 0], 1.5);

    // Rain streaks with indoor exclusion
    const rainCount = 1900;
    const rainSeeds = new Float32Array(rainCount * 2 * 3);
    const rainTips = new Float32Array(rainCount * 2);
    const rainPos = new Float32Array(rainCount * 2 * 3);
    for (let i = 0; i < rainCount; i += 1) {
      const x = -14 + Math.random() * 34;
      const y = Math.random() * 24;
      const z = -14 + Math.random() * 32;
      for (let v = 0; v < 2; v += 1) {
        const idx = (i * 2 + v);
        rainSeeds[idx * 3] = x; rainSeeds[idx * 3 + 1] = y; rainSeeds[idx * 3 + 2] = z;
        rainTips[idx] = v;
      }
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    rainGeo.setAttribute('aSeed', new THREE.BufferAttribute(rainSeeds, 3));
    rainGeo.setAttribute('aTip', new THREE.BufferAttribute(rainTips, 1));
    this.rainMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 }, uColor: { value: new THREE.Color('#B8D8FF') } },
      vertexShader: `
        attribute vec3 aSeed;
        attribute float aTip;
        uniform float uTime;
        varying vec3 vWorld;
        void main() {
          float y = mod(aSeed.y - uTime * 15.5, 24.0);
          vec3 wp = vec3(aSeed.x - y * 0.045 + aTip * 0.09, y - aTip * 0.72, aSeed.z);
          vWorld = wp;
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        uniform vec3 uColor;
        varying vec3 vWorld;
        void main() {
          if (vWorld.x > -4.45 && vWorld.x < 4.48 && vWorld.z > -3.95 && vWorld.z < 3.95 && vWorld.y < 4.85) discard;
          if (vWorld.y < 0.02) discard;
          gl_FragColor = vec4(uColor, uOpacity);
        }
      `,
    });
    const rainLines = new THREE.LineSegments(rainGeo, this.rainMat);
    rainLines.frustumCulled = false;
    rainLines.renderOrder = 6;
    this.scene.add(rainLines);

    const makeDriftPoints = (count: number, size: number, mode: 'snow' | 'petal' | 'leaf' | 'firefly') => {
      const seeds = new Float32Array(count * 3);
      const cols = new Float32Array(count * 3);
      for (let i = 0; i < count; i += 1) {
        if (mode === 'firefly') {
          seeds[i * 3] = -3.8 + Math.random() * 13;
          seeds[i * 3 + 1] = 0.35 + Math.random() * 2.8;
          seeds[i * 3 + 2] = -3.4 + Math.random() * 8;
        } else {
          seeds[i * 3] = -10 + Math.random() * 28;
          seeds[i * 3 + 1] = Math.random() * 20;
          seeds[i * 3 + 2] = -10 + Math.random() * 26;
        }
        const c = mode === 'petal' ? new THREE.Color(i % 2 ? '#FFB7D5' : '#FFE3EE')
          : mode === 'leaf' ? new THREE.Color(['#E8933A', '#C95B35', '#F2BE5C', '#A8432B'][i % 4])
            : mode === 'firefly' ? new THREE.Color('#D8FF9A')
              : new THREE.Color('#F4FAFF');
        cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false,
        blending: mode === 'firefly' ? THREE.AdditiveBlending : THREE.NormalBlending,
        uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 }, uSize: { value: size } },
        vertexShader: `
          uniform float uTime;
          uniform float uSize;
          varying vec3 vCol;
          varying vec3 vWorld;
          varying float vTw;
          void main() {
            vCol = color;
            vec3 p = position;
            ${mode === 'firefly' ? `
              p.x += sin(uTime * 0.6 + position.y * 5.0 + position.z) * 0.55;
              p.y += sin(uTime * 0.9 + position.x * 3.0) * 0.3;
              p.z += cos(uTime * 0.5 + position.x) * 0.55;
              vTw = 0.4 + 0.6 * pow(0.5 + 0.5 * sin(uTime * 2.4 + position.z * 13.0), 2.0);
            ` : `
              float speed = ${mode === 'snow' ? '1.35' : mode === 'petal' ? '1.1' : '1.55'};
              p.y = mod(position.y - uTime * speed, 20.0);
              p.x += sin(uTime * 0.9 + position.y * 1.7) * ${mode === 'snow' ? '0.55' : '0.9'} + uTime * 0.22;
              p.x = mod(p.x + 10.0, 28.0) - 10.0;
              p.z += cos(uTime * 0.8 + position.x * 2.1) * 0.45;
              vTw = 1.0;
            `}
            vWorld = p;
            vec4 mv = viewMatrix * vec4(p, 1.0);
            gl_PointSize = clamp(uSize * (210.0 / max(0.2, -mv.z)), 0.0, 36.0);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          uniform float uOpacity;
          varying vec3 vCol;
          varying vec3 vWorld;
          varying float vTw;
          void main() {
            vec2 uv = gl_PointCoord - vec2(0.5);
            float d = length(uv);
            if (d > 0.5) discard;
            if (vWorld.x > -4.45 && vWorld.x < 4.48 && vWorld.z > -3.95 && vWorld.z < 3.95 && vWorld.y < 4.85) discard;
            ${mode === 'snow' ? '' : mode === 'petal' ? 'if (uv.x * 0.6 + uv.y * 0.8 > 0.32) discard;' : ''}
            float a = smoothstep(0.5, 0.1, d) * uOpacity * vTw;
            gl_FragColor = vec4(vCol, a);
          }
        `,
        vertexColors: true,
      });
      const pts = new THREE.Points(geo, mat);
      pts.frustumCulled = false;
      pts.renderOrder = 7;
      this.scene.add(pts);
      return { pts, mat };
    };
    const snow = makeDriftPoints(2600, 0.13, 'snow');
    this.snowMat = snow.mat;
    const petal = makeDriftPoints(650, 0.14, 'petal');
    this.petalMat = petal.mat;
    const leaf = makeDriftPoints(520, 0.15, 'leaf');
    this.leafMat = leaf.mat;
    const fire = makeDriftPoints(240, 0.11, 'firefly');
    this.fireflyMat = fire.mat;

    // Indoor seasonal star-mote light particles (dreamlike cloud-room light motes, distinct per scene)
    const moteCount = 280;
    const mPos = new Float32Array(moteCount * 3);
    const mSeed = new Float32Array(moteCount);
    for (let i = 0; i < moteCount; i += 1) {
      mPos[i * 3] = -3.5 + Math.random() * 7.2;
      mPos[i * 3 + 1] = 0.25 + Math.random() * 2.95;
      mPos[i * 3 + 2] = -2.8 + Math.random() * 6.2;
      mSeed[i] = Math.random();
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
    moteGeo.setAttribute('aSeed', new THREE.BufferAttribute(mSeed, 1));
    this.moteMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color('#FFE1B0') },
        uOpacity: { value: 0.38 },
        uDirY: { value: -0.4 },
        uSize: { value: 0.065 },
        uSpeed: { value: 0.8 },
      },
      vertexShader: `
        uniform float uTime;
        uniform float uDirY;
        uniform float uSize;
        uniform float uSpeed;
        attribute float aSeed;
        varying float vTw;
        varying float vSeed;
        void main() {
          vec3 p = position;
          float fall = uTime * (0.14 + 0.12 * aSeed) * uSpeed * uDirY;
          p.y = 0.25 + mod(position.y - 0.25 + fall, 2.95);
          p.x += sin(uTime * (0.45 + aSeed * 0.6) + aSeed * 31.0) * 0.24;
          p.z += cos(uTime * (0.4 + aSeed * 0.5) + aSeed * 17.0) * 0.24;
          vSeed = aSeed;
          vTw = 0.4 + 0.6 * pow(0.5 + 0.5 * sin(uTime * (2.0 + aSeed * 3.0) + aSeed * 40.0), 2.0);
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp(uSize * (360.0 / pow(max(0.8, -mv.z), 0.5)), 2.5, 13.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        uniform vec3 uColor;
        varying float vTw;
        varying float vSeed;
        void main() {
          vec2 uv = gl_PointCoord - vec2(0.5);
          float d = length(uv);
          if (d > 0.5) discard;
          float core = exp(-d * d * 22.0);
          float halo = smoothstep(0.5, 0.0, d) * 0.42;
          float star = max(exp(-pow(abs(uv.x) * 26.0, 2.0)) * exp(-pow(uv.y * 5.0, 2.0)), exp(-pow(abs(uv.y) * 26.0, 2.0)) * exp(-pow(uv.x * 5.0, 2.0)));
          float shape = mix(core + halo, max(star, core), step(0.5, vSeed));
          float a = clamp(shape, 0.0, 1.0) * uOpacity * vTw * 0.72;
          if (a < 0.01) discard;
          gl_FragColor = vec4(uColor, a);
        }
      `,
    });
    const motePts = new THREE.Points(moteGeo, this.moteMat);
    motePts.frustumCulled = false;
    motePts.renderOrder = 8;
    this.scene.add(motePts);

    // Mist layers outside
    const mistTexCanvas = document.createElement('canvas');
    mistTexCanvas.width = 128; mistTexCanvas.height = 128;
    const mctx = mistTexCanvas.getContext('2d');
    if (mctx) {
      const g = mctx.createRadialGradient(64, 64, 4, 64, 64, 64);
      g.addColorStop(0, 'rgba(255,255,255,0.55)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      mctx.fillStyle = g;
      mctx.fillRect(0, 0, 128, 128);
    }
    this.mistMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(mistTexCanvas), color: '#F2E8FF', transparent: true, opacity: 0, depthWrite: false });
    for (let i = 0; i < 10; i += 1) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(16, 6), this.mistMat);
      const a = (i / 10) * Math.PI * 2;
      m.position.set(Math.cos(a) * 14 + 2, 0.6 + (i % 3) * 0.7, Math.sin(a) * 14);
      m.lookAt(0.5, m.position.y, 0);
      m.renderOrder = 5;
      this.scene.add(m);
      this.mistMeshes.push(m);
    }

    // Meteors
    this.meteorMat = new THREE.MeshBasicMaterial({ color: '#FFF2CC', transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
    const meteorGeo = new THREE.CylinderGeometry(0.012, 0.055, 3.6, 6, 1, true);
    meteorGeo.rotateX(Math.PI / 2);
    meteorGeo.translate(0, 0, -1.8);
    for (let i = 0; i < 34; i += 1) {
      const m = new THREE.Mesh(meteorGeo, this.meteorMat);
      m.visible = false;
      this.scene.add(m);
      this.meteors.push({ mesh: m, t: Math.random() * 3, dur: 1.2, from: new THREE.Vector3(), dir: new THREE.Vector3(-0.5, -0.5, 0.3).normalize(), speed: 28 });
    }

    // Lightning bolt segments (far sky)
    const boltGeo = new THREE.BufferGeometry();
    boltGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(18 * 3 * 2), 3));
    this.lightningLines = new THREE.LineSegments(boltGeo, new THREE.LineBasicMaterial({ color: '#DCEEFF', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.lightningLines.frustumCulled = false;
    this.scene.add(this.lightningLines);

    // Window droplets & frost overlay shader
    this.dropletMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 }, uRain: { value: 0 }, uFrost: { value: 0 } },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vWorld;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uRain;
        uniform float uFrost;
        varying vec2 vUv;
        varying vec3 vWorld;
        ${NOISE_GLSL}
        void main() {
          float alpha = 0.0;
          vec3 col = vec3(0.88, 0.95, 1.0);
          if (uRain > 0.01) {
            vec2 grid = vec2(vWorld.z * 18.0 + vWorld.x * 12.0, vWorld.y * 16.0);
            vec2 cell = floor(grid);
            vec2 f = fract(grid);
            float h = hash21(cell);
            float fall = fract(h + uTime * (0.18 + h * 0.35));
            float cy = mix(0.85, 0.15, fall);
            float cx = 0.5 + sin(h * 40.0 + fall * 6.0) * 0.22;
            float d = length((f - vec2(cx, cy)) * vec2(1.0, 1.25));
            float drop = smoothstep(0.16, 0.07, d) * step(0.35, h);
            float trail = smoothstep(0.05, 0.0, abs(f.x - cx)) * step(cy, f.y) * smoothstep(0.9, cy, f.y) * 0.28 * step(0.35, h);
            alpha += (drop * 0.75 + trail) * uRain;
            col = mix(col, vec3(1.0), drop * 0.6);
          }
          if (uFrost > 0.01) {
            float edge = max(abs(vUv.x - 0.5) * 2.0, abs(vUv.y - 0.5) * 2.0);
            float n = fbm(vUv * 38.0);
            float frost = smoothstep(0.55 - uFrost * 0.35, 1.05, edge + n * 0.35) * uFrost;
            alpha += frost * 0.62;
            col = mix(col, vec3(0.85, 0.95, 1.0), frost);
          }
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.88));
        }
      `,
    });

    // Snow cover material on terrace surfaces
    this.snowCoverMat = new THREE.MeshStandardMaterial({ color: '#F6FAFF', roughness: 0.85, metalness: 0.0, transparent: true, opacity: 0 });
    const coverSpecs: Array<[number, number, number, number]> = [
      [6.2, 0.69, 2.15, 0.36], [7.75, 0.555, 0.05, 0.5], [4.5, 2.21, 0.9, 0.4],
    ];
    coverSpecs.forEach(([x, y, z, r]) => {
      const m = new THREE.Mesh(new THREE.CircleGeometry(r, 32), this.snowCoverMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      m.visible = false;
      this.scene.add(m);
      this.snowCovers.push(m);
    });

    this.starTexCalm = makeStarChartTexture(false, 97);
    this.starTexMeteor = makeStarChartTexture(true, 131);
    this.starTexPort = makeStarChartTexture(true, 303);
  }

  bindRoom(roomScene: THREE.Object3D, markerLights?: Record<string, number[]>, manifestExtra?: Record<string, unknown>) {
    void manifestExtra;
    const groupAssignments: Record<string, string> = { ...NODE_LIGHT_KEY };
    const rawGroups = (manifestExtra && typeof manifestExtra.lightNodeGroups === 'object' && manifestExtra.lightNodeGroups !== null)
      ? (manifestExtra.lightNodeGroups as Record<string, unknown>) : {};
    const groups: Record<string, string[]> = {};
    Object.entries(rawGroups).forEach(([k, v]) => { if (Array.isArray(v)) groups[k] = v.filter((x): x is string => typeof x === 'string'); });
    const groupKeyMap: Record<string, string> = {
      cove: 'cove', bed: 'bedUnder', desk: 'deskLamp', floor: 'floorLamp', starLamp: 'starLamp',
      pendant: 'pendant', terrace: 'amberString', fireplace: 'fireplace', heater: 'heaterGlow', stair: 'cove', projector: 'projector',
    };
    Object.entries(groupKeyMap).forEach(([gKey, lk]) => {
      (groups[gKey] || []).forEach((n) => {
        if (!groupAssignments[n]) groupAssignments[n] = lk;
      });
    });
    groupAssignments['bed_under_glow'] = 'bedUnder';
    groupAssignments['bedside_lamp_glow'] = 'bedside';
    groupAssignments['bedside_lamp_glow_s'] = 'bedside';
    // Glow nodes cloned per node for independent control
    const glowCandidates: string[] = Object.keys(groupAssignments);
    glowCandidates.forEach((name) => {
      const node = roomScene.getObjectByName(name);
      if (!node) return;
      const mats: THREE.MeshStandardMaterial[] = [];
      node.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          const orig = Array.isArray(o.material) ? o.material : [o.material];
          const cloned = orig.map((m) => {
            const c = m.clone();
            (c as THREE.MeshStandardMaterial).userData.nodeSpecific = true;
            if ('emissive' in c && (c as THREE.MeshStandardMaterial).emissive) {
              const sm = c as THREE.MeshStandardMaterial;
              if (sm.emissiveIntensity <= 0.1) {
                const base = new THREE.Color('#FFC98A');
                sm.emissive.copy(sm.color && sm.color.getHex() !== 0 ? sm.color : base);
              }
              mats.push(sm);
            }
            return c;
          });
          o.material = Array.isArray(o.material) ? cloned : cloned[0];
        }
      });
      if (mats.length) {
        if (name !== 'wardrobe_inner_glow') this.glowNodes.push({ node, materials: mats, lightKey: groupAssignments[name] || 'cove', scaleBoost: 2.4 });
      }
    });

    // Light strip materials for ceiling/cove
    const lightStripSeen = new Set<THREE.MeshStandardMaterial>();
    roomScene.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => {
          if (m.name === 'Mat_LightStrip' && !lightStripSeen.has(m as THREE.MeshStandardMaterial) && !(m as THREE.MeshStandardMaterial).userData?.nodeSpecific) {
            const sm = m as THREE.MeshStandardMaterial;
            if (sm.emissive && sm.emissive.getHex() === 0) sm.emissive.set('#FFD39A');
            lightStripSeen.add(sm);
            this.glowNodes.push({ node: o, materials: [sm], lightKey: 'cove', scaleBoost: 2.4 });
          }
        });
      }
    });

    // Seasonal / appliance props
    Object.entries(PROP_MAP).forEach(([key, nodeName]) => {
      const node = roomScene.getObjectByName(nodeName);
      if (node) {
        this.propNodes[key] = { node, baseScale: node.scale.clone(), shown: node.visible, pop: 1 };
      }
    });

    // Fan blades
    const fan = roomScene.getObjectByName('summer_fan_blades');
    if (fan) this.fanBlades.push(fan);

    // Projector screen & beam
    const screen = roomScene.getObjectByName('projector_screen');
    if (screen) {
      this.projectorScreenNode = screen;
      const mats: THREE.MeshStandardMaterial[] = [];
      screen.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          const orig = Array.isArray(o.material) ? o.material[0] : o.material;
          const m = new THREE.MeshStandardMaterial({
            map: this.starTexCalm,
            emissiveMap: this.starTexCalm,
            emissive: new THREE.Color('#AFA0FF'),
            emissiveIntensity: 0.4,
            roughness: 0.6,
            metalness: 0.0,
          });
          o.material = m;
          mats.push(m);
          void orig;
        }
      });
      if (mats.length) this.projectorScreenMat = mats[0];
    }
    this.projectorBeamNode = roomScene.getObjectByName('projector_beam') || null;
    this.projectorBeamNode?.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.castShadow = false;
        o.receiveShadow = false;
      }
    });

    ['portal_veil'].forEach((name) => {
      const node = roomScene.getObjectByName(name);
      node?.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          const sm = (Array.isArray(o.material) ? o.material[0] : o.material) as THREE.MeshStandardMaterial;
          if (sm && 'emissive' in sm) {
            const c = sm.clone();
            c.emissive = new THREE.Color('#B894FF');
            c.emissiveIntensity = 1.2;
            c.transparent = true;
            c.opacity = 0.85;
            o.material = c;
            this.portalVeilMats.push(c);
          }
        }
      });
    });
    ['arch_study', 'arch_garden', 'arch_workshop'].forEach((name) => {
      const node = roomScene.getObjectByName(name);
      node?.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          const sm = (Array.isArray(o.material) ? o.material[0] : o.material) as THREE.MeshStandardMaterial;
          if (sm && 'emissive' in sm) {
            const c = sm.clone();
            c.emissive = new THREE.Color('#A8E4FF');
            c.emissiveIntensity = 0.85;
            o.material = c;
            this.portalVeilMats.push(c);
          }
        }
      });
    });

    // Window droplets overlays on curved glass & east glass
    const glassRoot = roomScene.getObjectByName('window_curtain_wall');
    if (glassRoot) {
      const sources: THREE.Mesh[] = [];
      glassRoot.traverse((o) => {
        if (o instanceof THREE.Mesh && sources.length < 14) {
          const m = Array.isArray(o.material) ? o.material[0] : o.material;
          const transparentGlass = (m as THREE.MeshStandardMaterial).transparent || (m as THREE.MeshStandardMaterial).roughness < 0.3;
          if (transparentGlass) sources.push(o);
        }
      });
      sources.forEach((o) => {
        const ov = new THREE.Mesh(o.geometry, this.dropletMat);
        ov.position.copy(o.position);
        ov.rotation.copy(o.rotation);
        ov.scale.copy(o.scale).multiplyScalar(1.003);
        ov.renderOrder = 9;
        ov.visible = false;
        o.parent?.add(ov);
        this.dropletOverlays.push(ov);
      });
    }

    // Point light positions from manifest markers
    const markerToLight: Record<string, string> = {
      desk: 'deskLamp', read: 'floorLamp', starLamp: 'starLamp', terrace: 'terrace', fireplace: 'fireplace', bed: 'bedUnder', ceiling: 'ceiling', mezz: 'cove',
    };
    if (markerLights) {
      Object.entries(markerToLight).forEach(([mk, lk]) => {
        const arr = markerLights[mk] || markerLights[`marker_light_${mk}`];
        if (Array.isArray(arr) && arr.length === 3 && this.roomLights[lk]) {
          this.roomLights[lk].position.set(arr[0], arr[1] + (lk === 'bedUnder' ? -0.4 : 0), arr[2]);
        }
      });
    }
  }

  setCursorWorldPoint(point: THREE.Vector3 | null) {
    if (point) {
      this.cursorLight.position.lerp(point, 0.35);
      this.cursorLight.intensity = 0.55;
    } else {
      this.cursorLight.intensity = 0.2;
    }
  }

  setLampOverride(lightKey: string, on: boolean) {
    this.manualLamps.set(lightKey, on);
  }

  applyScene(def: SceneLike, roomManifest?: { anchors?: Record<string, unknown> }, immediate = false) {
    this.manualLamps.clear();
    const s = def.sky;
    this.targetSky.zenith.set(s.zenith);
    this.targetSky.horizon.set(s.horizon);
    this.targetSky.nadir.set(s.nadir);
    this.targetSky.sun.set(s.sunColor);
    this.targetSky.hemiSky.set(s.hemiSky);
    this.targetSky.hemiGround.set(s.hemiGround);
    this.targetSky.sunDir.set(s.sunDir[0], s.sunDir[1], s.sunDir[2]).normalize();
    this.targetFogColor.set(s.fogColor);
    this.targetFogDensity = s.fogDensity;
    this.targetExposure = s.exposure || 1;
    this.baseSunIntensity = s.sunIntensity;
    this.hemiBase = s.hemiIntensity;

    // Scene-specific environment fill, hemi interior scale and ceiling/cove balance (makes night/storm moody while lamps & hearth form warm pools)
    const lightProfile: Record<string, { env: number; hemiScale: number; ceilingScale: number }> = {
      dawn: { env: 0.26, hemiScale: 0.92, ceilingScale: 0.9 },
      noon: { env: 0.32, hemiScale: 1.0, ceilingScale: 1.0 },
      night: { env: 0.085, hemiScale: 0.52, ceilingScale: 0.25 },
      rain: { env: 0.17, hemiScale: 0.72, ceilingScale: 0.48 },
      spring: { env: 0.3, hemiScale: 1.0, ceilingScale: 0.95 },
      summer: { env: 0.32, hemiScale: 1.0, ceilingScale: 1.0 },
      autumn: { env: 0.28, hemiScale: 0.95, ceilingScale: 0.9 },
      winter: { env: 0.25, hemiScale: 0.9, ceilingScale: 0.8 },
      snow: { env: 0.26, hemiScale: 0.9, ceilingScale: 0.85 },
      'polar-day': { env: 0.3, hemiScale: 1.0, ceilingScale: 0.95 },
      'polar-night': { env: 0.09, hemiScale: 0.5, ceilingScale: 0.25 },
      meteor: { env: 0.1, hemiScale: 0.52, ceilingScale: 0.3 },
    };
    const lp = lightProfile[def.id] || lightProfile.noon;
    this.targetEnvIntensity = lp.env;
    this.targetHemiScale = lp.hemiScale;

    const moteProfiles: Record<string, { color: string; op: number; dirY: number; size: number; speed: number }> = {
      dawn: { color: '#FFE1B0', op: 0.4, dirY: 0.6, size: 0.068, speed: 0.7 },
      noon: { color: '#FFF4D6', op: 0.3, dirY: -0.4, size: 0.056, speed: 0.5 },
      night: { color: '#C8B4FF', op: 0.68, dirY: 0.5, size: 0.074, speed: 0.6 },
      rain: { color: '#9CC8FF', op: 0.5, dirY: -1.2, size: 0.064, speed: 1.4 },
      spring: { color: '#FFB8D4', op: 0.96, dirY: -0.55, size: 0.11, speed: 1.0 },
      summer: { color: '#D8FF8A', op: 1.0, dirY: 0.35, size: 0.088, speed: 1.2 },
      autumn: { color: '#FFBF6B', op: 0.96, dirY: -0.75, size: 0.108, speed: 1.05 },
      winter: { color: '#D6EEFF', op: 0.88, dirY: -0.5, size: 0.082, speed: 0.85 },
      snow: { color: '#F2FAFF', op: 1.0, dirY: -1.15, size: 0.094, speed: 1.2 },
      'polar-day': { color: '#FFF0C2', op: 0.56, dirY: 0.4, size: 0.072, speed: 0.7 },
      'polar-night': { color: '#8FFFD8', op: 0.92, dirY: 0.5, size: 0.088, speed: 0.9 },
      meteor: { color: '#FFE49E', op: 1.0, dirY: -1.6, size: 0.096, speed: 1.8 },
    };
    const mp = moteProfiles[def.id] || moteProfiles.dawn;
    this.targetMoteColor.set(mp.color);
    this.targetMoteOpacity = mp.op;
    this.targetMoteDirY = mp.dirY;
    this.targetMoteSize = mp.size;
    this.targetMoteSpeed = mp.speed;
    if (this.moteMat) {
      this.moteMat.uniforms.uColor.value = this.targetMoteColor.clone();
      this.moteMat.uniforms.uOpacity.value = mp.op;
      this.moteMat.uniforms.uDirY.value = mp.dirY;
      this.moteMat.uniforms.uSize.value = mp.size;
      this.moteMat.uniforms.uSpeed.value = mp.speed;
    }

    const p = def.particles as Record<string, number | boolean>;
    const num = (v: unknown) => (typeof v === 'number' ? v : v ? 1 : 0);
    this.targets.rain = num(p.rain);
    this.targets.snow = num(p.snow);
    this.targets.petals = num(p.petals);
    this.targets.leaves = num(p.leaves);
    this.targets.fireflies = num(p.fireflies);
    this.targets.stars = num(p.stars);
    this.targets.aurora = num(p.aurora);
    this.targets.meteors = num(p.meteors);
    this.targets.mist = num(p.mist);
    this.targets.lightning = p.lightning ? 1 : 0;
    this.targets.windowRain = p.windowRain ? 1 : num(p.rain) > 0.2 ? 0.6 : 0;
    this.targets.frost = num(p.frost);

    this.currentLightsTarget = { ...(def.indoor.lights as Record<string, number>) };
    this.currentLightsTarget.ceiling = (this.currentLightsTarget.ceiling ?? 0) * lp.ceilingScale;
    this.currentLightsTarget.cove = (this.currentLightsTarget.cove ?? 0) * lp.ceilingScale;
    if (immediate) {
      this.hemiScale = this.targetHemiScale;
      this.scene.environmentIntensity = this.targetEnvIntensity;
    }
    this.currentPropsTarget = { ...(def.indoor.props as Record<string, boolean>) };
    Object.entries(PROP_MAP).forEach(([key]) => {
      const entry = this.propNodes[key];
      if (entry) this.setPropNode(entry, this.currentPropsTarget[key], immediate);
    });

    this.fireplaceOn = (this.currentLightsTarget.fireplace ?? 0) > 0.05;
    if (this.projectorScreenMat) {
      const meteorMode = def.id === 'meteor' || def.id === 'polar-night' || def.id === 'night';
      const tex = def.id === 'meteor' ? this.starTexMeteor : meteorMode ? this.starTexCalm : this.starTexPort;
      this.projectorScreenMat.map = tex;
      this.projectorScreenMat.emissiveMap = tex;
      this.projectorScreenMat.needsUpdate = true;
    }
    if (immediate) {
      (this.scene.fog as THREE.FogExp2).color.copy(this.targetFogColor);
      (this.scene.fog as THREE.FogExp2).density = this.targetFogDensity;
      this.hemi.color.copy(this.targetSky.hemiSky);
      this.hemi.groundColor.copy(this.targetSky.hemiGround);
      this.hemi.intensity = s.hemiIntensity;
      this.sun.color.copy(this.targetSky.sun);
      this.sun.intensity = s.sunIntensity;
      this.renderer.toneMappingExposure = this.targetExposure;
      const u = this.skyMat.uniforms;
      (u.uZenith.value as THREE.Color).copy(this.targetSky.zenith);
      (u.uHorizon.value as THREE.Color).copy(this.targetSky.horizon);
      (u.uNadir.value as THREE.Color).copy(this.targetSky.nadir);
      (u.uSunColor.value as THREE.Color).copy(this.targetSky.sun);
      this.skyMat.uniforms.uStars.value = this.targets.stars;
      this.skyMat.uniforms.uAurora.value = this.targets.aurora;
    }
    void roomManifest;
  }

  private setPropNode(entry: { node: THREE.Object3D; baseScale: THREE.Vector3; shown: boolean; pop: number }, show: boolean, immediate = false) {
    if (entry.shown !== show || immediate) {
      entry.shown = show;
      entry.node.visible = show;
      entry.pop = immediate || !show ? 1 : 0;
      if (show) entry.node.scale.copy(entry.baseScale).multiplyScalar(immediate ? 1 : 0.4);
      else entry.node.scale.copy(entry.baseScale);
    }
  }

  private spawnMeteor(force = false) {
    for (const m of this.meteors) {
      if (!m.mesh.visible || force) {
        m.from.set(-12 + Math.random() * 34, 13 + Math.random() * 16, -38 + Math.random() * 22);
        m.dir.set(-0.68 - Math.random() * 0.3, -0.38 - Math.random() * 0.2, 0.18 + Math.random() * 0.25).normalize();
        m.speed = 24 + Math.random() * 18;
        m.dur = 1.0 + Math.random() * 0.9;
        m.t = 0;
        m.mesh.visible = true;
        m.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), m.dir);
        m.mesh.position.copy(m.from);
        return;
      }
    }
  }

  burstMeteors(count = 10) {
    let n = 0;
    for (const m of this.meteors) {
      if (!m.mesh.visible && n < count) {
        n += 1;
        this.spawnMeteorFor(m);
      }
    }
    if (n === 0) {
      for (let i = 0; i < Math.min(count, this.meteors.length); i += 1) this.spawnMeteorFor(this.meteors[i]);
    }
  }

  private spawnMeteorFor(m: { mesh: THREE.Mesh; t: number; dur: number; from: THREE.Vector3; dir: THREE.Vector3; speed: number }) {
    m.from.set(-10 + Math.random() * 32, 14 + Math.random() * 14, -36 + Math.random() * 20);
    m.dir.set(-0.68 - Math.random() * 0.3, -0.38 - Math.random() * 0.2, 0.18 + Math.random() * 0.25).normalize();
    m.speed = 24 + Math.random() * 18;
    m.dur = 1.0 + Math.random() * 0.8;
    m.t = -Math.random() * 0.6;
    m.mesh.visible = true;
    m.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), m.dir);
    m.mesh.position.copy(m.from);
  }

  private triggerLightning() {
    this.lightningFlash = 1;
    const posAttr = this.lightningLines.geometry.getAttribute('position') as THREE.BufferAttribute;
    let sx = -16 + Math.random() * 22;
    let sy = 30;
    const sz = -28 + Math.random() * 10;
    for (let seg = 0; seg < 18; seg += 1) {
      const nx = sx + (Math.random() - 0.5) * 2.2;
      const ny = sy - 1.5 - Math.random() * 0.5;
      posAttr.setXYZ(seg * 2, sx, sy, sz);
      posAttr.setXYZ(seg * 2 + 1, nx, ny, sz);
      sx = nx; sy = ny;
    }
    posAttr.needsUpdate = true;
    this.lightningLines.visible = true;
  }

  toggleFireplace(): boolean {
    const next = !this.isLampEffective('fireplace');
    this.manualLamps.set('fireplace', next);
    this.fireplaceOn = next;
    return next;
  }

  isLampEffective(key: string): boolean {
    const target = this.currentLightsTarget[key] ?? 0;
    if (this.manualLamps.has(key)) return Boolean(this.manualLamps.get(key));
    return target > 0.05;
  }

  getIndoorState() {
    const lightEffective: Record<string, number> = {};
    for (const key of Object.keys(this.currentLightsTarget)) {
      lightEffective[key] = this.isLampEffective(key) ? Math.max(0.2, this.currentLightsTarget[key]) : 0;
    }
    const propsVisible: Record<string, boolean> = {};
    Object.entries(this.propNodes).forEach(([k, v]) => { propsVisible[k] = v.node.visible; });
    return {
      lights: lightEffective,
      props: this.currentPropsTarget,
      propsVisible,
      signature: JSON.stringify({ l: lightEffective, p: propsVisible }),
      fireplaceOn: this.fireplaceOn,
    };
  }

  getIslandRoots(): THREE.Object3D[] {
    return this.islandRoots;
  }

  getRoomLightsForShadow(): THREE.DirectionalLight {
    return this.sun;
  }

  update(dt: number, elapsed: number) {
    const smooth = (cur: number, target: number, speed = 2.4) => cur + (target - cur) * (1 - Math.exp(-dt * speed));

    const u = this.skyMat.uniforms;
    (u.uZenith.value as THREE.Color).lerp(this.targetSky.zenith, 1 - Math.exp(-dt * 2.2));
    (u.uHorizon.value as THREE.Color).lerp(this.targetSky.horizon, 1 - Math.exp(-dt * 2.2));
    (u.uNadir.value as THREE.Color).lerp(this.targetSky.nadir, 1 - Math.exp(-dt * 2.2));
    (u.uSunColor.value as THREE.Color).lerp(this.targetSky.sun, 1 - Math.exp(-dt * 2.2));
    u.uTime.value = elapsed;
    u.uStars.value = smooth(u.uStars.value, this.targets.stars);
    u.uAurora.value = smooth(u.uAurora.value, this.targets.aurora);

    // Sun disc direction in sky (put opposite view or from sky.sunDir)
    const sd = this.targetSky.sunDir;
    (u.uSunDir.value as THREE.Vector3).set(sd.x, Math.max(0.12, sd.y), sd.z - 0.5).normalize();
    u.uSunDisc.value = this.targets.stars > 0.5 ? 0.35 : 1;

    const fog = this.scene.fog as THREE.FogExp2;
    fog.color.lerp(this.targetFogColor, 1 - Math.exp(-dt * 2));
    fog.density = smooth(fog.density, this.targetFogDensity, 2);

    this.hemi.color.lerp(this.targetSky.hemiSky, 1 - Math.exp(-dt * 2.5));
    this.hemi.groundColor.lerp(this.targetSky.hemiGround, 1 - Math.exp(-dt * 2.5));
    this.sun.color.lerp(this.targetSky.sun, 1 - Math.exp(-dt * 2.5));
    this.sun.position.lerp(this.targetSky.sunDir.clone().multiplyScalar(20).add(new THREE.Vector3(0.5, 2, -0.5)), 1 - Math.exp(-dt * 2));
    this.renderer.toneMappingExposure = smooth(this.renderer.toneMappingExposure, this.targetExposure, 2);
    this.scene.environmentIntensity = smooth(this.scene.environmentIntensity, this.targetEnvIntensity, 2);
    this.hemiScale = smooth(this.hemiScale, this.targetHemiScale, 2);

    if (this.moteMat) {
      this.moteMat.uniforms.uTime.value = elapsed;
      (this.moteMat.uniforms.uColor.value as THREE.Color).lerp(this.targetMoteColor, 1 - Math.exp(-dt * 3));
      this.moteMat.uniforms.uOpacity.value = smooth(this.moteMat.uniforms.uOpacity.value, this.targetMoteOpacity, 3);
      this.moteMat.uniforms.uDirY.value = smooth(this.moteMat.uniforms.uDirY.value, this.targetMoteDirY, 2.5);
      this.moteMat.uniforms.uSize.value = smooth(this.moteMat.uniforms.uSize.value, this.targetMoteSize, 3);
      this.moteMat.uniforms.uSpeed.value = smooth(this.moteMat.uniforms.uSpeed.value, this.targetMoteSpeed, 3);
    }

    if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 4.5);
      const pulse = this.lightningFlash * (0.55 + 0.45 * Math.sin(this.lightningFlash * 55));
      u.uLightning.value = pulse;
      this.hemi.intensity = smooth(this.hemi.intensity, this.hemiBase * this.hemiScale, 4) + pulse * 2.5;
      (this.lightningLines.material as THREE.LineBasicMaterial).opacity = pulse * 0.95;
      this.lightningLines.visible = pulse > 0.05;
    } else {
      u.uLightning.value = 0;
      this.hemi.intensity = smooth(this.hemi.intensity, this.hemiBase * this.hemiScale, 3);
      this.lightningLines.visible = false;
    }
    // Base sun & hemi from sky target (lerp toward actual scene intensity stored via manual baseline)
    this.sun.intensity = smooth(this.sun.intensity, this.baseSunIntensity, 3);

    if (this.targets.lightning > 0.5) {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningTimer = 5.5 + Math.random() * 7.5;
        this.triggerLightning();
      }
    }

    this.cloudMats.forEach((m) => {
      m.uniforms.uTime.value = elapsed;
      (m.uniforms.uHorizon.value as THREE.Color).lerp(this.targetFogColor, 1 - Math.exp(-dt * 2));
      (m.uniforms.uDark.value as THREE.Color).lerp(this.targetSky.nadir, 1 - Math.exp(-dt * 2));
      const lightCol = m.uniforms.uLight.value as THREE.Color;
      lightCol.lerp(this.targets.stars > 0.6 ? new THREE.Color('#6F68A8') : new THREE.Color('#FFF4EC'), 1 - Math.exp(-dt * 1.5));
    });

    this.islands.forEach((isl) => {
      isl.group.position.y = isl.baseY + Math.sin(elapsed * 0.45 + isl.phase) * 0.42;
      isl.group.rotation.y = elapsed * 0.03 + isl.phase;
    });

    // Meteors
    if (this.targets.meteors > 0.05 || (u.uStars.value > 0.6 && Math.random() < dt * 0.08)) {
      const rate = Math.max(0.15, this.targets.meteors) * 7.5;
      this.meteorTimer -= dt * rate;
      if (this.meteorTimer <= 0) {
        this.meteorTimer = 1;
        this.spawnMeteor();
      }
    }
    for (const m of this.meteors) {
      if (!m.mesh.visible) continue;
      m.t += dt;
      if (m.t < 0) {
        m.mesh.visible = false;
        continue;
      }
      if (m.t > m.dur) {
        m.mesh.visible = false;
        continue;
      }
      m.mesh.position.copy(m.from).addScaledVector(m.dir, m.t * m.speed);
      const fade = Math.sin((m.t / m.dur) * Math.PI);
      m.mesh.scale.set(1, 1, 0.7 + fade * 0.9);
    }

    // Weather uniforms
    this.rainMat.uniforms.uTime.value = elapsed;
    this.rainMat.uniforms.uOpacity.value = smooth(this.rainMat.uniforms.uOpacity.value, this.targets.rain * 0.62);
    this.snowMat.uniforms.uTime.value = elapsed;
    this.snowMat.uniforms.uOpacity.value = smooth(this.snowMat.uniforms.uOpacity.value, this.targets.snow * 0.95);
    this.petalMat.uniforms.uTime.value = elapsed;
    this.petalMat.uniforms.uOpacity.value = smooth(this.petalMat.uniforms.uOpacity.value, this.targets.petals * 0.95);
    this.leafMat.uniforms.uTime.value = elapsed;
    this.leafMat.uniforms.uOpacity.value = smooth(this.leafMat.uniforms.uOpacity.value, this.targets.leaves * 0.95);
    this.fireflyMat.uniforms.uTime.value = elapsed;
    this.fireflyMat.uniforms.uOpacity.value = smooth(this.fireflyMat.uniforms.uOpacity.value, this.targets.fireflies * 1.4);
    this.mistMat.opacity = smooth(this.mistMat.opacity, this.targets.mist * 0.32);
    this.mistMeshes.forEach((m, i) => {
      m.visible = this.mistMat.opacity > 0.01;
      m.position.x += Math.sin(elapsed * 0.2 + i) * dt * 0.25;
    });
    this.dropletMat.uniforms.uTime.value = elapsed;
    this.dropletMat.uniforms.uRain.value = smooth(this.dropletMat.uniforms.uRain.value, Math.max(this.targets.windowRain, this.targets.rain * 0.85));
    this.dropletMat.uniforms.uFrost.value = smooth(this.dropletMat.uniforms.uFrost.value, this.targets.frost);
    this.dropletOverlays.forEach((o) => { o.visible = (this.dropletMat.uniforms.uRain.value as number) > 0.01 || (this.dropletMat.uniforms.uFrost.value as number) > 0.01; });

    // Snow cover on terrace
    const snowTarget = this.targets.snow > 0.3 ? 0.85 : 0;
    this.snowCoverMat.opacity = smooth(this.snowCoverMat.opacity, snowTarget, 1.4);
    this.snowCovers.forEach((m) => { m.visible = this.snowCoverMat.opacity > 0.02; });

    // Indoor lights smooth damping
    for (const [key, light] of Object.entries(this.roomLights)) {
      const lv = this.currentLightsTarget[key] ?? 0;
      const on = this.isLampEffective(key);
      const targetI = on ? Math.max(0.15, lv) : 0;
      let intensityTarget = targetI * (key === 'ceiling' ? 5.5 : key === 'fireplace' ? 5.0 : key === 'terrace' ? 5.0 : key === 'cove' ? 4.0 : 3.4);
      if (key === 'fireplace' && intensityTarget > 0.1) {
        intensityTarget *= 0.88 + 0.12 * Math.sin(elapsed * 13) * Math.sin(elapsed * 7.3);
      }
      light.intensity = smooth(light.intensity, intensityTarget, 4);
    }

    // Glow nodes
    const lightStripByMat = new Map<THREE.MeshStandardMaterial, number>();
    this.glowNodes.forEach((g) => {
      const lv = this.currentLightsTarget[g.lightKey] ?? 0;
      const on = this.isLampEffective(g.lightKey);
      const intensity = on ? Math.max(0.35, lv) * g.scaleBoost : 0.02;
      g.materials.forEach((m) => {
        lightStripByMat.set(m, Math.max(lightStripByMat.get(m) ?? 0, intensity));
      });
    });
    lightStripByMat.forEach((val, mat) => {
      mat.emissiveIntensity = smooth(mat.emissiveIntensity, val, 5);
    });

    // Prop pop-in animation
    Object.values(this.propNodes).forEach((entry) => {
      if (!entry.shown) return;
      if (entry.pop < 1) {
        entry.pop = Math.min(1, entry.pop + dt * 3.5);
        const k = easeOutBackSmall(entry.pop);
        entry.node.scale.copy(entry.baseScale).multiplyScalar(Math.max(0.05, k));
      } else {
        entry.node.scale.copy(entry.baseScale);
      }
    });
    if (this.propNodes.summerFan?.shown) {
      this.fanBlades.forEach((b) => { b.rotation.x += dt * 9.0; });
    }

    // Fireplace flame visibility & flicker
    const fireNode = this.glowNodes.find((g) => g.lightKey === 'fireplace' && g.node.name === 'fireplace_flame');
    if (fireNode) {
      const on = this.isLampEffective('fireplace');
      fireNode.node.visible = on;
      if (on) fireNode.node.scale.y = 0.92 + 0.14 * Math.sin(elapsed * 17);
    }

    // Projector beam & screen
    const projOn = this.isLampEffective('projector');
    if (this.projectorScreenNode) this.projectorScreenNode.visible = true;
    if (this.projectorScreenMat) this.projectorScreenMat.emissiveIntensity = smooth(this.projectorScreenMat.emissiveIntensity, projOn ? 1.35 : 0.06, 4);
    if (this.projectorBeamNode) this.projectorBeamNode.visible = projOn;

    // Portal shimmer
    const portalLevel = this.currentLightsTarget.portalGlow ?? 1;
    const archLevel = this.currentLightsTarget.archGlow ?? 0.8;
    this.portalVeilMats.forEach((m, i) => {
      const level = i === 0 ? portalLevel : archLevel;
      m.emissiveIntensity = (0.75 + 0.35 * Math.sin(elapsed * 1.6 + i) + this.targets.aurora * 0.5) * Math.max(0.15, level);
    });
  }

  baseSunIntensity = 2.0;
  private hemiBase = 0.85;
}

function easeOutBackSmall(x: number): number {
  const c1 = 1.4;
  const c3 = c1 + 1;
  const t = Math.max(0, Math.min(1, x)) - 1;
  return 1 + c3 * t * t * t + c1 * t * t;
}
