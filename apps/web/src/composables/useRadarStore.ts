import { computed, ref } from 'vue'
import {
  analyzeDiff,
  buildAgentPrompt,
  buildSpecVerificationPrompt,
  computeOverallHealth,
  estimateTokens,
  fetchGitHubPullRequest,
  SAMPLE_PRESETS,
  SEVERITY_ORDER,
  type CommentTag,
  type FileCategory,
  type PromptTarget,
  type RadarReport,
  type ReviewComment,
  type RiskDomain,
  type Severity,
} from '@diffradar/core'
import { translate, type Locale, type MessageKey } from '../i18n'

export type MainViewMode = 'diff' | 'graph' | 'split'
export type DiffLayoutMode = 'unified' | 'split'
export type FileFilterMode = 'all' | 'risky' | 'unviewed'
export type RightPanelTab = 'risks' | 'spec' | 'comments'
export type SpecItemStatus = 'pending' | 'pass' | 'fail'

interface PersistedDraft {
  comments: ReviewComment[]
  viewedPaths: string[]
  selectedFindingIds: string[]
  dismissedFindingIds?: string[]
  specText?: string
  specStatuses?: Record<string, SpecItemStatus>
}

interface PersistedLayout {
  leftSidebarWidth: number
  rightPanelWidth: number
  graphSplitRatio: number
  diffSplitRatio: number
  codeFontSize: number
  codeWordWrap: boolean
}

const DEFAULT_LAYOUT: PersistedLayout = {
  leftSidebarWidth: 272,
  rightPanelWidth: 356,
  graphSplitRatio: 42,
  diffSplitRatio: 50,
  codeFontSize: 14,
  codeWordWrap: true,
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val))
}

/**
 * Centralized reactive Vue 3 store (singleton composable).
 * Persists inline review notes, viewed-file progress, and finding selections per PR/repo.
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
const isRefreshingLocal = ref(false)

const selectedFilePath = ref<string | null>(report.value.files[0]?.path ?? null)
const highlightLine = ref<number | null>(null)
const mainViewMode = ref<MainViewMode>('diff')
const diffLayoutMode = ref<DiffLayoutMode>('unified')
const isLeftSidebarOpen = ref<boolean>(true)
const isRightPanelOpen = ref<boolean>(true)
const rightPanelTab = ref<RightPanelTab>('risks')

const leftSidebarWidth = ref<number>(DEFAULT_LAYOUT.leftSidebarWidth)
const rightPanelWidth = ref<number>(DEFAULT_LAYOUT.rightPanelWidth)
const graphSplitRatio = ref<number>(DEFAULT_LAYOUT.graphSplitRatio)
const diffSplitRatio = ref<number>(DEFAULT_LAYOUT.diffSplitRatio)
const codeFontSize = ref<number>(DEFAULT_LAYOUT.codeFontSize)
const codeWordWrap = ref<boolean>(DEFAULT_LAYOUT.codeWordWrap)

const searchQuery = ref('')
const activeCategory = ref<FileCategory | 'all'>('all')
const fileFilterMode = ref<FileFilterMode>('all')
const activeSeverityFilter = ref<Severity | 'all'>('all')
const activeDomainFilter = ref<RiskDomain | 'all'>('all')

const comments = ref<ReviewComment[]>([])
const viewedFilePaths = ref<Set<string>>(new Set())
const dismissedFindingIds = ref<Set<string>>(new Set())
const selectedFindingIds = ref<Set<string>>(
  new Set(report.value.findings.filter((f) => f.severity !== 'low').map((f) => f.id)),
)
const specText = ref<string>(report.value.meta.description ?? '')
const specStatuses = ref<Record<string, SpecItemStatus>>({})

const isPromptDrawerOpen = ref(false)
const isImportModalOpen = ref(false)
const isGuideOpen = ref(false)
const isCommandPaletteOpen = ref(false)
const promptTarget = ref<PromptTarget>('universal')
const includeFindingsInPrompt = ref(true)
const includeCommentsInPrompt = ref(true)

const isLoadingPr = ref(false)
const loadError = ref<string | null>(null)

function getDraftStorageKey(r: RadarReport, sampleId: string | null): string {
  if (sampleId) return `diffradar:draft:sample:${sampleId}`
  if (r.meta.repo && r.meta.prNumber) return `diffradar:draft:pr:${r.meta.repo}#${r.meta.prNumber}`
  if (r.meta.url) return `diffradar:draft:url:${r.meta.url}`
  if (r.meta.source === 'local-git' && r.meta.repo) {
    return `diffradar:draft:local:${r.meta.repo}:${r.meta.headRef ?? 'HEAD'}`
  }
  return `diffradar:draft:title:${r.meta.title.slice(0, 60)}`
}

function saveCurrentDraft() {
  if (typeof window === 'undefined') return
  try {
    const key = getDraftStorageKey(report.value, activeSampleId.value)
    const payload: PersistedDraft = {
      comments: comments.value,
      viewedPaths: Array.from(viewedFilePaths.value),
      selectedFindingIds: Array.from(selectedFindingIds.value),
      dismissedFindingIds: Array.from(dismissedFindingIds.value),
      specText: specText.value,
      specStatuses: specStatuses.value,
    }
    window.localStorage.setItem(key, JSON.stringify(payload))
  } catch {
    // Ignore storage quota restrictions
  }
}

function loadDraftForReport(nextReport: RadarReport, sampleId: string | null): PersistedDraft | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(getDraftStorageKey(nextReport, sampleId))
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<PersistedDraft>
    return {
      comments: Array.isArray(parsed.comments) ? parsed.comments : [],
      viewedPaths: Array.isArray(parsed.viewedPaths) ? parsed.viewedPaths : [],
      selectedFindingIds: Array.isArray(parsed.selectedFindingIds) ? parsed.selectedFindingIds : [],
      dismissedFindingIds: Array.isArray(parsed.dismissedFindingIds) ? parsed.dismissedFindingIds : [],
      specText: typeof parsed.specText === 'string' ? parsed.specText : undefined,
      specStatuses:
        parsed.specStatuses && typeof parsed.specStatuses === 'object' ? parsed.specStatuses : {},
    }
  } catch {
    return null
  }
}

function syncHtmlTheme(dark: boolean) {
  if (typeof document === 'undefined') return
  document.documentElement.classList.toggle('dark', dark)
}

function saveLayoutPrefs() {
  if (typeof window === 'undefined') return
  try {
    const payload: PersistedLayout = {
      leftSidebarWidth: leftSidebarWidth.value,
      rightPanelWidth: rightPanelWidth.value,
      graphSplitRatio: graphSplitRatio.value,
      diffSplitRatio: diffSplitRatio.value,
      codeFontSize: codeFontSize.value,
      codeWordWrap: codeWordWrap.value,
    }
    window.localStorage.setItem('diffradar:layout', JSON.stringify(payload))
  } catch {
    // Ignore storage quota restrictions
  }
}

function hydrateLayoutPrefs() {
  if (typeof window === 'undefined') return
  try {
    const raw = window.localStorage.getItem('diffradar:layout')
    if (!raw) return
    const parsed = JSON.parse(raw) as Partial<PersistedLayout>
    if (typeof parsed.leftSidebarWidth === 'number') {
      leftSidebarWidth.value = clamp(Math.round(parsed.leftSidebarWidth), 200, 480)
    }
    if (typeof parsed.rightPanelWidth === 'number') {
      rightPanelWidth.value = clamp(Math.round(parsed.rightPanelWidth), 280, 560)
    }
    if (typeof parsed.graphSplitRatio === 'number') {
      graphSplitRatio.value = clamp(Math.round(parsed.graphSplitRatio), 22, 74)
    }
    if (typeof parsed.diffSplitRatio === 'number') {
      diffSplitRatio.value = clamp(Math.round(parsed.diffSplitRatio), 25, 75)
    }
    if (typeof parsed.codeFontSize === 'number') {
      codeFontSize.value = clamp(Math.round(parsed.codeFontSize), 11, 20)
    }
    if (typeof parsed.codeWordWrap === 'boolean') {
      codeWordWrap.value = parsed.codeWordWrap
    }
  } catch {
    // Ignore malformed saved layout
  }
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
  // Allow explicit URL language deep link (?lang=zh or ?lang=en) from bilingual READMEs
  const initParams = new URLSearchParams(window.location.search)
  const langParam = initParams.get('lang')?.toLowerCase()
  if (langParam === 'zh' || langParam === 'zh-cn') {
    locale.value = 'zh'
    window.localStorage.setItem('diffradar:locale', 'zh')
  } else if (langParam === 'en') {
    locale.value = 'en'
    window.localStorage.setItem('diffradar:locale', 'en')
  }
  syncHtmlTheme(isDark.value)
  hydrateLayoutPrefs()

  // Restore saved draft for initial preset if any exists
  const draft = loadDraftForReport(report.value, activeSampleId.value)
  if (draft) {
    const validPaths = new Set(report.value.files.map((f) => f.path))
    const validFindingIds = new Set(report.value.findings.map((f) => f.id))
    comments.value = draft.comments.filter((c) => validPaths.has(c.filePath))
    viewedFilePaths.value = new Set(draft.viewedPaths.filter((p) => validPaths.has(p)))
    dismissedFindingIds.value = new Set((draft.dismissedFindingIds ?? []).filter((id) => validFindingIds.has(id)))
    if (draft.selectedFindingIds.length > 0) {
      selectedFindingIds.value = new Set(
        draft.selectedFindingIds.filter((id) => validFindingIds.has(id) && !dismissedFindingIds.value.has(id)),
      )
    }
    specText.value = draft.specText !== undefined ? draft.specText : (report.value.meta.description ?? '')
    specStatuses.value = draft.specStatuses ?? {}
  }

  // Keep first-visit auto-opening interactive tour (skip only when landing on a shared deep link)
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
  activeDomainFilter.value = 'all'
  activeCategory.value = 'all'
  fileFilterMode.value = 'all'

  const validPaths = new Set(nextReport.files.map((f) => f.path))
  const validFindingIds = new Set(nextReport.findings.map((f) => f.id))
  const draft = loadDraftForReport(nextReport, sampleId)

  if (draft) {
    comments.value = draft.comments.filter((c) => validPaths.has(c.filePath))
    viewedFilePaths.value = new Set(draft.viewedPaths.filter((p) => validPaths.has(p)))
    dismissedFindingIds.value = new Set((draft.dismissedFindingIds ?? []).filter((id) => validFindingIds.has(id)))
    const restoredFindings = draft.selectedFindingIds.filter(
      (id) => validFindingIds.has(id) && !dismissedFindingIds.value.has(id),
    )
    selectedFindingIds.value =
      restoredFindings.length > 0
        ? new Set(restoredFindings)
        : new Set(
            nextReport.findings
              .filter((f) => f.severity !== 'low' && !dismissedFindingIds.value.has(f.id))
              .map((f) => f.id),
          )
    specText.value = draft.specText !== undefined ? draft.specText : (nextReport.meta.description ?? '')
    specStatuses.value = draft.specStatuses ?? {}
  } else {
    comments.value = []
    viewedFilePaths.value = new Set()
    dismissedFindingIds.value = new Set()
    selectedFindingIds.value = new Set(
      nextReport.findings.filter((f) => f.severity !== 'low').map((f) => f.id),
    )
    specText.value = nextReport.meta.description ?? ''
    specStatuses.value = {}
  }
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

  const applyLocalUpdate = (nextReport: RadarReport) => {
    const prevPath = selectedFilePath.value
    report.value = nextReport
    selectedFindingIds.value = new Set(
      nextReport.findings.filter((f) => f.severity !== 'low').map((f) => f.id),
    )
    if (prevPath && nextReport.files.some((f) => f.path === prevPath)) {
      selectedFilePath.value = prevPath
    } else {
      selectedFilePath.value = nextReport.files[0]?.path ?? null
    }
  }

  const refreshLocalCli = async () => {
    if (!isLocalMode.value) return
    isRefreshingLocal.value = true
    try {
      const res = await fetch('/api/report?refresh=1', { headers: { Accept: 'application/json' } })
      if (!res.ok) return
      const data = (await res.json()) as { report?: RadarReport }
      if (data.report) {
        applyLocalUpdate(data.report)
      }
    } finally {
      isRefreshingLocal.value = false
    }
  }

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
              applyLocalUpdate(payload.report)
            }
          } catch {
            // ignore keepalive heartbeat frames
          }
        }
      }
    } catch {
      // Static browser mode
    }
  }

  const activeFindings = computed(() =>
    report.value.findings.filter((f) => !dismissedFindingIds.value.has(f.id)),
  )

  const activeFileStatsMap = computed(() => {
    const map = new Map<string, { count: number; maxSeverity: Severity | null }>()
    for (const f of activeFindings.value) {
      const entry = map.get(f.filePath) ?? { count: 0, maxSeverity: null }
      entry.count++
      if (!entry.maxSeverity || SEVERITY_ORDER[f.severity] > SEVERITY_ORDER[entry.maxSeverity]) {
        entry.maxSeverity = f.severity
      }
      map.set(f.filePath, entry)
    }
    return map
  })

  const getFileFindingStats = (filePath: string) =>
    activeFileStatsMap.value.get(filePath) ?? { count: 0, maxSeverity: null }

  const filteredFiles = computed(() => {
    const q = searchQuery.value.trim().toLowerCase()
    return report.value.files.filter((file) => {
      if (activeCategory.value !== 'all' && file.category !== activeCategory.value) return false
      const stats = getFileFindingStats(file.path)
      if (fileFilterMode.value === 'risky' && stats.count === 0) return false
      if (fileFilterMode.value === 'unviewed' && viewedFilePaths.value.has(file.path)) return false
      if (activeSeverityFilter.value !== 'all' && stats.maxSeverity !== activeSeverityFilter.value) {
        return false
      }
      if (q && !file.path.toLowerCase().includes(q)) return false
      return true
    })
  })

  const riskyFileCount = computed(
    () => report.value.files.filter((f) => getFileFindingStats(f.path).count > 0).length,
  )
  const unviewedFileCount = computed(() => Math.max(0, report.value.files.length - viewedCount.value))

  const setLeftSidebarWidth = (px: number) => {
    leftSidebarWidth.value = clamp(Math.round(px), 200, 480)
    saveLayoutPrefs()
  }

  const setRightPanelWidth = (px: number) => {
    rightPanelWidth.value = clamp(Math.round(px), 280, 560)
    saveLayoutPrefs()
  }

  const setGraphSplitRatio = (pct: number) => {
    graphSplitRatio.value = clamp(Math.round(pct), 22, 74)
    saveLayoutPrefs()
  }

  const setDiffSplitRatio = (pct: number) => {
    diffSplitRatio.value = clamp(Math.round(pct), 25, 75)
    saveLayoutPrefs()
  }

  const setCodeFontSize = (px: number) => {
    codeFontSize.value = clamp(Math.round(px), 11, 20)
    saveLayoutPrefs()
  }

  const toggleCodeWordWrap = () => {
    codeWordWrap.value = !codeWordWrap.value
    saveLayoutPrefs()
  }

  const resetLayout = () => {
    leftSidebarWidth.value = DEFAULT_LAYOUT.leftSidebarWidth
    rightPanelWidth.value = DEFAULT_LAYOUT.rightPanelWidth
    graphSplitRatio.value = DEFAULT_LAYOUT.graphSplitRatio
    diffSplitRatio.value = DEFAULT_LAYOUT.diffSplitRatio
    codeFontSize.value = DEFAULT_LAYOUT.codeFontSize
    codeWordWrap.value = DEFAULT_LAYOUT.codeWordWrap
    isLeftSidebarOpen.value = true
    isRightPanelOpen.value = true
    saveLayoutPrefs()
  }

  const dismissedFindings = computed(() =>
    report.value.findings.filter((f) => dismissedFindingIds.value.has(f.id)),
  )

  const effectiveHealth = computed(() => computeOverallHealth(activeFindings.value))

  const activeSeverityCounts = computed(() => {
    const counts = { critical: 0, high: 0, medium: 0, low: 0 }
    for (const f of activeFindings.value) {
      counts[f.severity]++
    }
    return counts
  })

  const activeDomainCounts = computed<Record<RiskDomain, number>>(() => {
    const counts: Record<RiskDomain, number> = {
      security: 0,
      'supply-chain': 0,
      testing: 0,
      'ai-slop': 0,
      breaking: 0,
      reliability: 0,
    }
    for (const f of activeFindings.value) {
      counts[f.domain]++
    }
    return counts
  })

  const filteredFindings = computed(() => {
    return activeFindings.value.filter((f) => {
      if (activeSeverityFilter.value !== 'all' && f.severity !== activeSeverityFilter.value) {
        return false
      }
      if (activeDomainFilter.value !== 'all' && f.domain !== activeDomainFilter.value) {
        return false
      }
      return true
    })
  })

  const dismissFinding = (findingId: string) => {
    const nextDismissed = new Set(dismissedFindingIds.value)
    nextDismissed.add(findingId)
    dismissedFindingIds.value = nextDismissed
    if (selectedFindingIds.value.has(findingId)) {
      const nextSel = new Set(selectedFindingIds.value)
      nextSel.delete(findingId)
      selectedFindingIds.value = nextSel
    }
    saveCurrentDraft()
  }

  const restoreFinding = (findingId: string) => {
    const nextDismissed = new Set(dismissedFindingIds.value)
    nextDismissed.delete(findingId)
    dismissedFindingIds.value = nextDismissed
    const target = report.value.findings.find((f) => f.id === findingId)
    if (target && target.severity !== 'low') {
      const nextSel = new Set(selectedFindingIds.value)
      nextSel.add(findingId)
      selectedFindingIds.value = nextSel
    }
    saveCurrentDraft()
  }

  const setSpecText = (value: string) => {
    specText.value = value
    saveCurrentDraft()
  }

  const cycleSpecStatus = (itemId: string) => {
    const cur = specStatuses.value[itemId] ?? 'pending'
    const next: SpecItemStatus = cur === 'pending' ? 'pass' : cur === 'pass' ? 'fail' : 'pending'
    specStatuses.value = { ...specStatuses.value, [itemId]: next }
    saveCurrentDraft()
  }

  const compiledSpecPrompt = computed(() =>
    buildSpecVerificationPrompt(report.value, specText.value, locale.value),
  )

  const specPromptTokenCount = computed(() => estimateTokens(compiledSpecPrompt.value))

  const selectedFile = computed(() => {
    return report.value.files.find((f) => f.path === selectedFilePath.value) ?? report.value.files[0] ?? null
  })

  const viewedCount = computed(() => {
    const existing = new Set(report.value.files.map((f) => f.path))
    let count = 0
    for (const p of viewedFilePaths.value) {
      if (existing.has(p)) count++
    }
    return count
  })

  const isFileViewed = (filePath: string) => viewedFilePaths.value.has(filePath)

  const toggleFileViewed = (filePath: string, advanceToNextUnviewed = false) => {
    const next = new Set(viewedFilePaths.value)
    const becomingViewed = !next.has(filePath)
    if (becomingViewed) next.add(filePath)
    else next.delete(filePath)
    viewedFilePaths.value = next
    saveCurrentDraft()

    if (becomingViewed && advanceToNextUnviewed) {
      const list = filteredFiles.value
      const curIdx = list.findIndex((f) => f.path === filePath)
      const nextUnviewed =
        list.slice(curIdx + 1).find((f) => !next.has(f.path)) ??
        list.find((f) => !next.has(f.path))
      if (nextUnviewed) {
        selectedFilePath.value = nextUnviewed.path
        highlightLine.value = null
      }
    }
  }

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
    saveCurrentDraft()
  }

  const selectAllFindings = () => {
    selectedFindingIds.value = new Set(activeFindings.value.map((f) => f.id))
    saveCurrentDraft()
  }

  const clearSelectedFindings = () => {
    selectedFindingIds.value = new Set()
    saveCurrentDraft()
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
    saveCurrentDraft()
  }

  const removeComment = (commentId: string) => {
    comments.value = comments.value.filter((c) => c.id !== commentId)
    saveCurrentDraft()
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
    isRefreshingLocal,
    selectedFilePath,
    highlightLine,
    mainViewMode,
    diffLayoutMode,
    isLeftSidebarOpen,
    isRightPanelOpen,
    rightPanelTab,
    leftSidebarWidth,
    rightPanelWidth,
    graphSplitRatio,
    diffSplitRatio,
    codeFontSize,
    codeWordWrap,
    searchQuery,
    activeCategory,
    fileFilterMode,
    activeSeverityFilter,
    activeDomainFilter,
    comments,
    viewedFilePaths,
    dismissedFindingIds,
    selectedFindingIds,
    specText,
    specStatuses,
    isPromptDrawerOpen,
    isImportModalOpen,
    isGuideOpen,
    isCommandPaletteOpen,
    promptTarget,
    includeFindingsInPrompt,
    includeCommentsInPrompt,
    isLoadingPr,
    loadError,
    // derived
    filteredFiles,
    activeFindings,
    dismissedFindings,
    effectiveHealth,
    activeSeverityCounts,
    activeDomainCounts,
    filteredFindings,
    selectedFile,
    viewedCount,
    riskyFileCount,
    unviewedFileCount,
    compiledPrompt,
    promptTokenCount,
    promptItemCount,
    compiledSpecPrompt,
    specPromptTokenCount,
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
    refreshLocalCli,
    isFileViewed,
    toggleFileViewed,
    selectFile,
    selectAdjacentFile,
    getFileFindingStats,
    toggleFindingSelection,
    selectAllFindings,
    clearSelectedFindings,
    dismissFinding,
    restoreFinding,
    setSpecText,
    cycleSpecStatus,
    addComment,
    removeComment,
    openGuide,
    closeGuide,
    setLeftSidebarWidth,
    setRightPanelWidth,
    setGraphSplitRatio,
    setDiffSplitRatio,
    setCodeFontSize,
    toggleCodeWordWrap,
    resetLayout,
  }
}
