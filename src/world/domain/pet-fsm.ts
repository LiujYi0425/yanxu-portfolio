/**
 * 「拾星」桌宠心理生理参数、32 状态有限状态机、优先级抢占、行为链与全中文独白。
 * 纯函数模块：不引用 window、document、Three 或 Math.random；随机源全部显式注入。
 */

import { FACS_PRESETS, FACS_CODE_ORDER, auForFacsCode } from './facs.ts';
import { PET_ANCHORS, isWalkable, type Layer } from './layout.ts';
import { SCENES, normalizeSceneId, type SceneId } from './scenes.ts';

export type NeedKey = 'mood' | 'energy' | 'thirst' | 'focus' | 'curiosity' | 'affinity';
export type PetNeeds = Record<NeedKey, number>;

export const NEED_KEYS: NeedKey[] = ['mood', 'energy', 'thirst', 'focus', 'curiosity', 'affinity'];

export const INITIAL_NEEDS: PetNeeds = {
  mood: 62,
  energy: 88,
  thirst: 22,
  focus: 55,
  curiosity: 52,
  affinity: 15,
};

export const PET_STATE_IDS = [
  'IdleBreath',
  'LookAround',
  'TiptoeLook',
  'Stretch',
  'Yawn',
  'Daydream',
  'DrinkWater',
  'Sit',
  'ReadBook',
  'WriteNote',
  'EatSnack',
  'ArrangeBooks',
  'SleepInBed',
  'SleepTurn',
  'ClickReact',
  'HeadPatReact',
  'WalkToTarget',
  'ToggleLight',
  'DrawCurtain',
  'OpenWardrobe',
  'WatchRain',
  'EnjoySnow',
  'StargazeWish',
  'WarmByFire',
  'FanSelf',
  'PianoHumFingers',
  'ColdShiverHug',
  'BlanketCocoon',
  'AdjustAppliance',
  'HidePeek',
  'AdmireArtwork',
  'ReturnPosture',
] as const;

export type PetStateId = (typeof PET_STATE_IDS)[number];

export const GLB_CLIPS = [
  'Idle_Breath',
  'Idle_LookAround',
  'Idle_Stretch',
  'Idle_Yawn',
  'Idle_Daydream',
  'Act_Drink',
  'Sit_Base',
  'Read_Book',
  'Write_Note',
  'Sleep_Bed',
  'React_Touch',
  'Walk_Locomotion',
  'Reach_Use',
  'Window_Gaze',
  'Idle_Tiptoe',
  'Eat_Snack',
  'Arrange_Books',
  'Sleep_Turn',
  'React_HeadPat',
  'React_Tsundere',
  'Warm_Hands',
  'Fan_Self',
  'Piano_Air',
  'Wish_Gesture',
] as const;

export type GlbClipName = (typeof GLB_CLIPS)[number];

export const P0_GLB_CLIPS: readonly GlbClipName[] = [
  'Idle_Breath',
  'Idle_LookAround',
  'Idle_Stretch',
  'Idle_Yawn',
  'Idle_Daydream',
  'Act_Drink',
  'Sit_Base',
  'Read_Book',
  'Write_Note',
  'Sleep_Bed',
  'React_Touch',
  'Walk_Locomotion',
  'Reach_Use',
  'Window_Gaze',
];

/** Sit_Base 与 Sleep_Bed 的子片段秒区间（供引擎 AnimationUtils.subclip 切片）。 */
export const SUBCLIP_WINDOWS: Record<string, { startSec: number; endSec: number }> = {
  Sit_Down: { startSec: 0, endSec: 1.2 },
  Sit_Idle: { startSec: 1.2, endSec: 4.8 },
  Stand_Up: { startSec: 4.8, endSec: 6.0 },
  Sleep_Enter: { startSec: 0, endSec: 2.5 },
  Sleep_Loop: { startSec: 2.5, endSec: 12.0 },
};

export type PetSoundEvent =
  | 'footstep'
  | 'book-open'
  | 'page-turn'
  | 'book-place'
  | 'drink-water'
  | 'water-pour'
  | 'water-drop'
  | 'water-ripple'
  | 'light-switch'
  | 'drawer-open'
  | 'door-open'
  | 'curtain-slide'
  | 'wind-chime'
  | 'star-core'
  | 'particle-bloom'
  | 'liquid-magic'
  | 'fireplace-ignite'
  | 'meteor-wish'
  | 'panel-open'
  | 'panel-close'
  | 'weather-change'
  | 'character-eat'
  | 'character-stretch'
  | null;

export interface PetPropsVisibility {
  cup?: boolean;
  book?: boolean;
  pen?: boolean;
  snack?: boolean;
  blanket?: boolean;
}

export interface PetStateDef {
  id: PetStateId;
  nameZh: string;
  priority: number;
  clip: GlbClipName;
  subclip?: string;
  overlayClip?: GlbClipName;
  fallback: GlbClipName;
  durationMin: number;
  durationMax: number;
  lock: [number, number];
  lockHard: boolean;
  exitTo: string;
  autonomous: boolean;
  facs: string;
  anchorKey?: string;
  props: PetPropsVisibility;
  soundEvent: PetSoundEvent;
  loop: 'repeat' | 'once';
  lines: [string, string];
}

interface RawStateInput {
  id: PetStateId;
  nameZh: string;
  dur: [number, number];
  clip: GlbClipName;
  subclip?: string;
  overlayClip?: GlbClipName;
  fallback: GlbClipName;
  facs: string;
  lock: [number, number];
  lockHard?: boolean;
  exitTo: string;
  autonomous: boolean;
  priority: number;
  anchorKey?: string;
  props?: PetPropsVisibility;
  soundEvent?: PetSoundEvent;
  loop?: 'repeat' | 'once';
  lines: [string, string];
}

const RAW_STATES: RawStateInput[] = [
  { id: 'IdleBreath', nameZh: '待机呼吸', dur: [4, 9], clip: 'Idle_Breath', fallback: 'Idle_Breath', facs: 'NEUTRAL', lock: [0, 0], exitTo: 'AUTONOMY_SELECTOR', autonomous: true, priority: 20, loop: 'repeat', lines: ['窗外的光慢慢落进来，连空气都变得很轻。', '我在等你忙完，也在等一朵云经过窗前。'] },
  { id: 'LookAround', nameZh: '环顾四周', dur: [3.5, 6], clip: 'Idle_LookAround', fallback: 'Idle_LookAround', facs: 'CURIOUS', lock: [0, 0], exitTo: 'IdleBreath', autonomous: true, priority: 20, loop: 'repeat', lines: ['这个房间每个角落，好像都藏着一小段故事。', '刚才那边是不是闪了一下，让我再看看。'] },
  { id: 'TiptoeLook', nameZh: '踮脚张望', dur: [2.5, 4.5], clip: 'Idle_Tiptoe', fallback: 'Idle_LookAround', facs: 'CURIOUS', lock: [0.08, 0.3], exitTo: 'IdleBreath', autonomous: true, priority: 25, loop: 'once', lines: ['再高一点就能看到窗外更远的地方了。', '踮起脚尖的时候，连目光也会变轻。'] },
  { id: 'Stretch', nameZh: '伸懒腰', dur: [3.5, 5], clip: 'Idle_Stretch', fallback: 'Idle_Stretch', facs: 'PLEASANT', lock: [0.15, 0.62], exitTo: 'IdleBreath', autonomous: true, priority: 28, soundEvent: 'character-stretch', loop: 'once', lines: ['坐久了肩膀有点僵，伸个懒腰就舒服多了。', '呼，感觉整个人都重新舒展开来了。'] },
  { id: 'Yawn', nameZh: '打哈欠', dur: [2.8, 4.2], clip: 'Idle_Yawn', fallback: 'Idle_Yawn', facs: 'YAWN', lock: [0.3, 0.68], exitTo: 'IdleBreath', autonomous: true, priority: 30, soundEvent: 'character-stretch', loop: 'once', lines: ['眼皮忽然有点沉，是午后的光太暖了吗。', '不小心打了个哈欠，你可不许笑我。'] },
  { id: 'Daydream', nameZh: '发呆走神', dur: [5, 9], clip: 'Idle_Daydream', fallback: 'Idle_Daydream', facs: 'DAYDREAM', lock: [0, 0], exitTo: 'IdleBreath', autonomous: true, priority: 20, loop: 'repeat', lines: ['刚才想到哪了，好像是窗边那片很好看的颜色。', '发一小会儿呆，灵感说不定就自己走过来了。'] },
  { id: 'DrinkWater', nameZh: '喝水', dur: [3.4, 4.4], clip: 'Act_Drink', fallback: 'Act_Drink', facs: 'SIP_CONTENT', lock: [0.56, 0.78], lockHard: true, exitTo: 'IdleBreath', autonomous: true, priority: 45, props: { cup: true }, soundEvent: 'drink-water', loop: 'once', lines: ['温水刚刚好，喝下去整个人都安静下来了。', '你也要记得喝水，别只顾着看屏幕。'] },
  { id: 'Sit', nameZh: '坐下休息', dur: [6, 14], clip: 'Sit_Base', subclip: 'Sit_Idle', fallback: 'Sit_Base', facs: 'NEUTRAL', lock: [0, 0.18], exitTo: 'AUTONOMY_SELECTOR', autonomous: true, priority: 30, loop: 'repeat', lines: ['这把椅子的高度刚刚好，坐下来就不想动了。', '在这里坐一会儿，看光影慢慢挪位置。'] },
  { id: 'ReadBook', nameZh: '翻书阅读', dur: [8, 16], clip: 'Read_Book', fallback: 'Read_Book', facs: 'FOCUS', lock: [0, 0], exitTo: 'AUTONOMY_SELECTOR', autonomous: true, priority: 30, props: { book: true }, soundEvent: 'page-turn', loop: 'repeat', lines: ['这一页写得真好，忍不住想再读一遍。', '书里的世界很安静，翻页的声音也好听。'] },
  { id: 'WriteNote', nameZh: '伏案写字', dur: [10, 14], clip: 'Write_Note', fallback: 'Write_Note', facs: 'FOCUS', lock: [0.45, 0.55], exitTo: 'AUTONOMY_SELECTOR', autonomous: true, priority: 30, props: { pen: true }, soundEvent: 'page-turn', loop: 'repeat', lines: ['把今天冒出来的小想法都记下来，就不会弄丢了。', '这一笔好像写得还不错，要接着写下去。'] },
  { id: 'EatSnack', nameZh: '茶点进食', dur: [5, 8], clip: 'Eat_Snack', fallback: 'Act_Drink', facs: 'PLEASANT', lock: [0.62, 0.8], lockHard: true, exitTo: 'IdleBreath', autonomous: true, priority: 32, props: { snack: true }, soundEvent: 'character-eat', loop: 'once', lines: ['软软的点心配暖光，味道好像变得更好了。', '慢慢吃才尝得出甜味，你也来一口吗。'] },
  { id: 'ArrangeBooks', nameZh: '整理摆书', dur: [6, 10], clip: 'Arrange_Books', fallback: 'Reach_Use', facs: 'FOCUS', lock: [0.3, 0.42], exitTo: 'IdleBreath', autonomous: true, priority: 25, soundEvent: 'page-turn', loop: 'once', lines: ['把书按颜色排好，书脊看起来就像一道小彩虹。', '这本好像站歪了，扶扶正才顺眼。'] },
  { id: 'SleepInBed', nameZh: '躺床睡觉', dur: [25, 60], clip: 'Sleep_Bed', subclip: 'Sleep_Loop', fallback: 'Sleep_Bed', facs: 'ASLEEP', lock: [0, 0.12], exitTo: 'Sit', autonomous: true, priority: 48, anchorKey: 'anchor.bed', loop: 'repeat', lines: ['被窝软软的很暖和，今天就先梦到这儿吧。', '晚安，愿你那边也有一盏留着的灯。'] },
  { id: 'SleepTurn', nameZh: '睡前翻身', dur: [2.5, 3.8], clip: 'Sleep_Turn', fallback: 'Sleep_Bed', facs: 'SLEEPY', lock: [0.15, 0.85], lockHard: true, exitTo: 'SleepInBed', autonomous: false, priority: 20, loop: 'once', lines: ['换个姿势好像更舒服一点，再躺一会儿。', '被角要盖好，可不能着凉了。'] },
  { id: 'ClickReact', nameZh: '被点击反应', dur: [1.2, 2.2], clip: 'React_Touch', fallback: 'React_Touch', facs: 'CURIOUS', lock: [0, 0], exitTo: 'IdleBreath', autonomous: false, priority: 60, loop: 'once', lines: ['嗯，怎么啦，是想找我一起玩吗。', '你碰我一下，我就知道你在这儿了。'] },
  { id: 'HeadPatReact', nameZh: '被摸头反应', dur: [2.2, 4.0], clip: 'React_HeadPat', fallback: 'React_Touch', facs: 'SHY_SMILE', lock: [0, 0], exitTo: 'IdleBreath', autonomous: false, priority: 60, loop: 'repeat', lines: ['你的手好暖和，再轻轻摸一会儿也可以。', '被这样摸摸头，心里软软的像晒过太阳。'] },
  { id: 'WalkToTarget', nameZh: '走向目标物件', dur: [2, 14], clip: 'Walk_Locomotion', fallback: 'Walk_Locomotion', facs: 'NEUTRAL', lock: [0, 0], exitTo: 'TargetAction', autonomous: false, priority: 50, soundEvent: 'footstep', loop: 'repeat', lines: ['我过去看看那个东西，你等我一下下。', '慢慢走过去，脚下的地板声音也很轻。'] },
  { id: 'ToggleLight', nameZh: '开关台灯照明', dur: [1.6, 2.4], clip: 'Reach_Use', fallback: 'Reach_Use', facs: 'NEUTRAL', lock: [0.42, 0.6], exitTo: 'AUTONOMY_SELECTOR', autonomous: true, priority: 35, anchorKey: 'anchor.lamp', soundEvent: 'light-switch', loop: 'once', lines: ['灯光亮起来的时候，房间一下子有了安全感。', '光线暗一点也很好，今晚适合安静待着。'] },
  { id: 'DrawCurtain', nameZh: '拉窗帘', dur: [2.8, 4.2], clip: 'Reach_Use', fallback: 'Reach_Use', facs: 'NEUTRAL', lock: [0.25, 0.65], exitTo: 'AUTONOMY_SELECTOR', autonomous: true, priority: 38, anchorKey: 'anchor.curtain', soundEvent: 'curtain-slide', loop: 'once', lines: ['把窗帘拉开一点，让外面的颜色进来做客。', '想把这一片夜色再拉近一点看。'] },
  { id: 'OpenWardrobe', nameZh: '开衣柜挑选', dur: [5, 8], clip: 'Reach_Use', fallback: 'Reach_Use', facs: 'CURIOUS', lock: [0.18, 0.32], exitTo: 'IdleBreath', autonomous: true, priority: 25, anchorKey: 'anchor.wardrobe', soundEvent: 'door-open', loop: 'once', lines: ['今天想换一种心情，看看哪件衣服在等我。', '衣柜里整整齐齐的，找起来也很开心。'] },
  { id: 'WatchRain', nameZh: '临窗看雨', dur: [10, 18], clip: 'Window_Gaze', fallback: 'Idle_Breath', facs: 'PLEASANT', lock: [0, 0], exitTo: 'AUTONOMY_SELECTOR', autonomous: true, priority: 40, anchorKey: 'anchor.window_rain', loop: 'repeat', lines: ['雨点敲在玻璃上的声音，像很轻的摇篮曲。', '本来有点闷的心情，看着雨落下来就慢慢散开了。'] },
  { id: 'EnjoySnow', nameZh: '临窗赏雪', dur: [10, 16], clip: 'Window_Gaze', fallback: 'Idle_Breath', facs: 'JOY_OPEN', lock: [0, 0], exitTo: 'AUTONOMY_SELECTOR', autonomous: true, priority: 40, anchorKey: 'anchor.window_snow', loop: 'repeat', lines: ['雪花落得好慢，每一片都想伸手接住。', '外面白白的很安静，像谁把世界轻轻擦了一遍。'] },
  { id: 'StargazeWish', nameZh: '观星许愿', dur: [4.5, 6.5], clip: 'Window_Gaze', overlayClip: 'Wish_Gesture', fallback: 'Idle_LookAround', facs: 'WONDER_SKY', lock: [0.32, 0.68], exitTo: 'LookAround', autonomous: true, priority: 42, anchorKey: 'anchor.window_stars', soundEvent: 'meteor-wish', loop: 'once', lines: ['流星划过去好快，还好我来得及闭上眼睛。', '我把愿望悄悄藏在心里，星星一定听得见。'] },
  { id: 'WarmByFire', nameZh: '壁炉取暖', dur: [10, 18], clip: 'Warm_Hands', fallback: 'Idle_Daydream', facs: 'PLEASANT', lock: [0, 0], exitTo: 'AUTONOMY_SELECTOR', autonomous: true, priority: 38, anchorKey: 'anchor.fireplace', soundEvent: 'fireplace-ignite', loop: 'repeat', lines: ['壁炉的火一跳一跳，手心很快就暖起来了。', '靠近一点烤烤火，指尖也不再发凉了。'] },
  { id: 'FanSelf', nameZh: '扇风纳凉', dur: [5, 9], clip: 'Fan_Self', fallback: 'Write_Note', facs: 'PLEASANT', lock: [0, 0], exitTo: 'AUTONOMY_SELECTOR', autonomous: true, priority: 35, anchorKey: 'anchor.fan', loop: 'repeat', lines: ['夏天午后真是热，扇一扇风就凉快多了。', '风里带着一点夏天的味道，吹在脸上痒痒的。'] },
  { id: 'PianoHumFingers', nameZh: '指尖默哼律动', dur: [6, 12], clip: 'Piano_Air', fallback: 'Write_Note', facs: 'HAPPY_MUSIC', lock: [0, 0], exitTo: 'IdleBreath', autonomous: true, priority: 22, anchorKey: 'anchor.piano', soundEvent: null, loop: 'repeat', lines: ['这一段旋律在心里响着，指尖跟着它走就好。', '不出声也能弹给自己听，今晚的节拍很轻。'] },
  { id: 'ColdShiverHug', nameZh: '抱臂微颤', dur: [1.8, 3.0], clip: 'React_Touch', fallback: 'Idle_Breath', facs: 'COLD_SHIVER', lock: [0, 0.18], exitTo: 'WalkToTarget', autonomous: false, priority: 70, loop: 'once', lines: ['怎么突然这么冷，先抱紧自己暖一暖。', '寒气钻进袖口了，得赶紧去找暖和的地方。'] },
  { id: 'BlanketCocoon', nameZh: '裹毛毯小憩', dur: [12, 20], clip: 'Sit_Base', subclip: 'Sit_Idle', fallback: 'Sit_Base', facs: 'PLEASANT', lock: [0, 0.2], exitTo: 'Sit', autonomous: true, priority: 34, props: { blanket: true }, loop: 'repeat', lines: ['毛毯把自己裹紧，就像被一朵云抱住了。', '这样窝着真舒服，什么烦恼都进不来。'] },
  { id: 'AdjustAppliance', nameZh: '调节风扇电器', dur: [2.4, 3.8], clip: 'Reach_Use', fallback: 'Reach_Use', facs: 'FOCUS', lock: [0.4, 0.58], exitTo: 'IdleBreath', autonomous: true, priority: 35, anchorKey: 'anchor.fan', soundEvent: 'light-switch', loop: 'once', lines: ['风调柔一点，吹久了才不会觉得干。', '屋里暖暖的润润的，待着才最舒服。'] },
  { id: 'HidePeek', nameZh: '帘侧害羞探头', dur: [4, 7], clip: 'Idle_LookAround', fallback: 'Idle_LookAround', facs: 'SHY_SMILE', lock: [0, 0], exitTo: 'IdleBreath', autonomous: true, priority: 30, anchorKey: 'anchor.curtain', loop: 'once', lines: ['被你看穿啦，其实我只是想躲起来看你找不找得到。', '从这里悄悄看一眼，你应该没有生气吧。'] },
  { id: 'AdmireArtwork', nameZh: '驻足欣赏作品', dur: [6, 10], clip: 'Idle_LookAround', fallback: 'Idle_LookAround', facs: 'CURIOUS', lock: [0, 0], exitTo: 'AUTONOMY_SELECTOR', autonomous: true, priority: 40, anchorKey: 'anchor.brand', loop: 'repeat', lines: ['这件作品的色彩配得真妙，多看一会儿都有新发现。', '创作者在这里藏的小心思，我好像看懂了。'] },
  { id: 'ReturnPosture', nameZh: '回位整理仪态', dur: [2, 3.5], clip: 'Idle_Stretch', fallback: 'Idle_Breath', facs: 'SOFT_SMILE', lock: [0.3, 0.55], exitTo: 'IdleBreath', autonomous: true, priority: 24, soundEvent: 'character-stretch', loop: 'once', lines: ['衣角理整齐，头发也拨顺，又是清清爽爽的样子。', '整理好啦，接下来无论做什么都很有精神。'] },
];

export const PET_STATES: PetStateDef[] = RAW_STATES.map((r) => ({
  id: r.id,
  nameZh: r.nameZh,
  priority: r.priority,
  clip: r.clip,
  subclip: r.subclip,
  overlayClip: r.overlayClip,
  fallback: r.fallback,
  durationMin: r.dur[0],
  durationMax: r.dur[1],
  lock: r.lock,
  lockHard: Boolean(r.lockHard),
  exitTo: r.exitTo,
  autonomous: r.autonomous,
  facs: r.facs,
  anchorKey: r.anchorKey,
  props: r.props ?? {},
  soundEvent: r.soundEvent ?? null,
  loop: r.loop ?? 'once',
  lines: r.lines,
}));

export const PET_STATE_MAP: Record<PetStateId, PetStateDef> = Object.fromEntries(
  PET_STATES.map((s) => [s.id, s]),
) as Record<PetStateId, PetStateDef>;

/** 显式 32 状态 → 24 合法 GLB 剪辑（含可选 subclip、overlayClip 与 P0 fallback）。 */
export const CLIP_FOR_STATE: Record<PetStateId, { clip: GlbClipName; subclip?: string; overlayClip?: GlbClipName; fallback: GlbClipName }> =
  Object.fromEntries(
    PET_STATES.map((s) => [s.id, { clip: s.clip, subclip: s.subclip, overlayClip: s.overlayClip, fallback: s.fallback }]),
  ) as Record<PetStateId, { clip: GlbClipName; subclip?: string; overlayClip?: GlbClipName; fallback: GlbClipName }>;

const P0_CLIPS: readonly GlbClipName[] = P0_GLB_CLIPS;

export const GLB_CLIP_FOR_STATE: Record<PetStateId, GlbClipName> = Object.fromEntries(
  PET_STATES.map((s) => [s.id, s.clip]),
) as Record<PetStateId, GlbClipName>;

// 校验内部一致性（模块加载期纯计算，供开发期断言）。
for (const s of PET_STATES) {
  if (!GLB_CLIPS.includes(s.clip)) throw new Error('invalid clip mapping');
  if (!P0_CLIPS.includes(s.fallback)) throw new Error('fallback must be P0 clip');
}

export function createRng(seed: number): () => number {
  let a = (seed >>> 0) || 0x9e3779b9;
  return function next(): number {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const clamp100 = (v: number): number => clamp(v, 0, 100);

interface SceneDriftRule {
  moodRate: number;
  energyRate: number;
  sleepEnergyMult: number;
  thirstRate: number;
  focusTarget: number;
  curiosityRate: number;
  curiosityFloor: number;
}

const SCENE_RULES: Record<SceneId, SceneDriftRule> = {
  dawn: { moodRate: 0.8, energyRate: -0.35, sleepEnergyMult: 1.1, thirstRate: 1.0, focusTarget: 62, curiosityRate: 0.8, curiosityFloor: 0 },
  noon: { moodRate: 0.4, energyRate: -0.5, sleepEnergyMult: 1.0, thirstRate: 1.8, focusTarget: 68, curiosityRate: 0.5, curiosityFloor: 0 },
  night: { moodRate: -0.3, energyRate: -0.85, sleepEnergyMult: 1.25, thirstRate: 0.9, focusTarget: 52, curiosityRate: -0.4, curiosityFloor: 0 },
  rain: { moodRate: -0.6, energyRate: -0.65, sleepEnergyMult: 1.1, thirstRate: 0.8, focusTarget: 58, curiosityRate: 0.2, curiosityFloor: 0 },
  spring: { moodRate: 1.0, energyRate: -0.4, sleepEnergyMult: 1.05, thirstRate: 1.0, focusTarget: 64, curiosityRate: 1.2, curiosityFloor: 0 },
  summer: { moodRate: -0.4, energyRate: -0.75, sleepEnergyMult: 0.95, thirstRate: 2.4, focusTarget: 55, curiosityRate: 0.3, curiosityFloor: 0 },
  autumn: { moodRate: 0.3, energyRate: -0.35, sleepEnergyMult: 1.05, thirstRate: 1.1, focusTarget: 70, curiosityRate: 0.8, curiosityFloor: 0 },
  winter: { moodRate: -0.2, energyRate: -0.65, sleepEnergyMult: 0.85, thirstRate: 0.85, focusTarget: 58, curiosityRate: 0.2, curiosityFloor: 0 },
  snow: { moodRate: 0.6, energyRate: -0.7, sleepEnergyMult: 0.72, thirstRate: 0.9, focusTarget: 60, curiosityRate: 1.8, curiosityFloor: 0 },
  'polar-day': { moodRate: 0.5, energyRate: -0.55, sleepEnergyMult: 0.8, thirstRate: 1.2, focusTarget: 65, curiosityRate: 0.6, curiosityFloor: 0 },
  'polar-night': { moodRate: -0.8, energyRate: -1.05, sleepEnergyMult: 1.3, thirstRate: 0.9, focusTarget: 45, curiosityRate: -0.2, curiosityFloor: 0 },
  meteor: { moodRate: 2.5, energyRate: -0.4, sleepEnergyMult: 1.0, thirstRate: 1.1, focusTarget: 78, curiosityRate: 6.0, curiosityFloor: 75 },
};

const AU_KEYS = ['AU1', 'AU2', 'AU4', 'AU5', 'AU6', 'AU7', 'AU12', 'AU14', 'AU15', 'AU17', 'AU18', 'AU24', 'AU25', 'AU26', 'AU43', 'Blush', 'PupilDilate'] as const;

function fullAu(partial: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const k of AU_KEYS) out[k] = clamp01(partial[k] ?? 0);
  for (const k of Object.keys(partial)) {
    if (out[k] === undefined) out[k] = clamp01(partial[k]);
  }
  return out;
}

const clamp01 = (v: number): number => clamp(Number.isFinite(v) ? v : 0, 0, 1);

// ---------------------------------------------------------------------------
// 部位点击反馈矩阵
// ---------------------------------------------------------------------------

export type PetPart = 'head' | 'hair' | 'face' | 'hand' | 'skirt' | 'body' | 'foot' | 'blank' | 'back' | 'shoulder';

export interface PartFeedbackDef {
  part: PetPart;
  labelZh: string;
  stateId: PetStateId;
  clip: GlbClipName;
  subclip?: string;
  facsCode: string;
  facs: Record<string, number>;
  textsZh: string[];
  soundEvent: PetSoundEvent;
  priority: number;
  cooldownMs: number;
  retreatMeters?: number;
  moodDelta: number;
  affinityDelta: number;
  curiosityDelta?: number;
}

export const PART_FEEDBACK: Record<PetPart, PartFeedbackDef> = {
  head: {
    part: 'head',
    labelZh: '发顶轻抚',
    stateId: 'HeadPatReact',
    clip: 'React_HeadPat',
    facsCode: 'SHY_SMILE',
    facs: fullAu({ AU12: 0.45, AU6: 0.55, AU7: 0.35, Blush: 0.55 }),
    textsZh: ['你的手好暖和，再轻轻摸一会儿也可以。', '唔，被摸头的话，脸会热起来的啦。', '像晒到了午后太阳一样，心里软软的。', '再揉一下下也可以，不过头发会乱哦。'],
    soundEvent: 'particle-bloom',
    priority: 60,
    cooldownMs: 650,
    moodDelta: 4,
    affinityDelta: 1.5,
  },
  hair: {
    part: 'hair',
    labelZh: '发梢轻拨',
    stateId: 'HeadPatReact',
    clip: 'React_HeadPat',
    facsCode: 'SHY_SMILE',
    facs: fullAu({ AU12: 0.45, AU6: 0.55, AU7: 0.35, Blush: 0.55 }),
    textsZh: ['发梢被你拨得痒痒的，别一直闹啦。', '今天的发带没有歪吧，帮我看一眼嘛。', '轻一点梳，我最宝贝这几缕软头发了。'],
    soundEvent: 'particle-bloom',
    priority: 60,
    cooldownMs: 700,
    moodDelta: 3,
    affinityDelta: 1.2,
  },
  face: {
    part: 'face',
    labelZh: '脸颊轻戳',
    stateId: 'ClickReact',
    clip: 'React_Touch',
    facsCode: 'SHY_BLUSH',
    facs: fullAu({ AU5: 0.18, AU12: 0.3, AU6: 0.35, AU18: 0.22, AU24: 0.1, Blush: 0.6 }),
    textsZh: ['脸颊肉都要被你捏扁啦，轻一点嘛。', '怎么突然戳我的脸，害我都害羞了。', '捏一下可不够，夸我一句才行。', '只准轻轻戳一下，听见没有呀。'],
    soundEvent: null,
    priority: 60,
    cooldownMs: 900,
    moodDelta: 3,
    affinityDelta: 1,
  },
  hand: {
    part: 'hand',
    labelZh: '指尖相碰',
    stateId: 'ClickReact',
    clip: 'React_Touch',
    facsCode: 'SOFT_SMILE',
    facs: fullAu({ AU12: 0.42, AU6: 0.22, AU7: 0.15, Blush: 0.3, PupilDilate: 0.12 }),
    textsZh: ['指尖碰在一起，有一点点痒痒的。', '想牵手的话，也可以直接告诉我呀。', '我抓住你啦，不许马上跑掉。', '你的手凉凉的，要不要帮你捂一下。'],
    soundEvent: 'particle-bloom',
    priority: 60,
    cooldownMs: 1000,
    moodDelta: 2,
    affinityDelta: 1,
  },
  skirt: {
    part: 'skirt',
    labelZh: '裙摆轻触',
    stateId: 'ClickReact',
    clip: 'React_Tsundere',
    facsCode: 'TSUNDERE',
    facs: fullAu({ AU14: 0.45, AU18: 0.25, AU4: 0.28, AU7: 0.22, Blush: 0.5 }),
    textsZh: ['裙摆有什么好摸的，再戳我要生气了哦。', '哼，突然碰这里，你走半步我也不理你。', '干嘛啦，裙子都要皱了，不许再戳第二次。', '才不是害羞呢，我只是想退开一点而已。'],
    soundEvent: 'character-stretch',
    priority: 60,
    cooldownMs: 850,
    retreatMeters: 0.26,
    moodDelta: -2,
    affinityDelta: 0,
  },
  body: {
    part: 'body',
    labelZh: '身侧轻触',
    stateId: 'ClickReact',
    clip: 'React_Touch',
    facsCode: 'SURPRISED',
    facs: fullAu({ AU5: 0.28, AU26: 0.12, AU12: 0.32, AU6: 0.28, Blush: 0.25, PupilDilate: 0.18 }),
    textsZh: ['呀，碰这边会痒的，别闹啦。', '我在呢，想靠近一点也可以哦。', '抱一下也可以，不过要先说好不许晃我。', '突然凑这么近，害我心跳都快了一拍。'],
    soundEvent: 'particle-bloom',
    priority: 60,
    cooldownMs: 850,
    moodDelta: 2,
    affinityDelta: 1,
  },
  foot: {
    part: 'foot',
    labelZh: '鞋尖轻点',
    stateId: 'ClickReact',
    clip: 'React_Touch',
    facsCode: 'CURIOUS',
    facs: fullAu({ AU1: 0.15, AU2: 0.35, AU5: 0.3, AU15: 0.08, Blush: 0.18 }),
    textsZh: ['鞋尖碰一下而已，你也要跟着我跳舞吗。', '别挠鞋尖呀，站不稳了你可要接住我。', '怎么连鞋子都要戳一下，真拿你没办法。'],
    soundEvent: null,
    priority: 60,
    cooldownMs: 1200,
    moodDelta: 1,
    affinityDelta: 0.6,
  },
  blank: {
    part: 'blank',
    labelZh: '远处一指',
    stateId: 'LookAround',
    clip: 'Idle_LookAround',
    facsCode: 'CURIOUS',
    facs: fullAu({ AU1: 0.15, AU2: 0.35, AU5: 0.3 }),
    textsZh: ['你指的是那边吗，我顺着看过去啦。', '好，我这就过去看看。', '那边过不去呀，换个近一点的地方吧。', '窗外好远，站在窗边看看就已经很美了。'],
    soundEvent: null,
    priority: 60,
    cooldownMs: 200,
    moodDelta: 0.5,
    affinityDelta: 0,
  },
  back: {
    part: 'back',
    labelZh: '背后轻戳',
    stateId: 'ClickReact',
    clip: 'React_Touch',
    facsCode: 'SURPRISED',
    facs: fullAu({ AU5: 0.65, AU26: 0.5, AU2: 0.45, PupilDilate: 0.6, AU12: 0.3, Blush: 0.2 }),
    textsZh: ['哇，谁在后面戳我……原来是你呀。', '吓了一跳，走路都没有声音的吗。', '突然从背后碰我，心脏都漏跳一拍啦。', '是你呀，那我就不用紧张了。'],
    soundEvent: 'particle-bloom',
    priority: 60,
    cooldownMs: 1200,
    moodDelta: 1,
    affinityDelta: 0.5,
    curiosityDelta: 6,
  },
  shoulder: {
    part: 'shoulder',
    labelZh: '肩膀轻拍',
    stateId: 'ClickReact',
    clip: 'React_Touch',
    facsCode: 'CURIOUS',
    facs: fullAu({ AU1: 0.15, AU2: 0.35, AU5: 0.3, AU12: 0.2 }),
    textsZh: ['肩膀怎么啦，是有什么事想跟我说吗。', '拍我一下我就转过来看你啦。', '肩膀有点酸的时候，被你拍一下还挺舒服。'],
    soundEvent: null,
    priority: 60,
    cooldownMs: 1100,
    moodDelta: 1,
    affinityDelta: 0.8,
  },
};

const EXTRA_MONOLOGUES: string[] = [
  '云海的边缘泛起一点粉紫，像谁不小心打翻了颜料。',
  '如果星星也有声音，大概会像露水落进杯子那样轻。',
  '我把一枚很小的愿望藏进了口袋，不告诉你放在哪儿。',
  '你专心做事的样子很好看，我就安安静静陪着你。',
  '风从门缝里溜进来，裙摆先替我知道消息啦。',
  '今天也想把普通的一刻，过得像拆礼物一样认真。',
  '雨停之后玻璃上会留下小小的月亮碎片，想不想一起看。',
  '炉火噼啪响了一声，好像替我先回答了你的话。',
  '你知道吗，书页翻动的时候会有一阵很小的风。',
  '要是困了就去躺一会儿，我会替你看着窗外的光。',
  '别把眉头皱那么紧，过来陪我发一会儿呆也好。',
  '那颗最亮的星刚才眨了一下，肯定不是我的错觉。',
  '光影挪到地毯第三道纹路的时候，我就起来走一圈。',
  '小声说一句，能这样待在一起我已经很开心啦。',
  '冷的时候把手借给我暖一暖，我也可以照顾你的。',
  '茶烟往上飘的时候，所有着急的事情都会慢下来。',
  '我数到第七片花瓣落下，就换一种新姿势陪你。',
  '走廊那边安安静静，连灰尘都在光里慢慢游。',
  '夜色越温柔，越想把好听的话留到最后一句说。',
  '别偷偷戳我衣角啦，转过头来跟我说话不好吗。',
  '窗帘拉开一条缝，星子就像排队进来做客一样。',
  '偶尔偷一小会儿懒，云朵也不会来催我们的。',
  '你要出门的时候记得看我一眼，我会在这里等你回来。',
  '愿望说出口就不灵了，所以只让月亮听见一点点。',
];

export const PET_MONOLOGUES_ZH: string[] = Array.from(
  new Set([...PET_STATES.flatMap((s) => s.lines), ...Object.values(PART_FEEDBACK).flatMap((p) => p.textsZh), ...EXTRA_MONOLOGUES]),
);

// ---------------------------------------------------------------------------
// 运行时状态与动作指令类型
// ---------------------------------------------------------------------------

export interface QueuedPetEvent {
  event: PetEvent;
  enqueuedAtMs: number;
  ttlMs: number;
  priority: number;
}

export interface PetRuntimeState {
  stateId: PetStateId;
  stateElapsedSec: number;
  durationSec: number;
  priority: number;
  lock: [number, number];
  lockHard: boolean;
  fastDrain: boolean;
  chainId: string | null;
  chainStep: number;
  chainLoop: number;
  chainTargetState: PetStateId | null;
  targetAnchor: string | null;
  moveTarget: { x: number; z: number; layer: Layer } | null;
  position: { x: number; z: number };
  clipOverride: GlbClipName | null;
  partFacsOverride: Record<string, number> | null;
  epoch: number;
  queue: QueuedPetEvent[];
  cooldowns: Record<string, number>;
  monologue: string;
  monologueUntil: number;
  monologueChannel: 'overlay' | 'gesture_say';
  facsCode: string;
  facsOverride: string | null;
  needs: PetNeeds;
  mood: number;
  energy: number;
  thirst: number;
  focus: number;
  curiosity: number;
  affinity: number;
  recent: PetStateId[];
  simTimeSec: number;
  lastDecisionAt: number;
  lastLineByState: Record<string, number>;
  scene: SceneId;
  propsState: {
    lampOn: boolean;
    curtainOpenRatio: number;
    fanOn: boolean;
    blanketOn: boolean;
    fireplaceOn: boolean;
  };
  settledEpoch: number;
  skirtPokeTimes: number[];
  sleepTurnAtSec: number;
}

export interface PetEvent {
  type: 'tap' | 'touch' | 'weather' | 'command' | 'interact' | 'scene_enter';
  part?: PetPart;
  scene?: SceneId | string;
  stateId?: string;
  chainId?: string;
  priority?: number;
  point?: [number, number, number];
  text?: string;
}

export interface PetAction {
  clip: GlbClipName;
  subclip?: string;
  overlayClip?: GlbClipName;
  loop: 'repeat' | 'once';
  crossfadeSec: number;
  anchorKey?: string;
  moveTarget?: { x: number; z: number; layer: Layer };
  facs: Record<string, number>;
  props: PetPropsVisibility;
  soundEvent: PetSoundEvent;
  monologue?: string;
  timeScale?: number;
}

export interface PetEmitEvent {
  msg: 21002;
  type: string;
  stateId?: string;
  hitArea?: string;
  scene?: string;
  facsCode?: string;
  text?: string;
}

export interface PetTickResult {
  state: PetRuntimeState;
  changed: boolean;
  action: PetAction;
  emitEvents: PetEmitEvent[];
  ok?: boolean;
  reason?: string;
  fallback?: string;
}

export interface TickContext {
  scene: SceneId;
  nowMs: number;
  rng: () => number;
  atAnchor?: boolean;
  doorsOpen?: boolean;
  position?: { x: number; z: number };
}

const ALL_AUTONOMOUS_WEIGHT: Record<PetStateId, number> = {
  IdleBreath: 10,
  LookAround: 7,
  TiptoeLook: 3.5,
  Stretch: 4,
  Yawn: 2.5,
  Daydream: 5,
  DrinkWater: 5,
  Sit: 5,
  ReadBook: 7,
  WriteNote: 6,
  EatSnack: 2.6,
  ArrangeBooks: 4,
  SleepInBed: 4,
  SleepTurn: 0,
  ClickReact: 0,
  HeadPatReact: 0,
  WalkToTarget: 0,
  ToggleLight: 2,
  DrawCurtain: 2.5,
  OpenWardrobe: 2,
  WatchRain: 6,
  EnjoySnow: 8,
  StargazeWish: 4,
  WarmByFire: 6,
  FanSelf: 6,
  PianoHumFingers: 4,
  ColdShiverHug: 0,
  BlanketCocoon: 4,
  AdjustAppliance: 3,
  HidePeek: 1.5,
  AdmireArtwork: 5,
  ReturnPosture: 2,
};

function cloneState(prev: PetRuntimeState): PetRuntimeState {
  return {
    ...prev,
    lock: [prev.lock[0], prev.lock[1]],
    queue: prev.queue.map((q) => ({ ...q, event: { ...q.event } })),
    cooldowns: { ...prev.cooldowns },
    needs: { ...prev.needs },
    recent: prev.recent.slice(),
    lastLineByState: { ...prev.lastLineByState },
    propsState: { ...prev.propsState },
    position: { ...prev.position },
    moveTarget: prev.moveTarget ? { ...prev.moveTarget } : null,
    skirtPokeTimes: prev.skirtPokeTimes.slice(),
  };
}

function mirrorNeeds(s: PetRuntimeState): void {
  for (const k of NEED_KEYS) s[k] = s.needs[k];
}

export function createPetState(seed = 20261224): PetRuntimeState {
  const rng = createRng(seed);
  const def = PET_STATE_MAP.IdleBreath;
  const durationSec = def.durationMin + (def.durationMax - def.durationMin) * rng();
  const s: PetRuntimeState = {
    stateId: 'IdleBreath',
    stateElapsedSec: 0,
    durationSec,
    priority: def.priority,
    lock: [def.lock[0], def.lock[1]],
    lockHard: def.lockHard,
    fastDrain: false,
    chainId: null,
    chainStep: 0,
    chainLoop: 0,
    chainTargetState: null,
    targetAnchor: null,
    moveTarget: null,
    position: { x: 0, z: 0.8 },
    clipOverride: null,
    partFacsOverride: null,
    epoch: 1,
    queue: [],
    cooldowns: {},
    monologue: '',
    monologueUntil: 0,
    monologueChannel: 'overlay',
    facsCode: def.facs,
    facsOverride: null,
    needs: { ...INITIAL_NEEDS },
    mood: INITIAL_NEEDS.mood,
    energy: INITIAL_NEEDS.energy,
    thirst: INITIAL_NEEDS.thirst,
    focus: INITIAL_NEEDS.focus,
    curiosity: INITIAL_NEEDS.curiosity,
    affinity: INITIAL_NEEDS.affinity,
    recent: [],
    simTimeSec: 0,
    lastDecisionAt: 0,
    lastLineByState: {},
    scene: 'dawn',
    propsState: { lampOn: false, curtainOpenRatio: 0.6, fanOn: false, blanketOn: true, fireplaceOn: true },
    settledEpoch: 0,
    skirtPokeTimes: [],
    sleepTurnAtSec: 20 + rng() * 14,
  };
  return s;
}

export function crossfadeDurationFor(priority: number, targetStateId: string): number {
  if (priority >= 100) return 0;
  if (targetStateId === 'WalkToTarget') return 0.35;
  if (priority >= 95) return 0.22;
  if (priority === 90) return 0.3;
  if (priority >= 70) return 0.5;
  if (priority >= 60) return 0.25;
  return 0.45;
}

function sampleDuration(def: PetStateDef, needs: PetNeeds, rng: () => number, fixed?: number): number {
  if (typeof fixed === 'number') return fixed;
  let d = def.durationMin + (def.durationMax - def.durationMin) * rng();
  if (needs.focus >= 75 && (def.id === 'ReadBook' || def.id === 'WriteNote')) d *= 1.4;
  return Math.round(d * 100) / 100;
}

function phaseFacsAu(stateId: PetStateId, facsCode: string, phase: number): Record<string, number> {
  if (stateId === 'Yawn') {
    if (phase < 0.3) return fullAu({ AU7: 0.35, AU25: 0.3 });
    if (phase <= 0.68) return fullAu({ AU26: 0.85, AU43: 0.85, AU4: 0.2, Blush: 0.06 });
    return fullAu({ AU43: 0.4, AU25: 0.12 });
  }
  if (stateId === 'StargazeWish' && phase >= 0.32 && phase <= 0.68) {
    return fullAu(auForFacsCode('WISH'));
  }
  if (stateId === 'WatchRain' && phase < 0.16) {
    return fullAu(auForFacsCode('CONCERN'));
  }
  return fullAu(auForFacsCode(facsCode));
}

export function tickNeeds(prev: PetNeeds, sceneId: SceneId, stateId: PetStateId, dtSec: number, flags?: Partial<PetRuntimeState['propsState']>): PetNeeds {
  const sc = SCENE_RULES[sceneId] ?? SCENE_RULES.dawn;
  const dtMin = Math.max(0, dtSec) / 60;
  const f = flags ?? {};
  const next: PetNeeds = { ...prev };

  let moodDelta = sc.moodRate;
  if (sceneId === 'rain' && stateId === 'WatchRain') moodDelta += 2.8;
  if (stateId === 'WarmByFire') moodDelta += 1.6;
  if (sceneId === 'summer' && (stateId === 'FanSelf' || f.fanOn)) moodDelta += 0.6;
  if (stateId === 'SleepInBed') moodDelta = Math.max(moodDelta, 0.1);
  next.mood = clamp100(next.mood + moodDelta * dtMin);

  let energyRate = sc.energyRate;
  if (stateId === 'SleepInBed') energyRate = 3.2 * sc.sleepEnergyMult;
  else if (stateId === 'BlanketCocoon') energyRate = 1.5 * sc.sleepEnergyMult;
  else if (stateId === 'WarmByFire') energyRate = 1.5;
  else if (sceneId === 'summer' && f.fanOn) energyRate *= 0.6;
  next.energy = clamp100(next.energy + energyRate * dtMin);

  next.thirst = clamp100(next.thirst + (sc.thirstRate + (stateId === 'FanSelf' ? 0.2 : 0)) * dtMin);

  let targetFocus = sc.focusTarget;
  if (stateId === 'ReadBook' || stateId === 'WriteNote') targetFocus = Math.min(95, targetFocus + 20);
  else if (stateId === 'Daydream') targetFocus -= 22;
  next.focus = clamp(next.focus + (targetFocus - next.focus) * (1 - Math.exp(-0.08 * dtMin)), 5, 98);

  next.curiosity = clamp100(next.curiosity + sc.curiosityRate * dtMin);
  if (next.curiosity < sc.curiosityFloor) next.curiosity = sc.curiosityFloor;
  next.affinity = clamp100(next.affinity);
  return next;
}

function matchesWhen(
  when: { scenes?: SceneId[]; needsAtLeast?: Partial<PetNeeds>; needsAtMost?: Partial<PetNeeds>; flagTrue?: string[]; flagFalse?: string[] } | undefined,
  scene: SceneId,
  needs: PetNeeds,
  flags: Record<string, boolean | number>,
): boolean {
  if (!when) return true;
  if (when.scenes && !when.scenes.includes(scene)) return false;
  if (when.needsAtLeast) {
    for (const [k, v] of Object.entries(when.needsAtLeast)) if (needs[k as NeedKey] < (v ?? 0)) return false;
  }
  if (when.needsAtMost) {
    for (const [k, v] of Object.entries(when.needsAtMost)) if (needs[k as NeedKey] > (v ?? 100)) return false;
  }
  if (when.flagTrue) {
    for (const k of when.flagTrue) if (!flags[k]) return false;
  }
  if (when.flagFalse) {
    for (const k of when.flagFalse) if (flags[k]) return false;
  }
  return true;
}

function getStateWeight(s: PetStateDef, state: PetRuntimeState): number {
  if (!s.autonomous) return 0;
  const needs = state.needs;
  const scene = state.scene;
  const cold = scene === 'winter' || scene === 'snow' || scene === 'polar-night' || scene === 'polar-day';
  const night = scene === 'night' || scene === 'polar-night';

  let gate = 1;
  if (s.id === 'EnjoySnow') gate = scene === 'snow' || scene === 'winter' ? 1 : 0;
  if (s.id === 'WatchRain') gate = scene === 'rain' ? 1 : 0;
  if (s.id === 'StargazeWish') gate = scene === 'meteor' || night ? 1 : 0;
  if (s.id === 'FanSelf') gate = scene === 'summer' || scene === 'noon' ? 1 : 0;
  if (s.id === 'WarmByFire') gate = cold && state.propsState.fireplaceOn ? 1 : 0;
  if (s.id === 'BlanketCocoon') gate = cold && state.propsState.blanketOn ? 1 : 0;
  if (s.id === 'ReadBook' || s.id === 'WriteNote') gate = needs.energy >= 18 ? 1 : 0;
  if (s.id === 'TiptoeLook' || s.id === 'ArrangeBooks') gate = needs.energy >= 40 ? 1 : 0;
  if (s.id === 'PianoHumFingers') gate = needs.mood >= 40 ? 1 : 0;
  const sleepCeiling = night ? 45 : 25;
  if (s.id === 'SleepInBed') gate = needs.energy <= sleepCeiling && scene !== 'meteor' ? 1 : 0;
  if (s.id === 'HidePeek') gate = state.affinity >= 20 ? 1 : 0;
  if (gate === 0) return 0;

  let n = 1;
  if (s.id === 'DrinkWater') n = needs.thirst < 45 ? 0.6 : 1 + Math.pow(Math.max(0, needs.thirst - 40) / 25, 2) * 4;
  else if (s.id === 'SleepInBed') n = (2 + Math.pow(Math.max(0, 50 - needs.energy) / 30, 2) * 6) * (night ? 1.8 : 1);

  if (needs.thirst >= 70 && s.id !== 'DrinkWater') n *= 1 - 0.85 * clamp((needs.thirst - 70) / 25, 0, 1);
  if (needs.energy < 20 && ['ReadBook', 'WriteNote', 'ArrangeBooks', 'TiptoeLook', 'AdmireArtwork'].includes(s.id)) n *= 0.3;
  if (['WatchRain', 'WarmByFire', 'BlanketCocoon', 'PianoHumFingers', 'ReadBook'].includes(s.id) && needs.mood < 50) {
    n *= 1 + (50 - needs.mood) / 25;
  }
  if (['LookAround', 'TiptoeLook', 'AdmireArtwork', 'ArrangeBooks'].includes(s.id)) n *= 0.6 + needs.curiosity / 45;
  if (needs.focus >= 75) {
    if (['LookAround', 'ArrangeBooks', 'OpenWardrobe'].includes(s.id)) n *= 0.3;
    if (s.id === 'ReadBook' || s.id === 'WriteNote') n *= 1.6;
  }
  if (needs.focus <= 30 && s.id === 'Daydream') n *= 3;
  if (s.id === 'Yawn' && needs.energy <= 45) n *= 1 + (45 - needs.energy) / 15;

  const sceneMult: Partial<Record<SceneId, Partial<Record<PetStateId, number>>>> = {
    meteor: { StargazeWish: 10, TiptoeLook: 6, LookAround: 2, ReadBook: 0.15, WriteNote: 0.15, SleepInBed: 0.01 },
    rain: { WatchRain: 8, PianoHumFingers: 1.6, WarmByFire: 2, Daydream: 1.4 },
    snow: { EnjoySnow: 10, WarmByFire: 4, BlanketCocoon: 3, DrinkWater: 0.8 },
    winter: { WarmByFire: 5, BlanketCocoon: 3, DrinkWater: 0.9 },
    'polar-night': { WarmByFire: 5, BlanketCocoon: 3.5, SleepInBed: 1.5 },
    summer: { FanSelf: 6, DrinkWater: 2.5, Sit: 1.3 },
    noon: { FanSelf: 2, ReadBook: 1.3, WriteNote: 1.2 },
    spring: { ArrangeBooks: 2, LookAround: 1.4, AdmireArtwork: 1.5 },
    autumn: { ReadBook: 1.6, WriteNote: 1.5 },
    night: { ReadBook: 1.5, PianoHumFingers: 1.3, Daydream: 1.4, SleepInBed: 1.4 },
    'polar-day': { DrawCurtain: 1.4, WarmByFire: 2, Stretch: 1.3 },
  };
  const a = sceneMult[scene]?.[s.id] ?? 1;
  const prefBoost = SCENES[scene].character.preferredStates.includes(s.id) ? 2.2 : 1;
  const recent = state.recent.slice(-5);
  const c = recent.filter((id) => id === s.id).length;
  const h = 1 / (1 + 0.95 * c);
  let f = 1;
  if (s.id === 'ToggleLight') {
    f = night && !state.propsState.lampOn && needs.energy > 45 ? 4 : scene === 'meteor' && state.propsState.lampOn ? 6 : 0.35;
  }
  if (s.id === 'DrawCurtain' && state.propsState.curtainOpenRatio < 0.4 && scene !== 'night') f = 3.2;
  if (s.id === 'DrinkWater' && needs.thirst >= 55) f = 2.4;

  const w = (ALL_AUTONOMOUS_WEIGHT[s.id] || 0.5) * n * a * prefBoost * h * f;
  return w > 0 && Number.isFinite(w) ? w : 0;
}

function pickAutonomous(state: PetRuntimeState, rng: () => number): { stateId: PetStateId; durationSec: number } {
  const entries: Array<{ id: PetStateId; w: number }> = [];
  let total = 0;
  for (const s of PET_STATES) {
    const w = getStateWeight(s, state);
    if (w > 0) {
      entries.push({ id: s.id, w });
      total += w;
    }
  }
  if (total <= 0 || entries.length === 0) {
    const def = PET_STATE_MAP.IdleBreath;
    return { stateId: 'IdleBreath', durationSec: sampleDuration(def, state.needs, rng) };
  }
  let r = rng() * total;
  let chosen = entries[entries.length - 1].id;
  for (const e of entries) {
    r -= e.w;
    if (r < 0) {
      chosen = e.id;
      break;
    }
  }
  return { stateId: chosen, durationSec: sampleDuration(PET_STATE_MAP[chosen], state.needs, rng) };
}

interface NextRef {
  to: PetStateId;
  freq: number;
  when?: Parameters<typeof matchesWhen>[0];
}

const NEXT_BEHAVIOR_RULES: Record<string, { add: boolean; refs: NextRef[] }> = {
  Sit: {
    add: false,
    refs: [
      { to: 'ReadBook', freq: 30 },
      { to: 'WriteNote', freq: 25 },
      { to: 'Daydream', freq: 20 },
      { to: 'DrinkWater', freq: 15, when: { needsAtLeast: { thirst: 35 } } },
      { to: 'Stretch', freq: 10, when: { needsAtMost: { energy: 60 } } },
    ],
  },
  DrinkWater: { add: true, refs: [{ to: 'ReadBook', freq: 6 }, { to: 'WriteNote', freq: 5 }] },
  WatchRain: {
    add: false,
    refs: [
      { to: 'WatchRain', freq: 32 },
      { to: 'PianoHumFingers', freq: 25 },
      { to: 'Daydream', freq: 15 },
      { to: 'DrinkWater', freq: 12, when: { needsAtLeast: { thirst: 40 } } },
    ],
  },
  StargazeWish: {
    add: false,
    refs: [{ to: 'StargazeWish', freq: 42, when: { scenes: ['meteor'] } }, { to: 'LookAround', freq: 30 }, { to: 'TiptoeLook', freq: 15 }],
  },
  WarmByFire: {
    add: true,
    refs: [{ to: 'BlanketCocoon', freq: 25, when: { needsAtLeast: { energy: 20 } } }],
  },
};

function selectNextAfter(prevId: PetStateId, state: PetRuntimeState, rng: () => number): { stateId: PetStateId; durationSec: number } {
  const rule = NEXT_BEHAVIOR_RULES[prevId];
  if (!rule) return pickAutonomous(state, rng);
  const candidates: Array<{ id: PetStateId; w: number }> = [];
  let total = 0;
  if (rule.add) {
    for (const s of PET_STATES) {
      const w = getStateWeight(s, state);
      if (w > 0) {
        candidates.push({ id: s.id, w });
        total += w;
      }
    }
  }
  const flags: Record<string, boolean | number> = { ...state.propsState };
  for (const ref of rule.refs) {
    if (!matchesWhen(ref.when, state.scene, state.needs, flags)) continue;
    const def = PET_STATE_MAP[ref.to];
    if (!def || ref.freq <= 0) continue;
    candidates.push({ id: ref.to, w: ref.freq });
    total += ref.freq;
  }
  if (total <= 0 || candidates.length === 0) return pickAutonomous(state, rng);
  let r = rng() * total;
  let chosenId = candidates[candidates.length - 1].id;
  for (const c of candidates) {
    r -= c.w;
    if (r < 0) {
      chosenId = c.id;
      break;
    }
  }
  return { stateId: chosenId, durationSec: sampleDuration(PET_STATE_MAP[chosenId], state.needs, rng) };
}

// ---------------------------------------------------------------------------
// 情境宏行为链
// ---------------------------------------------------------------------------

interface MacroStep {
  stateId: PetStateId;
  fixedDur?: number;
  anchor?: string;
  chance?: number;
  when?: Parameters<typeof matchesWhen>[0];
  curtainRatio?: number;
  lightOn?: boolean;
}

interface MacroChain {
  id: string;
  nameZh: string;
  loopProb: number;
  maxLoops: number;
  steps: MacroStep[];
}

export const MACRO_CHAINS: MacroChain[] = [
  {
    id: 'chain_desk_study',
    nameZh: '书桌读写走神链',
    loopProb: 0.45,
    maxLoops: 2,
    steps: [
      { stateId: 'Sit', fixedDur: 4, anchor: 'anchor.desk' },
      { stateId: 'WriteNote', fixedDur: 12 },
      { stateId: 'Daydream', fixedDur: 5 },
      { stateId: 'ReadBook', fixedDur: 8 },
      { stateId: 'DrinkWater', fixedDur: 3.8 },
    ],
  },
  {
    id: 'chain_winter_warm',
    nameZh: '冬季寒潮取暖链',
    loopProb: 0,
    maxLoops: 1,
    steps: [
      { stateId: 'ColdShiverHug' },
      { stateId: 'WalkToTarget', anchor: 'anchor.fireplace' },
      { stateId: 'WarmByFire', fixedDur: 13 },
      { stateId: 'BlanketCocoon', fixedDur: 14, when: { flagTrue: ['blanketOn'] } },
    ],
  },
  {
    id: 'chain_night_bed',
    nameZh: '夜晚关灯入睡链',
    loopProb: 0,
    maxLoops: 1,
    steps: [
      { stateId: 'ToggleLight', lightOn: false, when: { flagTrue: ['lampOn'] } },
      { stateId: 'DrawCurtain', curtainRatio: 0.85 },
      { stateId: 'WalkToTarget', anchor: 'anchor.bed' },
      { stateId: 'Sit', fixedDur: 4 },
      { stateId: 'SleepInBed' },
    ],
  },
  {
    id: 'chain_wake_morning',
    nameZh: '清晨苏醒舒展链',
    loopProb: 0,
    maxLoops: 1,
    steps: [
      { stateId: 'Sit', fixedDur: 4 },
      { stateId: 'Stretch' },
      { stateId: 'Yawn' },
      { stateId: 'DrawCurtain', curtainRatio: 0.85 },
      { stateId: 'DrinkWater' },
      { stateId: 'ReturnPosture' },
    ],
  },
  {
    id: 'chain_rain_heal',
    nameZh: '暴雨临窗治愈链',
    loopProb: 0.2,
    maxLoops: 1,
    steps: [
      { stateId: 'DrawCurtain', curtainRatio: 0.85 },
      { stateId: 'WalkToTarget', anchor: 'anchor.window_rain' },
      { stateId: 'WatchRain' },
      { stateId: 'PianoHumFingers', fixedDur: 7, chance: 0.35 },
    ],
  },
  {
    id: 'chain_snow_window',
    nameZh: '初雪赏雪链',
    loopProb: 0,
    maxLoops: 1,
    steps: [
      { stateId: 'LookAround', fixedDur: 2.5 },
      { stateId: 'WalkToTarget', anchor: 'anchor.window_snow' },
      { stateId: 'DrawCurtain', curtainRatio: 0.9 },
      { stateId: 'EnjoySnow' },
      { stateId: 'WarmByFire', fixedDur: 12, when: { needsAtMost: { energy: 48 } } },
    ],
  },
  {
    id: 'chain_meteor_wish',
    nameZh: '流星雨踮脚许愿链',
    loopProb: 0.6,
    maxLoops: 3,
    steps: [
      { stateId: 'WalkToTarget', anchor: 'anchor.window_stars' },
      { stateId: 'DrawCurtain', curtainRatio: 1.0 },
      { stateId: 'TiptoeLook' },
      { stateId: 'StargazeWish' },
      { stateId: 'LookAround', fixedDur: 2.5 },
    ],
  },
];

const CHAIN_MAP: Record<string, MacroChain> = Object.fromEntries(MACRO_CHAINS.map((c) => [c.id, c]));

export function weatherTriggerChain(scene: SceneId): string | null {
  switch (scene) {
    case 'winter':
      return 'chain_winter_warm';
    case 'snow':
      return 'chain_snow_window';
    case 'meteor':
      return 'chain_meteor_wish';
    case 'rain':
      return 'chain_rain_heal';
    case 'night':
    case 'polar-night':
      return 'chain_night_bed';
    case 'dawn':
    case 'polar-day':
      return 'chain_wake_morning';
    default:
      return null;
  }
}

interface ChainStepOutcome {
  done: boolean;
  cursor: number;
  loop: number;
  stateId: PetStateId;
  fixedDur?: number;
  targetAnchor?: string | null;
  chainTargetState?: PetStateId | null;
  curtainRatio?: number;
  lightOn?: boolean;
  insertWalk?: boolean;
}

function stepCondition(step: MacroStep, state: PetRuntimeState): boolean {
  const flags: Record<string, boolean | number> = { ...state.propsState };
  if (!matchesWhen(step.when, state.scene, state.needs, flags)) return false;
  if (step.curtainRatio !== undefined && state.propsState.curtainOpenRatio >= step.curtainRatio - 0.02) return false;
  if (step.lightOn !== undefined && state.propsState.lampOn !== step.lightOn) return false;
  return true;
}

function advanceChain(chainId: string, cursor: number, loopCount: number, state: PetRuntimeState, rng: () => number): ChainStepOutcome {
  const chain = CHAIN_MAP[chainId];
  if (!chain) return { done: true, cursor: 0, loop: 0, stateId: 'IdleBreath' };
  let idx = cursor;
  let loops = loopCount;
  while (idx < chain.steps.length) {
    const step = chain.steps[idx];
    if (!stepCondition(step, state) || (step.chance !== undefined && rng() > step.chance)) {
      idx++;
      continue;
    }
    const nextIdx = idx + 1;
    let chainTarget: PetStateId | null = null;
    if (step.stateId === 'WalkToTarget' && chain.steps[nextIdx]) chainTarget = chain.steps[nextIdx].stateId;
    return {
      done: false,
      cursor: nextIdx,
      loop: loops,
      stateId: step.stateId,
      fixedDur: step.fixedDur,
      targetAnchor: step.anchor ?? null,
      chainTargetState: chainTarget,
      curtainRatio: step.curtainRatio,
      lightOn: step.lightOn,
    };
  }
  if (chain.loopProb > 0 && loops < chain.maxLoops && rng() < chain.loopProb) {
    loops += 1;
    return advanceChain(chainId, 0, loops, state, rng);
  }
  return { done: true, cursor: 0, loop: 0, stateId: 'IdleBreath' };
}

// ---------------------------------------------------------------------------
// 状态进入、道具与音效快照
// ---------------------------------------------------------------------------

function pickMonologue(state: PetRuntimeState, def: PetStateDef, rng: () => number): string {
  const prevIdx = state.lastLineByState[def.id];
  const idx = prevIdx === 0 || prevIdx === 1 ? 1 - prevIdx : rng() < 0.5 ? 0 : 1;
  state.lastLineByState[def.id] = idx;
  let text = def.lines[idx];
  if (state.needs.mood >= 75 && text.endsWith('。') && rng() < 0.25) text = `${text.slice(0, -1)}呀。`;
  return text;
}

function computeMoveDuration(from: { x: number; z: number }, to: { x: number; z: number }): number {
  return clamp(Math.hypot(to.x - from.x, to.z - from.z) / 0.85 + 0.6, 2, 14);
}

interface EnterOptions {
  stateId: PetStateId;
  priority: number;
  crossfadeSec?: number;
  fixedDur?: number;
  chainId?: string | null;
  chainStep?: number;
  chainLoop?: number;
  chainTargetState?: PetStateId | null;
  targetAnchor?: string | null;
  moveTarget?: { x: number; z: number; layer: Layer } | null;
  clipOverride?: GlbClipName | null;
  partFacs?: Record<string, number> | null;
  facsCode?: string;
  monologueOverride?: string;
  monologueChannel?: 'overlay' | 'gesture_say';
  curtainRatio?: number;
  lightOn?: boolean;
  soundOverride?: PetSoundEvent;
  keepChainId?: boolean;
}

function applyEnter(cur: PetRuntimeState, opts: EnterOptions, nowMs: number, rng: () => number): PetTickResult {
  const next = cloneState(cur);
  const def = PET_STATE_MAP[opts.stateId];
  next.stateId = opts.stateId;
  next.stateElapsedSec = 0;
  next.durationSec = sampleDuration(def, next.needs, rng, opts.fixedDur);
  next.priority = opts.priority;
  next.lock = [def.lock[0], def.lock[1]];
  next.lockHard = def.lockHard;
  next.fastDrain = false;
  next.epoch = cur.epoch + 1;
  next.clipOverride = opts.clipOverride ?? null;
  next.partFacsOverride = opts.partFacs ?? null;
  next.chainId = opts.chainId !== undefined ? opts.chainId : opts.keepChainId ? cur.chainId : null;
  next.chainStep = opts.chainStep ?? (next.chainId ? cur.chainStep : 0);
  next.chainLoop = opts.chainLoop ?? (next.chainId ? cur.chainLoop : 0);
  next.chainTargetState = opts.chainTargetState ?? null;
  next.targetAnchor = opts.targetAnchor ?? def.anchorKey ?? null;
  next.facsCode = opts.facsCode ?? def.facs;

  if (opts.moveTarget !== undefined) next.moveTarget = opts.moveTarget;
  else if (def.id === 'WalkToTarget' && next.targetAnchor && PET_ANCHORS[next.targetAnchor]) {
    next.moveTarget = { ...PET_ANCHORS[next.targetAnchor] };
  } else if (def.id === 'WalkToTarget') next.moveTarget = null;
  else next.moveTarget = null;

  if (opts.curtainRatio !== undefined) next.propsState.curtainOpenRatio = opts.curtainRatio;
  if (opts.lightOn !== undefined) next.propsState.lampOn = opts.lightOn;
  if (def.id === 'ToggleLight' && opts.lightOn === undefined) next.propsState.lampOn = !cur.propsState.lampOn;
  if (def.id === 'DrawCurtain' && opts.curtainRatio === undefined) next.propsState.curtainOpenRatio = cur.propsState.curtainOpenRatio > 0.6 ? 0.3 : 0.9;

  let monologue: string | undefined;
  if (opts.monologueOverride) {
    monologue = opts.monologueOverride;
    next.monologue = monologue;
    next.monologueChannel = opts.monologueChannel ?? 'gesture_say';
    next.monologueUntil = nowMs + Math.max(2800, monologue.length * 150);
  } else if (opts.priority < 50 || nowMs >= cur.monologueUntil || rng() < 0.55) {
    monologue = pickMonologue(next, def, rng);
    next.monologue = monologue;
    next.monologueChannel = 'overlay';
    next.monologueUntil = nowMs + Math.max(3200, monologue.length * 135);
  }

  next.recent = [...cur.recent.slice(-6), def.id];
  next.lastDecisionAt = next.simTimeSec;
  if (def.id === 'SleepInBed') next.sleepTurnAtSec = 18 + rng() * 17;

  const action = buildAction(next, opts.crossfadeSec ?? crossfadeDurationFor(opts.priority, def.id), monologue, opts.soundOverride);
  return {
    state: next,
    changed: true,
    action,
    emitEvents: [{ msg: 21002, type: 'state_enter', stateId: def.id, scene: next.scene }],
  };
}

function currentFacsCode(state: PetRuntimeState): string {
  if (state.facsOverride) return state.facsOverride;
  return state.facsCode || PET_STATE_MAP[state.stateId].facs;
}

function buildAction(state: PetRuntimeState, crossfadeSec: number, monologue?: string, soundOverride?: PetSoundEvent): PetAction {
  const def = PET_STATE_MAP[state.stateId];
  const phase = state.durationSec > 0 ? clamp(state.stateElapsedSec / state.durationSec, 0, 1) : 0;
  let facs = state.partFacsOverride ? fullAu(state.partFacsOverride) : phaseFacsAu(def.id, currentFacsCode(state), phase);
  if (!state.partFacsOverride && !state.facsOverride && def.facs === 'NEUTRAL' && state.needs.mood >= 75) {
    facs = fullAu(auForFacsCode('SOFT_SMILE'));
  }
  const action: PetAction = {
    clip: state.clipOverride ?? def.clip,
    subclip: def.subclip,
    overlayClip: def.id === 'StargazeWish' && phase >= 0.32 && phase <= 0.68 ? 'Wish_Gesture' : undefined,
    loop: def.loop,
    crossfadeSec,
    anchorKey: state.targetAnchor ?? def.anchorKey,
    moveTarget: state.moveTarget ? { ...state.moveTarget } : undefined,
    facs,
    props: { ...def.props },
    soundEvent: soundOverride !== undefined ? soundOverride : def.soundEvent,
    monologue,
    timeScale: state.fastDrain ? 1.8 : 1,
  };
  if (!monologue) delete action.monologue;
  if (!action.moveTarget) delete action.moveTarget;
  return action;
}

function settleDiscrete(prevState: PetRuntimeState, nextState: PetRuntimeState): void {
  if (prevState.settledEpoch === prevState.epoch) return;
  nextState.settledEpoch = prevState.epoch;
  switch (prevState.stateId) {
    case 'DrinkWater':
      nextState.needs.thirst -= 38;
      nextState.needs.mood += 3;
      break;
    case 'EatSnack':
      nextState.needs.mood += 5;
      nextState.needs.energy += 4;
      break;
    case 'StargazeWish':
      nextState.needs.mood += prevState.scene === 'meteor' ? 8 : 6;
      nextState.needs.curiosity -= 18;
      break;
    case 'WarmByFire':
      nextState.needs.mood += 4;
      nextState.needs.energy += 3;
      break;
    default:
      break;
  }
  for (const k of NEED_KEYS) nextState.needs[k] = clamp100(nextState.needs[k]);
  mirrorNeeds(nextState);
}

// ---------------------------------------------------------------------------
// 抢占、事件与每帧推进
// ---------------------------------------------------------------------------

function isInLock(state: PetRuntimeState): boolean {
  const [a, b] = state.lock;
  if (b <= a || state.durationSec <= 0) return false;
  const phase = state.stateElapsedSec / state.durationSec;
  return phase >= a && phase <= b;
}

function applyInterruption(
  prev: PetRuntimeState,
  stateId: PetStateId,
  priority: number,
  nowMs: number,
  rng: () => number,
  opts?: Partial<EnterOptions> & { forceIgnoreLock?: boolean },
): PetTickResult {
  const cur = prev;
  if (!opts?.forceIgnoreLock && isInLock(cur)) {
    if (priority >= 95 && cur.lockHard) {
      const next = cloneState(cur);
      next.fastDrain = true;
      next.queue = [{ event: { type: 'command', stateId }, enqueuedAtMs: nowMs, ttlMs: 4000, priority }];
      next.lock = [next.lock[0], next.lock[1]];
      return { state: next, changed: false, action: buildAction(next, 0), emitEvents: [] };
    }
    if (priority < 95 || cur.lockHard) {
      if (priority < 30) {
        return { state: cloneState(cur), changed: false, action: buildAction(cloneState(cur), 0), emitEvents: [] };
      }
      const next = cloneState(cur);
      next.queue = [{ event: { type: 'command', stateId }, enqueuedAtMs: nowMs, ttlMs: 4000, priority }];
      return { state: next, changed: false, action: buildAction(next, 0), emitEvents: [] };
    }
  }
  if (!opts?.forceIgnoreLock && priority < cur.priority) {
    return { state: cloneState(cur), changed: false, action: buildAction(cloneState(cur), 0), emitEvents: [] };
  }
  const merged: EnterOptions = {
    ...opts,
    stateId,
    priority,
  };
  return applyEnter(cur, merged, nowMs, rng);
}

function chainStartResult(
  prev: PetRuntimeState,
  chainId: string,
  priority: number,
  nowMs: number,
  rng: () => number,
): PetTickResult {
  const chain = CHAIN_MAP[chainId];
  if (!chain) {
    return applyEnter(prev, { stateId: 'IdleBreath', priority, crossfadeSec: 0.35 }, nowMs, rng);
  }
  const outcome = advanceChain(chainId, 0, 0, prev, rng);
  if (outcome.done) {
    return applyEnter(prev, { stateId: 'IdleBreath', priority, chainId: null }, nowMs, rng);
  }
  return applyEnter(
    prev,
    {
      stateId: outcome.stateId,
      priority,
      fixedDur: outcome.fixedDur,
      chainId,
      chainStep: outcome.cursor,
      chainLoop: outcome.loop,
      chainTargetState: outcome.chainTargetState,
      targetAnchor: outcome.targetAnchor,
      curtainRatio: outcome.curtainRatio,
      lightOn: outcome.lightOn,
      crossfadeSec: crossfadeDurationFor(priority, outcome.stateId),
    },
    nowMs,
    rng,
  );
}

export function triggerPetEvent(prev: PetRuntimeState, event: PetEvent, nowMs: number, rng: () => number): PetTickResult {
  if (event.type === 'weather' || event.type === 'scene_enter') {
    const scene = normalizeSceneId(String(event.scene ?? prev.scene)) ?? prev.scene;
    const priority = event.priority ?? 70;
    const base = cloneState(prev);
    base.scene = scene;
    base.propsState.fanOn = scene === 'summer' || scene === 'noon';
    base.propsState.lampOn = scene === 'night' || scene === 'rain' || scene === 'polar-night';
    if (event.type === 'scene_enter' || event.type === 'weather') {
      const chainId = weatherTriggerChain(scene);
      const emitExtra: PetEmitEvent = { msg: 21002, type: 'weather_react', scene };
      if (chainId && event.type !== 'weather') {
        const res = chainStartResult(base, chainId, priority, nowMs, rng);
        res.emitEvents.unshift(emitExtra);
        return res;
      }
      if (chainId) {
        const res = chainStartResult(base, chainId, priority, nowMs, rng);
        res.emitEvents.unshift(emitExtra);
        return res;
      }
      const preferred = SCENES[scene].character.preferredStates;
      const chosen = preferred.length > 0 ? preferred[Math.floor(rng() * preferred.length)] : 'IdleBreath';
      const target = PET_STATE_MAP[chosen] ? chosen : 'IdleBreath';
      const anchor = PET_STATE_MAP[target].anchorKey;
      const stateId = target === 'StargazeWish' && scene !== 'meteor' ? 'LookAround' : target;
      const res = applyEnter(
        base,
        {
          stateId,
          priority,
          targetAnchor: PET_STATE_MAP[stateId].anchorKey ?? anchor,
          crossfadeSec: 0.5,
          monologueOverride: weatherMonologue(scene, rng),
          monologueChannel: 'overlay',
        },
        nowMs,
        rng,
      );
      res.state.scene = scene;
      res.emitEvents.unshift(emitExtra);
      return res;
    }
  }

  if (event.type === 'tap' || event.type === 'touch') {
    const part: PetPart = event.part && PART_FEEDBACK[event.part] ? event.part : 'body';
    const fb = PART_FEEDBACK[part];
    const cooldownKey = `part:${part}`;
    const lastEnd = prev.cooldowns[cooldownKey] ?? 0;
    if (nowMs < lastEnd) {
      const cur = cloneState(prev);
      return { state: cur, changed: false, action: buildAction(cur, 0), emitEvents: [] };
    }
    const priority = event.priority ?? (event.type === 'touch' && part === 'head' ? 65 : fb.priority);

    if (part === 'blank') {
      const nextBase = cloneState(prev);
      nextBase.cooldowns[cooldownKey] = nowMs + fb.cooldownMs;
      const recentBlank = Object.entries(prev.cooldowns)
        .filter(([k, v]) => k.startsWith('blankAt:') && v > nowMs - 3000)
        .map(([, v]) => v);
      const count = recentBlank.length + 1;
      nextBase.cooldowns[`blankAt:${Math.round(nowMs)}`] = nowMs;
      if (count >= 5 && (prev.cooldowns['blankRest'] ?? 0) < nowMs) {
        nextBase.cooldowns['blankRest'] = nowMs + 1500;
        return applyEnter(
          nextBase,
          {
            stateId: 'ReturnPosture',
            priority: 60,
            fixedDur: 2.2,
            monologueOverride: '连着换了好几个地方，我都有点转晕啦，让我歇一口气嘛。',
            monologueChannel: 'gesture_say',
            soundOverride: null,
          },
          nowMs,
          rng,
        );
      }
      if ((prev.cooldowns['blankRest'] ?? 0) > nowMs) {
        return { state: nextBase, changed: false, action: buildAction(nextBase, 0), emitEvents: [] };
      }
      if (event.point && Number.isFinite(event.point[0]) && Number.isFinite(event.point[2])) {
        const tx = event.point[0];
        const tz = event.point[2];
        if (isWalkable(tx, tz, { layer: 'ground', doorsOpen: prev.cooldowns['doorsOpen'] !== 0 })) {
          const mt = { x: tx, z: tz, layer: 'ground' as Layer };
          const dur = computeMoveDuration(prev.position, mt);
          const res = applyInterruption(prev, 'WalkToTarget', priority, nowMs, rng, {
            moveTarget: mt,
            fixedDur: dur,
            monologueOverride: pickFrom(fb.textsZh, rng),
            monologueChannel: 'gesture_say',
            soundOverride: 'footstep',
          });
          res.state.cooldowns[cooldownKey] = nowMs + fb.cooldownMs;
          res.emitEvents.push({ msg: 21002, type: 'tap', hitArea: 'blank' });
          return res;
        }
        const highPoint = event.point[1] > 1.6;
        const res = applyInterruption(prev, highPoint ? 'TiptoeLook' : 'LookAround', priority, nowMs, rng, {
          fixedDur: 3.2,
          monologueOverride: highPoint ? '那里太高啦，我够不着呢。' : pickFrom(fb.textsZh, rng),
          monologueChannel: 'gesture_say',
          soundOverride: null,
        });
        res.state.cooldowns[cooldownKey] = nowMs + fb.cooldownMs;
        res.emitEvents.push({ msg: 21002, type: 'tap', hitArea: 'blank' });
        return res;
      }
      const res = applyInterruption(prev, 'LookAround', priority, nowMs, rng, {
        fixedDur: 3.5,
        partFacs: fb.facs,
        monologueOverride: '你指的是那边吗，我顺着看过去啦。',
        monologueChannel: 'gesture_say',
        soundOverride: null,
      });
      res.state.cooldowns[cooldownKey] = nowMs + fb.cooldownMs;
      return res;
    }

    const base = cloneState(prev);
    base.cooldowns[cooldownKey] = nowMs + fb.cooldownMs;
    let targetState = fb.stateId;
    let monologue = pickFrom(fb.textsZh, rng);
    let partFacs = fb.facs;
    let clipOverride: GlbClipName | null = part === 'skirt' ? 'React_Tsundere' : fb.clip;

    if (part === 'skirt') {
      base.skirtPokeTimes = base.skirtPokeTimes.filter((t) => t > nowMs - 10000).concat(nowMs);
      if (base.skirtPokeTimes.length >= 3 && base.needs.affinity >= 20 && base.needs.mood > 35) {
        targetState = 'HidePeek';
        clipOverride = null;
        partFacs = fullAu(auForFacsCode('SHY_SMILE'));
        monologue = '躲到这里，看你还怎么戳我。';
      } else {
        base.needs.mood = clamp100(base.needs.mood + (base.needs.affinity >= 50 ? -1 : fb.moodDelta));
        mirrorNeeds(base);
      }
    } else if (part === 'head' || part === 'hair') {
      base.needs.mood = clamp100(base.needs.mood + fb.moodDelta);
      base.needs.affinity = clamp100(base.needs.affinity + fb.affinityDelta);
      base.needs.energy = clamp100(base.needs.energy - 0.3);
      mirrorNeeds(base);
    } else {
      base.needs.mood = clamp100(base.needs.mood + fb.moodDelta);
      base.needs.affinity = clamp100(base.needs.affinity + fb.affinityDelta);
      if (fb.curiosityDelta) base.needs.curiosity = clamp100(base.needs.curiosity + fb.curiosityDelta);
      mirrorNeeds(base);
    }

    let moveTarget: { x: number; z: number; layer: Layer } | null = null;
    let fixedDur: number | undefined;
    if (part === 'skirt' && fb.retreatMeters && targetState === 'ClickReact') {
      let dx = 0;
      let dz = 1;
      if (event.point) {
        dx = prev.position.x - event.point[0];
        dz = prev.position.z - event.point[2];
      }
      const len = Math.hypot(dx, dz) || 1;
      dx /= len;
      dz /= len;
      const nx = prev.position.x + dx * fb.retreatMeters;
      const nz = prev.position.z + dz * fb.retreatMeters;
      if (isWalkable(nx, nz, { layer: 'ground' })) {
        moveTarget = { x: nx, z: nz, layer: 'ground' };
        base.position = { x: nx, z: nz };
      }
      fixedDur = 2.8;
    }

    const res = applyInterruption(prev, targetState, priority, nowMs, rng, {
      fixedDur,
      clipOverride,
      partFacs,
      facsCode: targetState === 'HidePeek' ? 'SHY_SMILE' : fb.facsCode,
      moveTarget,
      monologueOverride: monologue,
      monologueChannel: 'gesture_say',
      soundOverride: fb.soundEvent,
    });
    if (res.changed) {
      res.state.cooldowns[cooldownKey] = nowMs + fb.cooldownMs;
      res.state.needs = { ...base.needs };
      mirrorNeeds(res.state);
      res.state.skirtPokeTimes = base.skirtPokeTimes.slice();
      if (part === 'skirt' && moveTarget) res.state.position = { ...base.position };
    }
    res.emitEvents.push({ msg: 21002, type: event.type, hitArea: part, stateId: res.state.stateId });
    return res;
  }

  if (event.type === 'command' || event.type === 'interact') {
    if (event.chainId && CHAIN_MAP[event.chainId]) {
      return chainStartResult(prev, event.chainId, event.priority ?? 95, nowMs, rng);
    }
    const rawId = String(event.stateId ?? '');
    if (!Object.prototype.hasOwnProperty.call(PET_STATE_MAP, rawId)) {
      const res = applyEnter(prev, { stateId: 'IdleBreath', priority: 100, crossfadeSec: 0.35 }, nowMs, rng);
      return { ...res, ok: false, reason: 'unknown_target', fallback: 'IdleBreath' };
    }
    const target = rawId as PetStateId;
    const priority = event.priority ?? (event.type === 'command' ? 95 : 60);
    return applyInterruption(prev, target, priority, nowMs, rng, {
      forceIgnoreLock: priority >= 100,
      crossfadeSec: crossfadeDurationFor(priority, target),
    });
  }

  return { state: cloneState(prev), changed: false, action: buildAction(prev, 0), emitEvents: [] };
}

function weatherMonologue(scene: SceneId, rng: () => number): string {
  const name = SCENES[scene].nameZh;
  const lines = [
    `窗外换成了${name}的模样，连光的颜色都不一样了。`,
    `是${name}呀，我要按自己的心意去挑一件应景的小事做。`,
    `${name}来的时候，房间里的空气也跟着换了一种呼吸。`,
  ];
  return pickFrom(lines, rng);
}

function pickFrom(list: string[], rng: () => number): string {
  return list[Math.min(list.length - 1, Math.floor(rng() * list.length))] ?? list[0];
}

export function tickPet(prev: PetRuntimeState, dtSec: number, ctx: TickContext): PetTickResult {
  const dt = Number.isFinite(dtSec) ? clamp(dtSec, 0, 5) : 0;
  const nowMs = Number.isFinite(ctx.nowMs) ? ctx.nowMs : prev.simTimeSec * 1000 + dt * 1000;
  const rng = ctx.rng || createRng(42);

  if (ctx.scene && ctx.scene !== prev.scene) {
    return triggerPetEvent(prev, { type: 'scene_enter', scene: ctx.scene, priority: 70 }, nowMs, rng);
  }

  let cur = cloneState(prev);
  cur.simTimeSec += dt;
  if (ctx.position) cur.position = { ...ctx.position };
  cur.stateElapsedSec += dt * (cur.fastDrain ? 1.8 : 1);

  // 清理过期队列与冷却时间戳（防长期运行表膨胀）。
  cur.queue = cur.queue.filter((q) => nowMs - q.enqueuedAtMs <= q.ttlMs);
  for (const k of Object.keys(cur.cooldowns)) {
    if (k.startsWith('blankAt:') && cur.cooldowns[k] <= nowMs - 3200) delete cur.cooldowns[k];
  }

  cur.needs = tickNeeds(cur.needs, ctx.scene || cur.scene, cur.stateId, dt, cur.propsState);
  mirrorNeeds(cur);

  const idleAction = (): PetAction => buildAction(cur, 0);

  // 队列兑现：锁区间结束后按优先级出队。
  if (cur.queue.length > 0 && !isInLock(cur)) {
    const head = cur.queue[0];
    if (head.priority >= cur.priority || cur.stateElapsedSec >= cur.durationSec) {
      cur.queue = cur.queue.slice(1);
      cur.fastDrain = false;
      const queuedTarget = head.event.stateId && Object.prototype.hasOwnProperty.call(PET_STATE_MAP, head.event.stateId)
        ? (head.event.stateId as PetStateId)
        : 'IdleBreath';
      return applyEnter(cur, { stateId: queuedTarget, priority: head.priority }, nowMs, rng);
    }
  }

  // 极低精力自动睡眠保护（非流星雨季，非锁定态）。
  if (
    cur.energy <= 12 &&
    ctx.scene !== 'meteor' &&
    cur.stateId !== 'SleepInBed' &&
    cur.stateId !== 'SleepTurn' &&
    cur.stateId !== 'WalkToTarget' &&
    cur.chainId !== 'chain_night_bed' &&
    !isInLock(cur) &&
    (ctx.scene === 'night' || ctx.scene === 'polar-night' || cur.energy <= 8)
  ) {
    return chainStartResult(cur, 'chain_night_bed', 48, nowMs, rng);
  }

  // 睡眠中周期性翻身并回侧卧循环。
  if (cur.stateId === 'SleepInBed' && cur.stateElapsedSec >= cur.sleepTurnAtSec && isInLock(cur) === false) {
    return applyEnter(cur, { stateId: 'SleepTurn', priority: 20, crossfadeSec: 0.45 }, nowMs, rng);
  }

  const expired = cur.stateElapsedSec >= cur.durationSec || (ctx.atAnchor === true && cur.stateId === 'WalkToTarget' && cur.stateElapsedSec > 0.6);
  if (!expired) {
    const action = idleAction();
    if (cur.fastDrain) action.timeScale = 1.8;
    return { state: cur, changed: false, action, emitEvents: [] };
  }

  // 状态自然完成结算。
  const finished: PetRuntimeState = cloneState(cur);
  settleDiscrete(cur, finished);
  cur = finished;

  // 宏链推进。
  if (cur.chainId && CHAIN_MAP[cur.chainId]) {
    const outcome = advanceChain(cur.chainId, cur.chainStep, cur.chainLoop, cur, rng);
    if (!outcome.done) {
      return applyEnter(
        cur,
        {
          stateId: outcome.stateId,
          priority: Math.max(cur.priority, PET_STATE_MAP[outcome.stateId].priority),
          fixedDur: outcome.fixedDur,
          chainId: cur.chainId,
          chainStep: outcome.cursor,
          chainLoop: outcome.loop,
          chainTargetState: outcome.chainTargetState,
          targetAnchor: outcome.targetAnchor,
          curtainRatio: outcome.curtainRatio,
          lightOn: outcome.lightOn,
        },
        nowMs,
        rng,
      );
    }
    cur.chainId = null;
    cur.chainStep = 0;
  }

  // 行为链锁定的后续目标（如行走到达后进入目标动作）。
  if (cur.stateId === 'WalkToTarget') {
    if (cur.moveTarget) cur.position = { x: cur.moveTarget.x, z: cur.moveTarget.z };
    const nextTarget = cur.chainTargetState && PET_STATE_MAP[cur.chainTargetState] ? cur.chainTargetState : 'IdleBreath';
    if (nextTarget === 'IdleBreath' && !cur.chainTargetState) {
      const auto = pickAutonomous(cur, rng);
      return applyEnter(cur, { stateId: auto.stateId, priority: PET_STATE_MAP[auto.stateId].priority, fixedDur: auto.durationSec }, nowMs, rng);
    }
    return applyEnter(cur, { stateId: nextTarget, priority: PET_STATE_MAP[nextTarget].priority }, nowMs, rng);
  }

  // 情绪优先的自然后续规则（NextBehavior）。
  const nextRule = NEXT_BEHAVIOR_RULES[cur.stateId];
  const exitTo = PET_STATE_MAP[cur.stateId].exitTo;
  let selected: { stateId: PetStateId; durationSec: number };
  if (nextRule) {
    selected = selectNextAfter(cur.stateId, cur, rng);
  } else if (exitTo && exitTo !== 'AUTONOMY_SELECTOR' && exitTo !== 'TargetAction' && Object.prototype.hasOwnProperty.call(PET_STATE_MAP, exitTo)) {
    const targetId = exitTo as PetStateId;
    if (targetId === 'WalkToTarget' && cur.stateId === 'ColdShiverHug') {
      const mt = { ...PET_ANCHORS['anchor.fireplace'] };
      const dur = computeMoveDuration(cur.position, mt);
      return applyEnter(cur, {
        stateId: 'WalkToTarget',
        priority: 38,
        fixedDur: dur,
        moveTarget: mt,
        targetAnchor: 'anchor.fireplace',
        chainTargetState: 'WarmByFire',
      }, nowMs, rng);
    }
    selected = { stateId: targetId, durationSec: sampleDuration(PET_STATE_MAP[targetId], cur.needs, rng) };
  } else {
    selected = pickAutonomous(cur, rng);
  }

  // 高频生理需求优先接管低优先待机。
  if (cur.needs.thirst >= 58 && selected.stateId !== 'DrinkWater' && PET_STATE_MAP[selected.stateId].priority < 35) {
    selected = { stateId: 'DrinkWater', durationSec: sampleDuration(PET_STATE_MAP.DrinkWater, cur.needs, rng) };
  }
  if (ctx.scene === 'summer' && cur.needs.thirst >= 45 && selected.stateId !== 'DrinkWater' && rng() < 0.35) {
    selected = { stateId: 'FanSelf', durationSec: sampleDuration(PET_STATE_MAP.FanSelf, cur.needs, rng) };
  }

  return applyEnter(cur, {
    stateId: selected.stateId,
    priority: PET_STATE_MAP[selected.stateId].priority,
    fixedDur: selected.durationSec,
    chainTargetState: undefined,
  }, nowMs, rng);
}

// ---------------------------------------------------------------------------
// 事件总线协议（21000/21100/21200/21300/21301/21302/21400）
// ---------------------------------------------------------------------------

export interface PetMessage {
  msg: number;
  msgId?: number;
  data?: Record<string, unknown>;
}

export interface MessageContext {
  nowMs?: number;
  rng?: () => number;
  scene?: SceneId | string;
  atAnchor?: boolean;
  doorsOpen?: boolean;
}

export interface PetMessageResult {
  ok: boolean;
  reason?: string;
  state: PetRuntimeState;
  action?: PetAction;
  changed?: boolean;
  emitEvents: Array<Record<string, unknown>>;
  fallback?: string;
}

function sanitizeChineseBubble(text: unknown, fallback: string): string {
  const cleaned = String(text ?? '')
    .replace(/PRISM/gi, '')
    .replace(/[A-Za-z]+/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return cleaned || fallback;
}

export function handlePetMessage(prev: PetRuntimeState, msg: PetMessage, ctx?: MessageContext): PetMessageResult {
  const nowMs = ctx?.nowMs ?? prev.simTimeSec * 1000;
  const rng = ctx?.rng ?? createRng(7919);
  const data = msg.data ?? {};

  switch (msg.msg) {
    case 21000:
    case 21001:
      return { ok: true, state: cloneState(prev), emitEvents: [] };

    case 21100: {
      const next = cloneState(prev);
      const text = sanitizeChineseBubble(data.text, pickFrom(PET_MONOLOGUES_ZH, rng));
      const duration = typeof data.duration === 'number' ? data.duration : 4500;
      next.monologue = text;
      next.monologueUntil = duration === -1 ? Number.MAX_SAFE_INTEGER : nowMs + Math.max(500, duration);
      next.monologueChannel = 'overlay';
      return {
        ok: true,
        state: next,
        emitEvents: [{ msg: 21100, type: 'bubble', text, choices: Array.isArray(data.choices) ? data.choices : undefined, duration }],
      };
    }

    case 21200: {
      const rawId = String(data.id ?? data.stateId ?? data.chainId ?? '');
      const targetType = String(data.targetType ?? (CHAIN_MAP[rawId] ? 'chain' : 'state'));
      const priority = typeof data.priority === 'number' ? data.priority : 95;
      if (targetType === 'chain' || CHAIN_MAP[rawId]) {
        if (!CHAIN_MAP[rawId]) {
          const fallbackRes = triggerPetEvent(prev, { type: 'command', stateId: 'IdleBreath', priority: 100 }, nowMs, rng);
          return {
            ok: false,
            reason: 'unknown_target',
            fallback: 'IdleBreath',
            state: fallbackRes.state,
            action: fallbackRes.action,
            changed: true,
            emitEvents: fallbackRes.emitEvents as unknown as Array<Record<string, unknown>>,
          };
        }
        const res = chainStartResult(prev, rawId, priority, nowMs, rng);
        return { ok: true, state: res.state, action: res.action, changed: res.changed, emitEvents: res.emitEvents as unknown as Array<Record<string, unknown>> };
      }
      if (!Object.prototype.hasOwnProperty.call(PET_STATE_MAP, rawId)) {
        const res = applyEnter(prev, { stateId: 'IdleBreath', priority: 100, crossfadeSec: 0.35 }, nowMs, rng);
        return {
          ok: false,
          reason: 'unknown_target',
          fallback: 'IdleBreath',
          state: res.state,
          action: res.action,
          changed: res.changed,
          emitEvents: res.emitEvents as unknown as Array<Record<string, unknown>>,
        };
      }
      const res = triggerPetEvent(prev, { type: 'command', stateId: rawId, priority }, nowMs, rng);
      return { ok: true, state: res.state, action: res.action, changed: res.changed, emitEvents: res.emitEvents as unknown as Array<Record<string, unknown>> };
    }

    case 21300: {
      const rawCode = String(data.facsCode ?? data.expId ?? '');
      if (!FACS_PRESETS[rawCode]) {
        return { ok: false, reason: 'unknown_target', state: cloneState(prev), emitEvents: [] };
      }
      const next = cloneState(prev);
      next.facsOverride = rawCode;
      next.facsCode = rawCode;
      return {
        ok: true,
        state: next,
        action: buildAction(next, 0.35),
        emitEvents: [{ msg: 21002, type: 'expression', facsCode: rawCode }],
      };
    }

    case 21301: {
      const curCode = prev.facsOverride ?? prev.facsCode;
      const idx = FACS_CODE_ORDER.indexOf(curCode);
      const nextCode = FACS_CODE_ORDER[(idx + 1 + FACS_CODE_ORDER.length) % FACS_CODE_ORDER.length];
      const next = cloneState(prev);
      next.facsOverride = nextCode;
      next.facsCode = nextCode;
      return {
        ok: true,
        state: next,
        action: buildAction(next, 0.35),
        emitEvents: [{ msg: 21002, type: 'expression', facsCode: nextCode }],
      };
    }

    case 21302: {
      const next = cloneState(prev);
      next.facsOverride = null;
      next.facsCode = next.needs.mood >= 75 ? 'SOFT_SMILE' : 'NEUTRAL';
      return {
        ok: true,
        state: next,
        action: buildAction(next, 0.35),
        emitEvents: [{ msg: 21002, type: 'expression_clear' }],
      };
    }

    case 21400: {
      const scene = normalizeSceneId(String(data.scene ?? ctx?.scene ?? ''));
      if (!scene) {
        return { ok: false, reason: 'unknown_target', state: cloneState(prev), emitEvents: [] };
      }
      if (data.bypassWeatherChain === true) {
        const next = cloneState(prev);
        next.scene = scene;
        return {
          ok: true,
          state: next,
          emitEvents: [{ msg: 21002, type: 'scene_change', scene }],
        };
      }
      const res = triggerPetEvent(prev, { type: 'weather', scene, priority: 70 }, nowMs, rng);
      return {
        ok: true,
        state: res.state,
        action: res.action,
        changed: res.changed,
        emitEvents: [{ msg: 21002, type: 'scene_change', scene }, ...(res.emitEvents as unknown as Array<Record<string, unknown>>)],
      };
    }

    default:
      return { ok: false, reason: 'unknown_msg', state: cloneState(prev), emitEvents: [] };
  }
}
