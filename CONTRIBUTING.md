# Contributing to DiffRadar

Thank you for your interest in contributing to **DiffRadar**!

## Development Setup

```bash
git clone https://github.com/Jeremychen03/DiffRadar.git
cd DiffRadar
npm install
npm run build
npm run dev
```

## Verification Before Opening a PR

Please run all checks locally before submitting:

```bash
npm run build
npm run typecheck
npm test
```

## Good First Contributions

- Add new deterministic static risk rules in `packages/core/src/risk-engine.ts` with regression tests in `packages/core/test/risk-engine.test.ts`
- Extend import graph resolution in `packages/core/src/graph-builder.ts` for Rust, Go, Java, or Ruby
- Improve keyboard shortcuts or accessibility polish in `apps/web/src/components/`
