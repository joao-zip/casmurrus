<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, computed } from 'vue'
import {
  ArrowLeft,
  Bold,
  BookOpen,
  CheckSquare,
  Code,
  Columns2,
  Eye,
  Folder,
  FolderPlus,
  Hash,
  Heading2,
  Italic,
  LayoutTemplate,
  Link2,
  List,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  PenLine,
  Pin,
  Plus,
  Search,
  Settings,
  Trash2,
  X,
} from 'lucide-vue-next'
import MarkdownEditor from './components/MarkdownEditor.vue'
import MarkdownPreview from './components/MarkdownPreview.vue'
import CommandPalette from './components/CommandPalette.vue'
import SettingsModal from './components/SettingsModal.vue'
import ThemeSelect, { type SelectOption } from './components/ThemeSelect.vue'
import NotebookTree from './components/NotebookTree.vue'
import ConfirmModal from './components/ConfirmModal.vue'
import TemplateModal from './components/TemplateModal.vue'
import OutlinePopover, { type OutlineItem } from './components/OutlinePopover.vue'
import CasmurrusLogo from './components/CasmurrusLogo.vue'
import { useNotes } from './store/useNotes'
import { countTasks, noteSnippet } from './lib/frontmatter'
import { toggleTaskCheckboxAtIndex } from './lib/markdown'
import {
  applyTemplateVariables,
  loadTemplates,
  resetTemplatesStorage,
  saveTemplates,
  type NoteTemplate,
} from './lib/templates'
import type { NoteStatus, SortMode } from './types'

const store = useNotes()
const newNotebookOpen = ref(false)
const newNotebookName = ref('')
const newTagText = ref('')
const settingsOpen = ref(false)
const templateModalOpen = ref(false)
const workspaceError = ref<string | null>(null)

const noteLinks = computed(() =>
  store.notes.value.map((n) => ({
    id: n.id,
    title: n.meta.title || n.slug,
    notebook: n.notebook,
  }))
)

const templates = ref<NoteTemplate[]>(loadTemplates())

const createFromTemplate = async (tpl: NoteTemplate) => {
  templateModalOpen.value = false
  await store.createNote({
    title: applyTemplateVariables(tpl.titleTemplate),
    body: applyTemplateVariables(tpl.bodyTemplate),
    tags: tpl.tags,
  })
  if (isMobile.value) mobileView.value = 'note'
}

const saveTemplate = (tpl: NoteTemplate) => {
  const idx = templates.value.findIndex((t) => t.id === tpl.id)
  if (idx === -1) {
    templates.value = [...templates.value, tpl]
  } else {
    const next = [...templates.value]
    next[idx] = tpl
    templates.value = next
  }
  saveTemplates(templates.value)
}

const removeTemplate = (id: string) => {
  templates.value = templates.value.filter((t) => t.id !== id)
  saveTemplates(templates.value)
}

const resetTemplates = () => {
  templates.value = resetTemplatesStorage()
}
const expandedNotebooks = ref<Record<string, boolean>>({})

const confirmState = ref<{
  open: boolean
  title: string
  message: string
  confirmLabel: string
  kind: 'note' | 'notebook'
  target: string
}>({
  open: false,
  title: '',
  message: '',
  confirmLabel: 'Excluir',
  kind: 'note',
  target: '',
})

const toggleNotebookExpand = (path: string) => {
  expandedNotebooks.value = {
    ...expandedNotebooks.value,
    [path]: expandedNotebooks.value[path] === false ? true : false,
  }
}

const handleCreateSubNotebook = async (parentPath: string, shortName: string) => {
  await store.createNotebook(`${parentPath}/${shortName}`)
}

const handleRenameNotebook = async (oldPath: string, newPath: string) => {
  const err = await store.renameNotebook(oldPath, newPath)
  if (err) {
    workspaceError.value = err
  }
}

const requestDeleteNote = () => {
  const note = store.activeNote.value
  if (!note) return
  confirmState.value = {
    open: true,
    title: 'Excluir nota?',
    message: `A nota "${note.meta.title || note.slug}" será removida permanentemente do disco.`,
    confirmLabel: 'Excluir nota',
    kind: 'note',
    target: note.id,
  }
}

const requestDeleteNotebook = (fullPath: string) => {
  const count = store.notebookCounts.value[fullPath] || 0
  confirmState.value = {
    open: true,
    title: 'Excluir notebook?',
    message:
      count > 0
        ? `O notebook "${fullPath}" e suas ${count} nota(s) serão removidos permanentemente.`
        : `O notebook "${fullPath}" será removido permanentemente.`,
    confirmLabel: 'Excluir notebook',
    kind: 'notebook',
    target: fullPath,
  }
}

const executeConfirm = async () => {
  const { kind, target } = confirmState.value
  confirmState.value.open = false
  if (kind === 'note') {
    await store.deleteActiveNote()
  } else {
    await store.deleteNotebook(target)
  }
}

const handleSetWorkspace = async (path: string) => {
  workspaceError.value = await store.setWorkspaceDir(path)
}

const handlePickWorkspace = async () => {
  workspaceError.value = null
  const { path, error } = await store.pickWorkspaceDir()
  if (error) {
    workspaceError.value = error
    return
  }
  if (path) {
    workspaceError.value = await store.setWorkspaceDir(path)
  }
}

const handleResetWorkspace = async () => {
  workspaceError.value = await store.resetWorkspaceDir()
}

const isMobile = ref(typeof window !== 'undefined' && window.innerWidth < 768)
const mobileView = ref<'list' | 'note'>('list')
const quickTaskText = ref('')

const updateIsMobile = () => {
  isMobile.value = window.innerWidth < 768
}

const pushMobileHistory = (stateName: string) => {
  if (!isMobile.value || typeof window === 'undefined') return
  window.history.pushState({ casmurrusView: stateName }, '')
}

const openNote = (id: string) => {
  store.selectNote(id)
  if (isMobile.value) {
    if (mobileView.value !== 'note') {
      pushMobileHistory('note')
    }
    mobileView.value = 'note'
    if (store.editorMode.value === 'split') {
      store.setEditorMode('preview')
    }
  }
}

const goBackToList = () => {
  if (isMobile.value && window.history.state?.casmurrusView === 'note') {
    window.history.back()
    return
  }
  mobileView.value = 'list'
}

const handlePopState = () => {
  if (confirmState.value.open) {
    confirmState.value.open = false
    return
  }
  if (settingsOpen.value) {
    settingsOpen.value = false
    workspaceError.value = null
    return
  }
  if (store.commandPaletteOpen.value) {
    store.commandPaletteOpen.value = false
    return
  }
  if (isMobile.value && mobileView.value === 'note') {
    mobileView.value = 'list'
  }
}

const handleCreateMobileTodo = async () => {
  await store.createTodoList()
  if (mobileView.value !== 'note') {
    pushMobileHistory('note')
  }
  mobileView.value = 'note'
  store.setEditorMode('preview')
}

const submitQuickTask = () => {
  if (!quickTaskText.value.trim()) return
  store.appendTaskToActive(quickTaskText.value)
  quickTaskText.value = ''
}

const applyMobileFormat = (
  kind: 'h2' | 'list' | 'task' | 'bold' | 'italic' | 'code' | 'link'
) => {
  editorRef.value?.applyFormat(kind)
}

const sidebarEl = ref<HTMLElement | null>(null)
const noteListEl = ref<HTMLElement | null>(null)
const editorRef = ref<InstanceType<typeof MarkdownEditor> | null>(null)
const previewRef = ref<InstanceType<typeof MarkdownPreview> | null>(null)

let syncingFrom: 'editor' | 'preview' | null = null
let syncTimer: number | null = null

const clearSyncLock = () => {
  if (syncTimer !== null) window.clearTimeout(syncTimer)
  syncTimer = window.setTimeout(() => {
    syncingFrom = null
    syncTimer = null
  }, 80)
}

const onEditorScroll = (ratio: number) => {
  if (store.editorMode.value !== 'split' || syncingFrom === 'preview') return
  syncingFrom = 'editor'
  previewRef.value?.setScrollRatio(ratio)
  clearSyncLock()
}

const onPreviewScroll = (ratio: number) => {
  if (store.editorMode.value !== 'split' || syncingFrom === 'editor') return
  syncingFrom = 'preview'
  editorRef.value?.setScrollRatio(ratio)
  clearSyncLock()
}

const onToggleTask = (index: number) => {
  const note = store.activeNote.value
  if (!note) return
  const updated = toggleTaskCheckboxAtIndex(note.body, index)
  if (updated !== note.body) {
    store.updateActiveBody(updated)
  }
}

const onJumpToOutline = (item: OutlineItem) => {
  if (store.editorMode.value === 'preview' || store.editorMode.value === 'split') {
    previewRef.value?.scrollToHeading(item.index)
  }
  if (store.editorMode.value === 'edit' || store.editorMode.value === 'split') {
    editorRef.value?.scrollToLine(item.line)
  }
}

const statusColor = (status: NoteStatus) =>
  store.statusOptions.value.find((s) => s.value === status)?.color || '#7A7168'

const notebookOptions = computed<SelectOption[]>(() => [
  { value: '', label: 'Sem notebook', icon: 'folder' },
  ...store.notebooks.value.map((nb) => ({
    value: nb,
    label: nb,
    icon: 'folder' as const,
  })),
])

const statusSelectOptions = computed<SelectOption[]>(() =>
  store.statusOptions.value.map((st) => ({
    value: st.value,
    label: st.label,
    color: st.color,
  }))
)

const sortSelectOptions: SelectOption[] = [
  { value: 'updated', label: 'Mais recentes' },
  { value: 'title', label: 'Título (A–Z)' },
  { value: 'created', label: 'Data de criação' },
]

const noteStats = computed(() => {
  const body = store.activeNote.value?.body || ''
  const chars = body.length
  const cleaned = body
    .replace(/```[\s\S]*?```/g, (block) => block.replace(/```\w*/g, ' '))
    .replace(/[#>*_`~[\]()]/g, ' ')
    .trim()
  const words = cleaned ? cleaned.split(/\s+/).filter(Boolean).length : 0
  const readingMin = Math.max(1, Math.ceil(words / 200))
  return { words, chars, readingMin }
})

const activeTaskStats = computed(() =>
  countTasks(store.activeNote.value?.body || '')
)

const activeTaskPercent = computed(() => {
  const { done, total } = activeTaskStats.value
  return total > 0 ? Math.round((done / total) * 100) : 0
})

const formatTime = (ms: number) => {
  const diff = Date.now() - ms
  const min = Math.floor(diff / 60000)
  if (min < 1) return 'agora'
  if (min < 60) return `${min}m`
  const h = Math.floor(min / 60)
  if (h < 24) return `${h}h`
  const d = Math.floor(h / 24)
  if (d < 7) return `${d}d`
  return new Date(ms).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
  })
}

const submitNewNotebook = async () => {
  const name = newNotebookName.value.trim()
  if (!name) {
    newNotebookOpen.value = false
    return
  }
  await store.createNotebook(name)
  newNotebookName.value = ''
  newNotebookOpen.value = false
}

const submitNewTag = () => {
  if (!newTagText.value.trim()) return
  store.addTagToActive(newTagText.value)
  newTagText.value = ''
}

const focusPane = (pane: 'sidebar' | 'list' | 'editor') => {
  if (pane === 'sidebar') {
    const target = sidebarEl.value?.querySelector<HTMLButtonElement>('.nav-item.active, .nav-item')
    target?.focus()
  } else if (pane === 'list') {
    const target = noteListEl.value?.querySelector<HTMLButtonElement>('.note-card.selected, .note-card')
    target?.focus()
  } else {
    if (store.editorMode.value === 'preview') {
      store.setEditorMode('edit')
    }
    editorRef.value?.focus()
  }
}

const handleNoteListKeydown = (e: KeyboardEvent) => {
  const tag = (e.target as HTMLElement | null)?.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA') return
  if (e.key === 'j' || e.key === 'ArrowDown') {
    e.preventDefault()
    store.selectRelativeNote(1)
    requestAnimationFrame(() => {
      noteListEl.value?.querySelector<HTMLButtonElement>('.note-card.selected')?.focus()
    })
  } else if (e.key === 'k' || e.key === 'ArrowUp') {
    e.preventDefault()
    store.selectRelativeNote(-1)
    requestAnimationFrame(() => {
      noteListEl.value?.querySelector<HTMLButtonElement>('.note-card.selected')?.focus()
    })
  } else if (e.key === 'Enter' || e.key === 'l' || e.key === 'ArrowRight') {
    e.preventDefault()
    focusPane('editor')
  } else if (e.key === 'h' || e.key === 'ArrowLeft') {
    e.preventDefault()
    focusPane('sidebar')
  } else if (e.key === 'Delete' && store.activeNote.value) {
    e.preventDefault()
    requestDeleteNote()
  }
}

const handleSidebarKeydown = (e: KeyboardEvent) => {
  const tag = (e.target as HTMLElement | null)?.tagName
  if (tag === 'INPUT') return
  const buttons = Array.from(
    sidebarEl.value?.querySelectorAll<HTMLButtonElement>('.nav-item') || []
  )
  const idx = buttons.indexOf(document.activeElement as HTMLButtonElement)
  if (e.key === 'j' || e.key === 'ArrowDown') {
    e.preventDefault()
    const next = buttons[(idx + 1) % Math.max(1, buttons.length)]
    next?.focus()
  } else if (e.key === 'k' || e.key === 'ArrowUp') {
    e.preventDefault()
    const prev = buttons[(idx - 1 + Math.max(1, buttons.length)) % Math.max(1, buttons.length)]
    prev?.focus()
  } else if (e.key === 'l' || e.key === 'ArrowRight') {
    e.preventDefault()
    focusPane('list')
  }
}

const handleGlobalKeydown = (e: KeyboardEvent) => {
  if (e.key === 'Escape' && confirmState.value.open) {
    confirmState.value.open = false
    return
  }
  if (e.key === 'Escape' && templateModalOpen.value) {
    templateModalOpen.value = false
    return
  }
  if (e.key === 'Escape' && settingsOpen.value) {
    settingsOpen.value = false
    return
  }
  if (
    e.key === 'Delete' &&
    !e.ctrlKey &&
    !e.metaKey &&
    !e.altKey &&
    !e.shiftKey &&
    !confirmState.value.open &&
    !settingsOpen.value &&
    !templateModalOpen.value &&
    !store.commandPaletteOpen.value &&
    store.activeNote.value
  ) {
    const target = e.target as HTMLElement | null
    const isEditable =
      !target ||
      target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.tagName === 'SELECT' ||
      target.isContentEditable ||
      Boolean(target.closest('.cm-editor'))
    if (!isEditable) {
      e.preventDefault()
      requestDeleteNote()
      return
    }
  }
  if (e.altKey && !e.ctrlKey && !e.metaKey) {
    const key = e.key.toLowerCase()
    if (key === 'j' || e.key === 'ArrowDown') {
      e.preventDefault()
      store.selectRelativeNote(1)
      return
    } else if (key === 'k' || e.key === 'ArrowUp') {
      e.preventDefault()
      store.selectRelativeNote(-1)
      return
    }
  }
  const mod = e.ctrlKey || e.metaKey
  if (!mod) return
  if (e.key.toLowerCase() === 'f' && e.shiftKey) {
    e.preventDefault()
    store.toggleFocusMode()
  } else if (e.key.toLowerCase() === 'f' && !e.shiftKey) {
    if (store.activeNote.value) {
      e.preventDefault()
      if (store.editorMode.value === 'preview') {
        store.setEditorMode('split')
      }
      requestAnimationFrame(() => {
        editorRef.value?.openSearch()
      })
    }
  } else if (e.key === '\\') {
    e.preventDefault()
    if (!store.focusMode.value) {
      store.toggleSidebar()
    }
  } else if (e.key.toLowerCase() === 'k') {
    e.preventDefault()
    settingsOpen.value = false
    store.commandPaletteOpen.value = !store.commandPaletteOpen.value
  } else if (e.key === ',') {
    e.preventDefault()
    store.commandPaletteOpen.value = false
    settingsOpen.value = !settingsOpen.value
  } else if (e.key.toLowerCase() === 'n') {
    e.preventDefault()
    void store.createNote()
  } else if (e.key.toLowerCase() === 'e') {
    e.preventDefault()
    store.cycleEditorMode()
  } else if (e.key === '1') {
    e.preventDefault()
    focusPane('sidebar')
  } else if (e.key === '2') {
    e.preventDefault()
    focusPane('list')
  } else if (e.key === '3') {
    e.preventDefault()
    focusPane('editor')
  } else if (e.key === '+' || e.key === '=') {
    e.preventDefault()
    store.zoomIn()
  } else if (e.key === '-') {
    e.preventDefault()
    store.zoomOut()
  } else if (e.key === '0') {
    e.preventDefault()
    store.resetZoom()
  }
}

onMounted(() => {
  void store.load()
  updateIsMobile()
  window.addEventListener('resize', updateIsMobile)
  window.addEventListener('popstate', handlePopState)
  window.addEventListener('keydown', handleGlobalKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', updateIsMobile)
  window.removeEventListener('popstate', handlePopState)
  window.removeEventListener('keydown', handleGlobalKeydown)
})
</script>

<template>
  <div
    class="app-shell"
    :class="{
      'focus-mode': !isMobile && store.focusMode.value,
      'sidebar-collapsed':
        !isMobile && !store.sidebarOpen.value && !store.focusMode.value,
      'is-mobile': isMobile,
      'mobile-view-note': isMobile && mobileView === 'note',
      'mobile-view-list': isMobile && mobileView === 'list',
    }"
  >
    <!-- Sidebar -->
    <aside
      v-show="!store.focusMode.value && store.sidebarOpen.value"
      ref="sidebarEl"
      class="sidebar"
      @keydown="handleSidebarKeydown"
    >
      <div class="brand">
        <div class="brand-mark">
          <CasmurrusLogo class="brand-logo-svg" />
        </div>
        <span class="brand-name">Casmurrus</span>
        <button
          class="icon-btn brand-collapse-btn"
          title="Recolher menu lateral (Ctrl+\)"
          @click="store.toggleSidebar"
        >
          <PanelLeftClose :size="15" />
        </button>
      </div>

      <nav class="sidebar-scroll">
        <button
          class="nav-item"
          :class="{ active: store.filter.value.kind === 'all' }"
          @click="store.filter.value = { kind: 'all' }"
        >
          <BookOpen :size="15" />
          <span class="nav-label">Todas as notas</span>
          <span class="nav-count">{{ store.notes.value.length }}</span>
        </button>

        <div v-if="store.useStatuses.value" class="nav-section">
          <div class="nav-section-title">Status</div>
          <button
            v-for="st in store.statusOptions.value.filter((s) => s.value !== 'none')"
            :key="st.value"
            class="nav-item"
            :class="{
              active:
                store.filter.value.kind === 'status' &&
                store.filter.value.status === st.value,
            }"
            @click="store.filter.value = { kind: 'status', status: st.value }"
          >
            <span
              class="status-dot"
              :style="{ backgroundColor: st.color }"
            ></span>
            <span class="nav-label">{{ st.label }}</span>
            <span class="nav-count">{{
              store.statusCounts.value[st.value] || 0
            }}</span>
          </button>
        </div>

        <div class="nav-section">
          <div class="nav-section-title">
            <span>Notebooks</span>
            <button
              class="icon-btn-xs"
              title="Novo notebook"
              @click="newNotebookOpen = !newNotebookOpen"
            >
              <FolderPlus :size="13" />
            </button>
          </div>

          <form
            v-if="newNotebookOpen"
            class="inline-form"
            @submit.prevent="submitNewNotebook"
          >
            <input
              v-model="newNotebookName"
              type="text"
              class="inline-input"
              placeholder="Nome do notebook..."
              autofocus
              @keydown.esc="newNotebookOpen = false"
            />
          </form>

          <NotebookTree
            :nodes="store.notebookTree.value"
            :active-notebook="
              store.filter.value.kind === 'notebook'
                ? store.filter.value.name
                : null
            "
            :expanded-map="expandedNotebooks"
            @select="(name) => (store.filter.value = { kind: 'notebook', name })"
            @toggle-expand="toggleNotebookExpand"
            @create-sub="handleCreateSubNotebook"
            @rename="handleRenameNotebook"
            @request-delete="requestDeleteNotebook"
          />
        </div>

        <div v-if="store.allTags.value.length > 0" class="nav-section">
          <div class="nav-section-title">Tags</div>
          <button
            v-for="item in store.allTags.value"
            :key="item.tag"
            class="nav-item"
            :class="{
              active:
                store.filter.value.kind === 'tag' &&
                store.filter.value.tag === item.tag,
            }"
            @click="store.filter.value = { kind: 'tag', tag: item.tag }"
          >
            <Hash :size="14" />
            <span class="nav-label">{{ item.tag }}</span>
            <span class="nav-count">{{ item.count }}</span>
          </button>
        </div>
      </nav>

      <div class="sidebar-footer">
        <button
          class="footer-btn"
          title="Busca rápida (Ctrl+K)"
          @click="store.commandPaletteOpen.value = true"
        >
          <Search :size="14" />
          <span>Buscar</span>
          <kbd class="kbd-sm">Ctrl+K</kbd>
        </button>
        <button
          class="icon-btn"
          title="Configurações (Ctrl+,)"
          @click="settingsOpen = true"
        >
          <Settings :size="16" />
        </button>
      </div>
    </aside>

    <!-- Collapsed Sidebar Icon Rail -->
    <aside
      v-show="!store.focusMode.value && !store.sidebarOpen.value"
      class="sidebar-rail"
      aria-label="Barra lateral recolhida"
    >
      <button
        class="rail-btn"
        title="Expandir menu lateral (Ctrl+\)"
        @click="store.toggleSidebar"
      >
        <PanelLeftOpen :size="16" />
      </button>

      <div class="rail-sep"></div>

      <button
        class="rail-btn"
        :class="{ active: store.filter.value.kind === 'all' }"
        title="Todas as notas"
        @click="store.filter.value = { kind: 'all' }"
      >
        <BookOpen :size="16" />
      </button>

      <button
        v-if="store.useStatuses.value"
        class="rail-btn"
        :class="{ active: store.filter.value.kind === 'status' }"
        title="Filtrar por status"
        @click="store.toggleSidebar"
      >
        <span
          class="status-dot"
          :style="{
            backgroundColor:
              store.filter.value.kind === 'status'
                ? statusColor(store.filter.value.status)
                : '#5A7F54',
          }"
        ></span>
      </button>

      <button
        class="rail-btn"
        :class="{ active: store.filter.value.kind === 'notebook' }"
        title="Notebooks"
        @click="store.toggleSidebar"
      >
        <Folder :size="16" />
      </button>

      <button
        class="rail-btn"
        :class="{ active: store.filter.value.kind === 'tag' }"
        title="Tags"
        @click="store.toggleSidebar"
      >
        <Hash :size="16" />
      </button>

      <div class="rail-spacer"></div>

      <button
        class="rail-btn"
        title="Busca rápida (Ctrl+K)"
        @click="store.commandPaletteOpen.value = true"
      >
        <Search :size="16" />
      </button>
      <button
        class="rail-btn"
        title="Configurações (Ctrl+,)"
        @click="settingsOpen = true"
      >
        <Settings :size="16" />
      </button>
    </aside>

    <!-- Note List Pane -->
    <section v-show="!store.focusMode.value" class="note-list-pane">
      <header class="list-header">
        <div v-if="isMobile" class="mobile-brand-row">
          <div class="mobile-brand">
            <span class="brand-mark">
              <CasmurrusLogo class="brand-logo-svg" />
            </span>
            <span class="brand-name">Casmurrus</span>
          </div>
          <div class="mobile-brand-actions">
            <button
              class="btn-todo-sm"
              title="Nova lista de tarefas"
              @click="handleCreateMobileTodo"
            >
              <CheckSquare :size="14" />
              <span>Lista</span>
            </button>
            <button
              class="icon-btn"
              title="Configurações"
              @click="settingsOpen = true"
            >
              <Settings :size="16" />
            </button>
          </div>
        </div>
        <div class="list-title-row">
          <h2>{{ store.filterHeading.value }}</h2>
          <div class="list-title-actions">
            <button
              class="icon-btn"
              title="Novo a partir de template"
              @click="templateModalOpen = true"
            >
              <LayoutTemplate :size="15" />
            </button>
            <button
              class="btn-primary-sm"
              title="Nova nota (Ctrl+N)"
              @click="store.createNote().then(() => { if (isMobile) mobileView = 'note' })"
            >
              <Plus :size="15" />
            </button>
          </div>
        </div>
        <div v-if="isMobile" class="mobile-chips">
          <button
            class="mobile-chip"
            :class="{ active: store.filter.value.kind === 'all' }"
            @click="store.filter.value = { kind: 'all' }"
          >
            Todas
          </button>
          <button
            v-for="st in store.useStatuses.value
              ? store.statusOptions.value.filter((s) => s.value !== 'none')
              : []"
            :key="st.value"
            class="mobile-chip"
            :class="{
              active:
                store.filter.value.kind === 'status' &&
                store.filter.value.status === st.value,
            }"
            @click="store.filter.value = { kind: 'status', status: st.value }"
          >
            <span class="status-dot" :style="{ backgroundColor: st.color }"></span>
            {{ st.label }}
          </button>
          <button
            v-for="nb in store.notebooks.value"
            :key="nb"
            class="mobile-chip"
            :class="{
              active:
                store.filter.value.kind === 'notebook' &&
                store.filter.value.name === nb,
            }"
            @click="store.filter.value = { kind: 'notebook', name: nb }"
          >
            {{ nb }}
          </button>
        </div>
        <div class="search-box">
          <Search :size="14" class="search-icon" />
          <input
            v-model="store.listSearch.value"
            type="text"
            placeholder="Filtrar notas..."
          />
          <button
            v-if="store.listSearch.value"
            class="search-clear"
            @click="store.listSearch.value = ''"
          >
            <X :size="12" />
          </button>
        </div>
        <div class="list-sort-row">
          <span class="list-sort-count">
            {{ store.filteredNotes.value.length }}
            {{ store.filteredNotes.value.length === 1 ? 'nota' : 'notas' }}
          </span>
          <ThemeSelect
            :model-value="store.sortMode.value"
            :options="sortSelectOptions"
            title="Ordenar notas"
            @update:model-value="(val) => store.setSortMode(val as SortMode)"
          />
        </div>
      </header>

      <div ref="noteListEl" class="note-list" @keydown="handleNoteListKeydown">
        <div v-if="store.loading.value" class="list-empty">
          Carregando notas...
        </div>
        <div
          v-else-if="store.filteredNotes.value.length === 0"
          class="list-empty"
        >
          Nenhuma nota por aqui.
        </div>

        <button
          v-for="note in store.filteredNotes.value"
          :key="note.id"
          class="note-card"
          :class="{ selected: note.id === store.selectedId.value }"
          @click="openNote(note.id)"
        >
          <div class="note-card-top">
            <span
              v-if="store.useStatuses.value"
              class="status-dot"
              :style="{ backgroundColor: statusColor(note.meta.status) }"
            ></span>
            <Pin
              v-if="note.meta.pinned"
              :size="11"
              class="note-pin-icon"
              title="Nota fixada"
            />
            <span class="note-card-title">{{
              note.meta.title || note.slug
            }}</span>
            <span class="note-card-time">{{
              formatTime(note.modifiedMs)
            }}</span>
          </div>
          <p class="note-card-snippet">
            {{ noteSnippet(note.body) || 'Nota vazia...' }}
          </p>
          <div
            v-if="
              note.notebook ||
              note.meta.tags.length > 0 ||
              countTasks(note.body).total > 0
            "
            class="note-card-meta"
          >
            <span
              v-if="countTasks(note.body).total > 0"
              class="meta-tasks"
              :class="{
                done:
                  countTasks(note.body).done === countTasks(note.body).total,
              }"
            >
              <CheckSquare :size="11" />
              {{ countTasks(note.body).done }}/{{ countTasks(note.body).total }}
            </span>
            <span v-if="note.notebook" class="meta-nb">{{
              note.notebook
            }}</span>
            <span
              v-for="tag in note.meta.tags.slice(0, 3)"
              :key="tag"
              class="meta-tag"
            >
              #{{ tag }}
            </span>
          </div>
        </button>
      </div>
    </section>

    <!-- Editor / Preview Pane -->
    <main class="editor-pane">
      <template v-if="store.activeNote.value">
        <header class="editor-topbar">
          <button
            v-if="isMobile"
            class="icon-btn mobile-back-btn"
            title="Voltar para notas"
            @click="goBackToList"
          >
            <ArrowLeft :size="18" />
          </button>
          <div class="editor-title-group">
            <input
              :value="store.activeNote.value.meta.title"
              class="editor-title-input"
              placeholder="Título da nota"
              @input="
                store.updateActiveTitle(
                  ($event.target as HTMLInputElement).value
                )
              "
            />
          </div>

          <div class="editor-actions">
            <button
              v-if="store.vimMode.value && !isMobile"
              class="vim-badge"
              title="Modo Vim ativo (clique para desativar)"
              @click="store.toggleVimMode"
            >
              VIM
            </button>

            <span class="save-pill" :class="store.saveState.value">
              {{
                store.saveState.value === 'saving'
                  ? 'Salvando...'
                  : store.saveState.value === 'error'
                    ? 'Erro ao salvar'
                    : 'Salvo'
              }}
            </span>

            <div class="mode-toggle" role="group" aria-label="Modo de edição">
              <button
                :class="{ active: store.editorMode.value === 'edit' }"
                title="Apenas Editor"
                @click="store.setEditorMode('edit')"
              >
                <PenLine :size="14" />
              </button>
              <button
                v-if="!isMobile"
                :class="{ active: store.editorMode.value === 'split' }"
                title="Dividido (Editor + Preview)"
                @click="store.setEditorMode('split')"
              >
                <Columns2 :size="14" />
              </button>
              <button
                :class="{ active: store.editorMode.value === 'preview' }"
                title="Apenas Preview"
                @click="store.setEditorMode('preview')"
              >
                <Eye :size="14" />
              </button>
            </div>

            <OutlinePopover
              v-if="!isMobile"
              :content="store.activeNote.value.body"
              @jump="onJumpToOutline"
            />

            <button
              v-if="!isMobile"
              class="icon-btn"
              :class="{ active: store.activeNote.value.meta.pinned }"
              :title="
                store.activeNote.value.meta.pinned
                  ? 'Desafixar nota'
                  : 'Fixar nota no topo'
              "
              @click="store.togglePinActive"
            >
              <Pin :size="15" />
            </button>

            <button
              v-if="!isMobile"
              class="icon-btn"
              :class="{ active: store.focusMode.value }"
              :title="
                store.focusMode.value
                  ? 'Sair do Modo Foco (Ctrl+Shift+F)'
                  : 'Modo Foco (Ctrl+Shift+F)'
              "
              @click="store.toggleFocusMode"
            >
              <Minimize2 v-if="store.focusMode.value" :size="15" />
              <Maximize2 v-else :size="15" />
            </button>

            <button
              class="icon-btn danger"
              title="Excluir nota"
              @click="requestDeleteNote"
            >
              <Trash2 :size="15" />
            </button>
          </div>
        </header>

        <div v-show="!store.focusMode.value" class="metadata-bar">
          <ThemeSelect
            :model-value="store.activeNote.value.notebook"
            :options="notebookOptions"
            title="Notebook"
            @update:model-value="(val) => store.moveActiveToNotebook(val)"
          />

          <ThemeSelect
            v-if="store.useStatuses.value"
            :model-value="store.activeNote.value.meta.status"
            :options="statusSelectOptions"
            title="Status"
            @update:model-value="
              (val) => store.updateActiveStatus(val as NoteStatus)
            "
          />

          <div class="tags-editor">
            <span
              v-for="tag in store.activeNote.value.meta.tags"
              :key="tag"
              class="tag-chip"
            >
              #{{ tag }}
              <button
                class="tag-remove"
                title="Remover tag"
                @click="store.removeTagFromActive(tag)"
              >
                <X :size="10" />
              </button>
            </span>
            <form class="tag-form" @submit.prevent="submitNewTag">
              <input
                v-model="newTagText"
                type="text"
                placeholder="+ tag"
                class="tag-input"
              />
            </form>
          </div>
        </div>

        <div
          v-if="
            activeTaskStats.total > 0 && store.editorMode.value === 'preview'
          "
          class="task-progress-bar"
        >
          <div class="task-progress-track">
            <div
              class="task-progress-fill"
              :style="{ width: `${activeTaskPercent}%` }"
            ></div>
          </div>
          <span class="task-progress-text">
            {{ activeTaskStats.done }}/{{ activeTaskStats.total }}
          </span>
          <button
            v-if="activeTaskStats.done > 0"
            type="button"
            class="task-clear-btn"
            @click="store.clearCompletedTasksInActive"
          >
            Limpar feitas
          </button>
        </div>

        <div class="workspace-split" :class="`mode-${store.editorMode.value}`">
          <div
            v-show="
              store.editorMode.value === 'edit' ||
              store.editorMode.value === 'split'
            "
            class="split-editor"
          >
            <MarkdownEditor
              ref="editorRef"
              :model-value="store.activeNote.value.body"
              :note-id="store.activeNote.value.id"
              :theme="store.theme.value"
              :font-family="store.fontFamily.value"
              :custom-font="store.customFont.value"
              :font-size="store.fontSize.value"
              :vim-mode="store.vimMode.value"
              :note-links="noteLinks"
              @update:model-value="store.updateActiveBody"
              @scroll-sync="onEditorScroll"
            />
          </div>

          <MarkdownPreview
            v-show="
              store.editorMode.value === 'preview' ||
              store.editorMode.value === 'split'
            "
            ref="previewRef"
            :content="store.activeNote.value.body"
            :theme="store.theme.value"
            @scroll-sync="onPreviewScroll"
            @toggle-task="onToggleTask"
            @open-wikilink="store.openWikilink"
          />
        </div>

        <form
          v-if="isMobile && store.editorMode.value === 'preview'"
          class="mobile-quick-task"
          @submit.prevent="submitQuickTask"
        >
          <CheckSquare :size="16" class="quick-task-icon" />
          <input
            v-model="quickTaskText"
            type="text"
            placeholder="Adicionar tarefa..."
            class="quick-task-input"
          />
          <button
            type="submit"
            class="btn-primary-sm"
            :disabled="!quickTaskText.trim()"
            title="Adicionar tarefa"
          >
            <Plus :size="16" />
          </button>
        </form>

        <div
          v-if="isMobile && store.editorMode.value === 'edit'"
          class="mobile-format-bar"
          role="toolbar"
          aria-label="Formatação Markdown"
        >
          <button type="button" class="fmt-btn" title="Título H2" @mousedown.prevent @click="applyMobileFormat('h2')">
            <Heading2 :size="16" />
          </button>
          <button type="button" class="fmt-btn" title="Negrito" @mousedown.prevent @click="applyMobileFormat('bold')">
            <Bold :size="16" />
          </button>
          <button type="button" class="fmt-btn" title="Itálico" @mousedown.prevent @click="applyMobileFormat('italic')">
            <Italic :size="16" />
          </button>
          <button type="button" class="fmt-btn" title="Lista" @mousedown.prevent @click="applyMobileFormat('list')">
            <List :size="16" />
          </button>
          <button type="button" class="fmt-btn" title="Tarefa" @mousedown.prevent @click="applyMobileFormat('task')">
            <CheckSquare :size="16" />
          </button>
          <button type="button" class="fmt-btn" title="Código inline" @mousedown.prevent @click="applyMobileFormat('code')">
            <Code :size="16" />
          </button>
          <button type="button" class="fmt-btn" title="Link" @mousedown.prevent @click="applyMobileFormat('link')">
            <Link2 :size="16" />
          </button>
        </div>

        <footer v-if="!isMobile" class="editor-statusbar">
          <span>{{ noteStats.words }} {{ noteStats.words === 1 ? 'palavra' : 'palavras' }}</span>
          <span class="status-sep">·</span>
          <span>{{ noteStats.chars }} {{ noteStats.chars === 1 ? 'caractere' : 'caracteres' }}</span>
          <span class="status-sep">·</span>
          <span>~{{ noteStats.readingMin }} min de leitura</span>
        </footer>
      </template>

      <div v-else class="empty-stage">
        <CasmurrusLogo class="empty-logo" />
        <h3>Nenhuma nota selecionada</h3>
        <p>Crie uma nova nota com <code>Ctrl+N</code> ou busque com <code>Ctrl+K</code>.</p>
        <button class="btn-primary" @click="store.createNote()">
          <Plus :size="16" />
          Nova nota
        </button>
      </div>
    </main>

    <CommandPalette
      :open="store.commandPaletteOpen.value"
      :notes="store.notes.value"
      :vim-mode="store.vimMode.value"
      :focus-mode="store.focusMode.value"
      :sidebar-open="store.sidebarOpen.value"
      @close="store.commandPaletteOpen.value = false"
      @select="store.selectNote"
      @create="store.createNote"
      @open-templates="templateModalOpen = true"
      @set-theme="store.setTheme"
      @cycle-mode="store.cycleEditorMode"
      @toggle-vim="store.toggleVimMode"
      @toggle-focus="store.toggleFocusMode"
      @toggle-sidebar="store.toggleSidebar"
    />

    <SettingsModal
      :open="settingsOpen"
      :theme="store.theme.value"
      :font-family="store.fontFamily.value"
      :custom-font="store.customFont.value"
      :system-fonts="store.systemFonts.value"
      :font-size="store.fontSize.value"
      :zoom="store.zoom.value"
      :editor-mode="store.editorMode.value"
      :vim-mode="store.vimMode.value"
      :use-statuses="store.useStatuses.value"
      :status-options="store.statusOptions.value"
      :workspace-root="store.workspaceRoot.value"
      :workspace-error="workspaceError"
      @close="settingsOpen = false; workspaceError = null"
      @set-theme="store.setTheme"
      @set-font="store.setFontFamily"
      @set-custom-font="store.setCustomFont"
      @set-font-size="store.setFontSize"
      @set-zoom="store.setZoom"
      @set-mode="store.setEditorMode"
      @set-vim="store.setVimMode"
      @set-use-statuses="store.setUseStatuses"
      @add-status="store.addStatusOption"
      @update-status="store.updateStatusOption"
      @remove-status="store.removeStatusOption"
      @reset-statuses="store.resetStatusOptions"
      @set-workspace="handleSetWorkspace"
      @pick-workspace="handlePickWorkspace"
      @reset-workspace="handleResetWorkspace"
    />

    <TemplateModal
      :open="templateModalOpen"
      :templates="templates"
      @close="templateModalOpen = false"
      @select="createFromTemplate"
      @save="saveTemplate"
      @remove="removeTemplate"
      @reset="resetTemplates"
    />

    <ConfirmModal
      :open="confirmState.open"
      :title="confirmState.title"
      :message="confirmState.message"
      :confirm-label="confirmState.confirmLabel"
      danger
      @confirm="executeConfirm"
      @cancel="confirmState.open = false"
    />
  </div>
</template>
