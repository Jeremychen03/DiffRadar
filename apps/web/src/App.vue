<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { Upload } from 'lucide-vue-next'
import TopBar from './components/TopBar.vue'
import SummaryStrip from './components/SummaryStrip.vue'
import FileSidebar from './components/FileSidebar.vue'
import ImpactGraph from './components/ImpactGraph.vue'
import DiffViewer from './components/DiffViewer.vue'
import RiskPanel from './components/RiskPanel.vue'
import PromptDrawer from './components/PromptDrawer.vue'
import ImportModal from './components/ImportModal.vue'
import GuideOverlay from './components/GuideOverlay.vue'
import CommandPalette from './components/CommandPalette.vue'
import ResizeHandle from './components/ResizeHandle.vue'
import { useRadarStore } from './composables/useRadarStore'

const store = useRadarStore()
const isDraggingFile = ref(false)
const splitCanvasRef = ref<HTMLElement | null>(null)
let dragDepth = 0

let dragStartLeftW = 272
let dragStartRightW = 356
let dragStartGraphRatio = 42
let dragStartSplitHeight = 600

function onLeftDragStart() {
  dragStartLeftW = store.leftSidebarWidth.value
}
function onLeftDragDelta(deltaPx: number) {
  store.setLeftSidebarWidth(dragStartLeftW + deltaPx)
}

function onRightDragStart() {
  dragStartRightW = store.rightPanelWidth.value
}
function onRightDragDelta(deltaPx: number) {
  store.setRightPanelWidth(dragStartRightW - deltaPx)
}

function onGraphDragStart() {
  dragStartGraphRatio = store.graphSplitRatio.value
  dragStartSplitHeight = Math.max(240, splitCanvasRef.value?.clientHeight ?? 600)
}
function onGraphDragDelta(deltaPx: number) {
  const deltaPct = (deltaPx / dragStartSplitHeight) * 100
  store.setGraphSplitRatio(dragStartGraphRatio + deltaPct)
}

function handleDragEnter(event: DragEvent) {
  if (!event.dataTransfer?.types.includes('Files')) return
  event.preventDefault()
  dragDepth++
  isDraggingFile.value = true
}

function handleDragOver(event: DragEvent) {
  if (!event.dataTransfer?.types.includes('Files')) return
  event.preventDefault()
}

function handleDragLeave() {
  dragDepth = Math.max(0, dragDepth - 1)
  if (dragDepth === 0) isDraggingFile.value = false
}

async function handleDrop(event: DragEvent) {
  event.preventDefault()
  dragDepth = 0
  isDraggingFile.value = false
  const file = event.dataTransfer?.files?.[0]
  if (!file) return
  const text = await file.text()
  store.loadRawDiff(text, file.name)
}

function handleKeydown(event: KeyboardEvent) {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    store.isCommandPaletteOpen.value = !store.isCommandPaletteOpen.value
    return
  }

  const target = event.target as HTMLElement | null
  const isTyping =
    target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)

  if (event.key === 'Escape') {
    store.isPromptDrawerOpen.value = false
    store.isImportModalOpen.value = false
    store.isCommandPaletteOpen.value = false
    return
  }

  if (
    isTyping ||
    event.metaKey ||
    event.ctrlKey ||
    event.altKey ||
    store.isGuideOpen.value ||
    store.isCommandPaletteOpen.value
  ) {
    return
  }

  if (event.key === '?') {
    event.preventDefault()
    store.openGuide()
  } else if (event.key === 'j') {
    event.preventDefault()
    store.selectAdjacentFile(1)
  } else if (event.key === 'k') {
    event.preventDefault()
    store.selectAdjacentFile(-1)
  } else if (event.key === 'v') {
    event.preventDefault()
    if (store.selectedFile.value) {
      store.toggleFileViewed(store.selectedFile.value.path, true)
    }
  } else if (event.key === 'g') {
    event.preventDefault()
    store.mainViewMode.value = store.mainViewMode.value === 'graph' ? 'diff' : 'graph'
  } else if (event.key === 'e') {
    event.preventDefault()
    store.isPromptDrawerOpen.value = !store.isPromptDrawerOpen.value
  } else if (event.key === '[') {
    event.preventDefault()
    store.isLeftSidebarOpen.value = !store.isLeftSidebarOpen.value
  } else if (event.key === ']') {
    event.preventDefault()
    store.isRightPanelOpen.value = !store.isRightPanelOpen.value
  }
}

onMounted(() => {
  store.hydratePreferences()
  void store.tryConnectLocalCli()
  void store.hydrateFromUrl()
  window.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <div
    class="relative flex h-dvh flex-col overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]"
    @dragenter="handleDragEnter"
    @dragover="handleDragOver"
    @dragleave="handleDragLeave"
    @drop="handleDrop"
  >
    <!-- Global Drag-and-Drop Overlay for .diff / .patch files -->
    <div
      v-if="isDraggingFile"
      class="pointer-events-none fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-6 backdrop-blur-[2px]"
    >
      <div
        class="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed bg-[var(--bg-surface)] px-12 py-10 shadow-2xl"
        style="border-color: var(--accent-solid)"
      >
        <Upload class="h-8 w-8" style="color: var(--accent-solid)" aria-hidden="true" />
        <p class="text-[15px] font-semibold text-[var(--text-primary)]">
          {{ store.locale.value === 'zh' ? '松开鼠标，立即雷达扫描该 .diff / .patch 文件' : 'Drop .diff / .patch file to run DiffRadar scan' }}
        </p>
      </div>
    </div>

    <TopBar />
    <SummaryStrip />

    <!-- Clean 3-Pane Resizable Developer Workbench -->
    <main
      class="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden"
      :style="{
        '--left-w': `${store.leftSidebarWidth.value}px`,
        '--right-w': `${store.rightPanelWidth.value}px`,
        '--graph-h': `${store.graphSplitRatio.value}%`,
      }"
    >
      <FileSidebar v-if="store.isLeftSidebarOpen.value" />

      <ResizeHandle
        v-if="store.isLeftSidebarOpen.value"
        orientation="vertical"
        class="hidden lg:flex"
        label="Resize file sidebar"
        :title="store.t('resizeHint')"
        :value-now="store.leftSidebarWidth.value"
        :value-min="200"
        :value-max="480"
        @drag-start="onLeftDragStart"
        @drag-delta="onLeftDragDelta"
        @nudge="(dir) => store.setLeftSidebarWidth(store.leftSidebarWidth.value + dir * 20)"
        @reset="store.setLeftSidebarWidth(272)"
      />

      <!-- Center Primary Canvas -->
      <div
        ref="splitCanvasRef"
        data-tour="main-canvas"
        class="flex min-h-[480px] min-w-0 flex-1 flex-col overflow-hidden lg:min-h-0"
      >
        <DiffViewer v-if="store.mainViewMode.value === 'diff'" />
        <ImpactGraph v-else-if="store.mainViewMode.value === 'graph'" />
        <div
          v-else
          class="flex h-full min-h-0 flex-col"
        >
          <div class="pane-graph-resizable h-[42%] min-h-[180px] shrink-0 overflow-hidden">
            <ImpactGraph />
          </div>
          <ResizeHandle
            orientation="horizontal"
            class="flex"
            label="Resize Impact Graph and Diff split height"
            :title="store.t('resizeHint')"
            :value-now="store.graphSplitRatio.value"
            :value-min="22"
            :value-max="74"
            @drag-start="onGraphDragStart"
            @drag-delta="onGraphDragDelta"
            @nudge="(dir) => store.setGraphSplitRatio(store.graphSplitRatio.value + dir * 4)"
            @reset="store.setGraphSplitRatio(42)"
          />
          <div class="min-h-[200px] flex-1 overflow-hidden">
            <DiffViewer />
          </div>
        </div>
      </div>

      <ResizeHandle
        v-if="store.isRightPanelOpen.value"
        orientation="vertical"
        class="hidden lg:flex"
        label="Resize Risk Radar panel"
        :title="store.t('resizeHint')"
        :value-now="store.rightPanelWidth.value"
        :value-min="280"
        :value-max="560"
        @drag-start="onRightDragStart"
        @drag-delta="onRightDragDelta"
        @nudge="(dir) => store.setRightPanelWidth(store.rightPanelWidth.value - dir * 20)"
        @reset="store.setRightPanelWidth(356)"
      />

      <RiskPanel v-if="store.isRightPanelOpen.value" />
    </main>

    <PromptDrawer />
    <ImportModal />
    <GuideOverlay />
    <CommandPalette />
  </div>
</template>
