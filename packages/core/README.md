# @diffradar/core

Zero-dependency TypeScript engine for **[DiffRadar](https://github.com/Jeremychen03/DiffRadar)**:

- `parseUnifiedDiff(rawDiff)` — Unified Git Diff parser with semantic file categorization
- `runRiskAnalysis(files)` — 24 offline deterministic OWASP security, supply-chain, and AI-slop static audit rules across 6 risk domains
- `buildImpactGraph(files)` — File-level import & test-coverage dependency graph
- `buildAgentPrompt(report, comments, options)` — Token-efficient Agent Fix Prompt compiler (Markdown, Claude Code XML, Cursor, GitHub PR Report)
- `fetchGitHubPullRequest(urlOrRef)` — Client-side GitHub PR loader

## Example

```ts
import { analyzeDiff } from '@diffradar/core'

const report = analyzeDiff(rawUnifiedGitDiff, { title: 'feat/auth' })
console.log(report.score, report.grade, report.findings.length)
```

## License

MIT © 2026 Chen Jiayu (Jeremychen03)
