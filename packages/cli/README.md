# diffradar

Local CLI, live watch workbench, and CI static risk gate for **[DiffRadar](https://github.com/Jeremychen03/DiffRadar)**.

## Usage

```bash
# Launch visual diff & impact-graph workbench for local uncommitted changes
npx diffradar

# Auto-refresh as Claude Code / Cursor / Codex modifies files
npx diffradar --watch

# Inspect staged changes or compare against main
npx diffradar --staged
npx diffradar --base main

# Run offline static AI risk radar in CI (exits 1 if High/Critical found)
npx diffradar --ci --fail-on high
```

## License

MIT © 2026 Chen Jiayu (Jeremychen03)
