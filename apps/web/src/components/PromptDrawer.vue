<script setup lang="ts">
import { computed, ref } from 'vue'
import { Check, Copy, Download, Sparkles, X } from 'lucide-vue-next'
import type { PromptTarget } from '@diffradar/core'
import { useDialogFocus } from '../composables/useDialogFocus'
import { useRadarStore } from '../composables/useRadarStore'

const store = useRadarStore()
const drawerRef = ref<HTMLElement | null>(null)
const preRef = ref<HTMLElement | null>(null)
const copyState = ref<'idle' | 'copied' | 'fallback'>('idle')

useDialogFocus(drawerRef, () => store.isPromptDrawerOpen.value)

const targets = computed<Array<{ key: PromptTarget; label: string }>>(() => [
  { key: 'universal', label: store.t('targetUniversal') },
  { key: 'claude-code', label: store.t('targetClaude') },
  { key: 'codex', label: store.t('targetCodex') },
  { key: 'antigravity', label: store.t('targetAntigravity') },
  { key: 'cursor', label: store.t('targetCursor') },
  { key: 'github-pr', label: store.t('targetGithub') },
])

function downloadPromptFile() {
  if (typeof window === 'undefined') return
  const ext =
    store.promptTarget.value === 'claude-code' || store.promptTarget.value === 'antigravity'
      ? 'xml'
      : 'md'
  const filename = `diffradar-${store.promptTarget.value}.${ext}`
  const blob = new Blob([store.compiledPrompt.value], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

async function copyCompiledPrompt() {
  try {
    await navigator.clipboard.writeText(store.compiledPrompt.value)
    copyState.value = 'copied'
  } catch {
    // Graceful fallback if clipboard API is unavailable (e.g. HTTP non-localhost)
    if (preRef.value && typeof window !== 'undefined') {
      const range = document.createRange()
      range.selectNodeContents(preRef.value)
      const sel = window.getSelection()
      sel?.removeAllRanges()
      sel?.addRange(range)
    }
    copyState.value = 'fallback'
  }
  setTimeout(() => {
    copyState.value = 'idle'
  }, 2400)
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="store.isPromptDrawerOpen.value"
      class="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-[2px]"
      @click.self="store.isPromptDrawerOpen.value = false"
    >
      <div
        ref="drawerRef"
        tabindex="-1"
        class="flex h-full w-full max-w-[640px] flex-col border-l border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl"
        role="dialog"
        aria-modal="true"
        :aria-label="store.t('promptTitle')"
      >
        <div class="flex items-start justify-between border-b border-[var(--border-subtle)] px-5 py-4">
          <div>
            <h2 class="flex items-center gap-2 text-[15px] font-semibold text-[var(--text-primary)]">
              <Sparkles class="h-4.5 w-4.5" style="color: var(--accent-solid)" aria-hidden="true" />
              <span>{{ store.t('promptTitle') }}</span>
            </h2>
            <p class="mt-1 text-[13px] text-[var(--text-muted)]">
              {{ store.t('promptSubtitle') }}
            </p>
          </div>
          <button
            type="button"
            class="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            aria-label="Close drawer"
            @click="store.isPromptDrawerOpen.value = false"
          >
            <X class="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div class="space-y-3 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-5 py-3.5">
          <div class="flex flex-wrap gap-2" role="tablist" aria-label="Prompt format">
            <button
              v-for="item in targets"
              :key="item.key"
              type="button"
              role="tab"
              :aria-selected="store.promptTarget.value === item.key"
              class="cursor-pointer rounded-lg border px-3 py-1.5 text-[12.5px] font-medium transition-colors"
              :class="
                store.promptTarget.value === item.key
                  ? 'accent-pill font-semibold'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
              "
              @click="store.promptTarget.value = item.key"
            >
              {{ item.label }}
            </button>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-[var(--text-secondary)]">
            <div class="flex flex-wrap items-center gap-4">
              <label class="flex cursor-pointer items-center gap-2">
                <input
                  v-model="store.includeFindingsInPrompt.value"
                  type="checkbox"
                  class="h-4 w-4 accent-emerald-600"
                />
                <span>{{ store.t('includeFindings') }} ({{ store.selectedFindingIds.value.size }})</span>
              </label>

              <label class="flex cursor-pointer items-center gap-2">
                <input
                  v-model="store.includeCommentsInPrompt.value"
                  type="checkbox"
                  class="h-4 w-4 accent-emerald-600"
                />
                <span>{{ store.t('includeComments') }} ({{ store.comments.value.length }})</span>
              </label>
            </div>

            <span
              class="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-0.5 font-mono text-[12px] font-medium text-[var(--text-secondary)]"
            >
              {{
                store.locale.value === 'zh'
                  ? `约 ${store.promptTokenCount.value} Tokens`
                  : `~${store.promptTokenCount.value} ${store.t('estTokens')}`
              }}
            </span>
          </div>
        </div>

        <div class="flex-1 overflow-auto p-5">
          <pre
            ref="preRef"
            class="min-h-full whitespace-pre-wrap rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4 font-mono text-[12.5px] leading-relaxed text-[var(--text-primary)]"
          >{{ store.compiledPrompt.value }}</pre>
        </div>

        <div class="flex items-center justify-between gap-2.5 border-t border-[var(--border-subtle)] px-5 py-3.5">
          <span
            aria-live="polite"
            class="text-[12.5px] font-medium"
            :style="{ color: copyState === 'fallback' ? 'var(--sev-high-text)' : 'var(--accent-soft-text)' }"
          >
            <template v-if="copyState === 'copied'">{{ store.t('copied') }}</template>
            <template v-else-if="copyState === 'fallback'">
              {{ store.locale.value === 'zh' ? '已自动全选内容，请按 Ctrl+C 复制' : 'Text selected — press Ctrl+C / Cmd+C to copy' }}
            </template>
          </span>

          <div class="flex items-center gap-2">
            <button
              type="button"
              class="cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-[13px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
              @click="store.isPromptDrawerOpen.value = false"
            >
              {{ store.t('cancel') }}
            </button>
            <button
              type="button"
              class="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
              @click="downloadPromptFile"
            >
              <Download class="h-3.5 w-3.5" aria-hidden="true" />
              <span>{{ store.t('downloadMd') }}</span>
            </button>
            <button
              type="button"
              class="btn-primary flex cursor-pointer items-center gap-1.5 rounded-lg px-4 py-2 text-[13px] font-semibold"
              @click="copyCompiledPrompt"
            >
              <Check v-if="copyState === 'copied'" class="h-4 w-4" aria-hidden="true" />
              <Copy v-else class="h-4 w-4" aria-hidden="true" />
              <span>{{ copyState === 'copied' ? store.t('copied') : store.t('copyPrompt') }}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>
