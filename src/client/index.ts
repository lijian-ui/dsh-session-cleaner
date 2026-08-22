/**
 * @lijian-ui/dsh-session-cleaner — browser half (client bundle).
 *
 * Registers ONE Settings page (`settings.section`, "会话管理", below IM 通道)
 * that lists dsh sessions with groups (全部 / 已归档 / 游离), archive/restore,
 * and a delete flow with a real-delete confirm dialog (not trash).
 *
 * MECHANISM (mirrors im-gateway): settings.section is a list slot; the
 * settings shell sorts entries by `order` into the left nav. Models=10,
 * IM 通道=20 → we use 30. Data flows through the host Typert Remote service
 * `sessionCleanerRemote` (src/remote.ts) — NOT through settings, because the
 * official API gateway refuses third-party settings namespaces.
 */
import type { ClientContext } from '@deepseek-ai/dsh-client-runtime/client'
// Type-only pulls the SlotMap merge that declares `settings.section`.
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import { SessionManagerSection } from './SessionManagerSection.ts'
import { createSessionApi } from './config-api.ts'
import { zh as clientZh, en as clientEn } from './client-i18n.ts'

/** Section identity in the Settings left-nav rail. */
const SECTION_ID = 'session-cleaner'
/** Sits below Models (10) and IM 通道 (20). */
const SECTION_ORDER = 30
/** i18n namespace — matches the plugin package name for disambiguation. */
const I18N_NS = 'session-cleaner'

/** Services this browser plugin requires (cordis fiber inject). */
export const inject = ['slots', 'locale', 'connection', 'remote']

/**
 * Mount the session management settings page.
 * @param ctx - the browser plugin context (guarded facade).
 */
export function apply(ctx: ClientContext): void {
  const api = createSessionApi(ctx)

  // Register bilingual dictionaries and bind a reactive translation function.
  ctx.effect(
    () => ctx.locale.register(I18N_NS, { zh: clientZh, en: clientEn }),
    'session-cleaner: client dictionaries',
  )
  const t = ctx.locale.bind(I18N_NS)

  // 官方归档走官方 RPC（workspace.archiveSession）：内存 + 文件都更新，
  // 官方 UI 立即隐藏（无需重启）。恢复/删除官方无 API，仍走文件层 remote。
  let officialArchive: ((sessionId: string) => Promise<boolean>) | null = null
  ctx.inject(['workspaces'], (sctx) => {
    officialArchive = async (sessionId: string): Promise<boolean> => {
      try {
        const res = await sctx.workspaces.archiveSession(sessionId)
        return res.ok === true
      } catch {
        return false
      }
    }
  })

  ctx.slots.inject('settings.section', () => ctx.slots.register({
    name: 'settings.section',
    id: SECTION_ID,
    order: SECTION_ORDER,
    label: () => t('section.label'),
    inject: () => ({
      api,
      t,
      archiveSession: (sessionId: string) => officialArchive
        ? officialArchive(sessionId)
        : api.archive(sessionId).then((r) => r.ok),
    }),
  }, SessionManagerSection))
}
