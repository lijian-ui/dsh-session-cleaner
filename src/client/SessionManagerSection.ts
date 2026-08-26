/**
 * 会话管理设置页（client half）
 * ------------------------------------------------------------------
 * 分组：全部 / 已归档 / 游离（无 workspace 归属）。
 * 操作：归档（移入已归档分组）、恢复（移出）、删除（真删除 + 二次确认弹窗）。
 * 样式走 dsh 设计 token（var(--dsw-alias-*)）自动适配明暗主题。
 */

import { createElement, useEffect, useMemo, useRef, useState } from 'react'
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots'
import { SessionApi, SessionPreview, SessionSummary } from './config-api'

// ────────────────────────── 样式（dsw token + fallback） ──────────────────────────

const page: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 12, padding: '4px 0 24px', width: '100%', minHeight: 400 }
const header: React.CSSProperties = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 0', flexShrink: 0, borderBottom: '1px solid var(--dsw-alias-border-l2)' }
const title: React.CSSProperties = { fontSize: 17, fontWeight: 500, color: 'var(--dsw-alias-label-primary)', margin: 0, whiteSpace: 'nowrap' }
const countBadge: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: 22, height: 22, padding: '0 7px', borderRadius: 999, background: 'var(--dsw-alias-bg-layer-3)', color: 'var(--dsw-alias-label-secondary)', fontSize: 11, fontWeight: 500, marginLeft: 8 }
const toolbar: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 8 }
const btnGhost: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 6, height: 30, padding: '0 12px', background: 'transparent', color: 'var(--dsw-alias-label-primary)', border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 6, fontSize: 12, cursor: 'pointer' }
const btnDanger: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 6, height: 26, padding: '0 10px', background: 'transparent', color: 'var(--dsw-alias-state-error-primary)', border: '1px solid var(--dsw-alias-state-error-primary)', borderRadius: 6, fontSize: 12, cursor: 'pointer' }
const btnDangerSolid: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 6, height: 30, padding: '0 14px', background: 'var(--dsw-alias-state-error-primary)', color: 'var(--dsw-alias-label-primary-foreground)', border: 'none', borderRadius: 6, fontSize: 12, fontWeight: 500, cursor: 'pointer' }
const btnPrimary: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 6, height: 30, padding: '0 14px', background: 'var(--dsw-alias-state-business-primary)', color: 'var(--dsw-alias-label-primary-foreground)', border: 'none', borderRadius: 6, fontSize: 12, fontWeight: 500, cursor: 'pointer' }

const tabs: React.CSSProperties = { display: 'flex', gap: 4, borderBottom: '1px solid var(--dsw-alias-border-l2)', paddingBottom: 0 }
const tabStyle: React.CSSProperties = { padding: '8px 14px', fontSize: 13, color: 'var(--dsw-alias-label-secondary)', background: 'transparent', border: 'none', borderBottom: '2px solid transparent', cursor: 'pointer' }
const tabStyleActive: React.CSSProperties = { ...tabStyle, color: 'var(--dsw-alias-state-business-primary)', borderBottomColor: 'var(--dsw-alias-state-business-primary)', fontWeight: 500 }

const list: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 6 }
const row: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', borderRadius: 8, background: 'var(--dsw-alias-bg-layer-2)', border: '1px solid var(--dsw-alias-border-l3)', cursor: 'pointer' }
const rowMain: React.CSSProperties = { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }
const rowTitle: React.CSSProperties = { fontSize: 13, fontWeight: 500, color: 'var(--dsw-alias-label-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }
const rowMeta: React.CSSProperties = { fontSize: 11, color: 'var(--dsw-alias-label-secondary)' }
const rowActions: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }
const badge: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', padding: '1px 8px', borderRadius: 999, fontSize: 10, background: 'var(--dsw-alias-bg-layer-3)', color: 'var(--dsw-alias-label-secondary)' }
const badgeArchived: React.CSSProperties = { ...badge, color: 'var(--dsw-alias-state-warning-primary)', background: 'color-mix(in srgb, var(--dsw-alias-state-warning-primary) 12%, transparent)' }
const badgeStray: React.CSSProperties = { ...badge, color: 'var(--dsw-alias-state-error-primary)', background: 'color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent)' }

const empty: React.CSSProperties = { display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '40px 24px', border: '1px dashed var(--dsw-alias-border-l3)', borderRadius: 10, background: 'var(--dsw-alias-bg-layer-1)', textAlign: 'center' }
const emptyText: React.CSSProperties = { margin: 0, fontSize: 13, color: 'var(--dsw-alias-label-secondary)' }
const errorStyle: React.CSSProperties = { fontSize: 12, lineHeight: 1.5, color: 'var(--dsw-alias-state-error-primary)', padding: '10px 14px', background: 'color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, transparent)', border: '1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 40%, transparent)', borderRadius: 8, whiteSpace: 'pre-wrap' }
const hint: React.CSSProperties = { fontSize: 12, color: 'var(--dsw-alias-label-secondary)', lineHeight: 1.6 }

// 模态（二次确认）
const modalOverlay: React.CSSProperties = { position: 'fixed', inset: 0, background: 'var(--dsw-alias-bg-mask-1)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }
const modalCard: React.CSSProperties = { width: 420, maxWidth: '86vw', background: 'var(--dsw-alias-bg-layer-3)', color: 'var(--dsw-alias-label-primary)', borderRadius: 12, boxShadow: 'var(--dsw-shadow-lv2)', padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: 12 }
const modalTitle: React.CSSProperties = { margin: 0, fontSize: 15, fontWeight: 600 }
const modalBody: React.CSSProperties = { fontSize: 13, lineHeight: 1.6, color: 'var(--dsw-alias-label-secondary)' }
const modalBodyStrong: React.CSSProperties = { fontSize: 13, lineHeight: 1.6, color: 'var(--dsw-alias-state-error-primary)', fontWeight: 500 }
const modalActions: React.CSSProperties = { display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }
const previewModalCard: React.CSSProperties = { ...modalCard, width: 560, maxHeight: '70vh', overflow: 'hidden', display: 'flex', flexDirection: 'column' }
const previewBody: React.CSSProperties = { flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8, padding: '4px 2px' }
const msgBubble: React.CSSProperties = { maxWidth: '92%', padding: '8px 12px', borderRadius: 8, fontSize: 12.5, lineHeight: 1.6, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }
const msgUser: React.CSSProperties = { ...msgBubble, alignSelf: 'flex-end', background: 'var(--dsw-alias-state-business-primary)', color: 'var(--dsw-alias-label-primary-foreground)' }
const msgAssistant: React.CSSProperties = { ...msgBubble, alignSelf: 'flex-start', background: 'var(--dsw-alias-bg-layer-3)', color: 'var(--dsw-alias-label-primary)' }
const previewMeta: React.CSSProperties = { fontSize: 11, color: 'var(--dsw-alias-label-secondary)' }

// ────────────────────────── 工具 ──────────────────────────

function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

function fmtTime(ms: number): string {
  const d = new Date(ms)
  const p = (x: number) => String(x).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

/** 会话展示名：优先标题，回退 workspace 解码 + id 短前缀 */
function fmtSessionName(s: SessionSummary): string {
  if (s.title) return s.title
  const ws = s.workspaceDir.replace(/~003A/g, ':').replace(/^--/, '').replace(/--$/, '')
  const short = s.id.length > 8 ? `${s.id.slice(0, 8)}…` : s.id
  return `${ws} / ${short}`
}

/** 格式化时间戳 */
function fmtDateTime(ms?: number): string {
  if (!ms) return '—'
  const d = new Date(ms)
  const p = (x: number) => String(x).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

type TabKey = 'all' | 'archived' | 'stray'

// ────────────────────────── 组件 ──────────────────────────

export interface SessionManagerSectionProps {
  api: SessionApi
  /** i18n translation function bound via ctx.locale.bind */
  t: TranslateNS<'session-cleaner'>
  /** 官方归档（workspace.archiveSession，即时生效）；缺省回退 remote 文件层 */
  archiveSession?: (sessionId: string) => Promise<boolean>
}

export function SessionManagerSection(props: SessionManagerSectionProps) {
  const { api, t } = props
  const [sessions, setSessions] = useState<SessionSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tab, setTab] = useState<TabKey>('all')
  const [confirmTarget, setConfirmTarget] = useState<SessionSummary | null>(null)
  const [busy, setBusy] = useState(false)
  const [previewTarget, setPreviewTarget] = useState<SessionSummary | null>(null)
  const [previewData, setPreviewData] = useState<SessionPreview | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const mountedRef = useRef(true)

  const refresh = async () => {
    setLoading(true)
    setError('')
    const res = await api.list()
    if (!mountedRef.current) return
    setLoading(false)
    if (!res.ok) {
      setError(t('error.loadFailed', { message: res.message ?? res.code ?? '' }))
      return
    }
    setSessions(res.value ?? [])
  }

  useEffect(() => {
    mountedRef.current = true
    void refresh()
    return () => {
      mountedRef.current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const filtered = useMemo(() => {
    if (tab === 'archived') return sessions.filter((s) => s.archived)
    if (tab === 'stray') return sessions.filter((s) => !s.archived && !s.active)
    return sessions
  }, [sessions, tab])

  const counts = useMemo(() => ({
    all: sessions.length,
    archived: sessions.filter((s) => s.archived).length,
    stray: sessions.filter((s) => !s.archived && !s.active).length,
  }), [sessions])

  const run = async (fn: () => Promise<{ ok: boolean; message?: string }>) => {
    if (busy) return
    setBusy(true)
    setError('')
    const res = await fn()
    setBusy(false)
    if (!res.ok) {
      setError(t('error.operationFailed', { message: res.message ?? '' }))
      return
    }
    await refresh()
  }

  const openPreview = async (s: SessionSummary) => {
    setPreviewTarget(s)
    setPreviewData(null)
    setPreviewLoading(true)
    const res = await api.preview(s.id)
    setPreviewLoading(false)
    if (res.ok) setPreviewData(res.value ?? null)
    else setError(t('error.previewFailed', { message: res.message ?? '' }))
  }

  const handleDelete = (s: SessionSummary) => {
    setConfirmTarget(s) // 打开二次确认
  }

  const confirmDelete = async () => {
    if (!confirmTarget) return
    const target = confirmTarget
    setConfirmTarget(null)
    await run(() => api.remove(target.id))
  }

  const handleArchive = (s: SessionSummary) => {
    const { archiveSession } = props
    if (archiveSession) {
      void (async () => {
        if (busy) return
        setBusy(true)
        setError('')
        const ok = await archiveSession(s.id)
        setBusy(false)
        if (!ok) setError(t('error.archiveFailed'))
        await refresh()
      })()
      return
    }
    void run(() => api.archive(s.id))
  }

  const handleUnarchive = (s: SessionSummary) => {
    void run(() => api.unarchive(s.id))
  }

  const totalBytes = useMemo(() => sessions.reduce((a, s) => a + s.sizeBytes, 0), [sessions])

  return createElement('div', { style: page },
    // 头部
    createElement('div', { style: header },
      createElement('h2', { style: title },
        t('header.title'),
        createElement('span', { style: countBadge },
          t('header.count', { count: sessions.length, size: fmtBytes(totalBytes) }),
        ),
      ),
      createElement('div', { style: toolbar },
        createElement('button', { style: btnGhost, onClick: () => void refresh(), disabled: loading },
          loading ? t('btn.loading') : t('btn.refresh'),
        ),
      ),
    ),

    // 分组 tabs
    createElement('div', { style: tabs },
      (['all', 'archived', 'stray'] as TabKey[]).map((k) =>
        createElement('button', {
          key: k,
          style: tab === k ? tabStyleActive : tabStyle,
          onClick: () => setTab(k),
        },
          k === 'all' ? t('tab.all', { count: counts.all })
            : k === 'archived' ? t('tab.archived', { count: counts.archived })
            : t('tab.stray', { count: counts.stray }),
        ),
      ),
    ),

    error ? createElement('div', { style: errorStyle }, error) : null,

    createElement('div', { style: hint },
      t('hint.text'),
    ),

    // 列表
    createElement('div', { style: list },
      filtered.map((s) =>
        createElement('div', { key: s.id, style: row, onClick: () => void openPreview(s) },
          createElement('div', { style: rowMain },
            createElement('div', { style: rowTitle }, fmtSessionName(s)),
            createElement('div', { style: rowMeta },
              `${fmtTime(s.mtimeMs)} · ${fmtBytes(s.sizeBytes)} · ${s.id}`,
            ),
          ),
          // 状态标
          s.archived
            ? createElement('span', { style: badgeArchived }, t('badge.archived'))
            : !s.active
              ? createElement('span', { style: badgeStray }, t('badge.stray'))
              : null,
          // 操作
          createElement('div', { style: rowActions, onClick: (e: { stopPropagation(): void }) => e.stopPropagation() },
            s.archived
              ? createElement('button', { style: btnGhost, onClick: () => handleUnarchive(s), disabled: busy }, t('btn.unarchive'))
              : createElement('button', { style: btnGhost, onClick: () => handleArchive(s), disabled: busy }, t('btn.archive')),
            createElement('button', { style: btnDanger, onClick: () => handleDelete(s), disabled: busy }, t('btn.delete')),
          ),
        ),
      ),
    ),

    // 空态
    !loading && filtered.length === 0
      ? createElement('div', { style: empty },
          createElement('p', { style: emptyText },
            tab === 'archived' ? t('empty.noArchived')
              : tab === 'stray' ? t('empty.noStray')
              : t('empty.noSessions'),
          ),
        )
      : null,

    // 删除二次确认模态
    confirmTarget
      ? createElement('div', { style: modalOverlay, onClick: () => setConfirmTarget(null) },
          createElement('div', { style: modalCard, onClick: (e: { stopPropagation(): void }) => e.stopPropagation() },
            createElement('h3', { style: modalTitle }, t('modal.delete.title')),
            createElement('div', { style: modalBody },
              t('modal.delete.body', { name: fmtSessionName(confirmTarget) }),
            ),
            createElement('div', { style: modalBodyStrong },
              t('modal.delete.warning'),
            ),
            createElement('div', { style: modalActions },
              createElement('button', { style: btnGhost, onClick: () => setConfirmTarget(null), disabled: busy }, t('btn.cancel')),
              createElement('button', { style: btnDangerSolid, onClick: () => void confirmDelete(), disabled: busy },
                busy ? t('btn.deleting') : t('btn.permanentDelete'),
              ),
            ),
          ),
        )
      : null,

    // 会话预览模态（点击行打开）
    previewTarget
      ? createElement('div', { style: modalOverlay, onClick: () => setPreviewTarget(null) },
          createElement('div', { style: previewModalCard, onClick: (e: { stopPropagation(): void }) => e.stopPropagation() },
            createElement('h3', { style: modalTitle }, fmtSessionName(previewTarget)),
            createElement('div', { style: previewMeta },
              t('preview.meta', {
                id: previewTarget.id,
                createdAt: fmtDateTime(previewData?.createdAt),
                size: fmtBytes(previewTarget.sizeBytes),
              }),
            ),
            createElement('div', { style: previewBody },
              previewLoading
                ? createElement('p', { style: emptyText }, t('preview.loading'))
                : previewData && previewData.messages.length > 0
                  ? previewData.messages.map((m, i) =>
                      createElement('div', {
                        key: i,
                        style: m.role === 'user' ? msgUser : msgAssistant,
                      },
                        m.text,
                      ),
                    )
                  : createElement('p', { style: emptyText }, t('preview.empty')),
            ),
            createElement('div', { style: modalActions },
              createElement('button', {
                style: btnDanger,
                onClick: () => {
                  setPreviewTarget(null)
                  handleDelete(previewTarget)
                },
              }, t('btn.deleteSession')),
              createElement('button', { style: btnGhost, onClick: () => setPreviewTarget(null) }, t('btn.close')),
            ),
          ),
        )
      : null,
  )
}
