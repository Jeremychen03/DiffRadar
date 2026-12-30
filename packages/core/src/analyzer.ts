import { parseUnifiedDiff } from './diff-parser.js'
import { buildImpactGraph } from './graph-builder.js'
import { computeOverallHealth, runRiskAnalysis, SEVERITY_ORDER } from './risk-engine.js'
import type { AnalyzeOptions, FileCategory, RadarMeta, RadarReport, RiskDomain } from './types.js'

const DEFAULT_META: RadarMeta = {
  title: 'Untitled Git Diff',
  source: 'paste',
}

function matchesIgnore(filePath: string, patterns: string[]): boolean {
  const normalized = filePath.toLowerCase()
  return patterns.some((raw) => {
    const pat = raw.trim().toLowerCase()
    if (!pat) return false
    if (pat.startsWith('*.')) {
      return normalized.endsWith(pat.slice(1))
    }
    return normalized.includes(pat)
  })
}

/**
 * Main entry point for DiffRadar static analysis.
 * Takes a raw unified git diff string and produces a complete RadarReport
 * containing parsed files, semantic buckets, 32-rule static risk findings,
 * impact graph, and an overall 0-100 health score.
 */
export function analyzeDiff(
  rawDiff: string,
  meta?: Partial<RadarMeta>,
  options?: AnalyzeOptions,
): RadarReport {
  const parsedFiles = parseUnifiedDiff(rawDiff)
  const ignorePatterns = options?.ignorePatterns ?? []
  const files =
    ignorePatterns.length > 0
      ? parsedFiles.filter((f) => !matchesIgnore(f.path, ignorePatterns))
      : parsedFiles
  const findings = runRiskAnalysis(files, meta)
  const graph = buildImpactGraph(files)
  const { score, grade } = computeOverallHealth(findings)

  // Sort files so reviewers immediately see the riskiest modules first
  files.sort((a, b) => {
    const sevA = a.maxSeverity ? SEVERITY_ORDER[a.maxSeverity] : 0
    const sevB = b.maxSeverity ? SEVERITY_ORDER[b.maxSeverity] : 0
    if (sevB !== sevA) return sevB - sevA
    if (b.riskScore !== a.riskScore) return b.riskScore - a.riskScore
    return b.additions + b.deletions - (a.additions + a.deletions)
  })

  const categoryCounts: Record<FileCategory, number> = {
    core: 0,
    api: 0,
    ui: 0,
    test: 0,
    config: 0,
    docs: 0,
    other: 0,
  }

  let additions = 0
  let deletions = 0
  for (const f of files) {
    additions += f.additions
    deletions += f.deletions
    categoryCounts[f.category]++
  }

  const domainCounts: Record<RiskDomain, number> = {
    security: 0,
    'supply-chain': 0,
    testing: 0,
    'ai-slop': 0,
    breaking: 0,
    reliability: 0,
  }

  let criticalCount = 0
  let highCount = 0
  let mediumCount = 0
  let lowCount = 0
  for (const item of findings) {
    domainCounts[item.domain]++
    if (item.severity === 'critical') criticalCount++
    else if (item.severity === 'high') highCount++
    else if (item.severity === 'medium') mediumCount++
    else lowCount++
  }

  return {
    meta: {
      ...DEFAULT_META,
      ...meta,
    },
    score,
    grade,
    summary: {
      filesChanged: files.length,
      additions,
      deletions,
      criticalCount,
      highCount,
      mediumCount,
      lowCount,
      categoryCounts,
      domainCounts,
    },
    files,
    findings,
    graph,
    generatedAt: new Date().toISOString(),
  }
}
