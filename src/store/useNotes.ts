import { computed, ref } from 'vue'
import type {
  ActiveFilter,
  EditorMode,
  Note,
  NoteStatus,
  ThemeMode,
} from '../types'
import { hydrateNote, serializeNote, slugify } from '../lib/frontmatter'
import {
  apiCreateNotebook,
  apiDeleteNote,
  apiLoadWorkspace,
  apiMoveNote,
  apiSaveNote,
} from '../lib/storage'

const THEME_KEY = 'casmurrus.theme'
const MODE_KEY = 'casmurrus.editorMode'
const VIM_KEY = 'casmurrus.vimMode'
const SIDEBAR_KEY = 'casmurrus.sidebarOpen'

export const THEME_OPTIONS: {
  value: ThemeMode
  label: string
  swatch: string
  isDark: boolean
}[] = [
  { value: 'dark', label: 'Escuro', swatch: '#d9a962', isDark: true },
  { value: 'light', label: 'Claro', swatch: '#b47a22', isDark: false },
  { value: 'nord', label: 'Nord', swatch: '#88c0d0', isDark: true },
  { value: 'tokyo-night', label: 'Tokyo Night', swatch: '#7aa2f7', isDark: true },
  { value: 'pergaminho', label: 'Papel Antigo', swatch: '#8c3b2b', isDark: false },
]

export const STATUS_OPTIONS: { value: NoteStatus; label: string; color: string }[] = [
  { value: 'none', label: 'Sem status', color: '#6c7280' },
  { value: 'active', label: 'Ativa', color: '#4ade80' },
  { value: 'onHold', label: 'Em espera', color: '#f5b041' },
  { value: 'completed', label: 'Concluída', color: '#60a5fa' },
  { value: 'dropped', label: 'Descartada', color: '#f87171' },
]

export function useNotes() {
  const workspaceRoot = ref('')
  const notebooks = ref<string[]>([])
  const notes = ref<Note[]>([])
  const selectedId = ref<string | null>(null)
  const filter = ref<ActiveFilter>({ kind: 'all' })
  const listSearch = ref('')
  const loading = ref(true)
  const saveState = ref<'saved' | 'saving' | 'error'>('saved')
  const errorMsg = ref<string | null>(null)
  const commandPaletteOpen = ref(false)

  const storedTheme = localStorage.getItem(THEME_KEY) as ThemeMode | null
  const initialTheme: ThemeMode = THEME_OPTIONS.some((t) => t.value === storedTheme)
    ? (storedTheme as ThemeMode)
    : 'dark'
  const theme = ref<ThemeMode>(initialTheme)

  const initialMode =
    (localStorage.getItem(MODE_KEY) as EditorMode | null) || 'split'
  const editorMode = ref<EditorMode>(initialMode)

  const vimMode = ref<boolean>(localStorage.getItem(VIM_KEY) === 'true')
  const focusMode = ref(false)
  const sidebarOpen = ref<boolean>(localStorage.getItem(SIDEBAR_KEY) !== 'false')

  let saveTimer: number | null = null

  const toggleFocusMode = () => {
    focusMode.value = !focusMode.value
  }

  const toggleSidebar = () => {
    sidebarOpen.value = !sidebarOpen.value
    localStorage.setItem(SIDEBAR_KEY, String(sidebarOpen.value))
  }

  const setVimMode = (enabled: boolean) => {
    vimMode.value = enabled
    localStorage.setItem(VIM_KEY, String(enabled))
  }

  const toggleVimMode = () => {
    setVimMode(!vimMode.value)
  }

  const setTheme = (t: ThemeMode) => {
    theme.value = t
    document.documentElement.dataset.theme = t
    localStorage.setItem(THEME_KEY, t)
  }

  const toggleTheme = () => {
    const idx = THEME_OPTIONS.findIndex((t) => t.value === theme.value)
    const next = THEME_OPTIONS[(idx + 1) % THEME_OPTIONS.length]
    setTheme(next.value)
  }

  const setEditorMode = (mode: EditorMode) => {
    editorMode.value = mode
    localStorage.setItem(MODE_KEY, mode)
  }

  const cycleEditorMode = () => {
    const order: EditorMode[] = ['edit', 'split', 'preview']
    const next = order[(order.indexOf(editorMode.value) + 1) % order.length]
    setEditorMode(next)
  }

  const activeNote = computed<Note | null>(() => {
    if (!selectedId.value) return null
    return notes.value.find((n) => n.id === selectedId.value) || null
  })

  const allTags = computed<{ tag: string; count: number }[]>(() => {
    const counts = new Map<string, number>()
    for (const n of notes.value) {
      for (const t of n.meta.tags) {
        counts.set(t, (counts.get(t) || 0) + 1)
      }
    }
    return Array.from(counts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => a.tag.localeCompare(b.tag))
  })

  const statusCounts = computed<Record<NoteStatus, number>>(() => {
    const map: Record<NoteStatus, number> = {
      none: 0,
      active: 0,
      onHold: 0,
      completed: 0,
      dropped: 0,
    }
    for (const n of notes.value) {
      map[n.meta.status] = (map[n.meta.status] || 0) + 1
    }
    return map
  })

  const notebookCounts = computed<Record<string, number>>(() => {
    const map: Record<string, number> = {}
    for (const nb of notebooks.value) map[nb] = 0
    for (const n of notes.value) {
      if (n.notebook) {
        map[n.notebook] = (map[n.notebook] || 0) + 1
      }
    }
    return map
  })

  const filteredNotes = computed<Note[]>(() => {
    const q = listSearch.value.trim().toLowerCase()
    return notes.value
      .filter((n) => {
        if (filter.value.kind === 'notebook') {
          if (n.notebook !== filter.value.name) return false
        } else if (filter.value.kind === 'status') {
          if (n.meta.status !== filter.value.status) return false
        } else if (filter.value.kind === 'tag') {
          if (!n.meta.tags.includes(filter.value.tag)) return false
        }
        if (!q) return true
        return (
          n.meta.title.toLowerCase().includes(q) ||
          n.body.toLowerCase().includes(q) ||
          n.meta.tags.some((t) => t.toLowerCase().includes(q)) ||
          n.notebook.toLowerCase().includes(q)
        )
      })
      .sort((a, b) => b.modifiedMs - a.modifiedMs)
  })

  const filterHeading = computed(() => {
    const f = filter.value
    switch (f.kind) {
      case 'all':
        return 'Todas as notas'
      case 'notebook':
        return f.name
      case 'status':
        return (
          STATUS_OPTIONS.find((s) => s.value === f.status)?.label || 'Status'
        )
      case 'tag':
        return `#${f.tag}`
    }
  })

  const load = async () => {
    loading.value = true
    errorMsg.value = null
    setTheme(theme.value)
    try {
      const snap = await apiLoadWorkspace()
      workspaceRoot.value = snap.root
      notebooks.value = snap.notebooks
      notes.value = snap.notes.map(hydrateNote)
      if (!selectedId.value && notes.value.length > 0) {
        selectedId.value = notes.value[0].id
      }
    } catch (e) {
      errorMsg.value = e instanceof Error ? e.message : String(e)
    } finally {
      loading.value = false
    }
  }

  const persistNote = async (note: Note) => {
    saveState.value = 'saving'
    try {
      const nowIso = new Date().toISOString()
      note.meta.updatedAt = nowIso
      const raw = serializeNote(note.meta, note.body)
      note.raw = raw
      const modMs = await apiSaveNote(note.id, raw)
      note.modifiedMs = modMs
      saveState.value = 'saved'
    } catch (e) {
      saveState.value = 'error'
      errorMsg.value = e instanceof Error ? e.message : String(e)
    }
  }

  const scheduleSave = (note: Note) => {
    saveState.value = 'saving'
    if (saveTimer !== null) {
      window.clearTimeout(saveTimer)
    }
    saveTimer = window.setTimeout(() => {
      void persistNote(note)
      saveTimer = null
    }, 350)
  }

  const updateActiveBody = (body: string) => {
    const note = activeNote.value
    if (!note) return
    note.body = body
    note.modifiedMs = Date.now()
    scheduleSave(note)
  }

  const updateActiveTitle = (title: string) => {
    const note = activeNote.value
    if (!note) return
    note.meta.title = title
    note.modifiedMs = Date.now()
    scheduleSave(note)
  }

  const updateActiveStatus = (status: NoteStatus) => {
    const note = activeNote.value
    if (!note) return
    note.meta.status = status
    note.modifiedMs = Date.now()
    void persistNote(note)
  }

  const addTagToActive = (tag: string) => {
    const note = activeNote.value
    if (!note) return
    const cleaned = tag.trim().replace(/^#/, '').toLowerCase()
    if (!cleaned || note.meta.tags.includes(cleaned)) return
    note.meta.tags.push(cleaned)
    note.modifiedMs = Date.now()
    void persistNote(note)
  }

  const removeTagFromActive = (tag: string) => {
    const note = activeNote.value
    if (!note) return
    note.meta.tags = note.meta.tags.filter((t) => t !== tag)
    note.modifiedMs = Date.now()
    void persistNote(note)
  }

  const moveActiveToNotebook = async (newNotebook: string) => {
    const note = activeNote.value
    if (!note || note.notebook === newNotebook) return
    try {
      const moved = await apiMoveNote(note.id, newNotebook)
      const hydrated = hydrateNote(moved)
      const idx = notes.value.findIndex((n) => n.id === note.id)
      if (idx !== -1) notes.value[idx] = hydrated
      selectedId.value = hydrated.id
    } catch (e) {
      errorMsg.value = e instanceof Error ? e.message : String(e)
    }
  }

  const appendTaskToActive = (text: string) => {
    const note = activeNote.value
    const trimmed = text.trim()
    if (!note || !trimmed) return
    const needsNewline = note.body.length > 0 && !note.body.endsWith('\n')
    note.body = `${note.body}${needsNewline ? '\n' : ''}- [ ] ${trimmed}\n`
    note.modifiedMs = Date.now()
    void persistNote(note)
  }

  const createTodoList = async () => {
    const notebook =
      filter.value.kind === 'notebook' ? filter.value.name : ''
    const title = 'Lista de tarefas'
    let slug = `${slugify(title)}-${Date.now().toString(36).slice(-4)}`
    let id = notebook ? `${notebook}/${slug}.md` : `${slug}.md`
    while (notes.value.some((n) => n.id === id)) {
      slug = `${slugify(title)}-${Math.random().toString(36).slice(2, 6)}`
      id = notebook ? `${notebook}/${slug}.md` : `${slug}.md`
    }

    const nowIso = new Date().toISOString()
    const meta = {
      title,
      status: 'active' as NoteStatus,
      tags: ['tarefas'],
      createdAt: nowIso,
      updatedAt: nowIso,
    }
    const body = `# Lista de tarefas\n\n`
    const raw = serializeNote(meta, body)

    const modMs = await apiSaveNote(id, raw)
    const note: Note = {
      id,
      notebook,
      slug,
      meta,
      body,
      raw,
      modifiedMs: modMs,
    }
    notes.value.unshift(note)
    selectedId.value = note.id
  }

  const createNote = async () => {
    const notebook =
      filter.value.kind === 'notebook' ? filter.value.name : ''
    const status: NoteStatus =
      filter.value.kind === 'status' ? filter.value.status : 'active'
    const tags = filter.value.kind === 'tag' ? [filter.value.tag] : []

    const title = 'Nova nota'
    let slug = `${slugify(title)}-${Date.now().toString(36).slice(-4)}`
    let id = notebook ? `${notebook}/${slug}.md` : `${slug}.md`
    while (notes.value.some((n) => n.id === id)) {
      slug = `${slugify(title)}-${Math.random().toString(36).slice(2, 6)}`
      id = notebook ? `${notebook}/${slug}.md` : `${slug}.md`
    }

    const nowIso = new Date().toISOString()
    const meta = {
      title,
      status,
      tags,
      createdAt: nowIso,
      updatedAt: nowIso,
    }
    const body = `# Nova nota\n\nComece a escrever em Markdown...\n`
    const raw = serializeNote(meta, body)

    const modMs = await apiSaveNote(id, raw)
    const note: Note = {
      id,
      notebook,
      slug,
      meta,
      body,
      raw,
      modifiedMs: modMs,
    }
    notes.value.unshift(note)
    selectedId.value = note.id
    if (editorMode.value === 'preview') {
      setEditorMode('split')
    }
  }

  const deleteActiveNote = async () => {
    const note = activeNote.value
    if (!note) return
    const deletingId = note.id
    await apiDeleteNote(deletingId)
    notes.value = notes.value.filter((n) => n.id !== deletingId)
    const nextList = filteredNotes.value
    selectedId.value = nextList[0]?.id ?? notes.value[0]?.id ?? null
  }

  const createNotebook = async (name: string) => {
    const trimmed = name.trim()
    if (!trimmed) return
    const created = await apiCreateNotebook(trimmed)
    if (!notebooks.value.includes(created)) {
      notebooks.value.push(created)
      notebooks.value.sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()))
    }
    filter.value = { kind: 'notebook', name: created }
  }

  const selectNote = (id: string) => {
    selectedId.value = id
  }

  const selectRelativeNote = (delta: number) => {
    const list = filteredNotes.value
    if (list.length === 0) return
    const currentIdx = list.findIndex((n) => n.id === selectedId.value)
    if (currentIdx === -1) {
      selectedId.value = list[0].id
      return
    }
    const nextIdx = (currentIdx + delta + list.length) % list.length
    selectedId.value = list[nextIdx].id
  }

  return {
    workspaceRoot,
    notebooks,
    notes,
    selectedId,
    activeNote,
    filter,
    filterHeading,
    listSearch,
    loading,
    saveState,
    errorMsg,
    theme,
    editorMode,
    vimMode,
    focusMode,
    sidebarOpen,
    commandPaletteOpen,
    allTags,
    statusCounts,
    notebookCounts,
    filteredNotes,
    load,
    setTheme,
    toggleTheme,
    setEditorMode,
    cycleEditorMode,
    setVimMode,
    toggleVimMode,
    toggleFocusMode,
    toggleSidebar,
    updateActiveBody,
    updateActiveTitle,
    updateActiveStatus,
    addTagToActive,
    removeTagFromActive,
    moveActiveToNotebook,
    appendTaskToActive,
    createTodoList,
    createNote,
    deleteActiveNote,
    createNotebook,
    selectNote,
    selectRelativeNote,
  }
}
