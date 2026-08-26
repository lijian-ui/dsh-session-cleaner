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
// Type-only pulls the Context.locale merge (the locale domain owns that service's type home).
import type {} from '@deepseek-ai/dsh-client-locale/client'
import { SessionManagerSection } from './SessionManagerSection.ts'
import { createSessionApi } from './config-api.ts'
import { zh as clientZh, en as clientEn } from './client-i18n.ts'

/** Section identity in the Settings left-nav rail. */
const SECTION_ID = 'session-cleaner'
/** Sits below Models (10) and IM 通道 (20). */
const SECTION_ORDER = 30
/** i18n namespace — matches the plugin package name for disambiguation. */
const I18N_NS = 'session-cleaner'

// Register this plugin's dictionary keys in the locale namespace map so
// ctx.locale.register/bind accept the namespace key.
declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    'session-cleaner': keyof typeof clientZh
  }
}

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
        // 官方签名收 branded SessionId；此处仅转发既有会话 id 字符串。
        await (sctx.workspaces.archiveSession as unknown as (id: string) => Promise<void>)(sessionId)
        return true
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

  // 导航图标补丁：官方设置外壳（dsh-client-ui-settings-general）的 navIcon() 按
  // section id 硬编码映射，未识别的 id 一律回退到齿轮，且未提供图标扩展点。
  // 故监听 DOM，将「会话管理」导航项的齿轮替换为官方图标库同款 IconNewChatOutline16。
  // 若未来官方开放了图标注册接口，应优先改用官方方案并移除此处补丁。
  const navLabels = new Set<string>([clientZh['section.label'], clientEn['section.label']])
  const sessionNavSvg = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" data-scn-nav="1">'
    + '<path d="M8.00003 0.3237C3.76075 0.3237 0.32373 3.76072 0.32373 8C0.32373 9.17603 0.589121 10.2922 1.0632 11.2901L1.35291 11.8989L2.5705 11.3205L2.28079 10.7117C1.89079 9.89074 1.67301 8.97167 1.67301 8C1.67301 4.50546 4.50549 1.67298 8.00003 1.67298C11.4946 1.67298 14.3271 4.50546 14.3271 8C14.3271 11.4945 11.4946 14.327 8.00003 14.327C7.28473 14.327 6.76077 14.277 6.29621 14.1487C5.83857 14.0224 5.40441 13.8109 4.88514 13.4488C4.12569 12.919 3.03778 12.7316 2.141 13.2978L2.12682 13.307L2.11264 13.3171L1.34886 13.854L1.79659 15.188L2.86122 14.4384C3.19068 14.2305 3.68325 14.2542 4.11326 14.5539C4.72789 14.9826 5.30042 15.2724 5.93762 15.4484C6.56803 15.6224 7.22776 15.6763 8.00003 15.6763C12.2393 15.6763 15.6763 12.2393 15.6763 8C15.6763 3.76072 12.2393 0.3237 8.00003 0.3237ZM7.32033 4.82535V7.32536H4.82538V8.67464H7.32033V11.1747H8.6696V8.67464H11.1747V7.32536H8.6696V4.82535H7.32033Z" fill="currentColor"/>'
    + '</svg>'
  const patchNavIcon = (): void => {
    if (typeof document === 'undefined') return
    for (const span of Array.from(document.querySelectorAll('button > span'))) {
      if (!navLabels.has(span.textContent ?? '')) continue
      const button = span.parentElement
      if (button === null) continue
      const stale = button.querySelector('svg:not([data-scn-nav])')
      if (stale === null) continue
      const template = document.createElement('template')
      template.innerHTML = sessionNavSvg
      const next = template.content.firstElementChild
      if (next === null) continue
      const cls = stale.getAttribute('class')
      if (cls !== null) next.setAttribute('class', cls)
      stale.replaceWith(next)
    }
  }
  if (typeof document !== 'undefined' && typeof MutationObserver !== 'undefined' && document.body !== null) {
    let scheduled = false
    const schedule = (): void => {
      if (scheduled) return
      scheduled = true
      queueMicrotask(() => {
        scheduled = false
        patchNavIcon()
      })
    }
    patchNavIcon()
    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true })
  }
}
