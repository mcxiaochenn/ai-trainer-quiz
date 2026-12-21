# AGENTS.md — 人工智能训练师三级刷题系统（Astro + Dusklight）

本文件是面向进入本工程的 AI Agent 与开发者的操作契约。修改代码或构建发布前请先阅读。

## 项目概览与权威入口

| 关注点 | 入口文件 |
|---|---|
| 项目总览、运行命令与 CI 部署 | [README.md](README.md) |
| 单一权威题库与 24 处勘误 | [src/data/questions.json](src/data/questions.json)、[src/data/errata.json](src/data/errata.json)、[scripts/build-bank.py](scripts/build-bank.py) |
| Dusklight 配色与磨砂玻璃令牌（`--hue: 170`） | [src/styles/tokens.css](src/styles/tokens.css)、[src/styles/global.css](src/styles/global.css) |
| 核心纯函数引擎（判题/跳题/搜索/错题归档/快捷键/压力引擎） | [src/lib/quiz-engine.ts](src/lib/quiz-engine.ts)、[src/lib/mistake-engine.ts](src/lib/mistake-engine.ts)、[src/lib/shortcuts.ts](src/lib/shortcuts.ts)、[src/lib/pressure-engine.ts](src/lib/pressure-engine.ts) |
| 设置页与压力模式覆盖层/语录库 | [src/components/SettingsPanel.svelte](src/components/SettingsPanel.svelte)、[src/components/PressureOverlay.svelte](src/components/PressureOverlay.svelte)、[src/data/pressure-quotes.ts](src/data/pressure-quotes.ts) |
| **反调试防护开关与实现** | **[src/config/anti-debug.ts](src/config/anti-debug.ts)**、[src/lib/anti-debug.ts](src/lib/anti-debug.ts)、[docs/ANTI_DEBUG.md](docs/ANTI_DEBUG.md) |
| 自动构建与 Pages Tree 工作流 | [.github/workflows/deploy-pages.yml](.github/workflows/deploy-pages.yml) |

## 核心设计约束

1. **单一事实来源（Single Source of Truth）**：
   - 全站 900 题库与 190 题官方模拟卷统一由 `src/data/questions.json` 驱动，模拟卷以 `officialExamIds` 引用主题库 ID，禁止拆成两套独立题目副本。
   - 修改题库答案口径只改 `src/data/errata.json`，不要手工零散编辑 `questions.json`。
2. **错题永久沉淀原则**：
   - 错题做对**绝不自动删除**；待攻克（`active`）连续答对达标或手动归档后转入永久沉淀（`archived`），后续复错自动回流 `active` 并递增 `relapseCount`，仅显式手动确认删除才物理移除。
3. **双套答题快捷键规范**：
   - 统一由 [src/lib/shortcuts.ts](src/lib/shortcuts.ts) 与 `QuestionCard.svelte`（`enableShortcuts` prop）接管：
     - 第一套：`T` / `F`（判断）、`A–E`（单选/多选）
     - 第二套（主键盘 + 小键盘 Numpad）：`1 / Numpad1 = T 或 A`、`2 / Numpad2 = F 或 B`、`3 / Numpad3 = C`、`4 / Numpad4 = D`、`5 / Numpad5 = E`
     - `Enter / NumpadEnter` 确认多选或已答后跳转下一题；`←` / `→` 切题；输入框聚焦时自动屏蔽单键快捷键。
4. **反调试防护（Anti-Debug Shield）规则**：
   - 配置集中在 **[src/config/anti-debug.ts](src/config/anti-debug.ts)**，9 项功能默认全开，支持构建前直接修改布尔值或通过 `PUBLIC_AD_*` 环境变量逐项开关（完整对照表见 [docs/ANTI_DEBUG.md](docs/ANTI_DEBUG.md)）。
   - **本地回环豁免**：`bypassLocalhost: true` 时，`localhost`、`127.*`、`[::1]`、`0.0.0.0`、`*.localhost` 与 `file:` 自动放行，不会干扰 `pnpm dev`、`pnpm preview` 或浏览器自动化测试。
   - **不要为了修本地测试而私自删掉反调试模块**；如确需在构建中关闭某项，优先改配置或环境变量。
   - `disableSelectionAndCopy` 必须保持放行 `<input>`、`<textarea>`、`<select>` 与 `contentEditable`，确保搜索框和个人笔记可用。

5. **设置页与压力模式规范**：
   - 低频偏好开关（答对自动下一题与延迟、错题自动归档阈值、快捷键总开关、压力模式滑块与音效、本地存档管理）集中收归 [src/components/SettingsPanel.svelte](src/components/SettingsPanel.svelte)。
   - 压力模式默认关闭（`pressureLevel: 0`）；切入 `2`（重度压力）与 `3`（往死里压力）必须经二次确认弹窗。
   - [src/components/PressureOverlay.svelte](src/components/PressureOverlay.svelte) 必须保持全层 `pointer-events: none; user-select: none;`，确保满屏弹幕与半透明居中大字永不遮挡点击或阅读；往死里压力的 2 秒倒计时在切标签页、打开命令面板或聚焦输入框时自动暂停。

## 验证命令

每次代码改动后必须全部通过以下检查：

```bash
pnpm install --frozen-lockfile
pnpm test
pnpm check
pnpm build
```
