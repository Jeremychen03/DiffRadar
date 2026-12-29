# DiffRadar 代码导读（新手友好版）

这份文档帮你用 5 分钟理清整个 `DiffRadar` Monorepo 的数据流与每个核心文件的职责，方便你随时阅读、二次开发或在面试中清晰讲解。

## 整体数据流

```text
原始 Git Diff（本地 git 命令 / GitHub PR API / 粘贴文本）
        │
        ▼
[1] parseUnifiedDiff()      → 解析出每个 DiffFile 与每一行代码的新旧行号
        │
        ▼
[2] runRiskAnalysis()       → 离线运行 12 条静态安全/AI 暗坑规则，生成 RiskFinding[]
        │
        ▼
[3] buildImpactGraph()      → 提取 import / 测试命名关联，生成依赖拓扑图 nodes + edges
        │
        ▼
[4] analyzeDiff()           → 汇总健康分 (0-100 / A-F) 与统计指标，输出 RadarReport
        │
        ├──▶ packages/cli   → 终端彩色报告 (`--ci`) 或启动本地服务 (`npx diffradar`)
        └──▶ apps/web       → Vue 3 三栏工作台渲染 + 人工行内批注 → buildAgentPrompt()
```

## 目录与文件速查

### 1. `packages/core`（核心引擎，零外部运行时依赖）

- `src/types.ts`：全项目共享的 TypeScript 类型定义（所有数据长什么样都在这里一目了然）。
- `src/diff-parser.ts`：把标准 Unified Git Diff 文本解析成结构化的文件、Hunk 与代码行，同时自动识别编程语言与语义分类（`core` / `api` / `ui` / `test` / `config` / `docs`）。
- `src/risk-engine.ts` 与 `src/rules/`：模块化组织的 **6 大风险域 · 24 条静态安全与 AI 审计规则**（`security-rules.ts`、`supply-chain-rules.ts`、`quality-rules.ts`），不调用大模型、离线毫秒级完成，并计算综合健康评分。
- `src/graph-builder.ts`：从 Diff 中解析 `import` 路径与测试文件命名关联，构建节点与有向边。
- `src/prompt-builder.ts`：把“人工行内批注 + 勾选的静态风险”编译为通用 Markdown、Claude Code XML、Cursor 指令或 GitHub PR 体检表，并估算 Token 数量。
- `src/github-fetcher.ts`：纯前端直接调用 GitHub REST API (`/pulls/:n/files`) 把公开 PR 转成 Unified Diff，避免跨域代理与后端成本。
- `src/samples.ts`：内置的 3 套真实高危演示样例，确保访问网页 3 秒内就能看到完整效果。

### 2. `apps/web`（Vue 3 + TypeScript + Vite + Tailwind v4 工作台）

- `src/composables/useRadarStore.ts`：**整个前端的“唯一状态大脑”**。基于 Vue 3 的 `ref` 和 `computed` 管理当前报告、选中文件、行内批注、筛选条件、明暗主题与中英文切换。打开这一个文件就能看懂全部前端状态流转。
- `src/components/TopBar.vue`：顶部导航、GitHub PR 链接输入框、演示样例切换、导入与导出按钮。
- `src/components/SummaryStrip.vue`：圆形 SVG 健康度仪表盘、严重级别筛选胶囊与视图模式切换（图谱+Diff / 纯 Diff / 纯图谱）。
- `src/components/FileSidebar.vue`：按语义分组、按风险倒序排列的左侧文件树。
- `src/components/ImpactGraph.vue`：手写轻量可交互 SVG 依赖影响面图谱（支持悬停高亮上下游、点击跳转、缩放）。
- `src/components/DiffViewer.vue`：基于 Shiki 精简纯 JS 引擎的代码高亮对比视图（支持单栏/双栏切换、行内嵌入风险告警卡片、悬停代码行点击 `+` 添加批注）。
- `src/components/RiskPanel.vue`：右侧风险雷达勾选清单与人工批注管理面板。
- `src/components/PromptDrawer.vue`：导出给 AI Agent 的指令预览与一键复制抽屉。
- `src/components/ImportModal.vue`：支持 GitHub PR 链接、粘贴原始 Diff、上传 `.diff/.patch` 文件。
- `src/components/GuideOverlay.vue`：零依赖交互式聚光灯新手向导（首次访问自动弹出，支持 PR 入门科普 + 7 步界面高亮导览，随时可从顶部「使用向导」或按 `?` 重开）。

### 3. `packages/cli`（本地命令行与 CI 门禁，零外部运行时依赖）

- `src/git.ts`：通过安全的 `execFileSync('git', ...)` 读取工作区 / `--staged` / `--base` 差异。
- `src/reporter.ts`：输出彩色 ANSI 终端体检报告，并提供 `--ci --fail-on` 退出码门禁判断。
- `src/server.ts`：使用 Node 原生 `http` 模块在 `127.0.0.1` 启动本地工作台，并通过 SSE (`/api/events`) 支持 `--watch` 实时热更新。
- `src/index.ts`：CLI 入口与参数解析。
