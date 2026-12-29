<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  FileCode2,
  FolderTree,
  Search,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-vue-next'
import { useDialogFocus } from '../composables/useDialogFocus'
import { useRadarStore } from '../composables/useRadarStore'

const store = useRadarStore()
const cardRef = ref<HTMLElement | null>(null)
useDialogFocus(cardRef, () => store.isGuideOpen.value)

interface TourStep {
  id: string
  selector: string | null
  placement: 'center' | 'bottom' | 'right' | 'left' | 'top'
  titleEn: string
  titleZh: string
  badgeEn: string
  badgeZh: string
  bodyEn: string
  bodyZh: string
  tipsEn?: string[]
  tipsZh?: string[]
}

const STEPS: TourStep[] = [
  {
    id: 'welcome-pr-101',
    selector: null,
    placement: 'center',
    badgeEn: 'PR 101 · Quick Start',
    badgeZh: '新手入门 · 1 分钟看懂 PR',
    titleEn: 'Welcome to DiffRadar — Learn & Review PRs Easily',
    titleZh: '欢迎使用 DiffRadar — 零基础也能轻松看懂与审查 PR',
    bodyEn:
      'A Pull Request (PR) is a proposal to merge code changes into a project. Reviewing a PR means checking what changed before merging so bugs and security leaks never ship.',
    bodyZh:
      '在 GitHub 上，PR（Pull Request）就是提交代码合并前的“体检申请单”。所谓审查 PR，就是在代码合并之前，看清改了哪些文件、有没有漏掉测试或埋下安全漏洞。',
    tipsEn: [
      '+ Green lines mean newly added code; - Red lines mean deleted code.',
      'DiffRadar automatically scans 24 security & AI-coding rules offline (no API key needed).',
      'Click "Next" to take a 30-second tour of every panel. You can reopen this guide anytime!',
    ],
    tipsZh: [
      '+ 绿色行表示「新增代码」，- 红色行表示「删除代码」，M / A / D 分别代表修改 / 新增 / 删除文件。',
      'DiffRadar 会离线自动运行 24 条安全与 AI 暗坑检测规则，帮新手和资深开发者快速定位问题。',
      '点「下一步」30 秒认识页面每个区域的作用；以后随时点顶部「使用向导」或按 ? 键都能重新打开！',
    ],
  },
  {
    id: 'pr-bar',
    selector: '[data-tour="pr-bar"]',
    placement: 'bottom',
    badgeEn: 'Step 1 · Load Any PR',
    badgeZh: '区域 1 · 导入 PR 或体验演示',
    titleEn: 'Paste a GitHub PR, Switch Demos, or Import Diff',
    titleZh: '粘贴任意 GitHub PR 链接、切换样例或导入本地改动',
    bodyEn:
      'Paste any public GitHub PR link (like vuejs/core#16910) to inspect it live in your browser. Not sure where to start? Click "Demos" to explore 3 realistic risky PRs.',
    bodyZh:
      '直接把任意公开 GitHub PR 链接（或简写如 vuejs/core#16910）粘到这里，点「透视 PR」就能在线分析；也可以点「演示案例」切换内置的 3 个典型案例，或点「导入 Diff」粘贴本地 git diff。',
    tipsEn: ['Tip: Run npx diffradar inside your own Git repo to review uncommitted changes locally.'],
    tipsZh: ['进阶玩法：在自己电脑的 Git 项目里运行 npx diffradar，就能直接审查未提交的本地代码。'],
  },
  {
    id: 'summary-bar',
    selector: '[data-tour="summary-bar"]',
    placement: 'bottom',
    badgeEn: 'Step 2 · Health & Views',
    badgeZh: '区域 2 · 健康评分与视图切换',
    titleEn: 'PR Health Score & Interactive Impact Graph',
    titleZh: '一眼看懂 PR 健康分，并随时切换影响面图谱',
    bodyEn:
      'On the left is the automatic Health Score (0–100, Grade A–F) plus branch & +/- line counts. On the right, switch between Code Diff, Impact Graph, or Split view.',
    bodyZh:
      '左侧展示本次 PR 的自动健康评分（0–100 分，A–F 级）、目标分支与增删行数；右侧可以一键切换「代码 Diff」、「影响面图谱」（看文件之间的调用依赖关系）或「图谱 + Diff」分屏。',
    tipsEn: ['Tip: Click "Risk Radar" on the far right anytime to collapse or expand the right sidebar.'],
    tipsZh: ['小技巧：觉得屏幕窄时，可以点最右侧「风险雷达」按钮一键折叠/展开右侧栏。'],
  },
  {
    id: 'file-sidebar',
    selector: '[data-tour="file-sidebar"]',
    placement: 'right',
    badgeEn: 'Step 3 · Smart File Tree',
    badgeZh: '区域 3 · 左侧语义文件树',
    titleEn: 'Files Grouped by Role & Sorted Riskiest First',
    titleZh: '按业务角色自动分组，高危文件排在最前面',
    bodyEn:
      'Instead of an alphabetical mess, DiffRadar groups files into Core, API, UI, Config, and Tests — placing the riskiest files at the top with severity badges.',
    bodyZh:
      '普通 GitHub 按字母顺序排文件很难看清重点。这里自动把改动归类为「核心 / 接口 / 界面 / 配置 / 测试」，并按风险高低倒序排列，数字徽章代表该文件发现的问题数。',
    tipsEn: ['Shortcut: Press j / k on your keyboard to jump rapidly to the next or previous file.'],
    tipsZh: ['键盘快捷键：直接按 j / k 键，无需鼠标即可飞快切换上/下一个文件。'],
  },
  {
    id: 'main-canvas',
    selector: '[data-tour="main-canvas"]',
    placement: 'left',
    badgeEn: 'Step 4 · Read Diff & Comment',
    badgeZh: '区域 4 · 代码对比与行内批注',
    titleEn: 'Inspect Changes, Inline Alerts & Leave PR Notes',
    titleZh: '看懂代码增删、行内风险卡片，并留下你的审查意见',
    bodyEn:
      'Switch between Unified and Split views. Risk cards appear directly underneath risky lines. Hover over any code line and click the green + button to leave a review note!',
    bodyZh:
      '中间是代码核心阅读区，支持「单栏视图」和「双栏对比」。静态雷达扫出的问题会直接嵌在对应代码行下方；鼠标悬停在任意代码行左侧点击绿色 + 号，就能写下你的 PR 审查批注。',
    tipsEn: ['Try clicking "Impact Graph" above to see how modified files import and affect each other.'],
    tipsZh: ['切换到顶部的「影响面图谱」时，点击任意节点也能直接跳回对应文件的 Diff！'],
  },
  {
    id: 'risk-panel',
    selector: '[data-tour="risk-panel"]',
    placement: 'left',
    badgeEn: 'Step 5 · 24-Rule Risk Radar',
    badgeZh: '区域 5 · 24 规则静态风险雷达',
    titleEn: 'Filter Risks by Severity & Pick What to Fix',
    titleZh: '按严重级别筛选问题，勾选需要修复的告警',
    bodyEn:
      'Every finding shows its severity (Critical/High/Medium/Low), risk domain (Security, Supply Chain, Testing, etc.), and exact fix advice. Click file:line to jump right there.',
    bodyZh:
      '右侧汇总了本次 PR 在 6 大风险域（安全漏洞、供应链、测试、AI 偷懒、破坏性变更、可靠性）下的全部问题。点右上角「文件名:行号」可一键跳转定位；左侧复选框决定哪些问题要导出修复。',
    tipsEn: ['Switch to the "Notes" tab here to review all inline comments you wrote across files.'],
    tipsZh: ['切换到旁边的「审查批注」标签页，可以统一查看和管理你在各个文件留下的批注。'],
  },
  {
    id: 'export-btn',
    selector: '[data-tour="export-btn"]',
    placement: 'bottom',
    badgeEn: 'Step 6 · Close the Loop',
    badgeZh: '区域 6 · 一键导出给 AI 或 PR 评论',
    titleEn: 'One-Click Export for AI Agents or GitHub PRs',
    titleZh: '一键编译修复指令，直接粘给 AI Agent 或回帖 GitHub',
    bodyEn:
      'Done reviewing? Click "Export for Agent" (or press e) to compile your checked risks and inline notes into a clean prompt for Claude Code, Cursor, Codex, or a GitHub PR report!',
    bodyZh:
      '审查完后，点这里（或按 e 键）即可把勾选的风险与人工批注自动编译成高精度的修复指令——支持通用 Markdown、Claude Code XML、Cursor，以及可直接回帖的 GitHub PR 体检报告！',
    tipsEn: ['You are ready! Reopen this tour anytime using the "Guide" button in the top bar or pressing ?.'],
    tipsZh: ['你已经掌握全部核心玩法！随时可以点顶部的「使用向导」按钮或按 ? 键重新打开本向导。'],
  },
]

const currentStepIdx = ref(0)
const spotlightRect = ref<{ top: number; left: number; width: number; height: number } | null>(null)
const viewport = ref({ width: 1440, height: 900 })

const step = computed(() => STEPS[currentStepIdx.value] ?? STEPS[0]!)
const isZh = computed(() => store.locale.value === 'zh')

function updateViewportAndRect() {
  if (typeof window === 'undefined') return
  viewport.value = { width: window.innerWidth, height: window.innerHeight }

  const selector = step.value.selector
  if (!selector) {
    spotlightRect.value = null
    return
  }

  const el = document.querySelector(selector) as HTMLElement | null
  if (!el) {
    spotlightRect.value = null
    return
  }

  const rect = el.getBoundingClientRect()
  if (rect.width === 0 || rect.height === 0) {
    spotlightRect.value = null
    return
  }

  const pad = 6
  spotlightRect.value = {
    top: Math.max(4, rect.top - pad),
    left: Math.max(4, rect.left - pad),
    width: Math.min(window.innerWidth - 8, rect.width + pad * 2),
    height: Math.min(window.innerHeight - 8, rect.height + pad * 2),
  }
}

watch(
  [() => store.isGuideOpen.value, currentStepIdx],
  async ([open]) => {
    if (!open) return
    if (step.value.id === 'risk-panel' && !store.isRightPanelOpen.value) {
      store.isRightPanelOpen.value = true
    }
    await nextTick()
    updateViewportAndRect()
  },
  { immediate: true },
)

watch(
  () => store.isGuideOpen.value,
  (open) => {
    if (open) {
      currentStepIdx.value = 0
    }
  },
)

const popoverStyle = computed(() => {
  const cardW = Math.min(440, viewport.value.width - 32)
  const cardH = 330
  const margin = 16
  const rect = spotlightRect.value

  if (!rect || step.value.placement === 'center') {
    return {
      width: `${Math.min(520, viewport.value.width - 32)}px`,
      top: '50%',
      left: '50%',
      transform: 'translate(-50%, -50%)',
    }
  }

  let top = rect.top + rect.height + 14
  let left = rect.left + rect.width / 2 - cardW / 2

  if (step.value.placement === 'right') {
    left = rect.left + rect.width + 16
    top = rect.top + 28
  } else if (step.value.placement === 'left') {
    left = rect.left - cardW - 16
    top = rect.top + 28
  } else if (step.value.placement === 'top') {
    top = rect.top - cardH - 16
  }

  // Clamp cleanly inside viewport so card is never cut off
  if (left + cardW > viewport.value.width - margin) {
    left = viewport.value.width - cardW - margin
  }
  if (left < margin) {
    left = margin
  }
  if (top + cardH > viewport.value.height - margin) {
    top = Math.max(margin, viewport.value.height - cardH - margin)
  }
  if (top < margin) {
    top = margin
  }

  return {
    width: `${cardW}px`,
    top: `${Math.round(top)}px`,
    left: `${Math.round(left)}px`,
  }
})

function nextStep() {
  if (currentStepIdx.value < STEPS.length - 1) {
    currentStepIdx.value++
  } else {
    store.closeGuide()
  }
}

function prevStep() {
  if (currentStepIdx.value > 0) {
    currentStepIdx.value--
  }
}

function handleTourKeydown(event: KeyboardEvent) {
  if (!store.isGuideOpen.value) return
  if (event.isComposing || event.keyCode === 229) return
  if (event.key === 'Escape') {
    event.preventDefault()
    store.closeGuide()
  } else if (event.key === 'ArrowRight') {
    event.preventDefault()
    nextStep()
  } else if (event.key === 'ArrowLeft') {
    event.preventDefault()
    prevStep()
  }
}

onMounted(() => {
  window.addEventListener('resize', updateViewportAndRect)
  window.addEventListener('keydown', handleTourKeydown)
})

onUnmounted(() => {
  window.removeEventListener('resize', updateViewportAndRect)
  window.removeEventListener('keydown', handleTourKeydown)
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="store.isGuideOpen.value"
      class="fixed inset-0 z-[60]"
      role="dialog"
      aria-modal="true"
      aria-label="DiffRadar Interactive Guide"
    >
      <!-- Backdrop when centered (Step 0) -->
      <div
        v-if="!spotlightRect"
        class="fixed inset-0 bg-black/65 backdrop-blur-[2px]"
        @click="store.closeGuide()"
      />

      <!-- Spotlight Cutout Ring around active UI panel -->
      <template v-else>
        <!-- Click-outside catcher -->
        <div class="fixed inset-0" @click="store.closeGuide()" />
        <div
          class="pointer-events-none fixed rounded-xl transition-all duration-200 ease-out"
          :style="{
            top: `${spotlightRect.top}px`,
            left: `${spotlightRect.left}px`,
            width: `${spotlightRect.width}px`,
            height: `${spotlightRect.height}px`,
            boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.62)',
            border: '2px solid var(--accent-solid)',
          }"
        />
      </template>

      <!-- Tour Popover Card -->
      <div
        ref="cardRef"
        tabindex="-1"
        class="fixed z-10 overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl transition-opacity duration-200 ease-out"
        :style="popoverStyle"
      >
        <!-- Card Top Accent Strip -->
        <div
          class="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-5 py-3"
        >
          <div class="flex items-center gap-2">
            <span class="accent-pill inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11.5px] font-semibold">
              <BookOpen v-if="step.id === 'welcome-pr-101'" class="h-3.5 w-3.5" />
              <Search v-else-if="step.id === 'pr-bar'" class="h-3.5 w-3.5" />
              <Compass v-else-if="step.id === 'summary-bar'" class="h-3.5 w-3.5" />
              <FolderTree v-else-if="step.id === 'file-sidebar'" class="h-3.5 w-3.5" />
              <FileCode2 v-else-if="step.id === 'main-canvas'" class="h-3.5 w-3.5" />
              <ShieldAlert v-else-if="step.id === 'risk-panel'" class="h-3.5 w-3.5" />
              <Sparkles v-else class="h-3.5 w-3.5" />
              <span>{{ isZh ? step.badgeZh : step.badgeEn }}</span>
            </span>
            <span class="font-mono text-[11.5px] font-medium text-[var(--text-muted)]">
              {{ currentStepIdx + 1 }} / {{ STEPS.length }}
            </span>
          </div>

          <button
            type="button"
            class="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            aria-label="Close guide"
            @click="store.closeGuide()"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <!-- Card Content -->
        <div class="space-y-3.5 px-5 py-4">
          <h2 class="text-[16px] font-bold leading-snug text-[var(--text-primary)]">
            {{ isZh ? step.titleZh : step.titleEn }}
          </h2>

          <p class="text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
            {{ isZh ? step.bodyZh : step.bodyEn }}
          </p>

          <!-- Beginner Visual Diff Cheat-Sheet on Welcome Step -->
          <div
            v-if="step.id === 'welcome-pr-101'"
            class="grid grid-cols-2 gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3 font-mono text-[12px]"
          >
            <div class="flex items-center gap-2 rounded-md px-2 py-1" style="background-color: var(--diff-add-bg)">
              <span class="font-bold" style="color: var(--diff-add-text)">+</span>
              <span class="text-[var(--text-primary)]">
                {{ isZh ? '绿色行 = 新增代码' : 'Green = Added line' }}
              </span>
            </div>
            <div class="flex items-center gap-2 rounded-md px-2 py-1" style="background-color: var(--diff-del-bg)">
              <span class="font-bold" style="color: var(--diff-del-text)">-</span>
              <span class="text-[var(--text-primary)]">
                {{ isZh ? '红色行 = 删除代码' : 'Red = Removed line' }}
              </span>
            </div>
          </div>

          <!-- Helpful Bullet Tips -->
          <ul v-if="(isZh ? step.tipsZh : step.tipsEn)?.length" class="space-y-1.5">
            <li
              v-for="(tip, idx) in isZh ? step.tipsZh : step.tipsEn"
              :key="idx"
              class="flex items-start gap-2 text-[12.5px] leading-relaxed text-[var(--text-muted)]"
            >
              <CheckCircle2 class="mt-0.5 h-3.5 w-3.5 shrink-0" style="color: var(--accent-solid)" />
              <span>{{ tip }}</span>
            </li>
          </ul>
        </div>

        <!-- Footer Progress Dots & Navigation -->
        <div
          class="flex items-center justify-between border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-5 py-3"
        >
          <!-- Clickable Step Dots -->
          <div class="flex items-center gap-1.5">
            <button
              v-for="(item, idx) in STEPS"
              :key="item.id"
              type="button"
              class="h-2 cursor-pointer rounded-full transition-all"
              :class="idx === currentStepIdx ? 'w-5' : 'w-2 opacity-40 hover:opacity-80'"
              :style="{
                backgroundColor: idx === currentStepIdx ? 'var(--accent-solid)' : 'var(--text-muted)',
              }"
              :aria-label="`Go to step ${idx + 1}`"
              @click="currentStepIdx = idx"
            />
          </div>

          <!-- Buttons -->
          <div class="flex items-center gap-2">
            <button
              v-if="currentStepIdx === 0"
              type="button"
              class="cursor-pointer rounded-lg px-3 py-1.5 text-[12.5px] font-medium text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              @click="store.closeGuide()"
            >
              {{ store.t('guideSkip') }}
            </button>
            <button
              v-else
              type="button"
              class="flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              @click="prevStep"
            >
              <ArrowLeft class="h-3.5 w-3.5" />
              <span>{{ store.t('guidePrev') }}</span>
            </button>

            <button
              type="button"
              class="btn-primary flex cursor-pointer items-center gap-1 rounded-lg px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors"
              @click="nextStep"
            >
              <span>{{ currentStepIdx === STEPS.length - 1 ? store.t('guideDone') : store.t('guideNext') }}</span>
              <ArrowRight v-if="currentStepIdx < STEPS.length - 1" class="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>
