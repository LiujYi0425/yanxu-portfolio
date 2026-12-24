/**
 * 面部动作编码（FACS）表情权重路由、生理瞬目曲线与形态键写入工具。
 * 纯函数模块：不引用 window、document 或 Three。
 */

export const MORPH_NAMES = [
  'browInnerUp',
  'browOuterUp',
  'browDown',
  'eyeWide',
  'cheekSquint',
  'eyeSquint',
  'eyeBlinkLeft',
  'eyeBlinkRight',
  'mouthSmileLeft',
  'mouthSmileRight',
  'mouthDimple',
  'mouthFrown',
  'mouthPucker',
  'lipPress',
  'lipsPart',
  'jawOpen',
  'chinRaise',
  'noseSneer',
  'mouthStretch',
] as const;

export type MorphName = (typeof MORPH_NAMES)[number];

/** 各几何键常见的字典别名，全部指向同一个形变下标。 */
export const MORPH_ALIASES: Record<MorphName, string[]> = {
  browInnerUp: ['browInnerUp', 'AU1'],
  browOuterUp: ['browOuterUp', 'AU2'],
  browDown: ['browDown', 'AU4'],
  eyeWide: ['eyeWide', 'AU5'],
  cheekSquint: ['cheekSquint', 'AU6'],
  eyeSquint: ['eyeSquint', 'AU7'],
  eyeBlinkLeft: ['eyeBlinkLeft', 'blink_L', 'eyeBlink_L'],
  eyeBlinkRight: ['eyeBlinkRight', 'blink_R', 'eyeBlink_R'],
  mouthSmileLeft: ['mouthSmileLeft', 'AU12_L', 'mouthSmileL'],
  mouthSmileRight: ['mouthSmileRight', 'AU12_R', 'mouthSmileR'],
  mouthDimple: ['mouthDimple', 'AU14'],
  mouthFrown: ['mouthFrown', 'AU15'],
  mouthPucker: ['mouthPucker', 'AU18'],
  lipPress: ['lipPress', 'AU24', 'mouthPress'],
  lipsPart: ['lipsPart', 'AU25'],
  jawOpen: ['jawOpen', 'AU26'],
  chinRaise: ['chinRaise', 'AU17'],
  noseSneer: ['noseSneer', 'AU9'],
  mouthStretch: ['mouthStretch', 'AU20'],
};

const clamp01 = (v: number): number => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);
const finiteOrZero = (v: number | undefined): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

export interface AdaptedFacs {
  morph: Record<string, number>;
  uniforms: { uBlush: number; uPupilScale: number };
}

/**
 * 把 03 规范的 AU 权重表（AU1…AU43 + Blush + PupilDilate）转成 19 个几何形态键。
 * - AU12 对称拆到左右嘴角各 w（若显式传 AU12_L / AU12_R 可覆盖单侧实现歪嘴笑）；
 * - AU17 在有 chinRaise 时直写，否则按 lipPress+=0.5w、mouthPucker+=0.4w 近似，最后统一截断到 0..1；
 * - AU43 与眨眼曲线按 max 合成到左右眨眼键；
 * - uPupilScale = 1 + 0.35 * PupilDilate（PupilDilate 限幅在 [-1,1]，静息 0 时严格等于 1）。
 */
export function adaptFacsToMorphTargets(
  auWeights: Record<string, number>,
  blinkCurve = 0,
  hasChinRaise = true,
): AdaptedFacs {
  const au = (k: string): number => clamp01(finiteOrZero(auWeights[k]));
  const smile = au('AU12');
  const smileL = auWeights['AU12_L'] !== undefined ? au('AU12_L') : smile;
  const smileR = auWeights['AU12_R'] !== undefined ? au('AU12_R') : smile;
  const au17 = au('AU17');

  let lipPress = au('AU24');
  let mouthPucker = au('AU18');
  if (!hasChinRaise) {
    lipPress = clamp01(lipPress + 0.5 * au17);
    mouthPucker = clamp01(mouthPucker + 0.4 * au17);
  }

  const close = Math.max(au('AU43'), clamp01(blinkCurve));
  const blink = clamp01(close);
  const dilateRaw = Number.isFinite(auWeights['PupilDilate']) ? auWeights['PupilDilate'] : 0;
  const dilate = Math.min(1, Math.max(-1, dilateRaw));

  const morph: Record<string, number> = {
    browInnerUp: au('AU1'),
    browOuterUp: au('AU2'),
    browDown: au('AU4'),
    eyeWide: au('AU5'),
    cheekSquint: au('AU6'),
    eyeSquint: au('AU7'),
    eyeBlinkLeft: blink,
    eyeBlinkRight: blink,
    mouthSmileLeft: smileL,
    mouthSmileRight: smileR,
    mouthDimple: au('AU14'),
    mouthFrown: au('AU15'),
    mouthPucker,
    lipPress,
    lipsPart: au('AU25'),
    jawOpen: au('AU26'),
    chinRaise: hasChinRaise ? au17 : 0,
    noseSneer: au('AU9'),
    mouthStretch: au('AU20'),
  };
  for (const k of MORPH_NAMES) morph[k] = clamp01(morph[k]);

  return {
    morph,
    uniforms: {
      uBlush: au('Blush'),
      uPupilScale: 1 + 0.35 * dilate,
    },
  };
}

/**
 * 纯数据形态的类网格接口（Three.js Mesh 结构天然兼容）。
 * 行为约定：本函数写精确目标值——先把所有命中同一形变下标的名称合并进 index→weight 映射
 * （同一下标取 max 后截断 0..1，绝不重复累加），再对每个 index 只写一次；
 * 本次权重表未提及的形变下标保持原值，由调用方决定是否另行淡出。
 */
export function applyFacsToMesh(
  meshes: Array<{
    morphTargetDictionary?: Record<string, number>;
    morphTargetInfluences?: number[];
  }>,
  morphWeights: Record<string, number>,
  uniformsTarget?: { blush?: number; pupilScale?: number },
): void {
  for (const mesh of meshes) {
    const dict = mesh.morphTargetDictionary;
    const inf = mesh.morphTargetInfluences;
    if (!dict || !inf) continue;
    const byIndex = new Map<number, number>();
    for (const [name, raw] of Object.entries(morphWeights)) {
      const idx = dict[name];
      if (idx === undefined || !Number.isInteger(idx) || idx < 0 || idx >= inf.length) continue;
      const w = clamp01(raw);
      byIndex.set(idx, Math.max(byIndex.get(idx) ?? 0, w));
    }
    for (const [idx, w] of byIndex) {
      inf[idx] = w;
    }
  }
  if (uniformsTarget) {
    const blush = morphWeights['uBlush'] ?? morphWeights['Blush'];
    if (blush !== undefined) uniformsTarget.blush = clamp01(blush);
    if (morphWeights['uPupilScale'] !== undefined) {
      uniformsTarget.pupilScale = Math.max(0.5, morphWeights['uPupilScale']);
    } else if (morphWeights['PupilDilate'] !== undefined) {
      uniformsTarget.pupilScale = 1 + 0.35 * Math.min(1, Math.max(-1, morphWeights['PupilDilate']));
    }
  }
}

/** 根据实际字典中存在的键名判断是否有 chinRaise 几何键（自动排除仅别名占位的空键由调用方判断）。 */
export function meshHasChinRaise(mesh: { morphTargetDictionary?: Record<string, number> }): boolean {
  return Boolean(mesh.morphTargetDictionary && mesh.morphTargetDictionary['chinRaise'] !== undefined);
}

const smoothstep = (u: number): number => {
  const x = Math.min(1, Math.max(0, u));
  return x * x * (3 - 2 * x);
};

function hashUnit(index: number, seedOffset: number): number {
  let h = (Math.imul(index ^ 0x9e3779b9, 0x85ebca6b) + Math.imul(seedOffset | 0, 0xc2b2ae35)) >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b) >>> 0;
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const BLINK_SEQ_LEN = 64;
const blinkPrefixCache = new Map<number, { prefix: number[]; total: number }>();

function blinkSchedule(seedOffset: number): { prefix: number[]; total: number } {
  const key = seedOffset | 0;
  const hit = blinkPrefixCache.get(key);
  if (hit) return hit;
  const prefix: number[] = [];
  let acc = 0;
  for (let i = 0; i < BLINK_SEQ_LEN; i++) {
    prefix.push(acc);
    // 间隔分布 2.8–5.5s，均值约 4.15s。
    const u = hashUnit(i + 17, key);
    const v = hashUnit(i + 911, key);
    const bell = (u + v) * 0.5;
    const interval = 2.8 + 2.7 * Math.min(1, Math.max(0, bell * 0.72 + v * 0.28));
    acc += interval;
  }
  const built = { prefix, total: acc };
  blinkPrefixCache.set(key, built);
  return built;
}

/** 单次瞬目解析曲线：闭合 90ms、峰值停留 35ms、睁开 160ms（总 285ms）。 */
export function singleBlinkCurve(elapsedMs: number): number {
  if (elapsedMs <= 0 || elapsedMs >= 285) return 0;
  if (elapsedMs < 90) {
    const u = elapsedMs / 90;
    return Math.pow(u, 2.2);
  }
  if (elapsedMs <= 125) return 1;
  const t = elapsedMs - 125;
  if (t <= 90) {
    const u = t / 90;
    return 1 - 0.94 * (1 - (1 - u) * (1 - u));
  }
  const u2 = (t - 90) / 70;
  return 0.06 * Math.pow(Math.max(0, 1 - u2), 1.8);
}

/** 平滑三段瞬目曲线（闭合 smoothstep、停留 1、睁开 smoothstep）。 */
export function smoothBlinkCurve(elapsedMs: number): number {
  if (elapsedMs <= 0 || elapsedMs >= 285) return 0;
  if (elapsedMs < 90) return smoothstep(elapsedMs / 90);
  if (elapsedMs <= 125) return 1;
  return 1 - smoothstep((elapsedMs - 125) / 160);
}

/**
 * 解析式自然眨眼曲线：任意时刻 t（秒）直接返回 [0,1] 闭眼度，不需要定时器或内部可变状态。
 * 以 64 次伪随机瞬目构成循环日程（seedOffset 改变相位与间隔序列），峰值精确为 1。
 */
export function blinkCurveAt(timeSec: number, seedOffset = 0): number {
  if (!Number.isFinite(timeSec)) return 0;
  const { prefix, total } = blinkSchedule(seedOffset);
  const tLocal = ((timeSec % total) + total) % total;
  let lo = 0;
  let hi = BLINK_SEQ_LEN - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (prefix[mid] <= tLocal) lo = mid;
    else hi = mid - 1;
  }
  const elapsedMs = (tLocal - prefix[lo]) * 1000;
  return smoothBlinkCurve(elapsedMs);
}

export function createBlinkController(seed = 1): { blinkCurveAt: (timeSec: number) => number; sampleInterval: () => number } {
  const offset = (Math.imul(seed | 0, 2654435761) >>> 0) % 10007;
  let cursor = 0;
  return {
    blinkCurveAt: (timeSec: number) => blinkCurveAt(timeSec, offset),
    sampleInterval: () => {
      const s = blinkSchedule(offset);
      const i = cursor % BLINK_SEQ_LEN;
      cursor += 1;
      const start = s.prefix[i];
      const end = i + 1 < s.prefix.length ? s.prefix[i + 1] : s.total;
      return end - start;
    },
  };
}

export interface FacsPreset {
  nameZh: string;
  au: Record<string, number>;
}

/** 03 规范 20 个代号 + 常用补充表情的 AU 配方（nameZh 全部纯中文，供界面直接展示）。 */
export const FACS_PRESETS: Record<string, FacsPreset> = {
  NEUTRAL: { nameZh: '平和自然', au: {} },
  SOFT_SMILE: { nameZh: '温柔浅笑', au: { AU12: 0.35, AU6: 0.15, Blush: 0.12 } },
  SHY_SMILE: { nameZh: '害羞微笑', au: { AU12: 0.45, AU6: 0.55, AU7: 0.35, Blush: 0.55 } },
  JOY_OPEN: { nameZh: '惊喜笑颜', au: { AU12: 0.55, AU6: 0.45, AU25: 0.15, Blush: 0.25 } },
  CURIOUS: { nameZh: '好奇端详', au: { AU1: 0.15, AU2: 0.35, AU5: 0.3 } },
  FOCUS: { nameZh: '认真专注', au: { AU4: 0.1, AU7: 0.12, AU24: 0.12 } },
  YAWN: { nameZh: '困倦哈欠', au: { AU7: 0.35, AU25: 0.3, AU43: 0.4 } },
  SLEEPY: { nameZh: '困倦半阖', au: { AU43: 0.55, AU15: 0.1 } },
  ASLEEP: { nameZh: '熟睡闭眼', au: { AU43: 1, AU12: 0.08 } },
  DAYDREAM: { nameZh: '放空走神', au: { AU43: 0.25, AU12: 0.12 } },
  SIP_CONTENT: { nameZh: '喝水满足', au: { AU43: 0.45, AU12: 0.3 } },
  PLEASANT: { nameZh: '惬意舒适', au: { AU12: 0.38, AU6: 0.35, AU43: 0.3, Blush: 0.15 } },
  SURPRISED: { nameZh: '受惊睁大', au: { AU5: 0.65, AU26: 0.5, AU2: 0.45, PupilDilate: 0.6 } },
  TSUNDERE: { nameZh: '傲娇撇嘴', au: { AU14: 0.45, AU18: 0.25, AU4: 0.28, AU7: 0.22, Blush: 0.5 } },
  HAPPY_MUSIC: { nameZh: '陶醉律动', au: { AU12: 0.32, AU6: 0.2, AU43: 0.4 } },
  WONDER_SKY: { nameZh: '仰望惊叹', au: { AU1: 0.3, AU2: 0.45, AU5: 0.5, AU25: 0.18, PupilDilate: 0.35 } },
  WISH: { nameZh: '闭眼许愿', au: { AU43: 1, AU6: 0.3, AU12: 0.35 } },
  COLD_SHIVER: { nameZh: '寒冷微蹙', au: { AU4: 0.35, AU7: 0.3, AU17: 0.15 } },
  CONCERN: { nameZh: '担心挂念', au: { AU1: 0.35, AU4: 0.2 } },
  SMUG: { nameZh: '小得意俏皮', au: { AU12: 0.42, AU7: 0.2 } },
  SWEET_SMILE: { nameZh: '甜美微笑', au: { AU12: 0.75, AU6: 0.6, AU25: 0.1, Blush: 0.15, PupilDilate: 0.22 } },
  MYSTERIOUS: { nameZh: '神秘轻哂', au: { AU12_L: 0.45, AU12_R: 0.1, AU14: 0.22, AU7: 0.3, AU2: 0.2, AU43: 0.06 } },
  SHY_BLUSH: { nameZh: '害羞心动', au: { AU12: 0.45, AU6: 0.55, AU7: 0.35, AU24: 0.08, Blush: 0.75, PupilDilate: 0.5 } },
  SURPRISE: { nameZh: '惊喜初绽', au: { AU1: 0.4, AU2: 0.5, AU5: 0.65, AU26: 0.35, AU25: 0.2, PupilDilate: 0.6 } },
  READING: { nameZh: '凝神阅读', au: { AU4: 0.16, AU7: 0.22, AU24: 0.14, AU43: 0.12, PupilDilate: -0.14 } },
  EATING: { nameZh: '细细品味', au: { AU12: 0.3, AU6: 0.25, AU43: 0.25, AU18: 0.15, Blush: 0.15 } },
  POUT: { nameZh: '微嘟委屈', au: { AU1: 0.35, AU4: 0.22, AU15: 0.32, AU17: 0.2, AU18: 0.2, Blush: 0.2 } },
  STARRY_JOY: { nameZh: '星辉雀跃', au: { AU1: 0.25, AU2: 0.4, AU5: 0.45, AU12: 0.62, AU6: 0.45, Blush: 0.35, PupilDilate: 0.5 } },
  COZY_RELAX: { nameZh: '放松惬意', au: { AU12: 0.38, AU6: 0.35, AU43: 0.3, Blush: 0.15, PupilDilate: 0.12 } },
  ALERT: { nameZh: '警觉屏息', au: { AU1: 0.4, AU2: 0.5, AU5: 0.85, AU26: 0.2, PupilDilate: 0.2 } },
  WRONGED: { nameZh: '悲伤委屈', au: { AU1: 0.5, AU4: 0.3, AU15: 0.5, AU17: 0.2, AU43: 0.08 } },
};

/** 03 规范定义的 20 个循环代号顺序（供消息 21301「下一个表情」循环切换）。 */
export const FACS_CODE_ORDER: string[] = [
  'NEUTRAL',
  'SOFT_SMILE',
  'SHY_SMILE',
  'JOY_OPEN',
  'CURIOUS',
  'FOCUS',
  'YAWN',
  'SLEEPY',
  'ASLEEP',
  'DAYDREAM',
  'SIP_CONTENT',
  'PLEASANT',
  'SURPRISED',
  'TSUNDERE',
  'HAPPY_MUSIC',
  'WONDER_SKY',
  'WISH',
  'COLD_SHIVER',
  'CONCERN',
  'SMUG',
];

export const FACS_CODE_LABEL_ZH: Record<string, string> = Object.fromEntries(
  Object.entries(FACS_PRESETS).map(([k, v]) => [k, v.nameZh]),
);

export function auForFacsCode(code: string): Record<string, number> {
  const preset = FACS_PRESETS[code];
  return preset ? { ...preset.au } : {};
}
