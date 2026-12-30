<script setup lang="ts">
import { computed } from 'vue'
import { CheckCircle2, Filter, Search } from 'lucide-vue-next'
import type { DiffFile, FileCategory, Severity } from '@diffradar/core'
import { useRadarStore, type FileFilterMode } from '../composables/useRadarStore'
import { isGeneratedOrLockfile } from '../utils/wordDiff'

const store = useRadarStore()

const quickFilters = computed<Array<{ mode: FileFilterMode; label: string; count: number }>>(() => [
  { mode: 'all', label: store.t('filterAllFiles'), count: store.report.value.files.length },
  { mode: 'risky', label: store.t('filterRisky'), count: store.riskyFileCount.value },
  { mode: 'unviewed', label: store.t('filterUnviewed'), count: store.unviewedFileCount.value },
])

const CATEGORY_ORDER: FileCategory[] = ['core', 'api', 'ui', 'config', 'test', 'docs', 'other']

const categoryLabels = computed<Record<FileCategory, string>>(() => ({
  core: store.t('catCore'),
  api: store.t('catApi'),
  ui: store.t('catUi'),
  test: store.t('catTest'),
  config: store.t('catConfig'),
  docs: store.t('catDocs'),
  other: store.t('catOther'),
}))

const groupedFiles = computed(() => {
  const groups: Array<{ category: FileCategory; label: string; files: DiffFile[] }> = []
  for (const cat of CATEGORY_ORDER) {
    const matched = store.filteredFiles.value.filter((f) => f.category === cat)
    if (matched.length > 0) {
      groups.push({ category: cat, label: categoryLabels.value[cat], files: matched })
    }
  }
  return groups
})

function severityClass(sev: Severity | null): string {
  if (sev === 'critical') return 'sev-critical'
  if (sev === 'high') return 'sev-high'
  if (sev === 'medium') return 'sev-medium'
  if (sev === 'low') return 'sev-low'
  return ''
}

function statusMeta(status: DiffFile['status']): { char: string; color: string } {
  if (status === 'added') return { char: 'A', color: 'var(--diff-add-text)' }
  if (status === 'deleted') return { char: 'D', color: 'var(--diff-del-text)' }
  if (status === 'renamed') return { char: 'R', color: 'var(--sev-medium-text)' }
  return { char: 'M', color: 'var(--sev-high-text)' }
}

function splitFilePath(fullPath: string): { name: string; dir: string } {
  const parts = fullPath.split('/')
  const name = parts.pop() ?? fullPath
  return { name, dir: parts.join('/') }
}
</script>

<template>
  <aside
    data-tour="file-sidebar"
    class="pane-left-resizable flex max-h-[260px] w-full shrink-0 flex-col border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] lg:h-full lg:max-h-none lg:border-b-0"
  >
    <!-- Clean Search Box + Risky/Unviewed Filter Pills -->
    <div class="space-y-2 border-b border-[var(--border-subtle)] p-3">
      <div
        class="flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 transition-colors focus-within:border-[var(--accent-solid)] focus-within:ring-2 focus-within:ring-[var(--accent-solid)]/30"
      >
        <Search class="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
        <input
          v-model="store.searchQuery.value"
          type="text"
          :placeholder="store.t('searchFiles')"
          :aria-label="store.t('searchFiles')"
          class="h-8.5 w-full bg-transparent px-2 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:outline-none focus-visible:outline-none sm:text-[13px]"
        />
      </div>

      <div class="flex items-center gap-1" role="group" aria-label="Quick file filter">
        <button
          v-for="pill in quickFilters"
          :key="pill.mode"
          type="button"
          :aria-pressed="store.fileFilterMode.value === pill.mode"
          class="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-md border px-1.5 py-1 text-[11.5px] font-medium transition-colors"
          :class="
            store.fileFilterMode.value === pill.mode
              ? 'border-[var(--border-strong)] bg-[var(--bg-elevated)] font-semibold text-[var(--text-primary)]'
              : 'border-transparent bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          "
          @click="store.fileFilterMode.value = pill.mode"
        >
          <span class="truncate">{{ pill.label }}</span>
          <span class="font-mono text-[10.5px] opacity-75">{{ pill.count }}</span>
        </button>
      </div>
    </div>

    <!-- Clean Grouped File List -->
    <nav aria-label="Changed files" class="flex-1 overflow-y-auto px-2.5 py-3">
      <div
        v-if="groupedFiles.length === 0"
        class="flex flex-col items-center justify-center gap-2 py-12 text-center text-[13px] text-[var(--text-muted)]"
      >
        <Filter class="h-4 w-4 opacity-70" />
        <span>No matching files</span>
      </div>

      <div v-for="group in groupedFiles" :key="group.category" class="mb-4 last:mb-0">
        <div
          class="mb-1.5 flex items-center justify-between px-2.5 text-[11px] font-bold tracking-wider uppercase text-[var(--text-muted)]"
        >
          <span>{{ group.label }}</span>
          <span class="font-mono">{{ group.files.length }}</span>
        </div>

        <ul class="space-y-1">
          <li v-for="file in group.files" :key="file.path">
            <button
              type="button"
              class="relative flex w-full cursor-pointer flex-col rounded-lg border px-3 py-2.5 text-left transition-colors"
              :class="
                store.selectedFilePath.value === file.path
                  ? 'border-[var(--border-strong)] bg-[var(--bg-elevated)]'
                  : 'border-transparent hover:bg-[var(--bg-subtle)]'
              "
              @click="store.selectFile(file.path, null)"
            >
              <!-- Crisp left active indicator bar -->
              <span
                v-if="store.selectedFilePath.value === file.path"
                class="absolute top-2 bottom-2 left-0 w-[3px] rounded-r"
                style="background-color: var(--accent-solid)"
              />

              <div class="flex items-center justify-between gap-2">
                <div class="flex min-w-0 items-center gap-2">
                  <CheckCircle2
                    v-if="store.isFileViewed(file.path)"
                    class="h-3.5 w-3.5 shrink-0"
                    style="color: var(--accent-solid)"
                    aria-hidden="true"
                  />
                  <span
                    v-else
                    class="font-mono text-[11px] font-bold"
                    :style="{ color: statusMeta(file.status).color }"
                  >
                    {{ statusMeta(file.status).char }}
                  </span>
                  <span
                    class="truncate font-mono text-[13px] font-semibold text-[var(--text-primary)]"
                    :class="store.isFileViewed(file.path) ? 'opacity-60' : ''"
                  >
                    {{ splitFilePath(file.path).name }}
                  </span>
                </div>

                <div class="flex shrink-0 items-center gap-1">
                  <span
                    v-if="isGeneratedOrLockfile(file.path)"
                    class="rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1 py-0.5 font-mono text-[9.5px] font-semibold text-[var(--text-muted)]"
                  >
                    {{ store.t('generatedBadge') }}
                  </span>
                  <span
                    v-if="store.getFileFindingStats(file.path).count > 0"
                    class="rounded-md border px-1.5 py-0.5 font-mono text-[11px] font-bold leading-none"
                    :class="severityClass(store.getFileFindingStats(file.path).maxSeverity)"
                  >
                    {{ store.getFileFindingStats(file.path).count }}
                  </span>
                </div>
              </div>

              <div class="mt-1 flex items-center justify-between gap-2 font-mono text-[11.5px] text-[var(--text-muted)]">
                <span class="truncate">{{ splitFilePath(file.path).dir || '.' }}</span>
                <span class="shrink-0 font-medium">
                  <span style="color: var(--diff-add-text)">+{{ file.additions }}</span>
                  <span class="mx-1 opacity-40">/</span>
                  <span style="color: var(--diff-del-text)">-{{ file.deletions }}</span>
                </span>
              </div>
            </button>
          </li>
        </ul>
      </div>
    </nav>

    <!-- Bottom Shortcut Hint + Clickable Ctrl+K Trigger -->
    <div
      class="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1.5 font-mono text-[11px] text-[var(--text-muted)]"
    >
      <span class="truncate">{{ store.t('shortcutsHint') }}</span>
      <button
        type="button"
        class="shrink-0 cursor-pointer rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-solid)] hover:text-[var(--text-primary)]"
        :title="`${store.t('cmdTrigger')} (Ctrl+K)`"
        @click="store.isCommandPaletteOpen.value = true"
      >
        Ctrl+K
      </button>
    </div>
  </aside>
</template>
