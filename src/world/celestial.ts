import * as THREE from 'three';

/**
 * Atrium celestial FX (meteor shower, rain-light curtain and aurora ribbons) positioned along the
 * verified clear-line-of-sight volume visible to the fixed overview camera.
 * Camera orientation never changes: billboards align once to cameraBaseQuat and stay fixed.
 */

interface StreakSlot {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  t: number;
  dur: number;
  from: THREE.Vector3;
  vel: THREE.Vector3;
  len: number;
  width: number;
  active: boolean;
}

const METEOR_LANES: Array<[number, number, number]> = [
  [-1.9, 3.0, 0.2],
  [-1.0, 2.95, 0.5],
  [-0.1, 3.05, 0.3],
  [0.8, 2.9, 0.7],
  [1.5, 3.1, 0.1],
  [-1.5, 2.75, 1.1],
];

const METEOR_COLORS = ['#FFE7A8', '#FFD27A', '#FFF6DE', '#FFCF96', '#F8E3B2'];

const STREAK_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const STREAK_FRAG = `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    float tail = pow(clamp(vUv.x, 0.0, 1.0), 2.2);
    float centerFalloff = exp(-pow((vUv.y - 0.5) * 3.6, 2.0));
    float headGlow = exp(-pow((vUv.x - 0.92) * 9.0, 2.0)) * exp(-pow((vUv.y - 0.5) * 2.6, 2.0));
    float a = (tail * centerFalloff * 0.85 + headGlow * 0.9) * uOpacity;
    if (a < 0.004) discard;
    gl_FragColor = vec4(uColor, a);
  }
`;

const AURORA_VERT = `
  uniform float uTime;
  uniform float uPhase;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 p = position;
    float wave = sin(p.x * 2.2 + uTime * 0.65 + uPhase) * 0.11 + cos(p.x * 4.1 - uTime * 0.9 + uPhase) * 0.04;
    p.y += wave * (0.35 + uv.y * 0.65);
    p.z += sin(p.x * 2.6 + uTime * 0.5 + uPhase) * 0.09;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const AURORA_FRAG = `
  uniform float uTime;
  uniform float uOpacity;
  uniform float uPhase;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  varying vec2 vUv;
  void main() {
    float vertBand = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.52, vUv.y);
    float horiz = pow(sin(vUv.x * 3.14159265), 0.85);
    float rays = 0.58 + 0.42 * sin(vUv.x * 42.0 + uTime * 1.15 + sin(vUv.x * 8.0 - uTime * 0.6) * 2.2 + uPhase);
    float shimmer = 0.8 + 0.2 * sin(uTime * 0.8 + vUv.x * 6.0 + uPhase);
    float cMix = clamp(vUv.x * 0.85 + 0.2 * sin(uTime * 0.4 + vUv.y * 3.0 + uPhase), 0.0, 1.0);
    vec3 col = mix(uColorA, uColorB, cMix);
    float a = vertBand * horiz * rays * shimmer * uOpacity;
    if (a < 0.003) discard;
    gl_FragColor = vec4(col, a);
  }
`;

export class CelestialAtriumFx {
  private scene: THREE.Scene;
  private camQuat: THREE.Quaternion;
  private camQuatInv: THREE.Quaternion;
  private quadGeo: THREE.PlaneGeometry;
  private ribbonGeo: THREE.PlaneGeometry;
  private meteors: StreakSlot[] = [];
  private rainDrops: StreakSlot[] = [];
  private auroraMeshes: THREE.Mesh[] = [];
  private auroraMats: THREE.ShaderMaterial[] = [];
  private auroraTargetOpacity = 0;
  private auroraCurOpacity = 0;
  private meteorTimer = 0;
  private wishTimer = 0;
  private wishVolleyTimer = 0;
  private disposed = false;

  constructor(scene: THREE.Scene, cameraBaseQuat: THREE.Quaternion) {
    this.scene = scene;
    this.camQuat = cameraBaseQuat.clone();
    this.camQuatInv = this.camQuat.clone().invert();
    this.quadGeo = new THREE.PlaneGeometry(1, 1);
    this.ribbonGeo = new THREE.PlaneGeometry(1.45, 0.95, 28, 10);

    const makeStreak = (colorHex: string): StreakSlot => {
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uColor: { value: new THREE.Color(colorHex) }, uOpacity: { value: 0 } },
        vertexShader: STREAK_VERT,
        fragmentShader: STREAK_FRAG,
      });
      const mesh = new THREE.Mesh(this.quadGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 9;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      return { mesh, mat, t: 0, dur: 1, from: new THREE.Vector3(), vel: new THREE.Vector3(), len: 0.8, width: 0.022, active: false };
    };

    for (let i = 0; i < 30; i += 1) this.meteors.push(makeStreak(METEOR_COLORS[i % METEOR_COLORS.length]));
    for (let i = 0; i < 30; i += 1) this.rainDrops.push(makeStreak('#A8D4FF'));

    const auroraCenters: Array<[number, number, number]> = [
      [-2.05, 2.0, -0.95],
      [-0.85, 2.15, -0.55],
      [0.35, 2.2, -0.15],
    ];
    auroraCenters.forEach((c, i) => {
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 0 },
          uPhase: { value: i * 2.1 },
          uColorA: { value: new THREE.Color('#4FEAC2') },
          uColorB: { value: new THREE.Color('#B689FF') },
        },
        vertexShader: AURORA_VERT,
        fragmentShader: AURORA_FRAG,
      });
      const mesh = new THREE.Mesh(this.ribbonGeo, mat);
      mesh.position.set(c[0], c[1], c[2]);
      mesh.quaternion.copy(this.camQuat);
      mesh.renderOrder = 8;
      mesh.frustumCulled = false;
      mesh.visible = false;
      this.scene.add(mesh);
      this.auroraMeshes.push(mesh);
      this.auroraMats.push(mat);
    });
  }

  private startMeteor(s: StreakSlot, initialT = 0, burst = false): void {
    const lane = METEOR_LANES[Math.floor(Math.random() * METEOR_LANES.length)];
    const jitter = burst ? 0.45 : 0.35;
    s.from.set(
      lane[0] + (Math.random() - 0.5) * jitter * 2,
      lane[1] + (Math.random() - 0.5) * jitter,
      lane[2] + (Math.random() - 0.5) * jitter,
    );
    s.vel.set(2.05 + Math.random() * 0.65, -0.85 - Math.random() * 0.35, 0.32 + Math.random() * 0.25);
    s.dur = 1.05 + Math.random() * 0.55;
    s.len = 0.68 + Math.random() * 0.42;
    s.width = 0.018 + Math.random() * 0.012;
    s.t = initialT * s.dur;
    s.active = true;
    s.mat.uniforms.uColor.value = new THREE.Color(METEOR_COLORS[Math.floor(Math.random() * METEOR_COLORS.length)]);
    this.placeStreak(s);
  }

  private placeStreak(s: StreakSlot, thicknessScale = 1): void {
    s.mesh.position.copy(s.from).addScaledVector(s.vel, s.t);
    // Align quad local +X with screen-space projected velocity (camera quaternion never changes)
    const vCam = s.vel.clone().applyQuaternion(this.camQuatInv);
    const ang = Math.atan2(vCam.y, vCam.x);
    const localRot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), ang);
    s.mesh.quaternion.copy(this.camQuat).multiply(localRot);
    s.mesh.scale.set(s.len, s.width * thicknessScale, 1);
  }

  burstWish(): void {
    this.wishTimer = 3.8;
    this.wishVolleyTimer = 0;
    let spawned = 0;
    for (const s of this.meteors) {
      if (!s.active) {
        this.startMeteor(s, spawned * 0.035, true);
        spawned += 1;
        if (spawned >= 18) break;
      }
    }
  }

  update(dt: number, elapsed: number, sceneId: string): void {
    if (this.disposed) return;
    const isMeteorScene = sceneId === 'meteor';
    const isRainScene = sceneId === 'rain';

    // Aurora ribbon target opacity
    const baseAurora = sceneId === 'polar-night' ? 0.95 : sceneId === 'meteor' ? 0.36 : sceneId === 'night' ? 0.26 : 0;
    if (this.wishTimer > 0) this.wishTimer = Math.max(0, this.wishTimer - dt);
    this.auroraTargetOpacity = Math.max(baseAurora, this.wishTimer > 0 ? 0.72 : 0);
    this.auroraCurOpacity += (this.auroraTargetOpacity - this.auroraCurOpacity) * Math.min(1, dt * 2.2);
    const showAurora = this.auroraCurOpacity > 0.01;
    for (let i = 0; i < this.auroraMats.length; i += 1) {
      const m = this.auroraMats[i];
      m.uniforms.uTime.value = elapsed;
      m.uniforms.uOpacity.value = this.auroraCurOpacity * 0.52;
      this.auroraMeshes[i].visible = showAurora;
    }

    // Continuous meteor shower spawning by scene + wish volley bursts
    const rate = isMeteorScene ? 10.5 : sceneId === 'night' ? 0.8 : 0;
    this.meteorTimer -= dt * rate;
    if (this.meteorTimer <= 0) {
      const slot = this.meteors.find((s) => !s.active);
      if (slot) this.startMeteor(slot);
      this.meteorTimer = 1;
    }
    if (this.wishTimer > 0) {
      this.wishVolleyTimer -= dt;
      if (this.wishVolleyTimer <= 0) {
        this.wishVolleyTimer = 0.24;
        const slot = this.meteors.find((s) => !s.active);
        if (slot) this.startMeteor(slot, 0, true);
      }
    }

    for (const s of this.meteors) {
      if (!s.active) continue;
      s.t += dt;
      if (s.t >= s.dur) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      this.placeStreak(s);
      const life = s.t / s.dur;
      s.mat.uniforms.uOpacity.value = Math.sin(life * Math.PI) * 0.95;
      s.mesh.visible = true;
    }

    // Storm rain-light curtain streaks falling in upper atrium (visible rain threads)
    for (let i = 0; i < this.rainDrops.length; i += 1) {
      const r = this.rainDrops[i];
      if (!isRainScene) {
        r.mesh.visible = false;
        continue;
      }
      const cycle = (elapsed * 2.4 + i * 0.137) % 1;
      const colIdx = i % 6;
      const baseX = -1.45 + colIdx * 0.62 + (Math.floor(i / 6) - 2) * 0.09;
      const baseZ = -0.55 + ((i * 7) % 5) * 0.14;
      r.from.set(baseX, 2.86 - cycle * 1.35, baseZ + cycle * 0.18);
      r.vel.set(0.22, -1.35, 0.18).normalize().multiplyScalar(1.35 / 0.55);
      r.t = cycle * 0.55;
      r.dur = 0.55;
      r.len = 0.34;
      r.width = 0.0065;
      this.placeStreak(r, 0.85);
      r.mat.uniforms.uOpacity.value = 0.42 * Math.sin(cycle * Math.PI);
      r.mesh.visible = true;
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const s of [...this.meteors, ...this.rainDrops]) {
      this.scene.remove(s.mesh);
      s.mat.dispose();
    }
    for (const m of this.auroraMats) m.dispose();
    for (const mesh of this.auroraMeshes) this.scene.remove(mesh);
    this.quadGeo.dispose();
    this.ribbonGeo.dispose();
  }
}
