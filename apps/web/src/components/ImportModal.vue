<script setup lang="ts">
import { ref } from 'vue'
import { Bookmark, Check, Copy, Eye, EyeOff, FileCode, Github, Loader2, Terminal, Upload, X } from 'lucide-vue-next'
import { useDialogFocus } from '../composables/useDialogFocus'
import { useRadarStore } from '../composables/useRadarStore'

const store = useRadarStore()
const dialogRef = ref<HTMLElement | null>(null)
const tab = ref<'pr' | 'paste' | 'upload' | 'cli'>('pr')
const prUrl = ref('')
const token = ref('')
const showToken = ref(false)
const rawDiffText = ref('')
const customTitle = ref('')
const copiedSnippetKey = ref<string | null>(null)

const CLI_SNIPPETS = [
  {
    key: 'local',
    labelEn: 'Review local uncommitted changes + new AI files',
    labelZh: '审查本地工作区改动 + AI 新建的未追踪文件',
    code: 'npx diffradar',
  },
  {
    key: 'watch',
    labelEn: 'Live-watch while Claude Code / Cursor edits files',
    labelZh: '实时监听模式（AI 每改一次代码自动刷新面板）',
    code: 'npx diffradar --watch',
  },
  {
    key: 'ci',
    labelEn: 'CI risk gate (exits 1 if High/Critical detected)',
    labelZh: 'GitHub Actions / CI 风险门禁（发现高危返回退出码 1）',
    code: 'npx diffradar --base origin/main --ci --fail-on high',
  },
]

const GH_ACTION_SNIPPET = `- name: DiffRadar Security & AI Risk Gate
  run: npx diffradar --base origin/\${{ github.base_ref }} --ci --fail-on high`

const BOOKMARKLET_HREF =
  "javascript:(()=>{const u=location.href;if(/github\\.com\\/[^/]+\\/[^/]+\\/(pull\\/\\d+|commit\\/[a-f0-9]+|compare\\/)/i.test(u)){window.open('https://jeremychen03.github.io/DiffRadar/?pr='+encodeURIComponent(u),'_blank')}else{alert('Open any GitHub PR, Commit, or Compare page first.')}})()"

async function copySnippet(key: string, text: string) {
  try {
    await navigator.clipboard.writeText(text)
    copiedSnippetKey.value = key
    setTimeout(() => {
      if (copiedSnippetKey.value === key) copiedSnippetKey.value = null
    }, 1600)
  } catch {
    // ignore
  }
}

const QUICK_REAL_PRS = [
  { ref: 'vitejs/vite#24651', tagEn: '21 files · Impact Graph', tagZh: '21 文件 · 图谱与导出变更' },
  { ref: 'vitest-dev/vitest#12441', tagEn: 'CI Workflow Alert', tagZh: '高危 CI 工作流告警' },
  { ref: 'vuejs/core#16910', tagEn: 'Vue 3 Compiler', tagZh: 'Vue 3 核心编译 PR' },
]

useDialogFocus(dialogRef, () => store.isImportModalOpen.value)

async function handleQuickPr(refStr: string) {
  prUrl.value = refStr
  const ok = await store.loadGitHubPr(refStr, token.value || undefined)
  if (ok) {
    store.isImportModalOpen.value = false
  }
}

async function handleLoadPr() {
  const ok = await store.loadGitHubPr(prUrl.value, token.value || undefined)
  if (ok) {
    store.isImportModalOpen.value = false
  }
}

function handlePasteAnalyze() {
  const ok = store.loadRawDiff(rawDiffText.value, customTitle.value.trim() || 'Pasted Git Diff')
  if (ok) {
    store.isImportModalOpen.value = false
  }
}

async function handleFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const selected = input.files?.[0]
  if (!selected) return
  const content = await selected.text()
  const ok = store.loadRawDiff(content, selected.name)
  if (ok) {
    store.isImportModalOpen.value = false
  }
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="store.isImportModalOpen.value"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      @click.self="store.isImportModalOpen.value = false"
    >
      <div
        ref="dialogRef"
        tabindex="-1"
        class="w-full max-w-[600px] overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl"
        role="dialog"
        aria-modal="true"
        :aria-label="store.t('importTitle')"
      >
        <div class="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
          <h2 class="text-[15px] font-semibold text-[var(--text-primary)]">{{ store.t('importTitle') }}</h2>
          <button
            type="button"
            class="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            aria-label="Close modal"
            @click="store.isImportModalOpen.value = false"
          >
            <X class="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div
          class="flex gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-5 pt-2.5"
          role="tablist"
        >
          <button
            type="button"
            role="tab"
            :aria-selected="tab === 'pr'"
            class="flex cursor-pointer items-center gap-1.5 border-b-2 px-3 pb-2.5 text-[13px] font-semibold transition-colors"
            :class="
              tab === 'pr'
                ? 'border-[var(--accent-solid)] text-[var(--text-primary)]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            "
            @click="tab = 'pr'"
          >
            <Github class="h-4 w-4" aria-hidden="true" />
            <span>{{ store.t('importTabPr') }}</span>
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="tab === 'paste'"
            class="flex cursor-pointer items-center gap-1.5 border-b-2 px-3 pb-2.5 text-[13px] font-semibold transition-colors"
            :class="
              tab === 'paste'
                ? 'border-[var(--accent-solid)] text-[var(--text-primary)]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            "
            @click="tab = 'paste'"
          >
            <FileCode class="h-4 w-4" aria-hidden="true" />
            <span>{{ store.t('importTabPaste') }}</span>
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="tab === 'upload'"
            class="flex cursor-pointer items-center gap-1.5 border-b-2 px-3 pb-2.5 text-[13px] font-semibold transition-colors"
            :class="
              tab === 'upload'
                ? 'border-[var(--accent-solid)] text-[var(--text-primary)]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            "
            @click="tab = 'upload'"
          >
            <Upload class="h-4 w-4" aria-hidden="true" />
            <span>{{ store.t('importTabUpload') }}</span>
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="tab === 'cli'"
            class="flex cursor-pointer items-center gap-1.5 border-b-2 px-3 pb-2.5 text-[13px] font-semibold transition-colors"
            :class="
              tab === 'cli'
                ? 'border-[var(--accent-solid)] text-[var(--text-primary)]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            "
            @click="tab = 'cli'"
          >
            <Terminal class="h-4 w-4" aria-hidden="true" />
            <span>{{ store.t('importTabCli') }}</span>
          </button>
        </div>

        <div class="p-5">
          <form v-if="tab === 'pr'" class="space-y-4" @submit.prevent="handleLoadPr">
            <div>
              <label for="dr-pr-url" class="mb-1.5 block text-[12.5px] font-semibold text-[var(--text-primary)]">
                {{ store.t('importTabPr') }}
              </label>
              <input
                id="dr-pr-url"
                v-model="prUrl"
                type="text"
                autocomplete="url"
                :placeholder="store.t('prPlaceholder')"
                class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3.5 py-2.5 font-mono text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-solid)] sm:text-[13px]"
              />
              <div class="mt-2 flex flex-wrap items-center gap-1.5">
                <span class="text-[11.5px] text-[var(--text-muted)]">
                  {{ store.locale.value === 'zh' ? '一键试测真实 PR：' : 'Try live PR:' }}
                </span>
                <button
                  v-for="item in QUICK_REAL_PRS"
                  :key="item.ref"
                  type="button"
                  :disabled="store.isLoadingPr.value"
                  class="cursor-pointer rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[11.5px] text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-solid)] hover:text-[var(--text-primary)] disabled:opacity-50"
                  :title="store.locale.value === 'zh' ? item.tagZh : item.tagEn"
                  @click="handleQuickPr(item.ref)"
                >
                  {{ item.ref }}
                </button>
              </div>
            </div>

            <div>
              <label for="dr-gh-token" class="mb-1.5 block text-[12px] text-[var(--text-muted)]">
                {{ store.t('tokenOptional') }}
              </label>
              <div class="relative flex items-center">
                <input
                  id="dr-gh-token"
                  v-model="token"
                  :type="showToken ? 'text' : 'password'"
                  autocomplete="off"
                  placeholder="ghp_... (optional)"
                  class="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] py-2 pr-10 pl-3.5 font-mono text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-solid)] sm:text-[13px]"
                />
                <button
                  type="button"
                  :aria-label="showToken ? 'Hide token' : 'Show token'"
                  :aria-pressed="showToken"
                  class="absolute right-2 flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                  @click="showToken = !showToken"
                >
                  <EyeOff v-if="showToken" class="h-4 w-4" aria-hidden="true" />
                  <Eye v-else class="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div class="flex justify-end pt-1">
              <button
                type="submit"
                :disabled="store.isLoadingPr.value || !prUrl.trim()"
                class="btn-primary flex cursor-pointer items-center gap-1.5 rounded-lg px-4 py-2 text-[13px] font-semibold disabled:opacity-50"
              >
                <Loader2 v-if="store.isLoadingPr.value" class="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>{{ store.t('loadPr') }}</span>
              </button>
            </div>

            <!-- 1-Click GitHub PR Bookmarklet -->
            <div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--text-primary)]">
                    <Bookmark class="h-3.5 w-3.5" style="color: var(--accent-solid)" aria-hidden="true" />
                    <span>{{ store.t('bookmarkletTitle') }}</span>
                  </div>
                  <p class="mt-0.5 text-[11.5px] leading-snug text-[var(--text-muted)]">
                    {{ store.t('bookmarkletHint') }}
                  </p>
                </div>
                <div class="flex shrink-0 items-center gap-1.5">
                  <a
                    :href="BOOKMARKLET_HREF"
                    class="accent-pill inline-flex cursor-grab items-center gap-1 rounded-lg border px-2.5 py-1 text-[11.5px] font-semibold no-underline"
                    @click.prevent="copySnippet('bookmarklet', BOOKMARKLET_HREF)"
                  >
                    {{ store.t('bookmarkletBtn') }}
                  </a>
                  <button
                    type="button"
                    class="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    @click="copySnippet('bookmarklet', BOOKMARKLET_HREF)"
                  >
                    <Check v-if="copiedSnippetKey === 'bookmarklet'" class="h-3 w-3" style="color: var(--accent-solid)" aria-hidden="true" />
                    <Copy v-else class="h-3 w-3" aria-hidden="true" />
                    <span>{{ copiedSnippetKey === 'bookmarklet' ? store.t('copied') : 'Copy' }}</span>
                  </button>
                </div>
              </div>
            </div>
          </form>

          <form v-else-if="tab === 'paste'" class="space-y-3.5" @submit.prevent="handlePasteAnalyze">
            <div>
              <label for="dr-diff-title" class="mb-1.5 block text-[12.5px] font-semibold text-[var(--text-primary)]">
                {{ store.locale.value === 'zh' ? '标题（可选）' : 'Title (optional)' }}
              </label>
              <input
                id="dr-diff-title"
                v-model="customTitle"
                type="text"
                placeholder="feat/refactor-checkout"
                class="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-solid)] sm:text-[13px]"
              />
            </div>

            <div>
              <label for="dr-diff-raw" class="mb-1.5 block text-[12.5px] font-semibold text-[var(--text-primary)]">
                {{ store.t('importTabPaste') }}
              </label>
              <textarea
                id="dr-diff-raw"
                v-model="rawDiffText"
                rows="8"
                :placeholder="store.t('pastePlaceholder')"
                class="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-subtle)] p-3 font-mono text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-solid)] sm:text-[12.5px]"
              />
            </div>

            <div class="flex justify-end">
              <button
                type="submit"
                :disabled="!rawDiffText.trim()"
                class="btn-primary cursor-pointer rounded-lg px-4 py-2 text-[13px] font-semibold disabled:opacity-50"
              >
                {{ store.t('analyzeNow') }}
              </button>
            </div>
          </form>

          <label
            v-else-if="tab === 'upload'"
            class="flex cursor-pointer flex-col items-center justify-center gap-2.5 rounded-xl border-2 border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)] px-6 py-12 text-center transition-colors hover:border-[var(--accent-solid)]"
          >
            <Upload class="h-6 w-6" style="color: var(--accent-solid)" aria-hidden="true" />
            <span class="text-[13px] font-medium text-[var(--text-primary)]">{{ store.t('dropFileHint') }}</span>
            <input type="file" accept=".diff,.patch,.txt" class="sr-only" @change="handleFileChange" />
          </label>

          <!-- Local CLI & GitHub Actions Quick Setup Tab -->
          <div v-else class="space-y-3">
            <div
              v-for="item in CLI_SNIPPETS"
              :key="item.key"
              class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3"
            >
              <div class="mb-1.5 flex items-center justify-between gap-2">
                <span class="text-[12px] font-medium text-[var(--text-secondary)]">
                  {{ store.locale.value === 'zh' ? item.labelZh : item.labelEn }}
                </span>
                <button
                  type="button"
                  class="flex cursor-pointer items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11.5px] font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                  @click="copySnippet(item.key, item.code)"
                >
                  <Check v-if="copiedSnippetKey === item.key" class="h-3 w-3" style="color: var(--accent-solid)" aria-hidden="true" />
                  <Copy v-else class="h-3 w-3" aria-hidden="true" />
                  <span>{{ copiedSnippetKey === item.key ? store.t('copied') : 'Copy' }}</span>
                </button>
              </div>
              <pre class="overflow-x-auto font-mono text-[12.5px] font-semibold text-[var(--text-primary)]">{{ item.code }}</pre>
            </div>

            <div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
              <div class="mb-1.5 flex items-center justify-between gap-2">
                <span class="text-[12px] font-medium text-[var(--text-secondary)]">
                  {{ store.locale.value === 'zh' ? 'GitHub Actions 步骤片段' : 'GitHub Actions step snippet' }}
                </span>
                <button
                  type="button"
                  class="flex cursor-pointer items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11.5px] font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                  @click="copySnippet('gha', GH_ACTION_SNIPPET)"
                >
                  <Check v-if="copiedSnippetKey === 'gha'" class="h-3 w-3" style="color: var(--accent-solid)" aria-hidden="true" />
                  <Copy v-else class="h-3 w-3" aria-hidden="true" />
                  <span>{{ copiedSnippetKey === 'gha' ? store.t('copied') : 'Copy' }}</span>
                </button>
              </div>
              <pre class="overflow-x-auto font-mono text-[12px] leading-relaxed text-[var(--text-primary)]">{{ GH_ACTION_SNIPPET }}</pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>
