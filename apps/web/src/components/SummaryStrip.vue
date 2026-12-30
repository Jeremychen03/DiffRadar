<script setup lang="ts">
import { computed } from 'vue'
import { Columns2, FileCode2, GitBranch, Network, PanelLeft, PanelRight } from 'lucide-vue-next'
import { useRadarStore, type MainViewMode } from '../composables/useRadarStore'

const store = useRadarStore()

const gradeBadgeClass = computed(() => {
  const s = store.effectiveHealth.value.score
  if (s >= 85) return 'accent-pill'
  if (s >= 55) return 'sev-high'
  return 'sev-critical'
})

const viewedPercent = computed(() => {
  const total = store.report.value.files.length
  if (total === 0) return 0
  return Math.round((store.viewedCount.value / total) * 100)
})

const viewTabs = computed<Array<{ mode: MainViewMode; label: string }>>(() => [
  { mode: 'diff', label: store.t('viewDiff') },
  { mode: 'graph', label: store.t('viewGraph') },
  { mode: 'split', label: store.t('viewSplit') },
])
</script>

<template>
  <section
    data-tour="summary-bar"
    class="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-2.5"
  >
    <!-- Left: Sidebar Toggle + Calm Health Badge + Clear PR Title & Stats -->
    <div class="flex min-w-0 items-center gap-3">
      <button
        type="button"
        class="flex h-8.5 w-8.5 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition-colors"
        :class="
          store.isLeftSidebarOpen.value
            ? 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
            : 'border-[var(--border-subtle)] bg-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
        "
        :title="`${store.t('toggleFileTree')} ([)`"
        :aria-label="store.t('toggleFileTree')"
        :aria-pressed="store.isLeftSidebarOpen.value"
        @click="store.isLeftSidebarOpen.value = !store.isLeftSidebarOpen.value"
      >
        <PanelLeft class="h-4 w-4" aria-hidden="true" />
      </button>

      <div
        class="flex shrink-0 items-center gap-2 rounded-lg border px-2.5 py-1.5"
        :class="gradeBadgeClass"
      >
        <span class="font-mono text-[15px] font-bold leading-none">
          {{ store.effectiveHealth.value.grade }}
        </span>
        <span class="h-3.5 w-px bg-current opacity-30" />
        <span class="font-mono text-[13px] font-semibold leading-none">
          {{ store.effectiveHealth.value.score }}<span class="opacity-70">/100</span>
        </span>
      </div>

      <div class="min-w-0">
        <div class="flex items-center gap-2">
          <h1 class="truncate text-[14.5px] font-semibold text-[var(--text-primary)] max-w-[380px] xl:max-w-[540px]">
            {{ store.report.value.meta.title }}
          </h1>
          <span
            v-if="store.report.value.meta.prNumber"
            class="shrink-0 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[11.5px] font-medium text-[var(--text-secondary)]"
          >
            #{{ store.report.value.meta.prNumber }}
          </span>
        </div>

        <div class="mt-0.5 flex flex-wrap items-center gap-3 font-mono text-[12px] text-[var(--text-muted)]">
          <span v-if="store.report.value.meta.headRef" class="inline-flex items-center gap-1">
            <GitBranch class="h-3.5 w-3.5" />
            {{ store.report.value.meta.headRef }}
            <span v-if="store.report.value.meta.baseRef">→ {{ store.report.value.meta.baseRef }}</span>
          </span>
          <span>{{ store.report.value.summary.filesChanged }} {{ store.t('filesChanged') }}</span>
          <span class="font-semibold" style="color: var(--diff-add-text)">
            +{{ store.report.value.summary.additions }}
          </span>
          <span class="font-semibold" style="color: var(--diff-del-text)">
            -{{ store.report.value.summary.deletions }}
          </span>
          <span
            v-if="store.report.value.files.length > 0"
            class="inline-flex items-center gap-1.5 text-[11.5px]"
          >
            <span class="h-1.5 w-11 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
              <span
                class="block h-full rounded-full transition-all duration-200"
                :style="{ width: `${viewedPercent}%`, backgroundColor: 'var(--accent-solid)' }"
              />
            </span>
            <span>
              {{ store.viewedCount.value }}/{{ store.report.value.files.length }} {{ store.t('viewedProgress') }}
            </span>
          </span>
        </div>
      </div>
    </div>

    <!-- Right: Clean View Switcher + Risk Panel Toggle -->
    <div class="flex items-center gap-2.5">
      <div
        class="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5"
        role="tablist"
        aria-label="Workspace view mode"
      >
        <button
          v-for="tab in viewTabs"
          :key="tab.mode"
          type="button"
          role="tab"
          :aria-selected="store.mainViewMode.value === tab.mode"
          class="flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-[12.5px] font-medium transition-colors sm:px-3"
          :class="[
            tab.mode === 'split' ? 'hidden md:flex' : '',
            store.mainViewMode.value === tab.mode
              ? 'bg-[var(--bg-elevated)] font-semibold text-[var(--text-primary)]'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
          ]"
          @click="store.mainViewMode.value = tab.mode"
        >
          <FileCode2 v-if="tab.mode === 'diff'" class="h-3.5 w-3.5" />
          <Network v-else-if="tab.mode === 'graph'" class="h-3.5 w-3.5" />
          <Columns2 v-else class="h-3.5 w-3.5" />
          <span>{{ tab.label }}</span>
        </button>
      </div>

      <button
        type="button"
        class="flex h-8.5 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-[12.5px] font-medium transition-colors"
        :class="
          store.isRightPanelOpen.value
            ? 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
            : 'border-[var(--border-subtle)] bg-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
        "
        :aria-pressed="store.isRightPanelOpen.value"
        @click="store.isRightPanelOpen.value = !store.isRightPanelOpen.value"
      >
        <PanelRight class="h-4 w-4" />
        <span class="hidden sm:inline">{{ store.t('riskRadar') }}</span>
        <span
          class="rounded-md px-1.5 py-0.5 font-mono text-[11px] font-bold"
          :class="store.activeFindings.value.length > 0 ? 'sev-critical border' : 'accent-pill border'"
        >
          {{ store.activeFindings.value.length }}
        </span>
      </button>
    </div>
  </section>
</template>
