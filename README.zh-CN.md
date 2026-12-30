<div align="center">

# DiffRadar

**AI 代码审查雷达 —— 32 条离线静态安全扫描 · 需求核对与范围偏离检查 · 交互式影响面图谱 · 一键导出 Agent 修复指令**

零 API Key · 零后端 · 浏览器 3 秒即用 + 本地 CLI 工作台

<p>
  <a href="./README.md"><strong>English</strong></a> ·
  <strong>简体中文</strong> ·
  <a href="https://jeremychen03.github.io/DiffRadar/?lang=zh"><strong>在线演示站（中文）</strong></a> ·
  <a href="https://jeremychen03.github.io/DiffRadar/?lang=zh&pr=vitejs/vite#24651">一键试测 Vite 真实 PR</a> ·
  <a href="#快速开始">快速开始</a> ·
  <a href="#32-类静态风险雷达规则6-大风险域">32 类静态规则</a>
</p>

<p>
  <img src="https://img.shields.io/badge/License-MIT-10b981?style=flat-square" alt="MIT License" />
  <img src="https://img.shields.io/badge/TypeScript-5.8-3178c6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Vue-3.5-42b883?style=flat-square&logo=vuedotjs&logoColor=white" alt="Vue 3" />
  <img src="https://img.shields.io/badge/离线确定性引擎-无需%20API%20Key-0f172a?style=flat-square" alt="Offline First" />
</p>

<br />

<a href="https://jeremychen03.github.io/DiffRadar/?lang=zh">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/preview-zh-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="./docs/preview-zh-light.png" />
    <img src="./docs/preview-zh-dark.png" alt="DiffRadar 中文工作台界面预览" width="920" />
  </picture>
</a>

</div>

---

## 为什么做 DiffRadar？

现在用 Claude Code、Cursor、Codex、Antigravity 等 AI Agent 几秒就能改动 10 多个文件，**写代码已经不是瓶颈，人工 Review 才是真正的瓶颈**。

原生 `git diff` 只是按字母表平铺的文本墙，极易漏掉 AI 经常悄悄埋下的暗坑（硬编码密钥、`@ts-ignore` / `as any`、`it.skip`、空 `catch {}`、破坏性删导出），审查完还要手动拼文件路径和行号贴回给 AI 改。

**DiffRadar** 用完全离线、零依赖的确定性引擎在 3 秒内解决这些问题：

### 核心特性

- **交互式文件影响面图谱（Impact Graph）**：自动提取改动文件间的 `import` 依赖与测试覆盖连线，用热力色标出风险爆炸半径；内置**「仅看关联/高危」智能降噪**（>10 文件大 PR 自动开启）与**节点悬停详情浮卡**，点击节点直接定位 Diff。
- **32 类全谱系静态安全与 AI 暗坑雷达（无需 LLM API Key）**：毫秒级离线覆盖 **6 大风险域**（新增 SSRF、前端 `VITE_`/`NEXT_PUBLIC_` 密钥泄露、开放重定向、NoSQL/批量赋值、ReDoS、JWT 弱验签、未锁依赖/Action、生产硬编码 `localhost`/旁路、死循环与 PR 范围偏离），提供 **0–100 实时健康度评分（A–F）**、**6 大风险域筛选**、**单条误报一键「忽略/恢复」实时重算分数**与**单行紧凑可折叠行内警告条**。
- **需求与验收核对（`需求核对` Tab · 零 Key + 可选本地 Ollama / BYOK）**：自动拉取 GitHub PR 描述与 `- [ ]` 验收清单，支持离线 **PR 范围偏离（Scope Drift）** 检测与一键复制 **「需求验收 Prompt」**，亦支持完全可选的纯前端直连 AI 语义核查（本地 Ollama / OpenAI / DeepSeek / Gemini）。
- **桌面级 IDE 代码审阅体验**：
  - **词级行内 Diff 高亮**：兼容 Shiki 语法高亮与亮/暗双主题，一眼锁定行内真正修改的词段。
  - **上下左右 4 处边框自由拖拽**：左栏、右栏、`图谱 + Diff` 上下分屏及 `双栏对比` 中缝全部支持鼠标拖拽（双击复原）并持久记忆。
  - **全套高效阅读控件**：代码字号实时调节（`11px–20px`）、自动换行开关、一键复制路径、左右栏一键折叠专注模式（`[` / `]`）、`v` 标记已审 + 进度条 + `localStorage` 草稿自动保存、文件树「有风险 / 未审」筛选、锁文件自动折叠，以及顶栏显眼可达的 **`Ctrl+K` 全局命令面板**。
- **行内批注 → 一键「导出给 Agent」（6 大专属格式 + 一键下载 `.md`/`.xml`）**：悬停代码行即可打标签批注，一键编译为低 Token 修复指令，原生支持 **通用 Markdown**、**Claude Code XML**、**Codex**、**Antigravity**、**Cursor / Windsurf** 与 **GitHub PR 体检报告**。
- **三栖形态 + 新手聚光灯向导**：
  - **纯前端在线版 + 一键 GitHub 书签**：支持粘贴任意公开 **GitHub PR / Commit / Compare** 链接、导入弹窗内置 **GitHub PR 一键跳转书签**（在任意 PR 页点一下直达 DiffRadar）、全局拖放 `.diff`/`.patch` 文件、支持 `?pr=` 与 `?lang=zh/en` 深度分享链接，并内置 3 套高危演示案例与 **7 步交互式 PR 新手向导**（首次自动弹出，随时点「使用向导」或按 `?` 重开）。
  - **本地 CLI 工作台**：在任意本地仓库执行 `npx diffradar`（自动连同 AI 新建的未追踪文件一并扫描），支持 `--watch` 实时热更新、手动刷新本地 Diff 与 `--ignore` 过滤。
  - **CI 风险门禁**：`npx diffradar --ci --fail-on high` 可直接接入 GitHub Actions 拦截高危提交。

<p align="center">
  <a href="https://jeremychen03.github.io/DiffRadar/?lang=zh">
    <img src="./docs/preview-zh-graph.png" alt="DiffRadar 交互式影响面图谱与节点悬停浮卡（中文界面）" width="920" />
  </a>
  <br />
  <sub><em>交互式文件影响面图谱：悬停节点实时高亮上下游依赖链路与风险详情浮卡。</em></sub>
</p>

---

## 快速开始

### 1. 本地仓库一键启动（CLI）

```bash
# 审查当前工作区未提交的改动
npx diffradar

# 实时监听模式：AI Agent 每改一次文件，浏览器面板自动刷新
npx diffradar --watch

# 只看暂存区，或与 main 分支对比
npx diffradar --staged
npx diffradar --base main

# CI 门禁模式（存在 High 或 Critical 风险时返回退出码 1）
npx diffradar --ci --fail-on high
```

### 2. 本地源码启动

```bash
git clone https://github.com/Jeremychen03/DiffRadar.git
cd DiffRadar
npm install
npm run build
npm run dev
```

浏览器打开 `http://localhost:5173`，即可立即体验内置的 3 套演示 PR（AI 鉴权重构暗坑、Vue 3 渲染 XSS、MCP/AGENTS.md 供应链审计），或直接粘贴任意公开 GitHub PR 链接在线透视。

---

## 32 类静态风险雷达规则（6 大风险域）

| 风险域 | 规则 ID | 严重级别 | 检测目标 |
| :--- | :--- | :---: | :--- |
| **安全漏洞** | `secret-leak` | Critical | AWS/GitHub/OpenAI/Anthropic/Gemini/Slack/HF/npm/Stripe Webhook/SendGrid/OpenRouter 密钥、含密码数据库连接串、JWT 明文、私钥块、直接提交真实 `.env` |
| **安全漏洞** | `client-env-secret-leak` | Critical | `VITE_*`、`NEXT_PUBLIC_*`、`REACT_APP_*`、`NUXT_PUBLIC_*` 等公开前端环境变量前缀泄露密钥/密码/Token |
| **安全漏洞** | `ssrf-risk` | Critical | `fetch`/`axios`/`got`/`requests` 直接传入 `req.query/body/params`，或硬编码云元数据地址 `169.254.169.254` |
| **安全漏洞** | `nosql-mass-assignment` | Critical | 原始 `req.body`/`req.query` 透传给 ORM/Mongo `findOne`/`create`/`updateOne`、`Object.assign(..., req.body)`、Mongo `$where` |
| **安全漏洞** | `sql-injection` | Critical | JS/TS 模板字符串拼接 SQL、Python f-string SQL、Prisma `$queryRawUnsafe` |
| **安全漏洞** | `command-injection` | Critical | `eval()`、`new Function()`、动态 `exec`/`execSync`、`shell: true`、Python `subprocess(..., shell=True)` / `os.system` |
| **安全漏洞** | `xss-dom-sink` | Critical / High | `dangerouslySetInnerHTML`、Vue `v-html`、Svelte `{@html}`、`innerHTML`、`document.write`、`javascript:` 伪协议 |
| **安全漏洞** | `open-redirect` | High | `res.redirect(req.query/params/body)` 或前端 `location.href` 直接读取未校验 URL 参数跳转 |
| **安全漏洞** | `redos-regex` | High | 外部输入动态构造 `new RegExp(req.query/body)` 或嵌套量词灾难性回溯正则 |
| **安全漏洞** | `path-traversal-deser` | Critical / High | 外部输入直连 `fs`/`path.join`、Python `pickle.loads` / 不安全 `yaml.load`、PHP `unserialize`、`__proto__` 原型污染 |
| **安全漏洞** | `auth-cors-misconfig` | Critical / High | 关闭 TLS 校验、`jwt.decode()`、`ignoreExpiration: true`、`algorithms: ['none']`、通配 CORS + `credentials: true`、不安全 Cookie、MD5/SHA1/`Math.random()` 凭据 |
| **安全漏洞** | `prompt-injection-unicode` | Critical | 源码或 `AGENTS.md`/`SKILL.md` 中的零宽/双向覆盖隐藏 Unicode 控制字符 |
| **安全漏洞** | `pii-sensitive-logging` | High | 日志或控制台输出密码、Token、Cookie、Authorization 等敏感隐私字段 |
| **供应链/Agent** | `remote-script-pipe` | Critical | `curl \| bash`、`wget \| sh`、PowerShell `iwr \| iex` 未校验远程脚本管道执行 |
| **供应链/Agent** | `agent-permission-escalation` | Critical / High | `Bash(*)`、`enableAllProjectMcpServers: true`、`--yolo`、关闭沙盒、未锁版本 `npx -y` MCP 服务 |
| **供应链/Agent** | `ci-container-hardening` | Critical / High | GitHub Actions `write-all` / `pull_request_target` / 事件插值注入、Dockerfile `USER root`/`chmod 777`、`postinstall` 钩子 |
| **供应链/Agent** | `unpinned-dep-or-action` | High / Medium | `package.json` 使用 `"*"`/`"latest"` 未锁版本依赖，或第三方 GitHub Action 指向可变 `@main`/`@master` 分支 |
| **供应链/Agent** | `sensitive-config-mutation` | High / Medium | CI 工作流、`.mcp.json`、`AGENTS.md`/`SKILL.md`/`.cursorrules`、容器配置及 `package.json` 依赖/脚本改动（自动排除 `.env.example` 与纯版本号升级） |
| **测试完整性** | `test-file-deleted` | Critical | 整份测试文件被直接删除 |
| **测试完整性** | `test-sabotage` | Critical / High | `.skip`/`.only`/`@pytest.mark.skip`/`t.Skip`/`#[ignore]` 或测试断言数量净减少（`>= 2`） |
| **测试完整性** | `untested-logic-change` | Medium | 核心/API 逻辑大幅新增（`>= 35` 行）但无有效测试更新 |
| **AI 偷懒** | `type-safety-bypass` | High | `@ts-ignore`/`@ts-expect-error`/`as any`/`as unknown as`、`eslint/biome/oxlint-disable`、`# type: ignore`、Rust `unsafe` 或关闭 `tsconfig` 严格模式 |
| **AI 偷懒** | `unimplemented-stub` | High | 运行期占位抛错：`throw new Error('Not implemented')`、`NotImplementedError`、`todo!()` |
| **AI 偷懒** | `dev-bypass-leftover` | High / Medium | 生产代码残留硬编码 `http://localhost`/`127.0.0.1` 地址或 `if (true) return` 临时旁路 |
| **AI 偷懒** | `todo-placeholder` | Low | 新增 `TODO` / `FIXME` / `HACK` / `XXX` 标记 |
| **AI 偷懒** | `debug-leftover` | Low | 生产代码残留 `console.log`、`debugger`、`breakpoint()` / `pdb.set_trace()`、`window.alert()` |
| **破坏性变更** | `destructive-migration` | Critical | `DROP TABLE/COLUMN/DATABASE`、`TRUNCATE TABLE`、无 `WHERE` 的 `DELETE FROM`、`--force` 强制重置迁移 |
| **破坏性变更** | `breaking-export` | High / Medium | 移除已有 `export` 导出符号或变更公共函数签名 |
| **破坏性变更** | `scope-drift` | Medium | 声明为 `docs:` / `style:` / `test:` 的 PR 却暗中改动了核心/接口运行时代码 |
| **可靠性** | `async-race-hazard` | High | `.forEach(async ...)` 静默丢 await、`new Promise(async ...)` 反模式、字符串 `setTimeout`/`setInterval` |
| **可靠性** | `empty-catch-block` | Medium | 空 `catch {}`、`.catch(() => {})`、Python `except: pass` 静默吞异常 |
| **可靠性** | `resource-leak-or-hotspot` | High / Medium | 缺少退出条件的 `while(true)`/`for(;;)` 死循环、缺少清理的 `setInterval` / `addEventListener`，或单文件超大改动热点（`>= 220` 行） |

---

## 键盘快捷键

| 快捷键 | 功能 |
| :---: | :--- |
| `j` / `k` | 切换上 / 下一个文件 |
| `v` | 标记当前文件已审并自动跳至下一个未审文件 |
| `[` / `]` | 折叠 / 展开左侧文件栏或右侧风险雷达（专注模式） |
| `Ctrl+K` / `⌘K` | 打开全局命令面板（快搜文件 / 动作 / 字号 / 布局重置） |
| `g` | 切换代码 Diff / 影响面图谱视图 |
| `e` | 打开「导出给 Agent」抽屉 |
| `?` | 随时打开 7 步新手聚光灯向导 |
| `Esc` | 关闭当前弹窗或抽屉 |

---

## 项目架构

项目采用结构清晰、方便二次阅读与贡献的 **npm workspaces + TypeScript Monorepo**：

```text
DiffRadar/
├── packages/core   # @diffradar/core — 零运行时依赖：Diff 解析、32 类风险雷达、影响面图谱、Prompt 与需求核对编译器、GitHub PR 抓取
├── apps/web        # @diffradar/web  — Vue 3 + TypeScript + Vite + Tailwind CSS v4 + Shiki 精简纯 JS 高亮引擎
└── packages/cli    # diffradar       — 零外部依赖 Node CLI（本地服务、SSE 实时监听、ANSI 终端报告、CI 门禁）
```

## 开源协议

[MIT](./LICENSE) © 2026 [Chen Jiayu (Jeremychen03)](https://github.com/Jeremychen03)
