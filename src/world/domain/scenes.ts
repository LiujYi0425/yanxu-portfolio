/**
 * 12 个时间／天气／季节／天象场景的参数矩阵。
 * 所有面向界面的中文字段均为纯中文（无拉丁字母、无项目名称英文缩写）。
 */

import type { PetStateId } from './pet-fsm.ts';
import type { NeedKey } from './pet-fsm.ts';

export type SceneId =
  | 'dawn'
  | 'noon'
  | 'night'
  | 'rain'
  | 'spring'
  | 'summer'
  | 'autumn'
  | 'winter'
  | 'snow'
  | 'polar-day'
  | 'polar-night'
  | 'meteor';

export type TransitionStyle = 'mist' | 'prism' | 'ripple' | 'aurora' | 'petal' | 'snow' | 'storm' | 'meteor';

export interface SceneSky {
  zenith: string;
  horizon: string;
  nadir: string;
  fogColor: string;
  fogDensity: number;
  sunColor: string;
  sunIntensity: number;
  sunDir: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  ambientIntensity: number;
  exposure: number;
}

export interface SceneParticles {
  rain: number;
  snow: number;
  petals: number;
  leaves: number;
  fireflies: number;
  stars: number;
  aurora: number;
  meteors: number;
  mist: number;
  lightning: boolean;
  windowRain: boolean;
  frost: number;
}

export interface SceneLights {
  ceiling: number;
  cove: number;
  bedUnder: number;
  bedside: number;
  deskLamp: number;
  floorLamp: number;
  starLamp: number;
  pendant: number;
  sconce: number;
  amberString: number;
  fireplace: number;
  projector: number;
  heaterGlow: number;
  archGlow: number;
  portalGlow: number;
}

export interface SceneProps {
  winterHeater: boolean;
  winterBlanket: boolean;
  summerFan: boolean;
  springFlowers: boolean;
  autumnBranch: boolean;
  snowGlobe: boolean;
  extraCushions: boolean;
  teaSetWarm: boolean;
}

export interface SceneCharacter {
  preferredStates: PetStateId[];
  moodDelta: Partial<Record<NeedKey, number>>;
}

export interface SceneFx {
  accent: string;
  secondary: string;
  uiGlass: string;
  textPrimary: string;
  transitionNameZh: string;
  transitionStyle: TransitionStyle;
}

export interface SceneDef {
  id: SceneId;
  index: number;
  numeralZh: string;
  nameZh: string;
  subtitleZh: string;
  descZh: string;
  timeLabelZh: string;
  sky: SceneSky;
  particles: SceneParticles;
  indoor: { lights: SceneLights; props: SceneProps };
  character: SceneCharacter;
  fx: SceneFx;
}

const P = (
  rain: number,
  snow: number,
  petals: number,
  leaves: number,
  fireflies: number,
  stars: number,
  aurora: number,
  meteors: number,
  mist: number,
  lightning: boolean,
  windowRain: boolean,
  frost: number,
): SceneParticles => ({
  rain,
  snow,
  petals,
  leaves,
  fireflies,
  stars,
  aurora,
  meteors,
  mist,
  lightning,
  windowRain,
  frost,
});

const L = (
  ceiling: number,
  cove: number,
  bedUnder: number,
  bedside: number,
  deskLamp: number,
  floorLamp: number,
  starLamp: number,
  pendant: number,
  sconce: number,
  amberString: number,
  fireplace: number,
  projector: number,
  heaterGlow: number,
  archGlow: number,
  portalGlow: number,
): SceneLights => ({
  ceiling,
  cove,
  bedUnder,
  bedside,
  deskLamp,
  floorLamp,
  starLamp,
  pendant,
  sconce,
  amberString,
  fireplace,
  projector,
  heaterGlow,
  archGlow,
  portalGlow,
});

const PR = (
  winterHeater: boolean,
  winterBlanket: boolean,
  summerFan: boolean,
  springFlowers: boolean,
  autumnBranch: boolean,
  snowGlobe: boolean,
  extraCushions: boolean,
  teaSetWarm: boolean,
): SceneProps => ({
  winterHeater,
  winterBlanket,
  summerFan,
  springFlowers,
  autumnBranch,
  snowGlobe,
  extraCushions,
  teaSetWarm,
});

export const SCENE_ORDER: SceneId[] = [
  'dawn',
  'noon',
  'night',
  'rain',
  'spring',
  'summer',
  'autumn',
  'winter',
  'snow',
  'polar-day',
  'polar-night',
  'meteor',
];

export const SCENES: Record<SceneId, SceneDef> = {
  dawn: {
    id: 'dawn',
    index: 0,
    numeralZh: '一',
    nameZh: '清晨',
    subtitleZh: '薄雾吻醒云海',
    descZh: '浅金色的第一缕天光穿过纱帘，云海上浮起薄薄的晨雾，房间从一夜安睡里慢慢醒来。',
    timeLabelZh: '卯时 · 微光',
    sky: {
      zenith: '#5d8fc7',
      horizon: '#f6c9a8',
      nadir: '#d8b6a3',
      fogColor: '#ead8cf',
      fogDensity: 0.018,
      sunColor: '#ffd6ad',
      sunIntensity: 2.1,
      sunDir: [0.85, 0.32, 0.42],
      hemiSky: '#cfe4ff',
      hemiGround: '#b48d78',
      hemiIntensity: 0.75,
      ambientIntensity: 0.45,
      exposure: 1.06,
    },
    particles: P(0, 0, 0.08, 0, 0, 0.06, 0, 0, 0.52, false, false, 0),
    indoor: {
      lights: L(0, 0.2, 0, 0, 0, 0.35, 0, 0.25, 0.1, 0, 0, 0.1, 0, 0.15, 0.4),
      props: PR(false, false, false, true, false, false, false, true),
    },
    character: {
      preferredStates: ['Stretch', 'Yawn', 'LookAround', 'OpenWardrobe', 'DrawCurtain'],
      moodDelta: { mood: 0.8, energy: -0.35 },
    },
    fx: {
      accent: '#f2b48c',
      secondary: '#8db8e8',
      uiGlass: 'rgba(255, 245, 236, 0.72)',
      textPrimary: '#3c2e2a',
      transitionNameZh: '雾散见晴',
      transitionStyle: 'mist',
    },
  },
  noon: {
    id: 'noon',
    index: 1,
    numeralZh: '二',
    nameZh: '正午',
    subtitleZh: '日光铺满书页',
    descZh: '清亮的正午阳光铺满木地板与书桌，空气通透而明朗，适合安静阅读与专注创作。',
    timeLabelZh: '午时 · 正阳',
    sky: {
      zenith: '#3f82d8',
      horizon: '#bfe2ff',
      nadir: '#d9ebf7',
      fogColor: '#d8ecff',
      fogDensity: 0.006,
      sunColor: '#fff8e8',
      sunIntensity: 3.4,
      sunDir: [0.32, 0.94, 0.14],
      hemiSky: '#e8f4ff',
      hemiGround: '#c8b29a',
      hemiIntensity: 1.05,
      ambientIntensity: 0.65,
      exposure: 1.12,
    },
    particles: P(0, 0, 0, 0, 0, 0, 0, 0, 0.04, false, false, 0),
    indoor: {
      lights: L(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.08, 0, 0.1, 0.45),
      props: PR(false, false, true, false, false, false, false, false),
    },
    character: {
      preferredStates: ['ReadBook', 'WriteNote', 'FanSelf', 'ArrangeBooks', 'DrinkWater'],
      moodDelta: { mood: 0.4, energy: -0.5 },
    },
    fx: {
      accent: '#4f96e8',
      secondary: '#f5c86e',
      uiGlass: 'rgba(248, 252, 255, 0.76)',
      textPrimary: '#213246',
      transitionNameZh: '澄光入室',
      transitionStyle: 'prism',
    },
  },
  night: {
    id: 'night',
    index: 2,
    numeralZh: '三',
    nameZh: '夜晚',
    subtitleZh: '灯火轻拥星河',
    descZh: '夜色渐深，暖黄台灯与床底灯带次第亮起，窗外星子稀疏闪烁，适合翻几页书或早早入睡。',
    timeLabelZh: '亥时 · 灯暖',
    sky: {
      zenith: '#0d1736',
      horizon: '#253766',
      nadir: '#131c33',
      fogColor: '#182442',
      fogDensity: 0.014,
      sunColor: '#8aa4e0',
      sunIntensity: 0.28,
      sunDir: [-0.4, 0.62, -0.66],
      hemiSky: '#394f8a',
      hemiGround: '#241f2e',
      hemiIntensity: 0.38,
      ambientIntensity: 0.22,
      exposure: 0.98,
    },
    particles: P(0, 0, 0, 0, 0.06, 0.85, 0, 0, 0.18, false, false, 0),
    indoor: {
      lights: L(0.55, 0.8, 0.85, 1.0, 1.1, 0.9, 0.9, 0.4, 0.65, 0.85, 0.35, 0.5, 0, 0.45, 0.8),
      props: PR(false, true, false, false, false, false, true, true),
    },
    character: {
      preferredStates: ['ReadBook', 'PianoHumFingers', 'ToggleLight', 'SleepInBed', 'StargazeWish'],
      moodDelta: { mood: -0.3, energy: -0.85 },
    },
    fx: {
      accent: '#9d8cff',
      secondary: '#ffc785',
      uiGlass: 'rgba(28, 34, 62, 0.72)',
      textPrimary: '#eef0ff',
      transitionNameZh: '夜幕垂灯',
      transitionStyle: 'prism',
    },
  },
  rain: {
    id: 'rain',
    index: 3,
    numeralZh: '四',
    nameZh: '暴雨',
    subtitleZh: '雨幕敲窗远雷',
    descZh: '铅灰色云团压低天际，密集雨丝敲打玻璃，窗面挂满雨痕，室内暖光反而显得格外安宁。',
    timeLabelZh: '未时 · 骤雨',
    sky: {
      zenith: '#2c3648',
      horizon: '#5b677c',
      nadir: '#2d3440',
      fogColor: '#4d586b',
      fogDensity: 0.032,
      sunColor: '#9fb0c8',
      sunIntensity: 0.55,
      sunDir: [0.25, 0.8, 0.5],
      hemiSky: '#6d7d99',
      hemiGround: '#2b2d36',
      hemiIntensity: 0.5,
      ambientIntensity: 0.3,
      exposure: 0.88,
    },
    particles: P(0.95, 0, 0, 0, 0, 0, 0, 0, 0.65, true, true, 0),
    indoor: {
      lights: L(0.35, 0.7, 0.7, 0.9, 1.2, 1.0, 0.8, 0.6, 0.8, 0.9, 0.85, 0.35, 0.2, 0.3, 0.5),
      props: PR(false, true, false, false, false, false, true, true),
    },
    character: {
      preferredStates: ['WatchRain', 'ReadBook', 'BlanketCocoon', 'PianoHumFingers', 'DrinkWater'],
      moodDelta: { mood: -0.6, energy: -0.65 },
    },
    fx: {
      accent: '#6aa8e8',
      secondary: '#b5c8ff',
      uiGlass: 'rgba(38, 50, 70, 0.74)',
      textPrimary: '#e6f0ff',
      transitionNameZh: '听雨敲窗',
      transitionStyle: 'storm',
    },
  },
  spring: {
    id: 'spring',
    index: 4,
    numeralZh: '五',
    nameZh: '春天',
    subtitleZh: '花信风过窗台',
    descZh: '柔和的春风卷着粉白花瓣掠过窗前，枝头新绿与室内鲜花相映，连呼吸都带着清甜。',
    timeLabelZh: '巳时 · 花信',
    sky: {
      zenith: '#58a8e8',
      horizon: '#ffe1ea',
      nadir: '#d8f0dc',
      fogColor: '#f4e8ee',
      fogDensity: 0.01,
      sunColor: '#fff1d6',
      sunIntensity: 2.6,
      sunDir: [0.62, 0.72, 0.3],
      hemiSky: '#e3f4ff',
      hemiGround: '#b8c99a',
      hemiIntensity: 0.92,
      ambientIntensity: 0.58,
      exposure: 1.1,
    },
    particles: P(0, 0, 0.78, 0, 0, 0.04, 0, 0, 0.15, false, false, 0),
    indoor: {
      lights: L(0, 0.3, 0.15, 0.2, 0, 0.25, 0.3, 0.35, 0.15, 0.2, 0, 0.15, 0, 0.4, 0.65),
      props: PR(false, false, false, true, false, false, true, true),
    },
    character: {
      preferredStates: ['ArrangeBooks', 'LookAround', 'AdmireArtwork', 'TiptoeLook', 'DrawCurtain'],
      moodDelta: { mood: 1.0, energy: -0.4 },
    },
    fx: {
      accent: '#ef8fb4',
      secondary: '#7fc98f',
      uiGlass: 'rgba(255, 244, 249, 0.75)',
      textPrimary: '#432c38',
      transitionNameZh: '落英拂帘',
      transitionStyle: 'petal',
    },
  },
  summer: {
    id: 'summer',
    index: 5,
    numeralZh: '六',
    nameZh: '夏天',
    subtitleZh: '蝉鸣热风微醺',
    descZh: '盛夏的明亮热浪裹挟着蝉鸣涌来，风扇轻快转动，一杯凉水与阵阵清风最能消解暑意。',
    timeLabelZh: '午末 · 盛夏',
    sky: {
      zenith: '#2377e8',
      horizon: '#a8e4ff',
      nadir: '#f5dca0',
      fogColor: '#cfeaf5',
      fogDensity: 0.005,
      sunColor: '#fff2c8',
      sunIntensity: 3.8,
      sunDir: [0.45, 0.88, 0.2],
      hemiSky: '#e2f6ff',
      hemiGround: '#c7ab7e',
      hemiIntensity: 1.1,
      ambientIntensity: 0.68,
      exposure: 1.14,
    },
    particles: P(0, 0, 0, 0, 0.22, 0.12, 0, 0, 0.02, false, false, 0),
    indoor: {
      lights: L(0, 0.1, 0, 0, 0, 0, 0.1, 0, 0, 0, 0, 0.05, 0, 0.15, 0.7),
      props: PR(false, false, true, false, false, false, false, false),
    },
    character: {
      preferredStates: ['FanSelf', 'DrinkWater', 'AdjustAppliance', 'TiptoeLook', 'EatSnack'],
      moodDelta: { mood: -0.4, energy: -0.75, thirst: 2.4 },
    },
    fx: {
      accent: '#23b6c9',
      secondary: '#ffd166',
      uiGlass: 'rgba(236, 253, 255, 0.74)',
      textPrimary: '#173b44',
      transitionNameZh: '清风散暑',
      transitionStyle: 'ripple',
    },
  },
  autumn: {
    id: 'autumn',
    index: 6,
    numeralZh: '七',
    nameZh: '秋天',
    subtitleZh: '银杏落满微风',
    descZh: '澄澈的秋日阳光染上一层琥珀色，金黄落叶随风打着旋儿，正是静心写字的好时节。',
    timeLabelZh: '酉初 · 清秋',
    sky: {
      zenith: '#4c78b8',
      horizon: '#f6c98b',
      nadir: '#c9a27c',
      fogColor: '#ead4b8',
      fogDensity: 0.012,
      sunColor: '#ffd29b',
      sunIntensity: 2.5,
      sunDir: [0.78, 0.46, 0.32],
      hemiSky: '#d5e5ff',
      hemiGround: '#9a7250',
      hemiIntensity: 0.82,
      ambientIntensity: 0.5,
      exposure: 1.06,
    },
    particles: P(0, 0, 0, 0.85, 0.05, 0.1, 0, 0, 0.22, false, false, 0),
    indoor: {
      lights: L(0.15, 0.45, 0.3, 0.45, 0.6, 0.7, 0.35, 0.4, 0.4, 0.55, 0.45, 0.2, 0, 0.3, 0.5),
      props: PR(false, true, false, false, true, false, true, true),
    },
    character: {
      preferredStates: ['ReadBook', 'WriteNote', 'AdmireArtwork', 'PianoHumFingers', 'Sit'],
      moodDelta: { mood: 0.3, energy: -0.35 },
    },
    fx: {
      accent: '#d98a3a',
      secondary: '#8e5a9e',
      uiGlass: 'rgba(252, 244, 232, 0.75)',
      textPrimary: '#432e1e',
      transitionNameZh: '金叶旋舞',
      transitionStyle: 'petal',
    },
  },
  winter: {
    id: 'winter',
    index: 7,
    numeralZh: '八',
    nameZh: '冬天',
    subtitleZh: '炉火温酒暖裘',
    descZh: '清冷的冬日寒风掠过屋檐，电暖器与壁炉一同开启，厚毛毯裹住一身暖意，屋里暖融融的。',
    timeLabelZh: '申时 · 围炉',
    sky: {
      zenith: '#6f8fb5',
      horizon: '#cfdbe8',
      nadir: '#aebdcc',
      fogColor: '#c7d2df',
      fogDensity: 0.016,
      sunColor: '#e8f0ff',
      sunIntensity: 1.5,
      sunDir: [0.7, 0.36, -0.4],
      hemiSky: '#bdd0ea',
      hemiGround: '#5c4c44',
      hemiIntensity: 0.62,
      ambientIntensity: 0.36,
      exposure: 1.0,
    },
    particles: P(0, 0.18, 0, 0, 0, 0.15, 0, 0, 0.4, false, false, 0.32),
    indoor: {
      lights: L(0.6, 0.95, 0.85, 1.0, 1.1, 1.1, 0.8, 0.7, 0.9, 1.0, 1.4, 0.45, 1.2, 0.5, 0.6),
      props: PR(true, true, false, false, true, true, true, true),
    },
    character: {
      preferredStates: ['WarmByFire', 'BlanketCocoon', 'ColdShiverHug', 'ReadBook', 'ToggleLight'],
      moodDelta: { mood: -0.2, energy: -0.65 },
    },
    fx: {
      accent: '#f08b4f',
      secondary: '#86b6e8',
      uiGlass: 'rgba(36, 42, 56, 0.74)',
      textPrimary: '#f5efe8',
      transitionNameZh: '炉火映雪',
      transitionStyle: 'snow',
    },
  },
  snow: {
    id: 'snow',
    index: 8,
    numeralZh: '九',
    nameZh: '雪天',
    subtitleZh: '六出飞花入窗',
    descZh: '大片雪花无声地落满天地，玻璃边沿凝起霜花，窗外一片素白，壁炉旁暖意正浓。',
    timeLabelZh: '辰时 · 飞雪',
    sky: {
      zenith: '#93abc7',
      horizon: '#eef4fb',
      nadir: '#dce6f2',
      fogColor: '#e8f0f8',
      fogDensity: 0.028,
      sunColor: '#f2f7ff',
      sunIntensity: 1.65,
      sunDir: [0.3, 0.75, 0.45],
      hemiSky: '#f0f6ff',
      hemiGround: '#a7b6c9',
      hemiIntensity: 0.95,
      ambientIntensity: 0.62,
      exposure: 1.04,
    },
    particles: P(0, 0.92, 0, 0, 0, 0, 0, 0, 0.45, false, false, 0.72),
    indoor: {
      lights: L(0.3, 0.7, 0.65, 0.85, 0.95, 0.95, 1.1, 0.55, 0.7, 0.85, 1.3, 0.35, 1.0, 0.4, 0.6),
      props: PR(true, true, false, false, false, true, true, true),
    },
    character: {
      preferredStates: ['EnjoySnow', 'WarmByFire', 'BlanketCocoon', 'TiptoeLook', 'DrinkWater'],
      moodDelta: { mood: 0.6, energy: -0.7 },
    },
    fx: {
      accent: '#7cc3f0',
      secondary: '#f5b8d0',
      uiGlass: 'rgba(245, 250, 255, 0.78)',
      textPrimary: '#27384d',
      transitionNameZh: '霜雪初霁',
      transitionStyle: 'snow',
    },
  },
  'polar-day': {
    id: 'polar-day',
    index: 9,
    numeralZh: '十',
    nameZh: '极昼',
    subtitleZh: '金白长昼不夜',
    descZh: '极地太阳久久悬在视野边缘不肯落下，金白色天光昼夜不熄，远处冰原与暖炉形成奇妙反差。',
    timeLabelZh: '极昼 · 不落',
    sky: {
      zenith: '#4b9be8',
      horizon: '#ffe7b0',
      nadir: '#f8f2e2',
      fogColor: '#f6ecd6',
      fogDensity: 0.009,
      sunColor: '#ffe3a8',
      sunIntensity: 3.2,
      sunDir: [-0.85, 0.2, 0.48],
      hemiSky: '#fff3d6',
      hemiGround: '#c9d4e2',
      hemiIntensity: 1.0,
      ambientIntensity: 0.72,
      exposure: 1.16,
    },
    particles: P(0, 0.1, 0, 0, 0, 0, 0, 0, 0.12, false, false, 0.25),
    indoor: {
      lights: L(0, 0.15, 0, 0.15, 0, 0, 0, 0, 0, 0, 0.9, 0.12, 0.7, 0.65, 0.85),
      props: PR(true, true, false, false, false, true, false, true),
    },
    character: {
      preferredStates: ['DrawCurtain', 'TiptoeLook', 'WarmByFire', 'AdmireArtwork', 'Stretch'],
      moodDelta: { mood: 0.5, energy: -0.55 },
    },
    fx: {
      accent: '#f5c44f',
      secondary: '#58c4dc',
      uiGlass: 'rgba(255, 250, 236, 0.76)',
      textPrimary: '#3b3120',
      transitionNameZh: '永昼金辉',
      transitionStyle: 'prism',
    },
  },
  'polar-night': {
    id: 'polar-night',
    index: 10,
    numeralZh: '十一',
    nameZh: '极夜',
    subtitleZh: '极光垂落深蓝',
    descZh: '漫长的极夜被深蓝天鹅绒般的苍穹笼罩，翠绿与紫罗兰色的极光在窗外垂落，炉火映出温柔轮廓。',
    timeLabelZh: '极夜 · 极光',
    sky: {
      zenith: '#050b24',
      horizon: '#132b52',
      nadir: '#070d20',
      fogColor: '#0c1c38',
      fogDensity: 0.015,
      sunColor: '#4de2c2',
      sunIntensity: 0.35,
      sunDir: [-0.2, 0.5, -0.85],
      hemiSky: '#1d5b66',
      hemiGround: '#120e24',
      hemiIntensity: 0.35,
      ambientIntensity: 0.2,
      exposure: 0.96,
    },
    particles: P(0, 0.12, 0, 0, 0, 1.0, 0.92, 0, 0.22, false, false, 0.58),
    indoor: {
      lights: L(0.1, 0.55, 0.75, 0.95, 1.0, 1.05, 1.3, 0.35, 0.8, 1.1, 1.5, 0.75, 1.3, 0.75, 0.95),
      props: PR(true, true, false, false, false, true, true, true),
    },
    character: {
      preferredStates: ['SleepInBed', 'BlanketCocoon', 'WarmByFire', 'ReadBook', 'StargazeWish'],
      moodDelta: { mood: -0.8, energy: -1.05 },
    },
    fx: {
      accent: '#3fe0b5',
      secondary: '#9a6bff',
      uiGlass: 'rgba(10, 22, 44, 0.78)',
      textPrimary: '#e2fff6',
      transitionNameZh: '极光垂幕',
      transitionStyle: 'aurora',
    },
  },
  meteor: {
    id: 'meteor',
    index: 11,
    numeralZh: '十二',
    nameZh: '流星雨',
    subtitleZh: '流星坠入深紫',
    descZh: '深紫黑色的夜幕澄澈如洗，一颗颗流星划破天幕，好奇心被星光点亮，正适合闭上眼睛许愿。',
    timeLabelZh: '子时 · 星雨',
    sky: {
      zenith: '#120826',
      horizon: '#2f1d58',
      nadir: '#0c061c',
      fogColor: '#1d1138',
      fogDensity: 0.01,
      sunColor: '#c9a8ff',
      sunIntensity: 0.24,
      sunDir: [0.1, 0.85, -0.5],
      hemiSky: '#513588',
      hemiGround: '#160d26',
      hemiIntensity: 0.32,
      ambientIntensity: 0.18,
      exposure: 1.02,
    },
    particles: P(0, 0, 0, 0, 0.12, 1.0, 0.22, 0.95, 0.08, false, false, 0),
    indoor: {
      lights: L(0, 0.2, 0.3, 0.2, 0.18, 0.25, 1.35, 0, 0.25, 0.45, 0.3, 0.85, 0, 0.7, 1.2),
      props: PR(false, true, false, false, false, false, true, true),
    },
    character: {
      preferredStates: ['StargazeWish', 'TiptoeLook', 'LookAround', 'AdmireArtwork', 'Sit'],
      moodDelta: { mood: 2.5, energy: -0.4, curiosity: 6.0 },
    },
    fx: {
      accent: '#c58cff',
      secondary: '#7df2e6',
      uiGlass: 'rgba(24, 12, 46, 0.76)',
      textPrimary: '#f4ebff',
      transitionNameZh: '流星听雨',
      transitionStyle: 'meteor',
    },
  },
};

export function getScene(id: SceneId): SceneDef {
  return SCENES[id] ?? SCENES.dawn;
}

/** 生成 lights + props 的紧凑确定性签名（12 个场景两两不同）。 */
export function sceneSignature(id: SceneId): string {
  const { lights, props } = getScene(id).indoor;
  const lightPart = Object.keys(lights)
    .sort()
    .map((k) => `${k}:${(lights as unknown as Record<string, number>)[k].toFixed(2)}`)
    .join(',');
  const propPart = Object.keys(props)
    .sort()
    .map((k) => `${k}:${(props as unknown as Record<string, boolean>)[k] ? 1 : 0}`)
    .join(',');
  return `${lightPart}|${propPart}`;
}

/** 兼容 03 文档旧场景命名的归一化函数（供消息总线与外部命令兼容使用）。 */
export function normalizeSceneId(raw: string): SceneId | null {
  const aliases: Record<string, SceneId> = {
    morning: 'dawn',
    dawn: 'dawn',
    noon: 'noon',
    night: 'night',
    rainstorm: 'rain',
    rain: 'rain',
    spring: 'spring',
    summer: 'summer',
    autumn: 'autumn',
    winter: 'winter',
    snow: 'snow',
    polar_day: 'polar-day',
    'polar-day': 'polar-day',
    polar_night: 'polar-night',
    'polar-night': 'polar-night',
    meteor_shower: 'meteor',
    meteor: 'meteor',
  };
  return aliases[raw] ?? null;
}
