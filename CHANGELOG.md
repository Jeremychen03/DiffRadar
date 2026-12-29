# Changelog

All notable changes to **DiffRadar** are documented in this file.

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
