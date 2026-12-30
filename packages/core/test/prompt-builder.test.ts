import { describe, expect, it } from 'vitest'
import { analyzeDiff } from '../src/analyzer.js'
import {
  buildAgentPrompt,
  buildSpecVerificationPrompt,
  estimateTokens,
  extractSpecChecklist,
} from '../src/prompt-builder.js'
import { SAMPLE_PRESETS } from '../src/samples.js'

describe('buildAgentPrompt', () => {
  const report = analyzeDiff(SAMPLE_PRESETS[0]!.rawDiff, SAMPLE_PRESETS[0]!.meta)
  const comments = [
    {
      id: 'C-1',
      filePath: 'src/auth/token.ts',
      line: 16,
      tag: 'security' as const,
      body: 'Remove fallback hardcoded key and throw if JWT_SECRET is missing.',
      createdAt: Date.now(),
    },
  ]

  it('builds concise Markdown prompt with reviewer comments prioritized first', () => {
    const prompt = buildAgentPrompt(report, comments, { target: 'universal', locale: 'en' })
    expect(prompt).toContain('Reviewer Inline Comments')
    expect(prompt).toContain('src/auth/token.ts:16')
    expect(prompt).toContain('Static Risk Radar Findings')
    expect(estimateTokens(prompt)).toBeGreaterThan(30)
  })

  it('builds well-formed XML prompt for Claude Code', () => {
    const xml = buildAgentPrompt(report, comments, { target: 'claude-code', locale: 'zh' })
    expect(xml).toContain('<diffradar_review')
    expect(xml).toContain('<review_comments>')
    expect(xml).toContain('<risk_findings>')
    expect(xml).toContain('</diffradar_review>')
  })

  it('builds GitHub PR summary Markdown table', () => {
    const md = buildAgentPrompt(report, comments, { target: 'github-pr', locale: 'en' })
    expect(md).toContain('### DiffRadar Pull Request Health Report')
    expect(md).toContain('| Health Score |')
  })

  it('builds patch-first execution prompt for Codex', () => {
    const codex = buildAgentPrompt(report, comments, { target: 'codex', locale: 'en' })
    expect(codex).toContain('# Codex Fix Task:')
    expect(codex).toContain('## Scope & Guardrails')
    expect(codex).toContain('## Verification')
    expect(codex).toContain('src/auth/token.ts:16')
  })

  it('builds structured mission brief for Antigravity', () => {
    const agy = buildAgentPrompt(report, comments, { target: 'antigravity', locale: 'zh' })
    expect(agy).toContain('<antigravity_task source="DiffRadar">')
    expect(agy).toContain('<reviewer_directives priority="p0">')
    expect(agy).toContain('<priority_findings>')
    expect(agy).toContain('<acceptance_criteria>')
    expect(agy).toContain('</antigravity_task>')
  })

  it('extracts PR acceptance checklist items and builds zero-key Spec Verification Prompt', () => {
    const items = extractSpecChecklist(report.meta.description ?? '')
    expect(items.length).toBeGreaterThanOrEqual(3)
    expect(items[0]?.checkedInSource).toBe(true)
    expect(items[1]?.checkedInSource).toBe(false)

    const specPrompt = buildSpecVerificationPrompt(report, report.meta.description ?? '', 'zh')
    expect(specPrompt).toContain('需求覆盖度与范围偏离审查任务')
    expect(specPrompt).toContain('signSessionToken')
    expect(specPrompt).toContain('```diff')
  })
})
