/**
 * session-cleaner 的 client 侧 RPC 封装
 * ------------------------------------------------------------------
 * 参照 im-gateway 的 config-api 模式：$mount 远程贡献后调 namespace 服务，
 * 展开 {ok, value/error} 信封。
 */

import type { ClientContext } from '@deepseek-ai/dsh-client-runtime/client'
import type { TypertRemoteContribution } from '@deepseek-ai/dsh-typert-protocol'

/** 会话摘要（与 host session-store 对齐） */
export interface SessionSummary {
  id: string
  workspaceDir: string
  dir: string
  sizeBytes: number
  mtimeMs: number
  archived: boolean
  active: boolean
  title?: string
}

/** 会话预览（弹窗用） */
export interface SessionPreview {
  id: string
  title?: string
  createdAt?: number
  cwd?: string
  messages: { role: 'user' | 'assistant'; text: string }[]
}

export interface RpcResult<T> {
  ok: boolean
  value?: T
  code?: string
  message?: string
}

export interface SessionApi {
  /** 全部会话摘要 */
  list(): Promise<RpcResult<SessionSummary[]>>
  /** 会话预览：标题 + 最近消息 */
  preview(sessionId: string): Promise<RpcResult<SessionPreview>>
  /** 真删除（调用方负责二次确认） */
  remove(sessionId: string): Promise<RpcResult<{ ok: true; removedDir: string }>>
  /** 归档（写入官方 archivedSessionIds） */
  archive(sessionId: string): Promise<RpcResult<{ ok: true }>>
  /** 恢复归档 */
  unarchive(sessionId: string): Promise<RpcResult<{ ok: true }>>
}

const PACKAGE = '@lijian-ui/dsh-session-cleaner'
const SERVICE = 'sessionCleanerRemote'

/** Identity codec — the host manifest owns strict validation. */
const identity = (value: unknown): unknown => value
const codec = (symbol: string) => ({ mode: 'strict' as const, typeSymbol: symbol, schema: { parse: identity } })

/** Wire descriptors mirroring the host contribution (src/remote.ts). */
const CONTRIBUTION: TypertRemoteContribution = {
  package: PACKAGE,
  descriptors: [
    {
      id: `${PACKAGE}#${SERVICE}/listSessions`,
      service: SERVICE,
      namespace: SERVICE,
      method: 'listSessions',
      invocation: { kind: 'direct' },
      parameters: [],
      result: codec(`${PACKAGE}#SessionList`),
    },
    {
      id: `${PACKAGE}#${SERVICE}/previewSession`,
      service: SERVICE,
      namespace: SERVICE,
      method: 'previewSession',
      invocation: { kind: 'direct' },
      parameters: [{ name: 'sessionId', wire: 'sessionId', source: 'json', codec: codec(`${PACKAGE}#SessionId`) }, { name: 'limit', wire: 'limit', source: 'json', acceptsUndefined: true, codec: codec(`${PACKAGE}#Limit`) }],
      result: codec(`${PACKAGE}#SessionPreview`),
    },
    {
      id: `${PACKAGE}#${SERVICE}/deleteSession`,
      service: SERVICE,
      namespace: SERVICE,
      method: 'deleteSession',
      invocation: { kind: 'direct' },
      parameters: [{ name: 'sessionId', wire: 'sessionId', source: 'json', codec: codec(`${PACKAGE}#SessionId`) }],
      result: codec(`${PACKAGE}#DeleteResult`),
    },
    {
      id: `${PACKAGE}#${SERVICE}/archiveSession`,
      service: SERVICE,
      namespace: SERVICE,
      method: 'archiveSession',
      invocation: { kind: 'direct' },
      parameters: [{ name: 'sessionId', wire: 'sessionId', source: 'json', codec: codec(`${PACKAGE}#SessionId`) }],
      result: codec(`${PACKAGE}#ArchiveResult`),
    },
    {
      id: `${PACKAGE}#${SERVICE}/unarchiveSession`,
      service: SERVICE,
      namespace: SERVICE,
      method: 'unarchiveSession',
      invocation: { kind: 'direct' },
      parameters: [{ name: 'sessionId', wire: 'sessionId', source: 'json', codec: codec(`${PACKAGE}#SessionId`) }],
      result: codec(`${PACKAGE}#ArchiveResult`),
    },
  ],
}

/**
 * Create the session api bound to this browser plugin's context.
 * Mounts the remote contribution once; every call awaits the mount, then
 * invokes the namespace service and unwraps the envelope.
 */
export function createSessionApi(ctx: ClientContext): SessionApi {
  const mount = ctx.remote.$mount(CONTRIBUTION)

  const call = async (
    method: 'listSessions' | 'previewSession' | 'deleteSession' | 'archiveSession' | 'unarchiveSession',
    ...args: unknown[]
  ): Promise<RpcResult<unknown>> => {
    try {
      await mount
      const remote = ctx.get(`remote.${SERVICE}`) as unknown as Record<string, (...a: unknown[]) => Promise<{ ok: boolean; value?: unknown; error?: { code?: string; message?: string } }>>
      const result = await remote[method](...args)
      if (!result.ok) {
        return { ok: false, code: result.error?.code ?? 'remote-error', message: result.error?.message ?? `${SERVICE}.${method} failed` }
      }
      return { ok: true, value: result.value }
    } catch (err) {
      return { ok: false, code: 'remote-error', message: err instanceof Error ? err.message : String(err) }
    }
  }

  return {
    list: () => call('listSessions') as Promise<RpcResult<SessionSummary[]>>,
    preview: (sessionId) => call('previewSession', sessionId, undefined) as Promise<RpcResult<SessionPreview>>,
    remove: (sessionId) => call('deleteSession', sessionId) as Promise<RpcResult<{ ok: true; removedDir: string }>>,
    archive: (sessionId) => call('archiveSession', sessionId) as Promise<RpcResult<{ ok: true }>>,
    unarchive: (sessionId) => call('unarchiveSession', sessionId) as Promise<RpcResult<{ ok: true }>>,
  }
}
