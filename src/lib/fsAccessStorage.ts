import type { RawNoteFile, WorkspaceSnapshot } from '../types'

// Minimal ambient types for Chromium File System Access API (no extra npm dep)
interface FsPermissionDescriptor {
  mode?: 'read' | 'readwrite'
}

interface FsWritableFileStream {
  write(data: BufferSource | Blob | string): Promise<void>
  close(): Promise<void>
}

interface FsHandleBase {
  readonly kind: 'file' | 'directory'
  readonly name: string
  queryPermission?(desc?: FsPermissionDescriptor): Promise<'granted' | 'denied' | 'prompt'>
  requestPermission?(desc?: FsPermissionDescriptor): Promise<'granted' | 'denied' | 'prompt'>
}

interface FsFileHandle extends FsHandleBase {
  readonly kind: 'file'
  getFile(): Promise<File>
  createWritable(): Promise<FsWritableFileStream>
}

interface FsDirectoryHandle extends FsHandleBase {
  readonly kind: 'directory'
  entries(): AsyncIterableIterator<[string, FsHandleBase]>
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<FsDirectoryHandle>
  getFileHandle(name: string, options?: { create?: boolean }): Promise<FsFileHandle>
  removeEntry(name: string, options?: { recursive?: boolean }): Promise<void>
}

type DirectoryPickerWindow = Window & {
  showDirectoryPicker?: (options?: {
    id?: string
    mode?: 'read' | 'readwrite'
  }) => Promise<FsDirectoryHandle>
}

const IDB_NAME = 'casmurrus.fs.v1'
const IDB_STORE = 'handles'
const IDB_KEY = 'root'

let activeDirHandle: FsDirectoryHandle | null = null

export function isFsAccessSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof (window as DirectoryPickerWindow).showDirectoryPicker === 'function'
  )
}

export function hasActiveLocalDirectory(): boolean {
  return activeDirHandle !== null
}

export function getLocalDirectoryName(): string {
  return activeDirHandle?.name || ''
}

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE)
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function saveHandleToIdb(handle: FsDirectoryHandle | null): Promise<void> {
  try {
    const db = await openIdb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite')
      const store = tx.objectStore(IDB_STORE)
      const req = handle ? store.put(handle, IDB_KEY) : store.delete(IDB_KEY)
      req.onsuccess = () => resolve()
      req.onerror = () => reject(req.error)
    })
    db.close()
  } catch {
    // ignore IndexedDB errors
  }
}

async function loadHandleFromIdb(): Promise<FsDirectoryHandle | null> {
  try {
    const db = await openIdb()
    const handle = await new Promise<FsDirectoryHandle | null>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly')
      const store = tx.objectStore(IDB_STORE)
      const req = store.get(IDB_KEY)
      req.onsuccess = () => resolve((req.result as FsDirectoryHandle) || null)
      req.onerror = () => reject(req.error)
    })
    db.close()
    return handle
  } catch {
    return null
  }
}

async function ensurePermission(
  handle: FsDirectoryHandle,
  interactive: boolean
): Promise<boolean> {
  try {
    const q = await handle.queryPermission?.({ mode: 'readwrite' })
    if (q === 'granted') return true
    if (!interactive) return false
    const r = await handle.requestPermission?.({ mode: 'readwrite' })
    return r === 'granted'
  } catch {
    return false
  }
}

export async function pickLocalDirectory(): Promise<string | null> {
  if (!isFsAccessSupported()) {
    throw new Error(
      'Acesso direto à pasta local requer um navegador Chromium (Chrome, Edge, Brave, Vivaldi).'
    )
  }
  const picker = (window as DirectoryPickerWindow).showDirectoryPicker!
  const handle = await picker({ id: 'casmurrus-vault', mode: 'readwrite' })
  activeDirHandle = handle
  await saveHandleToIdb(handle)
  return handle.name
}

export async function restoreLocalDirectory(): Promise<boolean> {
  if (!isFsAccessSupported()) return false
  if (activeDirHandle) return true
  const saved = await loadHandleFromIdb()
  if (!saved) return false
  const granted = await ensurePermission(saved, false)
  if (!granted) return false
  activeDirHandle = saved
  return true
}

export async function disconnectLocalDirectory(): Promise<void> {
  activeDirHandle = null
  await saveHandleToIdb(null)
}

function splitPathParts(rel: string): string[] {
  return rel
    .replace(/\\/g, '/')
    .split('/')
    .map((p) => p.trim())
    .filter((p) => p && p !== '.' && p !== '..')
}

async function getDirHandleByPath(
  root: FsDirectoryHandle,
  parts: string[],
  create: boolean
): Promise<FsDirectoryHandle> {
  let curr = root
  for (const part of parts) {
    curr = await curr.getDirectoryHandle(part, { create })
  }
  return curr
}

async function getFileHandleByRel(
  root: FsDirectoryHandle,
  rel: string,
  create: boolean
): Promise<FsFileHandle> {
  const parts = splitPathParts(rel)
  const fileName = parts.pop()
  if (!fileName) throw new Error('Caminho de arquivo inválido')
  const dir = await getDirHandleByPath(root, parts, create)
  return dir.getFileHandle(fileName, { create })
}

async function walkDirectory(
  dir: FsDirectoryHandle,
  prefix: string,
  notebooks: string[],
  notes: RawNoteFile[]
): Promise<void> {
  for await (const [name, entry] of dir.entries()) {
    if (name.startsWith('.')) continue
    if (entry.kind === 'directory') {
      if (!prefix && name === 'assets') continue
      const fullNb = prefix ? `${prefix}/${name}` : name
      notebooks.push(fullNb)
      const subDir = await dir.getDirectoryHandle(name)
      await walkDirectory(subDir, fullNb, notebooks, notes)
    } else if (entry.kind === 'file' && name.toLowerCase().endsWith('.md')) {
      const fh = await dir.getFileHandle(name)
      const file = await fh.getFile()
      const content = await file.text()
      const id = prefix ? `${prefix}/${name}` : name
      const slug = name.replace(/\.md$/i, '')
      notes.push({
        id,
        notebook: prefix,
        slug,
        content,
        modified_ms: file.lastModified || Date.now(),
      })
    }
  }
}

export async function fsLoadWorkspace(): Promise<WorkspaceSnapshot> {
  if (!activeDirHandle) throw new Error('Nenhuma pasta local selecionada')
  const notebooks: string[] = []
  const notes: RawNoteFile[] = []
  await walkDirectory(activeDirHandle, '', notebooks, notes)
  notebooks.sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()))
  notes.sort((a, b) => b.modified_ms - a.modified_ms)
  return {
    root: activeDirHandle.name,
    notebooks,
    notes,
  }
}

export async function fsSaveNote(id: string, content: string): Promise<number> {
  if (!activeDirHandle) throw new Error('Nenhuma pasta local selecionada')
  const fh = await getFileHandleByRel(activeDirHandle, id, true)
  const writable = await fh.createWritable()
  await writable.write(content)
  await writable.close()
  return Date.now()
}

export async function fsDeleteNote(id: string): Promise<void> {
  if (!activeDirHandle) throw new Error('Nenhuma pasta local selecionada')
  const parts = splitPathParts(id)
  const fileName = parts.pop()
  if (!fileName) return
  const dir = await getDirHandleByPath(activeDirHandle, parts, false)
  await dir.removeEntry(fileName)
}

export async function fsCreateNotebook(name: string): Promise<string> {
  if (!activeDirHandle) throw new Error('Nenhuma pasta local selecionada')
  const parts = splitPathParts(name)
  if (parts.length === 0) throw new Error('Nome de notebook inválido')
  await getDirHandleByPath(activeDirHandle, parts, true)
  return parts.join('/')
}

async function copyDirRecursive(
  src: FsDirectoryHandle,
  dst: FsDirectoryHandle
): Promise<void> {
  for await (const [name, entry] of src.entries()) {
    if (entry.kind === 'directory') {
      const subSrc = await src.getDirectoryHandle(name)
      const subDst = await dst.getDirectoryHandle(name, { create: true })
      await copyDirRecursive(subSrc, subDst)
    } else if (entry.kind === 'file') {
      const fhSrc = await src.getFileHandle(name)
      const file = await fhSrc.getFile()
      const fhDst = await dst.getFileHandle(name, { create: true })
      const writable = await fhDst.createWritable()
      await writable.write(await file.arrayBuffer())
      await writable.close()
    }
  }
}

export async function fsRenameNotebook(
  oldName: string,
  newName: string
): Promise<WorkspaceSnapshot> {
  if (!activeDirHandle) throw new Error('Nenhuma pasta local selecionada')
  const oldParts = splitPathParts(oldName)
  const newParts = splitPathParts(newName)
  if (oldParts.length === 0 || newParts.length === 0) {
    throw new Error('Nome inválido')
  }
  const srcDir = await getDirHandleByPath(activeDirHandle, oldParts, false)
  const dstDir = await getDirHandleByPath(activeDirHandle, newParts, true)
  await copyDirRecursive(srcDir, dstDir)
  await fsDeleteNotebook(oldName)
  return fsLoadWorkspace()
}

export async function fsDeleteNotebook(name: string): Promise<WorkspaceSnapshot> {
  if (!activeDirHandle) throw new Error('Nenhuma pasta local selecionada')
  const parts = splitPathParts(name)
  const targetName = parts.pop()
  if (targetName) {
    const parent = await getDirHandleByPath(activeDirHandle, parts, false)
    await parent.removeEntry(targetName, { recursive: true })
  }
  return fsLoadWorkspace()
}

export async function fsMoveNote(
  oldId: string,
  newNotebook: string
): Promise<RawNoteFile> {
  if (!activeDirHandle) throw new Error('Nenhuma pasta local selecionada')
  const oldFh = await getFileHandleByRel(activeDirHandle, oldId, false)
  const file = await oldFh.getFile()
  const content = await file.text()
  const fileName = splitPathParts(oldId).pop() || file.name
  const nb = splitPathParts(newNotebook).join('/')
  const newId = nb ? `${nb}/${fileName}` : fileName
  if (newId !== oldId) {
    await fsSaveNote(newId, content)
    await fsDeleteNote(oldId)
  }
  return {
    id: newId,
    notebook: nb,
    slug: fileName.replace(/\.md$/i, ''),
    content,
    modified_ms: Date.now(),
  }
}

export async function fsSaveImageAsset(
  bytes: Uint8Array,
  ext: string
): Promise<string> {
  if (!activeDirHandle) throw new Error('Nenhuma pasta local selecionada')
  const safeExt = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(
    ext.toLowerCase()
  )
    ? ext.toLowerCase()
    : 'png'
  const assetsDir = await activeDirHandle.getDirectoryHandle('assets', {
    create: true,
  })
  const fileName = `img-${Date.now()}.${safeExt}`
  const fh = await assetsDir.getFileHandle(fileName, { create: true })
  const writable = await fh.createWritable()
  await writable.write(new Uint8Array(bytes))
  await writable.close()
  return `assets/${fileName}`
}

export async function fsReadImageAsset(relPath: string): Promise<string | null> {
  if (!activeDirHandle) return null
  try {
    const clean = relPath.replace(/^\.\//, '')
    const fh = await getFileHandleByRel(activeDirHandle, clean, false)
    const file = await fh.getFile()
    const bytes = new Uint8Array(await file.arrayBuffer())
    let binary = ''
    const chunk = 0x8000
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
    }
    const b64 = btoa(binary)
    const mime = file.type || 'image/png'
    return `data:${mime};base64,${b64}`
  } catch {
    return null
  }
}
