# PRISM · Luminous Glass 设计工程师作品集模板

> 证据优先的静态多页作品集：每个案例都写清问题、约束、决策与结果。Luminous Glass 高彩浅色光感玻璃视觉（极光光斑与光束背景、厚实磨砂玻璃、渐变折射边、丰富但可控的动效）、清晰层级、尽量少的 JavaScript，所有个人信息均为可替换占位符。

![PRISM 首页](docs/screenshots/home-hero.jpg)

在线版本（GitHub Pages）：https://liujyi0425.github.io/yanxu-portfolio/

## 这版解决什么

v4 基于对优秀创作者作品集的共性研究，对前三个版本做了一次结构收敛：

- **静态多页而不是单页长滚动**：首页 → 作品索引 → 6 个案例页 / 领域合集 / 归档 / 关于 / 合作 / 联系 / 隐私 / 404，英中双语共 **36 个 HTML 路由**（英中 17 个可索引页面 ×2 + 2 个 404）；sitemap 34 条。
- **作品从缩略图升级为案例**：3 个旗舰案例包含 TL;DR、结果指标、角色/约束、3 个关键决策、结果口径与反思；3 个紧凑案例保留最小完整结构。
- **信息全部可见**：没有折叠面板或必须点击才能看到的内容；筛选、灯箱、菜单只做增量增强。
- **最小运行时**：首页、作品页、案例页、关于页、合作页、领域合集、隐私页 **0 个外部 JS 文件**（每页约 7.7 KB 内联脚本：1.2 KB 氛围恢复、2.3 KB 站点交互、4.2 KB 动效，驱动页头状态、指针光晕、卡片倾斜/扫光、按钮磁吸、滚动视差与滚动显现）；归档只加载 1 个约 1.8 KB gzip 的脚本；唯一的 React 岛在联系页并按 `client:visible` 水合。
- **可验证的质量闸门**：20 项单元测试（含 450 次对比度断言）、362 项浏览器端到端检查、axe 16 个页面 0 项 WCAG 2.1 A/AA 违规、36 个路由的构建产物审计。
- **Luminous Glass 视觉改版（2026-12-23，第二次视觉重做）**：以高彩浅色极光画布与厚玻璃为核心——5 枚极光光斑 + 流光束 + 网格 + 颗粒 + 指针聚光环境层，三套光感玻璃氛围（Prism Halo 棱镜光晕 / Lagoon Halo 潟湖晨光 / Sunset Bloom 霞光花火），三层玻璃材质（L1 22px 卡片 / L2 26–32px 浮层 / L3 内嵌），渐变镜面折射边，指针 3D 棱镜、卡片局部高光与 4° 倾斜、悬停扫光、主按钮磁吸、滚动视差与显现、首屏 `riseIn` 错峰入场；全部功能、内容结构与 36 路由保持不变，并完整尊重 `prefers-reduced-motion`、`prefers-reduced-transparency` 与 `prefers-contrast`。
- **模块整合（P0–P2）**：首页重排且保留全部现有模块（Hero 领域直达 → 精选作品 → 归档抽样 4 件 → 能力入口 → 关于/CV → 证据与荣誉 → `/collaborate/` CTA）；`/work/` 增加领域×形式双筛选与 4 个领域合集卡；案例区分完整 Case 与轻量 Project note；归档增加合集筛选及来源/归属/许可/工具元数据；关于增加合作区并重排；新增 `/collaborate/` 与 `/collections/product|web|brand|motion/` 双语页面。

## 页面与路由

| 英文（默认） | 中文镜像 | 说明 |
| --- | --- | --- |
| `/` | `/zh/` | 首页：定位、4 个证据数字、3 个旗舰案例、能力、关于、认可与归档预览、联系 CTA |
| `/work/` | `/zh/work/` | 作品索引：4 个领域合集卡、6 张项目卡、5 个领域筛选与 3 个形式筛选，`?category=product&format=note` 可分享 |
| `/collections/product/` 等 4 个 | `/zh/collections/product/` 等 | 领域合集：按领域聚合项目卡、2 个归档精选、其余合集互链与合作 CTA |
| `/work/project-01/` … `-06` | `/zh/work/project-01/` … | 案例页：`-01`–`-03` 旗舰，`-04`–`-06` 紧凑 |
| `/archive/` | `/zh/archive/` | 归档：Images 4 / Motion 2 / IP 2；按媒介 `?type=` 与领域 `?collection=` 双筛选；`#video-01` 灯箱深链；元数据含合集、收录时间、工具、来源、许可 |
| `/about/` | `/zh/about/` | 关于：故事 → 4 条原则 → 11 项能力 → 合作方式摘要 → Now → 4 段经历/2 教育/9 荣誉（背景下沉）→ 工作之外 |
| `/collaborate/` | `/zh/collaborate/` | 合作页：4 类合作方式、4 步流程、4 项准备清单、4 条 FAQ、联系 CTA |
| `/contact/` | `/zh/contact/` | 联系：邮箱/复制/社交/简历 + 合作页链接 + React 表单（4 个合作导向主题，含无 JS mailto 回退） |
| `/privacy/` | `/zh/privacy/` | 隐私与本地偏好说明 |
| `/404.html` | `/zh/404/` | 双语 404，`noindex,follow` |

旧版锚点链接会自动迁移：`/#work → /work/`、`/#vault → /archive/`、`/#about → /about/`、`/#honors → /about/#recognition`、`/#journey → /about/#experience`、`/#contact → /contact/`；中文首页同理。

## 快速开始

要求 Node.js 22+（本机验证为 24.18.1）与 npm 11；字体子集脚本需要 Python 3 + `fonttools` / `brotli`。

```bash
npm install
npm run dev            # 本地开发 http://localhost:4321
npm run build          # 校验内容 → astro build → dist/
npm run preview        # 预览构建产物 http://localhost:4173
```

质量检查：

```bash
npm run verify         # typecheck + lint + unit + build + check-dist
npm run test:e2e       # 需先在另一终端 npm run preview；浏览器回归（约 126 秒）
npm run validate:content
ALLOW_PLACEHOLDERS=false node scripts/validate-content.mjs   # 上线前严格模式
```

字体/素材重新生成：

```bash
npm run fonts:subset   # scripts/subset-fonts.py → src/assets/fonts/*.woff2
npm run grain:render   # scripts/generate-grain.py → src/assets/textures/grain-160.png
npm run assets:render  # scripts/render-assets.mjs → public/og/*.jpg
npm run boards:render  # scripts/generate-design-board.mjs → docs/figma/prism-v4-*.svg
```

## 技术栈

- **Astro 7.5.3** 静态输出（`trailingSlash: 'always'`、`build.format: 'directory'`），`@astrojs/sitemap` 生成 `sitemap-index.xml`。
- **一个 React 岛**：`src/islands/ContactForm.tsx`（`@astrojs/react`、React 19），其余为 `.astro` 组件与原生 TypeScript。
- **字体**：Instrument Serif（标题）、Manrope Variable（正文/UI）、DM Mono（标签/数据）、Noto Sans SC 子集（中文 UI，约 156 KB）、Noto Serif SC Accent 子集（约 15 KB 的中文小点缀）。拉丁字体通过 `@fontsource*` 自托管，无第三方字体请求。
- **样式**：手写 CSS 变量与三套高彩光感玻璃调色板（Prism Halo 棱镜光晕 / Lagoon Halo 潟湖晨光 / Sunset Bloom 霞光花火，内部 ID 仍为 `oat / porcelain / clay`），`glass.css` 负责环境层（极光球/光束/网格/颗粒/聚光）、三层玻璃材质、降级与关键帧，没有 Tailwind、UI 框架或外部动效库。
- **联系 API**：`shared/contact-schema.js` 校验；Vercel（`api/contact.js`）与 Netlify（`netlify/functions/contact.mjs`）共用 `api/_core.js`，通过 Resend 发信；未配置或失败时前端回退到预填 `mailto:` 草稿。

## 目录

```text
src/
  content/       site.json works.json about.json archive.json collections.json collaborate.json ui.json  ← 所有可编辑内容
  components/    Header Footer ProjectCard ArchiveTile RecognitionTable 等 Astro 组件
  islands/       ContactForm.tsx（唯一 React 岛）
  layouts/       BaseLayout.astro（SEO/OG/hreflang/JSON-LD/字体/偏好）
  pages/         36 个薄路由（英文根路径 + /zh/ 镜像，含 collections/[slug] 与合作页）
  views/         8 个页面视图
  scripts/       site.ts / work-filter.ts / archive.ts
  styles/        tokens / glass / base / layout / pages / responsive / print
  assets/        字体子集与颗粒瓦片（原纸纹素材已不再用于页面背景）
  lib/           content.ts / url.ts / clipboard.ts
api/ netlify/    联系接口（Vercel / Netlify）
shared/          前后端共享的联系表单校验
scripts/         内容校验、产物审计、素材/字体/设计板生成
tests/           unit（20）与 e2e（362）
docs/            设计系统、架构、维护、部署、测试报告、研究参考、截图与 Figma 矢量板
public/          封面 SVG、归档素材、OG JPEG、占位 CV、图标、robots、manifest
```

## 内容替换

所有可编辑文案与数据都在 `src/content/*.json`，占位符用 `[ … ]` 标出。上线前至少替换：

1. `site.json`：姓名、角色、定位、联系方式、社交链接、简历地址。
2. `works.json`：6 个案例的标题、摘要、指标、决策、结果、链接、封面与 SEO/OG。
3. `about.json`：故事、原则、能力、经历、教育、荣誉；`archive.json`：8 个归档素材与说明。
4. `public/works`、`public/assets`、`public/og`、`public/cv`、`public/art` 中的图片、视频、OG 与简历 PDF。
5. `SITE_URL`（或 `astro.config.mjs` 默认值）改为真实域名；`ALLOW_PLACEHOLDERS=false` 应通过。

完整字段说明见 [docs/内容维护指南.md](docs/内容维护指南.md)。

## 部署

- **Vercel**：导入仓库即可，`vercel.json` 已配置构建命令、静态目录、安全头与缓存；在项目环境变量里配置 Resend 相关变量。
- **Netlify**：`netlify.toml` 已配置构建、函数目录与头信息；无需额外重写规则。
- **GitHub Pages**：`.github/workflows/deploy-pages.yml` 在 `main` 分支推送时以 `BASE_PATH=/<repo>/` 与 `SITE_URL` 构建并部署。Pages 项目站点没有服务端函数，联系表单会走 mailto 降级；需要真实收件时使用 Vercel/Netlify。

详见 [docs/部署与运维.md](docs/部署与运维.md)。

## 验证结果（2026-12-23）

| 检查 | 结果 |
| --- | --- |
| `npm run verify` | 通过：Astro check 53 文件 0 错误/0 警告/1 hint；ESLint 0；20/20 单元测试；36 个路由构建；`check-dist` 通过 |
| 单元测试 | 20/20：联系契约 6、内容/产物 9、对比度 5（**450 次断言**，覆盖画布/三层玻璃×五极光/7 强调色/表单/焦点环） |
| 浏览器 E2E（Chrome 159 headless） | 362/362：桌面、筛选组合、联系岛、领域合集、合作页、双语、旧锚点、404、移动 390×844、减少动态、玻璃与动效（指针光晕/棱镜倾斜/卡片局部高光与倾斜/按钮磁吸/视差/显现/页头状态）、axe 16 页 |
| 可访问性 | 16 个代表页面 axe WCAG 2.1 A/AA 自动扫描 0 违规；键盘/焦点/对比度纳入测试；减少动态与减少透明度有明确降级 |
| 构建预算 | CSS **19.2 KB gzip**（原始 102,381 B ≤115 KB 闸门）；联系页 JS 70.1 KB gzip（含 React 运行时与表单）；归档脚本 1.8 KB gzip；其余页面 0 外部 JS（每页约 7.7 KB 内联脚本）；`dist` **2.37 MiB / 82 文件**（2,482,386 B ≤2.5 MB，余量约 17 KB） |
| 内容校验 | 模板模式通过（4 领域合集 / 4 合作方式 / 302 条 UI 文案）；`ALLOW_PLACEHOLDERS=false` 仍预期失败 **941 项** |
| 视觉巡检 | `tests/e2e/shoot.mjs` 输出新版桌面/移动/三氛围/滚动后截图；`docs/screenshots/` 更新为 **41 张 JPEG**（约 5.0 MB） |
| 部署 | 公网已上线并实测：https://liujyi0425.github.io/yanxu-portfolio/ （200，部署为本次 Luminous Glass 构建）；Actions `51326723766` success、Pages `built`；此前探测误用缺少 `j` 的域名，详见 [docs/测试报告.md](docs/测试报告.md) §9 |

> 本仓库是模板：内容占位符、示例邮箱、`example.com` 外链、占位简历 PDF 与演示素材均需替换后再对外发布。
> 所有图形与视频均为本地/程序化生成的占位素材，不含 AI 生成照片、外部图片或受版权限制的 UI 素材。

## 文档

- [设计系统](docs/设计系统.md)
- [架构与决策链路](docs/架构与决策链路.md)
- [内容维护指南](docs/内容维护指南.md)
- [部署与运维](docs/部署与运维.md)
- [测试报告](docs/测试报告.md)
- [研究参考与筛选](docs/研究参考与筛选.md)
- [多领域创作者作品集：模块顺序与搭配方式研究](docs/作品集模块顺序与搭配研究.md)（60 站 / 650 作品样本；配套 [证据矩阵 CSV](docs/作品集模块样本矩阵.csv)）
- 视觉截图：`docs/screenshots/`（41 张，含 Luminous Glass 首页、滚动后页头、三套氛围、领域合集、合作页、双筛选、灯箱、关于各段与移动端）
- Figma 可导入矢量板：`docs/figma/prism-v4-moodboard.svg`、`docs/figma/prism-v4-components.svg`

## 许可

MIT（见 `LICENSE`）。字体遵循各自 SIL OFL 1.1；Astro、React、Playwright 等依赖遵循各自开源许可，页脚列出来源。
