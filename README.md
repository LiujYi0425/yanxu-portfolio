# PRISM · 流动光域玻璃拟态个人作品集模板

> **内容默认可见，玻璃浮在光上。**  
> 一个可自由替换的个人作品集模板：WebGL 流动光域背景 + 全站玻璃拟态（卡片、导航、弹层、Cookie 提示）+ 三种氛围配色 + 六张作品卡各带独立交互效果；作品、荣誉、能力、履历、资产与联系全部默认展示，并有一键打开的全景总览。中英双语，全部内容由 JSON 驱动。

![首屏：Aurora 氛围](docs/screenshots/hero.jpg)

<p>
  <img src="docs/screenshots/works.jpg" alt="作品展示：玻璃卡片与独立交互" width="49%" />
  <img src="docs/screenshots/overview.jpg" alt="全景总览：全部 35 项内容一屏直达" width="49%" />
</p>
<p>
  <img src="docs/screenshots/vault.jpg" alt="资产柜：图像、动态影像与 IP 形象" width="49%" />
  <img src="docs/screenshots/work-dialog.jpg" alt="作品案例弹窗" width="49%" />
</p>
<p>
  <img src="docs/screenshots/solstice.jpg" alt="Solstice 氛围" width="32%" />
  <img src="docs/screenshots/honors.jpg" alt="荣誉墙" width="32%" />
  <img src="docs/screenshots/mobile-hero.jpg" alt="移动端首屏" width="20%" />
</p>

> 以上均为本项目真实运行截图（桌面 1440×900 / 移动 390×844）。当前站点内**所有姓名、项目、荣誉、履历、资产、邮箱、链接与数据均为带方括号的占位符**（如 `[ 你的名字 ]`、`[ 作品 01 标题 ]`、`your.name@example.com`），上线前请按 [内容维护指南](docs/内容维护指南.md) 替换。

## 为什么它和常见作品集不一样

| 常见痛点 | PRISM v2 的做法 |
| --- | --- |
| 访客很难看到全部成就与内容 | **零隐藏内容**：作品 6、荣誉 9、能力 6、履历 6、资产 8 全部直接渲染，没有手风琴或“点击展开”；顶部「全景总览」一屏列出全部 **35 项**并可直接跳转或打开案例 |
| 杂志风太小众、氛围离奇 | 改为**宇宙暗底 + 流动极光 + 磨砂玻璃**的通用高级感；提供 **Aurora / Solstice / Abyss** 三套氛围一键切换并记忆 |
| 背景静态或卡片千篇一律 | **Paper Shaders MeshGradient（WebGL）**流场背景 + 指针跟随光斑 + 细网格 + 颗粒；6 张作品卡分别使用 `tilt / sheen / magnet / prism / flow / lens` 六种独立效果与 6 组强调色模块 |
| 只有卡片用了玻璃 | **全站玻璃拟态**：导航、按钮、筛选芯片、作品卡、荣誉卡、能力卡、履历卡、资产卡、弹层、表单、Cookie 提示统一磨砂玻璃（面板 22px，按钮与胶囊 10–16px）＋ 高光描边，背后光流实时透出 |
| 静态截图伪装“作品” | 原创程序化 SVG 封面（统一 4:3）与资产占位图；视频为真实可播放的 6 秒 MP4；无任何 AI 生成图片或材质 |
| 假表单 | 共享校验规则、蜜罐、时间窗、限流、HTML 转义；Vercel / Netlify 同路径 `/api/contact` + Resend 发信；纯静态托管自动降级 `mailto:`；隐私说明与玻璃 Cookie 提示 |
| 开源特效来源不明 | 所有第三方动效均来自公开仓库并在页脚署名许可：Paper Shaders（Apache-2.0）、Motion（MIT）、Magic UI BorderBeam 思路改写（MIT）、Number Flow（MIT）、canvas-confetti（ISC）、Sora / DM Mono / Noto Sans SC（OFL-1.1） |

## 功能一览

- **七章结构**：首页 · 作品 · 荣誉 · 能力 · 履历 · 资产 · 联系
- **开场动画**：玻璃镜头光圈（PRISM 棱镜徽标 + 极光球 + 进度环）加载后向中心收束揭开页面；可跳过；同会话再次访问缩短；`prefers-reduced-motion` 下立即跳过
- **背景**：`MeshGradient` 着色器（懒加载分包，WebGL 不可用时自动退回 CSS 极光）+ 指针柔光 + 网格 + 颗粒 + 暗色面纱；离屏无额外动画，减少动态时 `speed=0`
- **氛围切换**：顶栏三色圆点 / 移动端菜单，`data-atmosphere` 驱动 6 组强调色、阴影、主题色与 `theme-color`，写入 `localStorage`（`prism:atmosphere`）
- **作品**：5 个分类筛选（带实时计数与单件特写布局）；每张卡片独立效果（3D 倾转 / 流光扫过 / 磁吸位移 / 色散棱镜 / 流动描边 / 聚光透镜）；案例弹窗含缘起、做法、结果、关键指标、标签、链接与上一件/下一件
- **荣誉**：焦点荣誉主卡 + 8 条荣誉/里程碑/发表卡片，全部可见
- **能力**：个人玻璃卡（原创抽象头像、数据事实、宣言、探索中方向）+ 6 张技能卡
- **履历**：职业概述、4 段经历时间线、2 段教育、4 组工具栈；一键打印 / 保存 PDF（只输出履历）
- **资产**：图像 4:5、视频 16:9、IP 1:1 三类玻璃资产柜；玻璃灯箱支持 ←/→ 键切换、视频真实播放、IP 四色色板
- **联系**：实时字段错误提示与 `aria-invalid`、成功印章 + `canvas-confetti` 彩纸、503/断网自动降级邮件草稿、复制邮箱、隐私说明弹层
- **Cookie 提示**：首屏滚出后出现，说明仅使用本地存储；接受、查看说明均可选择并记忆（`prism:cookie-choice`）
- **双语与无障碍**：`zh` / `en` 完整字典（176 个键对齐）；原生 `<dialog>`、焦点归还、Esc 关闭、跳转链接、`aria-pressed`、完整键盘操作；减少动态模式有专门回归
- **可维护**：内容全部在 `src/content/*.json`；`scripts/` 可重新生成占位插画、OG/PWA 图标、视频素材与中文字体子集；三平台部署配置与完整文档

## 快速开始

环境：Node.js ≥ 20、npm（开发使用 Node 24 / npm 11）。E2E 需要本机 Chrome 或 Edge（可用 `CHROME_PATH` 指定）。

```bash
npm ci
npm run dev            # 开发：http://localhost:5173/
npm run verify         # 类型检查 + ESLint + 19 项单元测试 + 生产构建
npm run preview        # 预览构建产物：http://localhost:4173/
npm run test:e2e       # 真实 Chrome 回归（桌面 / 移动 / 减少动态，共 99 项断言）
```

- 重新生成占位插画：`node scripts/generate-art.mjs`；再栅格化 OG / 图标：`npm run assets:render`。
- 修改中文文案后可选重子集字体：`npm run fonts:subset`（见内容维护指南 §8）。
- 演示视频由 `ffmpeg` 从占位海报生成，命令见内容维护指南 §7。

## 目录结构

```
├─ api/                   Vercel 函数：contact.js（入口）· _core.js（校验/发信/限流）
├─ netlify/functions/     Netlify Functions v2：contact.mjs（同 /api/contact）
├─ shared/                contact-schema.js（浏览器 / 服务端 / 测试共享的校验规则）
├─ src/
│  ├─ content/            site.json · works.json · achievements.json · resume.json · assets.json · ui.json
│  ├─ components/         Background Preloader Header Hero Ticker Works WorkDialog Honors About Journey Vault
│  │                      AssetDialog OverviewDialog Contact PrivacyDialog CookieNotice Toaster Footer
│  │                      SectionHeading AtmosphereSwitch BorderBeam Logo Icons icons-extra
│  ├─ lib/                i18n.tsx · content.ts · atmospheres.ts · navigation.ts · asset.ts · analytics.ts · toast.ts · hooks.ts · workLink.ts
│  ├─ styles/             tokens.css · base.css · layout.css · sections.css · overlays.css · responsive.css · print.css
│  └─ types.ts · App.tsx · main.tsx
├─ public/                works/slot-*.svg · assets/*（图像/海报/IP/mp4）· art/avatar-glass.svg · fonts/ · icons/ · favicon.svg · og-cover.png · robots.txt · sitemap.xml · site.webmanifest
├─ scripts/               generate-art.mjs · render-assets.mjs · subset-fonts.py
├─ tests/unit/            content.test.mjs · contact.test.mjs · contrast.test.mjs
├─ tests/e2e/             run.mjs
├─ docs/                  研究参考与筛选 · 架构与决策链路 · 设计系统 · 内容维护指南 · 部署与运维 · 测试报告 · screenshots/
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
| 全站界面文案、错误提示、隐私说明（zh/en） | `src/content/ui.json` |

- 所有双语字段形如 `{ "zh": "…", "en": "…" }`，缺一不可（单元测试强制）。
- 占位内容用 `[ … ]` 或 `example.com` 标记，单元测试会检查占位符仍在，避免误把演示内容当真实信息上线。
- 作品封面统一 **4:3**（矢量 1200×900 或等比位图）；资产比例：图像 4:5、视频 16:9、IP 1:1。
- 外链示例都带 `"placeholder": true`，前台点击只弹玻璃提示；改成真实 URL 后**删除该字段**。
- 详细字段表、添加作品示例、视频转码命令、素材规格见 **[docs/内容维护指南.md](docs/内容维护指南.md)**。

## 部署

| 平台 | 配置 | 联系接口 | 说明 |
| --- | --- | --- | --- |
| **Vercel（推荐）** | `vercel.json` | ✅ `/api/contact` | 导入仓库并配置 `RESEND_API_KEY`、`CONTACT_TO_EMAIL` |
| **Netlify** | `netlify.toml` + `netlify/functions/contact.mjs` | ✅ `/api/contact` | 环境变量同上 |
| **GitHub Pages** | `.github/workflows/deploy-pages.yml` | 降级为 `mailto:` | 纯静态；工作流自动以仓库子路径构建 |
| 任意静态托管 | 上传 `dist/` | 降级为 `mailto:` | 无服务端依赖 |

```bash
# Vercel CLI 示例
npx vercel --prod
# 在 Vercel 项目设置里加入 RESEND_API_KEY / CONTACT_TO_EMAIL 后重新部署
```

环境变量见 `.env.example`。完整步骤（Resend 域名验证、自定义域名、SEO 替换清单、缓存、回滚、统计接入、可选数据库）见 **[docs/部署与运维.md](docs/部署与运维.md)**。

## 交付与上线状态（2026-12-22）

- **本地可运行成品**：`npm run preview` → `http://localhost:4173/`；生产文件在 `dist/`（1.9 MB / 40 个文件）。
- **源码仓库**：<https://github.com/LiujYi0425/yanxu-portfolio>（仓库名沿用 v1，`main` 已是 PRISM v2；提交 `5440639`）。
- **GitHub Actions**：`Deploy to GitHub Pages` run `50985382696` **success**（Node 22、`npm ci`、`VITE_BASE=/yanxu-portfolio/` 子路径构建、上传并部署；仅有一条 Node 20 actions 弃用提示）。
- **公网状态（未通过）**：部署成功后 `https://liuyi0425.github.io/yanxu-portfolio/`（以及 `https://liuyi0425.github.io/`）仍返回 GitHub Pages 的 **404 “Site not found”**，与 v1 现象一致，属账号侧 Pages 对外服务问题，不是构建或配置错误。请按 [docs/测试报告.md](docs/测试报告.md) §5 与 §8 核对邮箱验证 / Pages 设置，或直接导入 Vercel / Netlify 获得可用域名。

## 测试与质量

- `npm run verify`：TypeScript 严格模式 0 错误、ESLint 0 错误、单元测试 **19/19**（内容 8 + 联系接口 6 + 对比度 5）、生产构建成功。
- `npm run test:e2e`：真实 Chrome（`playwright-core` 驱动本机 Chrome 159），共 **99 项**断言通过——桌面 78、移动 14、减少动态 7；覆盖开场、WebGL 着色器、三氛围切换、玻璃拟态样式、六种卡片效果、筛选、弹窗、灯箱、视频解码、表单四态、复制邮箱、双语、隐私弹层、打印 PDF、横向溢出审计。
- 对比度：**76 项** WCAG AA/AAA 断言（正文与按钮 ≥4.5:1，主文案 ≥7:1），覆盖三种氛围 18 个强调色、最坏情况的亮色着色器透玻璃合成、表单字段与错误提示。
- 构建体积：`dist/` 1.9 MB / 40 个文件；主 JS gzip ≈ 153 KB，CSS gzip ≈ 20 KB，着色器独立懒加载分包 gzip ≈ 26 KB，中文子集字体 184 KB。
- 详见 **[docs/测试报告.md](docs/测试报告.md)**。

## 文档索引

| 文档 | 内容 |
| --- | --- |
| [研究参考与筛选](docs/研究参考与筛选.md) | 参考作品集/平台清单、开源动效仓库筛选（保留与剔除理由）、许可核对、技术取舍 |
| [架构与决策链路](docs/架构与决策链路.md) | 第一性原理逆推、决策树 D0–D13、系统架构图、需求追溯矩阵、分批闭环、缺陷台账、v1→v2 改造映射、26 角色矩阵 |
| [设计系统](docs/设计系统.md) | 品牌调性、三套氛围与六色模块、玻璃材质 token、字体、网格、按钮/卡片/弹层/表单、动效节奏、无障碍 |
| [内容维护指南](docs/内容维护指南.md) | 占位符替换清单、JSON 字段与模板、素材规格与生成脚本、视频转码、字体再子集、常见问题 |
| [部署与运维](docs/部署与运维.md) | Vercel / Netlify / GitHub Pages、Resend、上线 SEO 检查、安全基线、监控回滚、统计事件、可选扩展 |
| [测试报告](docs/测试报告.md) | 环境、自动化结果、对比度、构建体积、截图审阅、缺陷修复、上线验证、已知限制 |

## 素材、字体与许可

- **原创**：全站版式、代码、双语文案、PRISM 棱镜徽标、6 张作品封面、个人头像抽象画、4 张图像资产、2 张影像海报、2 个 IP 形象、OG 封面、图标与 2 段程序化演示视频均为本项目脚本/手写制作；**未使用 AI 生成图像或材质**。
- **字体（SIL OFL 1.1）**：Sora Variable（展示与正文）、Noto Sans SC（子集自托管，兜底中文）、DM Mono（等宽标签），经 Fontsource / Noto CJK 源文件获取。
- **运行依赖**：React 19、Motion（MIT）、@paper-design/shaders-react（Apache-2.0）、@number-flow/react（MIT）、canvas-confetti（ISC）。
- **参考与改写声明**：BorderBeam 组件按 Magic UI（MIT）的思路重写为纯 CSS 版本；调研中阅读的作品集与文章仅用于研究，未复制其代码、图片、文案或版式。详见研究文档。
- 代码许可：MIT（字体与第三方依赖遵循各自许可证，页脚已署名）。
