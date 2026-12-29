<script setup lang="ts">
import { onUnmounted, ref } from 'vue'

const props = defineProps<{
  orientation: 'vertical' | 'horizontal'
  label: string
  title?: string
  floating?: boolean
  valueNow?: number
  valueMin?: number
  valueMax?: number
}>()

const emit = defineEmits<{
  (e: 'drag-start'): void
  (e: 'drag-delta', deltaPx: number): void
  (e: 'nudge', delta: number): void
  (e: 'reset'): void
}>()

const isDragging = ref(false)
let startCoord = 0
let activePointerId: number | null = null

function cleanupBodyState() {
  if (typeof document === 'undefined') return
  document.body.style.userSelect = ''
  document.body.style.cursor = ''
}

function handlePointerDown(event: PointerEvent) {
  if (event.button !== 0) return
  event.preventDefault()
  const el = event.currentTarget as HTMLElement | null
  activePointerId = event.pointerId
  startCoord = props.orientation === 'vertical' ? event.clientX : event.clientY
  isDragging.value = true
  if (typeof document !== 'undefined') {
    document.body.style.userSelect = 'none'
    document.body.style.cursor = props.orientation === 'vertical' ? 'col-resize' : 'row-resize'
  }
  try {
    el?.setPointerCapture(event.pointerId)
  } catch {
    // Pointer capture unavailable in synthetic events
  }
  emit('drag-start')
}

function handlePointerMove(event: PointerEvent) {
  if (!isDragging.value) return
  const current = props.orientation === 'vertical' ? event.clientX : event.clientY
  emit('drag-delta', current - startCoord)
}

function stopDrag(event: PointerEvent) {
  if (!isDragging.value) return
  const el = event.currentTarget as HTMLElement | null
  if (activePointerId !== null) {
    try {
      el?.releasePointerCapture(activePointerId)
    } catch {
      // Ignore if already released
    }
  }
  isDragging.value = false
  activePointerId = null
  cleanupBodyState()
}

function handleKeydown(event: KeyboardEvent) {
  if (props.orientation === 'vertical') {
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      emit('nudge', -1)
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      emit('nudge', 1)
    }
  } else {
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      emit('nudge', -1)
    } else if (event.key === 'ArrowDown') {
      event.preventDefault()
      emit('nudge', 1)
    }
  }
  if (event.key === 'Home') {
    event.preventDefault()
    emit('reset')
  }
}

onUnmounted(() => {
  if (isDragging.value) cleanupBodyState()
})
</script>

<template>
  <div
    role="separator"
    tabindex="0"
    :aria-label="label"
    :aria-orientation="orientation"
    :aria-valuenow="valueNow"
    :aria-valuemin="valueMin"
    :aria-valuemax="valueMax"
    :title="title"
    class="group shrink-0 select-none items-center justify-center focus:outline-none"
    :class="[
      floating ? 'absolute top-0 bottom-0 z-20 flex -translate-x-1/2' : 'relative z-10',
      orientation === 'vertical'
        ? 'w-[5px] cursor-col-resize'
        : 'h-[5px] w-full cursor-row-resize',
    ]"
    @pointerdown="handlePointerDown"
    @pointermove="handlePointerMove"
    @pointerup="stopDrag"
    @pointercancel="stopDrag"
    @dblclick="emit('reset')"
    @keydown="handleKeydown"
  >
    <!-- Crisp 1px base divider that illuminates cleanly on hover/drag -->
    <div
      class="pointer-events-none transition-all duration-150"
      :class="[
        orientation === 'vertical' ? 'h-full w-px group-hover:w-[2px]' : 'h-px w-full group-hover:h-[2px]',
        isDragging ? (orientation === 'vertical' ? 'w-[2px]' : 'h-[2px]') : '',
      ]"
      :style="{
        backgroundColor: isDragging ? 'var(--accent-solid)' : undefined,
      }"
      :data-active="isDragging ? 'true' : 'false'"
    />
    <span
      class="pointer-events-none absolute rounded-full opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
      :class="[
        orientation === 'vertical' ? 'h-8 w-[3px]' : 'h-[3px] w-8',
        isDragging ? 'opacity-100' : '',
      ]"
      style="background-color: var(--accent-solid)"
    />
  </div>
</template>

<style scoped>
[role='separator'] > div[data-active='false'] {
  background-color: var(--border-subtle);
}
[role='separator']:hover > div,
[role='separator']:focus-visible > div {
  background-color: var(--accent-solid);
}
</style>
