<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import {
  Check,
  ChevronDown,
  Command,
  FileUp,
  Github,
  HelpCircle,
  Languages,
  Layers,
  Loader2,
  Moon,
  Radio,
  RefreshCw,
  Search,
  Share2,
  Sparkles,
  Sun,
} from 'lucide-vue-next'
import { SAMPLE_PRESETS } from '@diffradar/core'
import { useRadarStore } from '../composables/useRadarStore'

const store = useRadarStore()
const prInput = ref('')
const sampleMenuOpen = ref(false)
const sampleDropdownRef = ref<HTMLElement | null>(null)
const shareCopied = ref(false)

async function handleShareLink() {
  const link = store.getShareUrl()
  if (!link) return
  try {
    await navigator.clipboard.writeText(link)
    shareCopied.value = true
    setTimeout(() => {
      shareCopied.value = false
    }, 1800)
  } catch {
    // ignore clipboard block
  }
}

async function handleInspectPr() {
  if (!prInput.value.trim()) return
  const ok = await store.loadGitHubPr(prInput.value)
  if (ok) {
    prInput.value = ''
  }
}

function handlePickSample(id: string) {
  store.loadSample(id)
  sampleMenuOpen.value = false
}

function handleDocumentClick(event: MouseEvent) {
  if (!sampleMenuOpen.value) return
  const target = event.target as Node | null
  if (target && sampleDropdownRef.value && !sampleDropdownRef.value.contains(target)) {
    sampleMenuOpen.value = false
  }
}

function handleDocumentKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && sampleMenuOpen.value) {
    sampleMenuOpen.value = false
  }
}

onMounted(() => {
  document.addEventListener('click', handleDocumentClick)
  document.addEventListener('keydown', handleDocumentKeydown)
})

onUnmounted(() => {
  document.removeEventListener('click', handleDocumentClick)
  document.removeEventListener('keydown', handleDocumentKeydown)
})
</script>

<template>
  <header
    class="sticky top-0 z-30 flex h-[58px] shrink-0 items-center justify-between gap-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 sm:gap-4 sm:px-4"
  >
    <!-- Brand -->
    <div class="flex shrink-0 items-center gap-2">
      <div
        class="accent-pill flex h-8 w-8 items-center justify-center rounded-lg border"
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" class="h-4.5 w-4.5" fill="none" stroke="currentColor" stroke-width="2.2">
          <circle cx="12" cy="12" r="9" opacity="0.35" />
          <circle cx="12" cy="12" r="5" opacity="0.65" />
          <path d="M12 12L18.5 5.5" stroke-linecap="round" />
          <circle cx="12" cy="12" r="1.6" fill="currentColor" />
        </svg>
      </div>
      <span class="hidden text-[16px] font-bold tracking-tight text-[var(--text-primary)] sm:inline">
        DiffRadar
      </span>
      <span
        v-if="store.isLocalMode.value"
        class="accent-pill hidden items-center gap-1 rounded-md border px-2 py-0.5 text-[11.5px] font-semibold md:inline-flex"
      >
        <Radio v-if="store.isWatching.value" class="h-3 w-3 animate-pulse" aria-hidden="true" />
        {{ store.t('localMode') }}
      </span>
      <button
        v-if="store.isLocalMode.value"
        type="button"
        :disabled="store.isRefreshingLocal.value"
        :title="store.t('refreshLocal')"
        :aria-label="store.t('refreshLocal')"
        class="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:opacity-50"
        @click="store.refreshLocalCli"
      >
        <RefreshCw
          class="h-3.5 w-3.5"
          :class="store.isRefreshingLocal.value ? 'animate-spin' : ''"
          aria-hidden="true"
        />
      </button>
    </div>

    <!-- Center: Clean PR Input + Always-Reachable Demos & Import -->
    <div data-tour="pr-bar" class="flex min-w-0 flex-1 items-center justify-center gap-1.5 sm:gap-2.5">
      <form
        class="hidden w-full max-w-[400px] items-center overflow-hidden rounded-lg border border-[var(--border-strong)] bg-[var(--bg-subtle)] transition-colors focus-within:border-[var(--accent-solid)] focus-within:ring-2 focus-within:ring-[var(--accent-solid)]/30 sm:flex"
        @submit.prevent="handleInspectPr"
      >
        <Search class="ml-2.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
        <input
          v-model="prInput"
          type="text"
          :placeholder="store.t('prPlaceholder')"
          class="h-9 w-full bg-transparent px-2 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:outline-none focus-visible:outline-none sm:text-[13px]"
          aria-label="GitHub Pull Request URL"
        />
        <button
          type="submit"
          :disabled="store.isLoadingPr.value || !prInput.trim()"
          class="flex h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap border-l border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[12.5px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] disabled:cursor-not-allowed disabled:opacity-50 sm:px-3.5 sm:text-[13px]"
        >
          <Loader2 v-if="store.isLoadingPr.value" class="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          <span>{{ store.isLoadingPr.value ? store.t('loading') : store.t('loadPr') }}</span>
        </button>
      </form>

      <!-- Sample Showcase Dropdown (accessible on all viewports) -->
      <div ref="sampleDropdownRef" class="relative shrink-0">
        <button
          type="button"
          :aria-expanded="sampleMenuOpen"
          aria-haspopup="menu"
          :aria-label="store.t('samples')"
          class="flex h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 text-[13px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] sm:px-3"
          @click="sampleMenuOpen = !sampleMenuOpen"
        >
          <Layers class="h-3.5 w-3.5 md:hidden" aria-hidden="true" />
          <span class="hidden md:inline">{{ store.t('samples') }}</span>
          <ChevronDown class="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <div
          v-if="sampleMenuOpen"
          role="menu"
          class="absolute right-0 mt-2 w-80 max-w-[calc(100vw-24px)] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1.5 shadow-2xl"
        >
          <button
            v-for="preset in SAMPLE_PRESETS"
            :key="preset.id"
            type="button"
            role="menuitem"
            class="flex w-full cursor-pointer flex-col items-start rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-[var(--bg-elevated)]"
            :class="store.activeSampleId.value === preset.id ? 'accent-pill border' : ''"
            @click="handlePickSample(preset.id)"
          >
            <span class="text-[13px] font-semibold text-[var(--text-primary)]">
              {{ store.locale.value === 'zh' ? preset.labelZh : preset.label }}
            </span>
            <span class="mt-1 text-[12px] leading-snug text-[var(--text-muted)]">
              {{ store.locale.value === 'zh' ? preset.descriptionZh : preset.description }}
            </span>
          </button>
        </div>
      </div>

      <!-- Import Modal Button (always reachable, icon-compact below xl) -->
      <button
        type="button"
        :aria-label="store.t('importDiff')"
        :title="store.t('importDiff')"
        class="flex h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 text-[13px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] xl:px-3"
        @click="store.isImportModalOpen.value = true"
      >
        <FileUp class="h-4 w-4" aria-hidden="true" />
        <span class="hidden xl:inline">{{ store.t('importDiff') }}</span>
      </button>

      <!-- Visible Command Palette Button (makes Ctrl+K immediately discoverable) -->
      <button
        type="button"
        :aria-label="`${store.t('cmdTrigger')} (Ctrl+K)`"
        :title="`${store.t('cmdTrigger')} (Ctrl+K)`"
        class="flex h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 text-[12.5px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] sm:px-2.5"
        @click="store.isCommandPaletteOpen.value = true"
      >
        <Command class="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
        <span class="hidden 2xl:inline">{{ store.t('cmdTrigger') }}</span>
        <kbd
          class="hidden rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10.5px] font-semibold leading-none text-[var(--text-muted)] sm:inline"
        >
          Ctrl K
        </kbd>
      </button>
    </div>

    <!-- Right Controls -->
    <div class="flex shrink-0 items-center gap-1.5 sm:gap-2">
      <button
        data-tour="export-btn"
        type="button"
        class="btn-primary flex h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-[13px] font-semibold sm:px-3.5"
        @click="store.isPromptDrawerOpen.value = true"
      >
        <Sparkles class="h-3.5 w-3.5" aria-hidden="true" />
        <span class="hidden sm:inline">{{ store.t('exportPrompt') }}</span>
        <span class="rounded-md bg-black/15 px-1.5 py-0.5 font-mono text-[11px] font-bold">
          {{ store.promptItemCount.value }}
        </span>
      </button>

      <button
        v-if="!store.isLocalMode.value"
        type="button"
        class="hidden h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] md:flex"
        :title="
          shareCopied
            ? store.t('copied')
            : store.locale.value === 'zh'
              ? '复制当前 PR 分享链接'
              : 'Copy shareable link'
        "
        aria-label="Copy shareable link"
        @click="handleShareLink"
      >
        <Check v-if="shareCopied" class="h-4 w-4" style="color: var(--accent-solid)" aria-hidden="true" />
        <Share2 v-else class="h-4 w-4" aria-hidden="true" />
      </button>

      <button
        type="button"
        class="flex h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 text-[12.5px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
        :title="`${store.t('guideBtn')} (?)`"
        :aria-label="store.t('guideBtn')"
        @click="store.openGuide"
      >
        <HelpCircle class="h-4 w-4" aria-hidden="true" />
        <span class="hidden lg:inline">{{ store.t('guideBtn') }}</span>
      </button>

      <button
        type="button"
        class="flex h-9 cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 text-[12.5px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] sm:px-2.5"
        :title="store.locale.value === 'en' ? 'Switch to 中文' : 'Switch to English'"
        aria-label="Toggle language"
        @click="store.toggleLocale"
      >
        <Languages class="h-3.5 w-3.5" aria-hidden="true" />
        <span class="font-mono">{{ store.locale.value === 'en' ? '中文' : 'EN' }}</span>
      </button>

      <button
        type="button"
        class="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
        :title="store.isDark.value ? 'Switch to Light Mode' : 'Switch to Dark Mode'"
        :aria-label="store.isDark.value ? 'Switch to Light Mode' : 'Switch to Dark Mode'"
        @click="store.toggleTheme"
      >
        <Sun v-if="store.isDark.value" class="h-4 w-4" aria-hidden="true" />
        <Moon v-else class="h-4 w-4" aria-hidden="true" />
      </button>

      <a
        href="https://github.com/Jeremychen03/DiffRadar"
        target="_blank"
        rel="noreferrer"
        class="hidden h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] sm:flex"
        title="DiffRadar on GitHub"
        aria-label="DiffRadar on GitHub"
      >
        <Github class="h-4 w-4" aria-hidden="true" />
      </a>
    </div>
  </header>

  <!-- Inline Error Banner with accessible live region -->
  <div
    v-if="store.loadError.value"
    role="alert"
    aria-live="assertive"
    class="sev-critical flex items-center justify-between border-b px-4 py-2 text-[13px] font-medium"
  >
    <span>{{ store.loadError.value }}</span>
    <button
      type="button"
      class="cursor-pointer rounded px-2 py-0.5 font-bold hover:opacity-75"
      aria-label="Dismiss error"
      @click="store.loadError.value = null"
    >
      ×
    </button>
  </div>

  <!-- Non-blocking GitHub API truncation / omission notice -->
  <div
    v-if="store.report.value.meta.warnings?.length"
    role="status"
    class="sev-medium flex items-center justify-between border-b px-4 py-1.5 text-[12px] font-medium"
  >
    <span>{{ store.report.value.meta.warnings.join(' · ') }}</span>
  </div>
</template>
