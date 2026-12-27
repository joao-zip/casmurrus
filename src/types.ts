export type NoteStatus = string

export interface StatusDefinition {
  value: string
  label: string
  color: string
}

export type EditorMode = 'edit' | 'split' | 'preview'

export type SortMode = 'updated' | 'title' | 'created'

export type ThemeMode =
  | 'light'
  | 'dark'
  | 'nord'
  | 'tokyo-night'
  | 'gruvbox'
  | 'darcula'

export type FontMode =
  | 'theme'
  | 'serif'
  | 'sans'
  | 'mono'
  | 'sketch'
  | 'handwriting'

export interface NoteFrontmatter {
  title: string
  status: NoteStatus
  tags: string[]
  pinned: boolean
  createdAt: string
  updatedAt: string
}

export interface NotebookTreeNode {
  /** Short folder name, e.g. "Rust" */
  name: string
  /** Full relative path, e.g. "Estudos/Rust" */
  fullPath: string
  /** Depth starting at 0 */
  depth: number
  /** Count of notes in this folder and descendants */
  count: number
  children: NotebookTreeNode[]
}

export interface Note {
  /** Relative path inside the workspace, e.g. "Projetos/roadmap.md" */
  id: string
  /** Folder path, "" for root */
  notebook: string
  /** File stem without .md */
  slug: string
  /** Parsed frontmatter metadata */
  meta: NoteFrontmatter
  /** Markdown body without frontmatter */
  body: string
  /** Raw full file content (frontmatter + body) */
  raw: string
  /** Modified time in ms */
  modifiedMs: number
}

export interface RawNoteFile {
  id: string
  notebook: string
  slug: string
  content: string
  modified_ms: number
}

export interface WorkspaceSnapshot {
  root: string
  notebooks: string[]
  notes: RawNoteFile[]
}

export type ActiveFilter =
  | { kind: 'all' }
  | { kind: 'notebook'; name: string }
  | { kind: 'status'; status: NoteStatus }
  | { kind: 'tag'; tag: string }
