import { computed, ref } from 'vue'
import {
  analyzeDiff,
  buildAgentPrompt,
  estimateTokens,
  fetchGitHubPullRequest,
  SAMPLE_PRESETS,
  type CommentTag,
  type FileCategory,
  type PromptTarget,
  type RadarReport,
  type ReviewComment,
  type Severity,
} from '@diffradar/core'
import { translate, type Locale, type MessageKey } from '../i18n'

export type MainViewMode = 'diff' | 'graph' | 'split'
export type DiffLayoutMode = 'unified' | 'split'

/**
 * Centralized reactive Vue 3 store (singleton composable).
 * Clean, transparent state flow without heavy state-management boilerplate.
 */
const locale = ref<Locale>(
  typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en',
)
const isDark = ref<boolean>(true)

const initialPreset = SAMPLE_PRESETS[0]!
const report = ref<RadarReport>(analyzeDiff(initialPreset.rawDiff, initialPreset.meta))
const activeSampleId = ref<string | null>(initialPreset.id)
const isLocalMode = ref(false)
const isWatching = ref(false)

const selectedFilePath = ref<string | null>(report.value.files[0]?.path ?? null)
const highlightLine = ref<number | null>(null)
const mainViewMode = ref<MainViewMode>('diff')
const diffLayoutMode = ref<DiffLayoutMode>('unified')
const isRightPanelOpen = ref<boolean>(true)

const searchQuery = ref('')
const activeCategory = ref<FileCategory | 'all'>('all')
const activeSeverityFilter = ref<Severity | 'all'>('all')

const comments = ref<ReviewComment[]>([])
const selectedFindingIds = ref<Set<string>>(
  new Set(report.value.findings.filter((f) => f.severity !== 'low').map((f) => f.id)),
)

const isPromptDrawerOpen = ref(false)
const isImportModalOpen = ref(false)
const isGuideOpen = ref(false)
const promptTarget = ref<PromptTarget>('universal')
const includeFindingsInPrompt = ref(true)
const includeCommentsInPrompt = ref(true)

const isLoadingPr = ref(false)
const loadError = ref<string | null>(null)

function syncHtmlTheme(dark: boolean) {
  if (typeof document === 'undefined') return
  document.documentElement.classList.toggle('dark', dark)
}

function hydratePreferences() {
  if (typeof window === 'undefined') return
  const savedTheme = window.localStorage.getItem('diffradar:theme')
  if (savedTheme === 'light' || savedTheme === 'dark') {
    isDark.value = savedTheme === 'dark'
  }
  const savedLocale = window.localStorage.getItem('diffradar:locale')
  if (savedLocale === 'en' || savedLocale === 'zh') {
    locale.value = savedLocale
  }
  syncHtmlTheme(isDark.value)

  // Auto-open interactive onboarding tour on very first visit (skip if landing on a shared deep link)
  const params = new URLSearchParams(window.location.search)
  const hasDeepLink = params.has('pr') || params.has('demo')
  if (!hasDeepLink && !window.localStorage.getItem('diffradar:guide-seen')) {
    isGuideOpen.value = true
  }
}

function updateUrlQuery(key: 'pr' | 'demo' | null, value?: string) {
  if (typeof window === 'undefined' || isLocalMode.value) return
  try {
    const url = new URL(window.location.href)
    url.searchParams.delete('pr')
    url.searchParams.delete('demo')
    if (key && value) {
      url.searchParams.set(key, value)
    }
    window.history.replaceState({}, '', url.toString())
  } catch {
    // Ignore restricted history API contexts
  }
}

const openGuide = () => {
  isGuideOpen.value = true
}

const closeGuide = () => {
  isGuideOpen.value = false
  if (typeof window !== 'undefined') {
    window.localStorage.setItem('diffradar:guide-seen', '1')
  }
}

function applyNewReport(nextReport: RadarReport, sampleId: string | null) {
  report.value = nextReport
  activeSampleId.value = sampleId
  selectedFilePath.value = nextReport.files[0]?.path ?? null
  highlightLine.value = null
  activeSeverityFilter.value = 'all'
  activeCategory.value = 'all'
  comments.value = []
  selectedFindingIds.value = new Set(
    nextReport.findings.filter((f) => f.severity !== 'low').map((f) => f.id),
  )
}

export function useRadarStore() {
  const t = (key: MessageKey) => translate(locale.value, key)

  const toggleTheme = () => {
    isDark.value = !isDark.value
    syncHtmlTheme(isDark.value)
    window.localStorage.setItem('diffradar:theme', isDark.value ? 'dark' : 'light')
  }

  const toggleLocale = () => {
    locale.value = locale.value === 'en' ? 'zh' : 'en'
    window.localStorage.setItem('diffradar:locale', locale.value)
  }

  const loadSample = (sampleId: string) => {
    const preset = SAMPLE_PRESETS.find((s) => s.id === sampleId)
    if (!preset) return
    loadError.value = null
    isLocalMode.value = false
    applyNewReport(analyzeDiff(preset.rawDiff, preset.meta), preset.id)
    updateUrlQuery('demo', preset.id)
  }

  const loadRawDiff = (rawDiff: string, title = 'Pasted Git Diff') => {
    loadError.value = null
    const next = analyzeDiff(rawDiff, { title, source: 'paste' })
    if (next.files.length === 0) {
      loadError.value =
        locale.value === 'zh'
          ? '未能解析出有效的 Unified Git Diff，请确认内容包含 diff --git 或 ---/+++ 头部。'
          : 'No valid unified git diff hunks found. Make sure input includes diff --git or ---/+++ headers.'
      return false
    }
    isLocalMode.value = false
    applyNewReport(next, null)
    updateUrlQuery(null)
    return true
  }

  const loadGitHubPr = async (prUrl: string, token?: string) => {
    const trimmed = prUrl.trim()
    if (!trimmed) return false
    isLoadingPr.value = true
    loadError.value = null
    try {
      const { rawDiff, meta } = await fetchGitHubPullRequest(trimmed, { token })
      const next = analyzeDiff(rawDiff, meta)
      isLocalMode.value = false
      applyNewReport(next, null)
      const shortRef =
        meta.repo && meta.prNumber ? `${meta.repo}#${meta.prNumber}` : trimmed
      updateUrlQuery('pr', shortRef)
      return true
    } catch (err) {
      loadError.value = err instanceof Error ? err.message : String(err)
      return false
    } finally {
      isLoadingPr.value = false
    }
  }

  const hydrateFromUrl = async () => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    const prParam = params.get('pr')
    const demoParam = params.get('demo')
    if (prParam) {
      await loadGitHubPr(prParam)
    } else if (demoParam) {
      loadSample(demoParam)
    }
  }

  const getShareUrl = (): string | null => {
    if (typeof window === 'undefined' || isLocalMode.value) return null
    const url = new URL(window.location.href)
    url.searchParams.delete('pr')
    url.searchParams.delete('demo')
    if (report.value.meta.source === 'github-pr') {
      const ref =
        report.value.meta.repo && report.value.meta.prNumber
          ? `${report.value.meta.repo}#${report.value.meta.prNumber}`
          : report.value.meta.url
      if (ref) url.searchParams.set('pr', ref)
    } else if (activeSampleId.value) {
      url.searchParams.set('demo', activeSampleId.value)
    }
    return url.toString()
  }

  /**
   * Detect if served by `npx diffradar` local CLI server and subscribe to live watch updates.
   * Only fetches /api/report when the CLI injects `window.__DIFFRADAR_LOCAL__` (avoids 404/500 console noise on static hosts).
   */
  const tryConnectLocalCli = async () => {
    if (typeof window === 'undefined' || !(window as { __DIFFRADAR_LOCAL__?: boolean }).__DIFFRADAR_LOCAL__) {
      return
    }
    try {
      const res = await fetch('/api/report', { headers: { Accept: 'application/json' } })
      if (!res.ok) return
      const contentType = res.headers.get('content-type') ?? ''
      if (!contentType.includes('application/json')) return
      const data = (await res.json()) as { report?: RadarReport; watch?: boolean }
      if (!data.report) return

      isLocalMode.value = true
      isWatching.value = Boolean(data.watch)
      applyNewReport(data.report, null)

      if (data.watch && typeof EventSource !== 'undefined') {
        const es = new EventSource('/api/events')
        es.onmessage = (event) => {
          try {
            const payload = JSON.parse(event.data) as { report?: RadarReport }
            if (payload.report) {
              const prevPath = selectedFilePath.value
              report.value = payload.report
              selectedFindingIds.value = new Set(
                payload.report.findings.filter((f) => f.severity !== 'low').map((f) => f.id),
              )
              if (prevPath && payload.report.files.some((f) => f.path === prevPath)) {
                selectedFilePath.value = prevPath
              } else {
                selectedFilePath.value = payload.report.files[0]?.path ?? null
              }
            }
          } catch {
            // ignore keepalive heartbeat frames
          }
        }
      }
    } catch {
      // Static browser mode (Vercel / GitHub Pages) — keep showcase sample loaded
    }
  }

  const filteredFiles = computed(() => {
    const q = searchQuery.value.trim().toLowerCase()
    return report.value.files.filter((file) => {
      if (activeCategory.value !== 'all' && file.category !== activeCategory.value) return false
      if (activeSeverityFilter.value !== 'all' && file.maxSeverity !== activeSeverityFilter.value) {
        return false
      }
      if (q && !file.path.toLowerCase().includes(q)) return false
      return true
    })
  })

  const filteredFindings = computed(() => {
    return report.value.findings.filter((f) => {
      if (activeSeverityFilter.value !== 'all' && f.severity !== activeSeverityFilter.value) {
        return false
      }
      return true
    })
  })

  const selectedFile = computed(() => {
    return report.value.files.find((f) => f.path === selectedFilePath.value) ?? report.value.files[0] ?? null
  })

  const selectFile = (filePath: string, line: number | null = null) => {
    selectedFilePath.value = filePath
    highlightLine.value = line
  }

  const selectAdjacentFile = (delta: 1 | -1) => {
    const list = filteredFiles.value
    if (list.length === 0) return
    const idx = list.findIndex((f) => f.path === selectedFilePath.value)
    const nextIdx = idx === -1 ? 0 : (idx + delta + list.length) % list.length
    selectFile(list[nextIdx]!.path, null)
  }

  const toggleFindingSelection = (findingId: string) => {
    const next = new Set(selectedFindingIds.value)
    if (next.has(findingId)) next.delete(findingId)
    else next.add(findingId)
    selectedFindingIds.value = next
  }

  const selectAllFindings = () => {
    selectedFindingIds.value = new Set(report.value.findings.map((f) => f.id))
  }

  const clearSelectedFindings = () => {
    selectedFindingIds.value = new Set()
  }

  const addComment = (payload: {
    filePath: string
    line: number | null
    tag: CommentTag
    body: string
    findingId?: string
  }) => {
    const trimmed = payload.body.trim()
    if (!trimmed) return
    comments.value = [
      ...comments.value,
      {
        id: `C-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        filePath: payload.filePath,
        line: payload.line,
        tag: payload.tag,
        body: trimmed,
        findingId: payload.findingId,
        createdAt: Date.now(),
      },
    ]
  }

  const removeComment = (commentId: string) => {
    comments.value = comments.value.filter((c) => c.id !== commentId)
  }

  const compiledPrompt = computed(() =>
    buildAgentPrompt(report.value, comments.value, {
      target: promptTarget.value,
      locale: locale.value,
      includeFindings: includeFindingsInPrompt.value,
      includeComments: includeCommentsInPrompt.value,
      selectedFindingIds: Array.from(selectedFindingIds.value),
    }),
  )

  const promptTokenCount = computed(() => estimateTokens(compiledPrompt.value))

  const promptItemCount = computed(() => {
    const fCount = includeFindingsInPrompt.value ? selectedFindingIds.value.size : 0
    const cCount = includeCommentsInPrompt.value ? comments.value.length : 0
    return fCount + cCount
  })

  return {
    // state
    locale,
    isDark,
    report,
    activeSampleId,
    isLocalMode,
    isWatching,
    selectedFilePath,
    highlightLine,
    mainViewMode,
    diffLayoutMode,
    isRightPanelOpen,
    searchQuery,
    activeCategory,
    activeSeverityFilter,
    comments,
    selectedFindingIds,
    isPromptDrawerOpen,
    isImportModalOpen,
    isGuideOpen,
    promptTarget,
    includeFindingsInPrompt,
    includeCommentsInPrompt,
    isLoadingPr,
    loadError,
    // derived
    filteredFiles,
    filteredFindings,
    selectedFile,
    compiledPrompt,
    promptTokenCount,
    promptItemCount,
    // actions
    t,
    hydratePreferences,
    toggleTheme,
    toggleLocale,
    loadSample,
    loadRawDiff,
    loadGitHubPr,
    hydrateFromUrl,
    getShareUrl,
    tryConnectLocalCli,
    selectFile,
    selectAdjacentFile,
    toggleFindingSelection,
    selectAllFindings,
    clearSelectedFindings,
    addComment,
    removeComment,
    openGuide,
    closeGuide,
  }
}
