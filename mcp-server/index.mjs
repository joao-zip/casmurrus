#!/usr/bin/env node
/**
 * Casmurrus MCP Server (stdio JSON-RPC 2.0, zero external dependencies).
 * Gives AI assistants offline read/write access to your Casmurrus Markdown notes.
 */

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import readline from 'node:readline'

const PROTOCOL_VERSION = '2024-11-05'
const SERVER_INFO = { name: 'casmurrus-mcp', version: '1.0.0' }
const VALID_STATUSES = ['none', 'active', 'onHold', 'completed', 'dropped']

// ---------------------------------------------------------------------------
// Workspace resolution (matches src-tauri/src/lib.rs)
// ---------------------------------------------------------------------------

function resolveConfigFile() {
  const home = os.homedir()
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming')
    return path.join(appData, 'dev.casmurrus.app', 'workspace.json')
  }
  if (process.platform === 'darwin') {
    return path.join(home, 'Library', 'Application Support', 'dev.casmurrus.app', 'workspace.json')
  }
  const xdg = process.env.XDG_CONFIG_HOME || path.join(home, '.config')
  return path.join(xdg, 'dev.casmurrus.app', 'workspace.json')
}

function defaultWorkspaceDir() {
  if (process.env.CASMURRUS_DIR) {
    return path.resolve(process.env.CASMURRUS_DIR)
  }
  const cfgPath = resolveConfigFile()
  try {
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8'))
      if (parsed && typeof parsed.root === 'string' && parsed.root.trim()) {
        return path.resolve(parsed.root.trim())
      }
    }
  } catch {
    // ignore malformed config and fall back to default
  }
  const home = os.homedir()
  const ptDocs = path.join(home, 'Documentos', 'Casmurrus')
  const enDocs = path.join(home, 'Documents', 'Casmurrus')
  if (fs.existsSync(ptDocs)) return ptDocs
  if (fs.existsSync(enDocs)) return enDocs
  return ptDocs
}

function resolveSafePath(root, rel) {
  const normalized = rel.replace(/\\/g, '/').replace(/^\/+/, '')
  const resolved = path.resolve(root, normalized)
  const rootResolved = path.resolve(root)
  if (resolved !== rootResolved && !resolved.startsWith(rootResolved + path.sep)) {
    throw new Error('Caminho fora do workspace não é permitido.')
  }
  return resolved
}

// ---------------------------------------------------------------------------
// Frontmatter helpers (matches src/lib/frontmatter.ts)
// ---------------------------------------------------------------------------

function slugify(input) {
  return (
    String(input || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'nova-nota'
  )
}

function extractHeadingTitle(body, fallbackSlug) {
  const lines = body.split(/\r?\n/)
  for (const line of lines) {
    const m = line.match(/^#{1,6}\s+(.+)$/)
    if (m) return m[1].trim()
  }
  const first = lines.find((l) => l.trim().length > 0)
  if (first) return first.trim().slice(0, 60)
  return fallbackSlug.replace(/[-_]/g, ' ')
}

function parseTags(raw) {
  if (!raw) return []
  const trimmed = raw.trim()
  const inner =
    trimmed.startsWith('[') && trimmed.endsWith(']') ? trimmed.slice(1, -1) : trimmed
  return inner
    .split(',')
    .map((t) => t.trim().replace(/^['"]|['"]$/g, ''))
    .filter(Boolean)
}

function parseFrontmatter(raw, fallbackSlug, mtimeMs) {
  const iso = new Date(mtimeMs || Date.now()).toISOString()
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/)
  if (!m) {
    return {
      meta: {
        title: extractHeadingTitle(raw, fallbackSlug),
        status: 'none',
        tags: [],
        pinned: false,
        createdAt: iso,
        updatedAt: iso,
      },
      body: raw,
    }
  }
  const fields = {}
  for (const line of m[1].split(/\r?\n/)) {
    const idx = line.indexOf(':')
    if (idx === -1) continue
    const key = line.slice(0, idx).trim()
    const val = line.slice(idx + 1).trim()
    if (key) fields[key] = val
  }
  const rawStatus = (fields.status || '').replace(/^['"]|['"]$/g, '').trim()
  const status = VALID_STATUSES.includes(rawStatus) ? rawStatus : 'none'
  const pinnedRaw = (fields.pinned || '').trim().toLowerCase()
  const body = m[2]
  return {
    meta: {
      title:
        (fields.title || '').replace(/^['"]|['"]$/g, '').trim() ||
        extractHeadingTitle(body, fallbackSlug),
      status,
      tags: parseTags(fields.tags),
      pinned: pinnedRaw === 'true' || pinnedRaw === 'yes' || pinnedRaw === '1',
      createdAt: (fields.createdAt || '').replace(/^['"]|['"]$/g, '') || iso,
      updatedAt: (fields.updatedAt || '').replace(/^['"]|['"]$/g, '') || iso,
    },
    body,
  }
}

function serializeNote(meta, body) {
  const title = String(meta.title || 'Sem título').replace(/\r?\n/g, ' ').trim()
  const tags = `[${(meta.tags || []).map((t) => String(t).trim()).filter(Boolean).join(', ')}]`
  const header = [
    '---',
    `title: ${title}`,
    `status: ${VALID_STATUSES.includes(meta.status) ? meta.status : 'none'}`,
    `tags: ${tags}`,
    `pinned: ${meta.pinned ? 'true' : 'false'}`,
    `createdAt: ${meta.createdAt}`,
    `updatedAt: ${meta.updatedAt}`,
    '---',
    '',
  ].join('\n')
  return header + String(body || '').replace(/^\r?\n/, '')
}

// ---------------------------------------------------------------------------
// Workspace reading
// ---------------------------------------------------------------------------

function walkNotes(root, dir = root, out = []) {
  if (!fs.existsSync(dir)) return out
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      walkNotes(root, full, out)
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
      const rel = path.relative(root, full).split(path.sep).join('/')
      const parts = rel.split('/')
      const file = parts.pop()
      const notebook = parts.join('/')
      const slug = file.replace(/\.md$/i, '')
      const stat = fs.statSync(full)
      const raw = fs.readFileSync(full, 'utf8')
      const { meta, body } = parseFrontmatter(raw, slug, stat.mtimeMs)
      out.push({ id: rel, notebook, slug, meta, body, modifiedMs: stat.mtimeMs })
    }
  }
  return out
}

function getAllNotes() {
  const root = defaultWorkspaceDir()
  const notes = walkNotes(root)
  notes.sort((a, b) => {
    if (a.meta.pinned !== b.meta.pinned) return a.meta.pinned ? -1 : 1
    return b.modifiedMs - a.modifiedMs
  })
  return { root, notes }
}

// ---------------------------------------------------------------------------
// MCP Tool Definitions
// ---------------------------------------------------------------------------

const TOOLS = [
  {
    name: 'list_notes',
    description: 'Lista notas do workspace local do Casmurrus com filtros opcionais.',
    inputSchema: {
      type: 'object',
      properties: {
        notebook: { type: 'string', description: 'Filtrar por notebook (ex.: Projetos ou Estudos/Rust)' },
        status: { type: 'string', enum: VALID_STATUSES, description: 'Filtrar por status da nota' },
        tag: { type: 'string', description: 'Filtrar por tag (sem #)' },
        pinned: { type: 'boolean', description: 'Se true, retorna apenas notas fixadas' },
      },
    },
  },
  {
    name: 'search_notes',
    description: 'Busca textual completa em títulos, corpo, tags e notebooks das notas do Casmurrus.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Termo de busca' },
        limit: { type: 'number', description: 'Máximo de resultados (padrão 15)' },
      },
      required: ['query'],
    },
  },
  {
    name: 'read_note',
    description: 'Lê o conteúdo completo e metadados de uma nota pelo seu id (caminho relativo .md).',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'ID relativo da nota (ex.: Projetos/roadmap-do-mvp.md)' },
      },
      required: ['id'],
    },
  },
  {
    name: 'create_note',
    description: 'Cria uma nova nota Markdown (.md) com frontmatter YAML no workspace do Casmurrus.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Título da nota' },
        body: { type: 'string', description: 'Corpo em Markdown' },
        notebook: { type: 'string', description: 'Notebook opcional (cria a pasta se não existir)' },
        status: { type: 'string', enum: VALID_STATUSES },
        tags: { type: 'array', items: { type: 'string' } },
        pinned: { type: 'boolean' },
      },
      required: ['title'],
    },
  },
  {
    name: 'update_note',
    description: 'Atualiza título, corpo, status, tags ou pin de uma nota existente.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'ID relativo da nota' },
        title: { type: 'string' },
        body: { type: 'string' },
        status: { type: 'string', enum: VALID_STATUSES },
        tags: { type: 'array', items: { type: 'string' } },
        pinned: { type: 'boolean' },
      },
      required: ['id'],
    },
  },
  {
    name: 'append_task',
    description: 'Adiciona um item de tarefa (- [ ] ...) ao final de uma nota.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'ID relativo da nota' },
        task: { type: 'string', description: 'Texto da tarefa' },
      },
      required: ['id', 'task'],
    },
  },
]

function callTool(name, args = {}) {
  const { root, notes } = getAllNotes()

  if (name === 'list_notes') {
    const filtered = notes.filter((n) => {
      if (args.notebook) {
        const target = args.notebook.trim()
        if (n.notebook !== target && !n.notebook.startsWith(`${target}/`)) return false
      }
      if (args.status && n.meta.status !== args.status) return false
      if (args.tag && !n.meta.tags.includes(String(args.tag).replace(/^#/, '').toLowerCase())) {
        return false
      }
      if (args.pinned === true && !n.meta.pinned) return false
      return true
    })
    return {
      workspace: root,
      count: filtered.length,
      notes: filtered.map((n) => ({
        id: n.id,
        title: n.meta.title,
        notebook: n.notebook,
        status: n.meta.status,
        tags: n.meta.tags,
        pinned: n.meta.pinned,
        updatedAt: n.meta.updatedAt,
      })),
    }
  }

  if (name === 'search_notes') {
    const q = String(args.query || '').trim().toLowerCase()
    const limit = typeof args.limit === 'number' && args.limit > 0 ? args.limit : 15
    const hits = notes
      .filter(
        (n) =>
          n.meta.title.toLowerCase().includes(q) ||
          n.body.toLowerCase().includes(q) ||
          n.notebook.toLowerCase().includes(q) ||
          n.meta.tags.some((t) => t.toLowerCase().includes(q))
      )
      .slice(0, limit)
      .map((n) => ({
        id: n.id,
        title: n.meta.title,
        notebook: n.notebook,
        status: n.meta.status,
        tags: n.meta.tags,
        snippet: n.body.replace(/\s+/g, ' ').trim().slice(0, 180),
      }))
    return { query: args.query, count: hits.length, results: hits }
  }

  if (name === 'read_note') {
    const id = String(args.id || '').trim()
    const full = resolveSafePath(root, id)
    if (!fs.existsSync(full)) throw new Error(`Nota não encontrada: ${id}`)
    const stat = fs.statSync(full)
    const raw = fs.readFileSync(full, 'utf8')
    const slug = path.basename(full, '.md')
    const { meta, body } = parseFrontmatter(raw, slug, stat.mtimeMs)
    return { id, ...meta, body }
  }

  if (name === 'create_note') {
    const title = String(args.title || '').trim()
    if (!title) throw new Error('O campo title é obrigatório.')
    const nb = String(args.notebook || '').trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
    let slug = slugify(title)
    let id = nb ? `${nb}/${slug}.md` : `${slug}.md`
    let full = resolveSafePath(root, id)
    if (fs.existsSync(full)) {
      slug = `${slug}-${Date.now().toString(36).slice(-4)}`
      id = nb ? `${nb}/${slug}.md` : `${slug}.md`
      full = resolveSafePath(root, id)
    }
    fs.mkdirSync(path.dirname(full), { recursive: true })
    const now = new Date().toISOString()
    const meta = {
      title,
      status: VALID_STATUSES.includes(args.status) ? args.status : 'active',
      tags: Array.isArray(args.tags)
        ? args.tags.map((t) => String(t).replace(/^#/, '').toLowerCase()).filter(Boolean)
        : [],
      pinned: Boolean(args.pinned),
      createdAt: now,
      updatedAt: now,
    }
    const body = typeof args.body === 'string' ? args.body : `# ${title}\n\n`
    fs.writeFileSync(full, serializeNote(meta, body), 'utf8')
    return { created: true, id, ...meta }
  }

  if (name === 'update_note') {
    const id = String(args.id || '').trim()
    const full = resolveSafePath(root, id)
    if (!fs.existsSync(full)) throw new Error(`Nota não encontrada: ${id}`)
    const stat = fs.statSync(full)
    const raw = fs.readFileSync(full, 'utf8')
    const slug = path.basename(full, '.md')
    const parsed = parseFrontmatter(raw, slug, stat.mtimeMs)
    const meta = {
      ...parsed.meta,
      title: typeof args.title === 'string' ? args.title : parsed.meta.title,
      status:
        typeof args.status === 'string' && VALID_STATUSES.includes(args.status)
          ? args.status
          : parsed.meta.status,
      tags: Array.isArray(args.tags)
        ? args.tags.map((t) => String(t).replace(/^#/, '').toLowerCase()).filter(Boolean)
        : parsed.meta.tags,
      pinned: typeof args.pinned === 'boolean' ? args.pinned : parsed.meta.pinned,
      updatedAt: new Date().toISOString(),
    }
    const body = typeof args.body === 'string' ? args.body : parsed.body
    fs.writeFileSync(full, serializeNote(meta, body), 'utf8')
    return { updated: true, id, ...meta }
  }

  if (name === 'append_task') {
    const id = String(args.id || '').trim()
    const task = String(args.task || '').trim()
    if (!task) throw new Error('O texto da tarefa não pode ser vazio.')
    const full = resolveSafePath(root, id)
    if (!fs.existsSync(full)) throw new Error(`Nota não encontrada: ${id}`)
    const stat = fs.statSync(full)
    const raw = fs.readFileSync(full, 'utf8')
    const slug = path.basename(full, '.md')
    const parsed = parseFrontmatter(raw, slug, stat.mtimeMs)
    const needsNl = parsed.body.length > 0 && !parsed.body.endsWith('\n')
    const nextBody = `${parsed.body}${needsNl ? '\n' : ''}- [ ] ${task}\n`
    const meta = { ...parsed.meta, updatedAt: new Date().toISOString() }
    fs.writeFileSync(full, serializeNote(meta, nextBody), 'utf8')
    return { appended: true, id, task }
  }

  throw new Error(`Ferramenta desconhecida: ${name}`)
}

// ---------------------------------------------------------------------------
// stdio JSON-RPC 2.0 Transport
// ---------------------------------------------------------------------------

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n')
}

function handleMessage(msg) {
  if (!msg || typeof msg !== 'object') return
  const { id, method, params } = msg

  // Notifications have no id
  if (id === undefined || id === null) return

  if (method === 'initialize') {
    send({
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: SERVER_INFO,
      },
    })
    return
  }

  if (method === 'ping') {
    send({ jsonrpc: '2.0', id, result: {} })
    return
  }

  if (method === 'tools/list') {
    send({ jsonrpc: '2.0', id, result: { tools: TOOLS } })
    return
  }

  if (method === 'tools/call') {
    try {
      const data = callTool(params?.name, params?.arguments || {})
      send({
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
        },
      })
    } catch (err) {
      send({
        jsonrpc: '2.0',
        id,
        result: {
          isError: true,
          content: [{ type: 'text', text: err instanceof Error ? err.message : String(err) }],
        },
      })
    }
    return
  }

  send({
    jsonrpc: '2.0',
    id,
    error: { code: -32601, message: `Método não suportado: ${method}` },
  })
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity })
rl.on('line', (line) => {
  const trimmed = line.trim()
  if (!trimmed) return
  try {
    handleMessage(JSON.parse(trimmed))
  } catch (err) {
    send({
      jsonrpc: '2.0',
      id: null,
      error: { code: -32700, message: `JSON inválido: ${err.message}` },
    })
  }
})
