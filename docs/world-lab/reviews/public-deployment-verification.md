# 上线验收报告：GitHub Actions、公网 Edge 实测与零影响说明

- 上线地址：`https://liujyi0425.github.io/yanxu-portfolio/`（GitHub 仓库 `LiujYi0425/yanxu-portfolio`，默认分支 `main`，GitHub Pages 使用 GitHub Actions 工作流部署）
- 开发分支：`作品重构`（已合入 `main` 并推送，两个分支均已同步推送至 `origin`）
- 首个上线合并提交：`6f6ea45`（`Merge branch '作品重构' into main: PRISM 拾光棱室 3D 世界`，功能提交 `12a8403`）

## 1. GitHub Actions 部署结果

- 工作流：`.github/workflows/deploy-pages.yml`（`Deploy to GitHub Pages`，监听 `main` 推送）。
- 首次 3D 上线运行 ID：`51611485633`（结论：**success**）。
  - `build` 任务（18s）：
    - `Build static site for the repository subpath`：成功（Ubuntu Node 22，`BASE_PATH=/yanxu-portfolio/`、`SITE_URL=https://liujyi0425.github.io`；内部执行 `validate-content.mjs`、`validate-world.mjs` 498 断言、`astro build`）。
    - **`Verify unit tests and static dist budgets`**（本轮新增 CI 门禁）：**成功**（CI 上实测 `npm run test` 37/37 与 `npm run test:dist` 2279 断言通过，证明构建校验脚本纯 JS、兼容 CI Node 22 且无 `.ts` / JSON attributes 导入）。
    - `upload-pages-artifact@v3`：成功。
  - `deploy` 任务（10s）：`actions/deploy-pages@v4` 成功。
  - 仅有 GitHub 官方关于 Action 内部 Node 20 过渡到 Node 24 的弃用提示注解（属官方 Action 元信息，不影响本次构建与运行）。

## 2. 本地与公网 Edge 实测（全程只用 Edge，不使用 Chromium）

### 本地隔离子路径实测（模拟生产 `BASE_PATH=/yanxu-portfolio/`）

- 脚本：`scripts/world-lab/e2e-world-edge.mjs`（`chromium.launchPersistentContext` 指定 `msedge.exe` 路径、UA 断言含 `Edg/159.0.0.0`、一次性隔离用户目录置于 `D:/PRISM-World-Lab/.cache/` 并自动清理）。
- 最终结果：**E2E SUMMARY: 100 passed, 0 failed**。
- 关键实测指标：
  - 女主压缩模型 `heroine.glb`（约 2.73 MiB，Meshopt + WebP）在浏览器经内嵌 `MeshoptDecoder` 正常解码（非降级替身），5 个面部形态键子网格同步 `maxDiff=0`。
  - 相机四元数在 5 镜位切换、滚轮、拖拽、方向键、12 场景切换与全部 12 动作期间与初始四元数差 **`0`（严格锁定不旋转）**。
  - 12 场景按钮全部切换成功，灯具/陈设矩阵与天象签名两两不同（12/12），转场动画确实激活；独白纯中文。
  - 默认 23 项全隐藏（`count=0`、`visibleArtifacts=0`），8 个画框外框可见且 8 幅独立画面隐藏（`frameOuterVisible=8, artHidden=8, visibleArtFrames=0`）；解锁触发差异化特效（如 `flame-spark`、`ink-wash`）与中文揭示卡（含诚实「占位」标题），第 5 画框 `art_05` 独立显影；重置封印后全部归位。
  - 12 个动作按钮全部命中目标剪辑/子片段；运行时膝屈曲范围在约 `4.3–95.1°`、肘屈曲约 `15.9–134.5°`（严格满足膝 `>2°` 且 `≤145°`、肘 `≥3°` 且 `≤150°`）。
  - 真实笔尖中位数 `[3.8074, 0.7537, -2.9644]`：距纸面顶 `0.7522` 高 **+1.50 mm**，X/Z 完全在纸面内，笔杆倾角中位数 `31.13°`；喝水杯沿与嘴部最短距离 **0.48 cm**（贴唇）。
  - 多姿态唇颊射线比较中 `BodySkin` 穿出计数均为 **0**；坐姿臀部落座且双脚未穿地，睡姿贴合床面。
  - 像素级人设实证（`sharp` 读最终近景 PNG）：画面左冰蓝瞳均值 `[113,147,168]`、画面右紫罗兰瞳均值 `[149,120,168]`、粉唇像素 `1033` 个、泪痣暗点亮度 `45`（皮肤约 180）。
  - 纯中文与文字光影：界面可见文本 `latinViolations=[]`、`textEffectViolations=0`（83–86 个文本元素全过）。
  - 键盘按钮 Space/Enter 原生触发不串扰、声音开关双向切换不反向静音、音频仅请求清单内 34 个环境/交互声（零 BGM/人声）。
  - 路由：`/zh/`、`/classic/`、`/zh/classic/`、作品列表/详情、关于荣誉页、`/contact/` React 岛（可真实输入邮箱）全过。
  - 零外部域名网络请求、零未捕获页面异常、零控制台错误、零 HTTP 4xx/5xx；无头 Edge rAF 实测 **72.6 FPS**（约 404 draw calls、约 70.8 万三角形）。

### 公网正式地址实测（真实 GitHub Pages CDN）

- 脚本：`scripts/world-lab/verify-public-edge.mjs`（`PUBLIC_URL` 默认正式地址，同样隔离临时 Edge 配置并在结束后删除）。
- CDN 生效检查第 1 次请求即返回含 `data-world-shell` 的 3D 首页。
- 公网结果：**PUBLIC EDGE SUMMARY: 17 passed, 0 failed**。
  - 模型从 `https://liujyi0425.github.io/yanxu-portfolio/world/models/` 子路径正确返回 200（`room.glb`、`heroine.glb`、两份 manifest），女主非 T-pose（`Idle_Breath`）正常运行。
  - 首页 `lang=zh-CN`、世界 `base=/yanxu-portfolio/`；公网 UI 审计 `latinViolations=[]`、`textEffectViolations=0`（84 个可见文本元素全部带光影）。
  - 默认 23 项隐藏、12 场景全切、相机 `maxΔq=0`、画框解锁显影、喝水动作均实测通过。
  - `/zh/`、`/classic/`、`/zh/classic/`、`/zh/work/`、`/zh/work/project-01/`、`/zh/about/` 公网子路径路由全部正常（`lang` 正确、`h1=1`、零 React 岛；经典页 `featured-row` 正常）。
  - 公网全程 `pageErrors=[]`、`consoleErrors=[]`、`badResponses=[]`。

## 3. 费用、生图与电脑零影响说明

1. **豆包与付费 API**：本轮**零豆包调用、零生图 API 调用、零付费扣费、零会员/订阅操作**。女主与服装全部由本地 Blender Python 参数化建模（无外部图像生成）；音频全部由本地 Python 合成；参考图素材均来自前期免费/公开参考收集与本地渲染截图学习。
2. **软件目录零修改（基线原有文件 100% 未变）**：
   - 对照 `D:/PRISM-World-Lab/.cache/baseline-snapshot.json` 逐项只读核验：`D:\Blender`（基线 4415 个文件）、`D:\sculta`（57 个）、`D:\SD`（2932 个）的**基线原有文件修改数 = 0、丢失数 = 0**（文件大小与 mtime 完全一致）。
   - 基线对比中发现**目录新增文件**（如实披露，未擅自清理）：`D:\Blender` 多出约 2766 个 Python 字节码 `.pyc` 缓存与 Blender 自带 site-packages 缓存文件；`D:\SD` 多出大量文件，主要分布在 `python/Lib`（含早期会话环境准备安装包及 `__pycache__`）、`.git` 引用/日志以及若干 `extensions`（ControlNet、prompt-all-in-one、supermerger、adetailer 等扩展目录）。按照用户「审计与清理须先只读清单确认、未经授权不得删除、基线偏差不自动修复」的规则，**主线未删除上述任何文件或目录**，完整留给用户决定。
3. **运行时资源隔离与无残留**：
   - 所有无头 Blender 均设置 `TEMP/TMP=D:/PRISM-World-Lab/.cache/tmp`；仓库内 `__pycache__` 已清理且 `.gitignore` 已加入忽略规则。
   - 所有 Edge 实测均用一次性隔离配置目录（位于 D 盘实验室 `.cache`），每次结束自动 `context.close()` 并删除临时配置；公网验证后复核确认**没有遗留的 `blender.exe` 进程，也没有属于本实验室配置的 `msedge.exe` 进程**。未关闭或干扰用户任何其他窗口。
4. **禁写区与受保护文件**：
   - 未写入 `.workbuddy/memory/**`，未改动 `.codebuddy`。
   - `scripts/validate-content.mjs`、`tests/unit/content.test.mjs`、`tests/unit/contrast.test.mjs`、`src/content/` 均 `git diff` 为空（零改动）。
   - `public/robots.txt` 因 `content.test.mjs:429` 硬编码包含断言保留旧 `example.com` Sitemap 行，同时追加了正式地址 Sitemap 行（兼容规范允许的双 Sitemap 声明），并在审查报告中如实说明这一兼容取舍。
