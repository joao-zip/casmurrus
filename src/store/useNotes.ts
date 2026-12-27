import { computed, ref } from 'vue'
import type {
  ActiveFilter,
  EditorMode,
  FontMode,
  Note,
  NotebookTreeNode,
  NoteStatus,
  SortMode,
  StatusDefinition,
  ThemeMode,
  WorkspaceSnapshot,
} from '../types'
import { hydrateNote, serializeNote, slugify } from '../lib/frontmatter'
import {
  apiCreateNotebook,
  apiDeleteNote,
  apiDeleteNotebook,
  apiListSystemFonts,
  apiLoadWorkspace,
  apiMoveNote,
  apiPickWorkspaceDir,
  apiRenameNotebook,
  apiResetWorkspaceDir,
  apiSaveNote,
  apiSetWorkspaceDir,
  apiSetZoom,
} from '../lib/storage'

const THEME_KEY = 'casmurrus.theme'
const FONT_KEY = 'casmurrus.fontFamily'
const CUSTOM_FONT_KEY = 'casmurrus.customFont'
const FONT_SIZE_KEY = 'casmurrus.fontSize'
const ZOOM_KEY = 'casmurrus.zoom'
const MODE_KEY = 'casmurrus.editorMode'
const VIM_KEY = 'casmurrus.vimMode'
const SIDEBAR_KEY = 'casmurrus.sidebarOpen'
const SORT_KEY = 'casmurrus.sortMode'
const USE_STATUS_KEY = 'casmurrus.useStatuses'
const STATUSES_KEY = 'casmurrus.statuses'

export const THEME_OPTIONS: {
  value: ThemeMode
  label: string
  swatch: string
  isDark: boolean
}[] = [
  { value: 'light', label: 'Casmurrus Claro', swatch: '#6E3B3B', isDark: false },
  { value: 'dark', label: 'Casmurrus Escuro', swatch: '#C49A6C', isDark: true },
  { value: 'nord', label: 'Nord', swatch: '#88C0D0', isDark: true },
  { value: 'tokyo-night', label: 'Tokyo Night', swatch: '#7AA2F7', isDark: true },
  { value: 'gruvbox', label: 'Gruvbox', swatch: '#D79921', isDark: true },
  { value: 'darcula', label: 'Darcula', swatch: '#BD93F9', isDark: true },
]

export const FONT_OPTIONS: {
  value: FontMode
  label: string
  css: string
}[] = [
  { value: 'theme', label: 'Padrão', css: 'inherit' },
  { value: 'serif', label: 'Serifada', css: "'Newsreader', Georgia, serif" },
  { value: 'sans', label: 'Sans', css: "'Inter', sans-serif" },
  { value: 'mono', label: 'Mono', css: "'JetBrains Mono', monospace" },
  { value: 'sketch', label: 'Quadro', css: "'Architects Daughter', cursive" },
  { value: 'handwriting', label: 'Manuscrita', css: "'Caveat', cursive" },
]

export const DEFAULT_STATUS_OPTIONS: StatusDefinition[] = [
  { value: 'none', label: 'Sem status', color: '#7A7168' },
  { value: 'active', label: 'Ativa', color: '#5A7F54' },
  { value: 'onHold', label: 'Em espera', color: '#C49A6C' },
  { value: 'completed', label: 'Concluída', color: '#5D7B93' },
  { value: 'dropped', label: 'Descartada', color: '#8F3D3D' },
]

function loadSavedStatuses(): StatusDefinition[] {
  try {
    const raw = localStorage.getItem(STATUSES_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as StatusDefinition[]
      if (Array.isArray(parsed) && parsed.length > 0) {
        if (!parsed.some((s) => s.value === 'none')) {
          return [DEFAULT_STATUS_OPTIONS[0], ...parsed]
        }
        return parsed
      }
    }
  } catch {
    // ignore malformed storage
  }
  return DEFAULT_STATUS_OPTIONS.map((s) => ({ ...s }))
}

export function useNotes() {
  const workspaceRoot = ref('')
  const notebooks = ref<string[]>([])
  const notes = ref<Note[]>([])
  const selectedId = ref<string | null>(null)
  const filter = ref<ActiveFilter>({ kind: 'all' })
  const listSearch = ref('')
  const storedSort = localStorage.getItem(SORT_KEY) as SortMode | null
  const sortMode = ref<SortMode>(
    storedSort === 'title' || storedSort === 'created' ? storedSort : 'updated'
  )
  const setSortMode = (mode: SortMode) => {
    sortMode.value = mode
    localStorage.setItem(SORT_KEY, mode)
  }
  const loading = ref(true)
  const saveState = ref<'saved' | 'saving' | 'error'>('saved')
  const errorMsg = ref<string | null>(null)
  const commandPaletteOpen = ref(false)

  const storedTheme = localStorage.getItem(THEME_KEY) as ThemeMode | null
  const initialTheme: ThemeMode = THEME_OPTIONS.some((t) => t.value === storedTheme)
    ? (storedTheme as ThemeMode)
    : 'dark'
  const theme = ref<ThemeMode>(initialTheme)

  const storedFont = localStorage.getItem(FONT_KEY) as FontMode | null
  const initialFont: FontMode = FONT_OPTIONS.some((f) => f.value === storedFont)
    ? (storedFont as FontMode)
    : 'theme'
  const fontFamily = ref<FontMode>(initialFont)
  const customFont = ref<string>(localStorage.getItem(CUSTOM_FONT_KEY) || '')
  const systemFonts = ref<string[]>([])

  const storedFontSize = Number(localStorage.getItem(FONT_SIZE_KEY))
  const fontSize = ref<number>(
    Number.isFinite(storedFontSize) && storedFontSize >= 12 && storedFontSize <= 28
      ? storedFontSize
      : 16
  )

  const storedZoom = Number(localStorage.getItem(ZOOM_KEY))
  const zoom = ref<number>(
    Number.isFinite(storedZoom) && storedZoom >= 80 && storedZoom <= 150
      ? storedZoom
      : 100
  )

  const applyTypography = () => {
    const root = document.documentElement
    root.dataset.font = customFont.value.trim() ? 'custom' : fontFamily.value
    if (customFont.value.trim()) {
      const safe = customFont.value.trim().replace(/['"]/g, '')
      root.style.setProperty('--custom-font-prose', `'${safe}', var(--font-ui)`)
    } else {
      root.style.removeProperty('--custom-font-prose')
    }
    root.style.setProperty('--editor-font-size', `${fontSize.value}px`)
    root.style.removeProperty('zoom')
    void apiSetZoom(zoom.value / 100)
  }

  const setFontFamily = (f: FontMode) => {
    fontFamily.value = f
    customFont.value = ''
    localStorage.setItem(FONT_KEY, f)
    localStorage.removeItem(CUSTOM_FONT_KEY)
    applyTypography()
  }

  const setCustomFont = (name: string) => {
    customFont.value = name.trim()
    if (customFont.value) {
      localStorage.setItem(CUSTOM_FONT_KEY, customFont.value)
    } else {
      localStorage.removeItem(CUSTOM_FONT_KEY)
    }
    applyTypography()
  }

  const setFontSize = (size: number) => {
    const clamped = Math.max(12, Math.min(28, Math.round(size)))
    fontSize.value = clamped
    localStorage.setItem(FONT_SIZE_KEY, String(clamped))
    applyTypography()
  }

  const setZoom = (pct: number) => {
    const clamped = Math.max(80, Math.min(150, Math.round(pct / 5) * 5))
    zoom.value = clamped
    localStorage.setItem(ZOOM_KEY, String(clamped))
    applyTypography()
  }

  const zoomIn = () => setZoom(zoom.value + 10)
  const zoomOut = () => setZoom(zoom.value - 10)
  const resetZoom = () => setZoom(100)

  const loadSystemFonts = async () => {
    systemFonts.value = await apiListSystemFonts()
  }

  const initialMode =
    (localStorage.getItem(MODE_KEY) as EditorMode | null) || 'split'
  const editorMode = ref<EditorMode>(initialMode)

  const vimMode = ref<boolean>(localStorage.getItem(VIM_KEY) === 'true')
  const focusMode = ref(false)
  const sidebarOpen = ref<boolean>(localStorage.getItem(SIDEBAR_KEY) !== 'false')
  const useStatuses = ref<boolean>(localStorage.getItem(USE_STATUS_KEY) === 'true')
  const statusOptions = ref<StatusDefinition[]>(loadSavedStatuses())

  let saveTimer: number | null = null

  const persistStatuses = () => {
    localStorage.setItem(STATUSES_KEY, JSON.stringify(statusOptions.value))
  }

  const setUseStatuses = (enabled: boolean) => {
    useStatuses.value = enabled
    localStorage.setItem(USE_STATUS_KEY, String(enabled))
    if (!enabled && filter.value.kind === 'status') {
      filter.value = { kind: 'all' }
    }
  }

  const addStatusOption = (label: string, color: string) => {
    const trimmed = label.trim()
    if (!trimmed) return
    let value = slugify(trimmed)
    while (statusOptions.value.some((s) => s.value === value)) {
      value = `${slugify(trimmed)}-${Math.random().toString(36).slice(2, 5)}`
    }
    statusOptions.value.push({ value, label: trimmed, color: color || '#C49A6C' })
    persistStatuses()
  }

  const updateStatusOption = (
    value: string,
    patch: Partial<Pick<StatusDefinition, 'label' | 'color'>>
  ) => {
    const target = statusOptions.value.find((s) => s.value === value)
    if (!target) return
    if (typeof patch.label === 'string' && patch.label.trim()) {
      target.label = patch.label.trim()
    }
    if (typeof patch.color === 'string' && patch.color.trim()) {
      target.color = patch.color
    }
    persistStatuses()
  }

  const removeStatusOption = (value: string) => {
    if (value === 'none') return
    statusOptions.value = statusOptions.value.filter((s) => s.value !== value)
    if (filter.value.kind === 'status' && filter.value.status === value) {
      filter.value = { kind: 'all' }
    }
    persistStatuses()
  }

  const resetStatusOptions = () => {
    statusOptions.value = DEFAULT_STATUS_OPTIONS.map((s) => ({ ...s }))
    persistStatuses()
  }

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
    const map: Record<NoteStatus, number> = {}
    for (const s of statusOptions.value) map[s.value] = 0
    for (const n of notes.value) {
      map[n.meta.status] = (map[n.meta.status] || 0) + 1
    }
    return map
  })

  const notebookCounts = computed<Record<string, number>>(() => {
    const map: Record<string, number> = {}
    for (const nb of notebooks.value) map[nb] = 0
    for (const n of notes.value) {
      if (!n.notebook) continue
      const parts = n.notebook.split('/')
      let acc = ''
      for (const part of parts) {
        acc = acc ? `${acc}/${part}` : part
        map[acc] = (map[acc] || 0) + 1
      }
    }
    return map
  })

  const notebookTree = computed<NotebookTreeNode[]>(() => {
    const nodeMap = new Map<string, NotebookTreeNode>()
    const roots: NotebookTreeNode[] = []

    const ensureNode = (fullPath: string): NotebookTreeNode => {
      const existing = nodeMap.get(fullPath)
      if (existing) return existing

      const parts = fullPath.split('/')
      const name = parts[parts.length - 1]
      const depth = parts.length - 1
      const node: NotebookTreeNode = {
        name,
        fullPath,
        depth,
        count: notebookCounts.value[fullPath] || 0,
        children: [],
      }
      nodeMap.set(fullPath, node)

      if (parts.length === 1) {
        roots.push(node)
      } else {
        const parentPath = parts.slice(0, -1).join('/')
        const parent = ensureNode(parentPath)
        parent.children.push(node)
      }
      return node
    }

    const sorted = [...notebooks.value].sort((a, b) =>
      a.toLowerCase().localeCompare(b.toLowerCase())
    )
    for (const nb of sorted) {
      ensureNode(nb)
    }

    const sortChildren = (nodes: NotebookTreeNode[]) => {
      nodes.sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()))
      for (const n of nodes) sortChildren(n.children)
    }
    sortChildren(roots)
    return roots
  })

  const filteredNotes = computed<Note[]>(() => {
    const q = listSearch.value.trim().toLowerCase()
    return notes.value
      .filter((n) => {
        if (filter.value.kind === 'notebook') {
          const target = filter.value.name
          if (n.notebook !== target && !n.notebook.startsWith(`${target}/`)) {
            return false
          }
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
      .sort((a, b) => {
        if (a.meta.pinned !== b.meta.pinned) {
          return a.meta.pinned ? -1 : 1
        }
        if (sortMode.value === 'title') {
          const at = (a.meta.title || a.slug).toLowerCase()
          const bt = (b.meta.title || b.slug).toLowerCase()
          return at.localeCompare(bt, 'pt-BR')
        }
        if (sortMode.value === 'created') {
          const ac = Date.parse(a.meta.createdAt) || a.modifiedMs
          const bc = Date.parse(b.meta.createdAt) || b.modifiedMs
          return bc - ac
        }
        return b.modifiedMs - a.modifiedMs
      })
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
          statusOptions.value.find((s) => s.value === f.status)?.label || 'Status'
        )
      case 'tag':
        return `#${f.tag}`
    }
  })

  const applySnapshot = (snap: WorkspaceSnapshot, keepSelection = false) => {
    workspaceRoot.value = snap.root
    notebooks.value = snap.notebooks
    notes.value = snap.notes.map(hydrateNote)
    if (!keepSelection || !notes.value.some((n) => n.id === selectedId.value)) {
      selectedId.value = notes.value[0]?.id ?? null
    }
  }

  const load = async () => {
    loading.value = true
    errorMsg.value = null
    setTheme(theme.value)
    applyTypography()
    void loadSystemFonts()
    try {
      const snap = await apiLoadWorkspace()
      applySnapshot(snap, true)
    } catch (e) {
      errorMsg.value = e instanceof Error ? e.message : String(e)
    } finally {
      loading.value = false
    }
  }

  const setWorkspaceDir = async (path: string): Promise<string | null> => {
    try {
      const snap = await apiSetWorkspaceDir(path)
      filter.value = { kind: 'all' }
      applySnapshot(snap, false)
      return null
    } catch (e) {
      return e instanceof Error ? e.message : String(e)
    }
  }

  const resetWorkspaceDir = async (): Promise<string | null> => {
    try {
      const snap = await apiResetWorkspaceDir()
      filter.value = { kind: 'all' }
      applySnapshot(snap, false)
      return null
    } catch (e) {
      return e instanceof Error ? e.message : String(e)
    }
  }

  const pickWorkspaceDir = async (): Promise<{ path: string | null; error: string | null }> => {
    try {
      const chosen = await apiPickWorkspaceDir()
      return { path: chosen, error: null }
    } catch (e) {
      return { path: null, error: e instanceof Error ? e.message : String(e) }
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

  const openWikilink = async (target: string) => {
    const clean = target.trim()
    if (!clean) return
    const key = clean.toLowerCase()
    const found = notes.value.find((n) => {
      const idNoExt = n.id.replace(/\.md$/i, '').toLowerCase()
      return (
        (n.meta.title || '').trim().toLowerCase() === key ||
        n.slug.toLowerCase() === key ||
        idNoExt === key
      )
    })
    if (found) {
      selectNote(found.id)
      return
    }
    await createNote({ title: clean, body: `# ${clean}\n\n` })
  }

  const togglePinActive = () => {
    const note = activeNote.value
    if (!note) return
    note.meta.pinned = !note.meta.pinned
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

  const clearCompletedTasksInActive = () => {
    const note = activeNote.value
    if (!note) return
    const lines = note.body.split(/\r?\n/)
    let inFence = false
    let fenceChar = ''
    const doneRe = /^\s*(?:[-*+]|\d+[.)])\s+\[[xX]\]/
    const kept = lines.filter((line) => {
      const fm = line.match(/^\s*(`{3,}|~{3,})/)
      if (fm) {
        if (!inFence) {
          inFence = true
          fenceChar = fm[1][0]
        } else if (fm[1][0] === fenceChar) {
          inFence = false
          fenceChar = ''
        }
        return true
      }
      if (inFence) return true
      return !doneRe.test(line)
    })
    const nextBody = kept.join('\n')
    if (nextBody !== note.body) {
      note.body = nextBody
      note.modifiedMs = Date.now()
      void persistNote(note)
    }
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
      pinned: false,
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

  const createNote = async (opts?: {
    title?: string
    body?: string
    tags?: string[]
  }) => {
    const notebook =
      filter.value.kind === 'notebook' ? filter.value.name : ''
    const status: NoteStatus =
      filter.value.kind === 'status' ? filter.value.status : 'active'
    const baseTags = filter.value.kind === 'tag' ? [filter.value.tag] : []
    const extraTags = (opts?.tags || []).filter((t) => !baseTags.includes(t))
    const tags = [...baseTags, ...extraTags]

    const title = (opts?.title || 'Nova nota').trim() || 'Nova nota'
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
      pinned: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    }
    const body =
      opts?.body !== undefined
        ? opts.body
        : `# ${title}\n\nComece a escrever em Markdown...\n`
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

  const renameNotebook = async (oldName: string, newName: string): Promise<string | null> => {
    try {
      const snap = await apiRenameNotebook(oldName, newName)
      const prevSelected = selectedId.value
      applySnapshot(snap, false)
      if (prevSelected) {
        const oldPrefix = `${oldName}/`
        if (prevSelected.startsWith(oldPrefix)) {
          const candidate = `${newName}/${prevSelected.slice(oldPrefix.length)}`
          if (notes.value.some((n) => n.id === candidate)) {
            selectedId.value = candidate
          }
        } else if (notes.value.some((n) => n.id === prevSelected)) {
          selectedId.value = prevSelected
        }
      }
      if (filter.value.kind === 'notebook') {
        if (filter.value.name === oldName) {
          filter.value = { kind: 'notebook', name: newName }
        } else if (filter.value.name.startsWith(`${oldName}/`)) {
          filter.value = {
            kind: 'notebook',
            name: `${newName}${filter.value.name.slice(oldName.length)}`,
          }
        }
      }
      return null
    } catch (e) {
      return e instanceof Error ? e.message : String(e)
    }
  }

  const deleteNotebook = async (name: string): Promise<string | null> => {
    try {
      const snap = await apiDeleteNotebook(name)
      if (
        filter.value.kind === 'notebook' &&
        (filter.value.name === name || filter.value.name.startsWith(`${name}/`))
      ) {
        filter.value = { kind: 'all' }
      }
      applySnapshot(snap, true)
      return null
    } catch (e) {
      return e instanceof Error ? e.message : String(e)
    }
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
    sortMode,
    setSortMode,
    loading,
    saveState,
    errorMsg,
    theme,
    fontFamily,
    customFont,
    systemFonts,
    fontSize,
    zoom,
    editorMode,
    vimMode,
    focusMode,
    sidebarOpen,
    useStatuses,
    statusOptions,
    commandPaletteOpen,
    allTags,
    statusCounts,
    notebookCounts,
    notebookTree,
    filteredNotes,
    load,
    setWorkspaceDir,
    resetWorkspaceDir,
    pickWorkspaceDir,
    setTheme,
    setFontFamily,
    setCustomFont,
    setFontSize,
    setZoom,
    zoomIn,
    zoomOut,
    resetZoom,
    toggleTheme,
    setEditorMode,
    cycleEditorMode,
    setVimMode,
    toggleVimMode,
    toggleFocusMode,
    toggleSidebar,
    setUseStatuses,
    addStatusOption,
    updateStatusOption,
    removeStatusOption,
    resetStatusOptions,
    updateActiveBody,
    updateActiveTitle,
    updateActiveStatus,
    togglePinActive,
    addTagToActive,
    removeTagFromActive,
    moveActiveToNotebook,
    appendTaskToActive,
    clearCompletedTasksInActive,
    createTodoList,
    createNote,
    openWikilink,
    deleteActiveNote,
    createNotebook,
    renameNotebook,
    deleteNotebook,
    selectNote,
    selectRelativeNote,
  }
}
