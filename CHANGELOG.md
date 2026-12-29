# Changelog

All notable changes to **DiffRadar** are documented in this file.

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
