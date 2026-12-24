<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { FileText, LayoutTemplate, Plus, Search, SunMoon, Columns2, Terminal, Maximize2, PanelLeft } from 'lucide-vue-next'
import type { Note, ThemeMode } from '../types'
import { THEME_OPTIONS } from '../store/useNotes'

const props = defineProps<{
  open: boolean
  notes: Note[]
  vimMode: boolean
  focusMode: boolean
  sidebarOpen: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'select', noteId: string): void
  (e: 'create'): void
  (e: 'open-templates'): void
  (e: 'set-theme', theme: ThemeMode): void
  (e: 'cycle-mode'): void
  (e: 'toggle-vim'): void
  (e: 'toggle-focus'): void
  (e: 'toggle-sidebar'): void
}>()

const query = ref('')
const activeIndex = ref(0)
const inputEl = ref<HTMLInputElement | null>(null)

interface PaletteItem {
  id: string
  kind: 'note' | 'action'
  title: string
  subtitle: string
  action?: () => void
}

const items = computed<PaletteItem[]>(() => {
  const q = query.value.trim().toLowerCase()

  const actions: PaletteItem[] = [
    {
      id: '__new',
      kind: 'action',
      title: 'Nova nota',
      subtitle: 'Atalho: Ctrl+N',
      action: () => emit('create'),
    },
    {
      id: '__templates',
      kind: 'action',
      title: 'Nova nota a partir de template...',
      subtitle: 'Diário, reunião, tarefas, estudo',
      action: () => emit('open-templates'),
    },
    {
      id: '__mode',
      kind: 'action',
      title: 'Alternar modo (Editor / Split / Preview)',
      subtitle: 'Atalho: Ctrl+E',
      action: () => emit('cycle-mode'),
    },
    {
      id: '__sidebar',
      kind: 'action',
      title: props.sidebarOpen ? 'Ocultar menu lateral' : 'Mostrar menu lateral',
      subtitle: 'Atalho: Ctrl+\\',
      action: () => emit('toggle-sidebar'),
    },
    {
      id: '__focus',
      kind: 'action',
      title: props.focusMode ? 'Sair do Modo Foco' : 'Ativar Modo Foco',
      subtitle: 'Atalho: Ctrl+Shift+F',
      action: () => emit('toggle-focus'),
    },
    {
      id: '__vim',
      kind: 'action',
      title: props.vimMode ? 'Desativar Modo Vim' : 'Ativar Modo Vim',
      subtitle: 'Atalhos Vim no editor (hjkl, i, Esc, :, /)',
      action: () => emit('toggle-vim'),
    },
    ...THEME_OPTIONS.map((opt) => ({
      id: `__theme_${opt.value}`,
      kind: 'action' as const,
      title: `Tema: ${opt.label}`,
      subtitle: 'Aparência',
      action: () => emit('set-theme', opt.value),
    })),
  ]

  const matchedNotes: PaletteItem[] = props.notes
    .filter((n) => {
      if (!q) return true
      return (
        n.meta.title.toLowerCase().includes(q) ||
        n.body.toLowerCase().includes(q) ||
        n.meta.tags.some((t) => t.toLowerCase().includes(q)) ||
        n.notebook.toLowerCase().includes(q)
      )
    })
    .slice(0, 12)
    .map((n) => ({
      id: n.id,
      kind: 'note',
      title: n.meta.title || n.slug,
      subtitle: [
        n.notebook || 'Raiz',
        n.meta.tags.map((t) => `#${t}`).join(' '),
      ]
        .filter(Boolean)
        .join(' · '),
    }))

  const matchedActions = q
    ? actions.filter((a) => a.title.toLowerCase().includes(q))
    : actions

  return [...matchedNotes, ...matchedActions]
})

watch(
  () => props.open,
  async (val) => {
    if (val) {
      query.value = ''
      activeIndex.value = 0
      await nextTick()
      inputEl.value?.focus()
    }
  }
)

watch(query, () => {
  activeIndex.value = 0
})

const runItem = (item: PaletteItem | undefined) => {
  if (!item) return
  if (item.kind === 'note') {
    emit('select', item.id)
  } else {
    item.action?.()
  }
  emit('close')
}

const onKeydown = (e: KeyboardEvent) => {
  if (e.key === 'Escape') {
    e.preventDefault()
    emit('close')
  } else if (e.key === 'ArrowDown') {
    e.preventDefault()
    activeIndex.value = (activeIndex.value + 1) % Math.max(1, items.value.length)
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    activeIndex.value =
      (activeIndex.value - 1 + Math.max(1, items.value.length)) %
      Math.max(1, items.value.length)
  } else if (e.key === 'Enter') {
    e.preventDefault()
    runItem(items.value[activeIndex.value])
  }
}
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="palette-backdrop" @mousedown.self="emit('close')">
      <div class="palette" @keydown="onKeydown">
        <div class="palette-input-row">
          <Search :size="16" class="palette-icon" />
          <input
            ref="inputEl"
            v-model="query"
            type="text"
            class="palette-input"
            placeholder="Buscar notas, tags ou comandos..."
          />
          <kbd class="kbd">Esc</kbd>
        </div>

        <div class="palette-list">
          <div v-if="items.length === 0" class="palette-empty">
            Nenhum resultado para "{{ query }}".
          </div>
          <button
            v-for="(item, idx) in items"
            :key="item.id"
            class="palette-item"
            :class="{ active: idx === activeIndex }"
            @mouseenter="activeIndex = idx"
            @click="runItem(item)"
          >
            <component
              :is="
                item.kind === 'note'
                  ? FileText
                  : item.id === '__new'
                    ? Plus
                    : item.id === '__templates'
                      ? LayoutTemplate
                      : item.id === '__sidebar'
                      ? PanelLeft
                      : item.id === '__focus'
                        ? Maximize2
                        : item.id === '__vim'
                          ? Terminal
                          : item.id.startsWith('__theme_')
                            ? SunMoon
                            : Columns2
              "
              :size="15"
              class="palette-item-icon"
            />
            <div class="palette-item-text">
              <span class="palette-item-title">{{ item.title }}</span>
              <span class="palette-item-sub">{{ item.subtitle }}</span>
            </div>
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
