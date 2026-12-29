<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Filter, Maximize2, ZoomIn, ZoomOut } from 'lucide-vue-next'
import type { GraphNode, Severity } from '@diffradar/core'
import { useRadarStore } from '../composables/useRadarStore'

const store = useRadarStore()
const hoveredNodeId = ref<string | null>(null)
const zoom = ref(1)
const focusOnly = ref(false)

// Automatically enable smart noise reduction for large PRs (>10 files) that have isolated safe files
watch(
  () => store.report.value.graph.nodes,
  (nodes) => {
    const hasRelevant = nodes.some((n) => n.inDegree > 0 || n.outDegree > 0 || n.riskScore > 0)
    const hasIsolatedSafe = nodes.some((n) => n.inDegree === 0 && n.outDegree === 0 && n.riskScore === 0)
    focusOnly.value = nodes.length > 10 && hasRelevant && hasIsolatedSafe
  },
  { immediate: true },
)

const NODE_W = 196
const NODE_H = 62

interface PositionedNode extends GraphNode {
  x: number
  y: number
}

const visibleNodes = computed(() => {
  const all = store.report.value.graph.nodes
  if (!focusOnly.value) return all
  const filtered = all.filter(
    (n) => n.inDegree > 0 || n.outDegree > 0 || n.riskScore > 0 || n.path === store.selectedFilePath.value,
  )
  return filtered.length > 0 ? filtered : all
})

const visibleNodeIds = computed(() => new Set(visibleNodes.value.map((n) => n.id)))

const visibleEdges = computed(() =>
  store.report.value.graph.edges.filter(
    (e) => visibleNodeIds.value.has(e.source) && visibleNodeIds.value.has(e.target),
  ),
)

const layout = computed(() => {
  const nodes = visibleNodes.value
  const edges = visibleEdges.value
  if (nodes.length === 0) {
    return { positioned: [] as PositionedNode[], width: 760, height: 260, edges }
  }

  const columns: GraphNode[][] = [[], [], []]
  for (const node of nodes) {
    if (node.category === 'test' || (node.category === 'ui' && node.outDegree >= node.inDegree)) {
      columns[0]!.push(node)
    } else if (
      node.category === 'config' ||
      node.category === 'docs' ||
      (node.inDegree > 0 && node.outDegree === 0)
    ) {
      columns[2]!.push(node)
    } else {
      columns[1]!.push(node)
    }
  }

  const activeCols = columns.filter((c) => c.length > 0)
  const colGap = 272
  const rowGap = 86
  const padX = 40
  const padY = 28

  const maxRows = Math.max(...activeCols.map((c) => c.length), 1)
  const width = Math.max(680, padX * 2 + (activeCols.length - 1) * colGap + NODE_W)
  const height = Math.max(240, padY * 2 + (maxRows - 1) * rowGap + NODE_H)

  const positioned: PositionedNode[] = []
  activeCols.forEach((colNodes, colIdx) => {
    const colHeight = (colNodes.length - 1) * rowGap + NODE_H
    const startY = (height - colHeight) / 2
    const x = padX + colIdx * colGap
    colNodes.forEach((node, rowIdx) => {
      positioned.push({
        ...node,
        x,
        y: startY + rowIdx * rowGap,
      })
    })
  })

  return { positioned, width, height, edges }
})

const nodeById = computed(() => {
  const map = new Map<string, PositionedNode>()
  for (const n of layout.value.positioned) map.set(n.id, n)
  return map
})

const hoveredNode = computed(() => (hoveredNodeId.value ? nodeById.value.get(hoveredNodeId.value) ?? null : null))

const hoveredFindings = computed(() => {
  if (!hoveredNode.value) return []
  return store.report.value.findings.filter((f) => f.filePath === hoveredNode.value!.path).slice(0, 2)
})

const connectedSet = computed(() => {
  if (!hoveredNodeId.value) return null
  const set = new Set<string>([hoveredNodeId.value])
  for (const edge of visibleEdges.value) {
    if (edge.source === hoveredNodeId.value) set.add(edge.target)
    if (edge.target === hoveredNodeId.value) set.add(edge.source)
  }
  return set
})

function edgePath(sourceId: string, targetId: string): string {
  const src = nodeById.value.get(sourceId)
  const dst = nodeById.value.get(targetId)
  if (!src || !dst) return ''

  const sameCol = Math.abs(src.x - dst.x) < 10
  if (sameCol) {
    const x = src.x + NODE_W
    const y1 = src.y + NODE_H / 2
    const y2 = dst.y + NODE_H / 2
    const bend = 52
    return `M ${x} ${y1} C ${x + bend} ${y1}, ${x + bend} ${y2}, ${x} ${y2}`
  }

  const leftToRight = src.x < dst.x
  const x1 = leftToRight ? src.x + NODE_W : src.x
  const y1 = src.y + NODE_H / 2
  const x2 = leftToRight ? dst.x : dst.x + NODE_W
  const y2 = dst.y + NODE_H / 2
  const dx = Math.abs(x2 - x1) * 0.45
  const c1x = leftToRight ? x1 + dx : x1 - dx
  const c2x = leftToRight ? x2 - dx : x2 + dx

  return `M ${x1} ${y1} C ${c1x} ${y1}, ${c2x} ${y2}, ${x2} ${y2}`
}

function nodeStroke(sev: Severity | null, selected: boolean): string {
  if (selected) return 'var(--accent-solid)'
  if (sev === 'critical') return 'var(--sev-critical-dot)'
  if (sev === 'high') return 'var(--sev-high-dot)'
  if (sev === 'medium') return 'var(--sev-medium-dot)'
  return 'var(--border-strong)'
}

function nodeDot(sev: Severity | null): string {
  if (sev === 'critical') return 'var(--sev-critical-dot)'
  if (sev === 'high') return 'var(--sev-high-dot)'
  if (sev === 'medium') return 'var(--sev-medium-dot)'
  return 'var(--accent-solid)'
}

function handleNodeClick(filePath: string) {
  store.selectFile(filePath, null)
  if (store.mainViewMode.value === 'graph') {
    store.mainViewMode.value = 'diff'
  }
}

function handleZoom(delta: number) {
  zoom.value = Math.max(0.65, Math.min(1.5, Number((zoom.value + delta).toFixed(2))))
}
</script>

<template>
  <div class="relative flex h-full w-full flex-col overflow-hidden bg-[var(--bg-canvas)]">
    <!-- Toolbar -->
    <div
      class="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-2"
    >
      <div class="flex flex-wrap items-center gap-3 text-[12.5px] text-[var(--text-muted)]">
        <span class="font-semibold text-[var(--text-primary)]">
          {{ store.t('viewGraph') }} ({{ visibleNodes.length }}/{{ store.report.value.graph.nodes.length }} · {{ visibleEdges.length }})
        </span>
        <span class="hidden items-center gap-1.5 sm:inline-flex">
          <span class="h-0.5 w-5" style="background-color: var(--sev-medium-dot)" />
          {{ store.t('graphLegendImport') }}
        </span>
        <span class="hidden items-center gap-1.5 sm:inline-flex">
          <span class="h-0.5 w-5 border-t-2 border-dashed" style="border-color: var(--accent-solid)" />
          {{ store.t('graphLegendTest') }}
        </span>
      </div>

      <div class="flex items-center gap-1.5">
        <button
          type="button"
          :aria-pressed="focusOnly"
          class="flex h-7 cursor-pointer items-center gap-1 rounded-md border px-2 text-[11.5px] font-medium transition-colors"
          :class="
            focusOnly
              ? 'accent-pill font-semibold'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
          "
          @click="focusOnly = !focusOnly"
        >
          <Filter class="h-3 w-3" aria-hidden="true" />
          <span>{{ focusOnly ? store.t('graphFocusOnly') : store.t('graphShowAll') }}</span>
        </button>

        <button
          type="button"
          class="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          aria-label="Zoom out"
          @click="handleZoom(-0.15)"
        >
          <ZoomOut class="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <span class="w-10 text-center font-mono text-[11.5px] font-medium text-[var(--text-secondary)]">
          {{ Math.round(zoom * 100) }}%
        </span>
        <button
          type="button"
          class="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          aria-label="Zoom in"
          @click="handleZoom(0.15)"
        >
          <ZoomIn class="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          class="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          aria-label="Reset zoom"
          @click="zoom = 1"
        >
          <Maximize2 class="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>

    <!-- Interactive SVG Canvas -->
    <div
      class="relative flex flex-1 items-center justify-center overflow-auto p-5"
      style="background-image: radial-gradient(var(--border-subtle) 1px, transparent 1px); background-size: 20px 20px;"
    >
      <!-- Floating Node Inspector Tooltip on Hover / Keyboard Focus -->
      <div
        v-if="hoveredNode"
        class="pointer-events-none absolute top-3 right-3 z-20 w-72 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 p-3 shadow-xl backdrop-blur-xs"
      >
        <div class="truncate font-mono text-[12px] font-semibold text-[var(--text-primary)]">
          {{ hoveredNode.path }}
        </div>
        <div class="mt-1 flex items-center gap-3 font-mono text-[11px] text-[var(--text-muted)]">
          <span>{{ store.t('graphUpstream') }}: {{ hoveredNode.inDegree }}</span>
          <span>{{ store.t('graphDownstream') }}: {{ hoveredNode.outDegree }}</span>
          <span style="color: var(--diff-add-text)">+{{ hoveredNode.additions }}</span>
          <span style="color: var(--diff-del-text)">-{{ hoveredNode.deletions }}</span>
        </div>
        <ul v-if="hoveredFindings.length > 0" class="mt-2 space-y-1 border-t border-[var(--border-subtle)] pt-2">
          <li
            v-for="f in hoveredFindings"
            :key="f.id"
            class="truncate text-[11.5px] font-medium text-[var(--text-secondary)]"
          >
            <span class="font-mono text-[10px] font-bold uppercase">[{{ f.severity }}]</span>
            {{ store.locale.value === 'zh' ? f.titleZh : f.title }}
          </li>
        </ul>
      </div>

      <svg
        :width="layout.width * zoom"
        :height="layout.height * zoom"
        :viewBox="`0 0 ${layout.width} ${layout.height}`"
        role="img"
        :aria-label="`Dependency impact graph with ${visibleNodes.length} files and ${visibleEdges.length} links`"
        class="max-w-full select-none"
      >
        <defs>
          <marker id="arrow-import" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" style="fill: var(--sev-medium-dot)" />
          </marker>
          <marker id="arrow-test" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" style="fill: var(--accent-solid)" />
          </marker>
          <marker id="arrow-shared" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" style="fill: var(--text-muted)" />
          </marker>
        </defs>

        <!-- Dependency Edges -->
        <g>
          <path
            v-for="edge in visibleEdges"
            :key="edge.id"
            :d="edgePath(edge.source, edge.target)"
            fill="none"
            :style="{
              stroke:
                edge.kind === 'test-covers'
                  ? 'var(--accent-solid)'
                  : edge.kind === 'shared-module'
                    ? 'var(--text-muted)'
                    : 'var(--sev-medium-dot)',
            }"
            :stroke-dasharray="
              edge.kind === 'test-covers' ? '6 4' : edge.kind === 'shared-module' ? '2 3' : undefined
            "
            :stroke-width="
              hoveredNodeId && (edge.source === hoveredNodeId || edge.target === hoveredNodeId) ? 2.5 : 1.75
            "
            :opacity="
              !hoveredNodeId || edge.source === hoveredNodeId || edge.target === hoveredNodeId ? 0.9 : 0.16
            "
            :marker-end="
              edge.kind === 'test-covers'
                ? 'url(#arrow-test)'
                : edge.kind === 'shared-module'
                  ? 'url(#arrow-shared)'
                  : 'url(#arrow-import)'
            "
            style="transition: opacity 150ms ease"
          />
        </g>

        <!-- File Nodes (keyboard-accessible & screen-reader friendly) -->
        <g
          v-for="node in layout.positioned"
          :key="node.id"
          :transform="`translate(${node.x}, ${node.y})`"
          tabindex="0"
          role="button"
          :aria-label="`${node.path}, +${node.additions} -${node.deletions}, risk score ${node.riskScore}`"
          class="cursor-pointer"
          :opacity="!connectedSet || connectedSet.has(node.id) ? 1 : 0.28"
          style="transition: opacity 150ms ease"
          @mouseenter="hoveredNodeId = node.id"
          @mouseleave="hoveredNodeId = null"
          @focus="hoveredNodeId = node.id"
          @blur="hoveredNodeId = null"
          @click="handleNodeClick(node.path)"
          @keydown.enter.prevent="handleNodeClick(node.path)"
          @keydown.space.prevent="handleNodeClick(node.path)"
        >
          <rect
            :width="NODE_W"
            :height="NODE_H"
            rx="10"
            fill="var(--bg-surface)"
            :stroke="nodeStroke(node.maxSeverity, store.selectedFilePath.value === node.path)"
            :stroke-width="store.selectedFilePath.value === node.path ? 2.2 : 1.5"
          />

          <circle cx="16" cy="22" r="4.5" :fill="nodeDot(node.maxSeverity)" />
          <text
            x="28"
            y="26"
            font-size="12.5"
            font-weight="600"
            fill="var(--text-primary)"
            font-family="var(--font-mono)"
          >
            {{ node.label.length > 18 ? `${node.label.slice(0, 17)}…` : node.label }}
          </text>

          <text
            x="16"
            y="47"
            font-size="10.5"
            fill="var(--text-muted)"
            font-family="var(--font-mono)"
          >
            {{ node.category.toUpperCase() }} · +{{ node.additions }}/-{{ node.deletions }}
          </text>

          <text
            v-if="node.riskScore > 0"
            :x="NODE_W - 14"
            y="47"
            text-anchor="end"
            font-size="11"
            font-weight="700"
            :fill="nodeDot(node.maxSeverity)"
            font-family="var(--font-mono)"
          >
            R:{{ node.riskScore }}
          </text>
        </g>
      </svg>
    </div>

    <!-- Bottom Caption -->
    <div
      class="border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-1.5 text-[12px] text-[var(--text-muted)]"
    >
      {{ store.t('graphHint') }}
    </div>
  </div>
</template>
