/** Lightweight, type-safe en / zh-CN localization shared by the extension host and webviews. */

export type Locale = 'en' | 'zh-CN'
export type LocalePreference = 'auto' | Locale

export function resolveLocale(preference: unknown, hostLanguage?: string): Locale {
  if (preference === 'zh-CN') return 'zh-CN'
  if (preference === 'en') return 'en'
  if (typeof hostLanguage === 'string' && hostLanguage.toLowerCase().startsWith('zh')) {
    return 'zh-CN'
  }
  return 'en'
}

export const EN_MESSAGES = {
  // App & Connection status
  'app.openingTitle': 'Opening T3 Sidebar…',
  'app.openingDetail': 'Connecting to the extension host.',
  'app.pairingTitle': 'Pairing with T3 Code…',
  'app.connectingTitle': 'Connecting to T3 Code…',
  'app.dismissError': 'Dismiss error',
  'app.referenceDestinationChanged':
    'The reference destination changed. Insert the reference again.',
  'app.notificationNeedsInput': 'T3 Sidebar: "{title}" needs your input.',
  'app.notificationNeedsApproval': 'T3 Sidebar: "{title}" needs your approval.',
  'app.notificationOpenSession': 'Open session',
  'app.untitledSession': 'Untitled session',

  // Sidebar navigation tabs
  'sidebar.tabsAria': 'Session, worktree and task managers',
  'sidebar.tab.sessions': 'Sessions',
  'sidebar.tab.sessionsTitle': "Sessions in this workspace's projects",
  'sidebar.tab.worktrees': 'Worktrees',
  'sidebar.tab.tasks': 'Tasks',

  // Sessions toolbar & list
  'sessions.searchPlaceholder': 'Search conversations…',
  'sessions.searchAria': 'Search threads',
  'worktrees.searchPlaceholder': 'Search worktrees…',
  'tasks.searchPlaceholder': 'Search tasks…',
  'sessions.clearSearch': 'Clear search',
  'sessions.filterByTag': 'Filter by tag',
  'sessions.filterByTagValue': 'Filter by tag: {tags}',
  'sessions.sortSessions': 'Sort sessions',
  'sessions.sortSessionsTitle': 'Sort sessions: {label} (date uses last activity)',
  'sessions.newChat': 'New chat',
  'sessions.newThread': 'New thread',
  'sessions.newChatInEditor': 'New chat in editor',
  'sessions.openInEditor': 'Open in editor',
  'sessions.moreActions': 'Session actions',
  'sessions.group.pinned': 'Pinned',
  'sessions.group.active': 'Active',
  'sessions.group.settled': 'Settled',
  'sessions.group.archive': 'Archive',
  'sessions.group.noProject': 'No project',
  'sessions.loadingArchive': 'Loading archive…',
  'sessions.emptySearch': 'No matching conversations.',
  'sessions.emptyWorkspace': 'No conversations in this workspace yet.',
  'sessions.startNewChat': 'Start a new chat',
  'sessions.status.working': 'Working',
  'sessions.status.needsInput': 'Needs input',
  'sessions.status.needsApproval': 'Needs approval',
  'sessions.status.waiting': 'Waiting',
  'sessions.status.error': 'Error',
  'sessions.status.stopped': 'Stopped',
  'sessions.sort.recent': 'Recent activity',
  'sessions.sort.oldest': 'Oldest first',
  'sessions.sort.createdNewest': 'Newest created',
  'sessions.sort.createdOldest': 'Oldest created',
  'sessions.sort.titleAsc': 'Title A–Z',
  'sessions.sort.titleDesc': 'Title Z–A',
  'sessions.tags.title': 'Filter sessions by tag',
  'sessions.tags.clear': 'Clear',
  'sessions.tags.empty': "No tags yet. Add tags from a session's actions menu → Tags.",
  'sessions.tags.all': 'All sessions',

  // Account & Usage
  'usage.title': 'ACCOUNT & USAGE',
  'usage.refresh': 'Refresh usage',
  'usage.configure': 'Status meters',
  'usage.pooled': 'Pooled',
  'usage.perAccount': 'Per account',
  'usage.left': '{percent}% left',
  'usage.unavailable': 'unavailable',
  'usage.unavailableTitle': 'This account does not report usage',
  'usage.noLimits': 'No usage limits reported yet.',
  'usage.updated': 'Updated {time}',

  // Environments / Machines
  'env.title': 'MACHINES',
  'env.local': 'Local',
  'env.connected': 'Connected',
  'env.connecting': 'Connecting…',
  'env.reconnecting': 'Reconnecting…',
  'env.expiringSoon': 'Expiring soon',
  'env.expired': 'Expired',
  'env.pairingExpired': 'Pairing expired',
  'env.disabled': 'Disabled',
  'env.reachable': 'Reachable',
  'env.agentExpired': 'Agent access expired',
  'env.addMachine': 'Add machine',
  'env.refreshMachines': 'Refresh machines',
  'env.resizeList': 'Resize machines list',

  // Chat header & view
  'chat.backToSessions': 'Back to Sessions',
  'chat.openInEditor': 'Open in editor',
  'chat.newChat': 'New chat',
  'chat.openNewChatInEditor': 'Open New Chat in Editor Tab',
  'chat.scheduledTasks': 'Scheduled tasks',
  'chat.findInSession': 'Find in session',
  'chat.findInSessionTitle': 'Find in this session (Ctrl/Cmd+F)',
  'chat.history': 'History',
  'chat.historyTitle': 'History — switch conversation in this tab',
  'chat.moreActions': 'More conversation actions',
  'chat.threadActions': 'Thread actions',
  'chat.openInBrowser': 'Open in browser',
  'chat.newConversation': 'New conversation',
  'chat.readOnlyBanner': 'Editing in another view.',
  'chat.continueHere': 'Continue here',
  'chat.takingControl': 'Switching…',

  // Composer
  'composer.placeholder': 'Ask anything, or describe a task…',
  'composer.placeholderFollowUp': 'Send a follow-up…',
  'composer.placeholderReadOnly': 'Read-only in this view',
  'composer.send': 'Send message',
  'composer.queue': 'Queue message',
  'composer.steer': 'Steer agent',
  'composer.stop': 'Stop response',
  'composer.forceStop': 'Force stop',
  'composer.attach': 'Attach files or images',
  'composer.moreOptions': 'More composer options',
  'composer.model': 'Model',
  'composer.mode.default': 'Default',
  'composer.mode.plan': 'Plan',
  'composer.permission.ask': 'Ask',
  'composer.permission.auto': 'Auto',
  'composer.permission.full': 'Full access',

  // Pending requests & approvals
  'approval.approve': 'Approve',
  'approval.approveAlways': 'Always allow',
  'approval.deny': 'Deny',
  'approval.submit': 'Submit',
  'approval.cancel': 'Cancel',
  'approval.dismiss': 'Dismiss',
  'approval.pendingApproval': 'Approval required',
  'approval.pendingQuestion': 'Input requested',

  // Server setup & onboarding
  'setup.title': 'Connect to T3 Code',
  'setup.retry': 'Retry connection',
  'setup.pair': 'Pair now',
  'setup.openSettings': 'Open settings',

  // Language quick label
  'lang.label': 'Language',
  'lang.switchTo': 'Switch language to {target}',
  'lang.auto': 'Auto',
  'lang.en': 'English',
  'lang.zhCN': '简体中文',
} as const

export type MessageKey = keyof typeof EN_MESSAGES

export const ZH_CN_MESSAGES: Record<MessageKey, string> = {
  // App & Connection status
  'app.openingTitle': '正在打开 T3 Sidebar…',
  'app.openingDetail': '正在连接扩展宿主…',
  'app.pairingTitle': '正在与 T3 Code 配对…',
  'app.connectingTitle': '正在连接 T3 Code…',
  'app.dismissError': '关闭错误提示',
  'app.referenceDestinationChanged': '引用目标已变更，请重新插入引用。',
  'app.notificationNeedsInput': 'T3 Sidebar：「{title}」需要你的输入。',
  'app.notificationNeedsApproval': 'T3 Sidebar：「{title}」需要你的审批。',
  'app.notificationOpenSession': '打开会话',
  'app.untitledSession': '未命名会话',

  // Sidebar navigation tabs
  'sidebar.tabsAria': '会话、工作树与任务管理',
  'sidebar.tab.sessions': '会话',
  'sidebar.tab.sessionsTitle': '当前工作区项目的会话',
  'sidebar.tab.worktrees': '工作树',
  'sidebar.tab.tasks': '任务',

  // Sessions toolbar & list
  'sessions.searchPlaceholder': '搜索对话…',
  'sessions.searchAria': '搜索对话',
  'worktrees.searchPlaceholder': '搜索工作树…',
  'tasks.searchPlaceholder': '搜索任务…',
  'sessions.clearSearch': '清空搜索',
  'sessions.filterByTag': '按标签筛选',
  'sessions.filterByTagValue': '按标签筛选：{tags}',
  'sessions.sortSessions': '排序方式',
  'sessions.sortSessionsTitle': '排序方式：{label}（日期按最近活跃计算）',
  'sessions.newChat': '新建对话',
  'sessions.newThread': '新建对话',
  'sessions.newChatInEditor': '在编辑器新建对话',
  'sessions.openInEditor': '在编辑器打开',
  'sessions.moreActions': '会话操作',
  'sessions.group.pinned': '置顶',
  'sessions.group.active': '进行中',
  'sessions.group.settled': '已完成',
  'sessions.group.archive': '归档',
  'sessions.group.noProject': '未关联项目',
  'sessions.loadingArchive': '正在加载归档…',
  'sessions.emptySearch': '没有匹配的对话。',
  'sessions.emptyWorkspace': '当前工作区还没有对话。',
  'sessions.startNewChat': '开始新对话',
  'sessions.status.working': '运行中',
  'sessions.status.needsInput': '等待输入',
  'sessions.status.needsApproval': '等待审批',
  'sessions.status.waiting': '等待中',
  'sessions.status.error': '出错',
  'sessions.status.stopped': '已停止',
  'sessions.sort.recent': '最近活跃',
  'sessions.sort.oldest': '最早活跃',
  'sessions.sort.createdNewest': '最新创建',
  'sessions.sort.createdOldest': '最早创建',
  'sessions.sort.titleAsc': '标题 A–Z',
  'sessions.sort.titleDesc': '标题 Z–A',
  'sessions.tags.title': '按标签筛选会话',
  'sessions.tags.clear': '清除',
  'sessions.tags.empty': '暂无标签，可在会话操作菜单 → 标签 中添加。',
  'sessions.tags.all': '全部会话',

  // Account & Usage
  'usage.title': '账户与用量',
  'usage.refresh': '刷新用量',
  'usage.configure': '配置状态栏用量指示',
  'usage.pooled': '合并统计',
  'usage.perAccount': '按账户展示',
  'usage.left': '剩余 {percent}%',
  'usage.unavailable': '不可用',
  'usage.unavailableTitle': '该账户未上报用量数据',
  'usage.noLimits': '暂无可用额度数据。',
  'usage.updated': '更新于 {time}',

  // Environments / Machines
  'env.title': '设备与环境',
  'env.local': '本机',
  'env.connected': '已连接',
  'env.connecting': '连接中…',
  'env.reconnecting': '重连中…',
  'env.expiringSoon': '即将过期',
  'env.expired': '已过期',
  'env.pairingExpired': '配对已过期',
  'env.disabled': '已禁用',
  'env.reachable': '可访问',
  'env.agentExpired': '代理访问已过期',
  'env.addMachine': '添加设备',
  'env.refreshMachines': '刷新设备',
  'env.resizeList': '调整设备列表高度',

  // Chat header & view
  'chat.backToSessions': '返回会话列表',
  'chat.openInEditor': '在编辑器打开',
  'chat.newChat': '新建对话',
  'chat.openNewChatInEditor': '在编辑器标签页新建对话',
  'chat.scheduledTasks': '定时任务',
  'chat.findInSession': '在会话中查找',
  'chat.findInSessionTitle': '在当前会话中查找 (Ctrl/Cmd+F)',
  'chat.history': '历史会话',
  'chat.historyTitle': '历史会话 — 在当前标签页切换对话',
  'chat.moreActions': '更多会话操作',
  'chat.threadActions': '会话操作',
  'chat.openInBrowser': '在浏览器打开',
  'chat.newConversation': '新对话',
  'chat.readOnlyBanner': '当前会话正在另一视图中编辑。',
  'chat.continueHere': '在此继续',
  'chat.takingControl': '正在切换…',

  // Composer
  'composer.placeholder': '输入任意问题，或描述你想完成的任务…',
  'composer.placeholderFollowUp': '继续追问…',
  'composer.placeholderReadOnly': '当前视图为只读模式',
  'composer.send': '发送消息',
  'composer.queue': '加入发送队列',
  'composer.steer': '引导当前执行',
  'composer.stop': '停止生成',
  'composer.forceStop': '强制停止',
  'composer.attach': '添加文件或图片',
  'composer.moreOptions': '更多输入选项',
  'composer.model': '模型',
  'composer.mode.default': '默认',
  'composer.mode.plan': '规划',
  'composer.permission.ask': '询问',
  'composer.permission.auto': '自动',
  'composer.permission.full': '完全访问',

  // Pending requests & approvals
  'approval.approve': '批准',
  'approval.approveAlways': '始终允许',
  'approval.deny': '拒绝',
  'approval.submit': '提交',
  'approval.cancel': '取消',
  'approval.dismiss': '忽略',
  'approval.pendingApproval': '需要审批',
  'approval.pendingQuestion': '需要输入',

  // Server setup & onboarding
  'setup.title': '连接 T3 Code',
  'setup.retry': '重试连接',
  'setup.pair': '立即配对',
  'setup.openSettings': '打开设置',

  // Language quick label
  'lang.label': '语言',
  'lang.switchTo': '切换语言为 {target}',
  'lang.auto': '跟随 VS Code',
  'lang.en': 'English',
  'lang.zhCN': '简体中文',
}

export const MESSAGES: Record<Locale, Readonly<Record<MessageKey, string>>> = {
  en: EN_MESSAGES,
  'zh-CN': ZH_CN_MESSAGES,
}

export function t(
  locale: Locale,
  key: MessageKey,
  params?: Readonly<Record<string, string | number>>,
): string {
  const template = MESSAGES[locale]?.[key] ?? EN_MESSAGES[key]
  if (!params) return template
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match,
  )
}
