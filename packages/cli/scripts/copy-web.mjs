import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const webDist = path.resolve(__dirname, '../../../apps/web/dist')
const cliPublic = path.resolve(__dirname, '../public')

if (fs.existsSync(webDist)) {
  fs.rmSync(cliPublic, { recursive: true, force: true })
  fs.cpSync(webDist, cliPublic, { recursive: true })
  console.log(`[diffradar/cli] Copied web bundle -> ${cliPublic}`)
} else {
  console.warn(`[diffradar/cli] Web dist not found at ${webDist}; skipping UI copy.`)
}
