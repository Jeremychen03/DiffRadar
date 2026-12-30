/**
 * Core domain types for DiffRadar.
 * Shared across @diffradar/core, @diffradar/web (Vue 3), and diffradar (CLI).
 */

export type FileStatus = 'added' | 'modified' | 'deleted' | 'renamed'

export type FileCategory =
  | 'core'
  | 'api'
  | 'ui'
  | 'test'
  | 'config'
  | 'docs'
  | 'other'

export type Severity = 'critical' | 'high' | 'medium' | 'low'

export type Grade = 'A' | 'B' | 'C' | 'D' | 'F'

export type DiffLineType = 'add' | 'del' | 'context'

export interface DiffLine {
  type: DiffLineType
  content: string
  oldLine: number | null
  newLine: number | null
}

export interface DiffHunk {
  header: string
  oldStart: number
  oldLines: number
  newStart: number
  newLines: number
  sectionHeading?: string
  lines: DiffLine[]
}

export interface DiffFile {
  id: string
  path: string
  oldPath: string
  status: FileStatus
  language: string
  category: FileCategory
  isBinary: boolean
  additions: number
  deletions: number
  hunks: DiffHunk[]
  riskScore: number
  maxSeverity: Severity | null
  findingsCount: number
}

export type RiskDomain =
  | 'security'
  | 'supply-chain'
  | 'testing'
  | 'ai-slop'
  | 'breaking'
  | 'reliability'

export type RiskRuleId =
  // Security (13)
  | 'secret-leak'
  | 'sql-injection'
  | 'command-injection'
  | 'xss-dom-sink'
  | 'path-traversal-deser'
  | 'auth-cors-misconfig'
  | 'prompt-injection-unicode'
  | 'pii-sensitive-logging'
  | 'ssrf-risk'
  | 'client-env-secret-leak'
  | 'open-redirect'
  | 'nosql-mass-assignment'
  | 'redos-regex'
  // Supply Chain & Agent Governance (5)
  | 'remote-script-pipe'
  | 'agent-permission-escalation'
  | 'ci-container-hardening'
  | 'sensitive-config-mutation'
  | 'unpinned-dep-or-action'
  // Testing Integrity (3)
  | 'test-file-deleted'
  | 'test-sabotage'
  | 'untested-logic-change'
  // AI Shortcuts & Code Hygiene (5)
  | 'type-safety-bypass'
  | 'unimplemented-stub'
  | 'todo-placeholder'
  | 'debug-leftover'
  | 'dev-bypass-leftover'
  // Breaking & Data Safety (3)
  | 'destructive-migration'
  | 'breaking-export'
  | 'scope-drift'
  // Runtime Reliability (3)
  | 'async-race-hazard'
  | 'empty-catch-block'
  | 'resource-leak-or-hotspot'

export interface RiskFinding {
  id: string
  ruleId: RiskRuleId
  domain: RiskDomain
  severity: Severity
  title: string
  titleZh: string
  message: string
  messageZh: string
  filePath: string
  line: number | null
  snippet?: string
  suggestion: string
  suggestionZh: string
}

export interface GraphNode {
  id: string
  path: string
  label: string
  directory: string
  category: FileCategory
  status: FileStatus
  additions: number
  deletions: number
  riskScore: number
  maxSeverity: Severity | null
  inDegree: number
  outDegree: number
}

export type GraphEdgeKind = 'import' | 'test-covers' | 'shared-module'

export interface GraphEdge {
  id: string
  source: string
  target: string
  kind: GraphEdgeKind
  label?: string
}

export interface ImpactGraph {
  nodes: GraphNode[]
  edges: GraphEdge[]
}

export type CommentTag =
  | 'fix-bug'
  | 'fix-type'
  | 'add-test'
  | 'security'
  | 'simplify'
  | 'note'

export interface ReviewComment {
  id: string
  filePath: string
  line: number | null
  tag: CommentTag
  body: string
  findingId?: string
  createdAt: number
}

export interface RadarMeta {
  title: string
  description?: string
  source: 'sample' | 'github-pr' | 'paste' | 'local-git'
  url?: string
  author?: string
  baseRef?: string
  headRef?: string
  repo?: string
  prNumber?: number
  warnings?: string[]
}

export interface SpecChecklistItem {
  id: string
  text: string
  checkedInSource: boolean
}

export interface AnalyzeOptions {
  ignorePatterns?: string[]
}

export interface RadarSummary {
  filesChanged: number
  additions: number
  deletions: number
  criticalCount: number
  highCount: number
  mediumCount: number
  lowCount: number
  categoryCounts: Record<FileCategory, number>
  domainCounts: Record<RiskDomain, number>
}

export interface RadarReport {
  meta: RadarMeta
  score: number
  grade: Grade
  summary: RadarSummary
  files: DiffFile[]
  findings: RiskFinding[]
  graph: ImpactGraph
  generatedAt: string
}

export type PromptTarget =
  | 'universal'
  | 'claude-code'
  | 'codex'
  | 'antigravity'
  | 'cursor'
  | 'github-pr'

export interface PromptExportOptions {
  target: PromptTarget
  locale?: 'en' | 'zh'
  includeFindings?: boolean
  includeComments?: boolean
  selectedFindingIds?: string[]
}
