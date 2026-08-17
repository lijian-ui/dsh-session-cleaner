import { Context } from '@deepseek-ai/cordis'
import Schema from '@deepseek-ai/schemastery'
import { installSettingsSection, settingsNamespace } from '@deepseek-ai/dsh-settings'
import { registerSessionCleanerRemote } from './remote'

/**
 * Plugin-level dependency declaration: waits for the host services before
 * apply runs (mirrors im-gateway / dsh-skill-viewer).
 */
export const inject = ['typert', 'settings']

/** Settings namespace: no editable config — the page reads via Remote RPC. */
const NS = settingsNamespace('session-cleaner')

/** Empty config schema (the settings section needs a registered namespace). */
export const Config = Schema.object({})

/**
 * Session-cleaner bundle. One plugin (`@lijian-ui/dsh-session-cleaner`)
 * provides a "会话管理" settings page + host RPC that lists / deletes /
 * archives / restores dsh sessions on the file layer (official has no
 * delete; archive is hidden-without-entry — this plugin fixes both).
 */
export function apply(ctx: Context): void {
  // cordis's LoggerService only buffers logs in memory by default — forward
  // to the native console so logs reach the dsh terminal (see im-gateway).
  installConsoleLoggerExporter(ctx)

  // Register an (empty) settings namespace so the settings shell allows the
  // section; actual data flows through the Remote service, not settings.
  installSettingsSection(ctx, NS, Config, {}, {
    setSource: () => {},
    onChange: () => {},
  })

  // Typert Remote service: listSessions / deleteSession / archiveSession /
  // unarchiveSession (the client page calls these).
  registerSessionCleanerRemote(ctx)
}

/**
 * Route every cordis logger message to the native console (dsh stderr →
 * desktop shell "[dsh] " prefix). Without this, ctx.logger.* lands in
 * cordis's in-memory buffer only and is invisible while debugging.
 */
function installConsoleLoggerExporter(ctx: Context): void {
  try {
    const logger = ctx.root.logger as unknown as {
      exporter?(opts: {
        colors?: number
        export: (message: { name?: string; type?: string; args?: unknown[] }) => void
      }): unknown
    }
    logger?.exporter?.({
      colors: 0,
      export: (message) => {
        const { name = 'session-cleaner', type = 'log', args = [] } = message
        const rendered = args
          .map((arg) =>
            arg instanceof Error
              ? (arg.stack ?? arg.message)
              : typeof arg === 'string'
                ? arg
                : (() => {
                    try {
                      return JSON.stringify(arg)
                    } catch {
                      return String(arg)
                    }
                  })(),
          )
          .join(' ')
        const line = `[${name}] ${rendered}`
        if (type === 'error') console.error(line)
        else if (type === 'warn') console.warn(line)
        else if (type === 'debug') console.debug(line)
        else console.info(line)
      },
    })
  } catch {
    /* logging must never break plugin boot */
  }
}
