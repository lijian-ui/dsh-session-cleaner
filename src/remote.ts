/**
 * session-cleaner 的 Typert Remote 服务（host 面）
 * ------------------------------------------------------------------
 * 参照 im-gateway 的 remote 模式：CONTRIBUTION 声明 wire 契约（invocations），
 * TypertRemoteService 实现方法。client 半通过 `ctx.remote` 调用。
 */

import { Context } from '@deepseek-ai/cordis'
import { TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol'
import type { TypertSchema } from '@deepseek-ai/dsh-typert-protocol'
import type { TypertRegistry } from '@deepseek-ai/dsh-typert-registry'
import type { TypertContribution } from '@deepseek-ai/dsh-typert-registry/types'
import { deleteSession, archiveSession, unarchiveSession, listSessions, previewSession } from './session-store'

const SERVICE = 'sessionCleanerRemote'
const PACKAGE = '@lijian-ui/dsh-session-cleaner'

const codec = (typeSymbol: string) => ({ mode: 'strict' as const, typeSymbol, schema: { parse: (v: unknown) => v } as TypertSchema })

/** string 参数 schema：会话 id 必须是非空字符串 */
const idSchema: TypertSchema = {
  parse(value: unknown): unknown {
    if (typeof value !== 'string' || value.trim() === '') throw new Error('sessionId must be a non-empty string')
    return value
  },
}

/**
 * 注册到 `ctx.typert` 的 host 面契约。
 * face: 'host' + invocations（client 侧的 $mount 贡献则带 descriptors）。
 */
const CONTRIBUTION = {
  package: PACKAGE,
  face: 'host' as const,
  schemas: [],
  invocations: [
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
  model: { services: [], events: [], objects: [] },
} as unknown as TypertContribution

/**
 * Remote 服务实现。构造时注册 `sessionCleanerRemote` cordis 服务，
 * 上面的贡献让 API gateway 能分发四个方法。
 */
class SessionCleanerApi extends TypertRemoteService {
  constructor(ctx: Context) {
    super(ctx, SERVICE)
  }

  /** 全部会话摘要（文件层扫描 + 归档/归属状态） */
  listSessions(): ReturnType<typeof listSessions> {
    return listSessions()
  }

  /** 会话预览：标题 + 最近消息文本 */
  previewSession(sessionId: string, limit?: number): ReturnType<typeof previewSession> {
    return previewSession(sessionId, limit)
  }

  /** 真删除（调用方必须已二次确认） */
  deleteSession(sessionId: string): ReturnType<typeof deleteSession> {
    return deleteSession(sessionId)
  }

  /** 归档（写入官方 archivedSessionIds 集合） */
  archiveSession(sessionId: string): ReturnType<typeof archiveSession> {
    return archiveSession(sessionId)
  }

  /** 恢复归档 */
  unarchiveSession(sessionId: string): ReturnType<typeof unarchiveSession> {
    return unarchiveSession(sessionId)
  }
}

/** 注册 remote 服务 + typert 契约（对齐 im-gateway：effect 内取 typert 并 register） */
export function registerSessionCleanerRemote(ctx: Context): void {
  new SessionCleanerApi(ctx)
  ctx.effect(
    // The cordis Context merge declares only the narrow TypertRegistryContract;
    // the live service is the full TypertRegistry class (register() included).
    () => (ctx.get('typert') as TypertRegistry).register(CONTRIBUTION),
    'session-cleaner: typert contribution',
  )
}
