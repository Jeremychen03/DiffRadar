import { createHighlighterCore, type HighlighterCore } from 'shiki/core'
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript'
import githubDarkDefault from '@shikijs/themes/github-dark-default'
import githubLightDefault from '@shikijs/themes/github-light-default'
import langTs from '@shikijs/langs/typescript'
import langTsx from '@shikijs/langs/tsx'
import langJs from '@shikijs/langs/javascript'
import langJsx from '@shikijs/langs/jsx'
import langVue from '@shikijs/langs/vue'
import langJson from '@shikijs/langs/json'
import langYaml from '@shikijs/langs/yaml'
import langMarkdown from '@shikijs/langs/markdown'
import langBash from '@shikijs/langs/bash'
import langPython from '@shikijs/langs/python'
import langGo from '@shikijs/langs/go'
import langCss from '@shikijs/langs/css'
import langHtml from '@shikijs/langs/html'
import langSql from '@shikijs/langs/sql'
import langDocker from '@shikijs/langs/docker'

const SUPPORTED_LANGS = new Set([
  'typescript',
  'tsx',
  'javascript',
  'jsx',
  'vue',
  'json',
  'yaml',
  'markdown',
  'bash',
  'python',
  'go',
  'css',
  'html',
  'sql',
  'dockerfile',
])

let highlighterPromise: Promise<HighlighterCore> | null = null

export function getHighlighter(): Promise<HighlighterCore> {
  if (!highlighterPromise) {
    highlighterPromise = createHighlighterCore({
      themes: [githubDarkDefault, githubLightDefault],
      langs: [
        langTs,
        langTsx,
        langJs,
        langJsx,
        langVue,
        langJson,
        langYaml,
        langMarkdown,
        langBash,
        langPython,
        langGo,
        langCss,
        langHtml,
        langSql,
        langDocker,
      ],
      engine: createJavaScriptRegexEngine(),
    })
  }
  return highlighterPromise
}

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/**
 * Highlight an array of diff lines using Shiki's fine-grained JS engine (zero WASM bloat).
 */
export async function highlightLines(
  lines: string[],
  language: string,
  isDark: boolean,
): Promise<string[]> {
  if (lines.length === 0) return []
  const normalizedLang = language === 'dockerfile' ? 'docker' : language
  if (!SUPPORTED_LANGS.has(language)) {
    return lines.map((l) => escapeHtml(l))
  }

  const hl = await getHighlighter()
  const theme = isDark ? 'github-dark-default' : 'github-light-default'
  const tokensResult = hl.codeToTokens(lines.join('\n'), {
    lang: normalizedLang,
    theme,
  })

  return tokensResult.tokens.map((lineTokens) => {
    if (lineTokens.length === 0) return ' '
    return lineTokens
      .map((tok) => {
        const colorStyle = tok.color ? ` style="color:${tok.color}"` : ''
        return `<span${colorStyle}>${escapeHtml(tok.content)}</span>`
      })
      .join('')
  })
}
