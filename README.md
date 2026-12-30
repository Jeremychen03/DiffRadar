<div align="center">

# DiffRadar

**AI Code Review Radar — Visual Diff Workbench, Impact Graph, Spec Audit & 32-Rule Static Security Scanner for Git Diffs and GitHub PRs.**

Zero API keys · Zero backend · Instant Browser Playground + Local CLI

<sub>**AI 代码审查雷达**：32 条离线静态安全扫描 · 需求核对与范围偏离检查 · 交互式影响面图谱 · 一键导出 Claude Code / Codex / Antigravity / Cursor 修复指令 → <a href="./README.zh-CN.md"><strong>阅读完整简体中文文档（含中文界面截图）</strong></a></sub>

<p>
  <strong>English</strong> ·
  <a href="./README.zh-CN.md"><strong>简体中文</strong></a> ·
  <a href="https://jeremychen03.github.io/DiffRadar/?lang=en"><strong>Live Online Demo</strong></a> ·
  <a href="https://jeremychen03.github.io/DiffRadar/?lang=en&pr=vitejs/vite#24651">Try a Real Vite PR</a> ·
  <a href="#quick-start">Quick Start</a> ·
  <a href="#static-risk-rules-32-rules--6-domains">32 Risk Rules</a>
</p>

<p>
  <img src="https://img.shields.io/badge/License-MIT-10b981?style=flat-square" alt="MIT License" />
  <img src="https://img.shields.io/badge/TypeScript-5.8-3178c6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Vue-3.5-42b883?style=flat-square&logo=vuedotjs&logoColor=white" alt="Vue 3" />
  <img src="https://img.shields.io/badge/Offline--First-Zero%20API%20Keys-0f172a?style=flat-square" alt="Offline First" />
</p>

<br />

<a href="https://jeremychen03.github.io/DiffRadar/?lang=en">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/preview-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="./docs/preview-light.png" />
    <img src="./docs/preview-dark.png" alt="DiffRadar Workbench Preview (English)" width="920" />
  </picture>
</a>

</div>

---

## Why DiffRadar?

AI coding agents (Claude Code, Cursor, Codex, Windsurf, Antigravity) can now generate 15-file diffs in seconds — but **human code review has become the bottleneck**.

Plain `git diff` dumps alphabetical walls of text. You miss subtle AI shortcuts (`@ts-ignore`, `as any`, `it.skip`, empty `catch {}`, leaked API keys, silently removed exports) and waste time manually copying line numbers back into your agent prompt.

**DiffRadar** fixes this in 3 seconds — completely offline and deterministic:

- **Instant Impact Graph**: Maps `import` dependencies, test-coverage edges, and blast-radius heat across every changed file. Includes **smart noise reduction** ("Focus connected / risky", auto-enabled on large >10-file PRs) and a floating **Node Inspector card** on hover/focus.
- **Static AI & Security Risk Radar (32 Rules · Zero LLM Keys)**: Deterministic multi-language engine runs **32 rules across 6 risk domains** (Security/OWASP incl. SSRF, `VITE_`/`NEXT_PUBLIC_` secret exposure, Open Redirect, NoSQL/Mass Assignment & ReDoS; Supply Chain & Agent Governance; Testing Integrity; AI Shortcuts; Breaking & PR Scope Drift; Runtime Reliability) with a **live 0–100 Health Score (A–F)**, **6-domain filter pills**, **1-click false-positive Dismiss/Restore** (recalculates health score live), and **compact collapsible inline risk strips**.
- **Requirement & Spec Check (`Spec` Tab — Zero-Key + Optional BYOK / Local Ollama)**: Auto-loads GitHub PR descriptions and `- [ ]` acceptance checklists, runs offline **PR Scope Drift** checks, compiles a 1-click **Zero-Key Spec Audit Prompt**, and offers an optional 100% client-side AI semantic coverage check (Local Ollama, OpenAI, DeepSeek, Gemini, or custom OpenAI-compatible endpoints).
- **IDE-Grade Visual Diff Workbench**:
  - **Word-level intra-line diff highlighting** layered directly onto Shiki syntax tokens (Unified & Split views, Dark & Light themes).
  - **4-edge resizable panes** (left file tree, right risk panel, `Graph + Diff` vertical split, and `Split` diff column seam) with double-click reset and `localStorage` persistence.
  - **Adjustable code font size (`11px–20px`)**, **Word Wrap toggle**, **1-click copy path**, **Zen Mode panel collapse (`[` / `]`)**, **File "Mark viewed" (`v`) + review progress bar + auto-saved review drafts**, **Quick `All / Risky / Unviewed` filters**, **auto-collapsed lockfiles/generated files**, and a discoverable **`Ctrl+K` Command Palette**.
- **1-Click "Export for Agent" (6 Dedicated Formats + `.md`/`.xml` Download)**: Drop inline comments directly on diff lines, check/uncheck radar findings, and compile a token-efficient fix prompt tailored for **Universal Markdown**, **Claude Code XML**, **Codex**, **Antigravity**, **Cursor / Windsurf**, or a **GitHub PR Health Summary**.
- **Zero-Install Browser Mode + 1-Click GitHub Bookmarklet + Local CLI**:
  - Paste any public **GitHub PR, Commit, or Compare URL** (`vuejs/core#16910`, `owner/repo@sha`), use the built-in **1-Click GitHub PR Bookmarklet** inside Import to jump from any GitHub PR page straight to DiffRadar, drag-and-drop `.diff`/`.patch` files, or share direct deep links (`?pr=vitejs/vite#24651`, `?lang=en` / `?lang=zh`).
  - Built-in **7-step Interactive Spotlight Guide** teaches GitHub beginners how PRs work and how to use every panel (auto-opens on first visit, reopen anytime via **Guide** or `?`).
  - Run `npx diffradar` inside your local repo (`--staged`, `--base main`, `--ignore "*.snap"`, `--watch`, `--ci`) — automatically includes untracked new files created by AI agents, plus a manual **Refresh local diff** button!

<p align="center">
  <a href="https://jeremychen03.github.io/DiffRadar/?lang=en">
    <img src="./docs/preview-graph.png" alt="DiffRadar Interactive Impact Graph & Node Inspector (English)" width="920" />
  </a>
  <br />
  <sub><em>Interactive Impact Graph with blast-radius highlighting and floating Node Inspector card.</em></sub>
</p>

---

## Quick Start

### 1. Local Repository Workbench (CLI)

```bash
# Review uncommitted changes in your local git repository
npx diffradar

# Watch live as Claude Code / Cursor / Codex edits files
npx diffradar --watch

# Review only staged changes or compare against main
npx diffradar --staged
npx diffradar --base main

# Run as a CI gate (exits 1 if any High/Critical risk is detected)
npx diffradar --ci --fail-on high
```

### 2. Run Locally from Source

```bash
git clone https://github.com/Jeremychen03/DiffRadar.git
cd DiffRadar
npm install
npm run build
npm run dev
```

Open `http://localhost:5173` — ships with **3 interactive showcase PRs** out of the box (AI Auth Refactor, Vue 3 Dashboard XSS, and MCP / `AGENTS.md` Supply-Chain Audit), plus live GitHub PR URL inspection.

---

## Static Risk Rules (32 Rules · 6 Domains)

| Domain | Rule ID | Severity | What It Catches |
| :--- | :--- | :---: | :--- |
| **Security** | `secret-leak` | Critical | AWS/GitHub/OpenAI/Anthropic/Gemini/Slack/HF/npm/Stripe Webhook/SendGrid/OpenRouter keys, DB URIs w/ passwords, JWT literals, private keys, committed `.env` files |
| **Security** | `client-env-secret-leak` | Critical | `VITE_*`, `NEXT_PUBLIC_*`, `REACT_APP_*`, `NUXT_PUBLIC_*` public frontend env prefixes naming secrets/passwords/tokens |
| **Security** | `ssrf-risk` | Critical | Outbound `fetch`/`axios`/`got`/`requests` using `req.query/body/params`, or cloud metadata `169.254.169.254` literals |
| **Security** | `nosql-mass-assignment` | Critical | Raw `req.body`/`req.query` passed into ORM/Mongo `findOne`/`create`/`updateOne`, `Object.assign(..., req.body)`, Mongo `$where` |
| **Security** | `sql-injection` | Critical | Interpolated/concatenated SQL strings (JS/TS/Python f-strings) & Prisma `$queryRawUnsafe` |
| **Security** | `command-injection` | Critical | `eval()`, `new Function()`, `vm.runInNewContext()`, dynamic `exec`/`execSync`, `shell: true`, Python `subprocess(..., shell=True)` / `os.system` |
| **Security** | `xss-dom-sink` | Critical / High | `dangerouslySetInnerHTML`, Vue `v-html`, Svelte `{@html}`, `innerHTML`, `document.write`, `javascript:` URIs |
| **Security** | `open-redirect` | High | `res.redirect(req.query/params/body)` or client `location.href` from raw URL query parameters |
| **Security** | `redos-regex` | High | Dynamic `new RegExp(req.query/body)` or nested-quantifier regexes susceptible to catastrophic backtracking |
| **Security** | `path-traversal-deser` | Critical / High | User input (`req.params/query/body`) in `fs`/`path.join`, Python `pickle.loads`/`yaml.load` w/o `SafeLoader`, PHP `unserialize`, `__proto__` |
| **Security** | `auth-cors-misconfig` | Critical / High | Disabled TLS (`rejectUnauthorized: false`, `verify=False`), `jwt.decode()`, `ignoreExpiration: true`, `algorithms: ['none']`, wildcard CORS + `credentials: true`, insecure cookies, MD5/SHA1/`Math.random()` tokens |
| **Security** | `prompt-injection-unicode` | Critical | Invisible zero-width & bidirectional Unicode override characters in code or `AGENTS.md` / `SKILL.md` |
| **Security** | `pii-sensitive-logging` | High | Logging passwords, secrets, tokens, cookies, or authorization headers to console/logger |
| **Supply Chain** | `remote-script-pipe` | Critical | `curl \| bash`, `wget \| sh`, PowerShell `iwr \| iex` unverified remote execution |
| **Supply Chain** | `agent-permission-escalation` | Critical / High | `Bash(*)`, `enableAllProjectMcpServers: true`, `--yolo`, `dangerouslyDisableSandbox`, unpinned `npx -y` MCP servers |
| **Supply Chain** | `ci-container-hardening` | Critical / High | GitHub Actions `write-all` / `pull_request_target` / `${{ github.event.* }}` shell injection, Dockerfile `USER root` / `chmod 777`, `package.json` `postinstall` hooks |
| **Supply Chain** | `unpinned-dep-or-action` | High / Medium | Unpinned `"*"`/`"latest"` deps in `package.json` or GitHub Actions pinned to mutable `@main`/`@master` branches |
| **Supply Chain** | `sensitive-config-mutation` | High / Medium | Edits to workflows, `.mcp.json`, `AGENTS.md`/`SKILL.md`/`.cursorrules`, Dockerfiles, or `package.json` deps/scripts (ignores `.env.example` & version bumps) |
| **Testing** | `test-file-deleted` | Critical | Entire test file deleted in the diff |
| **Testing** | `test-sabotage` | Critical / High | `.skip`/`.only`/`@pytest.mark.skip`/`t.Skip`/`#[ignore]`, or net assertion drops (`>= 2`) |
| **Testing** | `untested-logic-change` | Medium | Substantial Core/API additions (`>= 35` lines) with zero effective test additions |
| **AI Shortcuts** | `type-safety-bypass` | High | `@ts-ignore`, `@ts-expect-error`, `as any`, `as unknown as`, `eslint/biome/oxlint-disable`, `# type: ignore`, Rust `unsafe`, or `"strict": false` in `tsconfig.json` |
| **AI Shortcuts** | `unimplemented-stub` | High | Runtime crash stubs: `throw new Error('Not implemented')`, Python `NotImplementedError`, Rust `todo!()` |
| **AI Shortcuts** | `dev-bypass-leftover` | High / Medium | Hardcoded `http://localhost` / `127.0.0.1` endpoints or temporary `if (true) return` bypasses left in production code |
| **AI Shortcuts** | `todo-placeholder` | Low | Newly added `TODO` / `FIXME` / `HACK` / `XXX` markers |
| **AI Shortcuts** | `debug-leftover` | Low | Production `console.log`, `debugger`, Python `breakpoint()` / `pdb.set_trace()`, `window.alert()` |
| **Breaking** | `destructive-migration` | Critical | `DROP TABLE/COLUMN/DATABASE`, `TRUNCATE TABLE`, `DELETE FROM` without `WHERE`, `--force` schema resets |
| **Breaking** | `breaking-export` | High / Medium | Removed exported symbols or mutated public function signatures |
| **Breaking** | `scope-drift` | Medium | Declared `docs:` / `style:` / `test:` PR that unexpectedly mutates core/API runtime source files |
| **Reliability** | `async-race-hazard` | High | `.forEach(async ...)` dropped awaits, `new Promise(async ...)` executor anti-pattern, string `setTimeout`/`setInterval` |
| **Reliability** | `empty-catch-block` | Medium | Empty `catch {}`, `.catch(() => {})`, Python bare `except: pass` |
| **Reliability** | `resource-leak-or-hotspot` | High / Medium | Unbounded `while(true)`/`for(;;)` without exit, uncleaned `setInterval` / UI `addEventListener`, or high-churn hotspots (`>= 220` lines) |

---

## Keyboard Shortcuts

| Key | Action |
| :---: | :--- |
| `j` / `k` | Next / previous file |
| `v` | Mark file viewed & advance to next unviewed |
| `[` / `]` | Collapse / expand Left File Tree or Right Risk Radar |
| `Ctrl+K` / `⌘K` | Open Command Palette (files, actions, font size & layout reset) |
| `g` | Toggle Impact Graph focus |
| `e` | Open Export for Agent drawer |
| `?` | Open 7-step Interactive Guide |
| `Esc` | Close active drawer / modal |

---

## Architecture

DiffRadar is structured as a clean, beginner-friendly **npm workspaces TypeScript monorepo**:

```text
DiffRadar/
├── packages/core   # @diffradar/core — Zero-dependency diff parser, 32 risk rules, graph builder, prompt & spec compiler, GitHub PR fetcher
├── apps/web        # @diffradar/web  — Vue 3 + TypeScript + Vite + Tailwind CSS v4 + Shiki (fine-grained JS engine, zero WASM)
└── packages/cli    # diffradar       — Zero-dependency Node CLI (`--staged`, `--base`, `--watch` SSE live reload, `--ci` gate)
```

---

## Contributing

Contributions, new risk rules, and language parsers are warmly welcome!

```bash
npm install
npm run build
npm test
npm run typecheck
```

## License

[MIT](./LICENSE) © 2026 [Chen Jiayu (Jeremychen03)](https://github.com/Jeremychen03)
