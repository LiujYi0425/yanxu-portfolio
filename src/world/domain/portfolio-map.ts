/**
 * 作品集空间映射：6 作品 + 9 荣誉 + 8 归档 = 23 项。
 * 所有 23 项的内容默认全部隐藏／封印（hiddenByDefault=true，createUnlockState 全 false），
 * 画框外框或家具容器本身默认可见；用户触发容器交互后才播放专属物理特效并解锁内容。
 */

import worksData from '../../content/works.json' with { type: 'json' };
import aboutData from '../../content/about.json' with { type: 'json' };
import archiveData from '../../content/archive.json' with { type: 'json' };
import type { SceneId } from './scenes.ts';

export type PortfolioKind = 'work' | 'honor' | 'archive';

export type EffectType =
  | 'liquid-rise'
  | 'droplet-bloom'
  | 'particle-swarm'
  | 'prism-shatter'
  | 'ripple-expand'
  | 'ribbon-unfurl'
  | 'levitate-zoom'
  | 'fade-reveal'
  | 'crystal-grow'
  | 'ink-wash'
  | 'meteor-fall'
  | 'aurora-curtain'
  | 'vortex-swirl'
  | 'petal-storm'
  | 'frost-crystal'
  | 'flame-spark';

/** 真实音频清单 audio-manifest.json 中 triggers 的 23 个键。 */
export type SfxTriggerKey =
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
  | 'character-stretch';

export interface PortfolioEntry {
  id: string;
  kind: PortfolioKind;
  hiddenByDefault: true;
  titleZh: string;
  summaryZh: string;
  metaZh: string;
  containerNode: string;
  anchorPos: [number, number, number];
  effectType: EffectType;
  effectNameZh: string;
  accentHex: string;
  sfxTrigger: SfxTriggerKey;
  targetUrl: string;
  previewImage: string | null;
  bonusScene?: SceneId;
  bonusDescZh: string;
  openContainerFirst?: string;
  artTextureIndex?: number;
  categoryId?: string;
}

export const EFFECT_NAME_ZH: Record<EffectType, string> = {
  'liquid-rise': '液态星潮',
  'droplet-bloom': '水滴生花',
  'particle-swarm': '星粒汇聚',
  'prism-shatter': '棱镜碎聚',
  'ripple-expand': '涟漪扩散',
  'ribbon-unfurl': '光绸舒展',
  'levitate-zoom': '悬浮放大',
  'fade-reveal': '渐隐显影',
  'crystal-grow': '晶体生长',
  'ink-wash': '水墨晕染',
  'meteor-fall': '流星坠落',
  'aurora-curtain': '极光幕垂',
  'vortex-swirl': '旋涡卷入',
  'petal-storm': '花瓣旋舞',
  'frost-crystal': '霜晶凝结',
  'flame-spark': '炉火飞星',
};

/** 把模板里夹杂的拉丁占位符清洗成通顺纯中文，绝不编造真实奖项或项目名称。 */
export function cleanChineseText(raw: string): string {
  let s = String(raw ?? '');
  s = s.replace(/YYYY/g, '年份待定');
  s = s.replace(/\bIP\b/g, '原创');
  s = s.replace(/[A-Za-z]+/g, '');
  s = s.replace(/\[/g, '【').replace(/\]/g, '】');
  s = s.replace(/\s*\/\s*/g, '、');
  s = s.replace(/\(\s*/g, '（').replace(/\s*\)/g, '）');
  s = s.replace(/\s*([、，。；：])\s*/g, '$1');
  s = s.replace(/[ \t]{2,}/g, ' ');
  s = s.replace(/【\s*】/g, '');
  return s.trim();
}

function placeholderTitle(raw: string, fallback: string): string {
  let core = cleanChineseText(raw).replace(/^【|】$/g, '').trim();
  if (!core) core = fallback;
  if (!core.includes('占位')) core = `${core}占位`;
  return `【 ${core} 】`;
}

const CATEGORY_ZH: Record<string, string> = {
  product: '产品与工具',
  web: '网页与交互',
  brand: '品牌与视觉',
  motion: '动态与影像',
};

const HONOR_TYPE_ZH: Record<string, string> = {
  award: '荣誉奖项占位',
  milestone: '历程里程碑占位',
  published: '发表分享占位',
};

const EFFECT_BONUS_ZH: Partial<Record<SceneId, string>> = {
  dawn: '若在清晨微光里唤醒，薄雾晨光会一同托起画面',
  noon: '若在正午晴空唤醒，澄亮折光会铺满整个展示面',
  night: '若在静谧夜晚唤醒，暖色星灯会环绕作品轻闪',
  rain: '若在暴雨时分唤醒，玻璃雨痕与水滴会一同绽放',
  spring: '若在春天唤醒，粉白花瓣会绕着光带旋舞',
  summer: '若在夏天唤醒，清凉水波会化作双圈涟漪散开',
  autumn: '若在秋天唤醒，琥珀落叶会聚成温暖的边框',
  winter: '若在冬天唤醒，壁炉暖火星会升空点亮标题',
  snow: '若在雪天唤醒，六角霜晶会凝结在作品四周',
  'polar-day': '若在极昼唤醒，金白不夜天光会让色彩更通透',
  'polar-night': '若在极夜唤醒，翠绿极光幕会垂落在作品背后',
  meteor: '若在流星雨夜唤醒，会有流星同贺并洒下星尘尾迹',
};

interface WorkContainerSpec {
  containerNode: string;
  anchorPos: [number, number, number];
  effectType: EffectType;
  accentHex: string;
  sfxTrigger: SfxTriggerKey;
  bonusScene: SceneId;
  placeHintZh: string;
}

const WORK_SPECS: Record<string, WorkContainerSpec> = {
  'project-01': {
    containerNode: 'product_podium',
    anchorPos: [4.05, 1.05, -2.5],
    effectType: 'liquid-rise',
    accentHex: '#58c9e8',
    sfxTrigger: 'liquid-magic',
    bonusScene: 'summer',
    placeHintZh: '书桌上的水晶展示台',
  },
  'project-02': {
    containerNode: 'portal_frame',
    anchorPos: [0.9, 2.85, 3.82],
    effectType: 'prism-shatter',
    accentHex: '#9b7bff',
    sfxTrigger: 'star-core',
    bonusScene: 'meteor',
    placeHintZh: '书架上方悬浮的星门光环',
  },
  'project-03': {
    containerNode: 'fireplace',
    anchorPos: [1.77, 1.18, -3.6],
    effectType: 'flame-spark',
    accentHex: '#ff8a4c',
    sfxTrigger: 'fireplace-ignite',
    bonusScene: 'winter',
    placeHintZh: '壁炉上方的流光壁炉架',
  },
  'project-04': {
    containerNode: 'mezz_lowtable',
    anchorPos: [0.8, 3.1, -2.82],
    effectType: 'ribbon-unfurl',
    accentHex: '#f08bb8',
    sfxTrigger: 'particle-bloom',
    bonusScene: 'spring',
    placeHintZh: '半层书廊的矮几星册',
  },
  'project-05': {
    containerNode: 'water_basin',
    anchorPos: [7.75, 0.85, 0.05],
    effectType: 'ripple-expand',
    accentHex: '#3fb6d8',
    sfxTrigger: 'water-ripple',
    bonusScene: 'rain',
    placeHintZh: '露台镜面水钵',
  },
  'project-06': {
    containerNode: 'brand_pedestal',
    anchorPos: [3.25, 1.45, 0.25],
    effectType: 'crystal-grow',
    accentHex: '#6ad6b8',
    sfxTrigger: 'star-core',
    bonusScene: 'polar-night',
    placeHintZh: '房间中央的星晶展示台',
  },
};

interface HonorContainerSpec {
  containerNode: string;
  anchorPos: [number, number, number];
  effectType: EffectType;
  accentHex: string;
  sfxTrigger: SfxTriggerKey;
  bonusScene: SceneId;
  placeHintZh: string;
  openContainerFirst?: string;
}

const HONOR_SPECS: Record<string, HonorContainerSpec> = {
  'recognition-featured': {
    containerNode: 'mirror_floor',
    anchorPos: [-2.5, 1.18, 3.6],
    effectType: 'levitate-zoom',
    accentHex: '#e8b85c',
    sfxTrigger: 'star-core',
    bonusScene: 'polar-day',
    placeHintZh: '南墙落地镜上方的星冕光位',
  },
  'honor-01': {
    containerNode: 'nightstand_s',
    anchorPos: [-4.15, 0.9, 0.12],
    effectType: 'fade-reveal',
    accentHex: '#f2c078',
    sfxTrigger: 'panel-open',
    bonusScene: 'dawn',
    placeHintZh: '南侧床头柜上的夜星摆件',
  },
  'honor-02': {
    containerNode: 'lamp_floor_read',
    anchorPos: [2.56, 1.5, -1.72],
    effectType: 'aurora-curtain',
    accentHex: '#62d8b0',
    sfxTrigger: 'light-switch',
    bonusScene: 'polar-night',
    placeHintZh: '阅读角月桂落地灯的灯罩光晕',
  },
  'honor-03': {
    containerNode: 'star_lamp',
    anchorPos: [2.62, 0.9, -0.98],
    effectType: 'droplet-bloom',
    accentHex: '#7ec8ff',
    sfxTrigger: 'water-drop',
    bonusScene: 'rain',
    placeHintZh: '边几星光灯凝出的露珠',
  },
  'honor-04': {
    containerNode: 'projector_screen',
    anchorPos: [-4.25, 1.72, -1.2],
    effectType: 'particle-swarm',
    accentHex: '#8fa8ff',
    sfxTrigger: 'particle-bloom',
    bonusScene: 'night',
    placeHintZh: '西墙星图投影幕布',
  },
  'honor-05': {
    containerNode: 'mezz_bookshelf',
    anchorPos: [2.3, 3.1, -3.68],
    effectType: 'petal-storm',
    accentHex: '#ee8fb0',
    sfxTrigger: 'book-open',
    bonusScene: 'spring',
    placeHintZh: '半层矮书柜的徽章书脊',
  },
  'honor-06': {
    containerNode: 'wardrobe',
    anchorPos: [-3.65, 1.35, 2.7],
    effectType: 'ink-wash',
    accentHex: '#5a6ee8',
    sfxTrigger: 'door-open',
    bonusScene: 'autumn',
    placeHintZh: '衣柜深处的秘境藏品',
    openContainerFirst: 'wardrobe',
  },
  'honor-07': {
    containerNode: 'wind_chime',
    anchorPos: [4.95, 1.85, 2.55],
    effectType: 'petal-storm',
    accentHex: '#9be8e0',
    sfxTrigger: 'wind-chime',
    bonusScene: 'summer',
    placeHintZh: '露台门侧玻璃风铃',
  },
  'honor-08': {
    containerNode: 'tea_set',
    anchorPos: [6.2, 1.05, 2.15],
    effectType: 'vortex-swirl',
    accentHex: '#d8a86e',
    sfxTrigger: 'water-pour',
    bonusScene: 'autumn',
    placeHintZh: '露台茶桌上升腾的茶烟',
  },
};

const ARCHIVE_SPECS: Array<{
  containerNode: string;
  anchorPos: [number, number, number];
  effectType: EffectType;
  accentHex: string;
  sfxTrigger: SfxTriggerKey;
  bonusScene: SceneId;
  placeHintZh: string;
}> = [
  {
    containerNode: 'frame_slot_01',
    anchorPos: [0.42, 1.15, 3.72],
    effectType: 'fade-reveal',
    accentHex: '#e2a96b',
    sfxTrigger: 'panel-open',
    bonusScene: 'dawn',
    placeHintZh: '书架正面第一处灵感画框卡槽',
  },
  {
    containerNode: 'frame_slot_02',
    anchorPos: [1.38, 1.15, 3.72],
    effectType: 'ribbon-unfurl',
    accentHex: '#c996e8',
    sfxTrigger: 'curtain-slide',
    bonusScene: 'spring',
    placeHintZh: '书架正面第二处灵感画框卡槽',
  },
  {
    containerNode: 'frame_slot_03',
    anchorPos: [0.42, 1.85, 3.72],
    effectType: 'ink-wash',
    accentHex: '#7b9be8',
    sfxTrigger: 'page-turn',
    bonusScene: 'rain',
    placeHintZh: '书架正面第三处灵感画框卡槽',
  },
  {
    containerNode: 'frame_slot_04',
    anchorPos: [1.38, 1.85, 3.72],
    effectType: 'crystal-grow',
    accentHex: '#72d4c4',
    sfxTrigger: 'star-core',
    bonusScene: 'winter',
    placeHintZh: '书架正面第四处灵感画框卡槽',
  },
  {
    containerNode: 'frame_slot_05',
    anchorPos: [-2.5, 1.05, -3.7],
    effectType: 'aurora-curtain',
    accentHex: '#64d6c8',
    sfxTrigger: 'curtain-slide',
    bonusScene: 'polar-night',
    placeHintZh: '北墙灵感画廊第一处画框卡槽',
  },
  {
    containerNode: 'frame_slot_06',
    anchorPos: [-1.5, 1.05, -3.7],
    effectType: 'ripple-expand',
    accentHex: '#e69ab8',
    sfxTrigger: 'water-ripple',
    bonusScene: 'meteor',
    placeHintZh: '北墙灵感画廊第二处画框卡槽',
  },
  {
    containerNode: 'frame_slot_07',
    anchorPos: [-0.25, 1.05, -3.7],
    effectType: 'prism-shatter',
    accentHex: '#f0b45c',
    sfxTrigger: 'book-place',
    bonusScene: 'noon',
    placeHintZh: '北墙灵感画廊第三处画框卡槽',
  },
  {
    containerNode: 'frame_slot_08',
    anchorPos: [0.75, 1.05, -3.7],
    effectType: 'frost-crystal',
    accentHex: '#8ce89c',
    sfxTrigger: 'water-drop',
    bonusScene: 'snow',
    placeHintZh: '北墙灵感画廊第四处画框卡槽',
  },
];

function buildEntries(): PortfolioEntry[] {
  const out: PortfolioEntry[] = [];
  for (const item of worksData.items) {
    const spec = WORK_SPECS[item.id];
    const catZh = CATEGORY_ZH[item.category] ?? '设计创作';
    const summaryZh = `作品模板条目的标题与简介均为占位内容，未虚构项目成果。轻触${spec.placeHintZh}触发${EFFECT_NAME_ZH[spec.effectType]}，解锁封面预览与完整档案。`;
    out.push({
      id: item.id,
      kind: 'work',
      hiddenByDefault: true,
      titleZh: placeholderTitle(item.title.zh, '作品名称占位'),
      summaryZh,
      metaZh: `${catZh} · 年份占位`,
      containerNode: spec.containerNode,
      anchorPos: spec.anchorPos,
      effectType: spec.effectType,
      effectNameZh: EFFECT_NAME_ZH[spec.effectType],
      accentHex: spec.accentHex,
      sfxTrigger: spec.sfxTrigger,
      targetUrl: `/work/${item.slug}/`,
      previewImage: item.cover.src,
      bonusScene: spec.bonusScene,
      bonusDescZh: EFFECT_BONUS_ZH[spec.bonusScene] ?? '',
      categoryId: item.category,
    });
  }

  for (const rec of aboutData.recognition) {
    const spec = HONOR_SPECS[rec.id];
    const typeZh = HONOR_TYPE_ZH[rec.type] ?? '荣誉记录占位';
    const summaryZh = `这条${typeZh}保留模板占位标注，不代表真实获奖成绩。点亮${spec.placeHintZh}触发${EFFECT_NAME_ZH[spec.effectType]}，即可显影徽章并查看说明。`;
    out.push({
      id: rec.id,
      kind: 'honor',
      hiddenByDefault: true,
      titleZh: placeholderTitle(rec.title.zh, '荣誉标题占位'),
      summaryZh,
      metaZh: `${typeZh} · 年份占位`,
      containerNode: spec.containerNode,
      anchorPos: spec.anchorPos,
      effectType: spec.effectType,
      effectNameZh: EFFECT_NAME_ZH[spec.effectType],
      accentHex: spec.accentHex,
      sfxTrigger: spec.sfxTrigger,
      targetUrl: `/about/#${rec.id}`,
      previewImage: null,
      bonusScene: spec.bonusScene,
      bonusDescZh: EFFECT_BONUS_ZH[spec.bonusScene] ?? '',
      openContainerFirst: spec.openContainerFirst,
      categoryId: rec.type,
    });
  }

  const archiveItems = archiveData.categories.flatMap((c) =>
    c.items.map((item) => ({ categoryId: c.id, categoryZh: c.title.zh, item })),
  );
  archiveItems.forEach(({ categoryId, item }, idx) => {
    const spec = ARCHIVE_SPECS[idx];
    const kindLabel = item.kind === 'video' ? '动态影像' : item.kind === 'ip' ? '原创形象' : '静态图像';
    const summaryZh = `归档画面默认封印在容器内，外框家具照常可见。轻触${spec.placeHintZh}触发${EFFECT_NAME_ZH[spec.effectType]}解除封印，预览这份${kindLabel}占位素材。`;
    const preview = 'poster' in item && typeof item.poster === 'string' ? item.poster : item.src;
    out.push({
      id: item.id,
      kind: 'archive',
      hiddenByDefault: true,
      titleZh: placeholderTitle(item.title.zh, '归档标题占位'),
      summaryZh,
      metaZh: `${kindLabel} · 封印归档占位`,
      containerNode: spec.containerNode,
      anchorPos: spec.anchorPos,
      effectType: spec.effectType,
      effectNameZh: EFFECT_NAME_ZH[spec.effectType],
      accentHex: spec.accentHex,
      sfxTrigger: spec.sfxTrigger,
      targetUrl: `/archive/#${item.id}`,
      previewImage: preview,
      bonusScene: spec.bonusScene,
      bonusDescZh: EFFECT_BONUS_ZH[spec.bonusScene] ?? '',
      artTextureIndex: idx + 1,
      categoryId,
    });
  });
  return out;
}

export const PORTFOLIO_ENTRIES: PortfolioEntry[] = buildEntries();

export const PORTFOLIO_ENTRY_MAP: Record<string, PortfolioEntry> = Object.fromEntries(
  PORTFOLIO_ENTRIES.map((e) => [e.id, e]),
);

function matchesNode(bound: string, names: string[]): boolean {
  for (const n of names) {
    if (!n) continue;
    if (n === bound) return true;
    if (n.startsWith(`${bound}_`)) {
      const suffix = n.slice(bound.length + 1);
      // 子网格如 _glass、_panel、_01 视为容器子部件，但不把 frame_slot_01 误判到 frame_slot_02。
      if (!/^\d+$/.test(suffix)) return true;
    }
  }
  return false;
}

function normalizeNames(nodeNameOrNames: string | string[]): string[] {
  return Array.isArray(nodeNameOrNames) ? nodeNameOrNames : [nodeNameOrNames];
}

/**
 * 给定命中的节点名（或节点及其祖先名数组），返回绑定的作品集条目。
 * 若多个条目共享容器且传入 unlocked 表，则返回该容器下第一个尚未解锁的条目（确定性优先级）。
 */
export function getEntryByContainer(
  nodeNameOrNames: string | string[],
  unlocked?: Record<string, boolean>,
): PortfolioEntry | undefined {
  const names = normalizeNames(nodeNameOrNames);
  const matched = PORTFOLIO_ENTRIES.filter((e) => matchesNode(e.containerNode, names));
  if (matched.length === 0) return undefined;
  if (unlocked) {
    const next = matched.find((e) => !unlocked[e.id]);
    return next ?? matched[0];
  }
  return matched[0];
}

export function getNextLockedInContainer(
  nodeNameOrNames: string | string[],
  unlocked: Record<string, boolean>,
): PortfolioEntry | undefined {
  const names = normalizeNames(nodeNameOrNames);
  const matched = PORTFOLIO_ENTRIES.filter((e) => matchesNode(e.containerNode, names));
  return matched.find((e) => !unlocked[e.id]);
}

/** 23 项全部默认 false（内容全隐藏／封印）。 */
export function createUnlockState(): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const e of PORTFOLIO_ENTRIES) out[e.id] = false;
  return out;
}

export interface UnlockResult {
  nextState: Record<string, boolean>;
  alreadyUnlocked: boolean;
  effectType: EffectType;
  effectNameZh: string;
  sfxTrigger: SfxTriggerKey;
  intensity: number;
  entry?: PortfolioEntry;
  accentHex: string;
  anchorPos?: [number, number, number];
  openContainerFirst?: string;
}

/** 幂等解锁纯函数：不修改传入的 state；彩蛋场景下 intensity 为 1.6，否则 1.0。 */
export function unlockEntry(
  state: Record<string, boolean>,
  id: string,
  sceneId?: SceneId | string,
): UnlockResult {
  const entry = PORTFOLIO_ENTRY_MAP[id];
  if (!entry) {
    return {
      nextState: { ...state },
      alreadyUnlocked: false,
      effectType: 'particle-swarm',
      effectNameZh: EFFECT_NAME_ZH['particle-swarm'],
      sfxTrigger: 'particle-bloom',
      intensity: 1,
      accentHex: '#b9a8ff',
    };
  }
  const already = state[id] === true;
  return {
    nextState: { ...state, [id]: true },
    alreadyUnlocked: already,
    effectType: entry.effectType,
    effectNameZh: entry.effectNameZh,
    sfxTrigger: entry.sfxTrigger,
    intensity: entry.bonusScene && entry.bonusScene === sceneId ? 1.6 : 1,
    entry,
    accentHex: entry.accentHex,
    anchorPos: entry.anchorPos,
    openContainerFirst: entry.openContainerFirst,
  };
}

export interface RegionEffect {
  regionId: string;
  labelZh: string;
  effectType: EffectType;
  effectNameZh: string;
  descZh: string;
  accentHex: string;
  sfxTrigger: SfxTriggerKey;
}

const REGION_EFFECTS: Array<{ keys: string[]; value: RegionEffect }> = [
  {
    keys: ['mezz_bookshelf', 'mezz_lowtable', 'mezz_'],
    value: {
      regionId: 'mezz_stardust',
      labelZh: '半层星尘书签',
      effectType: 'aurora-curtain',
      effectNameZh: EFFECT_NAME_ZH['aurora-curtain'],
      descZh: '半层平台飘起星尘书签与细极光帘',
      accentHex: '#9f8cff',
      sfxTrigger: 'book-open',
    },
  },
  {
    keys: ['bed', 'nightstand'],
    value: {
      regionId: 'bed_warm_mist',
      labelZh: '床区暖雾光尘',
      effectType: 'fade-reveal',
      effectNameZh: '暖雾显影',
      descZh: '床品周围浮起柔软暖雾与金色微尘',
      accentHex: '#f4b788',
      sfxTrigger: 'particle-bloom',
    },
  },
  {
    keys: ['desk_chair'],
    value: {
      regionId: 'chair_craft_ring',
      labelZh: '座椅木纹年轮',
      effectType: 'ripple-expand',
      effectNameZh: '木纹涟漪',
      descZh: '椅背木纹化作年轮光环向外轻推',
      accentHex: '#d8a46e',
      sfxTrigger: 'book-place',
    },
  },
  {
    keys: ['desk', 'monitor', 'keyboard'],
    value: {
      regionId: 'desk_spark',
      labelZh: '书桌星电火花',
      effectType: 'particle-swarm',
      effectNameZh: '星电火花',
      descZh: '桌面键鼠缝隙跃出细碎星电光花',
      accentHex: '#7ac7ff',
      sfxTrigger: 'particle-bloom',
    },
  },
  {
    keys: ['bookshelf', 'book_'],
    value: {
      regionId: 'shelf_runes',
      labelZh: '书架书页符纹',
      effectType: 'ribbon-unfurl',
      effectNameZh: '符纹书绸',
      descZh: '书脊间飞出发光书页符纹排成光带',
      accentHex: '#f0c47a',
      sfxTrigger: 'page-turn',
    },
  },
  {
    keys: ['window', 'curtain', 'door_terrace'],
    value: {
      regionId: 'glass_rain_light',
      labelZh: '玻璃雨滴流光',
      effectType: 'droplet-bloom',
      effectNameZh: '玻璃水珠',
      descZh: '玻璃上凝结剔透水珠并滑落彩色流光',
      accentHex: '#8ed8ff',
      sfxTrigger: 'water-drop',
    },
  },
  {
    keys: ['wind_chime'],
    value: {
      regionId: 'chime_wave',
      labelZh: '风铃玻璃音波',
      effectType: 'ripple-expand',
      effectNameZh: '清音波环',
      descZh: '玻璃风铃轻响，空中荡开透明音波环',
      accentHex: '#a9f2ea',
      sfxTrigger: 'wind-chime',
    },
  },
  {
    keys: ['water_basin', 'water', 'tea_set', 'tea_'],
    value: {
      regionId: 'water_ripple',
      labelZh: '水钵液态涟漪',
      effectType: 'liquid-rise',
      effectNameZh: '液态涌泉',
      descZh: '水面托起一弯液态光泉再散作涟漪',
      accentHex: '#5cd6e8',
      sfxTrigger: 'water-ripple',
    },
  },
  {
    keys: ['rug', 'carpet'],
    value: {
      regionId: 'rug_velvet_glow',
      labelZh: '地毯绒光扩散',
      effectType: 'ripple-expand',
      effectNameZh: '绒光扩散',
      descZh: '绒面纤维依次亮起暖色绒光向四周铺开',
      accentHex: '#f2a6c8',
      sfxTrigger: 'particle-bloom',
    },
  },
  {
    keys: ['plant', 'leaf'],
    value: {
      regionId: 'plant_pollen',
      labelZh: '绿植花粉萤光',
      effectType: 'petal-storm',
      effectNameZh: '花粉萤舞',
      descZh: '叶尖升起萤光花粉并绕着植株旋舞',
      accentHex: '#9bf29d',
      sfxTrigger: 'particle-bloom',
    },
  },
  {
    keys: ['fireplace', 'heater'],
    value: {
      regionId: 'fire_sparks',
      labelZh: '壁炉火星流萤',
      effectType: 'flame-spark',
      effectNameZh: '炉火飞星',
      descZh: '炉火腾起细小金红火星缓缓升空',
      accentHex: '#ff8c52',
      sfxTrigger: 'fireplace-ignite',
    },
  },
  {
    keys: ['mirror'],
    value: {
      regionId: 'mirror_prism',
      labelZh: '镜面碎钻折光',
      effectType: 'prism-shatter',
      effectNameZh: '碎钻折光',
      descZh: '镜面映出七彩碎钻般的光棱折线',
      accentHex: '#d8c4ff',
      sfxTrigger: 'star-core',
    },
  },
  {
    keys: ['portal', 'star_lamp', 'brand_pedestal', 'projector'],
    value: {
      regionId: 'portal_vortex',
      labelZh: '未来星门极光旋涡',
      effectType: 'vortex-swirl',
      effectNameZh: '星门旋涡',
      descZh: '星门中心卷起极光色光粒旋涡缓缓展开',
      accentHex: '#b78cff',
      sfxTrigger: 'star-core',
    },
  },
  {
    keys: ['wardrobe', 'lamp', 'podium', 'product_'],
    value: {
      regionId: 'crystal_grow_region',
      labelZh: '器物晶簇生长',
      effectType: 'crystal-grow',
      effectNameZh: '晶簇微光',
      descZh: '器物边缘沿棱线生长出细小发光晶簇',
      accentHex: '#8ce6d0',
      sfxTrigger: 'star-core',
    },
  },
];

export function regionEffectForNode(nodeNameOrNames: string | string[]): RegionEffect {
  const names = normalizeNames(nodeNameOrNames).map((n) => String(n || '').toLowerCase());
  for (const rule of REGION_EFFECTS) {
    for (const key of rule.keys) {
      const k = key.toLowerCase();
      if (names.some((n) => n === k || n.includes(k))) return { ...rule.value };
    }
  }
  return {
    regionId: 'starlight_touch',
    labelZh: '指尖星尘回应',
    effectType: 'particle-swarm',
    effectNameZh: EFFECT_NAME_ZH['particle-swarm'],
    descZh: '指尖落点聚拢一小团温柔星尘',
    accentHex: '#c8b6ff',
    sfxTrigger: 'particle-bloom',
  };
}
