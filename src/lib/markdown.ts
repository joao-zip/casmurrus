import MarkdownIt from 'markdown-it'
import taskLists from 'markdown-it-task-lists'
import hljs from 'highlight.js'
import katex from 'katex'

function renderKatex(tex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(tex, {
      displayMode,
      throwOnError: false,
      strict: 'ignore',
    })
  } catch {
    return `<span class="katex-error">${tex}</span>`
  }
}

/**
 * Lightweight markdown-it plugin for KaTeX inline ($...$) and block ($$...$$) math.
 */
function katexPlugin(md: MarkdownIt): void {
  // Inline math: $...$
  md.inline.ruler.after('escape', 'math_inline', (state, silent) => {
    const start = state.pos
    if (state.src[start] !== '$') return false
    if (state.src[start + 1] === '$') return false // handled by block rule or double-dollar inline

    // Disallow opening space after $
    const next = state.src[start + 1]
    if (!next || /\s/.test(next)) return false

    let match = start + 1
    while (match < state.posMax) {
      if (state.src[match] === '\\') {
        match += 2
        continue
      }
      if (state.src[match] === '$') {
        break
      }
      match++
    }

    if (match >= state.posMax || state.src[match] !== '$') return false
    if (match === start + 1) return false

    // Disallow closing space before $
    if (/\s/.test(state.src[match - 1])) return false
    // Avoid matching prices like "$10 e $20" where closing $ is followed by a digit
    if (match + 1 < state.posMax && /\d/.test(state.src[match + 1])) return false

    if (!silent) {
      const token = state.push('math_inline', 'math', 0)
      token.markup = '$'
      token.content = state.src.slice(start + 1, match)
    }

    state.pos = match + 1
    return true
  })

  // Block math: $$ ... $$
  md.block.ruler.after('blockquote', 'math_block', (state, startLine, endLine, silent) => {
    let pos = state.bMarks[startLine] + state.tShift[startLine]
    let max = state.eMarks[startLine]

    if (pos + 2 > max) return false
    if (state.src.slice(pos, pos + 2) !== '$$') return false

    pos += 2
    let firstLine = state.src.slice(pos, max)
    let nextLine = startLine
    let haveEndMarker = false
    let lastLine = ''

    // Single-line $$ ... $$
    if (firstLine.trim().endsWith('$$') && firstLine.trim().length > 2) {
      firstLine = firstLine.trim().slice(0, -2)
      haveEndMarker = true
    } else if (firstLine.trim() === '$$') {
      firstLine = ''
      haveEndMarker = true
    }

    while (!haveEndMarker) {
      nextLine++
      if (nextLine >= endLine) break
      pos = state.bMarks[nextLine] + state.tShift[nextLine]
      max = state.eMarks[nextLine]
      if (pos < max && state.tShift[nextLine] < state.blkIndent) break

      const line = state.src.slice(pos, max)
      if (line.trim().endsWith('$$')) {
        lastLine = line.trim().slice(0, -2)
        haveEndMarker = true
      }
    }

    if (!haveEndMarker) return false
    if (silent) return true

    state.line = nextLine + 1
    const token = state.push('math_block', 'math', 0)
    token.block = true
    token.map = [startLine, state.line]
    token.markup = '$$'

    if (nextLine === startLine) {
      token.content = firstLine.trim()
    } else {
      const middle = state.getLines(startLine + 1, nextLine, state.tShift[startLine], true)
      token.content = [firstLine, middle, lastLine].join('\n').trim()
    }

    return true
  })

  md.renderer.rules.math_inline = (tokens, idx) =>
    renderKatex(tokens[idx].content, false)

  md.renderer.rules.math_block = (tokens, idx) =>
    `<div class="katex-block">${renderKatex(tokens[idx].content, true)}</div>\n`
}

const md = new MarkdownIt({
  html: false,
  linkify: true,
  typographer: true,
  breaks: true,
  highlight(str: string, lang: string): string {
    if (lang && hljs.getLanguage(lang)) {
      try {
        return `<pre class="hljs code-block"><code class="language-${lang}">${
          hljs.highlight(str, { language: lang, ignoreIllegals: true }).value
        }</code></pre>`
      } catch {
        // fallback below
      }
    }
    const escaped = md.utils.escapeHtml(str)
    return `<pre class="hljs code-block"><code>${escaped}</code></pre>`
  },
})

const defaultFence = md.renderer.rules.fence
md.renderer.rules.fence = (tokens, idx, options, env, self) => {
  const token = tokens[idx]
  const info = token.info.trim().split(/\s+/)[0]?.toLowerCase() || ''
  if (info === 'mermaid') {
    const encoded = encodeURIComponent(token.content.trim())
    return `<div class="mermaid-block" data-mermaid="${encoded}"><pre class="mermaid-loading">Renderizando diagrama…</pre></div>\n`
  }
  if (defaultFence) {
    return defaultFence(tokens, idx, options, env, self)
  }
  return self.renderToken(tokens, idx, options)
}

/**
 * Lightweight markdown-it plugin for Obsidian-style [[wikilinks]].
 */
function wikilinkPlugin(md: MarkdownIt): void {
  md.inline.ruler.after('link', 'wikilink', (state, silent) => {
    const start = state.pos
    if (state.src.charCodeAt(start) !== 0x5b || state.src.charCodeAt(start + 1) !== 0x5b) {
      return false
    }
    const end = state.src.indexOf(']]', start + 2)
    if (end === -1) return false

    const raw = state.src.slice(start + 2, end).trim()
    if (!raw || raw.includes('\n')) return false

    const pipeIdx = raw.indexOf('|')
    const target = (pipeIdx === -1 ? raw : raw.slice(0, pipeIdx)).trim()
    const label = (pipeIdx === -1 ? raw : raw.slice(pipeIdx + 1)).trim() || target
    if (!target) return false

    if (!silent) {
      const token = state.push('wikilink', 'a', 0)
      token.content = label
      token.meta = { target }
    }
    state.pos = end + 2
    return true
  })

  md.renderer.rules.wikilink = (tokens, idx) => {
    const token = tokens[idx]
    const target = md.utils.escapeHtml(String(token.meta?.target || ''))
    const label = md.utils.escapeHtml(token.content)
    return `<a href="#" class="wikilink" data-wikilink="${target}">${label}</a>`
  }
}

md.use(taskLists, { enabled: true, label: true })
md.use(katexPlugin)
md.use(wikilinkPlugin)

export function renderMarkdown(source: string): string {
  return md.render(source || '')
}

/**
 * Toggles the N-th Markdown task list checkbox (0-based), ignoring fenced code blocks.
 */
export function toggleTaskCheckboxAtIndex(source: string, targetIndex: number): string {
  const lines = source.split(/\r?\n/)
  let inFence = false
  let fenceChar = ''
  let taskCount = 0
  const taskRe = /^(\s*(?:[-*+]|\d+[.)])\s+\[)([ xX])(\].*)$/

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/)
    if (fenceMatch) {
      const char = fenceMatch[1][0]
      if (!inFence) {
        inFence = true
        fenceChar = char
      } else if (char === fenceChar) {
        inFence = false
        fenceChar = ''
      }
      continue
    }
    if (inFence) continue

    const match = line.match(taskRe)
    if (match) {
      if (taskCount === targetIndex) {
        const nextMark = match[2] === ' ' ? 'x' : ' '
        lines[i] = `${match[1]}${nextMark}${match[3]}`
        break
      }
      taskCount++
    }
  }

  return lines.join('\n')
}
