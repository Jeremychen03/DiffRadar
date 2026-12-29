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
import { useRadarStore } from './composables/useRadarStore'

const store = useRadarStore()
const isDraggingFile = ref(false)
let dragDepth = 0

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

    <!-- Clean 3-Pane Developer Workbench -->
    <main class="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
      <FileSidebar />

      <!-- Center Primary Canvas -->
      <div data-tour="main-canvas" class="flex min-h-[480px] min-w-0 flex-1 flex-col overflow-hidden lg:min-h-0">
        <DiffViewer v-if="store.mainViewMode.value === 'diff'" />
        <ImpactGraph v-else-if="store.mainViewMode.value === 'graph'" />
        <div
          v-else
          class="flex h-full min-h-0 flex-col divide-y divide-[var(--border-subtle)]"
        >
          <div class="h-[42%] min-h-[260px] shrink-0">
            <ImpactGraph />
          </div>
          <div class="min-h-0 flex-1">
            <DiffViewer />
          </div>
        </div>
      </div>

      <RiskPanel v-if="store.isRightPanelOpen.value" />
    </main>

    <PromptDrawer />
    <ImportModal />
    <GuideOverlay />
    <CommandPalette />
  </div>
</template>
