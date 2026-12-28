<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import mermaid from 'mermaid'
import { renderMarkdown } from '../lib/markdown'
import { apiReadImageAsset } from '../lib/storage'
import type { ThemeMode } from '../types'

const props = defineProps<{
  content: string
  theme: ThemeMode
}>()

const emit = defineEmits<{
  (e: 'scroll-sync', ratio: number): void
  (e: 'toggle-task', index: number): void
  (e: 'open-wikilink', target: string): void
}>()

const scrollEl = ref<HTMLDivElement | null>(null)
const articleEl = ref<HTMLElement | null>(null)

const renderedHtml = computed(() => renderMarkdown(props.content))

let renderSeq = 0
let lastInitializedTheme = ''
const assetCache = new Map<string, string>()

async function resolveLocalImages() {
  await nextTick()
  const root = articleEl.value
  if (!root) return
  const imgs = Array.from(root.querySelectorAll<HTMLImageElement>('img'))
  for (const img of imgs) {
    const rawSrc = img.getAttribute('src') || ''
    const clean = rawSrc.replace(/^\.\//, '')
    if (!clean.startsWith('assets/')) continue
    const cached = assetCache.get(clean)
    if (cached) {
      img.src = cached
      continue
    }
    const dataUrl = await apiReadImageAsset(clean)
    if (dataUrl) {
      assetCache.set(clean, dataUrl)
      img.src = dataUrl
    }
  }
}

const isDarkTheme = (t: ThemeMode) => t !== 'light'

async function renderMermaidDiagrams() {
  await nextTick()
  const root = articleEl.value
  if (!root) return

  const blocks = Array.from(
    root.querySelectorAll<HTMLDivElement>('.mermaid-block[data-mermaid]')
  )
  if (blocks.length === 0) return

  const mTheme = isDarkTheme(props.theme) ? 'dark' : 'neutral'
  if (lastInitializedTheme !== mTheme) {
    mermaid.initialize({
      startOnLoad: false,
      theme: mTheme,
      securityLevel: 'strict',
      fontFamily: 'inherit',
    })
    lastInitializedTheme = mTheme
  }

  const seq = ++renderSeq

  for (let i = 0; i < blocks.length; i++) {
    if (seq !== renderSeq) return
    const block = blocks[i]
    const encoded = block.getAttribute('data-mermaid') || ''
    const code = decodeURIComponent(encoded)
    if (!code.trim()) continue

    const id = `casmurrus-mermaid-${seq}-${i}`
    try {
      const { svg } = await mermaid.render(id, code)
      if (seq !== renderSeq) return
      block.innerHTML = svg
      block.classList.add('mermaid-rendered')
      block.classList.remove('mermaid-error')
    } catch (err) {
      if (seq !== renderSeq) return
      const msg = err instanceof Error ? err.message : 'Erro de sintaxe Mermaid'
      block.innerHTML = `<pre class="mermaid-error-msg">Mermaid: ${msg
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')}</pre>`
      block.classList.add('mermaid-error')
      block.classList.remove('mermaid-rendered')
    }
  }
}

const onArticleClick = (e: MouseEvent) => {
  const target = e.target as HTMLElement | null
  if (!target) return

  const wiki = target.closest<HTMLAnchorElement>('a.wikilink')
  if (wiki) {
    e.preventDefault()
    const dest = wiki.getAttribute('data-wikilink') || ''
    if (dest) emit('open-wikilink', dest)
    return
  }

  if (!target.matches('input.task-list-item-checkbox')) return
  const root = articleEl.value
  if (!root) return
  const boxes = Array.from(
    root.querySelectorAll<HTMLInputElement>('input.task-list-item-checkbox')
  )
  const idx = boxes.indexOf(target as HTMLInputElement)
  if (idx !== -1) {
    emit('toggle-task', idx)
  }
}

const onScroll = () => {
  const el = scrollEl.value
  if (!el) return
  const max = el.scrollHeight - el.clientHeight
  const ratio = max > 0 ? el.scrollTop / max : 0
  emit('scroll-sync', ratio)
}

const setScrollRatio = (ratio: number) => {
  const el = scrollEl.value
  if (!el) return
  const max = el.scrollHeight - el.clientHeight
  if (max <= 0) return
  el.scrollTop = Math.max(0, Math.min(1, ratio)) * max
}

onMounted(() => {
  void renderMermaidDiagrams()
  void resolveLocalImages()
})

watch(
  () => [renderedHtml.value, props.theme],
  () => {
    void renderMermaidDiagrams()
    void resolveLocalImages()
  }
)

const scrollToHeading = (index: number) => {
  const root = articleEl.value
  if (!root) return
  const headings = Array.from(root.querySelectorAll<HTMLElement>('h1, h2, h3, h4, h5, h6'))
  const target = headings[index]
  if (target) {
    target.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
}

defineExpose({
  setScrollRatio,
  scrollToHeading,
})
</script>

<template>
  <div ref="scrollEl" class="split-preview" @scroll.passive="onScroll">
    <article
      ref="articleEl"
      class="markdown-body"
      @click="onArticleClick"
      v-html="renderedHtml"
    ></article>
  </div>
</template>
