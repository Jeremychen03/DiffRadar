import type { RadarMeta } from './types.js'

export type ParsedGitHubRef =
  | { kind: 'pr'; owner: string; repo: string; prNumber: number }
  | { kind: 'commit'; owner: string; repo: string; sha: string }
  | { kind: 'compare'; owner: string; repo: string; base: string; head: string }

export interface ParsedGitHubPrRef {
  owner: string
  repo: string
  prNumber: number
}

interface GitHubPrApiResponse {
  title: string
  body?: string | null
  html_url: string
  user?: { login?: string }
  base?: { ref?: string }
  head?: { ref?: string }
}

interface GitHubCommitApiResponse {
  sha: string
  html_url: string
  commit?: { message?: string }
  author?: { login?: string }
  files?: GitHubPrFileItem[]
}

interface GitHubCompareApiResponse {
  html_url?: string
  files?: GitHubPrFileItem[]
}

interface GitHubPrFileItem {
  filename: string
  previous_filename?: string
  status: string
  additions: number
  deletions: number
  patch?: string
}

/**
 * Parse GitHub PR, Commit, or Compare URLs and shorthands:
 * - https://github.com/vuejs/core/pull/16910  or  vuejs/core#16910
 * - https://github.com/vuejs/core/commit/abc1234  or  vuejs/core@abc1234
 * - https://github.com/vuejs/core/compare/main...feat-branch
 */
export function parseGitHubRef(input: string): ParsedGitHubRef | null {
  const trimmed = input.trim()

  const prUrl = /^https?:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/pull\/(\d+)/i.exec(trimmed)
  if (prUrl?.[1] && prUrl[2] && prUrl[3]) {
    return { kind: 'pr', owner: prUrl[1], repo: prUrl[2], prNumber: Number(prUrl[3]) }
  }

  const prShort = /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)#(\d+)$/.exec(trimmed)
  if (prShort?.[1] && prShort[2] && prShort[3]) {
    return { kind: 'pr', owner: prShort[1], repo: prShort[2], prNumber: Number(prShort[3]) }
  }

  const commitUrl = /^https?:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/commit\/([a-f0-9]{7,40})/i.exec(trimmed)
  if (commitUrl?.[1] && commitUrl[2] && commitUrl[3]) {
    return { kind: 'commit', owner: commitUrl[1], repo: commitUrl[2], sha: commitUrl[3] }
  }

  const commitShort = /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)@([a-f0-9]{7,40})$/i.exec(trimmed)
  if (commitShort?.[1] && commitShort[2] && commitShort[3]) {
    return { kind: 'commit', owner: commitShort[1], repo: commitShort[2], sha: commitShort[3] }
  }

  const compareUrl =
    /^https?:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/compare\/([^.\s?#]+)\.\.\.?([^\s?#]+)/i.exec(trimmed)
  if (compareUrl?.[1] && compareUrl[2] && compareUrl[3] && compareUrl[4]) {
    return {
      kind: 'compare',
      owner: compareUrl[1],
      repo: compareUrl[2],
      base: compareUrl[3],
      head: compareUrl[4],
    }
  }

  return null
}

/**
 * Backwards-compatible helper returning PR coordinates when input is a PR URL/shorthand.
 */
export function parseGitHubPrUrl(input: string): ParsedGitHubPrRef | null {
  const parsed = parseGitHubRef(input)
  if (!parsed || parsed.kind !== 'pr') return null
  return { owner: parsed.owner, repo: parsed.repo, prNumber: parsed.prNumber }
}

/**
 * Convert GitHub REST file items into a standard Unified Diff string.
 */
export function githubFilesToUnifiedDiff(items: GitHubPrFileItem[]): {
  rawDiff: string
  omittedPatches: number
} {
  const chunks: string[] = []
  let omittedPatches = 0

  for (const item of items) {
    const oldPath = item.previous_filename ?? item.filename
    const newPath = item.filename
    const header: string[] = [`diff --git a/${oldPath} b/${newPath}`]

    if (item.status === 'added') {
      header.push('new file mode 100644')
      header.push('--- /dev/null')
      header.push(`+++ b/${newPath}`)
    } else if (item.status === 'removed') {
      header.push('deleted file mode 100644')
      header.push(`--- a/${oldPath}`)
      header.push('+++ /dev/null')
    } else if (item.status === 'renamed') {
      header.push(`rename from ${oldPath}`)
      header.push(`rename to ${newPath}`)
      header.push(`--- a/${oldPath}`)
      header.push(`+++ b/${newPath}`)
    } else {
      header.push(`--- a/${oldPath}`)
      header.push(`+++ b/${newPath}`)
    }

    if (item.patch) {
      header.push(item.patch)
    } else if (item.additions === 0 && item.deletions === 0 && item.status !== 'renamed') {
      header.push(`Binary files a/${oldPath} and b/${newPath} differ`)
    } else if (item.additions > 0 || item.deletions > 0) {
      omittedPatches++
    }

    chunks.push(header.join('\n'))
  }

  return { rawDiff: chunks.join('\n'), omittedPatches }
}

export interface FetchGitHubPrResult {
  rawDiff: string
  meta: RadarMeta
}

async function fetchWithTimeout(
  doFetch: typeof fetch,
  url: string,
  headers: Record<string, string>,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await doFetch(url, { headers, signal: controller.signal })
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(`GitHub API request timed out after ${Math.round(timeoutMs / 1000)}s. Check network connectivity and retry.`)
    }
    throw err
  } finally {
    clearTimeout(timer)
  }
}

function handleGitHubHttpError(res: Response, label: string): never {
  if (res.status === 403) {
    throw new Error(
      'GitHub API rate limit reached (60 req/hr unauthenticated). Open Import -> add an optional GitHub Token for 5,000 req/hr.',
    )
  }
  if (res.status === 404) {
    throw new Error(`Not found on GitHub: ${label} (private repositories require a GitHub Token).`)
  }
  throw new Error(`GitHub API error (${res.status}) while loading ${label}.`)
}

/**
 * Fetch a public (or token-authenticated) GitHub Pull Request, Commit, or Compare range via REST API.
 */
export async function fetchGitHubPullRequest(
  urlOrRef: string,
  options?: { token?: string; fetchImpl?: typeof fetch; timeoutMs?: number },
): Promise<FetchGitHubPrResult> {
  const parsed = parseGitHubRef(urlOrRef)
  if (!parsed) {
    throw new Error(
      'Invalid GitHub reference. Supported: PR (owner/repo#123), Commit (owner/repo@sha), or Compare URL.',
    )
  }

  const doFetch = options?.fetchImpl ?? globalThis.fetch
  const timeoutMs = options?.timeoutMs ?? 15_000
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
  }
  if (options?.token?.trim()) {
    headers.Authorization = `Bearer ${options.token.trim()}`
  }

  const warnings: string[] = []

  if (parsed.kind === 'pr') {
    const baseUrl = `https://api.github.com/repos/${parsed.owner}/${parsed.repo}/pulls/${parsed.prNumber}`
    const [prRes, filesRes] = await Promise.all([
      fetchWithTimeout(doFetch, baseUrl, headers, timeoutMs),
      fetchWithTimeout(doFetch, `${baseUrl}/files?per_page=100`, headers, timeoutMs),
    ])

    if (!prRes.ok) handleGitHubHttpError(prRes, `${parsed.owner}/${parsed.repo}#${parsed.prNumber}`)
    if (!filesRes.ok) handleGitHubHttpError(filesRes, `PR #${parsed.prNumber} files`)

    const prData = (await prRes.json()) as GitHubPrApiResponse
    const fileItems = (await filesRes.json()) as GitHubPrFileItem[]
    const { rawDiff, omittedPatches } = githubFilesToUnifiedDiff(fileItems)

    if (fileItems.length >= 100) {
      warnings.push('Showing the first 100 changed files from GitHub API.')
    }
    if (omittedPatches > 0) {
      warnings.push(`${omittedPatches} large/generated file(s) had patch text omitted by GitHub API.`)
    }

    return {
      rawDiff,
      meta: {
        title: prData.title || `${parsed.owner}/${parsed.repo}#${parsed.prNumber}`,
        description: prData.body?.trim() || undefined,
        source: 'github-pr',
        url: prData.html_url || `https://github.com/${parsed.owner}/${parsed.repo}/pull/${parsed.prNumber}`,
        author: prData.user?.login,
        baseRef: prData.base?.ref,
        headRef: prData.head?.ref,
        repo: `${parsed.owner}/${parsed.repo}`,
        prNumber: parsed.prNumber,
        warnings: warnings.length > 0 ? warnings : undefined,
      },
    }
  }

  if (parsed.kind === 'commit') {
    const commitUrl = `https://api.github.com/repos/${parsed.owner}/${parsed.repo}/commits/${parsed.sha}`
    const res = await fetchWithTimeout(doFetch, commitUrl, headers, timeoutMs)
    if (!res.ok) handleGitHubHttpError(res, `${parsed.owner}/${parsed.repo}@${parsed.sha.slice(0, 7)}`)

    const data = (await res.json()) as GitHubCommitApiResponse
    const fileItems = data.files ?? []
    const { rawDiff, omittedPatches } = githubFilesToUnifiedDiff(fileItems)
    if (omittedPatches > 0) {
      warnings.push(`${omittedPatches} large/generated file(s) had patch text omitted by GitHub API.`)
    }

    const commitLines = (data.commit?.message ?? '').split('\n')
    const firstLine = commitLines[0]?.trim()
    const commitBody = commitLines.slice(1).join('\n').trim()
    return {
      rawDiff,
      meta: {
        title: firstLine || `Commit ${parsed.sha.slice(0, 7)}`,
        description: commitBody || undefined,
        source: 'github-pr',
        url: data.html_url || `https://github.com/${parsed.owner}/${parsed.repo}/commit/${parsed.sha}`,
        author: data.author?.login,
        headRef: parsed.sha.slice(0, 7),
        repo: `${parsed.owner}/${parsed.repo}`,
        warnings: warnings.length > 0 ? warnings : undefined,
      },
    }
  }

  // Compare URL
  const compareApi = `https://api.github.com/repos/${parsed.owner}/${parsed.repo}/compare/${encodeURIComponent(parsed.base)}...${encodeURIComponent(parsed.head)}`
  const res = await fetchWithTimeout(doFetch, compareApi, headers, timeoutMs)
  if (!res.ok) handleGitHubHttpError(res, `${parsed.owner}/${parsed.repo} (${parsed.base}...${parsed.head})`)

  const data = (await res.json()) as GitHubCompareApiResponse
  const fileItems = data.files ?? []
  const { rawDiff, omittedPatches } = githubFilesToUnifiedDiff(fileItems)
  if (omittedPatches > 0) {
    warnings.push(`${omittedPatches} large/generated file(s) had patch text omitted by GitHub API.`)
  }

  return {
    rawDiff,
    meta: {
      title: `Compare ${parsed.base}...${parsed.head}`,
      source: 'github-pr',
      url: data.html_url || `https://github.com/${parsed.owner}/${parsed.repo}/compare/${parsed.base}...${parsed.head}`,
      baseRef: parsed.base,
      headRef: parsed.head,
      repo: `${parsed.owner}/${parsed.repo}`,
      warnings: warnings.length > 0 ? warnings : undefined,
    },
  }
}
