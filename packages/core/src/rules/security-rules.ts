import type { DiffFile, Severity } from '../types.js'
import { getAllLines, isCodeFile, isCommentLine, snippetOf, type RuleContext } from './helpers.js'

const PLACEHOLDER_SECRET_HINT =
  /(example|placeholder|dummy|mock|fake|your[_-]?|xxx|changeme|test[_-]?key|sample|redacted|\*{4,})/i

const SECRET_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'AWS Access Key', regex: /\bAKIA[0-9A-Z]{16}\b/ },
  { label: 'GitHub Token', regex: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/ },
  { label: 'GitHub Fine-Grained PAT', regex: /\bgithub_pat_[A-Za-z0-9_]{22,}\b/ },
  {
    label: 'OpenAI / Stripe Secret Key',
    regex: /\b(?:sk|rk)_(?:live|test|proj)_[A-Za-z0-9_-]{16,}\b|\bsk-[A-Za-z0-9]{24,}\b/,
  },
  { label: 'Anthropic API Key', regex: /\bsk-ant-[A-Za-z0-9_-]{20,}\b/ },
  { label: 'Google / Gemini API Key', regex: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { label: 'Slack Token', regex: /\bxox[baprs]-[0-9A-Za-z-]{16,}\b/ },
  { label: 'HuggingFace Token', regex: /\bhf_[A-Za-z0-9]{24,}\b/ },
  { label: 'npm Access Token', regex: /\bnpm_[A-Za-z0-9]{24,}\b/ },
  { label: 'Stripe Webhook Secret', regex: /\bwhsec_[A-Za-z0-9]{24,}\b/ },
  { label: 'SendGrid API Key', regex: /\bSG\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\b/ },
  { label: 'OpenRouter API Key', regex: /\bsk-or-v1-[a-f0-9]{32,}\b/i },
  { label: 'Private Key Block', regex: /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/ },
  {
    label: 'Database URI with Embedded Password',
    regex: /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|amqps?):\/\/[^:\s/@]+:[^@\s/${}'"`]{4,}@[A-Za-z0-9.-]+/i,
  },
  {
    label: 'Hardcoded JWT Literal',
    regex: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/,
  },
  {
    label: 'Hardcoded Credential Assignment',
    regex:
      /\b(?:api[_-]?key|secret[_-]?key|access[_-]?token|auth[_-]?token|db[_-]?password|jwt[_-]?secret|private[_-]?key|client[_-]?secret)\s*[:=]\s*['"`][A-Za-z0-9+/=._-]{12,}['"`]/i,
  },
]

const HIDDEN_UNICODE_REGEX = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069]/

const SQL_INJECTION_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  {
    label: 'Interpolated SQL query string',
    regex: /`[^`]*\b(?:SELECT|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM)\b[^`]*\$\{[^}]+\}/i,
  },
  {
    label: 'Concatenated SQL query string',
    regex:
      /['"][^'"]*\b(?:SELECT|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM)\b[^'"]*['"]\s*\+\s*[A-Za-z_$]/i,
  },
  {
    label: 'Python f-string SQL query',
    regex: /\bf['"][^'"]*\b(?:SELECT|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM)\b[^'"]*\{[^}]+\}/i,
  },
  {
    label: 'Unsafe raw Prisma SQL call',
    regex: /\$(?:queryRawUnsafe|executeRawUnsafe)\s*\(/,
  },
]

const COMMAND_INJECTION_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'eval() dynamic code execution', regex: /\beval\s*\(/ },
  { label: 'new Function() dynamic code execution', regex: /\bnew\s+Function\s*\(/ },
  { label: 'vm.runInNewContext() untrusted execution', regex: /\bvm\.runIn(?:New)?Context\s*\(/ },
  {
    label: 'Shell exec with dynamic interpolation',
    regex: /\b(?:exec|execSync)\s*\([^)]*(?:\$\{|`|\+)/,
  },
  {
    label: 'Child process spawn with shell: true',
    regex: /\b(?:spawn|spawnSync|execFile|execFileSync)\s*\([^)]*shell\s*:\s*true/,
  },
  {
    label: 'Python subprocess with shell=True',
    regex: /\bsubprocess\.(?:run|Popen|call|check_output|check_call)\s*\([^)]*shell\s*=\s*True/,
  },
  { label: 'Python os.system() / os.popen()', regex: /\bos\.(?:system|popen)\s*\(/ },
  { label: 'PHP dynamic shell_exec / passthru', regex: /\b(?:shell_exec|passthru|proc_open)\s*\(/ },
]

const XSS_DOM_PATTERNS: Array<{ label: string; regex: RegExp; severity: Severity }> = [
  { label: 'React dangerouslySetInnerHTML (XSS)', regex: /\bdangerouslySetInnerHTML\b/, severity: 'high' },
  { label: 'Vue v-html directive (XSS)', regex: /\bv-html\s*=/, severity: 'high' },
  { label: 'Svelte {@html} unescaped render (XSS)', regex: /\{@html\b/, severity: 'high' },
  { label: 'DOM innerHTML / outerHTML assignment', regex: /\.(?:innerHTML|outerHTML)\s*=/, severity: 'high' },
  { label: 'document.write() DOM injection', regex: /\bdocument\.write(?:ln)?\s*\(/, severity: 'high' },
  { label: 'insertAdjacentHTML() injection', regex: /\.insertAdjacentHTML\s*\(/, severity: 'high' },
  { label: 'javascript: URI sink', regex: /(?:href|src|location(?:\.href)?)\s*[:=]\s*['"`]\s*javascript:/i, severity: 'critical' },
]

const PATH_DESER_PATTERNS: Array<{ label: string; regex: RegExp; severity: Severity }> = [
  {
    label: 'Potential path traversal from user input',
    regex:
      /\b(?:readFile|readFileSync|writeFile|writeFileSync|unlink|unlinkSync|createReadStream|path\.join|path\.resolve)\s*\([^)]*\breq\.(?:params|query|body)\b/,
    severity: 'high',
  },
  {
    label: 'Python pickle deserialization (RCE risk)',
    regex: /\b(?:pickle|cPickle|dill|marshal)\.loads?\s*\(/,
    severity: 'critical',
  },
  {
    label: 'Unsafe Python yaml.load() without SafeLoader',
    regex: /\byaml\.load\s*\((?!.*(?:SafeLoader|CSafeLoader))/,
    severity: 'critical',
  },
  {
    label: 'PHP unserialize() object injection risk',
    regex: /\bunserialize\s*\(/,
    severity: 'high',
  },
  {
    label: 'Prototype pollution sink (__proto__)',
    regex: /\b__proto__\b|constructor\s*\[\s*['"]prototype['"]\s*\]/,
    severity: 'high',
  },
]

const AUTH_CORS_PATTERNS: Array<{ label: string; regex: RegExp; severity: Severity; suggestion: string; suggestionZh: string }> = [
  {
    label: 'TLS certificate verification disabled',
    regex: /rejectUnauthorized\s*:\s*false|NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*['"]?0['"]?|\bverify\s*=\s*False\b/,
    severity: 'critical',
    suggestion: 'Enable strict TLS verification so HTTPS traffic is protected against MITM attacks.',
    suggestionZh: '保持严格 TLS 证书校验，避免 HTTPS 通信遭受中间人攻击。',
  },
  {
    label: 'Unverified jwt.decode() or weakened JWT verification',
    regex: /\bjwt\.decode\s*\(|\bignoreExpiration\s*:\s*true\b|\balgorithms?\s*:\s*(?:\[\s*)?['"]none['"]/i,
    severity: 'high',
    suggestion: 'Use jwt.verify() with explicit strong algorithms (HS256/RS256) and expiration enforcement.',
    suggestionZh: '改用 jwt.verify() 并显式限制强签名算法与过期时间校验，禁止 none 算法或跳过过期检查。',
  },
  {
    label: 'Insecure cookie flag (httpOnly: false or secure: false)',
    regex: /\b(?:httpOnly|secure)\s*:\s*false\b/,
    severity: 'high',
    suggestion: 'Set httpOnly: true and secure: true on auth/session cookies to mitigate XSS theft and MITM.',
    suggestionZh: '为认证/会话 Cookie 开启 httpOnly: true 与 secure: true，防止 XSS 窃取与明文传输。',
  },
  {
    label: 'Wildcard CORS header (Access-Control-Allow-Origin: *)',
    regex: /Access-Control-Allow-Origin['"]?\s*[:,]\s*['"]\*['"]|cors\s*\(\s*\{\s*[^}]*origin\s*:\s*(?:['"]\*['"]|true)[^}]*credentials\s*:\s*true/i,
    severity: 'high',
    suggestion: 'Restrict CORS origins to an explicit allowlist, especially when credentials are enabled.',
    suggestionZh: '将 CORS 允许来源收敛为显式白名单，避免携带凭据时允许任意域跨域访问。',
  },
  {
    label: 'Weak hash (MD5/SHA1) or Math.random() in security context',
    regex:
      /\b(?:createHash\s*\(\s*['"](?:md5|sha1)['"]\s*\)|hashlib\.(?:md5|sha1)\s*\()|\b(?:token|secret|otp|password|sessionId|nonce)\s*=\s*[^;\n]*Math\.random\s*\(/i,
    severity: 'high',
    suggestion: 'Use SHA-256/bcrypt/argon2 for hashing and crypto.randomBytes()/randomUUID() for security tokens.',
    suggestionZh: '敏感哈希改用 SHA-256/bcrypt/argon2，安全随机凭据改用 crypto.randomBytes()/randomUUID()。',
  },
]

const PII_LOG_REGEX =
  /\b(?:console\.(?:log|info|warn|error|debug)|logger\.(?:info|warn|error|debug)|print)\s*\([^)]*\b(?:password|passwd|secret|token|authorization|cookie|privateKey|creditCard|ssn|apiKey)\b/i

const SSRF_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  {
    label: 'Outbound HTTP request using untrusted user input',
    regex:
      /\b(?:fetch|axios(?:\.(?:get|post|put|patch|delete|request))?|got(?:\.(?:get|post))?|https?\.get|requests\.(?:get|post|put|delete|request)|urllib\.request\.urlopen)\s*\([^)]*\b(?:req\.(?:query|body|params)|request\.(?:args|form|json|values))\b/,
  },
  {
    label: 'Cloud metadata internal endpoint literal (169.254.169.254)',
    regex: /\b169\.254\.169\.254\b|metadata\.google\.internal/i,
  },
]

const CLIENT_ENV_SECRET_REGEX =
  /\b(?:VITE|NEXT_PUBLIC|REACT_APP|NUXT_PUBLIC|PUBLIC)_[A-Z0-9_]*(?:SECRET|PRIVATE_KEY|PASSWORD|PASSWD|ACCESS_TOKEN|AUTH_TOKEN|SERVICE_ROLE|DATABASE_URL|DB_URL|API_KEY)\b/

const OPEN_REDIRECT_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  {
    label: 'Server redirect using unvalidated request input',
    regex: /\b(?:res|ctx|reply)\.redirect\s*\([^)]*\b(?:req|ctx\.request)\.(?:query|body|params)\b/,
  },
  {
    label: 'Client location redirect using raw URL query param',
    regex:
      /\b(?:window\.)?location(?:\.href\s*=|\.(?:replace|assign)\s*\()[^;\n]*(?:searchParams\.get|URLSearchParams|req\.query|route\.query)/,
  },
]

const NOSQL_MASS_ASSIGN_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  {
    label: 'Direct req.body / req.query passed into ORM or Mongo query',
    regex:
      /\.(?:findOne|find|findOneAndUpdate|findByIdAndUpdate|updateOne|updateMany|deleteOne|create|insertOne)\s*\(\s*(?:[^)]*,\s*)?\breq\.(?:body|query)\s*[,)]/,
  },
  {
    label: 'Mass assignment via Object.assign(..., req.body)',
    regex: /\bObject\.assign\s*\([^,]+,\s*req\.body\b/,
  },
  {
    label: 'MongoDB $where arbitrary JS evaluation',
    regex: /['"]\$where['"]\s*:/,
  },
]

const REDOS_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  {
    label: 'Dynamic RegExp built from untrusted user input',
    regex: /\bnew\s+RegExp\s*\([^)]*\breq\.(?:query|body|params)\b/,
  },
  {
    label: 'Nested quantifier regex susceptible to catastrophic backtracking',
    regex: /\/[^/\n]*\([^()\n]*[+*][^()\n]*\)[+*][^/\n]*\/[gimsuy]*/,
  },
]

function isRealEnvFile(filePath: string): boolean {
  const base = (filePath.toLowerCase().split('/').pop() ?? filePath).trim()
  if (!base.startsWith('.env')) return false
  return !/(example|sample|template|dist|test)$/.test(base)
}

/**
 * Domain 1: Security rules (8 OWASP, secret, injection, auth/crypto & Unicode rules).
 */
export function runSecurityRules(file: DiffFile, ctx: RuleContext): Set<number> {
  const flaggedPiiLogLines = new Set<number>()
  const lines = getAllLines(file)
  const codeFile = isCodeFile(file)

  // Real .env file committed directly to repository
  if (file.status === 'added' && isRealEnvFile(file.path)) {
    ctx.emit({
      ruleId: 'secret-leak',
      domain: 'security',
      severity: 'critical',
      title: `Real environment file "${file.path}" committed`,
      titleZh: `直接提交了真实环境变量文件 "${file.path}"`,
      message: 'Committing live .env files commonly exposes production secrets into permanent Git history.',
      messageZh: '提交真实 .env 文件极易把生产密钥永久写入 Git 历史记录。',
      filePath: file.path,
      line: 1,
      suggestion: 'Remove this file from Git, add it to .gitignore, and provide a sanitized .env.example instead.',
      suggestionZh: '立即从 Git 移除并加入 .gitignore，仅保留脱敏后的 .env.example 模板，并轮换已暴露密钥。',
    })
  }

  // Cross-line CORS wildcard + credentials check
  const addedText = lines
    .filter((l) => l.type === 'add')
    .map((l) => l.content)
    .join('\n')
  if (
    codeFile &&
    file.category !== 'test' &&
    /\borigin\s*:\s*(?:['"]\*['"]|true)\b/.test(addedText) &&
    /\bcredentials\s*:\s*true\b/.test(addedText)
  ) {
    const corsLine = lines.find((l) => l.type === 'add' && /\borigin\s*:/.test(l.content))
    ctx.emit({
      ruleId: 'auth-cors-misconfig',
      domain: 'security',
      severity: 'critical',
      title: 'CORS allows wildcard/reflected origin with credentials enabled',
      titleZh: 'CORS 配置同时放开任意源与凭据携带',
      message: 'Combining wildcard/reflected origin with credentials: true allows cross-origin authenticated reads.',
      messageZh: '同时开启通配源与 credentials: true 会导致任意第三方网站携带用户 Cookie 读取敏感接口。',
      filePath: file.path,
      line: corsLine?.newLine ?? 1,
      snippet: corsLine ? snippetOf(corsLine.content) : undefined,
      suggestion: 'Replace wildcard/true origin with a strict list of trusted frontend origins.',
      suggestionZh: '将 origin 改为受信任前端域名白名单数组。',
    })
  }

  let piiLogCount = 0

  for (const item of lines) {
    if (item.type !== 'add') continue
    const content = item.content

    // 1. Hidden Unicode / Bidi prompt-injection check (ALL files including docs/AGENTS.md)
    if (HIDDEN_UNICODE_REGEX.test(content)) {
      ctx.emit({
        ruleId: 'prompt-injection-unicode',
        domain: 'security',
        severity: 'critical',
        title: 'Hidden Unicode / Bidi control characters detected',
        titleZh: '检测到隐藏 Unicode / 双向覆盖控制字符',
        message: 'Invisible zero-width or Bidi override characters can hide malicious code or prompt injections.',
        messageZh: '新增行包含不可见的零宽字符或双向覆盖控制符，可能隐藏恶意逻辑或 Prompt 注入载荷。',
        filePath: file.path,
        line: item.newLine,
        snippet: snippetOf(content),
        suggestion: 'Strip invisible control characters and verify the provenance of this change.',
        suggestionZh: '清理所有不可见控制字符，并核查这段代码的来源。',
      })
    }

    // 2. Hardcoded Secret / Credential Leak (non-test files)
    if (file.category !== 'test' && !PLACEHOLDER_SECRET_HINT.test(content)) {
      for (const pattern of SECRET_PATTERNS) {
        if (pattern.regex.test(content)) {
          ctx.emit({
            ruleId: 'secret-leak',
            domain: 'security',
            severity: 'critical',
            title: `Possible ${pattern.label} exposed`,
            titleZh: `疑似硬编码敏感凭据（${pattern.label}）`,
            message: `Added line matches ${pattern.label}. Rotate immediately if this key is real.`,
            messageZh: `新增代码命中 ${pattern.label} 规则，AI 辅助编码时容易误将真实密钥直接写入源码。`,
            filePath: file.path,
            line: item.newLine,
            snippet: snippetOf(content, 100),
            suggestion: 'Load credentials from environment variables or a secret manager and rotate exposed keys.',
            suggestionZh: '改由环境变量或密钥管理服务读取；若已推送远端请立即吊销并轮换密钥。',
          })
          break
        }
      }
    }

    // 2b. Client-exposed public env variable naming a secret (runs on code AND .env files)
    if (file.category !== 'test' && CLIENT_ENV_SECRET_REGEX.test(content)) {
      ctx.emit({
        ruleId: 'client-env-secret-leak',
        domain: 'security',
        severity: 'critical',
        title: 'Secret exposed via public client-side env prefix (VITE_/NEXT_PUBLIC_)',
        titleZh: '通过公开前端环境变量前缀泄露敏感密钥（VITE_ / NEXT_PUBLIC_）',
        message: 'Variables prefixed with VITE_, NEXT_PUBLIC_, or REACT_APP_ are bundled verbatim into public browser JS.',
        messageZh: '带 VITE_ / NEXT_PUBLIC_ / REACT_APP_ 前缀的变量会被直接打包进公开前端脚本，任何访客均可查看。',
        filePath: file.path,
        line: item.newLine,
        snippet: snippetOf(content),
        suggestion: 'Remove the public prefix and keep secret access strictly on the server side.',
        suggestionZh: '移除公开前缀，将密钥读取和调用严格保留在服务端接口中。',
      })
    }

    if (!codeFile || file.category === 'test' || isCommentLine(content)) continue

    // 3. SQL Injection
    for (const sqli of SQL_INJECTION_PATTERNS) {
      if (sqli.regex.test(content)) {
        ctx.emit({
          ruleId: 'sql-injection',
          domain: 'security',
          severity: 'critical',
          title: `Possible SQL injection (${sqli.label})`,
          titleZh: `疑似 SQL 注入漏洞（${sqli.label}）`,
          message: 'Dynamic values appear interpolated directly into a raw SQL query.',
          messageZh: '检测到将动态变量直接拼接或插值进原始 SQL 语句，存在严重 SQL 注入风险。',
          filePath: file.path,
          line: item.newLine,
          snippet: snippetOf(content),
          suggestion: 'Use parameterized queries / prepared statements (e.g. $1, ?, Prisma tagged $queryRaw).',
          suggestionZh: '改为参数化预处理查询（如 $1 / ? 占位符或安全的 ORM 查询构建器）。',
        })
        break
      }
    }

    // 4. Command / Code Injection
    for (const cmd of COMMAND_INJECTION_PATTERNS) {
      if (cmd.regex.test(content)) {
        ctx.emit({
          ruleId: 'command-injection',
          domain: 'security',
          severity: 'critical',
          title: `Command/code injection sink: ${cmd.label}`,
          titleZh: `命令/代码注入高危调用：${cmd.label}`,
          message: `Detected ${cmd.label}, which enables arbitrary command or code execution if tainted input reaches it.`,
          messageZh: `检测到 ${cmd.label}，一旦外部输入可控将导致任意代码或系统命令执行。`,
          filePath: file.path,
          line: item.newLine,
          snippet: snippetOf(content),
          suggestion: 'Use execFile/spawn with an argument array and shell: false, and avoid eval/new Function.',
          suggestionZh: '改用 execFile/spawn 传参数数组并保持 shell: false，严禁对动态输入使用 eval。',
        })
        break
      }
    }

    // 5. XSS / DOM Injection Sinks
    for (const xss of XSS_DOM_PATTERNS) {
      if (xss.regex.test(content)) {
        ctx.emit({
          ruleId: 'xss-dom-sink',
          domain: 'security',
          severity: xss.severity,
          title: `XSS sink detected: ${xss.label}`,
          titleZh: `XSS 注入风险：${xss.label}`,
          message: `Unescaped HTML/URI rendering via ${xss.label} can execute injected scripts in user browsers.`,
          messageZh: `通过 ${xss.label} 直接注入未转义内容，容易被恶意脚本利用引发 XSS 攻击。`,
          filePath: file.path,
          line: item.newLine,
          snippet: snippetOf(content),
          suggestion: 'Sanitize HTML strictly with DOMPurify or render safe text nodes / framework templates.',
          suggestionZh: '先使用 DOMPurify 严格净化 HTML，或改用框架默认转义文本渲染。',
        })
        break
      }
    }

    // 6. Path Traversal / Unsafe Deserialization / Prototype Pollution
    for (const pat of PATH_DESER_PATTERNS) {
      if (pat.regex.test(content)) {
        ctx.emit({
          ruleId: 'path-traversal-deser',
          domain: 'security',
          severity: pat.severity,
          title: pat.label,
          titleZh: `路径穿越 / 反序列化安全隐患：${pat.label}`,
          message: 'Untrusted input reaching filesystem paths, unsafe deserializers, or prototype chains can lead to RCE or data leak.',
          messageZh: '未校验输入进入文件路径、不安全反序列化或原型链修改，可能导致任意文件读取或远程执行。',
          filePath: file.path,
          line: item.newLine,
          snippet: snippetOf(content),
          suggestion: 'Validate resolved paths stay within an allowed base directory; use JSON or yaml.SafeLoader.',
          suggestionZh: '使用 path.resolve 校验路径前缀在允许目录内；反序列化改用 JSON 或 yaml.SafeLoader。',
        })
        break
      }
    }

    // 7. Auth / TLS / CORS / Cookie / Weak Crypto Misconfiguration
    for (const auth of AUTH_CORS_PATTERNS) {
      if (auth.regex.test(content)) {
        ctx.emit({
          ruleId: 'auth-cors-misconfig',
          domain: 'security',
          severity: auth.severity,
          title: auth.label,
          titleZh: `认证/传输/加密配置弱化：${auth.label}`,
          message: `Detected weakened security setting: ${auth.label}.`,
          messageZh: `检测到被弱化的安全配置（${auth.label}），可能引入认证绕过或信息泄露。`,
          filePath: file.path,
          line: item.newLine,
          snippet: snippetOf(content),
          suggestion: auth.suggestion,
          suggestionZh: auth.suggestionZh,
        })
        break
      }
    }

    // 8. Sensitive / PII Data Logged to Console or Logger
    if (piiLogCount < 2 && PII_LOG_REGEX.test(content)) {
      piiLogCount++
      if (item.newLine) flaggedPiiLogLines.add(item.newLine)
      ctx.emit({
        ruleId: 'pii-sensitive-logging',
        domain: 'security',
        severity: 'high',
        title: 'Sensitive credential or PII written to logs',
        titleZh: '日志中疑似打印敏感凭据或用户隐私',
        message: 'Logging tokens, passwords, cookies, or secrets exposes sensitive data in CI and production log aggregators.',
        messageZh: '在日志或控制台输出 Token、密码、Cookie 等敏感字段，容易通过日志平台发生二次泄露。',
        filePath: file.path,
        line: item.newLine,
        snippet: snippetOf(content),
        suggestion: 'Remove or redact sensitive fields before logging.',
        suggestionZh: '删除该日志语句，或在输出前对敏感字段做脱敏掩码处理。',
      })
    }

    // 9. SSRF (Server-Side Request Forgery)
    for (const ssrf of SSRF_PATTERNS) {
      if (ssrf.regex.test(content)) {
        ctx.emit({
          ruleId: 'ssrf-risk',
          domain: 'security',
          severity: 'critical',
          title: `Possible SSRF risk (${ssrf.label})`,
          titleZh: `疑似 SSRF 服务端请求伪造风险（${ssrf.label}）`,
          message: 'Passing untrusted URLs directly to server HTTP clients lets attackers probe internal networks or cloud metadata.',
          messageZh: '将未校验的外部 URL 直接交给服务端请求函数，攻击者可探测内网服务或云元数据接口。',
          filePath: file.path,
          line: item.newLine,
          snippet: snippetOf(content),
          suggestion: 'Validate target URLs against an explicit HTTPS domain allowlist and block private/loopback/link-local IP ranges.',
          suggestionZh: '使用显式域名白名单校验目标 URL，并拦截内网、回环及 169.254.169.254 等链路本地地址。',
        })
        break
      }
    }

    // 10. Open Redirect
    for (const redir of OPEN_REDIRECT_PATTERNS) {
      if (redir.regex.test(content)) {
        ctx.emit({
          ruleId: 'open-redirect',
          domain: 'security',
          severity: 'high',
          title: `Possible open redirect (${redir.label})`,
          titleZh: `疑似开放重定向漏洞（${redir.label}）`,
          message: 'Redirecting to unvalidated user-supplied URLs enables phishing and OAuth token theft.',
          messageZh: '直接跳转到未经校验的外部参数 URL，容易被钓鱼攻击或 OAuth 令牌劫持利用。',
          filePath: file.path,
          line: item.newLine,
          snippet: snippetOf(content),
          suggestion: 'Allow only relative paths starting with "/" (not "//") or verify the host against a trusted allowlist.',
          suggestionZh: '仅允许以单斜杠 "/" 开头的站内相对路径，或严格校验目标 Host 属于受信任白名单。',
        })
        break
      }
    }

    // 11. NoSQL Injection & Mass Assignment
    for (const nosql of NOSQL_MASS_ASSIGN_PATTERNS) {
      if (nosql.regex.test(content)) {
        ctx.emit({
          ruleId: 'nosql-mass-assignment',
          domain: 'security',
          severity: 'critical',
          title: `NoSQL injection / Mass Assignment (${nosql.label})`,
          titleZh: `NoSQL 注入 / 批量赋值越权风险（${nosql.label}）`,
          message: 'Passing raw req.body or req.query into DB models lets attackers overwrite privileged fields (e.g. role, isAdmin) or inject operators.',
          messageZh: '直接把原始 req.body/req.query 透传给数据库或对象赋值，攻击者可篡改权限字段（如 isAdmin）或注入 $ne/$where 运算符。',
          filePath: file.path,
          line: item.newLine,
          snippet: snippetOf(content),
          suggestion: 'Explicitly pick and validate allowed fields with Zod/Valibot/Joi before querying or mutating records.',
          suggestionZh: '使用 Zod/Joi 等校验库显式白名单提取允许字段后再入库或查询。',
        })
        break
      }
    }

    // 12. ReDoS (Regular Expression Denial of Service)
    for (const redos of REDOS_PATTERNS) {
      if (redos.regex.test(content)) {
        ctx.emit({
          ruleId: 'redos-regex',
          domain: 'security',
          severity: 'high',
          title: `ReDoS hazard (${redos.label})`,
          titleZh: `ReDoS 正则拒绝服务风险（${redos.label}）`,
          message: 'Dynamic untrusted regexes or nested quantifiers can cause catastrophic backtracking and freeze the event loop.',
          messageZh: '外部输入动态构造正则或嵌套量词正则易触发灾难性回溯，单个恶意请求即可卡死服务线程。',
          filePath: file.path,
          line: item.newLine,
          snippet: snippetOf(content),
          suggestion: 'Escape user input before constructing RegExp, or rewrite nested quantifiers into linear-time patterns.',
          suggestionZh: '对外部输入做正则转义后再构造，或将嵌套量词重写为线性时间匹配模式。',
        })
        break
      }
    }
  }

  return flaggedPiiLogLines
}
