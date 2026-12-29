import { SEVERITY_ORDER, type RadarReport, type Severity } from '@diffradar/core'

const ANSI = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
  gray: '\x1b[90m',
}

function severityColor(sev: Severity): string {
  if (sev === 'critical') return ANSI.red
  if (sev === 'high') return ANSI.yellow
  if (sev === 'medium') return ANSI.cyan
  return ANSI.gray
}

/**
 * Render a clean, scannable ANSI terminal report for local or CI execution.
 */
export function formatTerminalReport(report: RadarReport): string {
  const lines: string[] = []
  const scoreColor =
    report.score >= 85 ? ANSI.green : report.score >= 65 ? ANSI.yellow : ANSI.red

  lines.push('')
  lines.push(
    `${ANSI.bold}DiffRadar${ANSI.reset} ${ANSI.dim}— ${report.meta.title}${ANSI.reset}`,
  )
  lines.push(
    `Health Score: ${scoreColor}${ANSI.bold}${report.score}/100 (Grade ${report.grade})${ANSI.reset}  ` +
      `${ANSI.dim}|${ANSI.reset} Files: ${report.summary.filesChanged}  ` +
      `${ANSI.green}+${report.summary.additions}${ANSI.reset}/${ANSI.red}-${report.summary.deletions}${ANSI.reset}`,
  )
  lines.push(
    `Findings: ${ANSI.red}Critical ${report.summary.criticalCount}${ANSI.reset} · ` +
      `${ANSI.yellow}High ${report.summary.highCount}${ANSI.reset} · ` +
      `${ANSI.cyan}Medium ${report.summary.mediumCount}${ANSI.reset} · ` +
      `${ANSI.gray}Low ${report.summary.lowCount}${ANSI.reset}`,
  )

  if (report.findings.length === 0) {
    lines.push(`${ANSI.green}✓ No static risk signals detected.${ANSI.reset}`)
    lines.push('')
    return lines.join('\n')
  }

  lines.push('')
  for (const f of report.findings) {
    const color = severityColor(f.severity)
    const loc = f.line ? `${f.filePath}:${f.line}` : f.filePath
    lines.push(
      `  ${color}${ANSI.bold}[${f.severity.toUpperCase()}]${ANSI.reset} ${ANSI.dim}[${f.domain}]${ANSI.reset} ${ANSI.bold}${f.title}${ANSI.reset} ${ANSI.dim}(${loc})${ANSI.reset}`,
    )
    lines.push(`    ${ANSI.dim}→ ${f.suggestion}${ANSI.reset}`)
  }

  lines.push('')
  return lines.join('\n')
}

export function shouldFailCi(report: RadarReport, failOn: Severity): boolean {
  const threshold = SEVERITY_ORDER[failOn]
  return report.findings.some((f) => SEVERITY_ORDER[f.severity] >= threshold)
}
