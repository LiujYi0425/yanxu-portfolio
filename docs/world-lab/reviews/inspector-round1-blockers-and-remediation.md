# 子代理第一轮独立审查记录与主线返工对照报告

> 审查方式：真实调用 `Agent` 工具并行派发 4 个只读子代理检查员（端点在本轮实测已恢复，均成功返回完整报告；未伪造任何子代理输出）。
> 全程要求只读、禁止写 `.workbuddy` / `.codebuddy`。4 个检查员在第一轮**全部给出 FAIL**，如实暴露了大量主线自动化指标未能覆盖的真问题。

## 1. 子代理端点状态记录

- 审查前先发送 1 个极小只读探针（`Explore`，`max_turns=2`）探测端点连通性，真实返回 `package.json` 版本 `4.0.0`。
- 随后并行启动 4 个 `general-purpose` 检查员，4 个全部正常完成并返回独立审查报告（Agent ID 见各归档说明）。
- 第二轮复审对三位技术检查员使用 `resume` 携带原上下文复验各自阻断项，审美检查员为避免旧上下文图像预算耗尽使用全新上下文 + 预压缩 JPEG 审图。

## 2. 第一轮四份报告判定汇总

| 检查员角色 | 第一轮结论 | 核心阻断理由 |
|---|---|---|
| 审美总监 `aesthetic-director`（ID `agent-424caad5-…`） | FAIL（4.5/10） | 特写被半透明带横切、白雾/帘幕盖屏、裙/笔/杯视觉不符、发饰白三角与撕裂面、流泪痣不明显、部分场景角色出画等 |
| FACS/运动绑定工程师 `facs-engineer`（ID `agent-fca1b544-…`） | FAIL | **B1：`prop_pen` 原点在笔杆中点而非锥尖，代码/校准/E2E 三方都把原点当笔尖锁到纸面，导致真实锥尖低于纸面约 5.5cm、穿透桌面（0.740m）约 4.5cm** |
| 合规与资产审计员 `compliance-auditor`（ID `agent-f91927ba-…`） | FAIL | ① `check-dist.mjs` 改写时放宽了旧 JS/CSS 预算、删了部分字面断言（违反只增不删纪律）；② 8 项归档只有 4 个画框（后 4 项绑在窗帘/地毯/座椅/盆栽且 `revealFrameArt` 用 `Math.min(4,…)` 复用 `art_01..04`） |
| 交互体验与交付验收官 `interaction/delivery`（ID `agent-975285dd-…`） | FAIL | ① 全局 `keydown` 未排除按钮/链接，焦点在 `<button>` 上按 Space 被 `preventDefault` 劫持、Enter 串扰世界互动（WCAG 2.1.1）；② 所有改动未提交、分支为 `作品重构` 不触发 Pages |

## 3. 主线逐条根因定位与真实返工记录

### 3.1 已确认为真实缺陷并彻底修复（全部经第二轮复审核实 PASS）

1. **钢笔锥尖穿桌（FACS 阻断 B1）**
   - 实测 GLB `prop_pen` 组缩放为 `0.0705`，网格局部 `Y ∈ [-1, 1]`，锥尖在局部 `-Y` 端，对应世界尺度偏移 **`(0, -0.0705, 0)`**（原点在笔杆中点）。
   - 重写 `calibrate-heroine-props.mjs` 笔校准：以 `TIP_LOCAL=(0,-0.0705,0)`、`GRIP_LOCAL=(0,0.018,0)`（笔尖上方 8.85cm 的自然握持位），闭式令 `g = -(qE * GRIP_LOCAL)` 使握持点严格等于 `handSocketR`（`rmsGrip=0`），优化欧拉角保证笔杆自然倾角（约束最小倾角 ≥34°）且真锥尖高度方差最小；manifest 写入 `props.pen.tipOffset = [0,-0.0705,0]`。
   - `character.ts` `updateProps` 按 `tipOffset` 旋转得到当前真锥尖高度，做整笔垂直平移补偿到 `paperSurfaceY + 1.5mm`；`paperSurfaceY` 改为读取 `paper_sheet` 实际包围盒顶面（约 `0.7522`）而非旧锚点 `0.745`。
   - E2E 同步改为测量真实几何锥尖并检查纸面 XZ 范围、纸面高度余量和笔杆倾角中位数。最终实测真锥尖中位数 `[3.8074, 0.7537, -2.9644]`，距纸面顶精确 `+1.50mm`、高于桌面 13.7mm、XZ 四面余量充足，倾角中位数 `31.13°`。

2. **校验器只增不删与 8 画框封印（合规 2 项阻断）**
   - `check-dist.mjs` 恢复全部未改路由的旧 JS 预算（0 字节路由维持 0 预算、`/archive/` 6KB、联系页 90KB，另为 `/classic/` 双语新增 0 预算；仅用户批准改为 3D 首页的 `/`、`/zh/` 走 ≤340KB 世界预算），恢复联系页 `client=visible` 单岛、非联系页无 React、`robots` 旧 Sitemap 行精确断言与 `endsWith('/404/')` 断言；恢复每份 CSS `raw <115KB` 与 `gzip ≤22KB`。
   - 将 `world.css` 从 `index.css` 拆出仅由 `WorldLayout.astro` 引入，实现代码分包：共享样式 `102.4KB raw / 19.7KB gzip`（非世界页全部仅加载这 1 份），世界样式 `18.5KB raw / 5.0KB gzip`。
   - `engine.ts` 新增 `buildExtraArchiveFrames()` 构建北墙黄铜画廊外框 `frame_slot_05..08`（外框 `visible=true`、深色绒面背板）与独立画面网格 `art_05..08`（初始 `visible=false`），位置经射线验证不碰家具、不挡视线且在固定全景屏幕内。`portfolio-map.ts` 8 项归档一一映射 `frame_slot_01..08`，解除 `Math.min(4)` 钳制，`applyInitialHiddenVisuals`/`resetLocks`/`visibleArtFrames`/`INTERACTIVE_NAMES` 全部扩展至 8。

3. **键盘与声音开关（交付阻断与非阻断真 bug）**
   - `engine.ts` `keydown` 开头对 `button/a/select/input/textarea/[contenteditable]` 及 `[role="button"]` 直接返回；`ui.ts` 方向圆盘仅对 Enter/Space 停止冒泡。
   - `toggleSound` 首次未解锁点击「开启声音」目标 `muted=false`（用 `setMuted`），并加 `soundToggleBusy` 防止弱网下异步连点竞态。
   - 补充 CI `Verify unit tests and static dist budgets`（`npm run test && npm run test:dist` 带 `BASE_PATH`、`SITE_URL`），位于上传产物步骤之前。

4. **FACS 审查附带非阻断项中可安全修复者**
   - `getNormalizedTime()` 对 `paused`（`LoopOnce` 播完）返回 `time/dur`（≈1），消除末段 `nt` 跳回 0 引起的点心尺寸/杯子窗口跳变。
   - `flexSignOf` 探测后恢复 `bone.quaternion` 原四元数，消除试转残留。
   - E2E 额外发现并修复 `cursor.ts` 波纹 `ctx.arc` 负半径间歇异常：同帧 `pointerdown` 的 `performance.now()` 比 RAF vsync 时间戳晚约 190ms，使 `age` 为负、半径算成 `-8.59`；现已将 `age` 钳制 `>=0`。

5. **角色几何与发饰的深层真实缺陷（主线结合子代理证据深挖出的根因）**
   - **头顶/鬓边白色碎片与部分白团/白带根源**：`hr_body.py` `pearl_chain` 碰撞外推循环第 1703 行把外推方向误写为 `-radial`（向头内推），迭代 16 次把约 8 颗珍珠与对应银珠甩到了 **`x=377m, z=202m`** 的极远坐标；未压缩 `heroine_raw.glb` 已含这 528+176 个离群顶点。后处理量化因包围盒被撑到 377m 宽，把其余正常珍珠**全部量化压碎成一簇小白点**，而极端三角面跨越大尺度空间造成白色碎片/遮挡。已改为无迭代的闭式射线外表面定位（`loc + radial*(r_b+0.0026)`，向外正方向）并加 `HAIR_ACC_OUTLIER_GATE` 硬断言（发饰所有顶点距头轴 <0.35m）。修复后实测三件发饰蒙皮后包围盒均在半径 11–14cm 内。
   - **飘带横飞长条**：`Outfit_ribbonMist` 权重函数 `rwf` 对 `best_i < 8` 直接 `break` 落入 `ribbon_X04`（脚踝末端骨）兜底，使腰部顶点绑到脚踝骨拉出长条。已改为按曲线参数单调平滑分布到 `ribbon_01..04` 四骨。
   - **颈皮插嘴/下巴空隙**：早期颈顶过高且 `neck/head` 权重错位；多次实验排除错误 `find_nearest` 法线点积（口腔内壁法线歧义）后，最终按实测下颌底截面设计「上颈腱」剖面（`z_top=1.471` 插入下巴底 `1.4627` 上方约 8mm，截面 `rx≈0.011`），横截面区间包含余量实测 **≥9.13mm**（172 个顶点全部四向深入颅底截面内部、零顶点拉扯变形），`neck→head` 在 `1.430→1.462` 平滑过渡。多姿态唇颊面射线检测 `BodySkin` 穿出均为 **0**。

6. **像素级人设实证（替代主观猜图）**
   - 在最终 Edge 截图 PNG 上用 `sharp` 直接读取像素色值断言：
     - 画面左冰蓝瞳平均 RGB **`[113, 147, 168]`**、左半屏聚集；
     - 画面右紫罗兰瞳平均 RGB **`[149, 120, 168]`**、右半屏聚集；
     - 唇区粉色像素 **1033 个**（嘴唇完整可见）；
     - 自身左眼下方泪痣位置暗点最低亮度 **`45`**（周围皮肤亮度约 `180`），shader 按贴图唯一泪痣暗斑 UV `(0.77808, 0.51001)` 精确叠加显色。

### 3.2 经核查属于测试方法误差或非缺陷、已澄清的项目

- **`prop_cup` 杯沿距离曾测得 9.36cm**：GLB `prop_cup` 组缩放为 `0.05318`、原点位于杯身中点（真实杯沿在组上方世界等效 `+0.048m`）。`localToWorld((0,0.095,0))` 多乘了 `0.053` 缩放。改用纯四元数 24 点杯沿圈（`0.048` 高度）后实测杯沿距嘴 **0.48cm** 贴合。
- **浏览器部分「下半脸零射线命中/白雾」结果**：部分来自测试脚本把 `camera.project()` 的 NDC `y` 又取了一次负号（`y: -proj.y` 翻转屏幕）传给 `setFromCamera`，或没刷新 `SkinnedMesh.boundingSphere` 缓存。最终以不依赖包围球的 Möller–Trumbore 精确求交与 PNG 像素色值作为权威判据，确认嘴唇与下巴完整渲染、唇颊无颈皮遮挡。
- **楼梯黑色三角块**：放大核验为规则的金属楼梯三角斜撑建筑构件，非渲染破面。
- **`/classic/` 与联系页的 `[YOUR NAME]` 方括号模板文案**：受不可修改的 `scripts/validate-content.mjs`（输出 `placeholders allowed (template)`）与既有内容单测契约明确约束；3D 秘境自身的 23 项占位标题均按用户要求诚实标注「占位」。遵循用户约束不修改受保护内容文件，保留该模板契约并向用户说明。
