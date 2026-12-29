import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { analyzeDiff } from '@diffradar/core'
import { collectLocalGitDiff } from '../src/git.js'
import { formatTerminalReport, shouldFailCi } from '../src/reporter.js'

const tempDirs: string[] = []

function makeTempGitRepo(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'diffradar-cli-test-'))
  tempDirs.push(dir)
  execFileSync('git', ['init', '-b', 'main'], { cwd: dir, stdio: 'ignore' })
  execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: dir, stdio: 'ignore' })
  execFileSync('git', ['config', 'user.name', 'Test User'], { cwd: dir, stdio: 'ignore' })

  fs.mkdirSync(path.join(dir, 'src'), { recursive: true })
  fs.writeFileSync(path.join(dir, 'src', 'app.ts'), 'export const version = 1\n', 'utf8')
  execFileSync('git', ['add', '.'], { cwd: dir, stdio: 'ignore' })
  execFileSync('git', ['commit', '-m', 'init'], { cwd: dir, stdio: 'ignore' })
  return dir
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe('diffradar CLI git collector & CI reporter', () => {
  it('captures both tracked modifications and newly created untracked AI files', () => {
    const repo = makeTempGitRepo()

    // Modify a tracked file
    fs.writeFileSync(path.join(repo, 'src', 'app.ts'), 'export const version = 2\n', 'utf8')
    // Create a brand-new untracked file containing a risky eval() call
    fs.writeFileSync(
      path.join(repo, 'src', 'ai-helper.ts'),
      "export function run(code: string) {\n  return eval(code)\n}\n",
      'utf8',
    )

    const { rawDiff, meta } = collectLocalGitDiff({ cwd: repo })
    const report = analyzeDiff(rawDiff, meta)

    expect(report.files.map((f) => f.path).sort()).toEqual(['src/ai-helper.ts', 'src/app.ts'])
    expect(report.findings.some((f) => f.ruleId === 'command-injection')).toBe(true)
    expect(shouldFailCi(report, 'high')).toBe(true)
    expect(formatTerminalReport(report)).toContain('DiffRadar')
  })

  it('passes CI gate cleanly when diff has no findings above threshold', () => {
    const repo = makeTempGitRepo()
    fs.writeFileSync(
      path.join(repo, 'src', 'app.ts'),
      'export const version = 2\nexport const name = "diffradar"\n',
      'utf8',
    )

    const { rawDiff, meta } = collectLocalGitDiff({ cwd: repo })
    const report = analyzeDiff(rawDiff, meta)

    expect(report.findings).toHaveLength(0)
    expect(shouldFailCi(report, 'medium')).toBe(false)
  })
})
