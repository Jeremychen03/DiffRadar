import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { analyzeDiff, type RadarReport } from '@diffradar/core'
import { collectLocalGitDiff, type GitDiffOptions } from './git.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PUBLIC_DIR = path.resolve(__dirname, '../public')

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
}

function openBrowser(url: string) {
  const platform = process.platform
  if (platform === 'win32') {
    execFile('cmd', ['/c', 'start', '', url], () => {})
  } else if (platform === 'darwin') {
    execFile('open', [url], () => {})
  } else {
    execFile('xdg-open', [url], () => {})
  }
}

export interface LocalServerOptions {
  gitOptions: GitDiffOptions
  ignorePatterns?: string[]
  initialReport: RadarReport
  port: number
  watch: boolean
  open: boolean
}

export function startLocalWorkbenchServer(options: LocalServerOptions): void {
  if (!fs.existsSync(path.join(PUBLIC_DIR, 'index.html'))) {
    console.error('[diffradar] Web UI bundle missing. Run `npm run build` first.')
    process.exit(1)
  }

  let latestReport = options.initialReport
  const sseClients = new Set<http.ServerResponse>()

  const broadcastUpdate = () => {
    try {
      const { rawDiff, meta } = collectLocalGitDiff(options.gitOptions)
      latestReport = analyzeDiff(rawDiff, meta, { ignorePatterns: options.ignorePatterns })
      const payload = `data: ${JSON.stringify({ report: latestReport })}\n\n`
      for (const client of sseClients) {
        client.write(payload)
      }
    } catch {
      // Ignore transient git lock states during editor saves
    }
  }

  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1')
    const pathname = reqUrl.pathname

    if (pathname === '/api/report') {
      if (reqUrl.searchParams.get('refresh') === '1') {
        try {
          const { rawDiff, meta } = collectLocalGitDiff(options.gitOptions)
          latestReport = analyzeDiff(rawDiff, meta, { ignorePatterns: options.ignorePatterns })
        } catch {
          // Keep previous report if transient git lock occurs
        }
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ report: latestReport, watch: options.watch }))
      return
    }

    if (pathname === '/api/events') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      })
      res.write(': connected\n\n')
      sseClients.add(res)
      req.on('close', () => {
        sseClients.delete(res)
      })
      return
    }

    // Serve static files cleanly with path traversal guard
    const safeRel = path.normalize(pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, ''))
    let filePath = path.join(PUBLIC_DIR, safeRel)
    if (!filePath.startsWith(PUBLIC_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(PUBLIC_DIR, 'index.html')
    }

    const ext = path.extname(filePath).toLowerCase()
    if (ext === '.html') {
      const html = fs
        .readFileSync(filePath, 'utf8')
        .replace('<head>', '<head><script>window.__DIFFRADAR_LOCAL__=true;</script>')
      res.writeHead(200, { 'Content-Type': MIME_TYPES['.html'] })
      res.end(html)
      return
    }

    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream' })
    fs.createReadStream(filePath).pipe(res)
  })

  if (options.watch) {
    let debounceTimer: NodeJS.Timeout | null = null
    try {
      fs.watch(options.gitOptions.cwd, { recursive: true }, (_event, filename) => {
        if (!filename) return
        if (
          filename.includes('.git') ||
          filename.includes('node_modules') ||
          filename.includes('dist')
        ) {
          return
        }
        if (debounceTimer) clearTimeout(debounceTimer)
        debounceTimer = setTimeout(broadcastUpdate, 350)
      })
    } catch {
      // Recursive fs.watch may not be supported on some Linux kernels; fallback safely
    }
  }

  server.listen(options.port, '127.0.0.1', () => {
    const addr = server.address()
    const actualPort = typeof addr === 'object' && addr ? addr.port : options.port
    const url = `http://127.0.0.1:${actualPort}`
    console.log(`DiffRadar workbench ready at ${url}${options.watch ? ' (watching for changes...)' : ''}`)
    console.log('Press Ctrl+C to stop.')
    if (options.open) {
      openBrowser(url)
    }
  })
}
