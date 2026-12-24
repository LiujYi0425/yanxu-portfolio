/**
 * 空间布局、家具碰撞与室内／露台／半层寻路（纯函数、纯数据，不依赖 Three 或浏览器全局）。
 * 坐标系：Three.js 右手系，Y 向上，角色面朝本地 +Z。
 */

export type Layer = 'ground' | 'mezz';
export type Vec3Tuple = [number, number, number];

export interface PointXZ {
  x: number;
  z: number;
}

export interface PointXYZ {
  x: number;
  y: number;
  z: number;
}

export interface FurnitureAABB {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
  height: number;
  layer: Layer;
  isObstacle: boolean;
  standable: boolean;
}

export interface WalkStation {
  id: string;
  labelZh: string;
  x: number;
  z: number;
  layer: Layer;
  anchorKey?: string;
  facing?: [number, number];
}

export interface WalkableOptions {
  layer?: Layer;
  radius?: number;
  doorsOpen?: boolean;
}

export interface FindPathOptions {
  startLayer?: Layer;
  endLayer?: Layer;
  doorsOpen?: boolean;
  startZone?: 'indoor' | 'terrace';
  radius?: number;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

export const ROOM_BOUNDS = { minX: -4.5, maxX: 4.5, minZ: -4.0, maxZ: 4.0 } as const;
export const TERRACE_BOUNDS = { minX: 4.5, maxX: 8.5, minZ: -0.5, maxZ: 4.5 } as const;
export const MEZZANINE = { y: 2.55, minX: -0.4, maxX: 3.2, minZ: -4.0, maxZ: -2.3 } as const;
export const DOOR_TERRACE = { x: 4.5, minZ: -0.45, maxZ: 2.25, centerZ: 0.9 } as const;

export const STAIRS = {
  minX: -0.4,
  maxX: 0.45,
  centerX: 0.025,
  bottomZ: 1.62,
  topZ: -2.3,
  runLength: 3.92,
  totalRise: 2.55,
  count: 15,
  stepHeight: 0.17,
  stepDepth: 0.28,
  corridorHalfWidth: 0.22,
} as const;

const box = (
  id: string,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  minY: number,
  maxY: number,
  layer: Layer = 'ground',
  isObstacle = true,
): FurnitureAABB => ({
  id,
  minX,
  maxX,
  minZ,
  maxZ,
  minY,
  maxY,
  height: maxY - minY,
  layer,
  isObstacle,
  standable: !isObstacle,
});

const circleBox = (id: string, cx: number, cz: number, r: number, maxY: number, layer: Layer = 'ground'): FurnitureAABB =>
  box(id, cx - r, cx + r, cz - r, cz + r, 0, maxY, layer);

export const FURNITURE_AABBS: FurnitureAABB[] = [
  box('bed', -4.48, -2.28, -2.2, -0.2, 0, 0.54),
  box('nightstand_n', -4.43, -3.97, -2.74, -2.3, 0, 0.56),
  box('nightstand_s', -4.43, -3.97, -0.1, 0.34, 0, 0.56),
  box('wardrobe', -4.48, -3.88, 1.5, 3.9, 0, 2.2),
  box('mirror_floor', -2.89, -2.21, 3.77, 3.99, 0, 1.85),
  box('desk', 3.65, 4.45, -3.85, -2.25, 0, 0.74),
  box('desk_chair', 2.98, 3.46, -3.29, -2.81, 0, 0.86),
  box('fireplace', 1.33, 2.21, -3.82, -3.42, 0, 1.2),
  box('read_chair', 1.46, 2.24, -1.65, -0.85, 0, 0.92),
  circleBox('lamp_floor_read', 2.56, -1.72, 0.16, 1.6),
  circleBox('table_side_read', 2.62, -0.98, 0.24, 0.58),
  box('bookshelf_main', -0.3, 2.1, 3.61, 3.99, 0, 2.2),
  circleBox('brand_pedestal', 3.25, 0.25, 0.26, 1.1),
  circleBox('plant_01', 4.12, -1.35, 0.28, 1.65),
  circleBox('plant_02', -0.82, 1.05, 0.23, 1.45),
  box('winter_heater', 2.46, 2.78, -3.68, -3.36, 0, 0.48),
  circleBox('terrace_table', 6.2, 2.15, 0.38, 0.76),
  circleBox('terrace_chair_1', 6.2, 1.05, 0.26, 0.84),
  circleBox('terrace_chair_2', 6.2, 3.25, 0.26, 0.84),
  circleBox('water_basin', 7.75, 0.05, 0.48, 0.56),
  circleBox('pouf_1', 5.45, 3.55, 0.28, 0.42),
  circleBox('pouf_2', 7.45, 3.45, 0.28, 0.42),
  box('mezz_bookshelf', 1.575, 3.025, -4.0, -3.72, 2.55, 3.75, 'mezz'),
  box('mezz_lowtable', 0.54, 1.06, -3.08, -2.56, 2.55, 2.95, 'mezz'),
];

export const RUG_MAIN = {
  id: 'rug_main',
  minX: -1.2,
  maxX: 2.4,
  minZ: -0.6,
  maxZ: 2.8,
  minY: 0,
  maxY: 0.015,
  isObstacle: false,
} as const;

export const GROUND_OBSTACLES: FurnitureAABB[] = FURNITURE_AABBS.filter((b) => b.layer === 'ground');
export const MEZZ_OBSTACLES: FurnitureAABB[] = FURNITURE_AABBS.filter(
  (b) => b.layer === 'mezz' || (b.minY < 2.7 && b.maxY > 2.6 && b.id.startsWith('mezz_')),
);

const STEP_POINTS: PointXYZ[] = Array.from({ length: STAIRS.count }, (_, i) => {
  const k = i + 1;
  return { x: STAIRS.centerX, y: k * STAIRS.stepHeight, z: 1.62 - (k - 0.5) * STAIRS.stepDepth };
});

/** 底部起点、15 级踏面中心、顶部过渡与半层落点。 */
export const STAIRS_WAYPOINTS: PointXYZ[] = [
  { x: STAIRS.centerX, y: 0, z: 1.85 },
  ...STEP_POINTS,
  { x: STAIRS.centerX, y: 2.55, z: -2.45 },
  { x: STAIRS.centerX, y: 2.55, z: -2.62 },
];

export const STAIR_BOTTOM_APPROACH: PointXZ = { x: STAIRS.centerX, z: 1.86 };
export const STAIR_TOP_PLATFORM: PointXZ = { x: STAIRS.centerX, z: -2.6 };

export function inStairCorridor(x: number, z: number, halfWidth: number = STAIRS.corridorHalfWidth): boolean {
  return Math.abs(x - STAIRS.centerX) <= halfWidth && z <= 1.86 && z >= -2.62;
}

export function groundHeightAt(x: number, z: number, currentY?: number): number {
  if (Math.abs(x - STAIRS.centerX) <= 0.45 && z <= STAIRS.bottomZ && z >= -2.65) {
    return clamp(((1.62 - z) / STAIRS.runLength) * 2.55, 0, 2.55);
  }
  const inMezzFootprint = x >= MEZZANINE.minX && x <= MEZZANINE.maxX && z >= MEZZANINE.minZ && z <= MEZZANINE.maxZ;
  if (inMezzFootprint) {
    if (currentY === undefined) return MEZZANINE.y;
    return currentY >= 1.25 ? MEZZANINE.y : 0;
  }
  return 0;
}

function hitsAnyAABB(x: number, z: number, boxes: FurnitureAABB[], radius: number): boolean {
  for (const b of boxes) {
    if (!b.isObstacle) continue;
    if (x >= b.minX - radius && x <= b.maxX + radius && z >= b.minZ - radius && z <= b.maxZ + radius) {
      return true;
    }
  }
  return false;
}

function checkGroundLayer(x: number, z: number, radius: number, doorsOpen: boolean): boolean {
  const r = radius;
  const inIndoor = x >= ROOM_BOUNDS.minX + r && x <= ROOM_BOUNDS.maxX && z >= ROOM_BOUNDS.minZ + r && z <= ROOM_BOUNDS.maxZ - r;
  const inTerraceBase = x >= TERRACE_BOUNDS.minX && x <= TERRACE_BOUNDS.maxX - r && z >= TERRACE_BOUNDS.minZ + r && z <= TERRACE_BOUNDS.maxZ - r;
  // 露台外沿绿化边界（东、南两侧）留出安全退距。
  const inGardenBorder = x > 8.15 - 0.1 || z > 4.15 - 0.1;
  if (!inIndoor && !(inTerraceBase && !inGardenBorder)) return false;

  // 东墙墙体带（含推拉门洞）：只有穿过门洞且推拉门开启时才能跨越。
  const wallBandHalf = 0.34;
  if (Math.abs(x - DOOR_TERRACE.x) < wallBandHalf) {
    if (!doorsOpen) return false;
    if (z < DOOR_TERRACE.minZ + r || z > DOOR_TERRACE.maxZ - r) return false;
  }

  // 楼梯实体投影区不允许地面层横向穿越（上下楼统一走显式楼梯中心路点）。
  if (x > STAIRS.minX - r * 0.4 && x < STAIRS.maxX + r * 0.4 && z >= STAIRS.topZ && z < STAIRS.bottomZ - 0.02) {
    return false;
  }

  return !hitsAnyAABB(x, z, GROUND_OBSTACLES, r);
}

function checkMezzLayer(x: number, z: number, radius: number): boolean {
  const r = radius;
  if (x < MEZZANINE.minX + r || x > MEZZANINE.maxX - r) return false;
  if (z < MEZZANINE.minZ + r) return false;
  // 南缘护栏：除楼梯口 x∈[-0.32,0.37] 外不可跨出 z=-2.30。
  const inStairThroat = x >= -0.32 && x <= 0.37;
  if (!inStairThroat && z > MEZZANINE.maxZ - r - 0.06) return false;
  if (inStairThroat && z > MEZZANINE.maxZ - 0.06) return false;
  return !hitsAnyAABB(x, z, MEZZ_OBSTACLES, r);
}

export function isWalkable(x: number, z: number, opts?: WalkableOptions): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
  const radius = opts?.radius ?? 0.22;
  const doorsOpen = opts?.doorsOpen !== false;
  const layer = opts?.layer;
  if (layer === 'ground') return checkGroundLayer(x, z, radius, doorsOpen);
  if (layer === 'mezz') return checkMezzLayer(x, z, radius);
  return (
    checkGroundLayer(x, z, radius, doorsOpen) ||
    checkMezzLayer(x, z, radius) ||
    (doorsOpen !== false && inStairCorridor(x, z, 0.24))
  );
}

export function segmentClear(
  a: PointXZ,
  b: PointXZ,
  opts?: { layer?: Layer; radius?: number; doorsOpen?: boolean; step?: number },
): boolean {
  const radius = opts?.radius ?? 0.22;
  const step = opts?.step ?? 0.05;
  const dist = Math.hypot(b.x - a.x, b.z - a.z);
  const n = Math.max(1, Math.ceil(dist / step));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    if (!isWalkable(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, { layer: opts?.layer, radius, doorsOpen: opts?.doorsOpen })) {
      return false;
    }
  }
  return true;
}

export const WALK_STATIONS: WalkStation[] = [
  { id: 'bed_side', labelZh: '床侧空地', x: -1.75, z: -1.2, layer: 'ground', anchorKey: 'anchor.bed', facing: [-1, 0] },
  { id: 'bed_head_north', labelZh: '北床头旁', x: -3.2, z: -2.98, layer: 'ground', facing: [0, 1] },
  { id: 'bed_head_south', labelZh: '南床头旁', x: -3.4, z: 0.72, layer: 'ground', facing: [0, -1] },
  { id: 'bed_foot', labelZh: '床尾空地', x: -1.75, z: 0.55, layer: 'ground', facing: [-1, -0.4] },
  { id: 'wardrobe_front', labelZh: '衣柜正前', x: -3.15, z: 2.7, layer: 'ground', anchorKey: 'anchor.wardrobe', facing: [-1, 0] },
  { id: 'wardrobe_north_side', labelZh: '衣柜北侧', x: -3.45, z: 1.05, layer: 'ground', facing: [-0.7, 0.7] },
  { id: 'mirror_front', labelZh: '落地镜前', x: -2.55, z: 3.3, layer: 'ground', facing: [0, 1] },
  { id: 'desk_approach', labelZh: '书桌前站位', x: 2.62, z: -3.05, layer: 'ground', anchorKey: 'anchor.desk', facing: [1, 0] },
  { id: 'desk_south_side', labelZh: '书桌南侧', x: 3.2, z: -1.82, layer: 'ground', facing: [1, -0.4] },
  { id: 'desk_cup_side', labelZh: '书桌水杯旁', x: 2.55, z: -2.32, layer: 'ground', facing: [1, -0.5] },
  { id: 'read_chair_west', labelZh: '阅读椅西侧', x: 1.02, z: -1.25, layer: 'ground', facing: [1, 0] },
  { id: 'read_chair_front', labelZh: '阅读椅前侧', x: 1.8, z: -0.42, layer: 'ground', facing: [0.3, -1] },
  { id: 'side_table_west', labelZh: '边几旁站位', x: 3.2, z: -0.95, layer: 'ground', anchorKey: 'anchor.water_cup', facing: [-1, 0] },
  { id: 'lamp_read_side', labelZh: '阅读落地灯旁', x: 3.08, z: -1.8, layer: 'ground', facing: [-1, 0.2] },
  { id: 'fireplace_front', labelZh: '壁炉前暖位', x: 1.77, z: -2.45, layer: 'ground', anchorKey: 'anchor.fireplace', facing: [0, -1] },
  { id: 'bookshelf_front', labelZh: '主书架前', x: 0.9, z: 3.05, layer: 'ground', anchorKey: 'anchor.bookshelf', facing: [0, 1] },
  { id: 'bookshelf_west', labelZh: '书架西段前', x: -0.05, z: 3.05, layer: 'ground', facing: [0, 1] },
  { id: 'brand_pedestal_front', labelZh: '星晶台前', x: 2.62, z: 0.25, layer: 'ground', anchorKey: 'anchor.brand', facing: [1, 0] },
  { id: 'east_window_gaze', labelZh: '东落地窗景位', x: 4.05, z: 1.05, layer: 'ground', anchorKey: 'anchor.window_rain', facing: [1, 0] },
  { id: 'east_window_star', labelZh: '东侧观星位', x: 3.85, z: 1.62, layer: 'ground', anchorKey: 'anchor.window_stars', facing: [1, 0.2] },
  { id: 'curtain_east_pull', labelZh: '东帘拉环旁', x: 4.05, z: 2.55, layer: 'ground', anchorKey: 'anchor.curtain', facing: [1, -0.3] },
  { id: 'north_window_side', labelZh: '北窗下空地', x: -3.75, z: -3.28, layer: 'ground', facing: [0, -1] },
  { id: 'rug_center', labelZh: '地毯中心位', x: 0.65, z: 1.35, layer: 'ground', facing: [0, 1] },
  { id: 'rug_south', labelZh: '地毯南侧', x: 0.9, z: 2.45, layer: 'ground', facing: [0, -1] },
  { id: 'room_center_west', labelZh: '屋内西侧通道', x: -1.35, z: 0.6, layer: 'ground', facing: [1, 0] },
  { id: 'room_center_east', labelZh: '屋内东侧通道', x: 1.55, z: 1.25, layer: 'ground', facing: [-1, 0] },
  { id: 'stair_foot', labelZh: '楼梯口起点', x: 0.025, z: 1.9, layer: 'ground', facing: [0, -1] },
  { id: 'piano_air_spot', labelZh: '空气琴键位', x: 1.3, z: -2.2, layer: 'ground', anchorKey: 'anchor.piano', facing: [0.7, -0.7] },
  { id: 'terrace_door_inside', labelZh: '露台门内侧', x: 4.0, z: 0.9, layer: 'ground', facing: [1, 0] },
  { id: 'terrace_door_outside', labelZh: '露台门口', x: 5.1, z: 0.9, layer: 'ground', facing: [1, 0] },
  { id: 'terrace_tea_west', labelZh: '茶桌西侧', x: 5.3, z: 2.15, layer: 'ground', facing: [1, 0] },
  { id: 'terrace_tea_east', labelZh: '茶桌东侧', x: 7.05, z: 2.15, layer: 'ground', facing: [-1, 0] },
  { id: 'terrace_chair1_west', labelZh: '北椅西侧', x: 5.35, z: 1.05, layer: 'ground', facing: [1, 0] },
  { id: 'terrace_chair1_east', labelZh: '北椅东侧', x: 7.05, z: 1.05, layer: 'ground', facing: [-1, 0] },
  { id: 'terrace_chair2_west', labelZh: '南椅西侧', x: 5.35, z: 2.85, layer: 'ground', facing: [1, 0.5] },
  { id: 'terrace_water_side', labelZh: '水钵西侧', x: 6.8, z: 0.05, layer: 'ground', facing: [1, 0] },
  { id: 'terrace_pouf1_side', labelZh: '西蒲团旁', x: 4.9, z: 3.35, layer: 'ground', facing: [0.6, 0.8] },
  { id: 'terrace_pouf2_side', labelZh: '南蒲团旁', x: 6.85, z: 3.95, layer: 'ground', facing: [1, -0.5] },
  { id: 'terrace_railing_view', labelZh: '玻璃护栏观景处', x: 7.85, z: 1.85, layer: 'ground', facing: [1, 0.1] },
  { id: 'mezz_pouf_side', labelZh: '半层蒲团旁', x: 0.8, z: -3.38, layer: 'mezz', facing: [0, 1] },
  { id: 'mezz_lowtable_side', labelZh: '半层矮几旁', x: 1.48, z: -2.85, layer: 'mezz', facing: [-1, 0] },
  { id: 'mezz_bookshelf_front', labelZh: '半层书柜前', x: 2.3, z: -3.28, layer: 'mezz', facing: [0, -1] },
  { id: 'mezz_railing_view', labelZh: '半层护栏边', x: 2.2, z: -2.6, layer: 'mezz', anchorKey: 'anchor.mezz_railing', facing: [0, 1] },
];

/** 供桌宠状态机直接使用的语义锚点（已避开家具碰撞）。 */
export const PET_ANCHORS: Record<string, { x: number; z: number; layer: Layer }> = {
  'anchor.bed': { x: -1.75, z: -1.2, layer: 'ground' },
  'anchor.desk': { x: 2.62, z: -3.05, layer: 'ground' },
  'anchor.water_cup': { x: 3.2, z: -0.95, layer: 'ground' },
  'anchor.bookshelf': { x: 0.9, z: 3.05, layer: 'ground' },
  'anchor.lamp': { x: 2.55, z: -2.32, layer: 'ground' },
  'anchor.curtain': { x: 4.05, z: 2.55, layer: 'ground' },
  'anchor.wardrobe': { x: -3.15, z: 2.7, layer: 'ground' },
  'anchor.window_rain': { x: 4.05, z: 1.05, layer: 'ground' },
  'anchor.window_snow': { x: 4.05, z: 1.05, layer: 'ground' },
  'anchor.window_stars': { x: 3.85, z: 1.62, layer: 'ground' },
  'anchor.window_main': { x: 4.05, z: 1.05, layer: 'ground' },
  'anchor.fireplace': { x: 1.77, z: -2.45, layer: 'ground' },
  'anchor.fan': { x: 3.2, z: -1.82, layer: 'ground' },
  'anchor.ac': { x: 2.62, z: -3.05, layer: 'ground' },
  'anchor.humidifier': { x: 1.02, z: -1.25, layer: 'ground' },
  'anchor.piano': { x: 1.3, z: -2.2, layer: 'ground' },
  'anchor.mezz_railing': { x: 2.2, z: -2.6, layer: 'mezz' },
};

// ---------------------------------------------------------------------------
// 网格 A*（地面层与半层分离，跨层路径强制串联楼梯踏面路点）
// ---------------------------------------------------------------------------

interface GridCell {
  x: number;
  z: number;
  y: number;
}

const GRID = {
  minX: -4.56,
  maxX: 8.64,
  minZ: -4.08,
  maxZ: 4.68,
  res: 0.12,
} as const;

const COLS = Math.round((GRID.maxX - GRID.minX) / GRID.res) + 1;
const ROWS = Math.round((GRID.maxZ - GRID.minZ) / GRID.res) + 1;

const gridCache = new Map<string, boolean[]>();

function cellCoord(ix: number, iz: number): { x: number; z: number } {
  return { x: GRID.minX + ix * GRID.res, z: GRID.minZ + iz * GRID.res };
}

function isGridCellWalkable(ix: number, iz: number, layer: Layer, doorsOpen: boolean, radius: number): boolean {
  if (ix < 0 || iz < 0 || ix >= COLS || iz >= ROWS) return false;
  const p = cellCoord(ix, iz);
  if (layer === 'mezz') {
    if (p.x < MEZZANINE.minX + 0.12 || p.x > MEZZANINE.maxX - 0.12) return false;
    if (p.z > -2.5 && !(Math.abs(p.x - STAIRS.centerX) < 0.2 && p.z <= -2.46)) return false;
    return checkMezzLayer(p.x, p.z, radius);
  }
  // 地面网格整体避开楼梯坡道内部，跨层由显式楼梯路点衔接。
  if (p.x > STAIRS.minX - 0.2 && p.x < STAIRS.maxX + 0.2 && p.z >= STAIRS.topZ - 0.05 && p.z < STAIRS.bottomZ - 0.02) {
    return false;
  }
  return checkGroundLayer(p.x, p.z, radius, doorsOpen);
}

function walkableGrid(layer: Layer, doorsOpen: boolean, radius: number): boolean[] {
  const key = `${layer}:${doorsOpen ? 1 : 0}:${radius.toFixed(3)}`;
  const cached = gridCache.get(key);
  if (cached) return cached;
  const arr = new Array<boolean>(COLS * ROWS);
  for (let iz = 0; iz < ROWS; iz++) {
    for (let ix = 0; ix < COLS; ix++) {
      arr[iz * COLS + ix] = isGridCellWalkable(ix, iz, layer, doorsOpen, radius);
    }
  }
  gridCache.set(key, arr);
  return arr;
}

function nearestCellIndex(
  p: PointXZ,
  grid: boolean[],
  zone?: 'indoor' | 'terrace',
): number {
  let best = -1;
  let bestD = Infinity;
  const approxIx = Math.round((p.x - GRID.minX) / GRID.res);
  const approxIz = Math.round((p.z - GRID.minZ) / GRID.res);
  const maxRing = 42;
  for (let ring = 0; ring <= maxRing; ring++) {
    for (let dz = -ring; dz <= ring; dz++) {
      for (let dx = -ring; dx <= ring; dx++) {
        if (ring > 0 && Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
        const ix = approxIx + dx;
        const iz = approxIz + dz;
        if (ix < 0 || iz < 0 || ix >= COLS || iz >= ROWS) continue;
        if (!grid[iz * COLS + ix]) continue;
        const c = cellCoord(ix, iz);
        if (zone === 'indoor' && c.x > DOOR_TERRACE.x - 0.3) continue;
        if (zone === 'terrace' && c.x < DOOR_TERRACE.x + 0.3) continue;
        const d = (c.x - p.x) ** 2 + (c.z - p.z) ** 2;
        if (d < bestD) {
          bestD = d;
          best = iz * COLS + ix;
        }
      }
    }
    if (best >= 0 && ring >= 2 && bestD <= ((ring - 2) * GRID.res) ** 2) break;
  }
  return best;
}

class MinHeap {
  keys: number[] = [];
  vals: number[] = [];

  get size(): number {
    return this.vals.length;
  }

  push(key: number, val: number): void {
    this.keys.push(key);
    this.vals.push(val);
    let i = this.vals.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.vals[parent] <= this.vals[i]) break;
      this.swap(i, parent);
      i = parent;
    }
  }

  pop(): number {
    const topKey = this.keys[0];
    const lastKey = this.keys.pop()!;
    const lastVal = this.vals.pop()!;
    if (this.vals.length > 0) {
      this.keys[0] = lastKey;
      this.vals[0] = lastVal;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let smallest = i;
        if (l < this.vals.length && this.vals[l] < this.vals[smallest]) smallest = l;
        if (r < this.vals.length && this.vals[r] < this.vals[smallest]) smallest = r;
        if (smallest === i) break;
        this.swap(i, smallest);
        i = smallest;
      }
    }
    return topKey;
  }

  private swap(a: number, b: number): void {
    const tk = this.keys[a];
    this.keys[a] = this.keys[b];
    this.keys[b] = tk;
    const tv = this.vals[a];
    this.vals[a] = this.vals[b];
    this.vals[b] = tv;
  }
}

const NEIGHBORS8 = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const;

function astarGrid(
  startIdx: number,
  goalIdx: number,
  layer: Layer,
  doorsOpen: boolean,
  radius: number,
): GridCell[] {
  if (startIdx < 0 || goalIdx < 0) return [];
  if (startIdx === goalIdx) {
    const p = cellCoord(startIdx % COLS, Math.floor(startIdx / COLS));
    return [{ x: p.x, y: layer === 'mezz' ? MEZZANINE.y : 0, z: p.z }];
  }
  const grid = walkableGrid(layer, doorsOpen, radius);
  const n = COLS * ROWS;
  const gScore = new Float64Array(n).fill(Infinity);
  const closed = new Uint8Array(n);
  const cameFrom = new Int32Array(n).fill(-1);
  const goalIx = goalIdx % COLS;
  const goalIz = Math.floor(goalIdx / COLS);
  const heap = new MinHeap();
  gScore[startIdx] = 0;
  heap.push(startIdx, 0);

  while (heap.size > 0) {
    const cur = heap.pop();
    if (cur === goalIdx) break;
    if (closed[cur]) continue;
    closed[cur] = 1;
    const cx = cur % COLS;
    const cz = Math.floor(cur / COLS);
    for (const [dx, dz] of NEIGHBORS8) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= COLS || nz >= ROWS) continue;
      const ni = nz * COLS + nx;
      if (!grid[ni] || closed[ni]) continue;
      if (dx !== 0 && dz !== 0) {
        if (!grid[cz * COLS + nx] || !grid[nz * COLS + cx]) continue;
      }
      const tentative = gScore[cur] + Math.hypot(dx, dz) * GRID.res;
      if (tentative < gScore[ni]) {
        gScore[ni] = tentative;
        cameFrom[ni] = cur;
        const h = Math.hypot(goalIx - nx, goalIz - nz) * GRID.res;
        heap.push(ni, tentative + h);
      }
    }
  }

  if (cameFrom[goalIdx] === -1 && startIdx !== goalIdx) return [];
  const cells: GridCell[] = [];
  let cur = goalIdx;
  while (cur !== -1) {
    const p = cellCoord(cur % COLS, Math.floor(cur / COLS));
    cells.push({ x: p.x, y: layer === 'mezz' ? MEZZANINE.y : 0, z: p.z });
    if (cur === startIdx) break;
    cur = cameFrom[cur];
  }
  cells.reverse();
  return cells;
}

function pullSameLayer(
  points: PointXYZ[],
  layer: Layer,
  doorsOpen: boolean,
  radius: number,
): PointXYZ[] {
  if (points.length <= 2) return points.slice();
  const out: PointXYZ[] = [points[0]];
  let anchor = 0;
  while (anchor < points.length - 1) {
    let next = anchor + 1;
    for (let j = points.length - 1; j > anchor + 1; j--) {
      if (segmentClear(points[anchor], points[j], { layer, doorsOpen, radius })) {
        next = j;
        break;
      }
    }
    out.push(points[next]);
    anchor = next;
  }
  return out;
}

function dedupeAndLift(points: PointXYZ[], layer: Layer): PointXYZ[] {
  const out: PointXYZ[] = [];
  for (const p of points) {
    const prev = out[out.length - 1];
    if (prev && Math.hypot(prev.x - p.x, prev.z - p.z) < 0.015 && Math.abs(prev.y - p.y) < 0.03) continue;
    out.push({
      x: Math.round(p.x * 1000) / 1000,
      y: layer === 'mezz' ? MEZZANINE.y : p.y,
      z: Math.round(p.z * 1000) / 1000,
    });
  }
  return out;
}

function planOnSingleLayer(
  from: PointXZ,
  to: PointXZ,
  layer: Layer,
  doorsOpen: boolean,
  radius: number,
  zone?: 'indoor' | 'terrace',
): PointXYZ[] {
  const grid = walkableGrid(layer, doorsOpen, radius);
  const start = nearestCellIndex(from, grid, zone);
  const goal = nearestCellIndex(to, grid);
  if (start < 0 || goal < 0) return [];
  const raw = astarGrid(start, goal, layer, doorsOpen, radius);
  if (raw.length === 0) return [];
  const withEnds = raw.slice();
  if (isWalkable(from.x, from.z, { layer, doorsOpen, radius }) && segmentClear(withEnds[0], from, { layer, doorsOpen, radius })) {
    withEnds[0] = { x: from.x, z: from.z, y: layer === 'mezz' ? MEZZANINE.y : 0 };
  }
  const last = withEnds[withEnds.length - 1];
  if (isWalkable(to.x, to.z, { layer, doorsOpen, radius }) && segmentClear(last, to, { layer, doorsOpen, radius })) {
    withEnds.push({ x: to.x, z: to.z, y: layer === 'mezz' ? MEZZANINE.y : 0 });
  }
  return dedupeAndLift(pullSameLayer(withEnds, layer, doorsOpen, radius), layer);
}

function stairTraversalPoints(up: boolean): PointXYZ[] {
  const seq = STAIRS_WAYPOINTS.map((p) => ({ x: p.x, y: p.y, z: p.z }));
  return up ? seq : seq.reverse();
}

/**
 * 寻路接口：返回三维路点（含 y）。
 * - 同层（ground → ground、mezz → mezz）使用网格 A* + 视线拉直；
 * - 跨层（ground ↔ mezz）先走到楼梯底／顶安全接驳点，再依次经过全部楼梯踏面中心路点，绝不斜飞上半层；
 * - doorsOpen 为 false 时东墙推拉门不可通行，室内起点到露台终点返回空数组；
 * - startZone 可限定室内／露台侧吸附范围，便于在关门状态下测试露台内部连通。
 */
export function findPath(
  from: { x: number; z: number; y?: number; layer?: Layer },
  to: { x: number; z: number; y?: number; layer?: Layer },
  opts?: FindPathOptions,
): PointXYZ[] {
  const doorsOpen = opts?.doorsOpen !== false;
  const radius = opts?.radius ?? 0.22;
  const startLayer: Layer =
    opts?.startLayer ?? from.layer ?? (from.y !== undefined && from.y >= 1.4 ? 'mezz' : 'ground');
  const endLayer: Layer = opts?.endLayer ?? to.layer ?? (to.y !== undefined && to.y >= 1.4 ? 'mezz' : 'ground');

  if (startLayer === endLayer) {
    return planOnSingleLayer(from, to, startLayer, doorsOpen, radius, opts?.startZone);
  }

  if (startLayer === 'ground' && endLayer === 'mezz') {
    const legA = planOnSingleLayer(from, STAIR_BOTTOM_APPROACH, 'ground', doorsOpen, radius, opts?.startZone);
    if (legA.length === 0) return [];
    const legMezzStart = planOnSingleLayer(STAIR_TOP_PLATFORM, STAIR_TOP_PLATFORM, 'mezz', doorsOpen, radius);
    const legB = planOnSingleLayer(STAIR_TOP_PLATFORM, to, 'mezz', doorsOpen, radius);
    if (legB.length === 0) return legMezzStart.length > 0 ? [...legA, ...stairTraversalPoints(true)] : [];
    const stair = stairTraversalPoints(true).filter((p, i, arr) => i === 0 || i === arr.length - 1 || p.z < 1.84);
    return dedupeAndLift([...legA, ...stair, ...legB], 'ground').map((p) => ({ ...p, y: Math.max(0, p.y) }));
  }

  const legA = planOnSingleLayer(from, STAIR_TOP_PLATFORM, 'mezz', doorsOpen, radius);
  if (legA.length === 0) return [];
  const legB = planOnSingleLayer(STAIR_BOTTOM_APPROACH, to, 'ground', doorsOpen, radius, opts?.startZone);
  if (legB.length === 0) return [];
  const stair = stairTraversalPoints(false);
  const merged = [...legA, ...stair, ...legB];
  return dedupeAndLift(merged, 'ground').map((p) => ({
    ...p,
    y: Math.abs(p.x - STAIRS.centerX) <= 0.26 && p.z <= 1.86 && p.z >= -2.62 ? clamp(p.y, 0, 2.55) : p.y,
  }));
}
