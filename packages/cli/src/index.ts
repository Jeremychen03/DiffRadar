#!/usr/bin/env node
import { analyzeDiff, type Severity } from '@diffradar/core'
import { collectLocalGitDiff } from './git.js'
import { formatTerminalReport, shouldFailCi } from './reporter.js'
import { startLocalWorkbenchServer } from './server.js'

const VERSION = '0.3.1'

const HELP_TEXT = `
DiffRadar v${VERSION} — X-ray code review, impact graph & static AI risk radar

Usage:
  npx diffradar [options]

Options:
  --staged              Inspect staged changes only (git diff --cached)
  --base <ref>          Compare current HEAD against a base branch (e.g. --base main)
  --range <a..b>        Compare an explicit git revision range
  --ignore <pattern>    Ignore matching file paths (repeatable, e.g. --ignore "*.snap")
  --no-untracked        Skip untracked new files in working tree mode
  --watch               Live-reload the local web workbench as files change
  --port <number>       Port for local web workbench (default: 4173, 0 for random)
  --no-open             Do not automatically open the browser
  --ci                  Print terminal risk report & exit non-zero if threshold met
  --fail-on <severity>  CI threshold: critical | high | medium | low (default: high)
  --json                Output full RadarReport JSON to stdout and exit
  -h, --help            Show this help message
  -v, --version         Show CLI version
`.trim()

interface ParsedArgs {
  staged: boolean
  base?: string
  range?: string
  ignore: string[]
  includeUntracked: boolean
  watch: boolean
  port: number
  open: boolean
  ci: boolean
  failOn: Severity
  json: boolean
  help: boolean
  version: boolean
}

function parseArgs(argv: string[]): ParsedArgs {
  const args: ParsedArgs = {
    staged: false,
    ignore: [],
    includeUntracked: true,
    watch: false,
    port: 4173,
    open: true,
    ci: false,
    failOn: 'high',
    json: false,
    help: false,
    version: false,
  }

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i]
    if (token === '--staged') args.staged = true
    else if (token === '--no-untracked') args.includeUntracked = false
    else if (token === '--watch' || token === '-w') args.watch = true
    else if (token === '--no-open') args.open = false
    else if (token === '--ci') args.ci = true
    else if (token === '--json') args.json = true
    else if (token === '-h' || token === '--help') args.help = true
    else if (token === '-v' || token === '--version') args.version = true
    else if (token === '--base' && argv[i + 1]) args.base = argv[++i]
    else if (token === '--range' && argv[i + 1]) args.range = argv[++i]
    else if (token === '--ignore' && argv[i + 1]) args.ignore.push(argv[++i]!)
    else if (token === '--port' && argv[i + 1]) args.port = Number(argv[++i]) || 4173
    else if (token === '--fail-on' && argv[i + 1]) {
      const candidate = argv[++i] as Severity
      if (['critical', 'high', 'medium', 'low'].includes(candidate)) {
        args.failOn = candidate
      }
    }
  }

  return args
}

function main() {
  const args = parseArgs(process.argv.slice(2))

  if (args.help) {
    console.log(HELP_TEXT)
    return
  }
  if (args.version) {
    console.log(VERSION)
    return
  }

  const cwd = process.cwd()
  const gitOptions = {
    cwd,
    staged: args.staged,
    base: args.base,
    range: args.range,
    includeUntracked: args.includeUntracked,
  }

  try {
    const { rawDiff, meta } = collectLocalGitDiff(gitOptions)
    const report = analyzeDiff(rawDiff, meta, { ignorePatterns: args.ignore })

    if (args.json) {
      console.log(JSON.stringify(report, null, 2))
      return
    }

    if (args.ci) {
      console.log(formatTerminalReport(report))
      if (shouldFailCi(report, args.failOn)) {
        process.exit(1)
      }
      return
    }

    if (report.files.length === 0) {
      console.log('DiffRadar: working tree is clean (no git diff found).')
      console.log('Tip: try `npx diffradar --base main` or `npx diffradar --staged`.')
      return
    }

    console.log(formatTerminalReport(report))
    startLocalWorkbenchServer({
      gitOptions,
      ignorePatterns: args.ignore,
      initialReport: report,
      port: args.port,
      watch: args.watch,
      open: args.open,
    })
  } catch (err) {
    console.error(`[diffradar] ${err instanceof Error ? err.message : String(err)}`)
    process.exit(1)
  }
}

main()
