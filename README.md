# 砚序 YANXU · 个人作品集

> **以代码为砚，磨出可用的美。**  
> 一册用宋体排版、用六种矿物颜料套印的东方编辑杂志式作品集：可以放软件 / 应用 / 网站作品与成品链接，也收纳荣誉、可打印履历、图像 · 视频 · IP 资产，全部内容由 JSON 驱动，中英双语、纸墨双主题。

![首屏：宣纸主题](docs/screenshots/hero.jpg)

<p>
  <img src="docs/screenshots/work-dialog.jpg" alt="作品案例弹窗" width="49%" />
  <img src="docs/screenshots/archive.jpg" alt="典藏资产柜" width="49%" />
</p>
<p>
  <img src="docs/screenshots/ip-character.jpg" alt="IP 形象小砚" width="32%" />
  <img src="docs/screenshots/honors.jpg" alt="荣誉章节" width="32%" />
  <img src="docs/screenshots/mobile-hero.jpg" alt="移动端首屏" width="20%" />
</p>

> 以上均为本项目真实运行截图（桌面 1440×900 / 移动 390×844）。演示人物「砚序 YANXU」、作品、荣誉与数据均为**示例内容**，上线前请按 [内容维护指南](docs/内容维护指南.md) 替换。

## 为什么它和常见作品集不一样

| 常见套路 | 砚序 YANXU |
| --- | --- |
| 深色底 + 霓虹渐变 + 玻璃卡片墙 | **宣纸 / 夜墨双主题**；正文永远在实色高对比纸面上，磨砂玻璃只浮在导航、标签与弹层 |
| 三色极简东方 | **六种矿物颜料**（朱砂、石青、藤黄、松绿、青莲、靛蓝）进入导航、章节、筛选、卡片、时间线、表单、页脚色板与动态 Canvas |
| 时间线式 About + 技能条 | **工作台静物插画 + 首字下沉自序 + 可交互「新六艺」**（策 / 构 / 绘 / 动 / 工 / 叙） |
| 千篇一律的 16:9 截图卡 | **6 张原创 4:3 矢量海报封面** + 7/5 非对称栅格 + 鼠标倾斜/聚光 + View Transitions 筛选 |
| 只放几张图的「素材区」 | **典藏柜**：图像 / 视频 / IP 三类手风琴，2 段真实可播放 6s MP4，2 个原创 IP 形象与四色色板灯箱 |
| 假的表单提交 | 共享校验 + Vercel / Netlify 同路径 Serverless + Resend 发信 + 蜜罐/时间窗/限流 + 静态宿主 `mailto:` 降级 + 隐私说明 |

## 功能一览

- **七章结构**：01 封面 · 02 自序 · 03 作品选 · 04 荣誉 · 05 履历 · 06 典藏 · 07 来信
- **作品**：分类筛选（全部 / 网站与应用 / 视觉与品牌 / 创意开发 / 影像与实验）、单类特写布局、案例详情弹窗（缘起 / 做法 / 结果 / 关键数据 / 标签 / 链接 / 上一件·下一件）、占位外链保护
- **荣誉**：深色专章 + 焦点荣誉印章 + 8 条可展开名录（奖项 / 里程碑 / 发表）
- **履历**：滚动描线时间线 + 三色顶边概览卡 + 一键打印 / 存为 PDF（仅输出履历章节）
- **典藏**：三类手风琴（展开全部 / 收起全部）、灯箱（←/→ 键盘切换、视频循环、IP 色板、上/下一件）
- **来信**：实时字段校验、`aria-invalid` / 焦点定位、成功印章、mailto 兜底、复制邮箱、隐私说明弹层
- **体验**：开场印章描线 + 墨纸揭幕（可跳过、同会话二次访问缩短）、Canvas 2D「月窗」六色晕染（鼠标视差 / 离屏暂停 / DPR≤1.5）、纸墨双主题、中英双语、移动端全屏目录与全屏弹层
- **无障碍与性能**：原生 `<dialog>` 焦点约束与归还、tabs 键盘模型、完整 `prefers-reduced-motion` 降级、对比度单元测试、零动画库、字体子集与预加载、懒加载图片、缓存与安全响应头
- **可维护**：内容全在 `src/content/*.json`；`scripts/` 可重生成字体子集、OG/PWA 图标与演示视频；三平台部署配置与完整文档

## 快速开始

环境：Node.js ≥ 20、npm（开发使用 Node 24 / npm 11）。E2E 需要本机 Chrome 或 Edge（可用 `CHROME_PATH` 指定）。

```bash
npm ci
npm run dev            # 开发：http://localhost:5173/
npm run verify         # 类型检查 + ESLint + 20 项单元测试 + 生产构建
npm run preview        # 预览构建产物：http://localhost:4173/
npm run test:e2e       # 真实 Chrome 回归（桌面 / 移动 / 减少动态，共 79 项断言）
```

- 视觉巡检截图：`node tests/e2e/shoot.mjs`（产出到 `artifacts/shots/`）。
- 修改中文文案后可选重子集字体：`npm run fonts:subset`（用法见内容维护指南 §8）。
- 替换 OG / 图标 / 演示视频素材：`npm run assets:render`（SVG → PNG）；演示视频由 `ffmpeg` 生成，命令见 `scripts/` 与内容维护指南。

## 目录结构

```
├─ api/                   Vercel 函数：contact.js（入口）· _core.js（校验/发信/限流）
├─ netlify/functions/     Netlify Functions v2：contact.mjs（同 /api/contact）
├─ shared/                contact-schema.js（浏览器 / 服务端 / 测试共享的校验规则）
├─ src/
│  ├─ content/            site.json · works.json · achievements.json · resume.json · assets.json · ui.json
│  ├─ components/         Preloader Header Hero InkField Marquee Preface Works WorkDialog Honors Vitae Archive AssetDialog Contact PrivacyDialog Footer Toaster Icons Logo SectionHeader
│  ├─ lib/                i18n.tsx · asset.ts · analytics.ts · toast.ts · hooks.ts · workLink.ts
│  ├─ styles/             tokens.css · base.css · layout.css · sections.css · responsive.css · print.css
│  └─ types.ts · App.tsx · main.tsx
├─ public/                works/*.svg · assets/*（图像/海报/IP/mp4）· art/ · icons/ · fonts/ · favicon.svg · og-cover.png · robots.txt · sitemap.xml · site.webmanifest
├─ scripts/               subset-fonts.py · render-assets.mjs
├─ tests/unit/            content.test.mjs · contact.test.mjs · contrast.test.mjs
├─ tests/e2e/             run.mjs（断言）· shoot.mjs（截图巡检）
├─ docs/                  研究参考与筛选 · 架构与决策链路 · 设计系统 · 内容维护指南 · 部署与运维 · 测试报告 · screenshots/
├─ .github/workflows/     deploy-pages.yml
└─ vercel.json · netlify.toml · .env.example · index.html · vite.config.ts · tsconfig.json · eslint.config.js
```

## 内容都在 JSON 里

| 想改什么 | 文件 |
| --- | --- |
| 名字 / 定位 / Hero 文案 / 期号 / 自序 / 新六艺 / 邮箱 / 社交链接 / 页脚 | `src/content/site.json` |
| 作品、分类、封面、案例详情、外链 | `src/content/works.json` |
| 荣誉焦点卡与名录 | `src/content/achievements.json` |
| 履历、教育、工具栈 | `src/content/resume.json` |
| 图像 / 视频 / IP 资产与分类 | `src/content/assets.json` |
| 全站界面文案、错误提示、隐私说明（zh/en） | `src/content/ui.json` |

- 所有双语字段形如 `{ "zh": "…", "en": "…" }`，缺一不可（单元测试强制）。
- 作品封面统一 **4:3**（矢量 1200×900 或等比位图）；资产比例：图像 4:5、视频 16:9、IP 1:1。
- 外链示例都带 `"placeholder": true`，前台点击只弹提示；改成真实 URL 后**删除该字段**。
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

## 交付与上线状态（2026-12-21）

- **源码仓库**：<https://github.com/LiujYi0425/yanxu-portfolio>（`main` 源码 + `gh-pages` 纯静态分支）
- **本地成品**：`npm run preview` → `http://localhost:4173/`；生产文件位于 `dist/`（2.0 MB，45 个文件）
- **公网状态**：GitHub Actions 与 Pages 构建均显示成功，子路径构建已在本地实测通过；但本账号下 `https://liuyi0425.github.io/yanxu-portfolio/`（以及新建的 `LiujYi0425.github.io` 仓库）当前返回 GitHub Pages 的「Site not found」404，属于账号侧 Pages 对外服务问题。请按 [docs/测试报告.md §5](docs/测试报告.md) 验证邮箱 / 检查 Pages 设置，或直接导入 Vercel / Netlify（配置见部署文档）获得可用域名。

## 测试与质量

- `npm run verify`：TypeScript 严格模式 0 错误、ESLint 0 错误、单元测试 **20/20**、生产构建成功。
- `npm run test:e2e`：真实 Chrome，共 **79 项**断言——桌面交互、表单四态（校验 / 成功 / 503 降级 / 复制）、视频真实解码、键盘翻页、打印 PDF、移动菜单与全屏弹层、横向溢出审计、减少动态模式。
- 对比度：67 项 WCAG AA 断言（正文 ≥4.5:1，大标题 ≥3:1），覆盖纸墨双主题、六色芯片、固定深色区与表单。
- 构建体积（参考）：JS gzip ≈ 114KB、CSS gzip ≈ 23KB、中文变量字体子集 362KB；零第三方动画/UI/图标库。
- 详见 **[docs/测试报告.md](docs/测试报告.md)**。

## 文档索引

| 文档 | 内容 |
| --- | --- |
| [研究参考与筛选](docs/研究参考与筛选.md) | 作品集站与开源仓库调研、保留/剔除理由、技术对照、原创声明 |
| [架构与决策链路](docs/架构与决策链路.md) | 第一性原理逆推、决策树 D0–D12、架构图、需求追溯矩阵、8 批闭环、缺陷台账、26 角色矩阵、子代理交接包 |
| [设计系统](docs/设计系统.md) | 品牌调性、六色与双主题 token、字体、栅格、材质、按钮/卡片/弹层/表单、动效节奏、无障碍 |
| [内容维护指南](docs/内容维护指南.md) | 三分钟替换清单、JSON 字段与模板、素材规格、视频转码、字体再子集、常见问题 |
| [部署与运维](docs/部署与运维.md) | Vercel / Netlify / GitHub Pages、Resend、域名与 SEO 清单、安全基线、监控回滚、可选扩展 |
| [测试报告](docs/测试报告.md) | 环境、自动化结果、截图审阅、缺陷修复、上线验证、已知限制 |

## 素材、字体与许可

- **原创**：全站版式、代码、双语文案、Logo 印章、6 张作品封面、自序静物插画、4 张图像资产、2 张影像海报、2 个 IP 形象（小砚 / 苔吉）、OG 封面、图标与 2 段程序化演示视频均为本项目制作；未使用 AI 生成图像/材质。
- **字体（SIL Open Font License 1.1）**：Noto Serif SC（子集自托管）、Bodoni Moda Variable、Jost Variable、DM Mono（经 Fontsource）。
- **运行依赖**：React 19、Vite 8、TypeScript 6（开发）；运行时零 UI/动画/图标第三方库。
- **参考声明**：调研中阅读过的作品集与文章仅用于研究，清单与出处见研究文档；未复制其代码、图片、文案或版式。示例人物与机构均为虚构，如有雷同纯属巧合。
- 代码许可：MIT（字体与第三方依赖遵循各自许可证）。
