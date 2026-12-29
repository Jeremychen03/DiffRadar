import { describe, expect, it } from 'vitest'
import { analyzeDiff } from '../src/analyzer.js'
import { githubFilesToUnifiedDiff, parseGitHubPrUrl, parseGitHubRef } from '../src/github-fetcher.js'
import { SAMPLE_PRESETS } from '../src/samples.js'

describe('analyzeDiff & GitHub helpers', () => {
  it('produces rich reports for all built-in showcase presets', () => {
    for (const preset of SAMPLE_PRESETS) {
      const report = analyzeDiff(preset.rawDiff, preset.meta)
      expect(report.summary.filesChanged).toBeGreaterThanOrEqual(4)
      expect(report.findings.length).toBeGreaterThanOrEqual(3)
      expect(report.score).toBeLessThan(90)
      expect(report.graph.nodes.length).toBe(report.files.length)
    }

    const authReport = analyzeDiff(SAMPLE_PRESETS[0]!.rawDiff, SAMPLE_PRESETS[0]!.meta)
    expect(authReport.graph.edges.length).toBeGreaterThanOrEqual(3)
    expect(authReport.files[0]?.maxSeverity).toBe('critical')
  })

  it('parses GitHub PR, Commit, and Compare URLs and shorthands', () => {
    expect(parseGitHubPrUrl('https://github.com/vuejs/core/pull/12345/files')).toEqual({
      owner: 'vuejs',
      repo: 'core',
      prNumber: 12345,
    })
    expect(parseGitHubRef('vitejs/vite#999')).toEqual({
      kind: 'pr',
      owner: 'vitejs',
      repo: 'vite',
      prNumber: 999,
    })
    expect(parseGitHubRef('https://github.com/vuejs/core/commit/a1b2c3d4')).toEqual({
      kind: 'commit',
      owner: 'vuejs',
      repo: 'core',
      sha: 'a1b2c3d4',
    })
    expect(parseGitHubRef('vuejs/core@deadbeef')).toEqual({
      kind: 'commit',
      owner: 'vuejs',
      repo: 'core',
      sha: 'deadbeef',
    })
    expect(parseGitHubRef('https://github.com/vuejs/core/compare/main...feat/x')).toEqual({
      kind: 'compare',
      owner: 'vuejs',
      repo: 'core',
      base: 'main',
      head: 'feat/x',
    })
    expect(parseGitHubRef('not-a-ref')).toBeNull()
  })

  it('converts GitHub REST file entries into unified diff and tracks omitted patches', () => {
    const { rawDiff, omittedPatches } = githubFilesToUnifiedDiff([
      {
        filename: 'src/index.ts',
        status: 'modified',
        additions: 1,
        deletions: 0,
        patch: '@@ -1,1 +1,2 @@\n export const a = 1\n+export const b = 2',
      },
      {
        filename: 'package-lock.json',
        status: 'modified',
        additions: 900,
        deletions: 400,
      },
    ])
    expect(omittedPatches).toBe(1)
    const report = analyzeDiff(rawDiff)
    expect(report.files).toHaveLength(2)
    expect(report.summary.additions).toBe(1)
  })

  it('respects ignorePatterns and skips minified/generated noise files in risk analysis', () => {
    const raw = `diff --git a/dist/app.min.js b/dist/app.min.js
new file mode 100644
--- /dev/null
+++ b/dist/app.min.js
@@ -0,0 +1,2 @@
+eval("compiled_bundle")
+console.log("x")
diff --git a/src/ignored.snap b/src/ignored.snap
new file mode 100644
--- /dev/null
+++ b/src/ignored.snap
@@ -0,0 +1 @@
+snapshot
`
    const report = analyzeDiff(raw, undefined, { ignorePatterns: ['*.snap'] })
    expect(report.files).toHaveLength(1)
    expect(report.findings).toHaveLength(0)
  })
})
