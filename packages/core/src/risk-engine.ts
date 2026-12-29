import type { DiffFile, Grade, RiskFinding, Severity } from './types.js'
import { runQualityRules } from './rules/quality-rules.js'
import { runSecurityRules } from './rules/security-rules.js'
import { runSupplyChainRules } from './rules/supply-chain-rules.js'
import type { FindingInput } from './rules/helpers.js'

const SEVERITY_WEIGHT: Record<Severity, number> = {
  critical: 30,
  high: 16,
  medium: 8,
  low: 3,
}

export const SEVERITY_ORDER: Record<Severity, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
}

/**
 * Orchestrate all 24 static risk rules across 6 domains:
 * Security, Supply Chain & Agent Governance, Testing Integrity,
 * AI Shortcuts, Breaking & Data Safety, and Runtime Reliability.
 */
export function runRiskAnalysis(files: DiffFile[]): RiskFinding[] {
  const findings: RiskFinding[] = []
  let seq = 1

  const ctx = {
    emit: (finding: FindingInput) => {
      findings.push({
        id: `R-${String(seq++).padStart(3, '0')}`,
        ...finding,
      })
    },
  }

  let totalCoreLogicAdditions = 0
  let hasEffectiveTestUpdate = false

  for (const file of files) {
    const flaggedPiiLogLines = runSecurityRules(file, ctx)
    runSupplyChainRules(file, ctx)
    const qualitySummary = runQualityRules(file, flaggedPiiLogLines, ctx)

    totalCoreLogicAdditions += qualitySummary.coreLogicAdditions
    if (qualitySummary.hasEffectiveTestUpdate) {
      hasEffectiveTestUpdate = true
    }
  }

  // Cross-file rule #15: Substantial core/API logic added with zero effective test updates
  if (totalCoreLogicAdditions >= 35 && !hasEffectiveTestUpdate) {
    const biggestCoreFile = files
      .filter((f) => f.category === 'core' || f.category === 'api')
      .sort((a, b) => b.additions - a.additions)[0]

    if (biggestCoreFile) {
      ctx.emit({
        ruleId: 'untested-logic-change',
        domain: 'testing',
        severity: 'medium',
        title: 'Core/API logic changed without effective test updates',
        titleZh: '核心/接口逻辑大幅改动但缺少有效测试更新',
        message: `${totalCoreLogicAdditions} lines were added across core/API modules with no effective test additions.`,
        messageZh: `核心业务或 API 模块共新增 ${totalCoreLogicAdditions} 行代码，但本次改动未包含有效的新增测试覆盖。`,
        filePath: biggestCoreFile.path,
        line: biggestCoreFile.hunks[0]?.newStart ?? 1,
        suggestion: 'Add unit or integration tests covering the new logic and failure branches.',
        suggestionZh: '针对新增核心逻辑与异常分支补充对应的单元测试或集成测试。',
      })
    }
  }

  // Sort findings by severity descending, then file path & line
  findings.sort((a, b) => {
    const sevDiff = SEVERITY_ORDER[b.severity] - SEVERITY_ORDER[a.severity]
    if (sevDiff !== 0) return sevDiff
    const fileDiff = a.filePath.localeCompare(b.filePath)
    if (fileDiff !== 0) return fileDiff
    return (a.line ?? 0) - (b.line ?? 0)
  })

  // Annotate each file with its aggregated risk score and max severity
  const findingsByFile = new Map<string, RiskFinding[]>()
  for (const f of findings) {
    const list = findingsByFile.get(f.filePath) ?? []
    list.push(f)
    findingsByFile.set(f.filePath, list)
  }

  for (const file of files) {
    const list = findingsByFile.get(file.path) ?? []
    file.findingsCount = list.length
    let risk = 0
    let maxSev: Severity | null = null
    for (const item of list) {
      risk += SEVERITY_WEIGHT[item.severity]
      if (!maxSev || SEVERITY_ORDER[item.severity] > SEVERITY_ORDER[maxSev]) {
        maxSev = item.severity
      }
    }
    file.riskScore = Math.min(100, risk)
    file.maxSeverity = maxSev
  }

  return findings
}

export function computeOverallHealth(findings: RiskFinding[]): { score: number; grade: Grade } {
  let penalty = 0
  for (const f of findings) {
    penalty += SEVERITY_WEIGHT[f.severity]
  }
  const score =
    penalty === 0 ? 100 : Math.max(5, Math.min(99, Math.round(100 * Math.exp(-penalty / 145))))
  const grade: Grade =
    score >= 88 ? 'A' : score >= 72 ? 'B' : score >= 55 ? 'C' : score >= 38 ? 'D' : 'F'
  return { score, grade }
}
