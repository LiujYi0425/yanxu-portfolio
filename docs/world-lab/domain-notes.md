# 世界领域模块与音频运行时接口说明（供主线引擎开发者接入）

本文对应「拾光棱室」3D 世界的纯 TypeScript 领域层与 Web Audio 运行时。所有领域模块（`src/world/domain/*.ts`）均为**纯函数、纯数据**，不引用 `window`、`document` 或 `THREE`，可在浏览器与 Node 24（原生 strip-types）中直接加载。所有面向用户可见的中文文案字段均满足 **100% 纯中文、零拉丁字母**（也不含 `PRISM`；标题标识请由 UI 层自行硬编码显示）。

## 0. 文件与桶导出

桶文件：`src/world/domain/index.ts`，一次性导出以下 5 个领域模块；音频单独从 `src/world/audio.ts` 导入。

| 文件 | 主要职责 |
| --- | --- |
| `layout.ts` | 室内/露台/半层/楼梯常量、家具 AABB 碰撞、`groundHeightAt`、`isWalkable`、`segmentClear`、网格 A* + 视线拉直寻路 `findPath`、43 个命名站点 `WALK_STATIONS`（39 地面 + 4 半层）、语义锚点 `PET_ANCHORS` |
| `scenes.ts` | 12 场景定义 `SCENES`、`SCENE_ORDER`、`getScene`、`sceneSignature`、`normalizeSceneId`（兼容规范 03 的 `morning`/`rainstorm`/`polar_day` 等旧命名） |
| `facs.ts` | 19 几何形态键 `MORPH_NAMES`、别名表 `MORPH_ALIASES`、`adaptFacsToMorphTargets`、解析眨眼曲线 `blinkCurveAt` / `createBlinkController`、表情配方 `FACS_PRESETS` 与 `auForFacsCode`、写网格工具 `applyFacsToMesh` |
| `portfolio-map.ts` | 23 项映射 `PORTFOLIO_ENTRIES`（6 作品 + 9 荣誉 + 8 归档，内容全部默认隐藏/封印）、`createUnlockState`、`getEntryByContainer`、`unlockEntry`、`regionEffectForNode` |
| `pet-fsm.ts` | 6 参数定义与初始值、32 状态 `PET_STATES`/`PET_STATE_MAP`/`CLIP_FOR_STATE`、24 GLB 剪辑常量 `GLB_CLIPS`、子片段秒区间 `SUBCLIP_WINDOWS`、≥120 句独白 `PET_MONOLOGUES_ZH`、部位反馈 `PART_FEEDBACK`、`createRng`、`createPetState`、`tickPet`、`triggerPetEvent`、`handlePetMessage` |

## 1. 场景矩阵（`scenes.ts`）

`SceneId` 固定 12 个（顺序即编号 1–12）：

`dawn, noon, night, rain, spring, summer, autumn, winter, snow, polar-day, polar-night, meteor`。

每个 `SceneDef` 提供：
- 纯中文展示字段：`numeralZh`（一至十二）、`nameZh`（清晨、正午、夜晚、暴雨、春天、夏天、秋天、冬天、雪天、极昼、极夜、流星雨）、`subtitleZh`、`descZh`、`timeLabelZh`。
- `sky`：天顶/地平线/天底/雾色（hex）、雾密度、太阳色/强度/方向向量、半球光、环境强度、曝光，可直接喂 Three `Color`/`Vector3`/渲染器。
- `particles`：雨/雪/花瓣/落叶/萤火/星/极光/流星/雾强度与闪电、玻璃雨痕、窗面霜花开关。
- `indoor.lights`：15 路灯具强度（0–2，0 即关灯；>0.1 视为点亮）。夜晚、暴雨、极夜等暖灯全开；正午/极昼主灯全关；流星雨台灯压至 0.18 防光害。12 场景 `sceneSignature` 两两唯一。
- `indoor.props`：电暖器、厚毛毯、夏扇、春花、秋枝、雪花球、额外靠垫、热茶器的布尔显隐矩阵（夏冬互反）。
- `character.preferredStates`：该场景高权重自主状态（全部是 32 个合法状态 ID 子集）。
- `fx`：强调色、次强调色、玻璃面板 `rgba` 背景、正文色、纯中文转场名（如「极光垂幕」「流星听雨」）与转场样式枚举。

切换场景建议顺序：UI/场景控制器先切 `sky/particles/lights/props` 转场，同时调用 `audio.setScene(sceneId)` 与向桌宠发送 `{ msg: 21400, data: { scene: sceneId } }`（或让 `tickPet` 检测到 `ctx.scene` 变化自动触发优先级 70 的情境反应链）。

## 2. 布局、碰撞与寻路（`layout.ts`）

坐标契约：Three Y-up；室内 `x∈[-4.5,4.5], z∈[-4,4]`；露台 `x∈[4.5,8.5], z∈[-0.5,4.5]`；半层 `y=2.55, x∈[-0.4,3.2], z∈[-4,-2.3]`；楼梯中心线 `x=0.025`，15 级自 `z=1.62` 向北升。角色面朝本地 `+Z`，`yaw = Math.atan2(dx, dz)`。

- `groundHeightAt(x, z, currentY?)`：楼梯坡道按 `(1.62 - z) / 3.92 * 2.55` 线性求高；半层平台结合 `currentY >= 1.25`（未传 `currentY` 时默认取半层面）返回 2.55，否则地面 0。
- `isWalkable(x, z, { layer, radius = 0.22, doorsOpen = true })`：
  - 显式传 `layer:'ground'` 时把楼梯投影区视为地面不可横穿区（上下楼走专用楼梯路点）；`layer:'mezz'` 只查半层家具与南缘护栏（楼梯口 `x∈[-0.32,0.37]` 开放）。
  - 不传 `layer` 时为地面、半层、楼梯通道三种可站立区域的并集判定，便于对任意返回路径做逐点校验。
  - 东墙 `x=4.5` 有宽 0.68m 的墙体碰撞带（含角色半径），只有门洞 `z∈[-0.45,2.25]`（按半径内缩）且 `doorsOpen !== false` 可跨越。露台外沿绿化边界 `x>8.15` / `z>4.15` 禁入。
- `findPath(from, to, opts)`：
  - 参数：`from/to` 为 `{x, z, y?, layer?}`；`opts` 支持 `{ startLayer, endLayer, doorsOpen, startZone: 'indoor'|'terrace', radius }`。未指定层时按 `y >= 1.4` 推断为 `mezz`，否则 `ground`。
  - 返回：`Array<{x, y, z}>`（已含精确地面/踏步高度）。同层用 0.12m 网格 A*（禁对角切角）+ `segmentClear` 视线拉直；目标落在障碍内时自动吸附最近可达格并尽量贴到精确目标的安全点。
  - 跨层（地面↔半层）先寻路到楼梯底接驳点 `(0.025, 1.86)`（或半层顶平台 `(0.025, -2.6)`），再**依次串联全部楼梯踏面中心路点**（`y=k*0.17` 单调变化），最后接半层 A*，绝不会斜飞或穿楼梯扶手。
  - `doorsOpen:false` 时室内到露台返回 `[]`；若要在关门状态单独测露台内部连通，传 `startZone:'terrace'` 且起点位于露台。

## 3. 桌宠状态机与每帧驱动（`pet-fsm.ts`）

6 参数键名与方向：`mood`（心情，越高越愉悦）、`energy`（精力，越高越清醒）、`thirst`（**口渴度，越高越渴**）、`focus`（专注）、`curiosity`（好奇）、`affinity`（好感）。初始值 `{mood:62, energy:88, thirst:22, focus:55, curiosity:52, affinity:15}`。状态对象上 `state.needs[key]` 与 `state[key]` 同步镜像，全部恒在 `[0,100]`。

### 32 状态与剪辑映射

`PET_STATES` 每项含 `id, nameZh, priority, clip, subclip?, overlayClip?, fallback, durationMin, durationMax, lock（归一化相位 [a,b]）, lockHard, exitTo, autonomous, facs, anchorKey?, props, soundEvent, loop, lines`。

- `clip` 严格属于 24 个 GLB 剪辑名；`fallback` 全部在 14 个 P0 剪辑内。`CLIP_FOR_STATE[id]` 返回 `{ clip, subclip?, overlayClip?, fallback }`，另有纯字符串映射 `GLB_CLIP_FOR_STATE[id]`。
- `Sit`、`BlanketCocoon` 使用 `clip:'Sit_Base', subclip:'Sit_Idle'`；`SleepInBed` 使用 `clip:'Sleep_Bed', subclip:'Sleep_Loop'`。子片段秒区间见 `SUBCLIP_WINDOWS`（`Sit_Down 0–1.2`、`Sit_Idle 1.2–4.8`、`Stand_Up 4.8–6.0`、`Sleep_Enter 0–2.5`、`Sleep_Loop 2.5–12.0`），引擎用 `AnimationUtils.subclip(fullClip, name, Math.round(startSec*fps), Math.round(endSec*fps), THREE.LoopRepeat)` 切片。
- `StargazeWish` 在相位 `0.32–0.68` 自动把 `action.overlayClip` 设为 `'Wish_Gesture'`，`action.facs` 同步切到闭眼许愿配方（AU43=1）。

### 每帧驱动示例（可直接照抄）

```ts
import {
  createPetState, createRng, tickPet, triggerPetEvent, handlePetMessage,
  adaptFacsToMorphTargets, applyFacsToMesh, blinkCurveAt, meshHasChinRaise,
  PET_ANCHORS,
} from './domain/index.ts';

let petState = createPetState(2026);
const rng = createRng(2026);
let lastEpoch = petState.epoch;

function frame(dtSec: number, nowMs: number, sceneId: SceneId) {
  const result = tickPet(petState, dtSec, { scene: sceneId, nowMs, rng, atAnchor: checkAtAnchor(), doorsOpen: doorsOpen });
  petState = result.state;

  // action 是“当前状态快照”；soundEvent 与 monologue 只在本拍有新事件时非空，避免每帧重播音效或刷屏气泡。
  if (result.changed) {
    playAnimation(petState.stateId, result.action); // 内部按 result.action.loop / subclip / crossfadeSec 做 crossFadeTo
    if (result.action.soundEvent) audio.playTrigger(result.action.soundEvent);
  } else if (result.action.timeScale && result.action.timeScale !== 1) {
    setCurrentActionTimeScale(result.action.timeScale); // 吞咽硬锁被 95 指令触发加速吞出
  }

  // 位移：WalkToTarget 时沿 findPath 或朝 moveTarget 平滑移动；裙摆反馈的 moveTarget 是 0.26m 安全后撤点。
  if (petState.stateId === 'WalkToTarget' && result.action.moveTarget) {
    moveCharacterToward(result.action.moveTarget, 0.85, dtSec); // 到点后由引擎按 distance<0.2 处理或传 atAnchor
  }

  // 心理独白气泡：只有新文本才触发打字机；展示前可用 bubbleUntil 控制 4–6 秒生命周期。
  if (result.action.monologue) showBubble(petState.monologue, petState.monologueChannel, petState.monologueUntil - nowMs);

  // 面部：action.facs 是 AU 权重域（含 Blush / PupilDilate），先与自然眨眼叠加，再写网格与材质 uniform。
  const blink = petState.stateId === 'SleepInBed' ? 0 : blinkCurveAt(nowMs / 1000, 7);
  const adapted = adaptFacsToMorphTargets(result.action.facs, blink, meshHasChinRaise);
  smoothDampCurrentMorph(adapted.morph); // 引擎侧做 0.35s（突发 0.15s）阻尼平滑后写入
  applyFacsToMesh(faceMeshes, smoothedMorph, faceUniformBridge);
  faceMaterial.uniforms.uBlush.value = adapted.uniforms.uBlush;
  faceMaterial.uniforms.uPupilScale.value = adapted.uniforms.uPupilScale;
}
```

`epoch` 防幽灵回调：每次状态实际切换 `state.epoch` 递增 1。若引擎为延迟道具交接或收尾动画设置定时器，请闭包捕获 `myEpoch`，回调第一行判断 `myEpoch === petState.epoch` 再执行。

### 点击与外部事件

- 射线命中身体代理体后调用 `triggerPetEvent(petState, { type:'tap', part, point:[wx,wy,wz] }, nowMs, rng)`，`part` 支持 `head, hair, face, hand, skirt, body, foot, blank`（另扩展 `back, shoulder`）。
  - 摸头：`HeadPatReact` + `SHY_SMILE` AU12/6/7 与腮红 + 好感增长；650ms 部位节流。
  - 戳脸：`ClickReact` 带嘟嘴/苹果肌/强腮红混合权重。
  - 裙摆：`ClickReact` 但 `action.clip = 'React_Tsundere'`（配 `TSUNDERE` 表情），`action.moveTarget` 给出 0.26m 后撤点（已用 `isWalkable` 检查安全，被家具挡住则原地护裙不退）；10 秒内第 3 次且亲密度足够会切 `HidePeek`。
  - 点空白 `point`：可行走则 `WalkToTarget` 并以 `action.moveTarget` 为目标（移动时长按距离 0.85m/s 估算）；不可行走则原地 `LookAround` 或高处 `TiptoeLook`，绝不撞墙。3 秒内连点 5 次触发防晕吐槽与 1.5s 停顿。
- 点地行走建议同时用 `findPath({x:当前x, z:当前z}, {x:点击x, z:点击z})` 生成完整避障折线驱动角色移动（FSM 负责播步态、给终点与时长）。

### 消息总线 `handlePetMessage(petState, msg, ctx?)`

返回 `{ ok, reason?, state, action?, changed?, emitEvents }`（不修改入参）：

| `msg` | `data` 字段 | 说明 |
| --- | --- | --- |
| `21000` / `21001` | `listenerId` | 注册/注销确认（返回 `ok:true`，不抛错） |
| `21100` | `text, choices?, duration?` | 显示中文气泡（自动剥离拉丁字母）；`duration:-1` 常驻 |
| `21200` | `targetType:'state'\|'chain', id`（也兼容 `stateId`/`chainId`）与 `priority`（默认 95） | 触发状态或宏链；未知目标返回 `ok:false, reason:'unknown_target', fallback:'IdleBreath'`，并平滑切回 `IdleBreath` |
| `21300` / `21301` / `21302` | `facsCode` | 设置表情覆盖（取 `FACS_PRESETS` 的 key，共 28 个，其中规范 20 个循环代号在 `FACS_CODE_ORDER`）/ 下一个表情 / 清除覆盖 |
| `21400` | `scene`（支持 12 键与规范 03 旧键名）、`bypassWeatherChain?` | 切场景并触发优先级 70 天气反应链；`bypassWeatherChain:true` 只改环境上下文不强拉动作 |

`emitEvents` 中的对象可直接作为 `21002` 角色事件通知分发（含 `type:'state_enter'|'tap'|'touch'|'weather_react'|'bubble'|...` 字段），引擎也可只用自己的监听分发逻辑。

## 4. FACS 路由细节（`facs.ts`）

- `adaptFacsToMorphTargets(auWeights, blinkCurve = 0, hasChinRaise = true)` 返回 `{ morph, uniforms }`：`morph` **19 键齐全**且每个值截断在 `[0,1]`；`eyeBlinkLeft/Right = max(AU43, blinkCurve)`（熟睡/许愿不被自然眨眼撑开）；`AU12` 左右各 `w`（额外支持 `AU12_L`/`AU12_R` 单侧差分，用于神秘歪嘴笑）；`AU17` 无 `chinRaise` 时自动按 `lipPress += 0.5w`、`mouthPucker += 0.4w` 近似；`uPupilScale = 1 + 0.35*PupilDilate`（静息严格为 1）。
- `applyFacsToMesh(meshes, morphWeights, uniformsTarget?)`：本函数**写精确目标值**。先把所有键按 `morphTargetDictionary` 转成下标写入 `Map<index, weight>`（同一 index 多个别名取 max 而非相加），每个 index 只写一次；未提及的下标保持原值，平滑淡出由引擎的阻尼层统一处理（阻尼后再调用本函数）。`uniformsTarget` 若传入 `{ blush?, pupilScale? }` 对象会被同步写入对应数值。
- `blinkCurveAt(timeSec, seedOffset)`：解析式可求（无定时器），64 次伪随机瞬目一组循环（间隔 2.8–5.5s），闭合 90ms、停留 35ms、睁开 160ms 平滑三段曲线。注意若你每帧先用 `adaptFacsToMorphTargets` 得到精确 morph 再自己做阻尼，请确认眨眼不要二次低通过度导致眯眼漏帧（建议眨眼通道直接 `max` 直写，非眨眼键阻尼）。

## 5. 作品集解锁与特效绑定（`portfolio-map.ts`）

- 23 项全部 `hiddenByDefault:true`，`createUnlockState()` 返回 23 键全 `false`。家具外框/画框容器默认可见，**内容/画芯/徽章**的显隐与材质揭示由引擎根据 `unlockState[id]` 控制。
- 射线点击 GLB 节点时，收集 `[hitNode.name, ...ancestors.map(n=>n.name)]` 调 `getEntryByContainer(names, unlockState)`：若同容器绑多项则优先返回下一个未解锁项（当前 23 项各自绑定不同 `containerNode`，也兼容 GLB 子网格如 `product_podium_glass`）。
- 唤醒流程建议：
  1. 若 `entry.openContainerFirst`（如 `honor-06` 的 `'wardrobe'`）非空，先播放容器开门动画（如衣柜门转 65°），再执行揭示特效。
  2. 调 `unlockEntry(unlockState, entry.id, currentSceneId)` 得到不可变 `nextState`（先保存回你的状态仓库）与本次特效参数：`effectType`（16 种内部枚举之一）、`effectNameZh`（纯中文名）、`accentHex`、`intensity`（命中 `entry.bonusScene` 为 `1.6`，否则 `1.0`）、`sfxTrigger`、`anchorPos`。重复解锁返回 `alreadyUnlocked:true`，可改为打开已解锁面板或轻量复播（由产品决定，本函数保持幂等安全）。
  3. 播放 `audio.playTrigger(res.sfxTrigger)`；在 `entry.anchorPos` 生成对应 `effectType` 的三维揭示物与粒子特效；若 `entry.previewImage` 非空，UI 层用 `withBase(entry.previewImage)` 拼接 `<img>` 封面；`entry.artTextureIndex`（1–8）供归档映射到揭示贴图 `art-0X`。
  4. 全息面板文案直接用 `entry.titleZh / metaZh / summaryZh / bonusDescZh / effectNameZh`（全纯中文）。按钮「翻阅完整档案」跳转链接：`withBase` 拼接 `entry.targetUrl`（作品 `/work/${slug}/`，荣誉 `/about/#${id}`，归档 `/archive/#${id}`；`targetUrl` 是代码路由属性，不要直接当作可见文字渲染）。
- 普通家具未绑定作品条目时，点击后调 `regionEffectForNode(命中节点或祖先名数组)` 获得 14 种地域差异化反馈（`regionId, labelZh, effectType, effectNameZh, descZh, accentHex, sfxTrigger`）。

## 6. Web Audio 运行时（`src/world/audio.ts`）

```ts
import { createAudioEngine } from './audio.ts';
const audio = createAudioEngine({ baseUrl: import.meta.env.BASE_URL }); // 例如 '/yanxu-portfolio/' 或 '/'

// 懒加载清单（只 fetch 一次并缓存）；失败返回 false，绝不抛错。
const ok = await audio.ready();

// 必须在首次真实用户手势（pointerdown / click / keydown）里调用：
await audio.unlock(); // 内部在第一个 await 前同步创建并 resume AudioContext；预解码全部音效；未静音时自动起当前场景环境声

audio.setScene(currentSceneId);       // 切场景环境声：1.8s 交叉淡化，旧源淡出后 stop，新源 loop=true 淡入；静音时只记目标场景不发声
audio.playTrigger('page-turn', { volume: 0.8, rate: 1.05 }); // 音效触发键来自 manifest.triggers；同键冷却 70ms（脚步 240ms），单素材 maxVoices 与全局 8 路上限限流
audio.setMuted(true);                 // 持久化 localStorage 'prism:world:muted' = '1'/'0'，平滑拉低主增益并停环境声
audio.toggleMuted();
audio.setVolume(0.7);                 // 0–1 主音量
audio.dispose();                      // 离开 3D 页面时调用：移除 visibilitychange 监听、停源断节点、关闭 AudioContext；dispose 后再调任何方法均安全
```

重要实现细节：
- manifest URL 为 `${规范化baseUrl}world/audio/audio-manifest.json`；音频 URL 一律使用清单项的 `file` 拼 `${base}world/audio/${item.file}`，**绝不使用清单里写死的 `/world/audio/...` 绝对路径**，因此 GitHub Pages 子路径部署不会 404。
- 解码缓存为 `Map<string, Promise<AudioBuffer|null>>`，并发请求同一文件只 fetch 一次，所有失败均 `.catch` 为 `null` 并清除失败 Promise 允许重试，绝无 unhandled rejection。
- `playTrigger` 在未解锁、已静音、已销毁或无 `AudioContext` 环境时直接安全返回，不抛异常、不打 `console.error`（也不依赖任何打印）。
