# 检查员角色域覆盖与真实审查机制说明

> 角色库：`docs/world-lab/roles.json` 与 `docs/world-lab/roles/*.md` 共 **56 类去重角色卡**（满足 ≥30 角色体系要求）。

## 1. 审查执行机制（如实说明）

为兼顾真实独立性与审查深度，本轮终检阶段采用「**4 个真实子代理检查员（按角色域编组并携带对应角色卡职责）+ 确定性验证脚本管线 + 主线分角色复核**」的方式，而非启动 30 个独立子代理进程。**绝不把主线脚本检查伪称为子代理输出**。

- 第一轮：4 个真实子代理检查员全部给出 FAIL，暴露 B1 笔尖穿桌、画框只有 4 个、`check-dist` 预算放宽、Space 劫持等问题，详见 `inspector-round1-blockers-and-remediation.md`。
- 返工后第二轮：原 3 个技术检查员通过 `resume` 携带各自原始发现上下文复验，审美检查员以全新上下文对预压缩 JPEG 实拍图复验，**4 个全部给出 PASS**，详见 `inspector-round2-pass-*.md`。
- 本机确定性验证器贯穿始终提供不可妥协的数值门禁：`validate-content.mjs`（原文件零改动）、`validate-world.mjs`（288 → 498 断言只增）、`npm run test`（37/37）、`astro check`（0 error / 0 warning）、`eslint`（0 error）、`test:dist`（2279 断言，恢复旧严格预算）、`verify-room.mjs`（129 断言）、`verify-audio.mjs`（34 个 `.ogg` 全合规）、Edge 专用 E2E（100/100 含像素色值实证）。

## 2. 56 类角色域到审查责任的映射（≥30 角色覆盖核对）

| 序号 | 角色域（角色卡文件代表） | 本轮审查覆盖方式与关键验收点 |
|---|---|---|
| 1 | 总监理/总指挥 `director-general` / `planner` | 主线阶段门控、任务边界与授权写集核对，确认仅改作品集分支与 D 盘实验室缓存 |
| 2 | 审美总监 `aesthetic-director` | **真实子代理两轮审图**（第二轮 16 张 JPEG，PASS 7.5/10），逐项核对异色瞳/心形领/雾紫裙/天象差异 |
| 3 | Blender 建模师 `blender-modeler` | 主线 + FACS 子代理核查 GLB 节点/骨骼/41 骨、24 剪辑、紧致性硬门控与包围盒无离群 |
| 4 | 雕刻数字师 `sculpt-digital-artist` | 头部 FACS 软阈值稀疏化后 35,133 顶点与 19 形态键保持、FACS 射线硬闸全过 |
| 5 | 绑定工程师 `rigging-engineer` | `41` 骨骼 `matrix_local` 误差、挂点 `handSocketR/L` 与 `mouthSocket` 父子层级验证 |
| 6 | 动作动画师 `motion-animator` | 24 剪辑离线审计 + Three `AnimationMixer` 复核 + E2E 12 按钮实机触发与子片段命中 |
| 7 | FACS 工程师 `facs-engineer` | **真实子代理两轮专项审查**（首轮抓出笔中点 B1，第二轮 PASS）；19 形态键 5 网格 `maxDiff=0` |
| 8 | 角色美术 `character-artist` | 人设 IP 锚点核查：发色 `#CFC4EC`、肤色、中分长发、心形领星绣、珠光蝴蝶结 |
| 9 | PBR 材质师 `pbr-material-artist` | 材质审查：腮红限定 `Mat_FaceSkin` UV、丝袜半透明柔化、发丝粗糙度柔化、`Mat_BodiceStar` 雾紫调色 |
| 10 | 像素解剖师 `pixel-anatomist` | PNG 原图色值扫描（`sharp`）：异色瞳像素计数与 RGB、唇像素、泪痣暗点亮度 |
| 11 | 物理/次级运动工程师（`motion-fx-designer`） | 次级弹簧限幅、飘带单调权重修复、`LoopOnce` 末态 `nt` 不回跳、道具挂接不随骨 scale 拉伸 |
| 12 | 粒子流体工程师 `particle-fluid-engineer` | 水滴/液态/涟漪/绽放特效存在性、解锁差异化特效类型（`flame-spark`、`ink-wash` 等）与近景星屑尺寸上限 |
| 13 | 卧室建筑师 `bedroom-architect` | `verify-room.mjs` 129 断言全过、房间 5.48MiB、节点与三角面预算正常 |
| 14 | 交互设计师 `interaction-designer` | 12 动作按钮、12 场景按钮、5 镜位、范围圈、折叠面板、解锁/重置、揭示卡交互链审查 |
| 15 | 交互体验官 `interaction-experience` | **真实子代理两轮审查**（首轮抓 Space 劫持，第二轮 PASS），覆盖画布射线点击与拖拽区分 |
| 16 | 光标光弧工程师 `cursor-light-engineer` | 光弧光标画布与柔光边界挂载、触屏回退、`ctx.arc` 负半径竞态修复验证 |
| 17 | 音效设计师 `audio-designer` | `verify-audio.mjs` 全过（12 环境无缝循环 + 22 交互音效 = 34 个 `.ogg`），仅清单内音频请求 |
| 18 | 行为治理师 `behavior-governor` | 32 桌宠状态仿真单测（12 场景各仿真 10 分钟、到访 ≥24 状态、独白纯中文） |
| 19 | 叙事心理师 `narrative-psychologist` | 心理独白与部位反馈纯中文检查（12 场景与摸头/戳脸/碰裙摆实测非空且零拉丁） |
| 20 | 寻路设计师 `path-designer` | `findPath` 单测：地面与半层互达、家具零穿透、楼梯高度单调、推拉门开闭阻断验证 |
| 21 | 寻路预测/避障师 `path-predictor` | 碰撞半径与门自动开启回退、寻路失败不卡死兜底（`onArrive` 不悬空锁死）检查 |
| 22 | 作品集映射/域设计师（`code-designer`） | 23 项与真实 `works/recognition/archive` ID 对齐、占位诚实标「占位」、默认 `hiddenByDefault` |
| 23 | 合规审计员 `compliance-auditor` | **真实子代理两轮专项审查**（首轮抓 `check-dist` 与 8 画框，第二轮 PASS）；CI 脚本纯 JS 兼容 Node 22 |
| 24 | 质量守门员 `quality-gatekeeper` | 全套门禁链 `lint` + `astro check` + `test` + `build` + `test:dist` 全绿后才允许提交 |
| 25 | 评分员 `scorer` | 审美复审给出量化评分（首轮 4.5 FAIL → 复审 7.5 PASS）与分项打分 |
| 26 | 返工专员 `rework-specialist` | 主线对每项阻断的根因分析—修复—复验闭环（非表面掩盖：如把 E2E 测量基准也改成真锥尖） |
| 27 | 检查员统筹 `inspector` | 复审用 `resume` 携带首轮报告上下文，避免重复探索并精确验证原阻断是否真修 |
| 28 | 能力放大/资源集成 `capability-amplifier` / `resource-integrator` | 整合本机 Blender 5.2、`meshoptimizer`、`@gltf-transform`、`sharp`、Three addons 内嵌 `MeshoptDecoder`（零外部 wasm） |
| 29 | 热榜/素材对比师 `heat-comparator` / `art-collector` | 前期资料库 `sources-*.json`、`material-matrix-sketchfab.json`、`art-ledger.json` 8 幅画 SHA256 一致性校验 |
| 30 | 领域学习者 `domain-learner` / `learning-executor` | 经验沉淀至 `learnings/heroine-three-pipeline-and-verification-learnings.md` 持续资料库 |
| 31 | 提示词与生图学习者 `prompt-learner` / `prompt-designer` | 遵循豆包提示词规范与费用闸门：**本轮零生图、零豆包 API 调用、零付费扣费**（模型几何全部 Blender 本地代码生成） |
| 32 | 电脑操作员 `pc-operator` | 无头 Blender `TEMP` 在 D 盘、Edge 临时隔离配置自动清理、专用 PowerShell 精确 PID 清理自己的临时探针 |
| 33 | 交付官 `delivery-officer` | **真实子代理两轮交付审查**（第二轮 PASS 并给出提交路径核对清单），指导显式路径 `git add` |
| 34 | PMO/产品架构 `pmo-architect` / `product-manager` | 对照用户所有硬约束清单逐项核对交付证据（视角不可旋转、纯中文、无 BGM/人声、第 12 流星雨等） |
