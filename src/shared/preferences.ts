export const preferenceGroups = [
  [
    'General',
    '常规',
    [
      ['language', 'Language', '语言'],
      ['timeFormat', 'Time format', '时间格式'],
      ['dateFormat', 'Date format', '日期格式'],
    ],
  ],
  [
    'Appearance',
    '外观',
    [
      ['fontSizeInterface', 'Interface size', '界面字号'],
      ['fontSizePrompt', 'Prompt size', '输入字号'],
      ['fontSizeCode', 'Code size', '代码字号'],
      ['messageNavigation', 'Message navigation', '消息导航'],
    ],
  ],
  [
    'Chat',
    '对话',
    [
      ['sendShortcut', 'Send shortcut', '发送快捷键'],
      ['scheduledTasks.defaultSpeed', 'Scheduled task speed', '定时任务速度'],
    ],
  ],
  [
    'Accounts and usage',
    '账户与用量',
    [
      ['usage.panelAccounts', 'Account display', '账户显示'],
      ['usage.statusBarAccounts', 'Status bar', '状态栏账户'],
      ['usage.followActiveConversation', 'Follow conversation', '跟随对话'],
      ['usage.refreshIntervalSeconds', 'Refresh (seconds)', '刷新间隔（秒）'],
    ],
  ],
  [
    'Connection',
    '连接',
    [['refresh.defaultIntervalMinutes', 'Refresh (minutes)', '刷新间隔（分钟）']],
  ],
] as const
export type Preference = {
  value: string | number | boolean
  choices?: string[]
  min?: number
  max?: number
}
export type Preferences = Record<string, Preference>
