import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { PlusIcon, SquareArrowOutUpRightIcon } from 'lucide-react'
import type { HostStateSnapshot } from '../../shared/bridge'
import type { ScheduledTaskEditorRequest } from '../../shared/scheduledTasks'
import { groupOf, usageGroups } from '../../shared/usage'
import { useActions } from '../actions'
import { bridge, Events } from '../bridge-client'
import { settleDraftAttachments } from '../composerAttachments'
import { flushSidebarReferences, readDraft, setSidebarOverlayHidden } from '../composerDrafts'
import { useT } from '../i18n'
import { Button, IconButton, UiIcon, ViewHeader } from '../ui'
import { ChatView } from './ChatView'
import { EnvironmentsUsageView, type EnvUsageSegment } from './EnvironmentsUsageView'
import { Navbar, type SidebarSubview } from './Navbar'
import { MachineTaskList } from './ScheduledTaskList'
import { ScheduledTaskEditor, taskDraft, type TaskDraft } from './ScheduledTaskEditor'
import { ProviderSetupNotice } from './ServerSetup'
import { StatusFooter } from './StatusFooter'
import { ThreadList } from './ThreadList'
import { WelcomeSection } from './WelcomeSection'
import { WorktreeList } from './WorktreeList'

export interface SidebarViewProps {
  readonly state: HostStateSnapshot
  readonly usageRequest: { accountKey?: string } | null
  readonly taskRequest: ScheduledTaskEditorRequest | null
  readonly navigationRequest: number
  readonly visible?: boolean
}

/**
 * Unified Cline-style Chat-first sidebar shell.
 * - Default surface: active ChatView (when sidebarChat is true) or Chat-first WelcomeSection.
 * - Top Navbar switches into full-panel subviews (History, Worktrees, Tasks, Environments & Usage)
 *   with a unified ViewHeader + Done button, while keeping an active ChatView mounted to preserve
 *   composer text, undo stack, and scroll position.
 * - Slim 28px StatusFooter provides one-click access to Machines, Usage, and Language.
 */
export function SidebarView({
  state,
  usageRequest,
  taskRequest,
  navigationRequest,
  visible = true,
}: SidebarViewProps) {
  const run = useActions()
  const t = useT()

  const [subview, setSubview] = useState<SidebarSubview>('none')
  const [envSegment, setEnvSegment] = useState<EnvUsageSegment>('machines')
  const [selectedUsageKey, setSelectedUsageKey] = useState<string | undefined>(undefined)
  const [editing, setEditing] = useState<string | null>(null)
  const [drafts, setDrafts] = useState<Record<string, TaskDraft>>({})
  const returnFocus = useRef<HTMLElement | null>(null)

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
    if (!editing) {
      returnFocus.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null
    }
    setDrafts((previous) => (previous[key] ? previous : { ...previous, [key]: draft }))
    setEditing(key)
  })

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- Host command opens the task editor and captures focus.
    if (taskRequest) openTask(taskRequest)
  }, [taskRequest])

  useEffect(
    () =>
      bridge.on(Events.showTaskManager, () => {
        setEditing(null)
        setSubview('tasks')
      }),
    [],
  )

  const [previousNavigation, setPreviousNavigation] = useState(navigationRequest)
  if (previousNavigation !== navigationRequest) {
    setPreviousNavigation(navigationRequest)
    if (navigationRequest) {
      setEditing(null)
      setSubview('history')
    }
  }

  const [previousUsage, setPreviousUsage] = useState(usageRequest)
  if (previousUsage !== usageRequest) {
    setPreviousUsage(usageRequest)
    if (usageRequest) {
      if (usageRequest.accountKey) {
        const groups = usageGroups(state)
        setSelectedUsageKey(
          groupOf(groups, usageRequest.accountKey)?.key ?? usageRequest.accountKey,
        )
      }
      setEditing(null)
      setEnvSegment('usage')
      setSubview('env')
    }
  }

  // When a conversation becomes active (or switches thread) in the sidebar, dismiss overlay subviews.
  const [prevSidebarChat, setPrevSidebarChat] = useState(state.sidebarChat)
  const [prevActiveThread, setPrevActiveThread] = useState(state.activeThreadId)
  if (prevSidebarChat !== state.sidebarChat || prevActiveThread !== state.activeThreadId) {
    const enteredChat =
      (state.sidebarChat && !prevSidebarChat) ||
      (state.sidebarChat && state.activeThreadId && state.activeThreadId !== prevActiveThread)
    setPrevSidebarChat(state.sidebarChat)
    setPrevActiveThread(state.activeThreadId)
    if (enteredChat) {
      setEditing(null)
      setSubview('none')
    }
  }

  const backFromTaskEditor = (discard: boolean) => {
    if (discard && editing) {
      setDrafts((previous) => {
        const next = { ...previous }
        delete next[editing]
        return next
      })
    }
    setEditing(null)
    requestAnimationFrame(() => {
      const target = returnFocus.current
      if (target?.isConnected && target !== document.body) target.focus()
    })
  }

  const activeThread = useMemo(
    () => state.threads.find((thread) => thread.id === state.activeThreadId),
    [state.threads, state.activeThreadId],
  )
  const hasActiveSessions = useMemo(
    () =>
      state.threads.some(
        (thread) =>
          !thread.archived &&
          (Boolean(thread.activeRunId) || Boolean(thread.pendingRuntimeRequest)),
      ),
    [state.threads],
  )

  const navbarTitle = (() => {
    if (editing) return t('nav.tasks')
    if (subview === 'history') return t('nav.history')
    if (subview === 'worktrees') return t('nav.worktrees')
    if (subview === 'tasks') return t('nav.tasks')
    if (subview === 'env') return t('nav.envUsage')
    if (state.sidebarChat) return activeThread?.title || t('chat.newConversation')
    return t('welcome.startChat')
  })()

  const startNewChat = () => {
    setEditing(null)
    setSubview('none')
    void run('newChatTab')
  }

  const openInEditor = () => {
    if (state.sidebarChat && activeThread) {
      void run('openEditor', { threadId: activeThread.id })
    } else if (state.sidebarChat) {
      const draftKey = state.activeThreadId ?? 'new'
      void settleDraftAttachments(draftKey).then(() =>
        run('openInTab', { draftKey, draft: readDraft(draftKey) }),
      )
    } else {
      void run('newEditor')
    }
  }

  const draft = editing ? drafts[editing] : undefined
  const showOverlay = !!draft || subview !== 'none'
  const showChat = !!state.sidebarChat && !showOverlay
  const showWelcome = !state.sidebarChat && !showOverlay

  useEffect(() => {
    const dismiss = () => {
      setEditing(null)
      setSubview('none')
    }
    window.addEventListener('t3-dismiss-sidebar-overlay', dismiss)
    return () => window.removeEventListener('t3-dismiss-sidebar-overlay', dismiss)
  }, [])

  // Keep native undo intact: defer external insertions while ChatView is display:none behind a subview,
  // then flush immediately after React makes the textarea visible and focusable again.
  useLayoutEffect(() => {
    setSidebarOverlayHidden(Boolean(state.sidebarChat) && showOverlay)
    if (showChat) {
      flushSidebarReferences(state.activeThreadId ?? 'new')
    }
    return () => setSidebarOverlayHidden(false)
  }, [state.sidebarChat, state.activeThreadId, showOverlay, showChat])

  return (
    <div
      className="sidebar-view flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-vsc-sidebar text-vsc-fg"
      data-testid="sidebar-shell"
      hidden={!visible}
    >
      <ProviderSetupNotice state={state} />

      <Navbar
        title={navbarTitle}
        activeSubview={subview}
        hasActiveSessions={hasActiveSessions}
        taskCount={state.scheduledTasks?.tasks.length ?? 0}
        showOpenInEditor={state.sidebarChat !== undefined && !(state.sidebarChat && activeThread)}
        onNewChat={startNewChat}
        onSelectSubview={(next) => {
          setEditing(null)
          setSubview(next)
        }}
        onOpenInEditor={openInEditor}
      />

      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
        {/* Scheduled Task Editor full-panel overlay */}
        {draft && editing ? (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <ScheduledTaskEditor
              key={editing}
              state={state}
              draft={draft}
              returnLabel={subview === 'tasks' ? t('sidebar.tab.tasks') : t('sidebar.tab.sessions')}
              onChange={(value) => setDrafts((previous) => ({ ...previous, [editing]: value }))}
              onReturn={backFromTaskEditor}
              onReload={() => {
                const value = taskDraft(state, { taskId: draft.id, projectId: draft.projectId })
                if (value) setDrafts((previous) => ({ ...previous, [editing]: value }))
              }}
            />
          </div>
        ) : null}

        {/* History / Sessions full-panel subview (kept mounted to retain search query & expanded tree) */}
        <div
          id="sessions-manager"
          data-testid="history-subview"
          className="sidebar-manager min-h-0 flex-1 flex-col overflow-hidden"
          style={{ display: !draft && subview === 'history' ? 'flex' : 'none' }}
        >
          <ViewHeader
            title={t('nav.history')}
            doneLabel={t('nav.done')}
            onDone={() => setSubview('none')}
            actions={
              <>
                <IconButton
                  variant="ghost"
                  size="sm"
                  aria-label={t('sessions.newChatInEditor')}
                  title={t('sessions.newChatInEditor')}
                  onClick={() => void run('newEditor')}
                >
                  <UiIcon icon={SquareArrowOutUpRightIcon} size="sm" />
                </IconButton>
                <Button
                  variant="secondary"
                  size="xs"
                  aria-label={t('sessions.newThread')}
                  onClick={startNewChat}
                >
                  <PlusIcon size={12} aria-hidden="true" />
                  <span>{t('sessions.newChat')}</span>
                </Button>
              </>
            }
          />
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <ThreadList
              state={state}
              onOpenThread={() => {
                if (state.sidebarChat) {
                  setEditing(null)
                  setSubview('none')
                }
              }}
            />
          </div>
        </div>

        {/* Worktrees full-panel subview (kept mounted to preserve folds and scroll) */}
        <div
          id="worktrees-manager"
          data-testid="worktrees-subview"
          className="sidebar-manager min-h-0 flex-1 flex-col overflow-hidden"
          style={{ display: !draft && subview === 'worktrees' ? 'flex' : 'none' }}
        >
          <ViewHeader
            title={t('nav.worktrees')}
            doneLabel={t('nav.done')}
            onDone={() => setSubview('none')}
          />
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <WorktreeList state={state} active={!draft && subview === 'worktrees'} />
          </div>
        </div>

        {/* Scheduled Tasks full-panel subview (kept mounted to preserve folds and scroll) */}
        <div
          id="tasks-manager"
          data-testid="tasks-subview"
          className="sidebar-manager min-h-0 flex-1 flex-col overflow-hidden"
          style={{ display: !draft && subview === 'tasks' ? 'flex' : 'none' }}
        >
          <ViewHeader
            title={t('nav.tasks')}
            doneLabel={t('nav.done')}
            onDone={() => setSubview('none')}
          />
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <MachineTaskList state={state} />
          </div>
        </div>

        {/* Combined Environments & Usage full-panel subview */}
        {!draft && subview === 'env' ? (
          <EnvironmentsUsageView
            state={state}
            segment={envSegment}
            onSegmentChange={setEnvSegment}
            usageRequest={usageRequest}
            selectedUsageKey={selectedUsageKey}
            onSelectUsageKey={setSelectedUsageKey}
            onDone={() => setSubview('none')}
          />
        ) : null}

        {/* Chat-first Welcome surface when no sidebar conversation is active */}
        {showWelcome ? (
          <WelcomeSection
            state={state}
            onOpenHistory={() => setSubview('history')}
            onOpenWorktrees={() => setSubview('worktrees')}
            onOpenEnvironments={() => {
              setEnvSegment('machines')
              setSubview('env')
            }}
            onStartNewChat={startNewChat}
          />
        ) : null}

        {/* Active sidebar ChatView stays mounted while subviews overlay to protect draft/undo/scroll */}
        {state.sidebarChat ? (
          <div
            className="sidebar-conversation flex min-h-0 flex-1 flex-col"
            style={{ display: showChat ? 'flex' : 'none' }}
          >
            <ChatView
              state={state}
              onOpenHistory={() => setSubview('history')}
              onOpenWorktrees={() => setSubview('worktrees')}
              onOpenEnvironments={() => {
                setEnvSegment('machines')
                setSubview('env')
              }}
              onBackToSessions={() => {
                setSubview('history')
                void run('showSessions')
              }}
            />
          </div>
        ) : null}
      </div>

      <StatusFooter
        state={state}
        onOpenMachines={() => {
          setEditing(null)
          setEnvSegment('machines')
          setSubview('env')
        }}
        onOpenUsage={() => {
          setEditing(null)
          setEnvSegment('usage')
          setSubview('env')
        }}
      />
    </div>
  )
}
