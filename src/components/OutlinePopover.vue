<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { ListTree } from 'lucide-vue-next'

export interface OutlineItem {
  level: number
  text: string
  line: number
  index: number
}

const props = defineProps<{
  content: string
}>()

const emit = defineEmits<{
  (e: 'jump', item: OutlineItem): void
}>()

const open = ref(false)
const rootEl = ref<HTMLElement | null>(null)

const headings = computed<OutlineItem[]>(() => {
  const lines = (props.content || '').split(/\r?\n/)
  const out: OutlineItem[] = []
  let inFence = false
  let fenceChar = ''
  let idx = 0

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const fence = line.match(/^\s*(`{3,}|~{3,})/)
    if (fence) {
      const ch = fence[1][0]
      if (!inFence) {
        inFence = true
        fenceChar = ch
      } else if (ch === fenceChar) {
        inFence = false
        fenceChar = ''
      }
      continue
    }
    if (inFence) continue

    const m = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/)
    if (m) {
      const level = m[1].length
      const text = m[2].replace(/[`*_~]/g, '').trim()
      if (text) {
        out.push({ level, text, line: i + 1, index: idx++ })
      }
    }
  }
  return out
})

const selectItem = (item: OutlineItem) => {
  emit('jump', item)
  open.value = false
}

const onDocClick = (e: MouseEvent) => {
  if (!open.value) return
  if (rootEl.value && !rootEl.value.contains(e.target as Node)) {
    open.value = false
  }
}

const onKeydown = (e: KeyboardEvent) => {
  if (open.value && e.key === 'Escape') {
    open.value = false
  }
}

onMounted(() => {
  document.addEventListener('mousedown', onDocClick)
  document.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  document.removeEventListener('mousedown', onDocClick)
  document.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <div ref="rootEl" class="outline-wrap">
    <button
      type="button"
      class="icon-btn"
      :class="{ active: open }"
      :title="headings.length > 0 ? 'Sumário da nota' : 'Sem títulos na nota'"
      @click="open = !open"
    >
      <ListTree :size="15" />
    </button>

    <div v-if="open" class="outline-popover" role="menu" aria-label="Sumário">
      <div class="outline-header">Sumário</div>
      <div v-if="headings.length === 0" class="outline-empty">
        Nenhum título encontrado.
      </div>
      <ul v-else class="outline-list">
        <li v-for="item in headings" :key="`${item.line}-${item.index}`">
          <button
            type="button"
            class="outline-item"
            :style="{ paddingLeft: `${10 + (item.level - 1) * 12}px` }"
            @click="selectItem(item)"
          >
            {{ item.text }}
          </button>
        </li>
      </ul>
    </div>
  </div>
</template>
