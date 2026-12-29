import type { DiffFile, DiffLine, RiskFinding } from '../types.js'

export type FindingInput = Omit<RiskFinding, 'id'>

export interface RuleContext {
  emit: (finding: FindingInput) => void
}

const GENERATED_OR_LOCK_REGEX =
  /(?:^|\/)(?:package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?|composer\.lock|Cargo\.lock|poetry\.lock|dist\/|build\/|coverage\/|vendor\/)|(?:\.min\.(?:js|css)|\.bundle\.js|\.map|\.snap|\.d\.ts)$/i

export function isGeneratedOrNoiseFile(filePath: string): boolean {
  return GENERATED_OR_LOCK_REGEX.test(filePath)
}

export function isCommentLine(content: string): boolean {
  const trimmed = content.trim()
  return (
    trimmed.startsWith('//') ||
    trimmed.startsWith('*') ||
    trimmed.startsWith('/*') ||
    trimmed.startsWith('#') ||
    trimmed.startsWith('--')
  )
}

export function isCodeFile(file: DiffFile): boolean {
  return (
    file.category !== 'docs' &&
    !file.isBinary &&
    !isGeneratedOrNoiseFile(file.path) &&
    file.language !== 'markdown' &&
    file.language !== 'text'
  )
}

export function getAllLines(file: DiffFile): DiffLine[] {
  return file.hunks.flatMap((h) => h.lines)
}

export function snippetOf(content: string, maxLen = 120): string {
  return content.trim().slice(0, maxLen)
}
