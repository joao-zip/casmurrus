<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Compartment, EditorState } from '@codemirror/state'
import {
  EditorView,
  drawSelection,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  placeholder,
} from '@codemirror/view'
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from '@codemirror/commands'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { languages } from '@codemirror/language-data'
import {
  HighlightStyle,
  bracketMatching,
  syntaxHighlighting,
} from '@codemirror/language'
import {
  autocompletion,
  completionKeymap,
  startCompletion,
  type CompletionContext,
} from '@codemirror/autocomplete'
import {
  openSearchPanel,
  search,
  searchKeymap,
} from '@codemirror/search'
import { tags as t } from '@lezer/highlight'
import { vim } from '@replit/codemirror-vim'
import { markdownCompletionSource } from '../lib/markdownSnippets'
import {
  insertLink,
  toggleBold,
  toggleInlineCode,
  toggleItalic,
  toggleStrike,
} from '../lib/markdownFormatting'
import { apiSaveImageAsset } from '../lib/storage'
import type { FontMode, ThemeMode } from '../types'

const props = defineProps<{
  modelValue: string
  theme: ThemeMode
  fontFamily: FontMode
  customFont: string
  fontSize: number
  noteId: string
  vimMode: boolean
  noteLinks: { id: string; title: string; notebook: string }[]
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
  (e: 'scroll-sync', ratio: number): void
}>()

const container = ref<HTMLDivElement | null>(null)
let view: EditorView | null = null
const themeCompartment = new Compartment()
const vimCompartment = new Compartment()
let ignoreNextPropUpdate = false

const SERIF_FONT =
  "'Newsreader', 'Lora', 'Literata', 'Iowan Old Style', Georgia, serif"
const MONO_FONT =
  "'JetBrains Mono', 'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, monospace"

const darkSyntax = HighlightStyle.define([
  { tag: t.heading1, color: '#E6E0D6', fontWeight: '600', fontSize: '1.42em', letterSpacing: '-0.01em' },
  { tag: t.heading2, color: '#E6E0D6', fontWeight: '600', fontSize: '1.22em' },
  { tag: t.heading3, color: '#D4AD82', fontWeight: '600', fontSize: '1.08em' },
  { tag: [t.heading4, t.heading5, t.heading6], color: '#C49A6C', fontWeight: '600' },
  { tag: t.strong, color: '#EDE7DD', fontWeight: '700' },
  { tag: t.emphasis, color: '#DED7CB', fontStyle: 'italic' },
  { tag: t.strikethrough, color: '#696159', textDecoration: 'line-through' },
  { tag: t.link, color: '#C49A6C', textDecoration: 'underline', textUnderlineOffset: '3px' },
  { tag: t.url, color: '#A68868' },
  { tag: t.quote, color: '#A89F94', fontStyle: 'italic' },
  { tag: t.monospace, color: '#D4AD82', fontFamily: MONO_FONT, fontSize: '0.88em' },
  { tag: t.list, color: '#C49A6C' },
  { tag: t.keyword, color: '#C49A6C', fontFamily: MONO_FONT },
  { tag: t.string, color: '#9BA88D', fontFamily: MONO_FONT },
  { tag: t.number, color: '#C99070', fontFamily: MONO_FONT },
  { tag: t.comment, color: '#696159', fontStyle: 'italic', fontFamily: MONO_FONT },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: '#D4AD82', fontFamily: MONO_FONT },
  { tag: [t.typeName, t.className], color: '#BFA08E', fontFamily: MONO_FONT },
  { tag: t.processingInstruction, color: '#696159' },
  { tag: t.meta, color: '#696159' },
])

const lightSyntax = HighlightStyle.define([
  { tag: t.heading1, color: '#2A2622', fontWeight: '600', fontSize: '1.42em', letterSpacing: '-0.01em' },
  { tag: t.heading2, color: '#2A2622', fontWeight: '600', fontSize: '1.22em' },
  { tag: t.heading3, color: '#6E3B3B', fontWeight: '600', fontSize: '1.08em' },
  { tag: [t.heading4, t.heading5, t.heading6], color: '#6E3B3B', fontWeight: '600' },
  { tag: t.strong, color: '#1F1B18', fontWeight: '700' },
  { tag: t.emphasis, color: '#3B342E', fontStyle: 'italic' },
  { tag: t.strikethrough, color: '#9C9288', textDecoration: 'line-through' },
  { tag: t.link, color: '#6E3B3B', textDecoration: 'underline', textUnderlineOffset: '3px' },
  { tag: t.url, color: '#7A7168' },
  { tag: t.quote, color: '#5E564E', fontStyle: 'italic' },
  { tag: t.monospace, color: '#6E3B3B', fontFamily: MONO_FONT, fontSize: '0.88em' },
  { tag: t.list, color: '#6E3B3B' },
  { tag: t.keyword, color: '#6E3B3B', fontFamily: MONO_FONT },
  { tag: t.string, color: '#4E6346', fontFamily: MONO_FONT },
  { tag: t.number, color: '#8C5230', fontFamily: MONO_FONT },
  { tag: t.comment, color: '#9C9288', fontStyle: 'italic', fontFamily: MONO_FONT },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: '#4A5D6E', fontFamily: MONO_FONT },
  { tag: [t.typeName, t.className], color: '#6E5042', fontFamily: MONO_FONT },
  { tag: t.processingInstruction, color: '#9C9288' },
  { tag: t.meta, color: '#9C9288' },
])

const nordSyntax = HighlightStyle.define([
  { tag: t.heading1, color: '#88C0D0', fontWeight: '600', fontSize: '1.36em' },
  { tag: t.heading2, color: '#8FBCBB', fontWeight: '600', fontSize: '1.2em' },
  { tag: t.heading3, color: '#81A1C1', fontWeight: '600', fontSize: '1.08em' },
  { tag: [t.heading4, t.heading5, t.heading6], color: '#81A1C1', fontWeight: '600' },
  { tag: t.strong, color: '#ECEFF4', fontWeight: '700' },
  { tag: t.emphasis, color: '#E5E9F0', fontStyle: 'italic' },
  { tag: t.strikethrough, color: '#616E88', textDecoration: 'line-through' },
  { tag: t.link, color: '#88C0D0', textDecoration: 'underline', textUnderlineOffset: '3px' },
  { tag: t.url, color: '#88C0D0' },
  { tag: t.quote, color: '#93A1B5', fontStyle: 'italic' },
  { tag: t.monospace, color: '#EBCB8B', fontFamily: MONO_FONT, fontSize: '0.9em' },
  { tag: t.list, color: '#88C0D0' },
  { tag: t.keyword, color: '#81A1C1' },
  { tag: t.string, color: '#A3BE8C' },
  { tag: t.number, color: '#B48EAD' },
  { tag: t.comment, color: '#616E88', fontStyle: 'italic' },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: '#88C0D0' },
  { tag: [t.typeName, t.className], color: '#EBCB8B' },
  { tag: t.processingInstruction, color: '#616E88' },
  { tag: t.meta, color: '#616E88' },
])

const tokyoNightSyntax = HighlightStyle.define([
  { tag: t.heading1, color: '#7AA2F7', fontWeight: '600', fontSize: '1.36em' },
  { tag: t.heading2, color: '#7DCFFF', fontWeight: '600', fontSize: '1.2em' },
  { tag: t.heading3, color: '#BB9AF7', fontWeight: '600', fontSize: '1.08em' },
  { tag: [t.heading4, t.heading5, t.heading6], color: '#BB9AF7', fontWeight: '600' },
  { tag: t.strong, color: '#E0E7FF', fontWeight: '700' },
  { tag: t.emphasis, color: '#C0CAF5', fontStyle: 'italic' },
  { tag: t.strikethrough, color: '#565F89', textDecoration: 'line-through' },
  { tag: t.link, color: '#7DCFFF', textDecoration: 'underline', textUnderlineOffset: '3px' },
  { tag: t.url, color: '#7DCFFF' },
  { tag: t.quote, color: '#9AA5CE', fontStyle: 'italic' },
  { tag: t.monospace, color: '#E0AF68', fontFamily: MONO_FONT, fontSize: '0.9em' },
  { tag: t.list, color: '#7AA2F7' },
  { tag: t.keyword, color: '#BB9AF7' },
  { tag: t.string, color: '#9ECE6A' },
  { tag: t.number, color: '#FF9E64' },
  { tag: t.comment, color: '#565F89', fontStyle: 'italic' },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: '#7AA2F7' },
  { tag: [t.typeName, t.className], color: '#2AC3DE' },
  { tag: t.processingInstruction, color: '#565F89' },
  { tag: t.meta, color: '#565F89' },
])

const gruvboxSyntax = HighlightStyle.define([
  { tag: t.heading1, color: '#FABD2F', fontWeight: '600', fontSize: '1.42em' },
  { tag: t.heading2, color: '#FE8019', fontWeight: '600', fontSize: '1.22em' },
  { tag: t.heading3, color: '#D79921', fontWeight: '600', fontSize: '1.08em' },
  { tag: [t.heading4, t.heading5, t.heading6], color: '#D79921', fontWeight: '600' },
  { tag: t.strong, color: '#FBF1C7', fontWeight: '700' },
  { tag: t.emphasis, color: '#EBDBB2', fontStyle: 'italic' },
  { tag: t.strikethrough, color: '#7C6F64', textDecoration: 'line-through' },
  { tag: t.link, color: '#83A598', textDecoration: 'underline', textUnderlineOffset: '3px' },
  { tag: t.url, color: '#83A598' },
  { tag: t.quote, color: '#A89984', fontStyle: 'italic' },
  { tag: t.monospace, color: '#B8BB26', fontFamily: MONO_FONT, fontSize: '0.88em' },
  { tag: t.list, color: '#D79921' },
  { tag: t.keyword, color: '#FB4934', fontFamily: MONO_FONT },
  { tag: t.string, color: '#B8BB26', fontFamily: MONO_FONT },
  { tag: t.number, color: '#D3869B', fontFamily: MONO_FONT },
  { tag: t.comment, color: '#928374', fontStyle: 'italic', fontFamily: MONO_FONT },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: '#FABD2F', fontFamily: MONO_FONT },
  { tag: [t.typeName, t.className], color: '#8EC07C', fontFamily: MONO_FONT },
  { tag: t.processingInstruction, color: '#928374' },
  { tag: t.meta, color: '#928374' },
])

const darculaSyntax = HighlightStyle.define([
  { tag: t.heading1, color: '#BD93F9', fontWeight: '600', fontSize: '1.36em' },
  { tag: t.heading2, color: '#FF79C6', fontWeight: '600', fontSize: '1.2em' },
  { tag: t.heading3, color: '#8BE9FD', fontWeight: '600', fontSize: '1.08em' },
  { tag: [t.heading4, t.heading5, t.heading6], color: '#BD93F9', fontWeight: '600' },
  { tag: t.strong, color: '#F8F8F2', fontWeight: '700' },
  { tag: t.emphasis, color: '#E6E6DE', fontStyle: 'italic' },
  { tag: t.strikethrough, color: '#6272A4', textDecoration: 'line-through' },
  { tag: t.link, color: '#8BE9FD', textDecoration: 'underline', textUnderlineOffset: '3px' },
  { tag: t.url, color: '#8BE9FD' },
  { tag: t.quote, color: '#A5B0D6', fontStyle: 'italic' },
  { tag: t.monospace, color: '#F1FA8C', fontFamily: MONO_FONT, fontSize: '0.9em' },
  { tag: t.list, color: '#FF79C6' },
  { tag: t.keyword, color: '#FF79C6' },
  { tag: t.string, color: '#F1FA8C' },
  { tag: t.number, color: '#BD93F9' },
  { tag: t.comment, color: '#6272A4', fontStyle: 'italic' },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: '#50FA7B' },
  { tag: [t.typeName, t.className], color: '#8BE9FD' },
  { tag: t.processingInstruction, color: '#6272A4' },
  { tag: t.meta, color: '#6272A4' },
])

function buildThemeExtension(
  mode: ThemeMode,
  fontMode: FontMode,
  customFont: string,
  fontSize: number
) {
  const configs: Record<
    ThemeMode,
    {
      isDark: boolean
      text: string
      caret: string
      activeLine: string
      selection: string
      font: string
      fontSize: string
      syntax: HighlightStyle
    }
  > = {
    light: {
      isDark: false,
      text: '#2A2622',
      caret: '#6E3B3B',
      activeLine: 'rgba(42, 38, 34, 0.03)',
      selection: 'rgba(110, 59, 59, 0.14)',
      font: SERIF_FONT,
      fontSize: '16.5px',
      syntax: lightSyntax,
    },
    dark: {
      isDark: true,
      text: '#E6E0D6',
      caret: '#C49A6C',
      activeLine: 'rgba(230, 224, 214, 0.035)',
      selection: 'rgba(196, 154, 108, 0.22)',
      font: SERIF_FONT,
      fontSize: '16.5px',
      syntax: darkSyntax,
    },
    nord: {
      isDark: true,
      text: '#E5E9F0',
      caret: '#88C0D0',
      activeLine: 'rgba(216, 222, 233, 0.05)',
      selection: 'rgba(136, 192, 208, 0.24)',
      font: MONO_FONT,
      fontSize: '14.5px',
      syntax: nordSyntax,
    },
    'tokyo-night': {
      isDark: true,
      text: '#C0CAF5',
      caret: '#7AA2F7',
      activeLine: 'rgba(192, 202, 245, 0.05)',
      selection: 'rgba(122, 162, 247, 0.26)',
      font: MONO_FONT,
      fontSize: '14.5px',
      syntax: tokyoNightSyntax,
    },
    gruvbox: {
      isDark: true,
      text: '#EBDBB2',
      caret: '#D79921',
      activeLine: 'rgba(235, 219, 178, 0.045)',
      selection: 'rgba(215, 153, 33, 0.24)',
      font: SERIF_FONT,
      fontSize: '16.5px',
      syntax: gruvboxSyntax,
    },
    darcula: {
      isDark: true,
      text: '#F8F8F2',
      caret: '#BD93F9',
      activeLine: 'rgba(248, 248, 242, 0.05)',
      selection: 'rgba(189, 147, 249, 0.24)',
      font: MONO_FONT,
      fontSize: '14.5px',
      syntax: darculaSyntax,
    },
  }

  const p = configs[mode]
  const fontOverride: Record<FontMode, string> = {
    theme: p.font,
    serif: SERIF_FONT,
    sans: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    mono: MONO_FONT,
    sketch: "'Architects Daughter', cursive",
    handwriting: "'Caveat', cursive",
  }
  const safeCustom = customFont.trim().replace(/['"]/g, '')
  const resolvedFamily = safeCustom
    ? `'${safeCustom}', ${p.font}`
    : fontOverride[fontMode] || p.font
  const resolvedSize = `${fontSize}px`

  return [
    EditorView.theme(
      {
        '&': {
          height: '100%',
          backgroundColor: 'transparent',
          color: p.text,
          fontSize: resolvedSize,
        },
        '.cm-scroller': {
          fontFamily: resolvedFamily,
          lineHeight: '1.72',
          overflow: 'auto',
          padding: '28px 32px 88px',
        },
        '.cm-content': {
          caretColor: p.caret,
          maxWidth: '68ch',
          margin: '0 auto',
        },
        '.cm-cursor, .cm-dropCursor': {
          borderLeftColor: p.caret,
          borderLeftWidth: '1.5px',
        },
        '.cm-activeLine': {
          backgroundColor: p.activeLine,
          borderRadius: '3px',
        },
        '.cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection':
          {
            backgroundColor: `${p.selection} !important`,
          },
        '&.cm-focused': {
          outline: 'none',
        },
      },
      { dark: p.isDark }
    ),
    syntaxHighlighting(p.syntax),
  ]
}

const onEditorScroll = () => {
  if (!view) return
  const el = view.scrollDOM
  const max = el.scrollHeight - el.clientHeight
  const ratio = max > 0 ? el.scrollTop / max : 0
  emit('scroll-sync', ratio)
}

function extFromImageFile(file: File): string {
  const nameExt = file.name.split('.').pop()?.toLowerCase()
  if (nameExt && ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(nameExt)) {
    return nameExt
  }
  if (file.type === 'image/jpeg') return 'jpg'
  if (file.type === 'image/gif') return 'gif'
  if (file.type === 'image/webp') return 'webp'
  if (file.type === 'image/svg+xml') return 'svg'
  return 'png'
}

async function insertImageFiles(
  targetView: EditorView,
  files: File[],
  insertPos?: number
) {
  const images = files.filter((f) => f.type.startsWith('image/'))
  if (images.length === 0) return

  const snippets: string[] = []
  for (const file of images) {
    try {
      const buf = new Uint8Array(await file.arrayBuffer())
      const ext = extFromImageFile(file)
      const relPath = await apiSaveImageAsset(buf, ext)
      const alt = file.name ? file.name.replace(/\.[^.]+$/, '') : 'imagem'
      snippets.push(`![${alt}](${relPath})`)
    } catch {
      // ignore failed image save silently
    }
  }
  if (snippets.length === 0) return

  const text = snippets.join('\n')
  const pos = insertPos ?? targetView.state.selection.main.from
  targetView.dispatch({
    changes: { from: pos, to: pos, insert: text },
    selection: { anchor: pos + text.length },
    userEvent: 'input.paste',
  })
  targetView.focus()
}

const imageDomHandlers = EditorView.domEventHandlers({
  paste(event, targetView) {
    const items = event.clipboardData?.items
    if (!items) return false
    const files: File[] = []
    for (const item of Array.from(items)) {
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const f = item.getAsFile()
        if (f) files.push(f)
      }
    }
    if (files.length === 0) return false
    event.preventDefault()
    void insertImageFiles(targetView, files)
    return true
  },
  dragover(event) {
    const types = event.dataTransfer?.types
    if (types && Array.from(types).includes('Files')) {
      event.preventDefault()
      return true
    }
    return false
  },
  drop(event, targetView) {
    const fileList = event.dataTransfer?.files
    if (!fileList || fileList.length === 0) return false
    const images = Array.from(fileList).filter((f) => f.type.startsWith('image/'))
    if (images.length === 0) return false
    event.preventDefault()
    const coords = targetView.posAtCoords({ x: event.clientX, y: event.clientY })
    void insertImageFiles(targetView, images, coords ?? undefined)
    return true
  },
})

const ptBrSearchPhrases = EditorState.phrases.of({
  Find: 'Buscar',
  Replace: 'Substituir',
  next: 'próximo',
  previous: 'anterior',
  all: 'tudo',
  'match case': 'diferenciar maiúsculas',
  'by word': 'palavra inteira',
  regexp: 'regex',
  replace: 'substituir',
  'replace all': 'substituir tudo',
  close: 'fechar',
})

onMounted(() => {
  if (!container.value) return

  const state = EditorState.create({
    doc: props.modelValue,
    extensions: [
      ptBrSearchPhrases,
      imageDomHandlers,
      search({ top: true }),
      vimCompartment.of(props.vimMode ? vim() : []),
      history(),
      drawSelection(),
      highlightActiveLine(),
      highlightActiveLineGutter(),
      bracketMatching(),
      EditorView.lineWrapping,
      placeholder('Comece a escrever em Markdown... (Ctrl+Espaço para inserir)'),
      autocompletion({
        override: [
          (context: CompletionContext) => {
            const match = context.matchBefore(/\[\[[^\]\n]*/)
            if (!match) return null
            const query = match.text.slice(2).toLowerCase()
            const after = context.state.doc.sliceString(context.pos, context.pos + 2)
            const closing = after === ']]' ? '' : ']]'
            const options = props.noteLinks
              .filter((n) => !query || n.title.toLowerCase().includes(query))
              .slice(0, 20)
              .map((n) => ({
                label: n.title,
                detail: n.notebook || 'Raiz',
                apply: `${n.title}${closing}`,
              }))
            return {
              from: match.from + 2,
              options,
              filter: false,
            }
          },
          markdownCompletionSource,
        ],
        activateOnTyping: true,
        icons: false,
      }),
      keymap.of([
        { key: 'Ctrl-Space', run: startCompletion },
        { key: 'Mod-b', run: toggleBold },
        { key: 'Mod-i', run: toggleItalic },
        { key: 'Mod-Shift-s', run: toggleStrike },
        { key: 'Mod-Shift-c', run: toggleInlineCode },
        { key: 'Mod-l', run: insertLink },
        ...searchKeymap,
        ...completionKeymap,
        ...defaultKeymap,
        ...historyKeymap,
        indentWithTab,
      ]),
      markdown({
        base: markdownLanguage,
        codeLanguages: languages,
      }),
      themeCompartment.of(
        buildThemeExtension(
          props.theme,
          props.fontFamily,
          props.customFont,
          props.fontSize
        )
      ),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) {
          ignoreNextPropUpdate = true
          emit('update:modelValue', update.state.doc.toString())
        }
      }),
    ],
  })

  view = new EditorView({
    state,
    parent: container.value,
  })
  view.scrollDOM.addEventListener('scroll', onEditorScroll, { passive: true })
})

watch(
  () => [props.theme, props.fontFamily, props.customFont, props.fontSize] as const,
  ([newTheme, newFont, newCustomFont, newFontSize]) => {
    if (!view) return
    view.dispatch({
      effects: themeCompartment.reconfigure(
        buildThemeExtension(newTheme, newFont, newCustomFont, newFontSize)
      ),
    })
  }
)

watch(
  () => props.vimMode,
  (enabled) => {
    if (!view) return
    view.dispatch({
      effects: vimCompartment.reconfigure(enabled ? vim() : []),
    })
  }
)

const insertLinePrefix = (prefix: string) => {
  if (!view) return
  const { from } = view.state.selection.main
  const line = view.state.doc.lineAt(from)
  const insert = line.text.startsWith(prefix) ? '' : prefix
  if (insert) {
    view.dispatch({
      changes: { from: line.from, to: line.from, insert },
      selection: { anchor: line.to + insert.length },
      userEvent: 'input.format',
    })
  } else {
    view.dispatch({
      changes: { from: line.from, to: line.from + prefix.length, insert: '' },
      userEvent: 'input.format',
    })
  }
  view.focus()
}

defineExpose({
  focus: () => view?.focus(),
  openSearch: () => {
    if (!view) return
    openSearchPanel(view)
  },
  scrollToLine: (lineNumber: number) => {
    if (!view) return
    const clamped = Math.max(1, Math.min(view.state.doc.lines, lineNumber))
    const line = view.state.doc.line(clamped)
    view.dispatch({
      selection: { anchor: line.from },
      effects: EditorView.scrollIntoView(line.from, { y: 'start', yMargin: 24 }),
    })
    view.focus()
  },
  setScrollRatio: (ratio: number) => {
    if (!view) return
    const el = view.scrollDOM
    const max = el.scrollHeight - el.clientHeight
    if (max <= 0) return
    el.scrollTop = Math.max(0, Math.min(1, ratio)) * max
  },
  applyFormat: (kind: 'h2' | 'list' | 'task' | 'bold' | 'italic' | 'code' | 'link') => {
    if (!view) return
    if (kind === 'h2') insertLinePrefix('## ')
    else if (kind === 'list') insertLinePrefix('- ')
    else if (kind === 'task') insertLinePrefix('- [ ] ')
    else if (kind === 'bold') toggleBold(view)
    else if (kind === 'italic') toggleItalic(view)
    else if (kind === 'code') toggleInlineCode(view)
    else if (kind === 'link') insertLink(view)
    view.focus()
  },
})

watch(
  () => props.noteId,
  () => {
    if (!view) return
    const current = view.state.doc.toString()
    if (current !== props.modelValue) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: props.modelValue },
        selection: { anchor: 0 },
      })
    }
  }
)

watch(
  () => props.modelValue,
  (newVal) => {
    if (ignoreNextPropUpdate) {
      ignoreNextPropUpdate = false
      return
    }
    if (!view) return
    const current = view.state.doc.toString()
    if (current !== newVal) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: newVal },
      })
    }
  }
)

onBeforeUnmount(() => {
  view?.scrollDOM.removeEventListener('scroll', onEditorScroll)
  view?.destroy()
  view = null
})
</script>

<template>
  <div ref="container" class="cm-host"></div>
</template>

<style scoped>
.cm-host {
  height: 100%;
  width: 100%;
  overflow: hidden;
}
</style>
