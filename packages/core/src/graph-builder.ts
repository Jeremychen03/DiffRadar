import type { DiffFile, GraphEdge, GraphNode, ImpactGraph } from './types.js'

const JS_IMPORT_REGEX =
  /(?:import\s+(?:[\s\S]*?\s+from\s+)?|export\s+[\s\S]*?\s+from\s+|require\s*\(\s*)['"]([^'"]+)['"]/g
const PY_IMPORT_REGEX = /^\s*(?:from\s+([A-Za-z0-9_.]+)\s+import|import\s+([A-Za-z0-9_.]+))/

function dirname(filePath: string): string {
  const parts = filePath.split('/')
  parts.pop()
  return parts.join('/')
}

function basename(filePath: string): string {
  return filePath.split('/').pop() ?? filePath
}

function stripExtension(filePath: string): string {
  return filePath.replace(/\.(?:tsx|ts|mts|cts|jsx|js|mjs|cjs|vue|svelte|py|go)$/, '')
}

function normalizePosixPath(pathStr: string): string {
  const parts = pathStr.split('/')
  const stack: string[] = []
  for (const part of parts) {
    if (!part || part === '.') continue
    if (part === '..') {
      stack.pop()
    } else {
      stack.push(part)
    }
  }
  return stack.join('/')
}

function resolveImportTarget(fromPath: string, specifier: string, fileMap: Map<string, DiffFile>): string | null {
  // Handle relative JS/TS/Vue imports (./foo, ../bar/baz)
  if (specifier.startsWith('.')) {
    const baseDir = dirname(fromPath)
    const rawTarget = normalizePosixPath(baseDir ? `${baseDir}/${specifier}` : specifier)
    const withoutJsExt = rawTarget.replace(/\.(?:js|mjs|cjs)$/, '')

    const candidates = [
      rawTarget,
      withoutJsExt,
      `${withoutJsExt}.ts`,
      `${withoutJsExt}.tsx`,
      `${withoutJsExt}.js`,
      `${withoutJsExt}.jsx`,
      `${withoutJsExt}.vue`,
      `${withoutJsExt}/index.ts`,
      `${withoutJsExt}/index.tsx`,
      `${withoutJsExt}/index.js`,
      `${withoutJsExt}/index.vue`,
    ]

    for (const candidate of candidates) {
      const exact = fileMap.get(candidate)
      if (exact) return exact.path
    }
  }

  // Handle alias imports (@/utils/auth, ~/components/Nav) or Python dotted modules
  const cleaned = specifier.replace(/^[@~]\//, '').replace(/\./g, '/')
  if (cleaned.length >= 3) {
    for (const file of fileMap.values()) {
      const noExt = stripExtension(file.path)
      if (noExt.endsWith(`/${cleaned}`) || noExt === cleaned || noExt.endsWith(`/${cleaned}/index`)) {
        return file.path
      }
    }
  }

  return null
}

function extractSpecifiers(file: DiffFile): string[] {
  const specifiers = new Set<string>()
  for (const hunk of file.hunks) {
    for (const line of hunk.lines) {
      if (line.type === 'del') continue
      const text = line.content

      JS_IMPORT_REGEX.lastIndex = 0
      let match: RegExpExecArray | null
      while ((match = JS_IMPORT_REGEX.exec(text)) !== null) {
        if (match[1]) specifiers.add(match[1])
      }

      if (file.language === 'python') {
        const pyMatch = PY_IMPORT_REGEX.exec(text)
        const mod = pyMatch?.[1] ?? pyMatch?.[2]
        if (mod) specifiers.add(mod)
      }
    }
  }
  return Array.from(specifiers)
}

/**
 * Build a file-level dependency & impact graph from changed files.
 * Links direct imports, test-to-source coverage relationships, and blast radius degrees.
 */
export function buildImpactGraph(files: DiffFile[]): ImpactGraph {
  const fileMap = new Map<string, DiffFile>()
  for (const file of files) {
    fileMap.set(file.path, file)
  }

  const nodeMap = new Map<string, GraphNode>()
  for (const file of files) {
    nodeMap.set(file.path, {
      id: file.path,
      path: file.path,
      label: basename(file.path),
      directory: dirname(file.path) || '.',
      category: file.category,
      status: file.status,
      additions: file.additions,
      deletions: file.deletions,
      riskScore: file.riskScore,
      maxSeverity: file.maxSeverity,
      inDegree: 0,
      outDegree: 0,
    })
  }

  const edgeKeys = new Set<string>()
  const edges: GraphEdge[] = []

  const addEdge = (source: string, target: string, kind: GraphEdge['kind'], label?: string) => {
    if (source === target) return
    const key = `${source}->${target}:${kind}`
    if (edgeKeys.has(key)) return
    edgeKeys.add(key)
    edges.push({
      id: `E-${edges.length + 1}`,
      source,
      target,
      kind,
      label,
    })
    const srcNode = nodeMap.get(source)
    const dstNode = nodeMap.get(target)
    if (srcNode) srcNode.outDegree++
    if (dstNode) dstNode.inDegree++
  }

  // 1. Direct import relationships discovered inside diff hunks
  for (const file of files) {
    const specifiers = extractSpecifiers(file)
    for (const spec of specifiers) {
      const target = resolveImportTarget(file.path, spec, fileMap)
      if (target) {
        addEdge(file.path, target, file.category === 'test' ? 'test-covers' : 'import', spec)
      }
    }
  }

  // 2. Implicit test -> source matching by file stem (e.g., auth.test.ts -> auth.ts)
  const nonTestFiles = files.filter((f) => f.category !== 'test')
  for (const testFile of files.filter((f) => f.category === 'test')) {
    const stem = basename(testFile.path)
      .replace(/\.(?:test|spec)\.[a-z0-9]+$/i, '')
      .replace(/_test\.[a-z0-9]+$/i, '')
    if (stem.length < 2) continue

    for (const candidate of nonTestFiles) {
      const candStem = stripExtension(basename(candidate.path))
      if (candStem === stem) {
        addEdge(testFile.path, candidate.path, 'test-covers', 'tests')
      }
    }
  }

  // 3. Shared barrel / module grouping when files share the same non-root directory and have no explicit edge yet
  const byDir = new Map<string, DiffFile[]>()
  for (const file of files) {
    const dir = dirname(file.path)
    if (!dir) continue
    const group = byDir.get(dir) ?? []
    group.push(file)
    byDir.set(dir, group)
  }

  for (const [, group] of byDir) {
    const barrel = group.find((f) => /^index\.[a-z]+$/i.test(basename(f.path)))
    if (barrel) {
      for (const peer of group) {
        if (peer.path !== barrel.path) {
          addEdge(barrel.path, peer.path, 'shared-module', 're-exports')
        }
      }
    }
  }

  const nodes = Array.from(nodeMap.values()).sort((a, b) => {
    if (b.riskScore !== a.riskScore) return b.riskScore - a.riskScore
    return b.inDegree + b.outDegree - (a.inDegree + a.outDegree)
  })

  return { nodes, edges }
}
