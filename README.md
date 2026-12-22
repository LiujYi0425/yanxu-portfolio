# PRISM v3 · 浅色磨砂纸感个人作品集模板

> **Light paper. Matte glass. Seven quiet colours.**  
> 以浅色/淡色为主、少量深墨色辅助的个人作品集模板：三套可切换浅色氛围（Oat Garden 燕麦花园 / Porcelain Sky 瓷白晴空 / Rice & Clay 宣纸陶土），每套 7 个粉彩强调色；全站磨砂玻璃 + 纸质颗粒纹理，无镜面高光与塑料渐变。作品、荣誉、能力、履历、资产与联系全部默认可见，并带「全景总览」抽屉。默认英文界面 + 固定少量中文点缀，同时保留完整中文切换。

![首屏：Oat Garden](docs/screenshots/hero.jpg)

<p>
  <img src="docs/screenshots/works.jpg" alt="作品卡：六种触感不同的粉彩效果" width="49%" />
  <img src="docs/screenshots/overview.jpg" alt="全景总览抽屉：35 项内容一屏直达" width="49%" />
</p>
<p>
  <img src="docs/screenshots/work-drawer.jpg" alt="作品案例抽屉" width="49%" />
  <img src="docs/screenshots/vault.jpg" alt="资产柜：图像、动态影像与 IP 形象" width="49%" />
</p>
<p>
  <img src="docs/screenshots/mood-porcelain.jpg" alt="Porcelain Sky 氛围" width="32%" />
  <img src="docs/screenshots/mood-clay.jpg" alt="Rice & Clay 氛围" width="32%" />
  <img src="docs/screenshots/mobile-hero.jpg" alt="移动端首屏" width="20%" />
</p>

> 以上均为本项目真实运行截图（桌面 1440×900 / 移动 390×844）。页面中所有姓名、项目、荣誉、履历、资产、邮箱、外链与数据均为**显式占位符**（`[ YOUR NAME ]`、`[ PROJECT 01 TITLE ]`、`your.name@example.com` 等），上线前请按 [内容维护指南](docs/内容维护指南.md) 替换。

## 本轮（v3）改了什么

| 反馈 | v3 的回应 |
| --- | --- |
| 全部改成浅色/淡色为主，少量深色辅助，≥6 种颜色 | 三套浅色氛围可切换；每套 **7 个粉彩强调色**（a1–a7）+ 深墨文字/少量深墨主按钮；Hero、卡片、导航、表单、Cookie 全部浅色 |
| 去掉塑料感与光滑感，采用更贴合的磨砂与纹理 | 磨砂玻璃面板（`blur(20px)`，控件 12–18px）+ 全局 SVG 纸纤维颗粒（`multiply`）+ 卡片纸感色雾；取消白色镜面高光、光泽渐变、硬质浮雕 |
| 每个卡片/Cookie 都要有互动效果，且来自公开可信来源 | 策划并核对 7 类来源（见下表），全部以 CSS/Motion/Canvas 自行实现并署名 |
| 增加卡片/模块效果：泛光、聚焦、水滴、阻尼、抽屉、流动、滑动、扩散 | 作品卡 6 种：`bloom` 泛光 / `focus` 聚焦 / `ripple` 水滴 / `spring` 阻尼 / `slide` 滑动 / `flow` 流动；整套弹层改为抽屉 drawer；区块标题与卡片揭示为扩散式；背景点击产生水滴涟漪 |
| 使用参考素材站的特效 | 公开仓库核验后选用：Paper Shaders `GrainGradient`（Apache-2.0）、Motion（MIT）、Magic UI 的 ripple/beam 思路重写（MIT）、Lenis（MIT），其余评估后剔除 |
| 可调用本机 Figma | 本机检测到 Figma Agent 安装但未运行、无 MCP，未伪造 Figma API；改用脚本产出 **2 张可直接导入 Figma 的矢量设计板**（`docs/figma/*.svg`）承载情绪板与组件规范 |
| 页面切换按钮与填充更具创意 | 主按钮墨色「晕染」填充 + 箭头滑动；次按钮磨砂纸抬升 + 按压水滴；筛选/导航芯片粉彩滑块（Motion `layoutId`）；链接下划线遮罩展开；抽屉弹簧滑入 |
| 多风格字体混搭，英文为模板，少量中文点缀 | **Instrument Serif** 英文展示衬线 + **Manrope Variable** 正文/UI + **DM Mono** 等宽标签 + **Noto Serif SC** 小号中文点缀（作/誉/能/迹/藏/信/光/序/饼等）；默认英文，完整中文界面保留在右上角切换 |

### 卡片与模块效果对照

| 模块 | 效果 | 交互 |
| --- | --- | --- |
| 作品卡 01–06 | `bloom` / `focus` / `ripple` / `spring` / `slide` / `flow` | 指针泛光扩散、聚光跟随并柔和压低其他卡、点击处同心水纹、指针带动弹性位移回弹、说明/编号/色雾滑入、粉彩流动描边 |
| Hero 卡片堆 | 阻尼弹簧 + 指针视差 | 三卡叠放、每 4.4s 轮换、悬停暂停、圆点切换 |
| 荣誉卡 ×9 | 泛光 + 指针聚光 | 焦点荣誉带 `BorderBeam` 粉彩流光；8 条名录全部直显 |
| 能力卡 ×6 | 水滴 + 滑动 | 点击涟漪、图标滑动、聚光 |
| 履历时间线 | 阻尼进度线 + 扩散揭示 | 滚动驱动粉彩进度线，卡片逐项显现；一键打印 PDF |
| 资产卡 ×8 | 聚光 + 滑动 | 悬停聚光、说明上滑；点击打开磨砂抽屉灯箱，←/→ 切换，视频真实解码 |
| 案例 / 总览 / 资产 / 隐私 | 抽屉 drawer | 原生 `<dialog>`，右侧磨砂抽屉（移动端全宽 / 底部面板），Esc、焦点归还 |
| Cookie 提示 | 水滴 + 抽屉 + 泛光 | 首屏滚出后以纸片滑入；Customize 展开本地偏好抽屉；Accept 写入 `prism:cookie-choice` |
| 背景 | 流动 + 水滴 | Paper Shaders `GrainGradient` 粉彩流场 + CSS 兜底 + 指针柔光 + 点击水纹 Canvas |

## 快速开始

环境：Node.js ≥ 20、npm（开发使用 Node 24 / npm 11）。E2E 需要本机 Chrome 或 Edge（可用 `CHROME_PATH` 指定）。

```bash
npm ci
npm run dev            # 开发：http://localhost:5173/
npm run verify         # 类型检查 + ESLint + 19 项单测 + 生产构建
npm run preview        # 预览构建产物：http://localhost:4173/
npm run test:e2e       # 真实 Chrome 回归（桌面 83 + 移动 15 + 减少动态 5 = 103 项）
```

- 重新生成浅色占位素材：`node scripts/generate-art.mjs`，再 `npm run assets:render`（Chrome 栅格化 OG/图标/视频海报），演示视频用 `ffmpeg` 生成（命令见内容维护指南 §7）。
- 重新生成 Figma 设计板：`node scripts/generate-design-board.mjs` → `docs/figma/prism-v3-moodboard.svg`、`prism-v3-components.svg`。
- 修改中文文案后重做字体子集：`npm run fonts:subset`（同时输出全量中文 Sans 子集与中文点缀 Serif 子集）。

## 目录结构

```
├─ api/                   Vercel 函数：contact.js（入口）· _core.js（校验/发信/限流）
├─ netlify/functions/     Netlify Functions v2：contact.mjs（同 /api/contact）
├─ shared/                contact-schema.js（浏览器 / 服务端 / 测试共享的校验规则）
├─ src/
│  ├─ content/            site · works · achievements · resume · assets · ui .json
│  ├─ components/         Background RippleLayer Preloader Header Hero Ticker Works WorkDialog
│  │                      Honors About Journey Vault AssetDialog OverviewDialog Contact
│  │                      PrivacyDialog CookieNotice Footer Toaster SectionHeading MoodSwitch
│  │                      BorderBeam RippleBurst Logo Icons icons-extra
│  ├─ lib/                i18n.tsx content.ts moods.ts useSmoothScroll.ts navigation.ts pointer.ts
│  │                      asset.ts analytics.ts toast.ts hooks.ts workLink.ts
│  ├─ styles/             tokens.css base.css layout.css sections.css overlays.css responsive.css print.css
│  └─ types.ts · App.tsx · main.tsx
├─ public/                works/*.svg · assets/*（图像/海报/IP/mp4）· art/avatar-glass.svg · fonts/ · icons/ · favicon.svg · og-cover.png · robots.txt · sitemap.xml · site.webmanifest
├─ scripts/               generate-art.mjs · render-assets.mjs · subset-fonts.py · generate-design-board.mjs
├─ tests/unit/            content.test.mjs · contact.test.mjs · contrast.test.mjs
├─ tests/e2e/             run.mjs（断言）· shoot.mjs（干净截图）
├─ docs/                  figma/*.svg · screenshots/*.jpg · 研究参考与筛选 · 架构与决策链路 · 设计系统 · 内容维护指南 · 部署与运维 · 测试报告
├─ .github/workflows/     deploy-pages.yml
└─ vercel.json · netlify.toml · .env.example · index.html · vite.config.ts · tsconfig.json · eslint.config.js
```

## 内容都在 JSON 里

| 想改什么 | 文件 |
| --- | --- |
| 名字 / 身份 / 状态 / Hero 文案 / 关键词跑马灯 / 关于与 6 项能力 / 邮箱 / 议题 / 社交链接 / 页脚 | `src/content/site.json` |
| 作品、分类、封面、卡片效果、案例详情、外链 | `src/content/works.json` |
| 焦点荣誉与 8 条荣誉名录 | `src/content/achievements.json` |
| 履历、教育、工具栈 | `src/content/resume.json` |
| 图像 / 视频 / IP 资产与分类 | `src/content/assets.json` |
| 全站界面文案、中文点缀字、三套氛围名称、Cookie 抽屉、隐私说明（zh/en） | `src/content/ui.json` |

- 所有双语字段形如 `{ "zh": "…", "en": "…" }`，缺一不可（单元测试强制）；**默认渲染英文**，点击右上角 `中` 切换到完整中文界面。
- 占位内容用 `[ … ]` 或 `example.com` 标记，单元测试会检查占位符仍在，避免误把演示内容上线。
- 作品封面统一 **4:3**（矢量 1200×900 或等比位图）；资产比例：图像 4:5、视频 16:9、IP 1:1；六张作品卡的 `effect` 仍需保持 6 种不同、`accent` 覆盖 `a1–a6`。
- 外链示例都带 `"placeholder": true`，前台点击只弹提示；改成真实 URL 后**删除该字段**。
- 详细字段表、添加作品示例、素材规格、视频转码、字体子集与测试同步见 **[docs/内容维护指南.md](docs/内容维护指南.md)**。

## 部署

| 平台 | 配置 | 联系接口 | 说明 |
| --- | --- | --- | --- |
| **Vercel（推荐）** | `vercel.json` | ✅ `/api/contact` | 导入仓库并配置 `RESEND_API_KEY`、`CONTACT_TO_EMAIL` |
| **Netlify** | `netlify.toml` + `netlify/functions/contact.mjs` | ✅ `/api/contact` | 环境变量同上 |
| **GitHub Pages** | `.github/workflows/deploy-pages.yml` | 降级为 `mailto:` | 纯静态；工作流自动按仓库子路径构建 |
| 任意静态托管 | 上传 `dist/` | 降级为 `mailto:` | 无服务端依赖 |

环境变量见 `.env.example`。完整步骤（Resend 域名验证、自定义域名、SEO 替换清单、缓存、回滚、统计接入、可选数据库）见 **[docs/部署与运维.md](docs/部署与运维.md)**。

## 交付与上线状态（2026-12-22）

- **本地可运行成品**：`npm run preview` → `http://localhost:4173/`；生产构建 `dist/` 53 个文件 / 2.5 MB（含 OG PNG 约 991 KB，不进入首屏请求）。
- **源码仓库**：<https://github.com/LiujYi0425/yanxu-portfolio>（沿用 v1 仓库名，`main` 分支为 v3）。本轮 v3 将分逻辑提交并推送，推送后的提交号 / Actions 运行 / 公网探测结果补记在 `docs/测试报告.md` §5。
- **公网地址**：沿用 v2 的账号侧故障，`https://liuyi0425.github.io/yanxu-portfolio/` 在上一轮部署成功状态下仍返回 Pages 404 “Site not found”。v3 同类构建在本地通过；若账号侧未恢复，请按 [docs/测试报告.md](docs/测试报告.md) §5 排查或导入 Vercel / Netlify。

## 测试与质量

- `npm run verify`：TypeScript 严格模式 0 错误、ESLint 0 错误、单元测试 **19/19**（内容 8 + 联系接口 6 + 对比度 5）、生产构建成功。
- `npm run test:e2e`：真实 Chrome 159，共 **103 项**断言通过——桌面 83、移动 15、减少动态 5；覆盖三套氛围切换与持久化、默认英文 + 中文点缀 + 语言切换、WebGL `GrainGradient`、磨砂材质与全局纸纹、六种卡片效果（泛光/聚焦/水滴/阻尼/滑动/流动）、抽屉、Cookie 展开与接受、总览 35 行、表单四态、视频真实解码、打印 PDF、移动端无溢出。
- 对比度：**186 次** WCAG 断言（主文案 ≥7:1，其余 ≥4.5:1），覆盖三套氛围的 21 个强调色文字色、纸面、磨砂合成、表单与按钮。
- 构建体积：主 JS gzip **162.42 KB**、CSS gzip **17.60 KB**；着色器按需懒加载（4 个分包合计 gzip 约 46.8 KB）；中文点缀 Serif 子集 79,340 B 预加载，中文正文 Sans 子集 193,928 B 仅切换到中文时加载；OG PNG 991 KB 仅社交分享用。
- 详见 **[docs/测试报告.md](docs/测试报告.md)**。

## 文档索引

| 文档 | 内容 |
| --- | --- |
| [研究参考与筛选](docs/研究参考与筛选.md) | v3 开源动效仓库核对（Stars / License / 维护度）、方案预测与取舍、参考站使用方式、差异化与原创声明 |
| [架构与决策链路](docs/架构与决策链路.md) | 第一性原理逆推、D0–D14 决策树、系统架构、需求追溯矩阵、B0–B7 分批闭环、缺陷台账、26 角色矩阵、子代理交接包 |
| [设计系统](docs/设计系统.md) | 三套浅色氛围令牌、7 色强调色、磨砂纸纹材质规范、四字体混搭、网格、按钮语法、卡片效果矩阵、动效节奏、无障碍 |
| [内容维护指南](docs/内容维护指南.md) | 占位符替换清单、JSON 字段与模板、素材生成、视频转码、双字体子集、Figma 设计板重生成、测试同步 |
| [部署与运维](docs/部署与运维.md) | Vercel / Netlify / GitHub Pages、Resend、SEO 清单、缓存、安全与隐私、统计事件、上线记录 |
| [测试报告](docs/测试报告.md) | 环境、19 项单测 / 186 对比度断言、103 项 E2E、构建体积、缺陷修复、上线验证与已知限制 |

## 素材、字体与许可

- **原创**：全站版式、代码、双语文案、PRISM 棱镜徽标、6 张作品封面、头像、4 张图像资产、2 张影像海报、2 个 IP 形象、OG 封面、图标与 2 段程序化演示视频（v3 浅色纸感版本）均为本项目脚本/手写制作；**未使用 AI 生成图像或材质**。
- **字体（SIL OFL 1.1）**：Instrument Serif、Manrope Variable、DM Mono、Noto Sans SC / Noto Serif SC（后两者经扫描站点文本生成子集自托管）。
- **运行依赖**：React 19、Motion（MIT）、@paper-design/shaders-react（Apache-2.0）、@number-flow/react（MIT）、canvas-confetti（ISC）、lenis（MIT）。
- **致谢与改写声明**：BorderBeam 与 Ripple 效果按 Magic UI（MIT）公开源码思路改写为纯 CSS/Motion 实现，未复制 Tailwind 组件；所有参考站仅用于研究。详见 `docs/研究参考与筛选.md`。
- 代码许可：MIT（字体与第三方依赖遵循各自许可证，页脚已署名）。
