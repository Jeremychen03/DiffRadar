export interface CharRange {
  start: number
  end: number
}

interface Token {
  text: string
  start: number
  end: number
}

const TOKEN_RE = /\w+|\s+|[^\w\s]+/g

function tokenize(str: string): Token[] {
  const tokens: Token[] = []
  TOKEN_RE.lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = TOKEN_RE.exec(str)) !== null) {
    tokens.push({
      text: match[0],
      start: match.index,
      end: match.index + match[0].length,
    })
  }
  return tokens
}

function mergeRanges(ranges: CharRange[]): CharRange[] {
  if (ranges.length <= 1) return ranges
  const merged: CharRange[] = [{ ...ranges[0]! }]
  for (let i = 1; i < ranges.length; i++) {
    const cur = ranges[i]!
    const prev = merged[merged.length - 1]!
    if (cur.start <= prev.end) {
      prev.end = Math.max(prev.end, cur.end)
    } else {
      merged.push({ ...cur })
    }
  }
  return merged
}

/**
 * Computes GitHub-style intra-line word-level changed character ranges between
 * a paired deleted line and added line using token LCS.
 * Returns empty ranges if lines are too long (minified) or mostly unrelated.
 */
export function computeWordDiffRanges(
  oldLine: string,
  newLine: string,
): { oldRanges: CharRange[]; newRanges: CharRange[] } {
  if (oldLine === newLine || oldLine.length === 0 || newLine.length === 0) {
    return { oldRanges: [], newRanges: [] }
  }
  if (oldLine.length > 600 || newLine.length > 600) {
    return { oldRanges: [], newRanges: [] }
  }

  const a = tokenize(oldLine)
  const b = tokenize(newLine)
  if (a.length > 140 || b.length > 140) {
    return { oldRanges: [], newRanges: [] }
  }

  const n = a.length
  const m = b.length
  // Compact flat Int16Array DP table for LCS
  const stride = m + 1
  const dp = new Int16Array((n + 1) * stride)

  for (let i = n - 1; i >= 0; i--) {
    const aText = a[i]!.text
    const row = i * stride
    const nextRow = (i + 1) * stride
    for (let j = m - 1; j >= 0; j--) {
      if (aText === b[j]!.text) {
        dp[row + j] = dp[nextRow + j + 1]! + 1
      } else {
        const down = dp[nextRow + j]!
        const right = dp[row + j + 1]!
        dp[row + j] = down >= right ? down : right
      }
    }
  }

  const oldMatched = new Uint8Array(n)
  const newMatched = new Uint8Array(m)
  let sharedChars = 0

  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (a[i]!.text === b[j]!.text) {
      oldMatched[i] = 1
      newMatched[j] = 1
      sharedChars += a[i]!.text.length
      i++
      j++
    } else if (dp[(i + 1) * stride + j]! >= dp[i * stride + j + 1]!) {
      i++
    } else {
      j++
    }
  }

  // Skip highlighting if the paired lines share < 25% non-trivial content
  const maxLen = Math.max(oldLine.length, newLine.length)
  if (sharedChars / maxLen < 0.25) {
    return { oldRanges: [], newRanges: [] }
  }

  const oldRaw: CharRange[] = []
  for (let k = 0; k < n; k++) {
    if (!oldMatched[k]) {
      oldRaw.push({ start: a[k]!.start, end: a[k]!.end })
    }
  }

  const newRaw: CharRange[] = []
  for (let k = 0; k < m; k++) {
    if (!newMatched[k]) {
      newRaw.push({ start: b[k]!.start, end: b[k]!.end })
    }
  }

  return {
    oldRanges: mergeRanges(oldRaw),
    newRanges: mergeRanges(newRaw),
  }
}

/**
 * Wraps character ranges inside already-highlighted Shiki HTML without breaking
 * nested <span> tags or HTML entities.
 */
export function applyCharRangesToHtml(
  html: string,
  ranges: CharRange[],
  className: string,
): string {
  if (ranges.length === 0 || !html) return html

  let out = ''
  let plainIdx = 0
  let rangeIdx = 0
  let inMark = false
  let i = 0
  const len = html.length

  const closeMark = () => {
    if (inMark) {
      out += '</mark>'
      inMark = false
    }
  }

  const isHighlighted = (idx: number): boolean => {
    while (rangeIdx < ranges.length && ranges[rangeIdx]!.end <= idx) {
      rangeIdx++
    }
    return rangeIdx < ranges.length && idx >= ranges[rangeIdx]!.start && idx < ranges[rangeIdx]!.end
  }

  while (i < len) {
    const ch = html[i]!

    // Pass HTML tags through verbatim, closing any active <mark> across tag boundaries
    if (ch === '<') {
      closeMark()
      const endTag = html.indexOf('>', i)
      if (endTag === -1) {
        out += html.slice(i)
        break
      }
      out += html.slice(i, endTag + 1)
      i = endTag + 1
      continue
    }

    // Read either an HTML entity (&amp;, &#39;, etc.) or a single visible character
    let token = ch
    let nextI = i + 1
    if (ch === '&') {
      const semi = html.indexOf(';', i + 1)
      if (semi !== -1 && semi - i <= 10) {
        token = html.slice(i, semi + 1)
        nextI = semi + 1
      }
    }

    const shouldMark = isHighlighted(plainIdx)
    if (shouldMark && !inMark) {
      out += `<mark class="${className}">`
      inMark = true
    } else if (!shouldMark && inMark) {
      closeMark()
    }

    out += token
    plainIdx++
    i = nextI
  }

  closeMark()
  return out
}

const LOCKFILE_NAMES = new Set([
  'package-lock.json',
  'pnpm-lock.yaml',
  'yarn.lock',
  'bun.lock',
  'bun.lockb',
  'cargo.lock',
  'poetry.lock',
  'pipfile.lock',
  'composer.lock',
  'gemfile.lock',
  'go.sum',
  'flake.lock',
  'uv.lock',
])

const GENERATED_PATTERNS = [
  /\.min\.(js|mjs|cjs|css)$/i,
  /\.map$/i,
  /\.snap$/i,
  /\.pb\.go$/i,
  /\.generated\.[a-z0-9]+$/i,
  /(^|\/)(dist|build|\.next|out)\//i,
]

export function isGeneratedOrLockfile(filePath: string): boolean {
  const normalized = filePath.replace(/\\/g, '/')
  const baseName = (normalized.split('/').pop() ?? normalized).toLowerCase()
  if (LOCKFILE_NAMES.has(baseName)) return true
  return GENERATED_PATTERNS.some((re) => re.test(normalized))
}
