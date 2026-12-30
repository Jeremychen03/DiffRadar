<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  AlertTriangle,
  ArrowUpRight,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  Copy,
  Loader2,
  Sparkles,
  XCircle,
} from 'lucide-vue-next'
import { extractSpecChecklist } from '@diffradar/core'
import { useRadarStore } from '../composables/useRadarStore'

type AiProviderId = 'ollama' | 'openai' | 'deepseek' | 'gemini' | 'custom'

interface AiSpecConfig {
  provider: AiProviderId
  endpoint: string
  model: string
  apiKey: string
}

interface AiAuditItem {
  requirement: string
  status: 'implemented' | 'partial' | 'missing' | 'scope_creep'
  evidence: string
  filePath?: string
  line?: number | null
}

const PROVIDER_PRESETS: Record<AiProviderId, { label: string; endpoint: string; model: string; needsKey: boolean }> = {
  ollama: {
    label: 'Local Ollama (Free / Offline)',
    endpoint: 'http://localhost:11434/v1/chat/completions',
    model: 'qwen2.5-coder:7b',
    needsKey: false,
  },
  openai: {
    label: 'OpenAI',
    endpoint: 'https://api.openai.com/v1/chat/completions',
    model: 'gpt-4o-mini',
    needsKey: true,
  },
  deepseek: {
    label: 'DeepSeek',
    endpoint: 'https://api.deepseek.com/v1/chat/completions',
    model: 'deepseek-chat',
    needsKey: true,
  },
  gemini: {
    label: 'Google Gemini',
    endpoint: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    model: 'gemini-2.5-flash',
    needsKey: true,
  },
  custom: {
    label: 'Custom OpenAI-Compatible',
    endpoint: '',
    model: '',
    needsKey: true,
  },
}

const AI_CONFIG_KEY = 'diffradar:ai-spec-config'

const store = useRadarStore()
const copiedPrompt = ref(false)
const showAiConfig = ref(false)
const isRunningAi = ref(false)
const aiError = ref<string | null>(null)
const aiResults = ref<AiAuditItem[]>([])

const aiConfig = ref<AiSpecConfig>({
  provider: 'ollama',
  endpoint: PROVIDER_PRESETS.ollama.endpoint,
  model: PROVIDER_PRESETS.ollama.model,
  apiKey: '',
})

const checklistItems = computed(() => extractSpecChecklist(store.specText.value))

const verifiedCount = computed(() => {
  let count = 0
  for (const item of checklistItems.value) {
    const st = store.specStatuses.value[item.id] ?? (item.checkedInSource ? 'pass' : 'pending')
    if (st === 'pass') count++
  }
  return count
})

const scopeDriftFindings = computed(() =>
  store.activeFindings.value.filter((f) => f.ruleId === 'scope-drift'),
)

function effectiveStatus(itemId: string, checkedInSource: boolean): 'pending' | 'pass' | 'fail' {
  return store.specStatuses.value[itemId] ?? (checkedInSource ? 'pass' : 'pending')
}

function handleSpecInput(event: Event) {
  const val = (event.target as HTMLTextAreaElement).value
  store.setSpecText(val)
}

function saveAiConfig() {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(AI_CONFIG_KEY, JSON.stringify(aiConfig.value))
  } catch {
    // ignore
  }
}

function handleProviderChange(provider: AiProviderId) {
  const preset = PROVIDER_PRESETS[provider]
  aiConfig.value = {
    ...aiConfig.value,
    provider,
    endpoint: preset.endpoint || aiConfig.value.endpoint,
    model: preset.model || aiConfig.value.model,
  }
  saveAiConfig()
}

onMounted(() => {
  if (typeof window === 'undefined') return
  try {
    const raw = window.localStorage.getItem(AI_CONFIG_KEY)
    if (!raw) return
    const parsed = JSON.parse(raw) as Partial<AiSpecConfig>
    if (parsed.provider && parsed.provider in PROVIDER_PRESETS) {
      aiConfig.value = {
        provider: parsed.provider,
        endpoint: typeof parsed.endpoint === 'string' ? parsed.endpoint : PROVIDER_PRESETS[parsed.provider].endpoint,
        model: typeof parsed.model === 'string' ? parsed.model : PROVIDER_PRESETS[parsed.provider].model,
        apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
      }
    }
  } catch {
    // ignore
  }
})

async function copySpecPrompt() {
  try {
    await navigator.clipboard.writeText(store.compiledSpecPrompt.value)
    copiedPrompt.value = true
    setTimeout(() => {
      copiedPrompt.value = false
    }, 1800)
  } catch {
    // ignore
  }
}

function jumpTo(filePath: string, line?: number | null) {
  if (store.mainViewMode.value === 'graph') {
    store.mainViewMode.value = 'diff'
  }
  store.selectFile(filePath, line ?? null)
}

function extractJsonBlock(raw: string): AiAuditItem[] {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(raw)
  const candidate = (fenced?.[1] ?? raw).trim()
  const firstBrace = candidate.indexOf('{')
  const lastBrace = candidate.lastIndexOf('}')
  const slice = firstBrace !== -1 && lastBrace > firstBrace ? candidate.slice(firstBrace, lastBrace + 1) : candidate
  const parsed = JSON.parse(slice) as { items?: unknown[] }
  if (!Array.isArray(parsed.items)) return []
  return parsed.items
    .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
    .map((x) => {
      const rawStatus = String(x.status ?? 'partial').toLowerCase()
      const status: AiAuditItem['status'] =
        rawStatus === 'implemented' || rawStatus === 'missing' || rawStatus === 'scope_creep'
          ? rawStatus
          : 'partial'
      return {
        requirement: String(x.requirement ?? '').trim(),
        status,
        evidence: String(x.evidence ?? '').trim(),
        filePath: typeof x.filePath === 'string' && x.filePath.trim() ? x.filePath.trim() : undefined,
        line: typeof x.line === 'number' && Number.isFinite(x.line) ? x.line : null,
      }
    })
    .filter((x) => x.requirement.length > 0)
}

async function runAiSpecAudit() {
  aiError.value = null
  const cfg = aiConfig.value
  const preset = PROVIDER_PRESETS[cfg.provider]

  if (!cfg.endpoint.trim() || !cfg.model.trim()) {
    aiError.value =
      store.locale.value === 'zh'
        ? '请填写完整的接口地址（Endpoint）与模型名。'
        : 'Please provide both Endpoint URL and Model name.'
    return
  }
  if (preset.needsKey && !cfg.apiKey.trim()) {
    aiError.value =
      store.locale.value === 'zh'
        ? '所选云端接口需要填写你的 API Key（或切换为免费本地 Ollama，或直接使用上方“复制需求验收 Prompt”）。'
        : 'API Key is required for cloud providers (or switch to local Ollama, or use the zero-key "Copy Spec Audit Prompt" button above).'
    return
  }

  saveAiConfig()
  isRunningAi.value = true

  try {
    const isZh = store.locale.value === 'zh'
    const systemPrompt = isZh
      ? '你是资深代码审查工程师。严格对照用户需求与代码 Diff，仅输出合法 JSON：{"items":[{"requirement":"需求简述","status":"implemented|partial|missing|scope_creep","evidence":"简短中文证据说明","filePath":"可选文件路径","line":12}]}。不要输出 JSON 以外的多余解释。'
      : 'You are a senior code reviewer. Compare user requirements against the code diff and reply with valid JSON ONLY: {"items":[{"requirement":"short requirement","status":"implemented|partial|missing|scope_creep","evidence":"concise evidence","filePath":"optional path","line":12}]}. No prose outside JSON.'

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    }
    if (cfg.apiKey.trim()) {
      headers.Authorization = `Bearer ${cfg.apiKey.trim()}`
    }

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 30_000)
    const res = await fetch(cfg.endpoint.trim(), {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model: cfg.model.trim(),
        temperature: 0.1,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: store.compiledSpecPrompt.value },
        ],
      }),
    }).finally(() => clearTimeout(timer))

    if (!res.ok) {
      const errText = (await res.text()).slice(0, 180)
      throw new Error(`HTTP ${res.status}: ${errText || res.statusText}`)
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>
    }
    const content = data.choices?.[0]?.message?.content ?? ''
    const items = extractJsonBlock(content)
    if (items.length === 0) {
      throw new Error(
        isZh
          ? '模型未返回可解析的需求核对 JSON，请重试或改用上方“复制需求验收 Prompt”。'
          : 'Model did not return parseable JSON audit items. Retry or use "Copy Spec Audit Prompt".',
      )
    }
    aiResults.value = items
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    aiError.value =
      store.locale.value === 'zh'
        ? `AI 核查请求失败（${msg}）。若为本机 Ollama 请确保已启动并允许跨域，或直接点击上方「复制需求验收 Prompt」零配置使用。`
        : `AI audit request failed (${msg}). Ensure your endpoint allows browser CORS (or Ollama is running), or use "Copy Spec Audit Prompt" above with zero setup.`
  } finally {
    isRunningAi.value = false
  }
}

function statusMeta(status: AiAuditItem['status']): { label: string; cls: string } {
  const isZh = store.locale.value === 'zh'
  if (status === 'implemented') return { label: isZh ? '已实现' : 'Implemented', cls: 'accent-pill' }
  if (status === 'partial') return { label: isZh ? '部分/漏边界' : 'Partial', cls: 'sev-high' }
  if (status === 'scope_creep') return { label: isZh ? '超出范围' : 'Scope Creep', cls: 'sev-medium' }
  return { label: isZh ? '未实现' : 'Missing', cls: 'sev-critical' }
}
</script>

<template>
  <div class="flex flex-1 flex-col space-y-3 overflow-y-auto p-3">
    <!-- Scope Drift Alert (offline deterministic detection) -->
    <div
      v-for="finding in scopeDriftFindings"
      :key="finding.id"
      class="sev-high rounded-xl border p-3 text-[12px]"
    >
      <div class="flex items-center gap-1.5 font-semibold">
        <AlertTriangle class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{{ store.locale.value === 'zh' ? finding.titleZh : finding.title }}</span>
      </div>
      <p class="mt-1 leading-relaxed text-[var(--text-secondary)]">
        {{ store.locale.value === 'zh' ? finding.suggestionZh : finding.suggestion }}
      </p>
    </div>

    <!-- Requirement / Acceptance Criteria Input -->
    <div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
      <div class="mb-2 flex items-center justify-between gap-2">
        <label for="dr-spec-input" class="text-[12.5px] font-semibold text-[var(--text-primary)]">
          {{ store.t('specTitle') }}
        </label>
        <span class="font-mono text-[11px] text-[var(--text-muted)]">
          ~{{ store.specPromptTokenCount.value }} tok
        </span>
      </div>

      <textarea
        id="dr-spec-input"
        :value="store.specText.value"
        rows="4"
        :placeholder="store.t('specPlaceholder')"
        class="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-2.5 font-mono text-[12px] leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-solid)]"
        @input="handleSpecInput"
      />

      <!-- Zero-Key 1-Click Spec Verification Prompt -->
      <button
        type="button"
        class="btn-primary mt-2.5 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[12.5px] font-semibold"
        @click="copySpecPrompt"
      >
        <Check v-if="copiedPrompt" class="h-3.5 w-3.5" aria-hidden="true" />
        <Copy v-else class="h-3.5 w-3.5" aria-hidden="true" />
        <span>{{ copiedPrompt ? store.t('copied') : store.t('specCopyPrompt') }}</span>
      </button>
    </div>

    <!-- Extracted Interactive Acceptance Checklist -->
    <div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
      <div class="mb-2 flex items-center justify-between">
        <span class="text-[12px] font-semibold text-[var(--text-primary)]">
          {{ store.t('specChecklistHeading') }}
        </span>
        <span
          v-if="checklistItems.length > 0"
          class="rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-secondary)]"
        >
          {{ verifiedCount }}/{{ checklistItems.length }}
        </span>
      </div>

      <p
        v-if="checklistItems.length === 0"
        class="text-[12px] leading-relaxed text-[var(--text-muted)]"
      >
        {{ store.t('specNoChecklist') }}
      </p>

      <ul v-else class="space-y-1.5">
        <li v-for="item in checklistItems" :key="item.id">
          <button
            type="button"
            class="flex w-full cursor-pointer items-start gap-2 rounded-lg border border-transparent px-2 py-1.5 text-left text-[12.5px] transition-colors hover:border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)]"
            @click="store.cycleSpecStatus(item.id)"
          >
            <CheckCircle2
              v-if="effectiveStatus(item.id, item.checkedInSource) === 'pass'"
              class="mt-0.5 h-4 w-4 shrink-0"
              style="color: var(--accent-solid)"
              aria-hidden="true"
            />
            <XCircle
              v-else-if="effectiveStatus(item.id, item.checkedInSource) === 'fail'"
              class="mt-0.5 h-4 w-4 shrink-0"
              style="color: var(--sev-critical-dot)"
              aria-hidden="true"
            />
            <Circle v-else class="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
            <span
              class="leading-snug"
              :class="
                effectiveStatus(item.id, item.checkedInSource) === 'pass'
                  ? 'text-[var(--text-muted)] line-through'
                  : 'text-[var(--text-primary)]'
              "
            >
              {{ item.text }}
            </span>
          </button>
        </li>
      </ul>
    </div>

    <!-- Optional Client-Side AI Semantic Audit (BYOK / Local Ollama) -->
    <div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
      <button
        type="button"
        class="flex w-full cursor-pointer items-center justify-between gap-2 text-left text-[12px] font-semibold text-[var(--text-primary)]"
        :aria-expanded="showAiConfig"
        @click="showAiConfig = !showAiConfig"
      >
        <span class="flex items-center gap-1.5">
          <Bot class="h-3.5 w-3.5" style="color: var(--accent-solid)" aria-hidden="true" />
          <span>{{ store.t('specAiToggle') }}</span>
        </span>
        <ChevronDown v-if="showAiConfig" class="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
        <ChevronRight v-else class="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
      </button>

      <div v-if="showAiConfig" class="mt-2.5 space-y-2.5 border-t border-[var(--border-subtle)] pt-2.5">
        <p class="text-[11.5px] leading-relaxed text-[var(--text-muted)]">
          {{ store.t('specAiNote') }}
        </p>

        <div class="space-y-2">
          <select
            :value="aiConfig.provider"
            aria-label="AI Provider"
            class="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-[12px] text-[var(--text-primary)]"
            @change="handleProviderChange(($event.target as HTMLSelectElement).value as AiProviderId)"
          >
            <option v-for="(p, id) in PROVIDER_PRESETS" :key="id" :value="id">
              {{ p.label }}
            </option>
          </select>

          <input
            v-model="aiConfig.endpoint"
            type="text"
            placeholder="https://.../v1/chat/completions"
            aria-label="API Endpoint"
            class="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1.5 font-mono text-[11.5px] text-[var(--text-primary)]"
            @change="saveAiConfig"
          />

          <div class="grid grid-cols-2 gap-2">
            <input
              v-model="aiConfig.model"
              type="text"
              placeholder="Model name"
              aria-label="Model name"
              class="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1.5 font-mono text-[11.5px] text-[var(--text-primary)]"
              @change="saveAiConfig"
            />
            <input
              v-model="aiConfig.apiKey"
              type="password"
              autocomplete="off"
              :placeholder="PROVIDER_PRESETS[aiConfig.provider].needsKey ? 'API Key (sk-...)' : 'API Key (optional)'"
              aria-label="API Key"
              class="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1.5 font-mono text-[11.5px] text-[var(--text-primary)]"
              @change="saveAiConfig"
            />
          </div>

          <button
            type="button"
            :disabled="isRunningAi"
            class="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-1.5 text-[12px] font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-50"
            @click="runAiSpecAudit"
          >
            <Loader2 v-if="isRunningAi" class="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            <Sparkles v-else class="h-3.5 w-3.5" style="color: var(--accent-solid)" aria-hidden="true" />
            <span>{{ isRunningAi ? store.t('specRunningAi') : store.t('specRunAi') }}</span>
          </button>
        </div>

        <div v-if="aiError" class="sev-critical rounded-lg border p-2.5 text-[11.5px] leading-relaxed">
          {{ aiError }}
        </div>

        <!-- Structured AI Requirement Coverage Results -->
        <div v-if="aiResults.length > 0" class="space-y-2 pt-1">
          <article
            v-for="(item, idx) in aiResults"
            :key="idx"
            class="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-2.5 text-[12px]"
          >
            <div class="flex items-center justify-between gap-2">
              <span
                class="rounded border px-1.5 py-0.5 text-[10.5px] font-bold"
                :class="statusMeta(item.status).cls"
              >
                {{ statusMeta(item.status).label }}
              </span>
              <button
                v-if="item.filePath"
                type="button"
                class="inline-flex cursor-pointer items-center gap-0.5 font-mono text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:underline"
                @click="jumpTo(item.filePath, item.line)"
              >
                <span>{{ item.filePath.split('/').pop() }}{{ item.line ? `:${item.line}` : '' }}</span>
                <ArrowUpRight class="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
            <p class="mt-1.5 font-semibold text-[var(--text-primary)]">{{ item.requirement }}</p>
            <p v-if="item.evidence" class="mt-1 text-[11.5px] leading-relaxed text-[var(--text-secondary)]">
              {{ item.evidence }}
            </p>
          </article>
        </div>
      </div>
    </div>
  </div>
</template>
