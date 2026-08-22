/**
 * session-cleaner 客户端翻译字典
 * zh 为 key 源，en 与 zh 键集完整对照。
 */

export const zh = {
  // 页面标题
  'section.label': '会话管理',

  // 头部
  'header.title': '会话管理',
  'header.count': '{count} 个会话 · {size}',
  'btn.refresh': '刷新',
  'btn.loading': '加载中…',

  // 分组 tabs
  'tab.all': '全部 ({count})',
  'tab.archived': '已归档 ({count})',
  'tab.stray': '游离 ({count})',

  // 状态标
  'badge.archived': '已归档',
  'badge.stray': '游离',

  // 操作按钮
  'btn.archive': '归档',
  'btn.unarchive': '恢复',
  'btn.delete': '删除',

  // 提示说明
  'hint.text': '会话以文件形式保存在 ~/.dsh/sessions。归档会从官方列表隐藏（与官方归档打通），删除为永久删除，不可恢复。',

  // 空态
  'empty.noSessions': '没有会话',
  'empty.noArchived': '没有已归档的会话',
  'empty.noStray': '没有游离会话',

  // 错误提示
  'error.loadFailed': '加载会话失败：{message}',
  'error.operationFailed': '操作失败：{message}',
  'error.archiveFailed': '归档失败（官方 API 不可用，请重试或重启 dsh）',
  'error.previewFailed': '加载预览失败：{message}',

  // 删除二次确认弹窗
  'modal.delete.title': '删除会话？',
  'modal.delete.body': '确定要删除会话「{name}」吗？',
  'modal.delete.warning': '此操作将永久删除该会话及其日志文件，无法恢复（不会进入回收站）。',
  'btn.cancel': '取消',
  'btn.deleting': '删除中…',
  'btn.permanentDelete': '永久删除',

  // 会话预览弹窗
  'preview.meta': 'ID: {id} · 创建: {createdAt} · {size}',
  'preview.loading': '加载中…',
  'preview.empty': '（该会话暂无文本消息）',
  'btn.deleteSession': '删除此会话',
  'btn.close': '关闭',
}

export const en: Record<keyof typeof zh, string> = {
  'section.label': 'Session Manager',

  // 头部
  'header.title': 'Session Manager',
  'header.count': '{count} sessions · {size}',
  'btn.refresh': 'Refresh',
  'btn.loading': 'Loading…',

  // 分组 tabs
  'tab.all': 'All ({count})',
  'tab.archived': 'Archived ({count})',
  'tab.stray': 'Stray ({count})',

  // 状态标
  'badge.archived': 'Archived',
  'badge.stray': 'Stray',

  // 操作按钮
  'btn.archive': 'Archive',
  'btn.unarchive': 'Restore',
  'btn.delete': 'Delete',

  // 提示说明
  'hint.text': 'Sessions are stored as files in ~/.dsh/sessions. Archiving hides it from the official list (integrated with official archive). Deletion is permanent and irreversible.',

  // 空态
  'empty.noSessions': 'No sessions',
  'empty.noArchived': 'No archived sessions',
  'empty.noStray': 'No stray sessions',

  // 错误提示
  'error.loadFailed': 'Failed to load sessions: {message}',
  'error.operationFailed': 'Operation failed: {message}',
  'error.archiveFailed': 'Archive failed (official API unavailable, please retry or restart dsh)',
  'error.previewFailed': 'Failed to load preview: {message}',

  // 删除二次确认弹窗
  'modal.delete.title': 'Delete Session?',
  'modal.delete.body': 'Are you sure you want to delete "{name}"?',
  'modal.delete.warning': 'This action will permanently delete the session and its log files. This cannot be undone (no trash recovery).',
  'btn.cancel': 'Cancel',
  'btn.deleting': 'Deleting…',
  'btn.permanentDelete': 'Delete Forever',

  // 会话预览弹窗
  'preview.meta': 'ID: {id} · Created: {createdAt} · {size}',
  'preview.loading': 'Loading…',
  'preview.empty': '(No text messages in this session)',
  'btn.deleteSession': 'Delete this session',
  'btn.close': 'Close',
}
