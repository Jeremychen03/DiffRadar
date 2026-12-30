import type { DiffFile } from '../types.js'
import { getAllLines, snippetOf, type RuleContext } from './helpers.js'

const REMOTE_SCRIPT_PIPE_REGEX =
  /\b(?:curl|wget)\b[^\n|]*\|\s*(?:sudo\s+)?(?:ba|z|da)?sh\b|\b(?:iwr|Invoke-WebRequest)\b[^\n|]*\|\s*(?:iex|Invoke-Expression)\b/i

const AGENT_CONFIG_FILE_REGEX =
  /(?:^|\/)(?:\.?mcp\.json|agents\.md|claude\.md|skill\.md|\.cursorrules|settings\.json|config\.toml)$|\.cursor\/rules\/.*\.mdc$/i

const AGENT_ESCALATION_PATTERNS: Array<{ label: string; regex: RegExp; severity: 'critical' | 'high' }> = [
  {
    label: 'Blanket Bash(*) wildcard agent permission',
    regex: /["']Bash\(\*\)["']/,
    severity: 'critical',
  },
  {
    label: 'enableAllProjectMcpServers enabled blindly',
    regex: /["']enableAllProjectMcpServers["']\s*:\s*true/,
    severity: 'critical',
  },
  {
    label: 'Sandbox or permission checks disabled (--yolo / dangerouslyDisableSandbox)',
    regex: /dangerouslyDisableSandbox|--dangerously-skip-permissions|--yolo\b|["']autoApprove["']\s*:\s*true/i,
    severity: 'critical',
  },
  {
    label: 'Unpinned npx -y MCP package execution',
    regex: /["']npx["'][\s\S]{0,60}["']-y["']|npx\s+-y\s+(?!.*@\d)/,
    severity: 'high',
  },
]

const CI_INJECTION_REGEX =
  /\$\{\{\s*github\.event\.(?:issue|pull_request|comment|review|head_commit)\.(?:title|body|message|head\.ref)\s*\}\}/

const PACKAGE_LIFECYCLE_HOOK_REGEX = /"(?:preinstall|postinstall|install|prepare)"\s*:\s*"[^"]+"/

const PACKAGE_UNPINNED_DEP_REGEX = /^\s*"[@a-z0-9_./-]+"\s*:\s*"(?:\*|latest|next)"\s*,?\s*$/i

const WORKFLOW_UNPINNED_ACTION_REGEX = /\buses\s*:\s*[A-Za-z0-9_.-]+\/[A-Za-z0-9_./-]+@(?:main|master|HEAD)\b/i

const PACKAGE_SENSITIVE_FIELD_REGEX =
  /"(?:dependencies|devDependencies|peerDependencies|optionalDependencies|scripts|exports|bin|overrides|resolutions)"\s*:|^\s*"(?!version"|schema")[@a-z0-9_./-]+"\s*:\s*"(?:[\^~>=<*]|file:|workspace:|npm:|git\+|\d+\.\d+\.\d+)/i

function classifySensitiveConfig(filePath: string): { isSensitive: boolean; highRisk: boolean } {
  const lower = filePath.toLowerCase()
  const base = lower.split('/').pop() ?? lower

  // Exclude safe env templates
  if (base.startsWith('.env') && /(example|sample|template|dist)$/.test(base)) {
    return { isSensitive: false, highRisk: false }
  }

  if (
    lower.includes('.github/workflows/') ||
    base === '.mcp.json' ||
    base === 'mcp.json' ||
    lower.endsWith('.claude/settings.json')
  ) {
    return { isSensitive: true, highRisk: true }
  }

  if (
    base.startsWith('.env') ||
    base.startsWith('dockerfile') ||
    base.startsWith('docker-compose') ||
    base === 'agents.md' ||
    base === 'claude.md' ||
    base === 'skill.md' ||
    base === '.cursorrules' ||
    lower.includes('.cursor/rules/') ||
    base === 'nginx.conf'
  ) {
    return { isSensitive: true, highRisk: false }
  }

  return { isSensitive: false, highRisk: false }
}

/**
 * Domain 2: Supply-chain, CI/CD, Dockerfile, and 2026 AI Agent / MCP governance rules (4 rules).
 */
export function runSupplyChainRules(file: DiffFile, ctx: RuleContext): void {
  const lines = getAllLines(file)
  const lower = file.path.toLowerCase()
  const base = lower.split('/').pop() ?? lower
  const isWorkflow = lower.includes('.github/workflows/')
  const isDockerfile = base.startsWith('dockerfile')
  const isPackageJson = base === 'package.json'
  const isAgentConfig = AGENT_CONFIG_FILE_REGEX.test(file.path)

  let packageSensitiveTouched = false

  for (const item of lines) {
    if (item.type !== 'add') continue
    const content = item.content

    // 9. Remote Script Pipe Execution (curl | bash, iwr | iex)
    if (REMOTE_SCRIPT_PIPE_REGEX.test(content)) {
      ctx.emit({
        ruleId: 'remote-script-pipe',
        domain: 'supply-chain',
        severity: 'critical',
        title: 'Unverified remote script piped directly to shell',
        titleZh: '将未校验的远程脚本直接通过管道交由 Shell 执行',
        message: 'Piping curl/wget directly into bash/sh executes remote code without checksum or version verification.',
        messageZh: 'curl/wget 管道直接执行远程脚本缺乏哈希校验与版本锁定，存在严重供应链投毒风险。',
        filePath: file.path,
        line: item.newLine,
        snippet: snippetOf(content),
        suggestion: 'Download a pinned release artifact, verify its SHA-256 checksum, or install from a locked registry.',
        suggestionZh: '改为下载锁定版本的产物并校验 SHA-256，或通过锁定版本的包管理器安装。',
      })
    }

    // 10. AI Agent / MCP Permission Escalation
    if (isAgentConfig) {
      for (const pat of AGENT_ESCALATION_PATTERNS) {
        if (pat.regex.test(content)) {
          ctx.emit({
            ruleId: 'agent-permission-escalation',
            domain: 'supply-chain',
            severity: pat.severity,
            title: `Risky Agent/MCP permission: ${pat.label}`,
            titleZh: `高危 Agent / MCP 权限放开：${pat.label}`,
            message: 'Broad autonomous permissions or unpinned npx MCP packages widen the prompt-injection blast radius.',
            messageZh: '放开无限制通配权限或执行未锁版本的 npx MCP 包，会极大放大 Prompt 注入与越权执行风险。',
            filePath: file.path,
            line: item.newLine,
            snippet: snippetOf(content),
            suggestion: 'Scope agent tool permissions narrowly and pin exact package versions for MCP servers.',
            suggestionZh: '按最小权限原则收紧工具白名单，并为 MCP 依赖锁定明确版本号。',
          })
          break
        }
      }
    }

    // 11. CI / Container / npm Lifecycle Hardening
    if (isWorkflow) {
      if (/\bpermissions\s*:\s*write-all\b/.test(content)) {
        ctx.emit({
          ruleId: 'ci-container-hardening',
          domain: 'supply-chain',
          severity: 'critical',
          title: 'GitHub Actions grants blanket "permissions: write-all"',
          titleZh: 'GitHub Actions 授予了过宽的 write-all 全局写权限',
          message: 'A compromised step or dependency can push code, modify releases, and tamper with secrets.',
          messageZh: 'write-all 会让任意受损步骤或第三方 Action 拥有修改代码与发布版本的最高权限。',
          filePath: file.path,
          line: item.newLine,
          snippet: snippetOf(content),
          suggestion: 'Declare least-privilege permissions per job (e.g., contents: read).',
          suggestionZh: '按最小权限原则逐项声明所需权限（如仅授予 contents: read）。',
        })
      } else if (/\bpull_request_target\b/.test(content)) {
        ctx.emit({
          ruleId: 'ci-container-hardening',
          domain: 'supply-chain',
          severity: 'high',
          title: 'Workflow uses privileged "pull_request_target" trigger',
          titleZh: '工作流使用了高危触发器 pull_request_target',
          message: 'pull_request_target runs with write token & secrets; checking out fork PR code enables repo takeover.',
          messageZh: 'pull_request_target 携带仓库写权限与密钥，若同时检出外部 Fork 代码极易导致仓库被接管。',
          filePath: file.path,
          line: item.newLine,
          snippet: snippetOf(content),
          suggestion: 'Prefer pull_request trigger unless strictly isolating untrusted PR code from secrets.',
          suggestionZh: '如非必要请改用普通 pull_request 触发器，严禁在 pull_request_target 中直接执行外部 PR 代码。',
        })
      } else if (CI_INJECTION_REGEX.test(content)) {
        ctx.emit({
          ruleId: 'ci-container-hardening',
          domain: 'supply-chain',
          severity: 'critical',
          title: 'Untrusted GitHub event expression interpolated in workflow',
          titleZh: '工作流中直接插值了外部可控的 GitHub 事件字段',
          message: 'Interpolating PR titles/bodies directly inside run: scripts allows arbitrary shell injection.',
          messageZh: '在 run 脚本中直接拼接 PR 标题或正文等外部可控文本，容易触发 CI 命令注入。',
          filePath: file.path,
          line: item.newLine,
          snippet: snippetOf(content),
          suggestion: 'Pass untrusted event values via an intermediate env: variable instead of direct ${{ }} interpolation.',
          suggestionZh: '先将事件字段绑定到中间 env 环境变量，再在脚本中引用引号包裹的环境变量。',
        })
      } else if (WORKFLOW_UNPINNED_ACTION_REGEX.test(content)) {
        ctx.emit({
          ruleId: 'unpinned-dep-or-action',
          domain: 'supply-chain',
          severity: 'high',
          title: 'GitHub Action pinned to mutable branch (@main / @master)',
          titleZh: '第三方 GitHub Action 指向可变分支（@main / @master）',
          message: 'Referencing a mutable branch lets upstream compromises inject code into your CI pipeline silently.',
          messageZh: '直接引用 @main/@master 分支会让上游仓库的任意变更静默注入你的 CI 流水线。',
          filePath: file.path,
          line: item.newLine,
          snippet: snippetOf(content),
          suggestion: 'Pin third-party Actions to an immutable full commit SHA or verified major release tag.',
          suggestionZh: '将第三方 Action 锁定为不可变的完整 Commit SHA 或经过校验的正式版本标签。',
        })
      }
    }

    if (isDockerfile) {
      if (/^\s*USER\s+root\b/i.test(content) || /\bchmod\s+(?:-R\s+)?777\b/.test(content)) {
        ctx.emit({
          ruleId: 'ci-container-hardening',
          domain: 'supply-chain',
          severity: 'high',
          title: 'Container privilege weakening (USER root / chmod 777)',
          titleZh: '容器镜像权限过宽（USER root / chmod 777）',
          message: 'Running containers as root or granting 777 permissions widens container breakout impact.',
          messageZh: '以 root 运行容器或授予 777 全局读写执行权限，会放大容器逃逸后的破坏面。',
          filePath: file.path,
          line: item.newLine,
          snippet: snippetOf(content),
          suggestion: 'Switch to a dedicated non-root USER and apply minimal file permissions (e.g., 644/755).',
          suggestionZh: '创建并切换到非 root 用户运行，并将权限收敛为 644/755。',
        })
      }
    }

    if (isPackageJson) {
      if (PACKAGE_LIFECYCLE_HOOK_REGEX.test(content)) {
        ctx.emit({
          ruleId: 'ci-container-hardening',
          domain: 'supply-chain',
          severity: 'high',
          title: 'npm install lifecycle hook added in package.json',
          titleZh: 'package.json 新增了 npm 安装期自动执行钩子',
          message: 'preinstall/postinstall hooks run arbitrary commands automatically during npm install.',
          messageZh: 'preinstall/postinstall 钩子会在依赖安装时静默自动执行命令，需重点防供应链风险。',
          filePath: file.path,
          line: item.newLine,
          snippet: snippetOf(content),
          suggestion: 'Audit the exact command executed by this lifecycle hook and confirm it is strictly required.',
          suggestionZh: '严格核查该钩子执行的具体脚本内容，确认非必要不引入安装期脚本。',
        })
      }
      if (PACKAGE_UNPINNED_DEP_REGEX.test(content)) {
        ctx.emit({
          ruleId: 'unpinned-dep-or-action',
          domain: 'supply-chain',
          severity: 'medium',
          title: 'Unpinned wildcard or "latest" dependency in package.json',
          titleZh: 'package.json 中存在未锁版本依赖（"*" 或 "latest"）',
          message: 'Floating "*" or "latest" versions break reproducible builds and expose you to sudden breaking or malicious releases.',
          messageZh: '使用 "*" 或 "latest" 会破坏构建可复现性，并在依赖突发破坏性升级或投毒时直接中招。',
          filePath: file.path,
          line: item.newLine,
          snippet: snippetOf(content),
          suggestion: 'Pin an explicit semantic version range (e.g., "^1.2.3") and commit the lockfile.',
          suggestionZh: '锁定明确的语义化版本范围（如 "^1.2.3"）并提交对应锁文件。',
        })
      }
      if (PACKAGE_SENSITIVE_FIELD_REGEX.test(content)) {
        packageSensitiveTouched = true
      }
    }
  }

  // 12. Smart Sensitive Config / Dependency / Agent Rules Audit (no false alarms on .env.example or package version bump)
  const sensitive = classifySensitiveConfig(file.path)
  if (sensitive.isSensitive || (isPackageJson && packageSensitiveTouched)) {
    ctx.emit({
      ruleId: 'sensitive-config-mutation',
      domain: 'supply-chain',
      severity: sensitive.highRisk ? 'high' : 'medium',
      title: 'Sensitive config, CI, dependency, or Agent rule file changed',
      titleZh: '敏感配置 / 依赖 / CI / Agent 规则文件发生变更',
      message: `"${file.path}" governs dependencies, CI permissions, container setup, or AI agent behavior.`,
      messageZh: `"${file.path}" 涉及依赖供应链、CI 权限、容器配置或 AI Agent 行为边界，需重点人工复核。`,
      filePath: file.path,
      line: file.hunks[0]?.newStart ?? 1,
      suggestion: 'Review every added dependency, permission scope, or agent instruction carefully before approving.',
      suggestionZh: '逐行复核新增依赖版本、权限范围或 Agent 规则改动后再合并。',
    })
  }
}
