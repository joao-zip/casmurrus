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
import { tags as t } from '@lezer/highlight'
import type { ThemeMode } from '../types'

const props = defineProps<{
  modelValue: string
  theme: ThemeMode
  noteId: string
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
}>()

const container = ref<HTMLDivElement | null>(null)
let view: EditorView | null = null
const themeCompartment = new Compartment()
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

function buildThemeExtension(mode: ThemeMode) {
  const isDark = mode === 'dark'
  return [
    EditorView.theme(
      {
        '&': {
          height: '100%',
          backgroundColor: 'transparent',
          color: isDark ? '#e4e4e7' : '#27272a',
          fontSize: '15px',
        },
        '.cm-scroller': {
          fontFamily:
            "'JetBrains Mono', 'Fira Code', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
          lineHeight: '1.7',
          overflow: 'auto',
          padding: '20px 26px 80px',
        },
        '.cm-content': {
          caretColor: '#d9a962',
          maxWidth: '780px',
        },
        '.cm-cursor, .cm-dropCursor': {
          borderLeftColor: '#d9a962',
          borderLeftWidth: '2px',
        },
        '.cm-activeLine': {
          backgroundColor: isDark
            ? 'rgba(255, 255, 255, 0.03)'
            : 'rgba(0, 0, 0, 0.03)',
          borderRadius: '4px',
        },
        '.cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection':
          {
            backgroundColor: isDark
              ? 'rgba(217, 169, 98, 0.25) !important'
              : 'rgba(217, 169, 98, 0.3) !important',
          },
        '&.cm-focused': {
          outline: 'none',
        },
      },
      { dark: isDark }
    ),
    syntaxHighlighting(isDark ? darkSyntax : lightSyntax),
  ]
}

onMounted(() => {
  if (!container.value) return

  const state = EditorState.create({
    doc: props.modelValue,
    extensions: [
      history(),
      drawSelection(),
      highlightActiveLine(),
      highlightActiveLineGutter(),
      bracketMatching(),
      EditorView.lineWrapping,
      placeholder('Comece a escrever em Markdown...'),
      keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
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
