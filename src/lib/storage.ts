import { invoke } from '@tauri-apps/api/core'
import type { RawNoteFile, WorkspaceSnapshot } from '../types'
import { DEMO_WORKSPACE } from './seed'

const LS_KEY = 'casmurrus.workspace.v1'

export function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

function readLocalWorkspace(): WorkspaceSnapshot {
  try {
    const raw = localStorage.getItem(LS_KEY)
    if (raw) {
      return JSON.parse(raw) as WorkspaceSnapshot
    }
  } catch {
    // ignore storage parse error
  }
  const copy: WorkspaceSnapshot = JSON.parse(JSON.stringify(DEMO_WORKSPACE))
  localStorage.setItem(LS_KEY, JSON.stringify(copy))
  return copy
}

function writeLocalWorkspace(ws: WorkspaceSnapshot): void {
  localStorage.setItem(LS_KEY, JSON.stringify(ws))
}

export async function apiLoadWorkspace(): Promise<WorkspaceSnapshot> {
  if (isTauri()) {
    return invoke<WorkspaceSnapshot>('load_workspace')
  }
  return readLocalWorkspace()
}

export async function apiSaveNote(id: string, content: string): Promise<number> {
  if (isTauri()) {
    return invoke<number>('save_note', { id, content })
  }
  const ws = readLocalWorkspace()
  const now = Date.now()
  const existing = ws.notes.find((n) => n.id === id)
  if (existing) {
    existing.content = content
    existing.modified_ms = now
  } else {
    const parts = id.split('/')
    const file = parts.pop() || 'nota.md'
    const notebook = parts.join('/')
    const slug = file.replace(/\.md$/i, '')
    ws.notes.unshift({ id, notebook, slug, content, modified_ms: now })
  }
  writeLocalWorkspace(ws)
  return now
}

export async function apiDeleteNote(id: string): Promise<void> {
  if (isTauri()) {
    return invoke('delete_note', { id })
  }
  const ws = readLocalWorkspace()
  ws.notes = ws.notes.filter((n) => n.id !== id)
  writeLocalWorkspace(ws)
}

export async function apiCreateNotebook(name: string): Promise<string> {
  if (isTauri()) {
    return invoke<string>('create_notebook', { name })
  }
  const trimmed = name.trim()
  const ws = readLocalWorkspace()
  if (trimmed && !ws.notebooks.includes(trimmed)) {
    ws.notebooks.push(trimmed)
    ws.notebooks.sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()))
    writeLocalWorkspace(ws)
  }
  return trimmed
}

export async function apiMoveNote(oldId: string, newNotebook: string): Promise<RawNoteFile> {
  if (isTauri()) {
    return invoke<RawNoteFile>('move_note', { oldId, newNotebook })
  }
  const ws = readLocalWorkspace()
  const idx = ws.notes.findIndex((n) => n.id === oldId)
  if (idx === -1) throw new Error('Nota não encontrada')
  const note = ws.notes[idx]
  const fileName = oldId.split('/').pop() || `${note.slug}.md`
  const nb = newNotebook.trim()
  const newId = nb ? `${nb}/${fileName}` : fileName
  const updated: RawNoteFile = {
    ...note,
    id: newId,
    notebook: nb,
    modified_ms: Date.now(),
  }
  ws.notes[idx] = updated
  writeLocalWorkspace(ws)
  return updated
}
