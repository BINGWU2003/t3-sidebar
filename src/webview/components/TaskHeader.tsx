import {
  ArrowLeftIcon,
  CalendarClockIcon,
  ChevronRightIcon,
  CopyIcon,
  CheckIcon,
  GlobeIcon,
  HistoryIcon,
  MoreHorizontalIcon,
  PlusIcon,
  SearchIcon,
  SquareArrowOutUpRightIcon,
} from '../ui/Codicons'
import { WandSparklesIcon } from 'lucide-react'
import { useMemo, useState, type MouseEvent } from 'react'
import type { HostStateSnapshot, ThreadSummary } from '../../shared/bridge'
import {
  contextUsageBand,
  contextUsagePercent,
  contextUsageTooltip,
  formatContextUsageTokens,
} from '../../shared/contextUsage'
import { useActions } from '../actions'
import { useT } from '../i18n'
import { cn } from '../lib/utils'
import { Badge, Button, IconButton, Progress, UiIcon } from '../ui'
import { ConversationPullRequest } from './ConversationPullRequest'
import { GuestShareIndicator } from './GuestShareControls'
import { WorktreeHeader } from './WorktreeHeader'

export interface TaskHeaderProps {
  readonly state: HostStateSnapshot
  readonly thread: ThreadSummary | undefined
  readonly sidebar: boolean
  readonly findOpen: boolean
  readonly scheduledOpen: boolean
  readonly historyOpen: boolean
  readonly creating: boolean
  readonly onToggleFind: () => void
  readonly onToggleScheduled: () => void
  readonly onToggleHistory: () => void
  readonly onHistoryAnchor: (el: HTMLButtonElement | null) => void
  readonly onNewChat: () => void
  readonly onOpenThreadMenu: (event: MouseEvent<HTMLButtonElement>) => void
  readonly onBackToSessions?: () => void
}

/**
 * Cline-style collapsible TaskHeader docked at the top of an active ChatView.
 * Displays the task title, PR badge, Context Window progress bar, and an expandable
 * details drawer with first prompt preview, Worktree, Machine, and secondary actions.
 */
export function TaskHeader({
  state,
  thread,
  sidebar,
  findOpen,
  scheduledOpen,
  historyOpen,
  creating,
  onToggleFind,
  onToggleScheduled,
  onToggleHistory,
  onHistoryAnchor,
  onNewChat,
  onOpenThreadMenu,
  onBackToSessions,
}: TaskHeaderProps) {
  const run = useActions()
  const t = useT()
  const [expanded, setExpanded] = useState(
    () => localStorage.getItem('t3.task.expanded') !== 'false',
  )
  const [copiedPrompt, setCopiedPrompt] = useState(false)

  const usage = state.contextUsage
  const usagePercent = usage ? contextUsagePercent(usage) : null
  const usageTone =
    usagePercent === null
      ? 'info'
      : contextUsageBand(usagePercent) === 'error'
        ? 'err'
        : contextUsageBand(usagePercent) === 'warning'
          ? 'warn'
          : 'info'

  const firstPrompt = useMemo(() => {
    const firstUser = state.transcript.find((entry) => entry.item.type === 'user_message')
    if (!firstUser || firstUser.item.type !== 'user_message') return null
    return firstUser.item.text.trim() || null
  }, [state.transcript])

  const project = state.projects.find(
    (item) => item.id === (thread?.projectId ?? state.draft.projectId),
  )
  const envLabel =
    state.remoteSession?.label ?? state.environments?.local?.label ?? state.environment?.label
  const scheduledCount = thread
    ? (state.scheduledTasks?.tasks.filter(
        (task) => task.projectId === thread.projectId && task.originThreadId === thread.id,
      ).length ?? 0)
    : 0

  const title = thread?.title || t('chat.newConversation')

  return (
    <div
      data-testid="task-header"
      className={cn(
        'shrink-0 border-b border-vsc-border px-3 py-2',
        sidebar ? 'bg-vsc-sidebar' : 'bg-vsc-editor',
      )}
    >
      <div className="t3-readable-col">
        <div
          className={cn(
            'flex flex-col gap-1.5 rounded-[6px] border border-vsc-border bg-surface-1 px-2.5 py-2 transition-colors duration-100',
            expanded && 'border-vsc-border-strong',
          )}
        >
          {/* Top row: optional back + expand chevron + title + PR + compact actions */}
          <div className="flex min-w-0 items-center gap-1.5">
            {sidebar ? (
              <IconButton
                size="sm"
                variant="ghost"
                aria-label={t('chat.backToSessions')}
                title={t('chat.backToSessions')}
                onClick={() => {
                  if (onBackToSessions) onBackToSessions()
                  else void run('showSessions')
                }}
              >
                <UiIcon icon={ArrowLeftIcon} size="md" />
              </IconButton>
            ) : null}
            <button
              type="button"
              data-testid="task-header-toggle"
              aria-expanded={expanded}
              aria-label={expanded ? t('taskHeader.collapse') : t('taskHeader.expand')}
              onClick={() => {
                localStorage.setItem('t3.task.expanded', String(!expanded))
                setExpanded(!expanded)
              }}
              className="chat-heading flex min-w-0 flex-1 items-center gap-1.5 border-0 bg-transparent p-0 text-left text-vsc-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vsc-focus"
            >
              <ChevronRightIcon
                size={13}
                aria-hidden="true"
                className={cn(
                  'shrink-0 text-vsc-desc transition-transform duration-150',
                  expanded && 'rotate-90',
                )}
              />
              <strong
                data-testid="task-header-title"
                className="min-w-0 flex-1 truncate text-[0.78125rem] font-semibold"
                title={title}
                onDoubleClick={
                  thread
                    ? (event) => {
                        event.preventDefault()
                        event.stopPropagation()
                        window.getSelection()?.removeAllRanges()
                        void run('threadAction', { threadId: thread.id, action: 'rename' })
                      }
                    : undefined
                }
              >
                {title}
              </strong>
              {thread?.titleRegenerating ? (
                <WandSparklesIcon
                  size={12}
                  className="shrink-0 text-vsc-link"
                  aria-label="Generating a new title"
                />
              ) : null}
            </button>

            <div className="flex shrink-0 items-center gap-0.5">
              {thread ? (
                <IconButton
                  size="sm"
                  variant="ghost"
                  active={scheduledOpen}
                  aria-label={t('chat.scheduledTasks')}
                  title={`${t('chat.scheduledTasks')} (${scheduledCount})`}
                  aria-expanded={scheduledOpen}
                  onClick={onToggleScheduled}
                >
                  <UiIcon icon={CalendarClockIcon} size="md" />
                </IconButton>
              ) : null}

              {thread ? (
                <IconButton
                  size="sm"
                  variant="ghost"
                  active={findOpen}
                  aria-label={t('chat.findInSession')}
                  title={t('chat.findInSessionTitle')}
                  onClick={onToggleFind}
                >
                  <UiIcon icon={SearchIcon} size="md" />
                </IconButton>
              ) : null}

              {!sidebar ? (
                <>
                  <IconButton
                    ref={onHistoryAnchor}
                    size="sm"
                    variant="ghost"
                    active={historyOpen}
                    aria-label={t('chat.history')}
                    title={t('chat.historyTitle')}
                    aria-expanded={historyOpen}
                    aria-controls={historyOpen ? 'session-history' : undefined}
                    onClick={onToggleHistory}
                  >
                    <UiIcon icon={HistoryIcon} size="md" />
                  </IconButton>
                  <IconButton
                    size="sm"
                    variant="ghost"
                    aria-label={t('chat.openNewChatInEditor')}
                    title={t('chat.openNewChatInEditor')}
                    disabled={creating}
                    onClick={onNewChat}
                  >
                    <UiIcon icon={PlusIcon} size="md" />
                  </IconButton>
                </>
              ) : thread && document.body.dataset.nativeNavigation !== 'true' ? (
                <IconButton
                  size="sm"
                  variant="ghost"
                  className="open-editor"
                  aria-label={t('chat.openInEditor')}
                  title={t('chat.openInEditor')}
                  onClick={() => void run('openEditor', { threadId: thread.id })}
                >
                  <UiIcon icon={SquareArrowOutUpRightIcon} size="md" />
                </IconButton>
              ) : null}

              {thread ? (
                <IconButton
                  size="sm"
                  variant="ghost"
                  aria-label={t('chat.threadActions')}
                  title={t('chat.threadActions')}
                  onClick={onOpenThreadMenu}
                >
                  <UiIcon icon={MoreHorizontalIcon} size="md" />
                </IconButton>
              ) : null}
            </div>
          </div>

          {/* Wrapping metadata row (Worktree, PR, Guest sharing) — prevents narrow-sidebar clipping */}
          {thread && expanded ? (
            <div className="flex flex-wrap items-center gap-1.5 empty:hidden">
              <WorktreeHeader state={state} />
              <ConversationPullRequest key={`pr:${thread.id}`} thread={thread} />
              <GuestShareIndicator key={`guest:${thread.id}`} thread={thread} />
              {thread.pendingGuestMessageCount ? (
                <Badge
                  tone="warn"
                  title="Guest messages waiting"
                  aria-label={`${thread.pendingGuestMessageCount} guest messages waiting`}
                >
                  {thread.pendingGuestMessageCount}
                </Badge>
              ) : null}
            </div>
          ) : null}

          {/* Context window progress bar */}
          {usage && usagePercent !== null ? (
            <div
              data-testid="task-header-context"
              title={contextUsageTooltip(usage, usagePercent)}
              className="flex items-center gap-2 text-[0.6875rem] text-vsc-desc tabular-nums"
            >
              <span className="shrink-0">{t('taskHeader.context')}</span>
              <Progress
                value={usagePercent}
                tone={usageTone}
                ariaLabel={contextUsageTooltip(usage, usagePercent)}
                className="flex-1"
              />
              <span className="shrink-0">
                {formatContextUsageTokens(usage.usedTokens)} /{' '}
                {formatContextUsageTokens(usage.maxTokens)}
              </span>
            </div>
          ) : null}

          {/* Expandable details drawer */}
          {expanded && thread && (firstPrompt || state.transcript.length > 0) ? (
            <div
              data-testid="task-header-details"
              className="flex flex-col gap-2 border-t border-vsc-border pt-2 text-[0.71875rem] text-vsc-desc"
            >
              {firstPrompt ? (
                <p className="m-0 line-clamp-3 leading-relaxed text-vsc-fg/90">{firstPrompt}</p>
              ) : null}

              <div className="flex flex-wrap items-center gap-1.5">
                {project ? (
                  <Badge title={project.workspaceRoot}>
                    {project.workspaceRoot || project.title}
                  </Badge>
                ) : null}
                {envLabel ? <Badge>{envLabel}</Badge> : null}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {firstPrompt ? (
                  <Button
                    variant="secondary"
                    size="xs"
                    onClick={() => {
                      void run('copyText', { text: firstPrompt }).then((ok) => {
                        if (ok) setCopiedPrompt(true)
                      })
                    }}
                  >
                    {copiedPrompt ? <CheckIcon size={11} /> : <CopyIcon size={11} />}
                    <span>{t('taskHeader.copySummary')}</span>
                  </Button>
                ) : null}

                <Button variant="secondary" size="xs" onClick={() => void run('openWebUi')}>
                  <GlobeIcon size={11} />
                  <span>{t('chat.openInBrowser')}</span>
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
