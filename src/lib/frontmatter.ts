import type { Note, NoteFrontmatter, NoteStatus, RawNoteFile } from '../types'

const VALID_STATUSES: NoteStatus[] = ['none', 'active', 'onHold', 'completed', 'dropped']

function parseStatus(val: string | undefined): NoteStatus {
  if (!val) return 'none'
  const cleaned = val.trim().replace(/^['"]|['"]$/g, '')
  return VALID_STATUSES.includes(cleaned as NoteStatus) ? (cleaned as NoteStatus) : 'none'
}

function parseTags(raw: string | undefined): string[] {
  if (!raw) return []
  const trimmed = raw.trim()
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    return trimmed
      .slice(1, -1)
      .split(',')
      .map((t) => t.trim().replace(/^['"]|['"]$/g, ''))
      .filter(Boolean)
  }
  return trimmed
    .split(',')
    .map((t) => t.trim().replace(/^['"]|['"]$/g, ''))
    .filter(Boolean)
}

export function extractHeadingTitle(body: string, fallbackSlug: string): string {
  const lines = body.split(/\r?\n/)
  for (const line of lines) {
    const match = line.match(/^#{1,6}\s+(.+)$/)
    if (match) return match[1].trim()
  }
  const firstNonEmpty = lines.find((l) => l.trim().length > 0)
  if (firstNonEmpty) return firstNonEmpty.trim().slice(0, 60)
  return fallbackSlug.replace(/[-_]/g, ' ')
}

export function parseFrontmatter(
  raw: string,
  fallbackSlug: string,
  modifiedMs: number
): { meta: NoteFrontmatter; body: string } {
  const iso = new Date(modifiedMs || Date.now()).toISOString()
  const defaults: NoteFrontmatter = {
    title: '',
    status: 'none',
    tags: [],
    pinned: false,
    createdAt: iso,
    updatedAt: iso,
  }

  const fmMatch = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/)
  if (!fmMatch) {
    const body = raw
    return {
      meta: {
        ...defaults,
        title: extractHeadingTitle(body, fallbackSlug),
      },
      body,
    }
  }

  const yamlBlock = fmMatch[1]
  const body = fmMatch[2]
  const fields: Record<string, string> = {}

  for (const line of yamlBlock.split(/\r?\n/)) {
    const colon = line.indexOf(':')
    if (colon === -1) continue
    const key = line.slice(0, colon).trim()
    const value = line.slice(colon + 1).trim()
    if (key) fields[key] = value
  }

  const titleFromFm = fields.title?.replace(/^['"]|['"]$/g, '').trim()
  const pinnedRaw = fields.pinned?.trim().toLowerCase()
  const pinned = pinnedRaw === 'true' || pinnedRaw === 'yes' || pinnedRaw === '1'

  return {
    meta: {
      title: titleFromFm || extractHeadingTitle(body, fallbackSlug),
      status: parseStatus(fields.status),
      tags: parseTags(fields.tags),
      pinned,
      createdAt: fields.createdAt?.replace(/^['"]|['"]$/g, '') || iso,
      updatedAt: fields.updatedAt?.replace(/^['"]|['"]$/g, '') || iso,
    },
    body,
  }
}

export function serializeNote(meta: NoteFrontmatter, body: string): string {
  const safeTitle = meta.title.replace(/\r?\n/g, ' ').trim()
  const tagsLine = `[${meta.tags.map((t) => t.trim()).filter(Boolean).join(', ')}]`
  const header = [
    '---',
    `title: ${safeTitle || 'Sem título'}`,
    `status: ${meta.status}`,
    `tags: ${tagsLine}`,
    `pinned: ${meta.pinned ? 'true' : 'false'}`,
    `createdAt: ${meta.createdAt}`,
    `updatedAt: ${meta.updatedAt}`,
    '---',
    '',
  ].join('\n')

  return header + body.replace(/^\r?\n/, '')
}

export function hydrateNote(file: RawNoteFile): Note {
  const { meta, body } = parseFrontmatter(file.content, file.slug, file.modified_ms)
  return {
    id: file.id,
    notebook: file.notebook,
    slug: file.slug,
    meta,
    body,
    raw: file.content,
    modifiedMs: file.modified_ms,
  }
}

export function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return base || 'nova-nota'
}

export function noteSnippet(body: string, maxLen = 110): string {
  const stripped = body
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#>*_`[\]()]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (stripped.length <= maxLen) return stripped
  return stripped.slice(0, maxLen).trimEnd() + '…'
}

export function countTasks(body: string): { done: number; total: number } {
  const lines = body.split(/\r?\n/)
  let inFence = false
  let fenceChar = ''
  let done = 0
  let total = 0
  const taskRe = /^\s*(?:[-*+]|\d+[.)])\s+\[([ xX])\]/

  for (const line of lines) {
    const fm = line.match(/^\s*(`{3,}|~{3,})/)
    if (fm) {
      if (!inFence) {
        inFence = true
        fenceChar = fm[1][0]
      } else if (fm[1][0] === fenceChar) {
        inFence = false
        fenceChar = ''
      }
      continue
    }
    if (inFence) continue
    const m = line.match(taskRe)
    if (m) {
      total++
      if (m[1] !== ' ') done++
    }
  }
  return { done, total }
}
