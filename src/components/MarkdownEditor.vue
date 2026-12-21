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
} from '@codemirror/autocomplete'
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
import type { ThemeMode } from '../types'

const props = defineProps<{
  modelValue: string
  theme: ThemeMode
  noteId: string
  vimMode: boolean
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

const darkSyntax = HighlightStyle.define([
  { tag: t.heading1, color: '#f3d092', fontWeight: '700', fontSize: '1.35em' },
  { tag: t.heading2, color: '#e8c486', fontWeight: '700', fontSize: '1.2em' },
  { tag: t.heading3, color: '#dfb87a', fontWeight: '600', fontSize: '1.08em' },
  { tag: [t.heading4, t.heading5, t.heading6], color: '#d9a962', fontWeight: '600' },
  { tag: t.strong, color: '#f4f4f5', fontWeight: '700' },
  { tag: t.emphasis, color: '#e4e4e7', fontStyle: 'italic' },
  { tag: t.strikethrough, color: '#71717a', textDecoration: 'line-through' },
  { tag: t.link, color: '#7dd3fc', textDecoration: 'underline' },
  { tag: t.url, color: '#7dd3fc' },
  { tag: t.quote, color: '#a1a1aa', fontStyle: 'italic' },
  { tag: t.monospace, color: '#fcd34d' },
  { tag: t.list, color: '#d9a962' },
  { tag: t.keyword, color: '#c084fc' },
  { tag: t.string, color: '#86efac' },
  { tag: t.number, color: '#fdba74' },
  { tag: t.comment, color: '#71717a', fontStyle: 'italic' },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: '#60a5fa' },
  { tag: [t.typeName, t.className], color: '#f9a8d4' },
  { tag: t.processingInstruction, color: '#71717a' },
  { tag: t.meta, color: '#71717a' },
])

const lightSyntax = HighlightStyle.define([
  { tag: t.heading1, color: '#7c4a10', fontWeight: '700', fontSize: '1.35em' },
  { tag: t.heading2, color: '#8c5616', fontWeight: '700', fontSize: '1.2em' },
  { tag: t.heading3, color: '#9c621d', fontWeight: '600', fontSize: '1.08em' },
  { tag: [t.heading4, t.heading5, t.heading6], color: '#9c621d', fontWeight: '600' },
  { tag: t.strong, color: '#18181b', fontWeight: '700' },
  { tag: t.emphasis, color: '#27272a', fontStyle: 'italic' },
  { tag: t.strikethrough, color: '#a1a1aa', textDecoration: 'line-through' },
  { tag: t.link, color: '#0369a1', textDecoration: 'underline' },
  { tag: t.url, color: '#0369a1' },
  { tag: t.quote, color: '#52525b', fontStyle: 'italic' },
  { tag: t.monospace, color: '#b45309' },
  { tag: t.list, color: '#b45309' },
  { tag: t.keyword, color: '#7e22ce' },
  { tag: t.string, color: '#15803d' },
  { tag: t.number, color: '#c2410c' },
  { tag: t.comment, color: '#71717a', fontStyle: 'italic' },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: '#1d4ed8' },
  { tag: [t.typeName, t.className], color: '#be185d' },
  { tag: t.processingInstruction, color: '#a1a1aa' },
  { tag: t.meta, color: '#71717a' },
])

const nordSyntax = HighlightStyle.define([
  { tag: t.heading1, color: '#88c0d0', fontWeight: '700', fontSize: '1.35em' },
  { tag: t.heading2, color: '#8fbcbb', fontWeight: '700', fontSize: '1.2em' },
  { tag: t.heading3, color: '#81a1c1', fontWeight: '600', fontSize: '1.08em' },
  { tag: [t.heading4, t.heading5, t.heading6], color: '#81a1c1', fontWeight: '600' },
  { tag: t.strong, color: '#eceff4', fontWeight: '700' },
  { tag: t.emphasis, color: '#e5e9f0', fontStyle: 'italic' },
  { tag: t.strikethrough, color: '#616e88', textDecoration: 'line-through' },
  { tag: t.link, color: '#88c0d0', textDecoration: 'underline' },
  { tag: t.url, color: '#88c0d0' },
  { tag: t.quote, color: '#93a1b5', fontStyle: 'italic' },
  { tag: t.monospace, color: '#ebcb8b' },
  { tag: t.list, color: '#88c0d0' },
  { tag: t.keyword, color: '#81a1c1' },
  { tag: t.string, color: '#a3be8c' },
  { tag: t.number, color: '#b48ead' },
  { tag: t.comment, color: '#616e88', fontStyle: 'italic' },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: '#88c0d0' },
  { tag: [t.typeName, t.className], color: '#ebcb8b' },
  { tag: t.processingInstruction, color: '#616e88' },
  { tag: t.meta, color: '#616e88' },
])

const tokyoNightSyntax = HighlightStyle.define([
  { tag: t.heading1, color: '#7aa2f7', fontWeight: '700', fontSize: '1.35em' },
  { tag: t.heading2, color: '#7dcfff', fontWeight: '700', fontSize: '1.2em' },
  { tag: t.heading3, color: '#bb9af7', fontWeight: '600', fontSize: '1.08em' },
  { tag: [t.heading4, t.heading5, t.heading6], color: '#bb9af7', fontWeight: '600' },
  { tag: t.strong, color: '#e0e7ff', fontWeight: '700' },
  { tag: t.emphasis, color: '#c0caf5', fontStyle: 'italic' },
  { tag: t.strikethrough, color: '#565f89', textDecoration: 'line-through' },
  { tag: t.link, color: '#7dcfff', textDecoration: 'underline' },
  { tag: t.url, color: '#7dcfff' },
  { tag: t.quote, color: '#9aa5ce', fontStyle: 'italic' },
  { tag: t.monospace, color: '#e0af68' },
  { tag: t.list, color: '#7aa2f7' },
  { tag: t.keyword, color: '#bb9af7' },
  { tag: t.string, color: '#9ece6a' },
  { tag: t.number, color: '#ff9e64' },
  { tag: t.comment, color: '#565f89', fontStyle: 'italic' },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: '#7aa2f7' },
  { tag: [t.typeName, t.className], color: '#2ac3de' },
  { tag: t.processingInstruction, color: '#565f89' },
  { tag: t.meta, color: '#565f89' },
])

const pergaminhoSyntax = HighlightStyle.define([
  { tag: t.heading1, color: '#6e261b', fontWeight: '700', fontSize: '1.38em' },
  { tag: t.heading2, color: '#8c3b2b', fontWeight: '700', fontSize: '1.22em' },
  { tag: t.heading3, color: '#7a4d22', fontWeight: '600', fontSize: '1.1em' },
  { tag: [t.heading4, t.heading5, t.heading6], color: '#7a4d22', fontWeight: '600' },
  { tag: t.strong, color: '#1f150c', fontWeight: '700' },
  { tag: t.emphasis, color: '#3b2b1d', fontStyle: 'italic' },
  { tag: t.strikethrough, color: '#8f7b62', textDecoration: 'line-through' },
  { tag: t.link, color: '#2e5673', textDecoration: 'underline' },
  { tag: t.url, color: '#2e5673' },
  { tag: t.quote, color: '#5e4a35', fontStyle: 'italic' },
  { tag: t.monospace, color: '#8c3b2b' },
  { tag: t.list, color: '#8c3b2b' },
  { tag: t.keyword, color: '#8c3b2b' },
  { tag: t.string, color: '#49663a' },
  { tag: t.number, color: '#9c5a1a' },
  { tag: t.comment, color: '#856f54', fontStyle: 'italic' },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: '#2e5673' },
  { tag: [t.typeName, t.className], color: '#6f425a' },
  { tag: t.processingInstruction, color: '#856f54' },
  { tag: t.meta, color: '#856f54' },
])

function buildThemeExtension(mode: ThemeMode) {
  const palette: Record<
    ThemeMode,
    {
      isDark: boolean
      text: string
      caret: string
      activeLine: string
      selection: string
      font: string
      fontSize: string
      lineHeight: string
      syntax: HighlightStyle
    }
  > = {
    dark: {
      isDark: true,
      text: '#eceef2',
      caret: '#e4ba75',
      activeLine: 'rgba(255, 255, 255, 0.035)',
      selection: 'rgba(228, 186, 117, 0.25)',
      font: "'JetBrains Mono', 'Fira Code', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
      fontSize: '15px',
      lineHeight: '1.7',
      syntax: darkSyntax,
    },
    light: {
      isDark: false,
      text: '#1f2128',
      caret: '#a66c18',
      activeLine: 'rgba(0, 0, 0, 0.03)',
      selection: 'rgba(180, 122, 34, 0.26)',
      font: "'JetBrains Mono', 'Fira Code', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
      fontSize: '15px',
      lineHeight: '1.7',
      syntax: lightSyntax,
    },
    nord: {
      isDark: true,
      text: '#e5e9f0',
      caret: '#88c0d0',
      activeLine: 'rgba(216, 222, 233, 0.05)',
      selection: 'rgba(136, 192, 208, 0.25)',
      font: "'JetBrains Mono', 'Fira Code', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
      fontSize: '15px',
      lineHeight: '1.7',
      syntax: nordSyntax,
    },
    'tokyo-night': {
      isDark: true,
      text: '#c0caf5',
      caret: '#7aa2f7',
      activeLine: 'rgba(192, 202, 245, 0.05)',
      selection: 'rgba(122, 162, 247, 0.28)',
      font: "'JetBrains Mono', 'Fira Code', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
      fontSize: '15px',
      lineHeight: '1.7',
      syntax: tokyoNightSyntax,
    },
    pergaminho: {
      isDark: false,
      text: '#2c2015',
      caret: '#8c3b2b',
      activeLine: 'rgba(140, 88, 48, 0.06)',
      selection: 'rgba(140, 59, 43, 0.20)',
      font: "'Iowan Old Style', 'Palatino Linotype', 'Book Antiqua', Palatino, Georgia, serif",
      fontSize: '16.5px',
      lineHeight: '1.82',
      syntax: pergaminhoSyntax,
    },
  }

  const p = palette[mode]
  return [
    EditorView.theme(
      {
        '&': {
          height: '100%',
          backgroundColor: 'transparent',
          color: p.text,
          fontSize: p.fontSize,
        },
        '.cm-scroller': {
          fontFamily: p.font,
          lineHeight: p.lineHeight,
          overflow: 'auto',
          padding: '20px 26px 80px',
        },
        '.cm-content': {
          caretColor: p.caret,
          maxWidth: '780px',
        },
        '.cm-cursor, .cm-dropCursor': {
          borderLeftColor: p.caret,
          borderLeftWidth: '2px',
        },
        '.cm-activeLine': {
          backgroundColor: p.activeLine,
          borderRadius: '4px',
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

onMounted(() => {
  if (!container.value) return

  const state = EditorState.create({
    doc: props.modelValue,
    extensions: [
      vimCompartment.of(props.vimMode ? vim() : []),
      history(),
      drawSelection(),
      highlightActiveLine(),
      highlightActiveLineGutter(),
      bracketMatching(),
      EditorView.lineWrapping,
      placeholder('Comece a escrever em Markdown... (Ctrl+Espaço para inserir)'),
      autocompletion({
        override: [markdownCompletionSource],
        activateOnTyping: false,
        icons: false,
      }),
      keymap.of([
        { key: 'Ctrl-Space', run: startCompletion },
        { key: 'Mod-b', run: toggleBold },
        { key: 'Mod-i', run: toggleItalic },
        { key: 'Mod-Shift-s', run: toggleStrike },
        { key: 'Mod-Shift-c', run: toggleInlineCode },
        { key: 'Mod-l', run: insertLink },
        ...completionKeymap,
        ...defaultKeymap,
        ...historyKeymap,
        indentWithTab,
      ]),
      markdown({
        base: markdownLanguage,
        codeLanguages: languages,
      }),
      themeCompartment.of(buildThemeExtension(props.theme)),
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
  () => props.theme,
  (newTheme) => {
    if (!view) return
    view.dispatch({
      effects: themeCompartment.reconfigure(buildThemeExtension(newTheme)),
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

defineExpose({
  focus: () => view?.focus(),
  setScrollRatio: (ratio: number) => {
    if (!view) return
    const el = view.scrollDOM
    const max = el.scrollHeight - el.clientHeight
    if (max <= 0) return
    el.scrollTop = Math.max(0, Math.min(1, ratio)) * max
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
