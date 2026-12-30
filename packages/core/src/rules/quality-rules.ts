import type { DiffFile, DiffLine } from '../types.js'
import { getAllLines, isCodeFile, isCommentLine, snippetOf, type RuleContext } from './helpers.js'

const TEST_SABOTAGE_REGEX =
  /\b(?:it|test|describe)\.(?:skip|only)\s*\(|\bx(?:it|test|describe)\s*\(|@pytest\.mark\.skip\b|unittest\.skip\b|\bt\.Skip\s*\(|#\[ignore\]/

const ASSERTION_REGEX = /\b(?:expect|assert|should|assertEqual|assertTrue|t\.Error|t\.Fatal)\b/

const TYPE_BYPASS_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: '@ts-ignore', regex: /@ts-ignore\b/ },
  { label: '@ts-nocheck', regex: /@ts-nocheck\b/ },
  { label: '@ts-expect-error', regex: /@ts-expect-error\b/ },
  { label: 'as unknown as double cast', regex: /\bas\s+unknown\s+as\b/ },
  { label: 'as any cast', regex: /\bas\s+any\b/ },
  { label: 'explicit : any annotation', regex: /:\s*any\b(?![A-Za-z0-9_])/ },
  { label: 'eslint/biome/oxlint disable', regex: /(?:eslint-disable|@biome-ignore|oxlint-disable)\b/ },
  { label: 'Python # type: ignore / # noqa', regex: /#\s*(?:type:\s*ignore|noqa)\b/ },
  { label: 'Rust unsafe block', regex: /\bunsafe\s*\{/ },
]

const UNIMPLEMENTED_STUB_REGEX =
  /throw\s+new\s+Error\s*\(\s*['"`][^'"`]*not\s+implemented|\braise\s+NotImplementedError\b|\b(?:todo|unimplemented)!\s*\(|panic\(\s*["'][^"']*not\s+implemented/i

const TODO_MARKER_REGEX = /\b(?:TODO|FIXME|HACK|XXX)\b/

const DEBUG_LEFTOVER_REGEX =
  /\bconsole\.(?:log|debug|trace)\s*\(|\bdebugger\b|\bbreakpoint\s*\(|\bpdb\.set_trace\s*\(|\bwindow\.alert\s*\(/

const DEV_LOCALHOST_REGEX = /['"`]https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0)(?::\d+)?(?:\/[^'"`]*)?['"`]/i

const DEV_AUTH_BYPASS_REGEX =
  /\bif\s*\(\s*true\s*\)\s*(?:\{?\s*return\b|return\b)|\breturn\s+true\s*;?\s*\/\/[^\n]*(?:bypass|skip|temp|hack|debug|todo)/i

const INFINITE_LOOP_REGEX = /\bwhile\s*\(\s*(?:true|1)\s*\)|\bfor\s*\(\s*;\s*;\s*\)/

const DESTRUCTIVE_MIGRATION_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'DROP TABLE / DATABASE / COLUMN', regex: /\bDROP\s+(?:TABLE|DATABASE|SCHEMA|COLUMN)\b/i },
  { label: 'TRUNCATE TABLE', regex: /\bTRUNCATE\s+TABLE\b/i },
  { label: 'ALTER TABLE ... DROP', regex: /\bALTER\s+TABLE\b[^\n;]*\bDROP\b/i },
  { label: 'DELETE FROM without WHERE clause', regex: /\bDELETE\s+FROM\s+[`"\w.]+\s*(?:;|$)/i },
  { label: 'Forced schema reset (--force)', regex: /\b(?:prisma\s+migrate\s+reset|drizzle-kit\s+push)[^\n]*--force\b/i },
]

const EXPORT_DECL_REGEX =
  /^\s*export\s+(?:default\s+)?(?:async\s+)?(?:function|const|let|class|interface|type|enum)\s+([A-Za-z_$][A-Za-z0-9_$]*)/

const ASYNC_RACE_PATTERNS: Array<{ label: string; regex: RegExp; suggestion: string; suggestionZh: string }> = [
  {
    label: '.forEach(async ...) silently drops awaited promises',
    regex: /\.forEach\s*\(\s*async\b/,
    suggestion: 'Replace .forEach(async ...) with a for...of loop (sequential) or Promise.all(items.map(...)) (parallel).',
    suggestionZh: '将 .forEach(async ...) 改为 for...of（顺序执行）或 Promise.all(items.map(...))（并发执行）。',
  },
  {
    label: 'new Promise(async ...) executor anti-pattern',
    regex: /\bnew\s+Promise\s*\(\s*async\b/,
    suggestion: 'Avoid async Promise executors because thrown errors are not automatically caught by reject().',
    suggestionZh: '避免在 new Promise 构造函数中传入 async 函数，抛出的异常不会自动触发 reject 导致未捕获拒绝。',
  },
  {
    label: 'String code passed to setTimeout/setInterval (implicit eval)',
    regex: /\bset(?:Timeout|Interval)\s*\(\s*['"`]/,
    suggestion: 'Pass a function callback instead of a string to setTimeout/setInterval.',
    suggestionZh: '向 setTimeout/setInterval 传入回调函数，严禁传入字符串触发隐式 eval。',
  },
]

const EMPTY_CATCH_REGEX =
  /\bcatch\s*(?:\([^)]*\))?\s*\{\s*(?:\/\/.*)?\}|\.catch\s*\(\s*(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>\s*(?:\{\s*\}|null|undefined)\s*\)/

function extractExportMap(
  lines: DiffLine[],
  type: 'add' | 'del',
): Map<string, { line: number | null; content: string }> {
  const map = new Map<string, { line: number | null; content: string }>()
  for (const item of lines) {
    if (item.type !== type) continue
    const match = EXPORT_DECL_REGEX.exec(item.content)
    if (match?.[1]) {
      map.set(match[1], {
        line: type === 'add' ? item.newLine : item.oldLine,
        content: item.content.trim(),
      })
    }
  }
  return map
}

export interface FileQualitySummary {
  coreLogicAdditions: number
  hasEffectiveTestUpdate: boolean
}

/**
 * Domains 3-6: Testing Integrity, AI Shortcuts, Breaking & Data Safety, Runtime Reliability (12 rules).
 */
export function runQualityRules(
  file: DiffFile,
  flaggedPiiLogLines: Set<number>,
  ctx: RuleContext,
): FileQualitySummary {
  const lines = getAllLines(file)
  const codeFile = isCodeFile(file)
  const lower = file.path.toLowerCase()
  const isTsConfig = lower.endsWith('tsconfig.json') || /tsconfig\..+\.json$/.test(lower)

  // 13. Entire test file deleted
  if (file.category === 'test' && file.status === 'deleted') {
    ctx.emit({
      ruleId: 'test-file-deleted',
      domain: 'testing',
      severity: 'critical',
      title: `Entire test file "${file.path}" deleted`,
      titleZh: `整份测试文件被删除（"${file.path}"）`,
      message: 'Deleting a test file removes regression protection completely. Verify this feature was truly retired.',
      messageZh: '删除整份测试文件会彻底失去回归保护，请确认对应业务功能确实已下线而非 AI 逃避报错。',
      filePath: file.path,
      line: 1,
      suggestion: 'Restore the test suite unless the corresponding source module was intentionally removed.',
      suggestionZh: '除非对应的源业务模块已彻底移除，否则请恢复该测试文件。',
    })
  }

  let typeBypassCount = 0
  let todoCount = 0
  let debugCount = 0
  let deletedAssertions = 0
  let addedAssertions = 0
  let testSabotageFound = false

  let addedSetInterval = false
  let hasClearInterval = false
  let setIntervalLine: number | null = null
  let addedEventListener = false
  let hasListenerCleanup = false
  let eventListenerLine: number | null = null
  let devBypassCount = 0

  for (let idx = 0; idx < lines.length; idx++) {
    const item = lines[idx]!
    const content = item.content

    if (file.category === 'test') {
      if (item.type === 'del' && ASSERTION_REGEX.test(content)) deletedAssertions++
      if (item.type === 'add' && ASSERTION_REGEX.test(content)) addedAssertions++
    }

    // Track cleanup presence across context + added lines
    if (item.type !== 'del') {
      if (/\bclearInterval\s*\(/.test(content)) hasClearInterval = true
      if (/\b(?:removeEventListener|onUnmounted|onBeforeUnmount|AbortController|signal\s*:)\b/.test(content)) {
        hasListenerCleanup = true
      }
    }

    if (item.type !== 'add') continue

    // 16b. Weakening TypeScript strictness in tsconfig.json
    if (isTsConfig && /"(?:strict|noImplicitAny|strictNullChecks)"\s*:\s*false/.test(content)) {
      ctx.emit({
        ruleId: 'type-safety-bypass',
        domain: 'ai-slop',
        severity: 'high',
        title: 'TypeScript strict compiler flag disabled in tsconfig',
        titleZh: 'tsconfig 中关闭了 TypeScript 严格类型校验',
        message: 'Disabling strict/noImplicitAny hides type bugs repository-wide.',
        messageZh: '关闭 strict 或 noImplicitAny 会导致整个项目的类型防线大面积失效。',
        filePath: file.path,
        line: item.newLine,
        snippet: snippetOf(content),
        suggestion: 'Keep strict compiler flags enabled and resolve individual type errors directly.',
        suggestionZh: '保持严格模式开启，直接修复具体报错的类型定义。',
      })
    }

    if (!codeFile) continue

    // 14. Test Sabotage (.skip / .only / pytest skip / t.Skip)
    if (file.category === 'test' && TEST_SABOTAGE_REGEX.test(content)) {
      testSabotageFound = true
      ctx.emit({
        ruleId: 'test-sabotage',
        domain: 'testing',
        severity: 'critical',
        title: 'Test skipped or restricted (.skip / .only / ignore)',
        titleZh: '测试用例被跳过或锁定（.skip / .only / ignore）',
        message: 'Skipping or isolating tests masks failures and silently drops CI coverage.',
        messageZh: 'AI 在测试失败时常偷懒加上 .skip 掩盖问题，或遗留 .only 导致其余用例未执行。',
        filePath: file.path,
        line: item.newLine,
        snippet: snippetOf(content),
        suggestion: 'Remove the skip/only modifier and fix the underlying implementation or test assertion.',
        suggestionZh: '移除跳过/锁定标记，修复底层代码使完整测试套件通过。',
      })
    }

    const commentLine = isCommentLine(content)

    // 16. Type Safety / Lint Suppression Bypass (non-test files)
    if (file.category !== 'test' && typeBypassCount < 3) {
      for (const bypass of TYPE_BYPASS_PATTERNS) {
        if (bypass.regex.test(content)) {
          typeBypassCount++
          ctx.emit({
            ruleId: 'type-safety-bypass',
            domain: 'ai-slop',
            severity: 'high',
            title: `Type/lint guardrail bypassed (${bypass.label})`,
            titleZh: `绕过类型/规范检查（${bypass.label}）`,
            message: `Introduced "${bypass.label}" instead of resolving the underlying type or lint error.`,
            messageZh: `引入了 "${bypass.label}" 强行消音，容易掩盖真实的类型或内存安全缺陷。`,
            filePath: file.path,
            line: item.newLine,
            snippet: snippetOf(content),
            suggestion: 'Fix the root cause with explicit types, narrowing guards, or safe abstractions.',
            suggestionZh: '用明确的类型定义、类型守卫或安全抽象解决根因，而非直接屏蔽检查。',
          })
          break
        }
      }
    }

    // 17. Unimplemented Runtime Stub (HIGH severity — crashes in production)
    if (!commentLine && file.category !== 'test' && UNIMPLEMENTED_STUB_REGEX.test(content)) {
      ctx.emit({
        ruleId: 'unimplemented-stub',
        domain: 'ai-slop',
        severity: 'high',
        title: 'Unimplemented runtime stub left in production code',
        titleZh: '生产代码残留未实现占位抛错（Not implemented）',
        message: 'A placeholder throw/panic/todo!() stub was added and will crash at runtime if executed.',
        messageZh: 'AI 生成的占位抛错尚未补全实现，线上触发该分支将直接崩溃。',
        filePath: file.path,
        line: item.newLine,
        snippet: snippetOf(content),
        suggestion: 'Implement the missing branch completely before merging, or remove the dead code path.',
        suggestionZh: '合并前补全完整实现，或清理不需要的死代码入口。',
      })
    }

    // 18. TODO / FIXME marker (LOW severity)
    if (todoCount < 2 && TODO_MARKER_REGEX.test(content) && !UNIMPLEMENTED_STUB_REGEX.test(content)) {
      todoCount++
      ctx.emit({
        ruleId: 'todo-placeholder',
        domain: 'ai-slop',
        severity: 'low',
        title: 'TODO / FIXME marker introduced',
        titleZh: '新增未完成的 TODO / FIXME 标记',
        message: 'Contains an unresolved TODO/FIXME/HACK comment.',
        messageZh: '包含待处理的 TODO/FIXME/HACK 标记，合并前建议确认是否遗漏工作项。',
        filePath: file.path,
        line: item.newLine,
        snippet: snippetOf(content),
        suggestion: 'Resolve before merging or link the TODO to a tracked GitHub issue.',
        suggestionZh: '合并前解决或关联至明确的 GitHub Issue 进行跟踪。',
      })
    }

    // 19. Debug Leftovers (skip lines already reported as PII logging)
    if (
      !commentLine &&
      file.category !== 'test' &&
      debugCount < 2 &&
      !(item.newLine && flaggedPiiLogLines.has(item.newLine)) &&
      DEBUG_LEFTOVER_REGEX.test(content)
    ) {
      debugCount++
      ctx.emit({
        ruleId: 'debug-leftover',
        domain: 'ai-slop',
        severity: 'low',
        title: 'Debug statement left in production code',
        titleZh: '生产代码残留调试语句',
        message: 'Found console.log / debugger / breakpoint() leftover.',
        messageZh: '发现 console.log / debugger / breakpoint() 调试残留，可能污染生产日志或阻塞执行。',
        filePath: file.path,
        line: item.newLine,
        snippet: snippetOf(content),
        suggestion: 'Remove the debug statement or route through the project structured logger.',
        suggestionZh: '移除调试语句，或替换为项目统一的结构化日志组件。',
      })
    }

    // 19b. Hardcoded localhost URL or temporary auth bypass left in production code
    if (!commentLine && file.category !== 'test' && file.category !== 'config' && devBypassCount < 2) {
      if (DEV_AUTH_BYPASS_REGEX.test(content)) {
        devBypassCount++
        ctx.emit({
          ruleId: 'dev-bypass-leftover',
          domain: 'ai-slop',
          severity: 'high',
          title: 'Temporary hardcoded bypass condition left in production code',
          titleZh: '生产代码残留临时硬编码旁路条件（if (true) / return true bypass）',
          message: 'A hardcoded truthy guard or temporary bypass shortcut can disable authentication or validation checks.',
          messageZh: '检测到硬编码恒真分支或临时跳过注释，极易导致鉴权或业务校验形同虚设。',
          filePath: file.path,
          line: item.newLine,
          snippet: snippetOf(content),
          suggestion: 'Remove the temporary bypass and restore the real guard condition.',
          suggestionZh: '移除临时绕过代码，恢复真实的条件校验逻辑。',
        })
      } else if (
        DEV_LOCALHOST_REGEX.test(content) &&
        !/\b(?:process\.env|import\.meta\.env|os\.environ|ENV\[)/.test(content)
      ) {
        devBypassCount++
        ctx.emit({
          ruleId: 'dev-bypass-leftover',
          domain: 'ai-slop',
          severity: 'medium',
          title: 'Hardcoded localhost / 127.0.0.1 endpoint in production code',
          titleZh: '生产代码硬编码本地调试地址（localhost / 127.0.0.1）',
          message: 'Hardcoding local development URLs without an environment variable breaks staging and production deployments.',
          messageZh: '未通过环境变量而直接写死 localhost / 127.0.0.1 地址，部署到线上后将直接请求失败。',
          filePath: file.path,
          line: item.newLine,
          snippet: snippetOf(content),
          suggestion: 'Read the service base URL from configuration or environment variables.',
          suggestionZh: '改由配置文件或环境变量注入服务地址，仅在本地开发配置中使用 localhost。',
        })
      }
    }

    if (commentLine || file.category === 'test') continue

    // 20. Destructive SQL / Database Migration
    for (const mig of DESTRUCTIVE_MIGRATION_PATTERNS) {
      if (mig.regex.test(content)) {
        ctx.emit({
          ruleId: 'destructive-migration',
          domain: 'breaking',
          severity: 'critical',
          title: `Destructive database operation (${mig.label})`,
          titleZh: `破坏性数据库变更（${mig.label}）`,
          message: 'Irreversible DDL/DML statement can permanently drop production tables, columns, or rows.',
          messageZh: '检测到不可逆的删表/删列/清表语句，若无备份和灰度方案将导致生产数据永久丢失。',
          filePath: file.path,
          line: item.newLine,
          snippet: snippetOf(content),
          suggestion: 'Use expand-and-contract migrations, confirm backups, and add an explicit WHERE clause if deleting rows.',
          suggestionZh: '采用平滑双写/分阶段迁移并确认数据备份；DELETE 语句必须带有明确 WHERE 条件。',
        })
        break
      }
    }

    // 22. Async Race / Execution Hazards
    for (const haz of ASYNC_RACE_PATTERNS) {
      if (haz.regex.test(content)) {
        ctx.emit({
          ruleId: 'async-race-hazard',
          domain: 'reliability',
          severity: 'high',
          title: haz.label,
          titleZh: `异步竞态/执行陷阱：${haz.label}`,
          message: 'This async pattern silently drops promises or unhandled rejections, causing flaky bugs.',
          messageZh: '该异步写法会导致 await 失效或异常无法被捕获，极易引发难以复现的线上竞态 Bug。',
          filePath: file.path,
          line: item.newLine,
          snippet: snippetOf(content),
          suggestion: haz.suggestion,
          suggestionZh: haz.suggestionZh,
        })
        break
      }
    }

    // 23. Silent Empty Catch / Promise Swallow / Python bare except: pass
    const nextLine = lines[idx + 1]
    const isTwoLineEmptyCatch =
      /\bcatch\s*(?:\([^)]*\))?\s*\{\s*$/.test(content) &&
      nextLine?.type === 'add' &&
      /^\s*\}\s*$/.test(nextLine.content)
    const isPythonEmptyExcept =
      /^\s*except(?:\s+[^:]+)?\s*:\s*$/.test(content) &&
      nextLine?.type === 'add' &&
      /^\s*pass\s*(?:#.*)?$/.test(nextLine.content)

    if (EMPTY_CATCH_REGEX.test(content) || isTwoLineEmptyCatch || isPythonEmptyExcept) {
      ctx.emit({
        ruleId: 'empty-catch-block',
        domain: 'reliability',
        severity: 'medium',
        title: 'Silent error swallowing (empty catch / except: pass)',
        titleZh: '静默吞掉异常（空 catch / .catch(() => {}) / except: pass）',
        message: 'Errors thrown here vanish silently without logging, alerting, or recovery.',
        messageZh: '异常在此处被静默吞没，既无日志也无降级处理，线上排查极难定位故障。',
        filePath: file.path,
        line: item.newLine,
        snippet: snippetOf(content),
        suggestion: 'Log structured error context, rethrow a domain error, or document why ignoring is safe.',
        suggestionZh: '记录错误上下文日志或向上抛出明确异常；若确需忽略请补充兜底与注释说明。',
      })
    }

    // Track potential timer / listener leaks & unbounded loops
    if (/\bsetInterval\s*\(/.test(content)) {
      addedSetInterval = true
      setIntervalLine ??= item.newLine
    }
    if (file.category === 'ui' && /\baddEventListener\s*\(/.test(content)) {
      addedEventListener = true
      eventListenerLine ??= item.newLine
    }
    if (INFINITE_LOOP_REGEX.test(content)) {
      // Inspect only lines inside the loop body (next up to 15 non-deleted lines) for an exit
      const loopWindow = lines
        .slice(idx + 1, idx + 16)
        .filter((l) => l.type !== 'del')
        .map((l) => l.content)
        .join('\n')
      if (!/\b(?:break|return|throw)\b/.test(loopWindow)) {
        ctx.emit({
          ruleId: 'resource-leak-or-hotspot',
          domain: 'reliability',
          severity: 'high',
          title: 'Unbounded while(true)/for(;;) loop without visible exit condition',
          titleZh: '检测到缺少明显退出条件（break/return）的死循环',
          message: 'An infinite loop without a clear break, return, or max-retry cap can hang workers or exhaust CPU.',
          messageZh: 'while(true) / for(;;) 循环体内未见明确的 break/return 退出或最大重试上限，可能导致进程卡死。',
          filePath: file.path,
          line: item.newLine,
          snippet: snippetOf(content),
          suggestion: 'Add an explicit termination condition, timeout, or max-iteration cap.',
          suggestionZh: '补充明确的终止条件、超时保护或最大重试次数上限。',
        })
      }
    }
  }

  // 14b. Net assertion drop inside modified test file
  if (file.category === 'test' && file.status !== 'deleted' && deletedAssertions >= 2 && deletedAssertions > addedAssertions) {
    ctx.emit({
      ruleId: 'test-sabotage',
      domain: 'testing',
      severity: 'high',
      title: `Net test assertion drop (-${deletedAssertions} / +${addedAssertions})`,
      titleZh: `测试断言数量净减少（删 ${deletedAssertions} / 增 ${addedAssertions}）`,
      message: 'More assertions were deleted than added. Verify edge-case guarantees were not weakened.',
      messageZh: '删除的断言多于新增数量，请核对是否无意削弱了边界条件的测试覆盖。',
      filePath: file.path,
      line: file.hunks[0]?.newStart ?? null,
      suggestion: 'Audit every deleted expect/assert statement to ensure behavioral guarantees remain verified.',
      suggestionZh: '逐条核查被删除的断言，确保原有业务约束依然受到测试保护。',
    })
  }

  // 21. Public Export Removal or Signature Change (capped at 5 per deleted file)
  if (codeFile && file.category !== 'test') {
    const removedExports = extractExportMap(lines, 'del')
    const addedExports = extractExportMap(lines, 'add')
    let emittedExportWarnings = 0

    for (const [symbol, delInfo] of removedExports.entries()) {
      if (emittedExportWarnings >= 5) break
      const addedInfo = addedExports.get(symbol)
      if (!addedInfo) {
        emittedExportWarnings++
        ctx.emit({
          ruleId: 'breaking-export',
          domain: 'breaking',
          severity: 'high',
          title: `Exported symbol "${symbol}" removed`,
          titleZh: `公共导出符号 "${symbol}" 被移除`,
          message: `Removed export "${symbol}", which may break downstream importers across the codebase.`,
          messageZh: `移除了对外导出符号 "${symbol}"，可能导致其他引用该符号的模块编译或运行失败。`,
          filePath: file.path,
          line: delInfo.line,
          snippet: delInfo.content.slice(0, 120),
          suggestion: `Search all importers of "${symbol}" or provide a deprecated re-export.`,
          suggestionZh: `全局核对 "${symbol}" 的全部调用方，或保留过渡期兼容导出。`,
        })
      } else if (delInfo.content !== addedInfo.content && /\([^)]*\)/.test(delInfo.content)) {
        emittedExportWarnings++
        ctx.emit({
          ruleId: 'breaking-export',
          domain: 'breaking',
          severity: 'medium',
          title: `Exported signature of "${symbol}" changed`,
          titleZh: `公共导出 "${symbol}" 的函数签名发生变更`,
          message: `Public signature for "${symbol}" changed. Confirm all call sites match the new contract.`,
          messageZh: `"${symbol}" 的参数列表或导出签名已修改，请确认所有调用点已同步更新。`,
          filePath: file.path,
          line: addedInfo.line,
          snippet: addedInfo.content.slice(0, 120),
          suggestion: `Verify downstream callers of "${symbol}" and add regression tests for the updated signature.`,
          suggestionZh: `检查 "${symbol}" 的全部调用点，并补充接口契约回归测试。`,
        })
      }
    }
  }

  // 24a. Resource / Memory Leak Signals (setInterval / UI addEventListener without cleanup)
  if (addedSetInterval && !hasClearInterval) {
    ctx.emit({
      ruleId: 'resource-leak-or-hotspot',
      domain: 'reliability',
      severity: 'medium',
      title: 'setInterval() added without matching clearInterval()',
      titleZh: '新增 setInterval() 定时器但未见对应的 clearInterval() 清理',
      message: 'Uncleaned intervals keep running after unmount/teardown and cause memory leaks.',
      messageZh: '未清理的定时器在组件卸载后仍会持续触发，造成内存泄漏与幽灵回调。',
      filePath: file.path,
      line: setIntervalLine,
      suggestion: 'Store the timer handle and call clearInterval() during cleanup / onUnmounted.',
      suggestionZh: '保存定时器 ID，并在卸载或销毁生命周期（如 onUnmounted）中调用 clearInterval()。',
    })
  }

  if (addedEventListener && !hasListenerCleanup) {
    ctx.emit({
      ruleId: 'resource-leak-or-hotspot',
      domain: 'reliability',
      severity: 'medium',
      title: 'addEventListener() in UI component without visible cleanup',
      titleZh: 'UI 组件新增 addEventListener() 但未见移除/卸载清理',
      message: 'Event listeners registered in UI components without removeEventListener or AbortController leak on remount.',
      messageZh: '组件重复挂载时若未在卸载阶段移除监听器，会导致事件重复触发与内存泄漏。',
      filePath: file.path,
      line: eventListenerLine,
      suggestion: 'Remove the listener in onUnmounted/useEffect cleanup or pass an AbortController signal.',
      suggestionZh: '在 onUnmounted / useEffect 清理函数中调用 removeEventListener，或传入 AbortController signal。',
    })
  }

  // 24b. Large Churn Hotspot (Review Fatigue Alert)
  const churn = file.additions + file.deletions
  if (churn >= 220 && !lower.endsWith('.lock') && !lower.endsWith('package-lock.json')) {
    ctx.emit({
      ruleId: 'resource-leak-or-hotspot',
      domain: 'reliability',
      severity: 'medium',
      title: `High-churn hotspot (${churn} changed lines)`,
      titleZh: `大改动高风险审查热点（变更 ${churn} 行）`,
      message: `Large single-file diff (+${file.additions}/-${file.deletions}) elevates review blind spots and regression risk.`,
      messageZh: `单文件变更量过大（+${file.additions}/-${file.deletions}），极易产生审查疲劳并隐藏逻辑缺陷。`,
      filePath: file.path,
      line: file.hunks[0]?.newStart ?? 1,
      suggestion: 'Review this file first or split unrelated refactors into smaller focused commits.',
      suggestionZh: '优先重点审查此文件，或将不相关的重构拆分为更小的独立提交。',
    })
  }

  return {
    coreLogicAdditions: file.category === 'core' || file.category === 'api' ? file.additions : 0,
    hasEffectiveTestUpdate:
      file.category === 'test' &&
      file.status !== 'deleted' &&
      file.additions > 0 &&
      !testSabotageFound,
  }
}
