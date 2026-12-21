# 人工智能训练师三级刷题系统 · Dusklight

[![Build & Deploy Pages Tree](https://github.com/mcxiaochenn/ai-trainer-quiz/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/mcxiaochenn/ai-trainer-quiz/actions/workflows/deploy-pages.yml)
![Astro 5](https://img.shields.io/badge/Astro-5-BC52EE?logo=astro&logoColor=white)
![Svelte 5](https://img.shields.io/badge/Svelte-5-FF3E00?logo=svelte&logoColor=white)
[![License: MITNC-1.0](https://img.shields.io/badge/License-MITNC--1.0-0d9488)](LICENSE)

面向国家职业技能等级 **「人工智能训练师（三级 / 高级工）」** 理论机考的现代化离线优先 Web 刷题工作台。基于 **Astro 5 + Svelte 5 + TypeScript** 重构，采用与个人博客 [`Dusklight`](https://github.com/mcxiaochenn/Dusklight) 同款的 **OKLCH 青碧色相（`--hue: 170`）与分层磨砂玻璃设计体系**。

> **数据与许可说明**：本项目代码采用 **[MIT + NO CLAUDE License (MITNC-1.0)](LICENSE)**（`LicenseRef-MITNC-1.0`）发布；内置题库数据源自开源社区整理包（上游致谢见文末），**答案仅供参考，不代表任何官方考试机构口径**，请尊重上游原资料「免费分享、禁止倒卖」的原始声明。

---

## 核心特性

### 1. 统一单一数据源与 24 处勘误修复
- 将原 900 题库（判断 300 + 单选 300 + 多选 300）与官方模拟卷 190 题合并为单一权威数据源 [src/data/questions.json](src/data/questions.json)，模拟卷全部以统一 `id` 引用主题库，根除答案漂移。
- 逐题核查并修复了原题库与模拟卷之间的 **24 处答案/选项不一致**（包括原模拟卷 `es#128 / s-233` 选项 D 文本缺失 bug、白化/爬虫明显错答、`s-239` 实用性概念修正等），完整勘误记录沉淀在 [src/data/errata.json](src/data/errata.json)，界面上可直接点击「已勘误」标签展开查看原差异与修正依据。
- 按原题库 15 题一组的结构整理为 **20 个知识单元**（[src/data/units.ts](src/data/units.ts)），并标注与世赛「人工智能工程」的相关度分级（高相关 10 单元 / 450 题）。

### 2. Dusklight 同款配色与分层毛玻璃
- 单一色相 `--hue: 170` 驱动全站 OKLCH 四层表面、前景文字与语义色；浅色晨雾 + 暗色 `#1e1e1e99` 炭灰 / `#42444a` 冷灰切边 + `saturate(180%)` 分层模糊 + `22px / 28px` 几何大圆角。
- 支持 **浅色晨雾 / 深色暮夜 / 跟随系统** 三档无闪烁切换，1280px 统一版心，寒蝉全圆体与 Maple Mono CN 字体栈（离线自动优雅回退），长列表采用轻量表面护栏保证 60fps 流畅滚动。

### 3. 五大核心模块
- **学习仪表盘（Overview）**：全局刷题覆盖率、世赛高相关 450 题进度、待攻克 / 已沉淀错题统计、20 单元热力掌握矩阵，点击直达对应单元。
- **智能刷题（Practice）**：左侧 20 单元进度目录、题型 / 世赛相关度 / 作答状态多维筛选、**专注单题（支持双套快捷键：`T/F` / `A–E` 与 `1–4(5)` 含小键盘，`Enter` 确认/下一题，`←/→` 切题）** 与 **列表连刷** 双模式、乱序刷题、**跳过已作答（支持自动定位未答题与环绕查漏）**、答对自动跳转、单题重练。
- **题库阅览（Browse）**：直接展示带标准答案的全部 900 题；支持**空格多词 AND 全文检索与关键词高亮**（匹配题干、选项、题号、模拟卷号与勘误说明）、左侧 20 单元分类目录实时计数索引、模拟卷 / 高相关 / 已勘误 / 错题 / 收藏筛选，以及**一键「遮挡答案背题模式」**。
- **错题永久沉淀库（Mistakes）**：
  - **做对绝不自动删除**！待攻克错题（`Active`）连续答对达到设定阈值（可配置 1 / 2 / 3 次或仅手动）自动转入 **「已归档沉淀（Archived）」** 永久留存。
  - 若已归档错题在后续刷题或模拟考中再次做错，自动**回流待攻克**并累加复发次数（`relapseCount`）。
  - 支持单题个人错因笔记、归档库抽查复盘；**非手动点击「永久删除」并二次确认，错题资产永不丢失**。
  - 统一 `questionId` 主键（修复旧版模拟考以时间戳为 key 导致同题重复入库的缺陷）。
- **全真模拟考试（Exam）**：官方 190 题模拟（90 分钟、100 分，判断 0.5 / 单选 0.5 / 多选 1.0）、20 单元分层随机模拟、**自定义专项小测**、考中自动暂存防刷新丢进度、桌面常驻答题卡、交卷按 20 单元薄弱度诊断与错题回顾。
- **独立设置页 & 四档压力模式（Settings & Pressure Mode）**：
  - 集中管理低频开关与数据工具（答对自动下一题与延迟毫秒、错题自动归档阈值、跳过已作答、默认刷题视图、全局快捷键开关、三档主题、本地 JSON 存档导出/导入及旧版 `ai3-save-*.json` 迁移、刷题进度重置）。
  - **四档压力模式（默认关闭）**：通过滑块在 **关闭 / 轻度压力 / 重度压力 / 往死里压力** 间切换，升入「重度压力」与「往死里压力」前均带二次警告确认弹窗；内置 **380 句**不重样洗牌袋语录库（轻度 85 句 / 重度 90 句 / 往死里 205 句）：
    - **轻度压力**：带答案刷题或错题重刷/老错题连错 2 题时，顶部下滑轻提醒胶囊。
    - **重度压力**：同连错触发条件，升级为绯红警示重击条 + 轻抖 + 粗口毒舌嘲讽。
    - **往死里压力**：单题 2 秒倒计时未选出或选错任意 1 题即立刻触发——单波发射 **18–22 条全屏弹幕 + 半透明居中超大字 + 红晕脉冲 + 剧烈屏抖**，并附可选 Web Audio 合成音效；所有视觉层强制 `pointer-events: none`，100% 穿透不挡看题和点击。
- **全局命令面板**：任意页面按 `Ctrl + K` 或 `/` 快速搜题跳转。
- **模块化反调试防护（仅非本地回环域名生效）**：生产域名访问时默认启用 9 项反调试防护（禁右键、禁 F12/调试快捷键、DevTools 断点死循环、控制台刷屏、窗口尺寸差/耗时/Console Getter 三重探针、禁非输入区选中复制、全屏拦截遮罩）；`localhost` / `127.*` / `[::1]` 等本地回环地址自动豁免，所有模块均可在构建前通过 [src/config/anti-debug.ts](src/config/anti-debug.ts) 或 `PUBLIC_AD_*` 环境变量逐项开关，详见 [docs/ANTI_DEBUG.md](docs/ANTI_DEBUG.md)。

### 快捷键速查（智能刷题 / 错题重练 / 模拟考试通用）

| 按键（第一套） | 按键（第二套 · 主键盘 & 小键盘） | 作用 |
|---|---|---|
| `T` / `A` | `1` / `Numpad 1` | 判断选「正确」 / 选择项 A |
| `F` / `B` | `2` / `Numpad 2` | 判断选「错误」 / 选择项 B |
| `C` | `3` / `Numpad 3` | 选择项 C |
| `D` | `4` / `Numpad 4` | 选择项 D |
| `E` | `5` / `Numpad 5` | 选择项 E（多选题 5 选项） |
| `Enter` | `Numpad Enter` | 多选题确认提交 / 已答后进下一题 |
| `←` / `→` | — | 上一题 / 下一题（或下一未答） |
| `M` | — | 模拟考试中标记当前题目 |
| `Ctrl + K` / `/` | — | 全局快速搜题与跳转面板 |

---

## 技术栈与项目结构

- **框架**：Astro 5（纯静态输出）+ Svelte 5（Runes 细粒度响应式）+ TypeScript
- **测试**：Vitest（覆盖判题、计分、分层抽卷、搜索高亮、900 题与 24 处勘误完整性、错题归档沉淀状态机与旧存档迁移）
- **样式**：原生 CSS Design Tokens（[src/styles/tokens.css](src/styles/tokens.css) + [src/styles/global.css](src/styles/global.css)）

```text
.
├── .github/workflows/deploy-pages.yml   # 自动测试、构建并推送 dist/ 到 pages 分支
├── AGENTS.md                            # 独立仓库 AI Agent 操作契约与规范
├── docs/ANTI_DEBUG.md                   # 模块化反调试开关与环境变量配置文档
├── scripts/build-bank.py                # 原始 HTML 解析、勘误合并与完整性校验脚本
├── src/
│   ├── components/                      # AppShell、五大刷题/错题面板、SettingsPanel、PressureOverlay 与 2s 倒计时条
│   ├── config/anti-debug.ts             # 构建前反调试 9 项独立功能开关（默认全开）
│   ├── data/
│   │   ├── errata.json                  # 24 处题库/模拟卷冲突勘误补丁与依据
│   │   ├── pressure-quotes.ts           # 四档压力模式 380 句洗牌袋语录库
│   │   ├── questions.json               # 统一权威 900 题 + 官方模拟卷 190 题 ID 索引
│   │   └── units.ts                     # 20 个知识单元与世赛相关度元数据
│   ├── layouts/BaseLayout.astro         # Dusklight 基础布局、无闪烁主题与反调试挂载
│   ├── lib/                             # 纯 TS 判题/搜索/快捷键/错题状态机/压力引擎/反调试引擎
│   ├── pages/index.astro                # 静态入口页
│   └── styles/                          # Dusklight OKLCH Tokens 与磨砂玻璃样式
├── tests/                               # Vitest 单元测试
└── LICENSE                              # MIT + NO CLAUDE License (MITNC-1.0) 协议
```

---

## 本地开发与构建

环境要求：Node.js `>= 20`、pnpm `>= 9`（推荐使用项目声明的 `pnpm@10`）。

```bash
# 安装依赖
pnpm install

# 启动本地开发服务器（默认 http://127.0.0.1:4321）
pnpm dev

# 运行全部单元测试
pnpm test

# Astro + Svelte + TypeScript 类型检查
pnpm check

# 构建纯静态产物到 dist/
pnpm build

# 本地预览构建产物
pnpm preview
```

---

## 自动构建与部署（Pages Tree）

仓库内置 GitHub Actions 工作流 [.github/workflows/deploy-pages.yml](.github/workflows/deploy-pages.yml)：

1. 每次推送到 `main` 分支（或手动触发 `workflow_dispatch`）时自动执行：
   `pnpm install --frozen-lockfile` → `pnpm test` → `pnpm check` → `pnpm build`。
2. 构建通过后自动写入 `.nojekyll`，并将 `dist/` 纯静态产物强制推送到 **`pages` 分支**（orphan tree，仅保留最新构建树，保持仓库轻盈）。
3. **部署接入**：
   - **EdgeOne Pages / Cloudflare Pages / Netlify / Vercel**：直接关联本仓库的 `pages` 分支作为纯静态产物分支（构建命令留空、发布目录 `/`），根路径 `base: '/'` 开箱即用。
   - **GitHub Pages**：在仓库 `Settings → Pages` 中选择 `Deploy from a branch`，分支选 `pages`、目录选 `/ (root)`，绑定自定义域名即可直接以根路径访问。

---

## 致谢与许可协议

- 原始题库数据整理来源：[`github.com/xxiao1127`](https://github.com/xxiao1127)（免费开源，答案仅供参考，禁止商用或倒卖）。
- 视觉设计体系：[`mcxiaochenn/Dusklight`](https://github.com/mcxiaochenn/Dusklight)。
- 许可协议：本项目采用 **MIT + NO CLAUDE License（MITNC-1.0 / `LicenseRef-MITNC-1.0`）**，详见 [LICENSE](LICENSE)。对除 Excluded Party（Anthropic 及其关联实体/产品）以外的所有个人与组织授予完整 MIT 权限；内置题库数据部分仍请遵守上游原始非倒卖声明。
