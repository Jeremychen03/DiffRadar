<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  CheckCircle2,
  ClipboardCheck,
  FileCode2,
  HelpCircle,
  Languages,
  Layers,
  Moon,
  Network,
  PanelLeft,
  PanelRight,
  RotateCcw,
  Search,
  Sparkles,
  Sun,
  Terminal,
  Type,
  WrapText,
} from 'lucide-vue-next'
import { SAMPLE_PRESETS } from '@diffradar/core'
import { useDialogFocus } from '../composables/useDialogFocus'
import { useRadarStore } from '../composables/useRadarStore'

const store = useRadarStore()
const dialogRef = ref<HTMLElement | null>(null)
const query = ref('')
const activeIdx = ref(0)

useDialogFocus(dialogRef, () => store.isCommandPaletteOpen.value)

interface CommandItem {
  id: string
  section: 'files' | 'actions' | 'presets'
  title: string
  subtitle?: string
  badge?: string
  viewed?: boolean
  icon:
    | 'file'
    | 'graph'
    | 'export'
    | 'theme'
    | 'lang'
    | 'guide'
    | 'cli'
    | 'demo'
    | 'check'
    | 'panelLeft'
    | 'panelRight'
    | 'spec'
    | 'wrap'
    | 'font'
    | 'reset'
  run: () => void
}

const allItems = computed<CommandItem[]>(() => {
  const isZh = store.locale.value === 'zh'
  const items: CommandItem[] = []

  // 1. Changed Files
  for (const file of store.report.value.files) {
    items.push({
      id: `file:${file.path}`,
      section: 'files',
      title: file.path.split('/').pop() ?? file.path,
      subtitle: file.path,
      badge: file.findingsCount > 0 ? `${file.findingsCount}` : undefined,
      viewed: store.isFileViewed(file.path),
      icon: 'file',
      run: () => {
        if (store.mainViewMode.value === 'graph') store.mainViewMode.value = 'diff'
        store.selectFile(file.path, null)
      },
    })
  }

  // 2. Quick Actions
  items.push(
    {
      id: 'act:export',
      section: 'actions',
      title: store.t('exportPrompt'),
      subtitle: isZh ? '打开 Agent 修复指令导出抽屉 (e)' : 'Open Agent Fix Prompt drawer (e)',
      icon: 'export',
      run: () => {
        store.isPromptDrawerOpen.value = true
      },
    },
    {
      id: 'act:graph',
      section: 'actions',
      title: isZh ? '切换代码 Diff / 影响面图谱' : 'Toggle Code Diff / Impact Graph',
      subtitle: 'Shortcut: g',
      icon: 'graph',
      run: () => {
        store.mainViewMode.value = store.mainViewMode.value === 'graph' ? 'diff' : 'graph'
      },
    },
    {
      id: 'act:viewed',
      section: 'actions',
      title: isZh ? '标记当前文件已审并跳下一个' : 'Mark current file viewed & advance',
      subtitle: 'Shortcut: v',
      icon: 'check',
      run: () => {
        if (store.selectedFile.value) {
          store.toggleFileViewed(store.selectedFile.value.path, true)
        }
      },
    },
    {
      id: 'act:import',
      section: 'actions',
      title: isZh ? '打开导入 Diff / CLI / CI 接入' : 'Open Import Diff / CLI / CI Setup',
      icon: 'cli',
      run: () => {
        store.isImportModalOpen.value = true
      },
    },
    {
      id: 'act:theme',
      section: 'actions',
      title: store.isDark.value
        ? isZh
          ? '切换到浅色模式'
          : 'Switch to Light Mode'
        : isZh
          ? '切换到暗黑模式'
          : 'Switch to Dark Mode',
      icon: 'theme',
      run: () => store.toggleTheme(),
    },
    {
      id: 'act:lang',
      section: 'actions',
      title: isZh ? 'Switch UI Language to English' : '切换界面语言为简体中文',
      icon: 'lang',
      run: () => store.toggleLocale(),
    },
    {
      id: 'act:guide',
      section: 'actions',
      title: store.t('guideBtn'),
      subtitle: 'Shortcut: ?',
      icon: 'guide',
      run: () => store.openGuide(),
    },
    {
      id: 'act:spec',
      section: 'actions',
      title: isZh ? '打开需求与验收核对面板（Spec）' : 'Open Requirement & Spec Check Tab',
      icon: 'spec',
      run: () => {
        store.isRightPanelOpen.value = true
        store.rightPanelTab.value = 'spec'
      },
    },
    {
      id: 'act:left-panel',
      section: 'actions',
      title: isZh ? '折叠 / 展开左侧文件栏' : 'Toggle Left File Sidebar',
      subtitle: 'Shortcut: [',
      icon: 'panelLeft',
      run: () => {
        store.isLeftSidebarOpen.value = !store.isLeftSidebarOpen.value
      },
    },
    {
      id: 'act:right-panel',
      section: 'actions',
      title: isZh ? '折叠 / 展开右侧风险雷达' : 'Toggle Right Risk Radar Panel',
      subtitle: 'Shortcut: ]',
      icon: 'panelRight',
      run: () => {
        store.isRightPanelOpen.value = !store.isRightPanelOpen.value
      },
    },
    {
      id: 'act:wrap',
      section: 'actions',
      title: isZh
        ? `切换代码自动换行（当前：${store.codeWordWrap.value ? '开' : '关'}）`
        : `Toggle Code Word Wrap (currently ${store.codeWordWrap.value ? 'ON' : 'OFF'})`,
      icon: 'wrap',
      run: () => store.toggleCodeWordWrap(),
    },
    {
      id: 'act:font-up',
      section: 'actions',
      title: `${store.t('fontSizeLarger')} (${store.codeFontSize.value}px → ${Math.min(20, store.codeFontSize.value + 1)}px)`,
      icon: 'font',
      run: () => store.setCodeFontSize(store.codeFontSize.value + 1),
    },
    {
      id: 'act:font-down',
      section: 'actions',
      title: `${store.t('fontSizeSmaller')} (${store.codeFontSize.value}px → ${Math.max(11, store.codeFontSize.value - 1)}px)`,
      icon: 'font',
      run: () => store.setCodeFontSize(store.codeFontSize.value - 1),
    },
    {
      id: 'act:reset-layout',
      section: 'actions',
      title: store.t('resetLayout'),
      icon: 'reset',
      run: () => store.resetLayout(),
    },
  )

  // 3. Built-in Demos & Quick Live PRs
  for (const preset of SAMPLE_PRESETS) {
    items.push({
      id: `demo:${preset.id}`,
      section: 'presets',
      title: isZh ? preset.labelZh : preset.label,
      subtitle: isZh ? preset.descriptionZh : preset.description,
      icon: 'demo',
      run: () => store.loadSample(preset.id),
    })
  }

  return items
})

const filteredItems = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return allItems.value.slice(0, 14)
  return allItems.value
    .filter((item) => `${item.title} ${item.subtitle ?? ''}`.toLowerCase().includes(q))
    .slice(0, 14)
})

let pendingEnterItem: CommandItem | null = null

watch(
  () => store.isCommandPaletteOpen.value,
  (open) => {
    pendingEnterItem = null
    if (open) {
      query.value = ''
      activeIdx.value = 0
    }
  },
)

watch(query, () => {
  pendingEnterItem = null
  activeIdx.value = 0
})

function executeItem(item: CommandItem) {
  pendingEnterItem = null
  store.isCommandPaletteOpen.value = false
  item.run()
}

function handleKeydown(event: KeyboardEvent) {
  if (event.isComposing || event.keyCode === 229) return
  const list = filteredItems.value
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    if (list.length > 0) activeIdx.value = (activeIdx.value + 1) % list.length
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    if (list.length > 0) activeIdx.value = (activeIdx.value - 1 + list.length) % list.length
  } else if (event.key === 'Enter') {
    event.preventDefault()
    event.stopPropagation()
    pendingEnterItem = list[activeIdx.value] ?? null
  } else if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    pendingEnterItem = null
    store.isCommandPaletteOpen.value = false
  }
}

function handleKeyup(event: KeyboardEvent) {
  if (event.key === 'Enter' && pendingEnterItem) {
    event.preventDefault()
    event.stopPropagation()
    const chosen = pendingEnterItem
    pendingEnterItem = null
    executeItem(chosen)
  }
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="store.isCommandPaletteOpen.value"
      class="fixed inset-0 z-[65] flex items-start justify-center bg-black/55 px-4 pt-[12vh] backdrop-blur-[2px]"
      @click.self="store.isCommandPaletteOpen.value = false"
    >
      <div
        ref="dialogRef"
        tabindex="-1"
        role="dialog"
        aria-modal="true"
        aria-label="Command Palette"
        class="w-full max-w-[560px] overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl"
        @keydown="handleKeydown"
        @keyup="handleKeyup"
      >
        <div class="flex items-center border-b border-[var(--border-subtle)] px-4 py-3 transition-colors focus-within:border-[var(--accent-solid)]">
          <Search class="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
          <input
            v-model="query"
            type="text"
            :placeholder="store.t('cmdPlaceholder')"
            :aria-label="store.t('cmdPlaceholder')"
            class="w-full bg-transparent px-3 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:outline-none focus-visible:outline-none sm:text-[14px]"
          />
          <kbd
            class="shrink-0 rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--text-muted)]"
          >
            ESC
          </kbd>
        </div>

        <div class="max-h-[380px] overflow-y-auto p-2">
          <div
            v-if="filteredItems.length === 0"
            class="py-10 text-center text-[13px] text-[var(--text-muted)]"
          >
            {{ store.t('cmdNoResults') }}
          </div>

          <button
            v-for="(item, idx) in filteredItems"
            :key="item.id"
            type="button"
            class="flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors"
            :class="
              idx === activeIdx
                ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
            "
            @mouseenter="activeIdx = idx"
            @click="executeItem(item)"
          >
            <div class="flex min-w-0 items-center gap-2.5">
              <FileCode2 v-if="item.icon === 'file'" class="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
              <Network v-else-if="item.icon === 'graph'" class="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
              <Sparkles v-else-if="item.icon === 'export'" class="h-4 w-4 shrink-0" style="color: var(--accent-solid)" aria-hidden="true" />
              <CheckCircle2 v-else-if="item.icon === 'check'" class="h-4 w-4 shrink-0" style="color: var(--accent-solid)" aria-hidden="true" />
              <Terminal v-else-if="item.icon === 'cli'" class="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
              <Sun v-else-if="item.icon === 'theme' && store.isDark.value" class="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
              <Moon v-else-if="item.icon === 'theme'" class="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
              <Languages v-else-if="item.icon === 'lang'" class="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
              <HelpCircle v-else-if="item.icon === 'guide'" class="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
              <PanelLeft v-else-if="item.icon === 'panelLeft'" class="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
              <PanelRight v-else-if="item.icon === 'panelRight'" class="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
              <ClipboardCheck v-else-if="item.icon === 'spec'" class="h-4 w-4 shrink-0" style="color: var(--accent-solid)" aria-hidden="true" />
              <WrapText v-else-if="item.icon === 'wrap'" class="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
              <Type v-else-if="item.icon === 'font'" class="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
              <RotateCcw v-else-if="item.icon === 'reset'" class="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
              <Layers v-else class="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />

              <div class="min-w-0">
                <div class="truncate text-[13px] font-semibold text-[var(--text-primary)]">
                  {{ item.title }}
                </div>
                <div v-if="item.subtitle" class="truncate font-mono text-[11.5px] text-[var(--text-muted)]">
                  {{ item.subtitle }}
                </div>
              </div>
            </div>

            <div class="flex shrink-0 items-center gap-1.5">
              <CheckCircle2
                v-if="item.viewed"
                class="h-3.5 w-3.5"
                style="color: var(--accent-solid)"
                aria-hidden="true"
              />
              <span
                v-if="item.badge"
                class="sev-critical rounded border px-1.5 py-0.5 font-mono text-[11px] font-bold"
              >
                {{ item.badge }}
              </span>
            </div>
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
