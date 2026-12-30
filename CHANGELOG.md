# Changelog

All notable changes to **DiffRadar** are documented in this file.

## [0.4.0] - 2026-12-30

### Added
- **Expanded Static Risk Engine from 24 → 32 Rules (6 Domains)**:
  - Added `ssrf-risk`, `client-env-secret-leak` (`VITE_*`/`NEXT_PUBLIC_*`/`REACT_APP_*` secret prefixes), `open-redirect`, `nosql-mass-assignment`, `redos-regex`, `unpinned-dep-or-action`, `dev-bypass-leftover` (hardcoded `localhost` / temporary auth bypasses), and cross-file `scope-drift` (PR title vs. runtime diff mismatch).
  - Strengthened `secret-leak` (Stripe Webhook, SendGrid, OpenRouter), `auth-cors-misconfig` (`ignoreExpiration: true`, `algorithms: ['none']`), and `resource-leak-or-hotspot` (unbounded `while(true)`/`for(;;)` loops).
- **Requirement & Spec Check Tab (`SpecCheckPanel.vue`)**:
  - Automatically loads GitHub PR descriptions and extracts interactive `- [ ]` acceptance checklists (persisted per PR in `localStorage`).
  - Zero-API-key 1-click **"Copy Spec Audit Prompt"** + offline **PR Scope Drift** banner.
  - Optional 100% client-side **AI Semantic Spec Audit** supporting Local Ollama (free/offline), OpenAI, DeepSeek, Gemini, and custom OpenAI-compatible endpoints with clickable `file:line` evidence links.
- **1-Click False-Positive Dismiss & Restore** across `RiskPanel` and `DiffViewer` — dynamically recalculates Health Score, updates FileSidebar badges & Risky filters, persists across reloads, and symmetrically re-selects non-low findings on Restore.
- **1-Click GitHub PR Bookmarklet** inside `ImportModal` to open any GitHub PR page straight in DiffRadar.

## [0.3.2] - 2026-12-30

### Added
- **Dedicated `Codex` and `Antigravity` Agent Fix Prompt targets** (`packages/core` + `PromptDrawer.vue`) with bespoke execution/verification templates and unit tests, bringing total export formats to 6 (`Universal MD`, `Claude Code XML`, `Codex`, `Antigravity`, `Cursor / Windsurf`, `GitHub PR Report`).
- **1-click Download (`.md` / `.xml`) button** in `PromptDrawer.vue` alongside Copy Prompt.
- **URL language deep links (`?lang=zh` / `?lang=en`)** so bilingual README links open directly in the matching UI locale.
- **Dedicated localized screenshots** for English and Simplified Chinese READMEs (`docs/preview-zh-dark.png`, `docs/preview-zh-light.png`, `docs/preview-graph.png`, `docs/preview-zh-graph.png`).

### Changed
- Refined Chinese brand tagline from “AI 代码审查 X 光机” to **「AI 代码审查雷达」** for natural Chinese developer ergonomics and clearer alignment with DiffRadar.

## [0.3.1] - 2026-12-30

### Added
- **Visible `Ctrl K` Command Palette trigger button** in the TopBar plus a clickable `Ctrl+K` pill in the FileSidebar footer, making quick search & commands immediately discoverable for every user.

### Fixed
- **Composite search input focus ring alignment**: moved global `:focus-visible` into `@layer base` and added `focus-visible:outline-none` on inner inputs inside rounded search containers (`FileSidebar`, `TopBar`, `CommandPalette`) so keyboard focus shows a single crisp rounded ring instead of an overlapping inner rectangle.

## [0.3.0] - 2026-12-30

### Added
- **4-edge resizable workbench panes (`ResizeHandle.vue`)** with `localStorage` persistence & double-click reset:
  - Left File Sidebar width (`200px–480px`), Right Risk Radar width (`280px–560px`), `Graph + Diff` vertical split height (`22%–74%`), and `Split` side-by-side diff column divider (`25%–75%`).
- **Adjustable code font size (`11px–20px`)** in DiffViewer header (`-` / `14px` / `+`, click to reset, persisted to `localStorage`) + `Ctrl+K` quick actions.
- **Word-level intra-line diff highlighting** layered seamlessly onto Shiki syntax-highlighted tokens (supports both Unified and Split views in Dark and Light themes).
- **Collapsible Left File Sidebar (`[` / `]` Zen Mode)** via SummaryStrip toggle button and keyboard shortcuts.
- **Word-wrap toggle & 1-click Copy File Path** in DiffViewer header.
- **Quick File Sidebar filter pills (`All` / `Risky` / `Unviewed`)** with live counts.
- **Auto-collapse for lockfiles & large generated files** (`package-lock.json`, `pnpm-lock.yaml`, `*.min.js`, `*.snap`, or >900 lines) with 1-click expand and `GEN` badge.

## [0.2.0] - 2026-12-29

### Added
- **Compact collapsible inline risk strips** inside DiffViewer — keeps code reading serene and uninterrupted while still showing every severity/title inline and expanding full fix advice on click.
- **File "Mark viewed" (`v`) + Review Progress bar + automatic `localStorage` draft persistence** — viewed files, inline comments, and finding selections are automatically saved per PR/repo across page reloads.
- **Impact Graph smart noise filter & hover inspector card** — toggle "Focus connected / risky" (auto-enabled on large >10-file PRs) and hover/focus any node to see full path, callers/imports counts, and top findings.
- **Risk Domain filter bar** inside the Risk Radar inspector (`Security`, `Supply Chain`, `Testing`, `AI Shortcuts`, `Breaking`, `Reliability`).
- **`Ctrl+K` / `Cmd+K` Command Palette** — fuzzy jump to any changed file, switch demos, toggle views/themes, or run actions with pure keyboard navigation.
- **In-app `CLI / CI` setup tab** inside ImportModal with 1-click copy for `npx diffradar`, `--watch`, `--ci`, and GitHub Actions YAML.
- **Manual "Refresh local diff" button** in Local Git mode (`GET /api/report?refresh=1`).

## [0.1.0] - 2026-12-29

### Added
- **`@diffradar/core` zero-dependency static engine**:
  - Unified Git Diff parser with automatic language detection and semantic file categorization (`core`, `api`, `ui`, `config`, `test`, `docs`).
  - **24-rule · 6-domain static security & AI audit radar** covering OWASP security (secrets, SQLi, command injection, XSS, path traversal/deserialization, auth/CORS/TLS/crypto, hidden Unicode prompt injection, PII logging), supply-chain & 2026 Agent/MCP permissions, testing integrity, AI shortcuts, destructive migrations & breaking exports, and runtime reliability.
  - Dependency & test-coverage **Impact Graph** builder.
  - **Agent Fix Prompt compiler** targeting Universal Markdown, Claude Code XML, Cursor / Windsurf, and GitHub PR Health Reports with token estimation.
  - Client-side GitHub REST loader supporting **PR**, **Commit**, and **Compare** URLs/shorthands with 15s timeout and omission warnings.
- **`@diffradar/web` Vue 3 + TypeScript + Vite + Tailwind v4 Workbench**:
  - High-contrast Carbon Dark & Swiss Light themes, EN / 简体中文 bilingual UI, Shiki fine-grained JS highlighting (zero WASM).
  - Interactive SVG Impact Graph, Unified/Split diff viewer with inline risk cards and 24×24px touch-safe line commenting.
  - **7-step Interactive Spotlight Beginner PR Guide** (auto-opens on first visit, reopenable anytime via TopBar or `?`).
  - URL deep linking (`?pr=...` / `?demo=...`), 1-click Share Link button, global `.diff`/`.patch` drag-and-drop, and full WCAG keyboard accessibility (focus rings, dialog focus trapping, keyboard-navigable SVG graph).
- **`diffradar` Local CLI & CI Gate**:
  - Scans local tracked diffs AND newly created untracked files (`--staged`, `--base`, `--range`, `--ignore`, `--watch` SSE live reload, `--ci --fail-on`, `--json`).
  - Automated CI & GitHub Pages deployment workflows.
