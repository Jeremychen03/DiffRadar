<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  EyeOff,
  MessageSquare,
  RotateCcw,
  ShieldAlert,
  Trash2,
} from 'lucide-vue-next'
import type { RiskDomain, Severity } from '@diffradar/core'
import { useRadarStore } from '../composables/useRadarStore'
import SpecCheckPanel from './SpecCheckPanel.vue'

const store = useRadarStore()
const showDismissed = ref(false)

function domainLabel(domain: RiskDomain): string {
  const map: Record<RiskDomain, string> = {
    security: store.t('domainSecurity'),
    'supply-chain': store.t('domainSupplyChain'),
    testing: store.t('domainTesting'),
    'ai-slop': store.t('domainAiSlop'),
    breaking: store.t('domainBreaking'),
    reliability: store.t('domainReliability'),
  }
  return map[domain]
}

function severityClass(sev: Severity): string {
  if (sev === 'critical') return 'sev-critical'
  if (sev === 'high') return 'sev-high'
  if (sev === 'medium') return 'sev-medium'
  return 'sev-low'
}

const severityFilters = computed<Array<{ key: Severity | 'all'; label: string; count: number }>>(() => [
  { key: 'all', label: store.t('all'), count: store.activeFindings.value.length },
  { key: 'critical', label: store.t('critical'), count: store.activeSeverityCounts.value.critical },
  { key: 'high', label: store.t('high'), count: store.activeSeverityCounts.value.high },
  { key: 'medium', label: store.t('medium'), count: store.activeSeverityCounts.value.medium },
  { key: 'low', label: store.t('low'), count: store.activeSeverityCounts.value.low },
])

const activeDomains = computed<Array<{ key: RiskDomain; label: string; count: number }>>(() => {
  const counts = store.activeDomainCounts.value
  const order: RiskDomain[] = ['security', 'supply-chain', 'testing', 'ai-slop', 'breaking', 'reliability']
  return order
    .filter((d) => counts[d] > 0)
    .map((d) => ({ key: d, label: domainLabel(d), count: counts[d] }))
})

function shortFileName(path: string): string {
  return path.split('/').pop() ?? path
}

function jumpTo(filePath: string, line: number | null) {
  if (store.mainViewMode.value === 'graph') {
    store.mainViewMode.value = 'diff'
  }
  store.selectFile(filePath, line)
}
</script>

<template>
  <aside
    data-tour="risk-panel"
    class="pane-right-resizable flex h-full w-full flex-col border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)] lg:shrink-0 lg:border-t-0"
  >
    <!-- Inspector Tabs: Risk Radar / Spec Check / Notes -->
    <div class="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 pt-2.5">
      <h2 class="sr-only">{{ store.t('riskRadar') }}</h2>
      <div class="flex gap-1" role="tablist">
        <button
          type="button"
          role="tab"
          :aria-selected="store.rightPanelTab.value === 'risks'"
          class="flex cursor-pointer items-center gap-1.5 border-b-2 px-2 pb-2.5 text-[12.5px] font-semibold transition-colors"
          :class="
            store.rightPanelTab.value === 'risks'
              ? 'border-[var(--accent-solid)] text-[var(--text-primary)]'
              : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          "
          @click="store.rightPanelTab.value = 'risks'"
        >
          <ShieldAlert class="h-3.5 w-3.5" aria-hidden="true" />
          <span>{{ store.t('riskRadar') }}</span>
          <span
            class="rounded-md bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-[var(--text-secondary)]"
          >
            {{ store.activeFindings.value.length }}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          :aria-selected="store.rightPanelTab.value === 'spec'"
          class="flex cursor-pointer items-center gap-1.5 border-b-2 px-2 pb-2.5 text-[12.5px] font-semibold transition-colors"
          :class="
            store.rightPanelTab.value === 'spec'
              ? 'border-[var(--accent-solid)] text-[var(--text-primary)]'
              : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          "
          @click="store.rightPanelTab.value = 'spec'"
        >
          <ClipboardCheck class="h-3.5 w-3.5" aria-hidden="true" />
          <span>{{ store.t('specCheckTab') }}</span>
        </button>

        <button
          type="button"
          role="tab"
          :aria-selected="store.rightPanelTab.value === 'comments'"
          class="flex cursor-pointer items-center gap-1.5 border-b-2 px-2 pb-2.5 text-[12.5px] font-semibold transition-colors"
          :class="
            store.rightPanelTab.value === 'comments'
              ? 'border-[var(--accent-solid)] text-[var(--text-primary)]'
              : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          "
          @click="store.rightPanelTab.value = 'comments'"
        >
          <MessageSquare class="h-3.5 w-3.5" aria-hidden="true" />
          <span>{{ store.t('reviewNotes') }}</span>
          <span
            class="rounded-md bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-[var(--text-secondary)]"
          >
            {{ store.comments.value.length }}
          </span>
        </button>
      </div>
    </div>

    <!-- RISK RADAR TAB -->
    <template v-if="store.rightPanelTab.value === 'risks'">
      <!-- Compact Severity Filter & Prompt Selection Bar -->
      <div class="space-y-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5">
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="item in severityFilters"
            :key="item.key"
            type="button"
            class="cursor-pointer rounded-md border px-2 py-0.5 text-[11.5px] font-semibold transition-colors"
            :class="
              store.activeSeverityFilter.value === item.key
                ? item.key === 'all'
                  ? 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  : severityClass(item.key)
                : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            "
            @click="store.activeSeverityFilter.value = item.key"
          >
            {{ item.label }}
            <span class="ml-0.5 font-mono">{{ item.count }}</span>
          </button>
        </div>

        <div v-if="activeDomains.length > 1" class="flex flex-wrap gap-1">
          <button
            type="button"
            class="cursor-pointer rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors"
            :class="
              store.activeDomainFilter.value === 'all'
                ? 'accent-pill font-semibold'
                : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            "
            @click="store.activeDomainFilter.value = 'all'"
          >
            {{ store.t('allDomains') }}
          </button>
          <button
            v-for="dom in activeDomains"
            :key="dom.key"
            type="button"
            class="cursor-pointer rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors"
            :class="
              store.activeDomainFilter.value === dom.key
                ? 'accent-pill font-semibold'
                : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            "
            @click="store.activeDomainFilter.value = dom.key"
          >
            {{ dom.label }}
            <span class="ml-0.5 font-mono opacity-80">{{ dom.count }}</span>
          </button>
        </div>

        <div
          v-if="store.activeFindings.value.length > 0"
          class="flex items-center justify-between text-[12px] text-[var(--text-muted)]"
        >
          <span>
            {{ store.selectedFindingIds.value.size }} / {{ store.activeFindings.value.length }}
            {{ store.t('addToPrompt') }}
          </span>
          <div class="flex items-center gap-3">
            <button
              type="button"
              class="cursor-pointer font-semibold hover:underline"
              style="color: var(--accent-soft-text)"
              @click="store.selectAllFindings"
            >
              {{ store.t('selectAll') }}
            </button>
            <button
              type="button"
              class="cursor-pointer font-medium hover:text-[var(--text-primary)] hover:underline"
              @click="store.clearSelectedFindings"
            >
              {{ store.t('clearSelection') }}
            </button>
          </div>
        </div>
      </div>

      <div class="flex-1 space-y-2.5 overflow-y-auto p-3">
        <div
          v-if="store.filteredFindings.value.length === 0"
          class="flex flex-col items-center justify-center gap-2.5 py-14 text-center text-[13px] text-[var(--text-muted)]"
        >
          <CheckCircle2 class="h-7 w-7" style="color: var(--accent-solid)" />
          <p class="max-w-[240px] leading-relaxed">{{ store.t('noFindings') }}</p>
        </div>

        <article
          v-for="finding in store.filteredFindings.value"
          :key="finding.id"
          class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 shadow-2xs transition-colors hover:border-[var(--border-strong)]"
        >
          <div class="flex items-start gap-2.5">
            <input
              type="checkbox"
              :checked="store.selectedFindingIds.value.has(finding.id)"
              class="mt-1 h-4 w-4 shrink-0 cursor-pointer accent-emerald-600"
              :aria-label="`Include ${finding.id} in Agent Prompt`"
              @change="store.toggleFindingSelection(finding.id)"
            />

            <div class="min-w-0 flex-1">
              <div class="flex items-center justify-between gap-2">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span
                    class="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] font-bold uppercase"
                    :class="severityClass(finding.severity)"
                  >
                    <AlertTriangle class="h-3 w-3" />
                    {{ finding.severity }}
                  </span>
                  <span
                    class="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]"
                  >
                    {{ domainLabel(finding.domain) }}
                  </span>
                </div>

                <div class="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    class="inline-flex cursor-pointer items-center gap-0.5 font-mono text-[11.5px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:underline"
                    @click="jumpTo(finding.filePath, finding.line)"
                  >
                    <span>{{ shortFileName(finding.filePath) }}{{ finding.line ? `:${finding.line}` : '' }}</span>
                    <ArrowUpRight class="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    class="flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                    :title="store.t('dismissFinding')"
                    :aria-label="`${store.t('dismissFinding')} ${finding.id}`"
                    @click="store.dismissFinding(finding.id)"
                  >
                    <EyeOff class="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <h3 class="mt-2 text-[13px] font-semibold leading-snug text-[var(--text-primary)]">
                {{ store.locale.value === 'zh' ? finding.titleZh : finding.title }}
              </h3>

              <p class="mt-1.5 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
                {{ store.locale.value === 'zh' ? finding.suggestionZh : finding.suggestion }}
              </p>

              <div
                v-if="finding.snippet"
                class="mt-2 truncate rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1.5 font-mono text-[11.5px] text-[var(--text-secondary)]"
                :title="finding.snippet"
              >
                {{ finding.snippet }}
              </div>
            </div>
          </div>
        </article>

        <!-- Collapsible Dismissed False-Positives Drawer -->
        <div
          v-if="store.dismissedFindings.value.length > 0"
          class="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)]/70 p-2.5"
        >
          <button
            type="button"
            class="flex w-full cursor-pointer items-center justify-between text-[12px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            :aria-expanded="showDismissed"
            @click="showDismissed = !showDismissed"
          >
            <span class="flex items-center gap-1.5">
              <ChevronDown v-if="showDismissed" class="h-3.5 w-3.5" aria-hidden="true" />
              <ChevronRight v-else class="h-3.5 w-3.5" aria-hidden="true" />
              <span>{{ store.t('dismissedSection') }} ({{ store.dismissedFindings.value.length }})</span>
            </span>
          </button>

          <div v-if="showDismissed" class="mt-2 space-y-1.5 border-t border-[var(--border-subtle)] pt-2">
            <div
              v-for="item in store.dismissedFindings.value"
              :key="item.id"
              class="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-subtle)] px-2.5 py-1.5 text-[11.5px]"
            >
              <span class="truncate text-[var(--text-muted)] line-through">
                {{ store.locale.value === 'zh' ? item.titleZh : item.title }}
              </span>
              <button
                type="button"
                class="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--accent-solid)] hover:text-[var(--text-primary)]"
                @click="store.restoreFinding(item.id)"
              >
                <RotateCcw class="h-3 w-3" aria-hidden="true" />
                <span>{{ store.t('restoreFinding') }}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </template>

    <!-- SPEC / REQUIREMENT CHECK TAB -->
    <SpecCheckPanel v-else-if="store.rightPanelTab.value === 'spec'" />

    <!-- REVIEW COMMENTS TAB -->
    <div v-else class="flex-1 space-y-2.5 overflow-y-auto p-3">
      <div
        v-if="store.comments.value.length === 0"
        class="flex flex-col items-center justify-center gap-2.5 py-14 text-center text-[13px] text-[var(--text-muted)]"
      >
        <MessageSquare class="h-6 w-6 opacity-70" />
        <p class="max-w-[250px] leading-relaxed">{{ store.t('noComments') }}</p>
      </div>

      <article
        v-for="comment in store.comments.value"
        :key="comment.id"
        class="rounded-xl border border-[var(--accent-soft-border)] bg-[var(--bg-surface)] p-3.5"
      >
        <div class="flex items-center justify-between gap-2">
          <button
            type="button"
            class="inline-flex cursor-pointer items-center gap-1 font-mono text-[12px] font-semibold hover:underline"
            style="color: var(--accent-soft-text)"
            @click="jumpTo(comment.filePath, comment.line)"
          >
            <span>{{ shortFileName(comment.filePath) }}{{ comment.line ? `:${comment.line}` : '' }}</span>
            <ArrowUpRight class="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            class="cursor-pointer text-[var(--text-muted)] hover:text-[var(--sev-critical-text)]"
            aria-label="Remove comment"
            @click="store.removeComment(comment.id)"
          >
            <Trash2 class="h-4 w-4" />
          </button>
        </div>

        <p class="mt-2 text-[13px] leading-relaxed text-[var(--text-primary)]">{{ comment.body }}</p>
      </article>
    </div>
  </aside>
</template>
