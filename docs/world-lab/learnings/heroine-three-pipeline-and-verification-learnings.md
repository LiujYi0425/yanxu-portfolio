# 持续学习资料库：3D 女主、压缩管线、Three 运行时与闭环验收经验

> 本文记录「PRISM · 拾光棱室」3D 世界女主建模/动作/压缩/Three 运行与多检查员闭环审查沉淀的可复用经验，供后续角色迭代与 3D 项目直接参考。

## 1. Blender 建模与蒙皮权重

1. **碰撞外推/排斥迭代最容易写出正负号发散循环**：`pearl_chain` 把「向外推」写成 `-radial`（向头内推），迭代后直接把几颗珍珠推到 `x=377m`。凡是排斥迭代必须验证「每步后距离误差单调不增」，更推荐**单次闭式射线定位**（外圈向轴心射线取首个表面点 `loc` 后按 `loc + outward*(r+margin)` 落点），并在导出前加**包围盒紧致性硬断言**（如发饰点距头轴 `<0.35m`），让发散在 Blender 阶段直接失败而不是进入压缩后处理。
2. **孤立离群顶点对 `KHR_mesh_quantization` 是毁灭性的**：一个 `377m` 离群点会把整组 8cm 宽的正常发饰全部量化压缩到 `-0.999` 一个像素级点团里（正常珍珠压成一团白块、远端点仍被三角形绘制）。压缩前务必先用 `NodeIO` 检查 `POSITION` 原始浮点极值。
3. **清理重叠绝不能用「部分三角形簇平移」**：按 3.5cm 簇平移珍珠表面三角会撕裂相邻珍珠球，拉出大面片；确需调整时以完整刚性小部件为单位处理，或不改动几何只记录重叠信息。
4. **飘带/链条权重函数禁用会落入「末端骨兜底」的 `break` 逻辑**：`best_i < 8` 时 `break` 直接返回末端 `04` 骨权重，会把腰部顶点绑到脚踝。对链条权重统一使用参数 `p = (idx/(N-1))*(K-1)` 分桶线性/`smoothstep` 分配的单调分区函数。
5. **颈部蒙皮与颅底连接的正确解剖结构**：
   - 脖子不能插进嘴唇（`z≈1.49`），也不该在下巴底（`1.4627`）下方留 1cm 空气缝（40° 俯视角会看到下巴底与脖子前壁之间的空隙）；
   - 最佳结构是**上颈腱插入下颌底面截面内约 8mm**，且按**实测下颌底截面区间**（`x` 半宽 `±0.017` 等）给极细上颈腱半径（`rx≈0.011`），保证四向截面余量 `>8mm`；
   - 包含校验不要用 `BVH.find_nearest` 法线点积（口腔内壁法线朝向空腔会导致误判），用**同高度薄层横截面区间包含**或无偏的三射线奇偶法则；
   - `head` 权重只在上颈腱顶端短区间过渡，力臂小、平滑自然。

## 2. 道具几何与 Three 坐标/缩放陷阱

1. **道具「原点在哪、轴是哪根」必须实测网格顶点，不能凭命名注释**：`prop_pen` 注释写「origin = pen tip」，实测组缩放 `0.0705`、局部 `Y∈[-1,1]`、锥尖在 **`-Y` 端**，即世界尺度局部偏移 `tipOffset = (0, -0.0705, 0)`。结果代码、校准脚本、E2E 三方一致地把中点当笔尖，形成三方共同盲区、锥尖穿桌 4.5cm。**校准、运行时补偿、测试测量必须共享同一个实测几何偏移常量并交叉独立验证。**
2. **道具组节点可能带非 1 缩放与局部原点在几何中点**：`prop_cup` 组缩放 `0.05318`、原点为杯身中点（真实杯沿在世界等效局部 `+0.048m` 处）。用 `obj.localToWorld(v)` 会自动乘组缩放（把 `9.5cm` 缩成 `5mm`）；与校准公式 `cupPos + local.applyQuaternion(cupQuat)` 保持一致才不会产生尺度错觉。道具原位高度也按真实底面半高 + 桌面射线求交贴合。
3. **纸张等基准面优先用实际网格 `Box3` 而不是旧锚点数字**：`paper_sheet` 真实顶面 `0.7522` 与旧锚点 `0.745` 相差 7mm，直接决定笔尖是否悬空或入纸。
4. **骨骼插槽（`handSocketR`）与骨骼名查找**：`THREE.Group` 挂点不是 `Bone`，但只要在模型树上按名称搜索即可找到；导出给父骨子节点时 Three 中四元数局部系与 Blender `pose_bone` 局部系要确认一致（闭式偏移校准可吸收固定局部系旋转）。

## 3. Three 形态键、蒙皮射线与动画细节

1. **单 glTF Mesh 多材质 primitive 在 Three 拆成多个 `Mesh`**：`Head` 含 5 个材质 primitive → Three 有 **5 个 `SkinnedMesh`**，每个都有 19 键 `morphTargetDictionary`。必须每帧先全部预清零 → `mixer.update` → 在第一个网格上算共享 `wOut` → 广播写入全部 5 个网格各自的 `dict` 下标（E2E `maxMorphDiff = 0` 验证）。形变烘焙表情轨道（如 `Eat_Snack` 的 `jawOpen`）会与 `expr.target` 经平滑融合，保留自然咀嚼。
2. **`SkinnedMesh.boundingSphere` / `boundingBox` 缓存在姿态变化后不会自动更新**（`SkinnedMesh.raycast` 只在使用 `this.boundingSphere === null` 时计算一次）；做精确射线诊断前必须对每个蒙皮网格重新调用 `computeBoundingSphere()` / `computeBoundingBox()`（每个姿态算一次即可，不要每条射线重算）。
3. **NDC 与 CSS 屏幕坐标千万别双重取负**：`vector.project(camera)` 返回的 `x/y` 已经是 NDC（`+1` 在上方），直接传给 `raycaster.setFromCamera`；若由 CSS 像素 `py` 换算才是 `-(py/h*2-1)`。把 `-proj.y` 传给 `setFromCamera` 会把射线打到镜像位置，导致一连串「假穿模/假丢失」误判。
4. **`LoopOnce` 播完 `action.time` 等于 `duration` 且 `paused=true`**：归一化时间若写 `(time % dur)/dur` 会瞬间回跳 `0`，重触发道具拾取窗口。应判断 `paused` 时返回 `Math.min(1, time/dur)`。
5. **RAM 探针验证优先于单帧肉眼猜**：关节屈曲用 `180° - interiorAngle`，5 网格权重差用 `morphTargetInfluences` 逐元素最大差；角色人设特征（异色瞳左右、泪痣、唇）可直接在截图 PNG 上用 `sharp` 做色值/暗斑计数断言，既快又不受图片压缩和主观缩略图误导。

## 4. 光照、泛光与粒子尺度

1. **`UnrealBloomPass` 大面积奶白雾多来自宽半径 mip 对高亮源（天空/灯具）的广域叠加**，经 AgX 映射后整屏抬灰。将 `strength/radius/threshold` 从 `(0.34, 0.62, 0.84)` 收到 `(0.12, 0.25, 1.15)` 后白雾立即消失，灯罩仍有柔光。
2. **`scene.environmentIntensity` 与 `HemisphereLight` 不被房间墙遮挡**：夜晚若保持白天环境补光强度且顶灯亮度高，夜景会像白天。应按场景给环境强度（夜晚 `0.085`、白天 `0.3`）、半球补光缩放与顶灯缩放分别设目标并平滑插值，让台灯与壁炉形成冷暖光池。
3. **加色混合（Additive）粒子的点尺寸随 `1/距离` 线性增长会在近景叠成雾**：远景 7px 的小光点拉到 2.5m 特写变成 30px 光球叠几十层就成白雾。使用亚线性衰减 `pow(z, 0.5)` 并把 `gl_PointSize` 上限封在 `13px`、整体透明度乘系数可兼顾远观可见与近景清透。
4. **在严格不可旋转第三人称机位下，视觉特征必须落在「相机真实可见且无遮挡的空间带」里**：先用相机投影和场景射线规划出屏幕可见开放区与视线畅通的三维体积（本项目中流星雨/极光/雨丝改放在挑空层可见光轨与帘幕体积中，而非挂在 30m 外被墙体和屋脊挡住的天边）。
5. **半透明帘幕/极光板不能直接生成在角色中心身上**（会把角色从头罩到脚），应作为背景放在侧上方开阔空气里；标题渐变字必须显式写 `-webkit-background-clip: text; background-clip: text`，否则 `background-size` 色条会作为背景横杠刷在字腰上。

## 5. 工程构建、浏览器安全与 CI 验收纪律

1. **Windows Git Bash MSYS 路径转换陷阱**：本地设置 `BASE_PATH=/yanxu-portfolio/` 会被自动改写成 `D:/OpenClaw/Git/yanxu-portfolio/`。所有本地模拟 CI 的命令必须加 **`MSYS_NO_PATHCONV=1`**（脚本内断言也要同步检查 `BASE` 符合预期）。
2. **Canvas 2D `arc` 负半径经典竞态**：`requestAnimationFrame` 时间戳可能早于同帧事件回调里的 `performance.now()`，导致 `age < 0` 与负半径异常；所有由时间差算的进度/半径都要 `Math.max(0, ...)` 钳制下界。
3. **Web Audio 解锁与静音开关分离**：`audio.unlock()` 成功后默认可能已在播放，不能解锁完再无条件 `toggleMuted()`；应记录点击前状态并显式 `setMuted(target)`，加异步 busy 锁防双击竞态。
4. **键盘全局快捷键必须避让可交互 DOM 控件**：`e.target` 为 `button/a/input/select/[role=button]/[contenteditable]` 时不拦截 Space/Enter（否则破坏 WCAG 键盘可操作性并造成一次按键双重触发）。
5. **Blender 无头构建纪律**：
   - Blender 的 Python 抛异常退出码仍可能是 0，必须以日志完成标记（`BUILD_EXPORT_STAGE_DONE`）门控后续后处理步骤；
   - `TEMP/TMP` 指向 `D:/PRISM-World-Lab/.cache/tmp`，`PYTHONDONTWRITEBYTECODE=1` 防写仓库 `__pycache__`（`.gitignore` 仍应忽略 `__pycache__/` 与 `*.pyc`）；
   - 多行替换补丁一律用 `Write` 写独立 `.mjs`/`.py` 原子补丁文件并断言每条替换出现次数（注意 CRLF 归一化），绝不用 Bash 双引号内嵌反引号模板字符串。
6. **E2E 隔离与电脑零影响**：只用 Edge（`executablePath` 指向 `msedge.exe` 且 UA 断言含 `Edg/`）；`launchPersistentContext` 使用 `D:/PRISM-World-Lab/.cache/` 下的**一次性临时用户目录**并在 `finally` 中 `context.close()` + 删除该目录；内置静态服务器监听 `127.0.0.1` 随机端口 `0` 并在 `finally` 关闭，绝不占用固定端口或触碰用户真实浏览器配置；不通过 Bash 调 `powershell.exe`（安全策略拦截），需结束自己启动的残留探针进程时使用专用 PowerShell 工具按精确命令行特征匹配 PID 结束。
