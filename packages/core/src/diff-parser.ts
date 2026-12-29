import type { DiffFile, DiffHunk, DiffLine, FileCategory, FileStatus } from './types.js'

const EXTENSION_LANGUAGE_MAP: Record<string, string> = {
  ts: 'typescript',
  mts: 'typescript',
  cts: 'typescript',
  tsx: 'tsx',
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  jsx: 'jsx',
  vue: 'vue',
  svelte: 'svelte',
  py: 'python',
  go: 'go',
  rs: 'rust',
  java: 'java',
  kt: 'kotlin',
  rb: 'ruby',
  php: 'php',
  cs: 'csharp',
  cpp: 'cpp',
  c: 'c',
  h: 'c',
  css: 'css',
  scss: 'scss',
  html: 'html',
  json: 'json',
  yaml: 'yaml',
  yml: 'yaml',
  toml: 'toml',
  md: 'markdown',
  mdx: 'markdown',
  sh: 'bash',
  bash: 'bash',
  zsh: 'bash',
  sql: 'sql',
  dockerfile: 'dockerfile',
}

/**
 * Infer syntax-highlighting language from file path.
 */
export function detectLanguage(filePath: string): string {
  const lower = filePath.toLowerCase()
  const baseName = lower.split('/').pop() ?? lower

  if (baseName === 'dockerfile' || baseName.startsWith('dockerfile.')) {
    return 'dockerfile'
  }
  if (baseName === 'makefile') {
    return 'makefile'
  }

  const ext = baseName.includes('.') ? baseName.split('.').pop() ?? '' : ''
  return EXTENSION_LANGUAGE_MAP[ext] ?? 'text'
}

/**
 * Group files into intuitive semantic review buckets rather than alphabetical lists.
 */
export function classifyFileCategory(filePath: string): FileCategory {
  const lower = filePath.toLowerCase()
  const baseName = lower.split('/').pop() ?? lower

  if (
    /(^|\/)(__tests__|tests?|spec|e2e)\//.test(lower) ||
    /\.(test|spec)\.[a-z0-9]+$/.test(lower) ||
    /_test\.(go|py|rs)$/.test(lower)
  ) {
    return 'test'
  }

  if (
    /\.(md|mdx|txt|rst)$/.test(lower) ||
    /(^|\/)docs?\//.test(lower) ||
    baseName === 'license' ||
    baseName === 'readme' ||
    baseName === 'changelog'
  ) {
    return 'docs'
  }

  if (
    /(^|\/)\.github\//.test(lower) ||
    baseName.startsWith('.env') ||
    baseName.startsWith('dockerfile') ||
    baseName.endsWith('.json') ||
    baseName.endsWith('.yaml') ||
    baseName.endsWith('.yml') ||
    baseName.endsWith('.toml') ||
    baseName.endsWith('.lock') ||
    /config\.[a-z]+$/.test(baseName) ||
    baseName === '.cursorrules' ||
    baseName.endsWith('.mdc')
  ) {
    return 'config'
  }

  if (
    /(^|\/)(api|routes?|controllers?|endpoints?|handlers?|server|graphql|rpc|middleware)\//.test(
      lower,
    ) ||
    /\.(route|controller|handler|schema)\.[a-z0-9]+$/.test(lower)
  ) {
    return 'api'
  }

  if (
    /\.(vue|tsx|jsx|svelte|css|scss|less|html|svg)$/.test(lower) ||
    /(^|\/)(components?|views?|pages?|layouts?|styles?|ui)\//.test(lower)
  ) {
    return 'ui'
  }

  if (/\.(ts|mts|js|mjs|py|go|rs|java|kt|rb|php|cs|c|cpp|sql)$/.test(lower)) {
    return 'core'
  }

  return 'other'
}

function stripDiffPrefix(rawPath: string): string {
  const cleaned = rawPath.trim().replace(/^"(.*)"$/, '$1')
  if (cleaned === '/dev/null') return cleaned
  return cleaned.replace(/^[ab]\//, '')
}

/**
 * Parse standard Unified Git Diff text into structured DiffFile objects.
 * Supports git diff headers, renames, binary files, added/deleted files,
 * and raw GitHub PR patch fragments.
 */
export function parseUnifiedDiff(rawDiff: string): DiffFile[] {
  const normalized = rawDiff.replace(/\r\n/g, '\n').trim()
  if (!normalized) return []

  const lines = normalized.split('\n')
  const files: DiffFile[] = []

  let currentFile: DiffFile | null = null
  let currentHunk: DiffHunk | null = null
  let oldLineCursor = 0
  let newLineCursor = 0

  const finalizeCurrentFile = () => {
    if (!currentFile) return
    const targetPath = currentFile.path || currentFile.oldPath
    currentFile.path = targetPath
    currentFile.oldPath = currentFile.oldPath || targetPath
    currentFile.id = targetPath
    currentFile.language = detectLanguage(targetPath)
    currentFile.category = classifyFileCategory(targetPath)
    files.push(currentFile)
    currentFile = null
    currentHunk = null
  }

  const createEmptyFile = (oldPath: string, newPath: string): DiffFile => ({
    id: newPath || oldPath,
    path: newPath || oldPath,
    oldPath: oldPath || newPath,
    status: 'modified',
    language: detectLanguage(newPath || oldPath),
    category: classifyFileCategory(newPath || oldPath),
    isBinary: false,
    additions: 0,
    deletions: 0,
    hunks: [],
    riskScore: 0,
    maxSeverity: null,
    findingsCount: 0,
  })

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? ''

    // Standard git diff file boundary: diff --git a/foo b/foo
    if (line.startsWith('diff --git ')) {
      finalizeCurrentFile()
      const match = /^diff --git (?:"?a\/(.+?)"?) (?:"?b\/(.+?)"?)$/.exec(line)
      const oldPath = match?.[1] ?? ''
      const newPath = match?.[2] ?? ''
      currentFile = createEmptyFile(oldPath, newPath)
      continue
    }

    // Handle minimal unified diff without "diff --git" header (e.g., `diff -u` or pasted patches)
    if (line.startsWith('--- ') && !currentFile) {
      const nextLine = lines[i + 1] ?? ''
      if (nextLine.startsWith('+++ ')) {
        const oldRaw = stripDiffPrefix(line.slice(4).split('\t')[0] ?? '')
        const newRaw = stripDiffPrefix(nextLine.slice(4).split('\t')[0] ?? '')
        const status: FileStatus =
          oldRaw === '/dev/null' ? 'added' : newRaw === '/dev/null' ? 'deleted' : 'modified'
        currentFile = createEmptyFile(
          oldRaw === '/dev/null' ? newRaw : oldRaw,
          newRaw === '/dev/null' ? oldRaw : newRaw,
        )
        currentFile.status = status
        i++
        continue
      }
    }

    if (!currentFile) continue

    if (line.startsWith('new file mode ')) {
      currentFile.status = 'added'
      continue
    }
    if (line.startsWith('deleted file mode ')) {
      currentFile.status = 'deleted'
      continue
    }
    if (line.startsWith('rename from ')) {
      currentFile.status = 'renamed'
      currentFile.oldPath = line.slice('rename from '.length).trim()
      continue
    }
    if (line.startsWith('rename to ')) {
      currentFile.status = 'renamed'
      currentFile.path = line.slice('rename to '.length).trim()
      continue
    }
    if (line.startsWith('Binary files ') || line === 'GIT binary patch') {
      currentFile.isBinary = true
      continue
    }

    if (line.startsWith('--- ') && !currentHunk) {
      const raw = stripDiffPrefix(line.slice(4).split('\t')[0] ?? '')
      if (raw === '/dev/null') {
        currentFile.status = 'added'
      } else {
        currentFile.oldPath = raw
      }
      continue
    }

    if (line.startsWith('+++ ') && !currentHunk) {
      const raw = stripDiffPrefix(line.slice(4).split('\t')[0] ?? '')
      if (raw === '/dev/null') {
        currentFile.status = 'deleted'
      } else {
        currentFile.path = raw
      }
      continue
    }

    // Hunk header: @@ -oldStart,oldLines +newStart,newLines @@ optional heading
    if (line.startsWith('@@ ')) {
      const hunkMatch = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(?:\s?(.*))?$/.exec(line)
      if (hunkMatch) {
        const oldStart = Number(hunkMatch[1])
        const oldLines = hunkMatch[2] !== undefined ? Number(hunkMatch[2]) : 1
        const newStart = Number(hunkMatch[3])
        const newLines = hunkMatch[4] !== undefined ? Number(hunkMatch[4]) : 1
        const sectionHeading = hunkMatch[5]?.trim() || undefined

        currentHunk = {
          header: line,
          oldStart,
          oldLines,
          newStart,
          newLines,
          sectionHeading,
          lines: [],
        }
        currentFile.hunks.push(currentHunk)
        oldLineCursor = oldStart
        newLineCursor = newStart
      }
      continue
    }

    if (!currentHunk) continue

    if (line.startsWith('\\ No newline at end of file')) {
      continue
    }

    let diffLine: DiffLine | null = null
    if (line.startsWith('+')) {
      diffLine = {
        type: 'add',
        content: line.slice(1),
        oldLine: null,
        newLine: newLineCursor++,
      }
      currentFile.additions++
    } else if (line.startsWith('-')) {
      diffLine = {
        type: 'del',
        content: line.slice(1),
        oldLine: oldLineCursor++,
        newLine: null,
      }
      currentFile.deletions++
    } else if (line.startsWith(' ') || line === '') {
      diffLine = {
        type: 'context',
        content: line.startsWith(' ') ? line.slice(1) : '',
        oldLine: oldLineCursor++,
        newLine: newLineCursor++,
      }
    }

    if (diffLine) {
      currentHunk.lines.push(diffLine)
    }
  }

  finalizeCurrentFile()
  return files
}
