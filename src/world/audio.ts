/**
 * 「拾光棱室」Web Audio 运行时：环境声等功率／线性交叉淡化、交互音效并发与冷却限流、
 * 手势解锁、localStorage 静音持久化、页面可见性挂起与销毁清理。
 * 路径一律按传入的 baseUrl 拼接（支持 GitHub Pages 子路径部署），忽略清单内的绝对根 path。
 */

export interface WorldAudio {
  ready(): Promise<boolean>;
  unlock(): Promise<void>;
  setScene(sceneId: string): void;
  playTrigger(triggerKey: string, opts?: { volume?: number; rate?: number }): void;
  setMuted(muted: boolean): void;
  isMuted(): boolean;
  toggleMuted(): boolean;
  setVolume(v: number): void;
  suspend(): void;
  resume(): void;
  dispose(): void;
}

interface AudioFileItem {
  file: string;
  path?: string;
  zhLabel?: string;
  durationSec?: number;
  loop?: boolean;
  crossfadeSec?: number;
  maxVoices?: number;
}

interface AudioManifest {
  version?: number;
  basePath?: string;
  ambient: Record<string, AudioFileItem>;
  sfx: Record<string, AudioFileItem>;
  triggers: Record<string, string[]>;
  sceneAmbient: Record<string, string>;
}

interface SfxVoice {
  source: AudioBufferSourceNode;
  gain: GainNode;
  sfxId: string;
  triggerKey: string;
}

interface AmbientVoice {
  source: AudioBufferSourceNode;
  gain: GainNode;
  id: string;
}

const STORAGE_KEY = 'prism:world:muted';
const GLOBAL_MAX_VOICES = 8;
const AMBIENT_CROSSFADE_SEC = 1.8;

type AudioContextCtor = new () => AudioContext;

function resolveAudioContextCtor(): AudioContextCtor | null {
  if (typeof window !== 'undefined') {
    const w = window as unknown as { AudioContext?: AudioContextCtor; webkitAudioContext?: AudioContextCtor };
    const ctor = w.AudioContext || w.webkitAudioContext;
    if (ctor) return ctor;
  }
  const g = globalThis as unknown as { AudioContext?: AudioContextCtor };
  return g.AudioContext ?? null;
}

function readStoredMuted(): boolean {
  try {
    if (typeof localStorage !== 'undefined') {
      const v = localStorage.getItem(STORAGE_KEY);
      if (v === '1') return true;
      if (v === '0') return false;
    }
  } catch {
    // 隐私模式或受限环境忽略存储异常
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(STORAGE_KEY) === '1';
    }
  } catch {
    // 静默降级
  }
  return false;
}

function persistMuted(muted: boolean): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, muted ? '1' : '0');
      return;
    }
  } catch {
    // 忽略
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, muted ? '1' : '0');
    }
  } catch {
    // 忽略
  }
}

function wallNowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') return performance.now();
  return Date.now();
}

export function createAudioEngine(options: { baseUrl: string }): WorldAudio {
  let base = String(options?.baseUrl || '/').trim();
  if (!base.startsWith('/') && !/^https?:\/\//i.test(base)) base = `/${base}`;
  base = base.replace(/\/+$/, '');
  const audioBase = `${base}/world/audio/`;

  let manifest: AudioManifest | null = null;
  let manifestPromise: Promise<AudioManifest | null> | null = null;
  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let ambientBus: GainNode | null = null;
  let unlocked = false;
  let disposed = false;
  let hidden = false;
  let muted = readStoredMuted();
  let volume = 1;
  let desiredSceneId = 'dawn';
  let ambientVoice: AmbientVoice | null = null;
  let ambientToken = 0;
  const sfxVoices = new Set<SfxVoice>();
  const lastTriggerMs = new Map<string, number>();
  const decodedBuffers = new Map<string, AudioBuffer>();
  const pendingDecodes = new Map<string, Promise<AudioBuffer | null>>();
  let listenerAttached = false;

  const safeRamp = (param: AudioParam, target: number, durationSec: number, startValue?: number): void => {
    try {
      const t0 = ctx ? ctx.currentTime : 0;
      if (startValue !== undefined && typeof param.setValueAtTime === 'function') param.setValueAtTime(startValue, t0);
      if (typeof param.linearRampToValueAtTime === 'function') param.linearRampToValueAtTime(target, t0 + durationSec);
      else param.value = target;
    } catch {
      try {
        param.value = target;
      } catch {
        // 忽略 AudioParam 异常
      }
    }
  };

  const disconnectNode = (node: { disconnect?: () => void } | null): void => {
    if (!node || typeof node.disconnect !== 'function') return;
    try {
      node.disconnect();
    } catch {
      // 已断开
    }
  };

  const loadBuffer = (file: string): Promise<AudioBuffer | null> => {
    if (disposed || !ctx) return Promise.resolve(null);
    if (decodedBuffers.has(file)) return Promise.resolve(decodedBuffers.get(file) ?? null);
    const pending = pendingDecodes.get(file);
    if (pending) return pending;

    const context = ctx;
    const task: Promise<AudioBuffer | null> = (async () => {
      try {
        const res = await fetch(`${audioBase}${file}`);
        if (!res || (res.ok === false)) return null;
        const bytes = await res.arrayBuffer();
        if (!bytes || typeof bytes.byteLength !== 'number') return null;
        const buffer = await new Promise<AudioBuffer | null>((resolve) => {
          let settled = false;
          const done = (b: AudioBuffer | null): void => {
            if (settled) return;
            settled = true;
            resolve(b || null);
          };
          try {
            const ret = context.decodeAudioData(
              bytes.slice(0),
              (b: AudioBuffer) => done(b),
              () => done(null),
            ) as unknown as Promise<AudioBuffer> | undefined;
            if (ret && typeof ret.then === 'function') {
              ret.then((b) => done(b), () => done(null));
            }
          } catch {
            done(null);
          }
        });
        if (buffer && !disposed) {
          decodedBuffers.set(file, buffer);
          return buffer;
        }
        return null;
      } catch {
        return null;
      }
    })();

    const wrapped = task
      .catch(() => null)
      .then((b) => {
        if (!b) pendingDecodes.delete(file);
        return b;
      });
    pendingDecodes.set(file, wrapped);
    return wrapped;
  };

  const clearAmbient = (fadeSec = 0): void => {
    ambientToken += 1;
    const old = ambientVoice;
    ambientVoice = null;
    if (!old) return;
    const t0 = ctx ? ctx.currentTime : 0;
    try {
      old.source.onended = null;
      if (fadeSec > 0) safeRamp(old.gain.gain, 0, fadeSec);
      old.source.stop(fadeSec > 0 ? t0 + fadeSec : undefined);
    } catch {
      // 源可能已停止
    }
    disconnectNode(old.source);
    disconnectNode(old.gain);
  };

  const syncAmbient = async (): Promise<void> => {
    if (disposed || !ctx || !ambientBus || !unlocked) return;
    const ambId = manifest?.sceneAmbient?.[desiredSceneId];
    if (muted || hidden || !manifest || !ambId || !manifest.ambient[ambId]) {
      if (ambientVoice) clearAmbient(muted ? 0.25 : 0);
      return;
    }
    if (ambientVoice && ambientVoice.id === ambId) return;
    const myToken = ambientToken + 1;
    ambientToken = myToken;
    const buf = await loadBuffer(manifest.ambient[ambId].file);
    if (!buf || disposed || !ctx || !ambientBus || myToken !== ambientToken || muted || hidden) return;

    const old = ambientVoice;
    ambientVoice = null;
    const t0 = ctx.currentTime;

    const source = ctx.createBufferSource();
    source.buffer = buf;
    source.loop = true;
    const g = ctx.createGain();
    safeRamp(g.gain, 1, AMBIENT_CROSSFADE_SEC, 0);
    source.connect(g);
    g.connect(ambientBus);

    if (old) {
      try {
        old.source.onended = null;
        safeRamp(old.gain.gain, 0, AMBIENT_CROSSFADE_SEC);
        old.source.stop(t0 + AMBIENT_CROSSFADE_SEC);
      } catch {
        // 忽略旧源停止异常
      }
      disconnectNode(old.gain);
    }

    ambientVoice = { source, gain: g, id: ambId };
    try {
      source.start(0);
    } catch {
      try {
        source.start();
      } catch {
        ambientVoice = null;
      }
    }
  };

  const removeSfxVoice = (v: SfxVoice): void => {
    if (!sfxVoices.has(v)) return;
    sfxVoices.delete(v);
    try {
      v.source.onended = null;
    } catch {
      // 忽略
    }
    disconnectNode(v.source);
    disconnectNode(v.gain);
  };

  const countSfxVoices = (sfxId: string): number => {
    let n = 0;
    for (const v of sfxVoices) if (v.sfxId === sfxId) n += 1;
    return n;
  };

  const startSfxVoice = (sfxId: string, triggerKey: string, item: AudioFileItem, buf: AudioBuffer, opts?: { volume?: number; rate?: number }): void => {
    if (disposed || muted || !unlocked || !ctx || !masterGain) return;
    const perCap = Math.min(item.maxVoices ?? GLOBAL_MAX_VOICES, GLOBAL_MAX_VOICES);
    if (sfxVoices.size >= GLOBAL_MAX_VOICES || countSfxVoices(sfxId) >= perCap) return;

    try {
      const source = ctx.createBufferSource();
      source.buffer = buf;
      source.loop = false;
      if (source.playbackRate) source.playbackRate.value = Math.min(1.4, Math.max(0.7, opts?.rate ?? 1));
      const g = ctx.createGain();
      g.gain.value = Math.min(2, Math.max(0, opts?.volume ?? 1));
      const voice: SfxVoice = { source, gain: g, sfxId, triggerKey };
      source.connect(g);
      g.connect(masterGain);
      source.onended = () => removeSfxVoice(voice);
      sfxVoices.add(voice);
      try {
        source.start(0);
      } catch {
        source.start();
      }
    } catch {
      // 播放异常静默忽略
    }
  };

  const stopAllSfx = (): void => {
    for (const v of Array.from(sfxVoices)) {
      try {
        v.source.stop();
      } catch {
        // 忽略
      }
      removeSfxVoice(v);
    }
  };

  const onVisibilityChange = (): void => {
    if (disposed || !ctx) return;
    try {
      const vis = typeof document !== 'undefined' ? document.visibilityState : 'visible';
      if (vis === 'hidden') {
        hidden = true;
        safeRamp(masterGain ? masterGain.gain : null as unknown as AudioParam, 0, 0.2);
        void Promise.resolve(ctx.suspend()).catch(() => undefined);
      } else {
        hidden = false;
        if (!muted) {
          void Promise.resolve(ctx.resume()).catch(() => undefined);
          if (masterGain) safeRamp(masterGain.gain, volume, 0.25, 0);
          void syncAmbient().catch(() => undefined);
        }
      }
    } catch {
      // 页面切换异常不影响主流程
    }
  };

  const attachVisibilityListener = (): void => {
    if (listenerAttached || typeof document === 'undefined' || typeof document.addEventListener !== 'function') return;
    try {
      document.addEventListener('visibilitychange', onVisibilityChange);
      listenerAttached = true;
    } catch {
      // 忽略
    }
  };

  const detachVisibilityListener = (): void => {
    if (!listenerAttached || typeof document === 'undefined' || typeof document.removeEventListener !== 'function') return;
    try {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    } catch {
      // 忽略
    }
    listenerAttached = false;
  };

  const engine: WorldAudio = {
    async ready(): Promise<boolean> {
      if (disposed) return Promise.resolve(false);
      if (manifest) return Promise.resolve(true);
      if (!manifestPromise) {
        manifestPromise = (async () => {
          try {
            const res = await fetch(`${audioBase}audio-manifest.json`);
            if (!res || res.ok === false) return null;
            const json = (await res.json()) as AudioManifest;
            if (!json || typeof json !== 'object' || !json.ambient || !json.sfx || !json.triggers || !json.sceneAmbient) return null;
            manifest = json;
            return json;
          } catch {
            return null;
          }
        })().then((m) => {
          if (!m) manifestPromise = null;
          return m;
        });
      }
      return manifestPromise.then((m) => Boolean(m) && !disposed).catch(() => false);
    },

    async unlock(): Promise<void> {
      if (disposed) return;
      try {
        if (!ctx) {
          const Ctor = resolveAudioContextCtor();
          if (!Ctor) return;
          ctx = new Ctor();
          masterGain = ctx.createGain();
          ambientBus = ctx.createGain();
          masterGain.gain.value = muted ? 0 : volume;
          ambientBus.gain.value = 1;
          ambientBus.connect(masterGain);
          masterGain.connect(ctx.destination);
          attachVisibilityListener();
        }
        // 在第一次 await 之前同步恢复上下文，保住浏览器用户手势激活窗口。
        if (ctx.state === 'suspended' && !muted) {
          try {
            void Promise.resolve(ctx.resume()).catch(() => undefined);
          } catch {
            // 忽略
          }
        }
        unlocked = true;
        await engine.ready();
        if (disposed || !ctx) return;
        if (manifest) {
          await Promise.all(Object.values(manifest.sfx).map((item) => loadBuffer(item.file).catch(() => null)));
        }
        if (!muted && !hidden) await syncAmbient().catch(() => undefined);
      } catch {
        // 无 AudioContext 或受限环境静默降级
      }
    },

    setScene(sceneId: string): void {
      desiredSceneId = String(sceneId || 'dawn');
      if (disposed || !unlocked) return;
      void syncAmbient().catch(() => undefined);
    },

    playTrigger(triggerKey: string, opts?: { volume?: number; rate?: number }): void {
      if (disposed || muted || !unlocked || !ctx || !masterGain) return;
      if (!manifest) {
        void engine.ready();
        return;
      }
      const ids = manifest.triggers[triggerKey];
      if (!Array.isArray(ids) || ids.length === 0) return;

      const now = wallNowMs();
      const cooldownMs = triggerKey === 'footstep' ? 240 : 70;
      const prevAt = lastTriggerMs.get(triggerKey) ?? -Infinity;
      if (now - prevAt < cooldownMs) return;
      if (sfxVoices.size >= GLOBAL_MAX_VOICES) return;

      const sfxId = ids.length === 1 ? ids[0] : ids[Math.floor(Math.random() * ids.length)];
      const item = manifest.sfx[sfxId];
      if (!item || !item.file) return;

      lastTriggerMs.set(triggerKey, now);
      const cached = decodedBuffers.get(item.file);
      if (cached) {
        startSfxVoice(sfxId, triggerKey, item, cached, opts);
      } else {
        void loadBuffer(item.file)
          .then((buf) => {
            if (buf) startSfxVoice(sfxId, triggerKey, item, buf, opts);
          })
          .catch(() => undefined);
      }
    },

    setMuted(nextMuted: boolean): void {
      const next = Boolean(nextMuted);
      muted = next;
      persistMuted(next);
      if (disposed || !ctx || !masterGain) return;
      if (next) {
        safeRamp(masterGain.gain, 0, 0.25);
        clearAmbient(0.25);
        stopAllSfx();
      } else {
        try {
          void Promise.resolve(ctx.resume()).catch(() => undefined);
        } catch {
          // 忽略
        }
        safeRamp(masterGain.gain, volume, 0.25, 0);
        if (!hidden) void syncAmbient().catch(() => undefined);
      }
    },

    isMuted(): boolean {
      return muted;
    },

    toggleMuted(): boolean {
      engine.setMuted(!muted);
      return muted;
    },

    setVolume(v: number): void {
      volume = Math.min(1, Math.max(0, Number.isFinite(v) ? v : 1));
      if (disposed || !ctx || !masterGain || muted) return;
      safeRamp(masterGain.gain, volume, 0.12);
    },

    suspend(): void {
      if (disposed || !ctx) return;
      try {
        if (masterGain) safeRamp(masterGain.gain, 0, 0.2);
        void Promise.resolve(ctx.suspend()).catch(() => undefined);
      } catch {
        // 忽略
      }
    },

    resume(): void {
      if (disposed || !ctx || muted) return;
      try {
        void Promise.resolve(ctx.resume()).catch(() => undefined);
        if (masterGain) safeRamp(masterGain.gain, volume, 0.2);
        void syncAmbient().catch(() => undefined);
      } catch {
        // 忽略
      }
    },

    dispose(): void {
      if (disposed) return;
      disposed = true;
      unlocked = false;
      detachVisibilityListener();
      ambientToken += 1;
      stopAllSfx();
      if (ambientVoice) {
        try {
          ambientVoice.source.stop();
        } catch {
          // 忽略
        }
        disconnectNode(ambientVoice.source);
        disconnectNode(ambientVoice.gain);
        ambientVoice = null;
      }
      disconnectNode(ambientBus);
      disconnectNode(masterGain);
      const oldCtx = ctx;
      ctx = null;
      masterGain = null;
      ambientBus = null;
      decodedBuffers.clear();
      pendingDecodes.clear();
      lastTriggerMs.clear();
      if (oldCtx) {
        try {
          void Promise.resolve(oldCtx.close()).catch(() => undefined);
        } catch {
          // 忽略
        }
      }
    },
  };

  return engine;
}
