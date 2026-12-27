import { invoke } from '@tauri-apps/api/core'
import type { RawNoteFile, WorkspaceSnapshot } from '../types'
import { DEMO_WORKSPACE } from './seed'
import {
  disconnectLocalDirectory,
  fsCreateNotebook,
  fsDeleteNote,
  fsDeleteNotebook,
  fsLoadWorkspace,
  fsMoveNote,
  fsReadImageAsset,
  fsRenameNotebook,
  fsSaveImageAsset,
  fsSaveNote,
  hasActiveLocalDirectory,
  isFsAccessSupported,
  pickLocalDirectory,
  restoreLocalDirectory,
} from './fsAccessStorage'

export { isFsAccessSupported, hasActiveLocalDirectory }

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
  if (await restoreLocalDirectory()) {
    return fsLoadWorkspace()
  }
  return readLocalWorkspace()
}

export async function apiSetWorkspaceDir(path: string): Promise<WorkspaceSnapshot> {
  if (isTauri()) {
    return invoke<WorkspaceSnapshot>('set_workspace_dir', { path })
  }
  if (hasActiveLocalDirectory()) {
    return fsLoadWorkspace()
  }
  throw new Error('Selecione uma pasta local pelo botão "Escolher pasta…".')
}

export async function apiResetWorkspaceDir(): Promise<WorkspaceSnapshot> {
  if (isTauri()) {
    return invoke<WorkspaceSnapshot>('reset_workspace_dir')
  }
  await disconnectLocalDirectory()
  return readLocalWorkspace()
}

export async function apiPickWorkspaceDir(): Promise<string | null> {
  if (isTauri()) {
    return invoke<string | null>('pick_workspace_dir')
  }
  return pickLocalDirectory()
}

export async function apiListSystemFonts(): Promise<string[]> {
  if (isTauri()) {
    try {
      return await invoke<string[]>('list_system_fonts')
    } catch {
      return []
    }
  }
  return ['Inter', 'Newsreader', 'Lora', 'JetBrains Mono', 'Fira Code', 'Architects Daughter', 'Caveat', 'Georgia', 'Courier New']
}

export async function apiSetZoom(factor: number): Promise<void> {
  if (isTauri()) {
    try {
      await invoke('set_zoom', { factor })
    } catch {
      // ignore if unsupported on current platform
    }
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

function mimeFromExt(ext: string): string {
  const clean = ext.toLowerCase().replace(/^\./, '')
  if (clean === 'jpg' || clean === 'jpeg') return 'image/jpeg'
  if (clean === 'gif') return 'image/gif'
  if (clean === 'webp') return 'image/webp'
  if (clean === 'svg') return 'image/svg+xml'
  return 'image/png'
}

export async function apiSaveImageAsset(
  bytes: Uint8Array,
  ext: string
): Promise<string> {
  if (isTauri()) {
    const dataBase64 = bytesToBase64(bytes)
    return invoke<string>('save_image_asset', { dataBase64, ext })
  }
  if (hasActiveLocalDirectory()) {
    return fsSaveImageAsset(bytes, ext)
  }
  const dataBase64 = bytesToBase64(bytes)
  return `data:${mimeFromExt(ext)};base64,${dataBase64}`
}

export async function apiReadImageAsset(relPath: string): Promise<string | null> {
  if (relPath.startsWith('data:')) return relPath
  if (isTauri()) {
    try {
      return await invoke<string>('read_image_asset', { relPath })
    } catch {
      return null
    }
  }
  if (hasActiveLocalDirectory()) {
    return fsReadImageAsset(relPath)
  }
  return null
}

export async function apiRenameNotebook(
  oldName: string,
  newName: string
): Promise<WorkspaceSnapshot> {
  if (isTauri()) {
    return invoke<WorkspaceSnapshot>('rename_notebook', { oldName, newName })
  }
  if (hasActiveLocalDirectory()) {
    return fsRenameNotebook(oldName, newName)
  }
  const ws = readLocalWorkspace()
  const oldClean = oldName.trim().replace(/^\/+|\/+$/g, '')
  const newClean = newName.trim().replace(/^\/+|\/+$/g, '')
  if (!oldClean || !newClean) throw new Error('Nome inválido')
  if (ws.notebooks.includes(newClean)) throw new Error('Já existe um notebook com esse nome')

  ws.notebooks = ws.notebooks.map((nb) => {
    if (nb === oldClean) return newClean
    if (nb.startsWith(`${oldClean}/`)) return `${newClean}${nb.slice(oldClean.length)}`
    return nb
  })
  ws.notebooks.sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()))

  ws.notes = ws.notes.map((n) => {
    if (n.notebook === oldClean) {
      const file = n.id.split('/').pop() || `${n.slug}.md`
      return { ...n, notebook: newClean, id: `${newClean}/${file}` }
    }
    if (n.notebook.startsWith(`${oldClean}/`)) {
      const newNb = `${newClean}${n.notebook.slice(oldClean.length)}`
      const file = n.id.split('/').pop() || `${n.slug}.md`
      return { ...n, notebook: newNb, id: `${newNb}/${file}` }
    }
    return n
  })
  writeLocalWorkspace(ws)
  return ws
}

export async function apiDeleteNotebook(name: string): Promise<WorkspaceSnapshot> {
  if (isTauri()) {
    return invoke<WorkspaceSnapshot>('delete_notebook', { name })
  }
  if (hasActiveLocalDirectory()) {
    return fsDeleteNotebook(name)
  }
  const ws = readLocalWorkspace()
  const clean = name.trim().replace(/^\/+|\/+$/g, '')
  ws.notebooks = ws.notebooks.filter(
    (nb) => nb !== clean && !nb.startsWith(`${clean}/`)
  )
  ws.notes = ws.notes.filter(
    (n) => n.notebook !== clean && !n.notebook.startsWith(`${clean}/`)
  )
  writeLocalWorkspace(ws)
  return ws
}

export async function apiSaveNote(id: string, content: string): Promise<number> {
  if (isTauri()) {
    return invoke<number>('save_note', { id, content })
  }
  if (hasActiveLocalDirectory()) {
    return fsSaveNote(id, content)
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
  if (hasActiveLocalDirectory()) {
    return fsDeleteNote(id)
  }
  const ws = readLocalWorkspace()
  ws.notes = ws.notes.filter((n) => n.id !== id)
  writeLocalWorkspace(ws)
}

export async function apiCreateNotebook(name: string): Promise<string> {
  if (isTauri()) {
    return invoke<string>('create_notebook', { name })
  }
  if (hasActiveLocalDirectory()) {
    return fsCreateNotebook(name)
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
  if (hasActiveLocalDirectory()) {
    return fsMoveNote(oldId, newNotebook)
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
