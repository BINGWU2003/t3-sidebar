import { bridge, Events } from '../bridge-client'
import { useEffectEvent, useEffect, useRef, useState } from 'react'
import { PlusIcon, SquareArrowOutUpRightIcon } from 'lucide-react'
import type { HostStateSnapshot } from '../../shared/bridge'
import type { ScheduledTaskEditorRequest } from '../../shared/scheduledTasks'
import { useActions } from '../actions'
import { useLocale, useT } from '../i18n'
import { IconButton, UiIcon } from '../ui'
import { ThreadList } from './ThreadList'
import { WorktreeList } from './WorktreeList'
import { AccountUsage } from './AccountUsage'
import { EnvironmentsSection } from './EnvironmentsSection'
import { ProviderSetupNotice } from './ServerSetup'
import { MachineTaskList } from './ScheduledTaskList'
import { ScheduledTaskEditor, taskDraft, type TaskDraft } from './ScheduledTaskEditor'

export function SidebarView({
  state,
  usageRequest,
  taskRequest,
  navigationRequest,
}: {
  readonly state: HostStateSnapshot
  readonly usageRequest: { accountKey?: string } | null
  readonly taskRequest: ScheduledTaskEditorRequest | null
  readonly navigationRequest: number
}) {
  const [tab, setTab] = useState<'sessions' | 'worktrees' | 'tasks'>('sessions')
  const [editing, setEditing] = useState<string | null>(null)
  const run = useActions()
  const locale = useLocale()
  const t = useT()
  useEffect(
    () =>
      bridge.on(Events.showTaskManager, () => {
        setEditing(null)
        setTab('tasks')
      }),
    [],
  )
  const [drafts, setDrafts] = useState<Record<string, TaskDraft>>({})
  const returnFocus = useRef<HTMLElement | null>(null)
  const tabs = useRef<HTMLDivElement>(null)
  const editKey = (request: ScheduledTaskEditorRequest) =>
    JSON.stringify([
      state.environment?.environmentId,
      request.projectId,
      request.taskId ?? `new:${request.originThreadId ?? 'project'}`,
    ])
  const openTask = useEffectEvent((request: ScheduledTaskEditorRequest) => {
    const draft = taskDraft(state, request)
    if (!draft) return
    const key = editKey(request)
    if (!editing)
      returnFocus.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null
    setDrafts((previous) => (previous[key] ? previous : { ...previous, [key]: draft }))
    setEditing(key)
  })
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- A host command also captures DOM focus for the task editor.
    if (taskRequest) openTask(taskRequest)
  }, [taskRequest])
  const [previousNavigation, setPreviousNavigation] = useState(navigationRequest)
  if (previousNavigation !== navigationRequest) {
    setPreviousNavigation(navigationRequest)
    if (navigationRequest) {
      setEditing(null)
      setTab('sessions')
    }
  }
  const [previousUsage, setPreviousUsage] = useState(usageRequest)
  if (previousUsage !== usageRequest) {
    setPreviousUsage(usageRequest)
    if (usageRequest) setEditing(null)
  }
  const back = (discard: boolean) => {
    if (discard && editing)
      setDrafts((previous) => {
        const next = { ...previous }
        delete next[editing]
        return next
      })
    setEditing(null)
    requestAnimationFrame(() => {
      const target = returnFocus.current
      if (target?.isConnected && target !== document.body) target.focus()
      else tabs.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus()
    })
  }
  const draft = editing ? drafts[editing] : undefined
  return (
    <div className="sidebar-view">
      <div className="sidebar-front" style={{ display: draft ? 'none' : 'flex' }}>
        <ProviderSetupNotice state={state} />
        <div className="sidebar-topbar">
          <div
            className="sidebar-tabs"
            ref={tabs}
            role="tablist"
            aria-label={t('sidebar.tabsAria')}
            onKeyDown={(event) => {
              if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
              event.preventDefault()
              const order = ['sessions', 'worktrees', 'tasks'] as const
              const index = order.indexOf(tab)
              const next =
                event.key === 'Home'
                  ? 'sessions'
                  : event.key === 'End'
                    ? 'tasks'
                    : order[(index + (event.key === 'ArrowRight' ? 1 : 2)) % order.length]!
              setTab(next)
              tabs.current?.querySelector<HTMLButtonElement>(`[data-tab="${next}"]`)?.focus()
            }}
          >
            <button
              role="tab"
              id="sessions-tab"
              data-tab="sessions"
              aria-controls="sessions-manager"
              aria-selected={tab === 'sessions'}
              tabIndex={tab === 'sessions' ? 0 : -1}
              title={t('sidebar.tab.sessionsTitle')}
              onClick={() => setTab('sessions')}
            >
              {t('sidebar.tab.sessions')}
            </button>
            <button
              role="tab"
              id="worktrees-tab"
              data-tab="worktrees"
              aria-controls="worktrees-manager"
              aria-selected={tab === 'worktrees'}
              tabIndex={tab === 'worktrees' ? 0 : -1}
              onClick={() => setTab('worktrees')}
            >
              {t('sidebar.tab.worktrees')}
            </button>
            <button
              role="tab"
              id="tasks-tab"
              data-tab="tasks"
              aria-controls="tasks-manager"
              aria-selected={tab === 'tasks'}
              tabIndex={tab === 'tasks' ? 0 : -1}
              onClick={() => setTab('tasks')}
            >
              {t('sidebar.tab.tasks')} <small>{state.scheduledTasks?.tasks.length ?? 0}</small>
            </button>
          </div>
          <div className="sidebar-topbar-actions">
            <button
              type="button"
              className="sidebar-lang-btn"
              aria-label={t('lang.switchTo', {
                target: locale === 'zh-CN' ? t('lang.en') : t('lang.zhCN'),
              })}
              title={t('lang.switchTo', {
                target: locale === 'zh-CN' ? t('lang.en') : t('lang.zhCN'),
              })}
              onClick={() =>
                void run('setLanguage', { value: locale === 'zh-CN' ? 'en' : 'zh-CN' })
              }
            >
              {locale === 'zh-CN' ? '中' : 'EN'}
            </button>
            {tab === 'sessions' && state.sidebarChat !== undefined ? (
              <IconButton
                variant="ghost"
                aria-label={t('sessions.newChatInEditor')}
                title={t('sessions.newChatInEditor')}
                onClick={() => void run('newEditor')}
              >
                <UiIcon icon={SquareArrowOutUpRightIcon} size="sm" />
              </IconButton>
            ) : null}
            {tab === 'sessions' ? (
              <IconButton
                variant="primary"
                aria-label={t('sessions.newThread')}
                title={t('sessions.newChat')}
                onClick={() => void run('newChatTab')}
              >
                <UiIcon icon={PlusIcon} size="md" />
              </IconButton>
            ) : null}
          </div>
        </div>
        <div
          id="sessions-manager"
          className="sidebar-manager"
          role="tabpanel"
          aria-labelledby="sessions-tab"
          style={{ display: tab === 'sessions' ? 'flex' : 'none' }}
        >
          <ThreadList state={state} />
        </div>
        <div
          id="worktrees-manager"
          className="sidebar-manager"
          role="tabpanel"
          aria-labelledby="worktrees-tab"
          style={{ display: tab === 'worktrees' ? 'flex' : 'none' }}
        >
          <WorktreeList state={state} active={tab === 'worktrees'} />
        </div>
        <div
          id="tasks-manager"
          className="sidebar-manager"
          role="tabpanel"
          aria-labelledby="tasks-tab"
          style={{ display: tab === 'tasks' ? 'flex' : 'none' }}
        >
          <MachineTaskList state={state} />
        </div>
        <div className="sidebar-footer-dock">
          <AccountUsage state={state} request={usageRequest} />
          <EnvironmentsSection state={state} />
        </div>
      </div>
      {draft && editing ? (
        <ScheduledTaskEditor
          key={editing}
          state={state}
          draft={draft}
          returnLabel={tab === 'sessions' ? 'Sessions' : 'Tasks'}
          onChange={(value) => setDrafts((previous) => ({ ...previous, [editing]: value }))}
          onReturn={back}
          onReload={() => {
            const value = taskDraft(state, { taskId: draft.id, projectId: draft.projectId })
            if (value) setDrafts((previous) => ({ ...previous, [editing]: value }))
          }}
        />
      ) : null}
    </div>
  )
}
