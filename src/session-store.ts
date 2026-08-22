/**
 * 会话存储层（session-cleaner host half）
 * ------------------------------------------------------------------
 * 直接操作 dsh 官方文件层（无需官方 API）：
 *
 *   sessions 树：  ~/.dsh/sessions/<encoded-workspace>/<sessionId>/session.jsonl.zstd
 *   workspace 状态：~/.dsh/storages/workspace.json
 *                    - global.archivedSessionIds   ← 归档状态（与官方 UI 共享）
 *                    - tables.workspaces[*].sessionIds ← 会话归属
 *   projcache：    ~/.dsh/storages/session_projcache.json（删除时必须清，否则旧投影残留）
 *
 * 删除 = 三处清理：session 目录 + projcache + workspace.json（sessionIds/archivedSessionIds）。
 * 归档/恢复 = 读写 workspace.json 的 global.archivedSessionIds（单真相源与官方打通）。
 *
 * ⚠️ 已知边界：归档/恢复直接改文件，host 内存态不会热更新——插件页面以文件为准（准确），
 * 官方 UI 的隐藏/恢复在 dsh 重启后同步。删除同理（已删除的会话从文件层消失，官方 UI
 * 重启后不再列出）。
 */

import * as fs from 'fs'
import * as path from 'path'
import { homedir } from 'os'
import { zstdDecompressSync } from 'node:zlib'

/** 会话摘要（客户端渲染用） */
export interface SessionSummary {
  id: string
  /** 所属 workspace 目录名（编码态，如 --C-Project-dsh-desktop--） */
  workspaceDir: string
  /** 会话目录绝对路径 */
  dir: string
  /** 日志文件大小（字节） */
  sizeBytes: number
  /** 最后修改时间（ms） */
  mtimeMs: number
  /** 是否在官方归档集合（archivedSessionIds） */
  archived: boolean
  /** 是否归属某个 workspace 的 sessionIds（否则为游离/孤儿） */
  active: boolean
  /** 会话标题（session/title 事件；可能为空） */
  title?: string
}

/** 会话预览（弹窗用） */
export interface SessionPreview {
  id: string
  title?: string
  createdAt?: number
  cwd?: string
  /** 最近消息（按时间正序），每条约 200 字截断 */
  messages: { role: 'user' | 'assistant'; text: string }[]
}

/** workspace.json 的结构（只取用到的字段） */
interface WorkspaceState {
  unit?: unknown
  global?: { initialized?: boolean; workspaceIds?: string[]; archivedSessionIds?: string[] }
  tables?: { workspaces?: Record<string, { path?: string; title?: string; sessionIds?: string[]; createdAt?: string; updatedAt?: string }> }
}

/**
 * dsh 会话 ID ↔ 文件系统目录名 编解码（与 dsh-session-persistence-jsonl 的 encodeSegment 对齐）。
 * dsh 把 sessionId 中的非 [A-Za-z0-9._-] 字符编码为 ~XXXX（charCode 的 4 位十六进制大写）。
 * 例如 `im:qq-s5ey:c2c:...` → `im~003Aqq-s5ey~003Ac2c~003A...`。
 * session-cleaner 扫描文件系统得到编码后的目录名，需要解码回原始 ID 才能与 workspace.json 的 sessionIds 匹配。
 */
function encodeSegment(raw: string): string {
  if (raw.length === 0) return raw
  if (raw === '.') return '~002E'
  if (raw === '..') return '~002E~002E'
  let out = ''
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i)
    const ch = String.fromCharCode(code)
    if (ch !== '~' && /^[A-Za-z0-9._-]$/.test(ch)) out += ch
    else out += '~' + code.toString(16).toUpperCase().padStart(4, '0')
  }
  return out
}

function decodeSegment(encoded: string): string {
  let out = ''
  for (let i = 0; i < encoded.length; ) {
    if (encoded[i] === '~' && i + 5 <= encoded.length) {
      const hex = encoded.slice(i + 1, i + 5)
      if (/^[0-9A-Fa-f]{4}$/.test(hex)) {
        out += String.fromCharCode(parseInt(hex, 16))
        i += 5
        continue
      }
    }
    out += encoded[i]
    i++
  }
  return out
}

/** dsh 用户数据目录（与桌面壳 buildDshEnv 的 DSH_HOME 保持一致） */
export function dshHome(): string {
  return process.env.DSH_HOME ?? path.join(homedir(), '.dsh')
}

function sessionsRoot(): string {
  return path.join(dshHome(), 'sessions')
}

function workspaceFile(): string {
  return path.join(dshHome(), 'storages', 'workspace.json')
}

function projcacheFile(): string {
  return path.join(dshHome(), 'storages', 'session_projcache.json')
}

/** 原子写 JSON（先写 .tmp 再 rename，避免半写损坏） */
function writeJsonAtomic(file: string, data: unknown): void {
  const tmp = `${file}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8')
  fs.renameSync(tmp, file)
}

/** 剔除值为 undefined 的字段（typert 边界校验拒绝非 JSON-safe 值） */
function stripUndefined<T extends object>(obj: T): T {
  const out = {} as Record<string, unknown>
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v
  }
  return out as T
}

/** 读 JSON（缺失/损坏返回默认值，不抛错） */
function readJson<T>(file: string, fallback: T): T {
  try {
    if (!fs.existsSync(file)) return fallback
    return JSON.parse(fs.readFileSync(file, 'utf-8')) as T
  } catch {
    return fallback
  }
}

/** 读 workspace 状态 */
function readWorkspace(): WorkspaceState {
  return readJson<WorkspaceState>(workspaceFile(), {})
}

/** 读 archivedSessionIds 集合 */
function readArchived(): Set<string> {
  const ws = readWorkspace()
  return new Set(ws.global?.archivedSessionIds ?? [])
}

/** 写 archivedSessionIds 集合（保留其他字段原样） */
function writeArchived(archived: Set<string>): void {
  const ws = readWorkspace()
  ws.global = { ...(ws.global ?? {}), archivedSessionIds: [...archived] }
  writeJsonAtomic(workspaceFile(), ws)
}

/**
 * 扫描全部 session（文件层权威）。
 * 遍历 ~/.dsh/sessions/<workspace>/<sessionId>/，结合 workspace.json 标注状态。
 */
export function listSessions(): SessionSummary[] {
  const root = sessionsRoot()
  const out: SessionSummary[] = []
  if (!fs.existsSync(root)) return out

  const archived = readArchived()
  const ws = readWorkspace()
  // workspace 目录名 → 该 workspace 的 sessionIds（用于 active 判断）
  const activeIds = new Set<string>()
  for (const w of Object.values(ws.tables?.workspaces ?? {})) {
    for (const id of w.sessionIds ?? []) activeIds.add(id)
  }

  for (const workspaceDir of fs.readdirSync(root, { withFileTypes: true })) {
    if (!workspaceDir.isDirectory()) continue
    const wsPath = path.join(root, workspaceDir.name)
    for (const entry of fs.readdirSync(wsPath, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      const dir = path.join(wsPath, entry.name)
      const logFile = path.join(dir, 'session.jsonl.zstd')
      if (!fs.existsSync(logFile)) continue
      let sizeBytes = 0
      let mtimeMs = 0
      try {
        const st = fs.statSync(logFile)
        sizeBytes = st.size
        mtimeMs = st.mtimeMs
      } catch {
        continue
      }
      out.push(stripUndefined({
        id: decodeSegment(entry.name),
        workspaceDir: workspaceDir.name,
        dir,
        sizeBytes,
        mtimeMs,
        archived: archived.has(decodeSegment(entry.name)),
        active: activeIds.has(decodeSegment(entry.name)),
        title: readSessionTitle(logFile),
      }))
    }
  }

  // 按 mtime 倒序（最近使用的在前）
  out.sort((a, b) => b.mtimeMs - a.mtimeMs)
  return out
}

/** 从 workspace.json 的 sessionIds 里移除一个 id（若存在） */
function removeFromWorkspaceSessionIds(id: string): void {
  const ws = readWorkspace()
  let changed = false
  for (const w of Object.values(ws.tables?.workspaces ?? {})) {
    if (w.sessionIds && w.sessionIds.includes(id)) {
      w.sessionIds = w.sessionIds.filter((x) => x !== id)
      changed = true
    }
  }
  if (changed) writeJsonAtomic(workspaceFile(), ws)
}

/** 从 projcache 里移除一个 session 的投影（嵌套结构，深度清理） */
function removeFromProjcache(id: string): void {
  const file = projcacheFile()
  if (!fs.existsSync(file)) return
  const data = readJson<unknown>(file, null)
  if (data === null) return
  const encodedId = encodeSegment(id)
  const walk = (o: unknown): boolean => {
    if (!o || typeof o !== 'object') return false
    let changed = false
    for (const k of Object.keys(o as Record<string, unknown>)) {
      if (String(k).includes(id) || String(k).includes(encodedId)) {
        delete (o as Record<string, unknown>)[k]
        changed = true
        continue
      }
      if (walk((o as Record<string, unknown>)[k])) changed = true
    }
    return changed
  }
  if (walk(data)) writeJsonAtomic(file, data)
}

/**
 * 真删除会话（不可恢复，调用方必须已二次确认）：
 * ① 删会话目录；② 清 projcache；③ 清 workspace.json（sessionIds + archivedSessionIds）。
 * 返回已删除的目录路径。
 */
export function deleteSession(id: string): { ok: true; removedDir: string } {
  // 定位目录：优先扫 sessions 树（文件层权威），删不到则报错
  const root = sessionsRoot()
  const encodedId = encodeSegment(id)
  let target: string | null = null
  if (fs.existsSync(root)) {
    for (const workspaceDir of fs.readdirSync(root, { withFileTypes: true })) {
      if (!workspaceDir.isDirectory()) continue
      const dir = path.join(root, workspaceDir.name, encodedId)
      if (fs.existsSync(path.join(dir, 'session.jsonl.zstd'))) {
        target = dir
        break
      }
    }
  }
  if (!target) throw new Error(`session ${id} 不存在（文件层未找到）`)

  fs.rmSync(target, { recursive: true, force: true })

  // 关联清理
  removeFromProjcache(id)
  removeFromWorkspaceSessionIds(id)
  const archived = readArchived()
  if (archived.has(id)) {
    archived.delete(id)
    writeArchived(archived)
  }

  return { ok: true, removedDir: target }
}

/** 归档会话（写入官方 archivedSessionIds 集合，官方 UI 重启后同步隐藏） */
export function archiveSession(id: string): { ok: true } {
  const archived = readArchived()
  archived.add(id)
  writeArchived(archived)
  return { ok: true }
}

/** 恢复归档会话（从官方 archivedSessionIds 集合移除） */
export function unarchiveSession(id: string): { ok: true } {
  const archived = readArchived()
  if (archived.delete(id)) writeArchived(archived)
  return { ok: true }
}

// ────────────────────────── 日志读取（标题 / 预览） ──────────────────────────

/**
 * 多帧 zstd 解码：dsh 的 session 日志每次追加写一个独立 zstd 帧
 * （文件里多个 magic 头），Node 的 zstdDecompressSync 只解第一帧——
 * 必须按 magic 位置逐帧解压拼接。
 */
function zstdDecompressAll(input: Buffer): Buffer {
  const magic = Buffer.from([0x28, 0xb5, 0x2f, 0xfd])
  const chunks: Buffer[] = []
  let start = 0
  while (start < input.length) {
    const idx = input.indexOf(magic, start)
    if (idx === -1) break
    const next = input.indexOf(magic, idx + 4)
    const end = next === -1 ? input.length : next
    try {
      chunks.push(zstdDecompressSync(input.subarray(idx, end)))
    } catch {
      /* skip corrupt frame */
    }
    start = end
  }
  if (chunks.length === 0) return zstdDecompressSync(input)
  return Buffer.concat(chunks)
}

/** 解压 session.jsonl.zstd 返回文本行（失败返回 null） */
function readSessionLines(logFile: string): string[] | null {
  try {
    if (!fs.existsSync(logFile)) return null
    const raw = zstdDecompressAll(fs.readFileSync(logFile))
    return raw.toString('utf8').split('\n').filter(Boolean)
  } catch {
    return null
  }
}

/** 从日志行提取最后一个 session/title 事件的标题 */
function extractTitle(lines: string[]): string | undefined {
  let title: string | undefined
  for (const line of lines) {
    if (!line.includes('session/title')) continue
    try {
      const event = JSON.parse(line) as { type?: string; data?: { title?: string } }
      if (event.type === 'session/title' && event.data?.title) title = event.data.title
    } catch {
      /* skip malformed lines */
    }
  }
  return title
}

/** 从日志行提取 header（第一行 session 元数据） */
function extractHeader(lines: string[]): { createdAt?: number; cwd?: string } | undefined {
  try {
    const header = JSON.parse(lines[0] ?? '{}') as { type?: string; createdAt?: number; cwd?: string }
    if (header.type !== 'session') return undefined
    return { createdAt: header.createdAt, cwd: header.cwd }
  } catch {
    return undefined
  }
}

/** 从消息事件提取纯文本（宽容解析各种 content 形态） */
function messageText(message: unknown): string {
  if (typeof message === 'string') return message
  if (!message || typeof message !== 'object') return ''
  const m = message as Record<string, unknown>
  const content = m['content']
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === 'string') return part
        if (part && typeof part === 'object') {
          const p = part as Record<string, unknown>
          if (p['type'] === 'text' && typeof p['text'] === 'string') return p['text']
          if (typeof p['text'] === 'string') return p['text']
        }
        return ''
      })
      .filter(Boolean)
      .join('\n')
  }
  return ''
}

/** 截断到 ~max 字符（保留首部） */
function truncate(text: string, max = 200): string {
  if (text.length <= max) return text
  return text.slice(0, max) + '…'
}

/** 读取会话标题（不存在返回 undefined） */
function readSessionTitle(logFile: string): string | undefined {
  const lines = readSessionLines(logFile)
  if (!lines) return undefined
  return extractTitle(lines)
}

/**
 * 读取会话预览：header 元数据 + 最近 N 条用户/助手消息文本。
 * 找不到文件抛错（调用方转 RPC 错误）。
 */
export function previewSession(id: string, limit = 12): SessionPreview {
  const root = sessionsRoot()
  const encodedId = encodeSegment(id)
  let logFile: string | null = null
  if (fs.existsSync(root)) {
    for (const workspaceDir of fs.readdirSync(root, { withFileTypes: true })) {
      if (!workspaceDir.isDirectory()) continue
      const candidate = path.join(root, workspaceDir.name, encodedId, 'session.jsonl.zstd')
      if (fs.existsSync(candidate)) {
        logFile = candidate
        break
      }
    }
  }
  if (!logFile) throw new Error(`session ${id} 不存在（文件层未找到）`)

  const lines = readSessionLines(logFile)
  if (!lines) throw new Error(`session ${id} 日志读取失败（可能损坏）`)

  const header = extractHeader(lines)
  const messages: SessionPreview['messages'] = []
  for (const line of lines.slice(1)) {
    try {
      const event = JSON.parse(line) as { type?: string; data?: unknown }
      if (event.type === 'user/message') {
        const text = messageText(event.data)
        if (text.trim()) messages.push({ role: 'user', text: truncate(text) })
      } else if (event.type === 'assistant/message') {
        const data = event.data as { message?: unknown } | undefined
        const text = messageText(data?.message)
        if (text.trim()) messages.push({ role: 'assistant', text: truncate(text) })
      }
    } catch {
      /* skip malformed lines */
    }
  }
  return stripUndefined({
    id,
    title: extractTitle(lines),
    createdAt: header?.createdAt,
    cwd: header?.cwd,
    messages: messages.slice(-limit),
  })
}
