import MarkdownIt from 'markdown-it'
import taskLists from 'markdown-it-task-lists'
import hljs from 'highlight.js'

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

md.use(taskLists, { enabled: false, label: true })

export function renderMarkdown(source: string): string {
  return md.render(source || '')
}
