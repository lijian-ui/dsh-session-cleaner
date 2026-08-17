# @lijian-ui/dsh-session-cleaner

English | [简体中文](./README.md)

> Session management for dsh: list (with titles), click-to-preview, real delete (with confirm), archive group & restore. 为 DeepSeek Harness 提供会话管理：列表（含标题）/ 点击预览 / 真删除（二次确认）/ 归档分组与恢复。

The official dsh only has "archive" (no delete), and archived sessions are hidden from every view with no way back (files still occupy disk). This plugin fixes both, and adds **identifiability** (titles + content preview) so you never delete the wrong session by accident:

- **Session list with titles** — scans `~/.dsh/sessions` on the file layer; shows the session title (extracted from the log's `session/title` event), time, size and status; grouped into 全部 (All) / 已归档 (Archived) / 游离 (Orphan)
- **Click to preview** — clicking a row opens a preview dialog (last 12 messages, user/assistant bubbles); delete is also available inside the preview
- **Real delete** — removes the session directory + projection cache (projcache) + workspace state in one pass; a **confirm dialog** clearly warns "permanent, not recoverable"
- **Archive group** — archiving goes through the official `workspace.archiveSession` RPC (**instant hide in the official list**); restore/delete write `workspace.json` directly (the official UI syncs after a dsh restart)

## Install

```bash
# Development (link)
dsh plugin --profile web add ./extensions/session-cleaner
# Or from npm once published
dsh plugin --profile web add @lijian-ui/dsh-session-cleaner
```

## Usage

Open Settings → **会话管理** (Session Manager) after starting dsh:

![Session Manager UI](image/screenshot_2026-08-17_10-52-18.png)

- Top: session count and total disk usage; upper-right **刷新** (Refresh) re-scans / **打开配置文件** (Open config file) reveals the official `workspace.json`
- Tabs: 全部 (All) / 已归档 (Archived) / 游离 (Orphan) — with live count badges
- Each row: **click** → preview dialog (title, ID, created time, size + recent conversation); row buttons: **归档** (Archive — hides in the official list instantly) / **恢复** (Restore) / **删除** (Delete — confirm dialog, real delete)
- The preview dialog also has a "删除此会话" (Delete this session) entry

## Known boundaries

- **Archive**: goes through the official API — the official sidebar hides it **instantly** (no restart)
- **Restore / Delete**: the official API has no such operations, so the plugin works on the file layer directly — the **official sidebar syncs after a dsh restart** (the plugin page itself is always accurate)
- **Delete is permanent** (no trash); the confirm dialog warns about it explicitly
- Session logs are **multi-frame zstd**; the plugin decompresses every frame to read titles and content

## License

MIT © lijian-ui
