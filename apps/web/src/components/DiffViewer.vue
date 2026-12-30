<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Columns2,
  Copy,
  EyeOff,
  FileArchive,
  MessageSquarePlus,
  Minus,
  Plus,
  Rows3,
  ShieldAlert,
  Trash2,
  WrapText,
} from 'lucide-vue-next'
import type { CommentTag, DiffFile, DiffLine, RiskFinding, Severity } from '@diffradar/core'
import { useRadarStore } from '../composables/useRadarStore'
import { escapeHtml, highlightLines } from '../utils/highlighter'
import {
  applyCharRangesToHtml,
  computeWordDiffRanges,
  isGeneratedOrLockfile,
  type CharRange,
} from '../utils/wordDiff'
import ResizeHandle from './ResizeHandle.vue'

const store = useRadarStore()
const scrollContainer = ref<HTMLElement | null>(null)
const splitBodyRef = ref<HTMLElement | null>(null)

const highlightedMap = ref<Record<string, string>>({})
const expandedFindingIds = ref<Set<string>>(new Set())
const expandedGeneratedPaths = ref<Set<string>>(new Set())
const copiedPath = ref(false)
const composerTarget = ref<{ filePath: string; line: number; key: string } | null>(null)
const composerTag = ref<CommentTag>('fix-bug')
const composerBody = ref('')

let splitDragStartRatio = 50
let splitDragContainerWidth = 800

function onSplitDragStart() {
  splitDragStartRatio = store.diffSplitRatio.value
  splitDragContainerWidth = Math.max(320, splitBodyRef.value?.clientWidth ?? 800)
}

function onSplitDragDelta(deltaPx: number) {
  const deltaPct = (deltaPx / splitDragContainerWidth) * 100
  store.setDiffSplitRatio(splitDragStartRatio + deltaPct)
}

async function copyFilePath() {
  if (!file.value) return
  try {
    await navigator.clipboard.writeText(file.value.path)
    copiedPath.value = true
    setTimeout(() => {
      copiedPath.value = false
    }, 1500)
  } catch {
    // ignore
  }
}

function expandGeneratedFile(path: string) {
  const next = new Set(expandedGeneratedPaths.value)
  next.add(path)
  expandedGeneratedPaths.value = next
}

function computeFileWordDiffs(currentFile: DiffFile): Record<string, { ranges: CharRange[]; kind: 'add' | 'del' }> {
  const result: Record<string, { ranges: CharRange[]; kind: 'add' | 'del' }> = {}
  currentFile.hunks.forEach((hunk, hIdx) => {
    const lines = hunk.lines
    let i = 0
    while (i < lines.length) {
      if (lines[i]!.type !== 'del') {
        i++
        continue
      }
      const delStart = i
      while (i < lines.length && lines[i]!.type === 'del') i++
      const addStart = i
      while (i < lines.length && lines[i]!.type === 'add') i++
      const pairCount = Math.min(addStart - delStart, i - addStart)
      for (let p = 0; p < pairCount; p++) {
        const delIdx = delStart + p
        const addIdx = addStart + p
        const { oldRanges, newRanges } = computeWordDiffRanges(
          lines[delIdx]!.content,
          lines[addIdx]!.content,
        )
        if (oldRanges.length > 0) {
          result[`${hIdx}:${delIdx}`] = { ranges: oldRanges, kind: 'del' }
        }
        if (newRanges.length > 0) {
          result[`${hIdx}:${addIdx}`] = { ranges: newRanges, kind: 'add' }
        }
      }
    }
  })
  return result
}

function toggleFindingDetails(findingId: string) {
  const next = new Set(expandedFindingIds.value)
  if (next.has(findingId)) next.delete(findingId)
  else next.add(findingId)
  expandedFindingIds.value = next
}

const file = computed(() => store.selectedFile.value)

const totalRenderedLines = computed(() => {
  if (!file.value) return 0
  return file.value.hunks.reduce((sum, h) => sum + h.lines.length, 0)
})

const isAutoCollapsed = computed(() => {
  if (!file.value || file.value.isBinary || file.value.hunks.length === 0) return false
  if (expandedGeneratedPaths.value.has(file.value.path)) return false
  return isGeneratedOrLockfile(file.value.path) || totalRenderedLines.value > 900
})

const wordDiffMap = computed(() => {
  if (!file.value || isAutoCollapsed.value) return {}
  return computeFileWordDiffs(file.value)
})

const renderedHtmlMap = computed<Record<string, string>>(() => {
  const base = highlightedMap.value
  const diffs = wordDiffMap.value
  const out: Record<string, string> = {}
  for (const key of Object.keys(base)) {
    const html = base[key] ?? ''
    const diffEntry = diffs[key]
    if (diffEntry && diffEntry.ranges.length > 0) {
      out[key] = applyCharRangesToHtml(
        html,
        diffEntry.ranges,
        diffEntry.kind === 'add' ? 'diff-word-add' : 'diff-word-del',
      )
    } else {
      out[key] = html
    }
  }
  return out
})

const findingsForFile = computed(() => {
  if (!file.value) return []
  return store.activeFindings.value.filter((f) => f.filePath === file.value!.path)
})

const findingsByNewLine = computed(() => {
  const map = new Map<number, RiskFinding[]>()
  for (const f of findingsForFile.value) {
    const lineNum = f.line ?? 0
    const list = map.get(lineNum) ?? []
    list.push(f)
    map.set(lineNum, list)
  }
  return map
})

const fileLevelFindings = computed(() => {
  if (!file.value) return []
  const renderedNewLines = new Set<number>()
  for (const h of file.value.hunks) {
    for (const l of h.lines) {
      if (l.newLine !== null) renderedNewLines.add(l.newLine)
    }
  }
  return findingsForFile.value.filter((f) => !f.line || !renderedNewLines.has(f.line))
})

const commentsForFile = computed(() => {
  if (!file.value) return []
  return store.comments.value.filter((c) => c.filePath === file.value!.path)
})

const commentsByLine = computed(() => {
  const map = new Map<number, typeof commentsForFile.value>()
  for (const c of commentsForFile.value) {
    if (!c.line) continue
    const list = map.get(c.line) ?? []
    list.push(c)
    map.set(c.line, list)
  }
  return map
})

watch(
  [file, () => store.isDark.value],
  async ([currentFile, dark]) => {
    composerTarget.value = null
    if (!currentFile || currentFile.isBinary || currentFile.hunks.length === 0) {
      highlightedMap.value = {}
      return
    }

    const keys: string[] = []
    const rawLines: string[] = []
    currentFile.hunks.forEach((hunk, hIdx) => {
      hunk.lines.forEach((line, lIdx) => {
        keys.push(`${hIdx}:${lIdx}`)
        rawLines.push(line.content)
      })
    })

    const immediate: Record<string, string> = {}
    keys.forEach((k, idx) => {
      immediate[k] = escapeHtml(rawLines[idx] ?? '')
    })
    highlightedMap.value = immediate

    try {
      // Cap Shiki tokenization at 600 lines to preserve 60fps main-thread budget on giant diffs
      const MAX_HIGHLIGHT_LINES = 600
      const slice = rawLines.length > MAX_HIGHLIGHT_LINES ? rawLines.slice(0, MAX_HIGHLIGHT_LINES) : rawLines
      const styled = await highlightLines(slice, currentFile.language, dark)
      if (file.value?.path !== currentFile.path || store.isDark.value !== dark) return
      const nextMap: Record<string, string> = { ...immediate }
      styled.forEach((html, idx) => {
        const key = keys[idx]
        if (key) nextMap[key] = html
      })
      highlightedMap.value = nextMap
    } catch {
      // Keep escaped plain text fallback
    }
  },
  { immediate: true },
)

watch(
  [() => store.highlightLine.value, () => store.selectedFilePath.value],
  async ([targetLine]) => {
    if (!targetLine) return
    await nextTick()
    const el = scrollContainer.value?.querySelector(`[data-new-line="${targetLine}"]`)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  },
)

interface SplitRow {
  key: string
  left: DiffLine | null
  leftKey: string | null
  right: DiffLine | null
  rightKey: string | null
}

function buildSplitRows(hunkIdx: number, lines: DiffLine[]): SplitRow[] {
  const rows: SplitRow[] = []
  let i = 0
  while (i < lines.length) {
    const cur = lines[i]!
    if (cur.type === 'context') {
      const k = `${hunkIdx}:${i}`
      rows.push({ key: k, left: cur, leftKey: k, right: cur, rightKey: k })
      i++
      continue
    }

    const dels: Array<{ line: DiffLine; key: string }> = []
    const adds: Array<{ line: DiffLine; key: string }> = []

    while (i < lines.length && lines[i]!.type === 'del') {
      dels.push({ line: lines[i]!, key: `${hunkIdx}:${i}` })
      i++
    }
    while (i < lines.length && lines[i]!.type === 'add') {
      adds.push({ line: lines[i]!, key: `${hunkIdx}:${i}` })
      i++
    }

    const maxLen = Math.max(dels.length, adds.length)
    for (let j = 0; j < maxLen; j++) {
      const d = dels[j] ?? null
      const a = adds[j] ?? null
      rows.push({
        key: `${hunkIdx}:pair:${i}:${j}`,
        left: d?.line ?? null,
        leftKey: d?.key ?? null,
        right: a?.line ?? null,
        rightKey: a?.key ?? null,
      })
    }
  }
  return rows
}

const tagOptions = computed<Array<{ value: CommentTag; label: string }>>(() => [
  { value: 'fix-bug', label: store.t('tagFixBug') },
  { value: 'fix-type', label: store.t('tagFixType') },
  { value: 'security', label: store.t('tagSecurity') },
  { value: 'add-test', label: store.t('tagAddTest') },
  { value: 'simplify', label: store.t('tagSimplify') },
  { value: 'note', label: store.t('tagNote') },
])

function openComposer(lineNum: number | null, key: string, prefill?: string, tag: CommentTag = 'fix-bug') {
  if (!file.value) return
  composerTarget.value = { filePath: file.value.path, line: lineNum ?? 1, key }
  composerTag.value = tag
  composerBody.value = prefill ?? ''
}

function submitComment() {
  if (!composerTarget.value || !composerBody.value.trim()) return
  store.addComment({
    filePath: composerTarget.value.filePath,
    line: composerTarget.value.line,
    tag: composerTag.value,
    body: composerBody.value,
  })
  composerTarget.value = null
  composerBody.value = ''
}

function handleComposerKeydown(event: KeyboardEvent) {
  if (event.key !== 'Enter' || (!event.metaKey && !event.ctrlKey)) return
  event.preventDefault()
  if (event.isComposing || event.keyCode === 229) return
  submitComment()
}

function severityClass(sev: Severity): string {
  if (sev === 'critical') return 'sev-critical'
  if (sev === 'high') return 'sev-high'
  if (sev === 'medium') return 'sev-medium'
  return 'sev-low'
}
</script>

<template>
  <section class="flex h-full min-w-0 flex-1 flex-col bg-[var(--bg-surface)]">
    <!-- File Sticky Header -->
    <div
      v-if="file"
      class="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-2.5"
    >
      <div class="flex min-w-0 items-center gap-2">
        <span class="truncate font-mono text-[13.5px] font-semibold text-[var(--text-primary)]">
          {{ file.path }}
        </span>
        <button
          type="button"
          class="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          :title="copiedPath ? store.t('pathCopied') : store.t('copyPath')"
          :aria-label="store.t('copyPath')"
          @click="copyFilePath"
        >
          <Check v-if="copiedPath" class="h-3.5 w-3.5" style="color: var(--accent-solid)" aria-hidden="true" />
          <Copy v-else class="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <span
          class="shrink-0 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[11px] font-medium uppercase text-[var(--text-muted)]"
        >
          {{ file.language }}
        </span>
        <span class="shrink-0 font-mono text-[12.5px] font-semibold">
          <span style="color: var(--diff-add-text)">+{{ file.additions }}</span>
          <span class="mx-1 text-[var(--text-muted)]">/</span>
          <span style="color: var(--diff-del-text)">-{{ file.deletions }}</span>
        </span>
      </div>

      <div class="flex shrink-0 flex-wrap items-center gap-2">
        <!-- Code Font Size Stepper (11px - 20px, persisted) -->
        <div
          class="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5"
          role="group"
          aria-label="Code font size"
        >
          <button
            type="button"
            :disabled="store.codeFontSize.value <= 11"
            class="flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-35"
            :title="store.t('fontSizeSmaller')"
            :aria-label="store.t('fontSizeSmaller')"
            @click="store.setCodeFontSize(store.codeFontSize.value - 1)"
          >
            <Minus class="h-3 w-3" aria-hidden="true" />
          </button>
          <button
            type="button"
            class="min-w-[38px] cursor-pointer rounded px-1 text-center font-mono text-[11.5px] font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            :title="store.t('fontSizeReset')"
            @click="store.setCodeFontSize(14)"
          >
            {{ store.codeFontSize.value }}px
          </button>
          <button
            type="button"
            :disabled="store.codeFontSize.value >= 20"
            class="flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-35"
            :title="store.t('fontSizeLarger')"
            :aria-label="store.t('fontSizeLarger')"
            @click="store.setCodeFontSize(store.codeFontSize.value + 1)"
          >
            <Plus class="h-3 w-3" aria-hidden="true" />
          </button>
        </div>

        <!-- Word Wrap Toggle -->
        <button
          type="button"
          :aria-pressed="store.codeWordWrap.value"
          class="flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 text-[12px] font-medium transition-colors"
          :class="
            store.codeWordWrap.value
              ? 'border-[var(--border-strong)] bg-[var(--bg-elevated)] font-semibold text-[var(--text-primary)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          "
          :title="store.t('wordWrap')"
          @click="store.toggleCodeWordWrap()"
        >
          <WrapText class="h-3.5 w-3.5" aria-hidden="true" />
          <span class="hidden sm:inline">{{ store.t('wordWrap') }}</span>
        </button>

        <button
          type="button"
          :aria-pressed="store.isFileViewed(file.path)"
          class="flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[12px] font-medium transition-colors"
          :class="
            store.isFileViewed(file.path)
              ? 'accent-pill font-semibold'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
          "
          :title="`${store.t('markViewed')} (v)`"
          @click="store.toggleFileViewed(file.path, false)"
        >
          <CheckCircle2 class="h-3.5 w-3.5" aria-hidden="true" />
          <span>{{ store.isFileViewed(file.path) ? store.t('viewed') : store.t('markViewed') }}</span>
        </button>

        <div class="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5">
          <button
            type="button"
            class="flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors"
            :class="
              store.diffLayoutMode.value === 'unified'
                ? 'bg-[var(--bg-elevated)] font-semibold text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            "
            @click="store.diffLayoutMode.value = 'unified'"
          >
            <Rows3 class="h-3.5 w-3.5" />
            <span>{{ store.t('unified') }}</span>
          </button>
          <button
            type="button"
            class="flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors"
            :class="
              store.diffLayoutMode.value === 'split'
                ? 'bg-[var(--bg-elevated)] font-semibold text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            "
            @click="store.diffLayoutMode.value = 'split'"
          >
            <Columns2 class="h-3.5 w-3.5" />
            <span>{{ store.t('split') }}</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Diff Scroll Body -->
    <div ref="scrollContainer" class="flex-1 overflow-auto bg-[var(--bg-surface)]">
      <div v-if="!file" class="p-10 text-center text-[13px] text-[var(--text-muted)]">
        Select a file to inspect its diff.
      </div>

      <template v-else>
        <!-- File-level Risk Strips (compact single-line by default, click to expand) -->
        <div
          v-if="fileLevelFindings.length > 0"
          class="space-y-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-2.5"
        >
          <div
            v-for="finding in fileLevelFindings"
            :key="finding.id"
            class="rounded-lg border px-3 py-1.5 text-[12.5px]"
            :class="severityClass(finding.severity)"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                class="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left font-semibold"
                :aria-expanded="expandedFindingIds.has(finding.id)"
                @click="toggleFindingDetails(finding.id)"
              >
                <ChevronDown v-if="expandedFindingIds.has(finding.id)" class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <ChevronRight v-else class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <ShieldAlert v-if="finding.severity === 'critical'" class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <AlertTriangle v-else class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span class="font-mono text-[10.5px] font-bold uppercase">[{{ finding.severity }}]</span>
                <span class="truncate">{{ store.locale.value === 'zh' ? finding.titleZh : finding.title }}</span>
              </button>

              <button
                type="button"
                class="flex shrink-0 cursor-pointer items-center gap-1 rounded border border-current/35 bg-[var(--bg-surface)]/80 px-2 py-0.5 text-[11.5px] font-semibold hover:bg-[var(--bg-surface)]"
                @click="store.toggleFindingSelection(finding.id)"
              >
                <Check v-if="store.selectedFindingIds.value.has(finding.id)" class="h-3 w-3" aria-hidden="true" />
                <span>
                  {{
                    store.selectedFindingIds.value.has(finding.id)
                      ? store.t('addToPrompt')
                      : store.t('excludedFromPrompt')
                  }}
                </span>
              </button>
            </div>
            <p
              v-if="expandedFindingIds.has(finding.id)"
              class="mt-1.5 border-t border-current/15 pt-1.5 text-[12px] leading-relaxed text-[var(--text-secondary)]"
            >
              {{ store.locale.value === 'zh' ? finding.suggestionZh : finding.suggestion }}
            </p>
          </div>
        </div>

        <div v-if="file.isBinary" class="p-10 text-center text-[13px] text-[var(--text-muted)]">
          {{ store.t('binaryFile') }}
        </div>
        <div v-else-if="file.hunks.length === 0" class="p-10 text-center text-[13px] text-[var(--text-muted)]">
          {{ store.t('emptyDiff') }}
        </div>
        <div
          v-else-if="isAutoCollapsed"
          class="mx-auto my-12 flex max-w-md flex-col items-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-8 text-center"
        >
          <FileArchive class="h-7 w-7 text-[var(--text-muted)]" aria-hidden="true" />
          <p class="text-[14px] font-semibold text-[var(--text-primary)]">
            {{ store.t('generatedCollapsedTitle') }}
          </p>
          <p class="text-[12.5px] leading-relaxed text-[var(--text-muted)]">
            {{ store.t('generatedCollapsedDesc') }}
            <span class="font-mono">({{ totalRenderedLines }} lines)</span>
          </p>
          <button
            type="button"
            class="mt-1 cursor-pointer rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-1.5 text-[12.5px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            @click="expandGeneratedFile(file.path)"
          >
            {{ store.t('expandGeneratedDiff') }}
          </button>
        </div>

        <!-- UNIFIED MODE -->
        <div v-else-if="store.diffLayoutMode.value === 'unified'" class="pb-16">
          <div v-for="(hunk, hIdx) in file.hunks" :key="hIdx" class="border-b border-[var(--border-subtle)]">
            <div
              class="sticky left-0 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-1.5 font-mono text-[12px] font-medium text-[var(--text-muted)]"
            >
              {{ hunk.header }}
            </div>

            <div
              class="font-mono leading-[1.72]"
              :style="{ fontSize: `${store.codeFontSize.value}px` }"
            >
              <template v-for="(line, lIdx) in hunk.lines" :key="`${hIdx}:${lIdx}`">
                <!-- Single Diff Line -->
                <div
                  :data-new-line="line.newLine ?? undefined"
                  class="group flex items-stretch"
                  :style="{
                    backgroundColor:
                      line.type === 'add'
                        ? 'var(--diff-add-bg)'
                        : line.type === 'del'
                          ? 'var(--diff-del-bg)'
                          : 'transparent',
                  }"
                  :class="[
                    store.codeWordWrap.value ? '' : 'min-w-max',
                    store.highlightLine.value && line.newLine === store.highlightLine.value
                      ? 'ring-2 ring-inset ring-[var(--accent-solid)]'
                      : '',
                  ]"
                >
                  <!-- Action Gutter (+ Comment, WCAG 24x24px target & touch visible) -->
                  <div class="flex w-8 shrink-0 items-center justify-center">
                    <button
                      v-if="line.newLine !== null"
                      type="button"
                      class="btn-primary touch-visible flex h-[24px] w-[24px] cursor-pointer items-center justify-center rounded opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100"
                      :title="store.t('addComment')"
                      :aria-label="`${store.t('addComment')} L${line.newLine}`"
                      @click="openComposer(line.newLine, `${hIdx}:${lIdx}`)"
                    >
                      <Plus class="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <!-- Old & New Line Numbers -->
                  <div
                    class="w-11 shrink-0 select-none pr-2.5 text-right text-[12px] text-[var(--text-muted)]"
                    :style="{
                      backgroundColor: line.type === 'del' ? 'var(--diff-del-gutter)' : 'transparent',
                    }"
                  >
                    {{ line.oldLine ?? '' }}
                  </div>
                  <div
                    class="w-11 shrink-0 select-none border-r border-[var(--border-subtle)] pr-2.5 text-right text-[12px] text-[var(--text-muted)]"
                    :style="{
                      backgroundColor: line.type === 'add' ? 'var(--diff-add-gutter)' : 'transparent',
                    }"
                  >
                    {{ line.newLine ?? '' }}
                  </div>

                  <!-- Sign -->
                  <div
                    class="w-6 shrink-0 select-none text-center font-bold"
                    :style="{
                      color:
                        line.type === 'add'
                          ? 'var(--diff-add-text)'
                          : line.type === 'del'
                            ? 'var(--diff-del-text)'
                            : 'transparent',
                    }"
                  >
                    {{ line.type === 'add' ? '+' : line.type === 'del' ? '-' : ' ' }}
                  </div>

                  <!-- Syntax Highlighted + Word-Diff Code -->
                  <div
                    class="shiki-inline min-w-0 flex-1 pr-5"
                    :class="store.codeWordWrap.value ? 'whitespace-pre-wrap break-words' : 'whitespace-pre'"
                    v-html="renderedHtmlMap[`${hIdx}:${lIdx}`] ?? escapeHtml(line.content)"
                  />
                </div>

                <!-- Compact Inline Risk Strips (1-line by default so code reading stays uninterrupted) -->
                <div
                  v-if="line.type === 'add' && line.newLine && findingsByNewLine.get(line.newLine)?.length"
                  class="sticky left-0 space-y-1.5 border-y border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-11 py-1.5 font-sans"
                >
                  <div
                    v-for="finding in findingsByNewLine.get(line.newLine)"
                    :key="finding.id"
                    class="rounded-lg border px-3 py-1.5 text-[12.5px]"
                    :class="severityClass(finding.severity)"
                  >
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        class="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left font-semibold"
                        :aria-expanded="expandedFindingIds.has(finding.id)"
                        @click="toggleFindingDetails(finding.id)"
                      >
                        <ChevronDown v-if="expandedFindingIds.has(finding.id)" class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <ChevronRight v-else class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <ShieldAlert v-if="finding.severity === 'critical'" class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <AlertTriangle v-else class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span class="font-mono text-[10.5px] font-bold uppercase">[{{ finding.severity }}]</span>
                        <span class="truncate">{{ store.locale.value === 'zh' ? finding.titleZh : finding.title }}</span>
                      </button>

                      <div class="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          class="flex cursor-pointer items-center gap-1 rounded border border-current/35 bg-[var(--bg-surface)]/80 px-2 py-0.5 text-[11.5px] font-semibold hover:bg-[var(--bg-surface)]"
                          @click="store.toggleFindingSelection(finding.id)"
                        >
                          <Check v-if="store.selectedFindingIds.value.has(finding.id)" class="h-3 w-3" aria-hidden="true" />
                          <span>
                            {{
                              store.selectedFindingIds.value.has(finding.id)
                                ? store.t('addToPrompt')
                                : store.t('excludedFromPrompt')
                            }}
                          </span>
                        </button>
                        <button
                          type="button"
                          class="flex cursor-pointer items-center gap-1 rounded border border-current/35 bg-[var(--bg-surface)]/80 px-2 py-0.5 text-[11.5px] font-semibold hover:bg-[var(--bg-surface)]"
                          @click="
                            openComposer(
                              line.newLine,
                              `${hIdx}:${lIdx}`,
                              store.locale.value === 'zh' ? finding.suggestionZh : finding.suggestion,
                              finding.domain === 'security' || finding.domain === 'supply-chain'
                                ? 'security'
                                : finding.ruleId === 'type-safety-bypass'
                                  ? 'fix-type'
                                  : finding.domain === 'testing'
                                    ? 'add-test'
                                    : 'fix-bug',
                            )
                          "
                        >
                          <MessageSquarePlus class="h-3 w-3" aria-hidden="true" />
                          <span>{{ store.t('addComment') }}</span>
                        </button>
                        <button
                          type="button"
                          class="flex cursor-pointer items-center justify-center rounded border border-current/35 bg-[var(--bg-surface)]/80 px-1.5 py-0.5 text-[11.5px] font-semibold hover:bg-[var(--bg-surface)]"
                          :title="store.t('dismissFinding')"
                          :aria-label="`${store.t('dismissFinding')} ${finding.id}`"
                          @click="store.dismissFinding(finding.id)"
                        >
                          <EyeOff class="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <p
                      v-if="expandedFindingIds.has(finding.id)"
                      class="mt-1.5 border-t border-current/15 pt-1.5 text-[12px] leading-relaxed text-[var(--text-secondary)]"
                    >
                      {{ store.locale.value === 'zh' ? finding.suggestionZh : finding.suggestion }}
                    </p>
                  </div>
                </div>

                <!-- Existing Inline Review Comments -->
                <div
                  v-if="line.newLine && commentsByLine.get(line.newLine)?.length"
                  class="space-y-2 border-y border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-12 py-3 font-sans"
                >
                  <div
                    v-for="comment in commentsByLine.get(line.newLine)"
                    :key="comment.id"
                    class="accent-pill flex items-start justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-[13px]"
                  >
                    <div class="min-w-0 flex-1">
                      <span
                        class="mr-2 rounded bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[11px] font-bold uppercase"
                      >
                        {{ comment.tag }}
                      </span>
                      <span class="font-medium text-[var(--text-primary)]">{{ comment.body }}</span>
                    </div>
                    <button
                      type="button"
                      class="cursor-pointer text-[var(--text-muted)] hover:text-[var(--sev-critical-text)]"
                      aria-label="Delete comment"
                      @click="store.removeComment(comment.id)"
                    >
                      <Trash2 class="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <!-- Inline Comment Composer -->
                <div
                  v-if="composerTarget && composerTarget.key === `${hIdx}:${lIdx}`"
                  class="border-y border-[var(--accent-soft-border)] bg-[var(--bg-subtle)] px-12 py-3.5 font-sans"
                >
                  <div class="mb-2.5 flex flex-wrap items-center gap-1.5">
                    <button
                      v-for="opt in tagOptions"
                      :key="opt.value"
                      type="button"
                      class="cursor-pointer rounded-md border px-2.5 py-1 text-[12px] font-medium transition-colors"
                      :class="
                        composerTag === opt.value
                          ? 'accent-pill font-semibold'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                      "
                      @click="composerTag = opt.value"
                    >
                      {{ opt.label }}
                    </button>
                  </div>

                  <textarea
                    v-model="composerBody"
                    rows="2"
                    :placeholder="store.t('commentPlaceholder')"
                    :aria-label="store.t('addComment')"
                    class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] p-2.5 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-solid)] sm:text-[13px]"
                    @keydown="handleComposerKeydown"
                  />

                  <div class="mt-2.5 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      class="cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
                      @click="composerTarget = null"
                    >
                      {{ store.t('cancel') }}
                    </button>
                    <button
                      type="button"
                      :disabled="!composerBody.trim()"
                      class="btn-primary cursor-pointer rounded-lg px-3.5 py-1.5 text-[12.5px] font-semibold disabled:opacity-50"
                      @click="submitComment"
                    >
                      {{ store.t('saveComment') }}
                    </button>
                  </div>
                </div>
              </template>
            </div>
          </div>
        </div>

        <!-- SPLIT SIDE-BY-SIDE MODE (with draggable center seam) -->
        <div ref="splitBodyRef" v-else class="relative pb-16">
          <ResizeHandle
            orientation="vertical"
            floating
            :style="{ left: `${store.diffSplitRatio.value}%` }"
            label="Resize split diff columns"
            :title="store.t('resizeHint')"
            :value-now="store.diffSplitRatio.value"
            :value-min="25"
            :value-max="75"
            @drag-start="onSplitDragStart"
            @drag-delta="onSplitDragDelta"
            @nudge="(dir) => store.setDiffSplitRatio(store.diffSplitRatio.value + dir * 4)"
            @reset="store.setDiffSplitRatio(50)"
          />

          <div v-for="(hunk, hIdx) in file.hunks" :key="hIdx" class="border-b border-[var(--border-subtle)]">
            <div
              class="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-1.5 font-mono text-[12px] font-medium text-[var(--text-muted)]"
            >
              {{ hunk.header }}
            </div>

            <div
              class="font-mono leading-[1.68]"
              :style="{ fontSize: `${store.codeFontSize.value}px` }"
            >
              <div
                v-for="row in buildSplitRows(hIdx, hunk.lines)"
                :key="row.key"
                :data-new-line="row.right?.newLine ?? undefined"
                class="grid"
                :style="{
                  gridTemplateColumns: `${store.diffSplitRatio.value}% ${100 - store.diffSplitRatio.value}%`,
                }"
              >
                <div
                  class="flex min-w-0 items-stretch pr-1"
                  :style="{
                    backgroundColor: row.left?.type === 'del' ? 'var(--diff-del-bg)' : 'transparent',
                  }"
                >
                  <span
                    class="w-11 shrink-0 select-none border-r border-[var(--border-subtle)] pr-2 text-right text-[11.5px] text-[var(--text-muted)]"
                  >
                    {{ row.left?.oldLine ?? '' }}
                  </span>
                  <span
                    class="shiki-inline min-w-0 flex-1 overflow-x-auto px-3"
                    :class="store.codeWordWrap.value ? 'whitespace-pre-wrap break-words' : 'whitespace-pre'"
                    v-html="
                      row.left && row.leftKey
                        ? (renderedHtmlMap[row.leftKey] ?? escapeHtml(row.left.content))
                        : ' '
                    "
                  />
                </div>

                <div
                  class="group flex min-w-0 items-stretch pl-1"
                  :style="{
                    backgroundColor: row.right?.type === 'add' ? 'var(--diff-add-bg)' : 'transparent',
                  }"
                >
                  <div class="flex w-7 shrink-0 items-center justify-center">
                    <button
                      v-if="row.right?.newLine"
                      type="button"
                      class="btn-primary touch-visible flex h-[24px] w-[24px] cursor-pointer items-center justify-center rounded opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100"
                      :title="store.t('addComment')"
                      :aria-label="`${store.t('addComment')} L${row.right.newLine}`"
                      @click="
                        store.diffLayoutMode.value = 'unified';
                        openComposer(row.right.newLine, row.rightKey ?? `${hIdx}:0`)
                      "
                    >
                      <Plus class="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  <span
                    class="w-10 shrink-0 select-none border-r border-[var(--border-subtle)] pr-2 text-right text-[11.5px] text-[var(--text-muted)]"
                  >
                    {{ row.right?.newLine ?? '' }}
                  </span>
                  <span
                    class="shiki-inline min-w-0 flex-1 overflow-x-auto px-3"
                    :class="store.codeWordWrap.value ? 'whitespace-pre-wrap break-words' : 'whitespace-pre'"
                    v-html="
                      row.right && row.rightKey
                        ? (renderedHtmlMap[row.rightKey] ?? escapeHtml(row.right.content))
                        : ' '
                    "
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </template>
    </div>
  </section>
</template>
