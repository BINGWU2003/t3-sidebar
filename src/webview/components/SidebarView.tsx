import { bridge, Events } from '../bridge-client'
import { useEffectEvent, useEffect, useMemo, useRef, useState } from 'react'
import { PlusIcon, SquareArrowOutUpRightIcon } from 'lucide-react'
import { remainingPercent } from 't3-sdk/shared/usageLimits'
import type { HostStateSnapshot } from '../../shared/bridge'
import type { ScheduledTaskEditorRequest } from '../../shared/scheduledTasks'
import { accountWindows, groupOf, pooledAccount, usageGroups } from '../../shared/usage'
import { useActions } from '../actions'
import { useClock } from '../useClock'
import { useLocale, useT } from '../i18n'
import { IconButton, PopoverSheet, StatusDot, UiIcon, type StatusDotTone } from '../ui'
import { ThreadList } from './ThreadList'
import { WorktreeList } from './WorktreeList'
import { AccountUsage } from './AccountUsage'
import { EnvironmentsSection } from './EnvironmentsSection'
import { ProviderSetupNotice } from './ServerSetup'
import { MachineTaskList } from './ScheduledTaskList'
import { ScheduledTaskEditor, taskDraft, type TaskDraft } from './ScheduledTaskEditor'

function SidebarFooterBar({
  state,
  usageRequest,
  visible,
}: {
  readonly state: HostStateSnapshot
  readonly usageRequest: { accountKey?: string } | null
  readonly visible: boolean
}) {
  const run = useActions()
  const locale = useLocale()
  const t = useT()
  const now = useClock()
  const [usageOpen, setUsageOpen] = useState(false)
  const [selectedUsageKey, setSelectedUsageKey] = useState<string | undefined>(undefined)
  const [machinesOpen, setMachinesOpen] = useState(false)
  const [wasVisible, setWasVisible] = useState(visible)
  if (wasVisible !== visible) {
    setWasVisible(visible)
    if (!visible) {
      setUsageOpen(false)
      setMachinesOpen(false)
    }
  }
  const [lastUsageRequest, setLastUsageRequest] = useState(usageRequest)
  if (lastUsageRequest !== usageRequest) {
    setLastUsageRequest(usageRequest)
    if (usageRequest) {
      if (usageRequest.accountKey) {
        const groups = usageGroups(state)
        setSelectedUsageKey(
          groupOf(groups, usageRequest.accountKey)?.key ?? usageRequest.accountKey,
        )
      }
      setUsageOpen(true)
      setMachinesOpen(false)
    }
  }

  const primaryUsage = useMemo(() => {
    const groups = usageGroups(state)
    const activeInstance =
      state.threads.find((thread) => thread.id === state.activeThreadId)?.modelSelection
        .instanceId ?? state.draft.modelSelection?.instanceId
    const group =
      groups.find((entry) =>
        entry.accounts.some((account) => account.instanceIds.includes(activeInstance ?? '')),
      ) ?? groups[0]
    if (!group) return null
    const pooled = pooledAccount(group, now)
    if (!pooled) return null
    const firstWindow = accountWindows(pooled).find((row) => row.window)?.window
    if (!firstWindow) return null
    return {
      percent: remainingPercent(firstWindow),
      label: group.label,
    }
  }, [state, now])

  const envTone: StatusDotTone =
    state.environments?.indicator === 'error'
      ? 'error'
      : state.environments?.indicator === 'warn'
        ? 'waiting'
        : 'done'

  const envLabel =
    state.environments?.local?.label ??
    state.environment?.label ??
    t('sessions.footer.localDefault')
  const remoteCount = state.environments?.rows.length ?? 0
  const envCaption = remoteCount > 0 ? `${envLabel} (+${remoteCount})` : envLabel

  return (
    <footer className="ds-footer-bar" aria-label={t('sessions.footer.aria')}>
      <div className="ds-footer-group">
        {state.environments ? (
          <PopoverSheet
            open={visible && machinesOpen}
            onOpenChange={(next) => {
              setMachinesOpen(next)
              if (next) setUsageOpen(false)
            }}
            title={t('sessions.footer.machines')}
            closeLabel={t('sessions.footer.closePanel')}
            side="top"
            align="start"
            trigger={
              <button
                type="button"
                className="ds-footer-pill"
                aria-label={t('sessions.footer.openMachines')}
                title={t('sessions.footer.openMachines')}
              >
                <StatusDot tone={envTone} />
                <span className="ds-footer-pill-label">{envCaption}</span>
              </button>
            }
          >
            <EnvironmentsSection state={state} embedded />
          </PopoverSheet>
        ) : (
          <span className="ds-footer-pill" style={{ cursor: 'default' }}>
            <StatusDot tone="done" />
            <span className="ds-footer-pill-label">{envCaption}</span>
          </span>
        )}
      </div>

      <div className="ds-footer-group">
        <PopoverSheet
          open={visible && usageOpen}
          onOpenChange={(next) => {
            setUsageOpen(next)
            if (next) setMachinesOpen(false)
          }}
          title={t('sessions.footer.usage')}
          closeLabel={t('sessions.footer.closePanel')}
          side="top"
          align="end"
          trigger={
            <button
              type="button"
              className="ds-footer-pill"
              aria-label={t('sessions.footer.openUsage')}
              title={
                primaryUsage
                  ? `${primaryUsage.label} · ${t('usage.left', { percent: primaryUsage.percent })}`
                  : t('sessions.footer.openUsage')
              }
            >
              {primaryUsage ? (
                <>
                  <span className="ds-quota-track" aria-hidden="true">
                    <span
                      className={`ds-quota-fill${
                        primaryUsage.percent <= 15
                          ? ' is-low'
                          : primaryUsage.percent <= 35
                            ? ' is-warn'
                            : ''
                      }`}
                      style={{ width: `${Math.max(4, primaryUsage.percent)}%` }}
                    />
                  </span>
                  <span>{primaryUsage.percent}%</span>
                </>
              ) : (
                <span>{t('sessions.footer.usage')}</span>
              )}
            </button>
          }
        >
          <AccountUsage
            state={state}
            request={usageRequest}
            embedded
            selectedKey={selectedUsageKey}
            onSelectKey={setSelectedUsageKey}
          />
        </PopoverSheet>

        <button
          type="button"
          className="ds-lang-pill"
          aria-label={t('lang.switchTo', {
            target: locale === 'zh-CN' ? t('lang.en') : t('lang.zhCN'),
          })}
          title={t('lang.switchTo', {
            target: locale === 'zh-CN' ? t('lang.en') : t('lang.zhCN'),
          })}
          onClick={() => void run('setLanguage', { value: locale === 'zh-CN' ? 'en' : 'zh-CN' })}
        >
          {locale === 'zh-CN' ? '中' : 'EN'}
        </button>
      </div>
    </footer>
  )
}

export function SidebarView({
  state,
  usageRequest,
  taskRequest,
  navigationRequest,
  visible = true,
}: {
  readonly state: HostStateSnapshot
  readonly usageRequest: { accountKey?: string } | null
  readonly taskRequest: ScheduledTaskEditorRequest | null
  readonly navigationRequest: number
  readonly visible?: boolean
}) {
  const [tab, setTab] = useState<'sessions' | 'worktrees' | 'tasks'>('sessions')
  const [editing, setEditing] = useState<string | null>(null)
  const run = useActions()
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
        <SidebarFooterBar state={state} usageRequest={usageRequest} visible={visible && !draft} />
      </div>
      {draft && editing ? (
        <ScheduledTaskEditor
          key={editing}
          state={state}
          draft={draft}
          returnLabel={tab === 'sessions' ? t('sidebar.tab.sessions') : t('sidebar.tab.tasks')}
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
