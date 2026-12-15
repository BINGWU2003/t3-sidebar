import { ArrowRightIcon, GitBranchIcon, MessageSquarePlusIcon } from 'lucide-react'
import { useMemo } from 'react'
import type { HostStateSnapshot, ThreadSummary } from '../../shared/bridge'
import { useActions } from '../actions'
import { useT } from '../i18n'
import { Badge, Button, StatusDot, type StatusDotTone } from '../ui'
import { T3SidebarIcon } from './T3SidebarIcon'

function threadStatusInfo(
  thread: ThreadSummary,
  t: ReturnType<typeof useT>,
): {
  readonly tone: StatusDotTone
  readonly badge?: { readonly label: string; readonly tone: 'info' | 'warn' | 'err' | 'ok' }
} {
  if (thread.pendingRuntimeRequest) {
    const isInput = thread.pendingRuntimeRequest.kind === 'user_input'
    return {
      tone: 'waiting',
      badge: {
        label: isInput ? t('sessions.status.needsInput') : t('sessions.status.needsApproval'),
        tone: 'warn',
      },
    }
  }
  if (thread.activeRunId || thread.waitingOnSubagents) {
    return { tone: 'running', badge: { label: t('sessions.status.running'), tone: 'info' } }
  }
  if (thread.unseen === 'failed' || thread.status === 'error') {
    return { tone: 'error', badge: { label: t('sessions.status.error'), tone: 'err' } }
  }
  const prNumber = thread.linkedPullRequest?.number ?? thread.pullRequests?.[0]?.number
  if (prNumber) {
    return { tone: 'done', badge: { label: `PR #${prNumber}`, tone: 'ok' } }
  }
  return { tone: thread.unseen === 'done' ? 'done' : 'idle' }
}

function relativeAge(iso: string | undefined): string {
  if (!iso) return ''
  const diffMs = Date.now() - Date.parse(iso)
  if (!Number.isFinite(diffMs) || diffMs < 0) return ''
  const mins = Math.floor(diffMs / 60_000)
  if (mins < 1) return '<1m'
  if (mins < 60) return `${mins}m`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h`
  const days = Math.floor(hours / 24)
  return `${days}d`
}

export interface WelcomeSectionProps {
  readonly state: HostStateSnapshot
  readonly onOpenHistory?: () => void
  readonly onOpenWorktrees?: () => void
  readonly onOpenEnvironments?: () => void
  readonly onStartNewChat?: () => void
  readonly onSelectThread?: (threadId: string) => void
  /** When true (inside an active empty ChatView), omit the standalone Start Chat CTA since Composer is mounted directly below. */
  readonly embeddedInChat?: boolean
}

/** Cline-style Welcome screen with quick Worktree/Environment shortcuts and Recent Sessions preview. */
export function WelcomeSection({
  state,
  onOpenHistory,
  onOpenWorktrees,
  onOpenEnvironments,
  onStartNewChat,
  onSelectThread,
  embeddedInChat = false,
}: WelcomeSectionProps) {
  const run = useActions()
  const t = useT()

  const visibleThreads = useMemo(() => {
    return state.threads
      .filter(
        (thread) =>
          !thread.archived &&
          thread.relationshipToParent !== 'subagent' &&
          thread.relationshipToParent !== 'side-chat',
      )
      .toSorted((a, b) => {
        const aTime = Date.parse(a.updatedAt ?? a.createdAt ?? '') || 0
        const bTime = Date.parse(b.updatedAt ?? b.createdAt ?? '') || 0
        return bTime - aTime
      })
  }, [state.threads])

  const recentThreads = visibleThreads.slice(0, 4)
  const currentWorktree =
    state.worktrees?.items.find((item) => item.openInWindow) ??
    state.worktrees?.items.find((item) => item.root) ??
    state.worktrees?.items[0]
  const currentBranch = currentWorktree?.branch
  const projectLabel =
    state.projects.find((project) => project.id === state.draft.projectId)?.title ??
    state.projects[0]?.title
  const envLabel = state.environments?.local?.label ?? state.environment?.label ?? t('env.local')

  const openThread = (threadId: string) => {
    if (onSelectThread) {
      onSelectThread(threadId)
      return
    }
    void run('selectThread', { threadId })
  }

  return (
    <div
      data-testid="welcome-section"
      className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3.5 py-5"
    >
      <div className="t3-readable-col flex flex-col gap-5">
        {/* Hero */}
        <div className="flex flex-col items-center gap-2 pt-2 text-center">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-vsc-border-strong bg-surface-2 text-vsc-fg">
            <T3SidebarIcon className="h-5 w-5" />
          </div>
          <h1 className="m-0 text-[0.9375rem] font-semibold tracking-tight text-vsc-fg">
            {t('welcome.title')}
          </h1>
          <p className="m-0 max-w-[300px] text-[0.75rem] leading-relaxed text-vsc-desc">
            {t('welcome.subtitle')}
          </p>

          {/* Quick Worktree & Environment chips */}
          <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5">
            {currentBranch ? (
              onOpenWorktrees ? (
                <button
                  type="button"
                  data-testid="welcome-worktree-chip"
                  onClick={onOpenWorktrees}
                  className="inline-flex items-center gap-1.5 rounded-[6px] border border-vsc-border bg-surface-1 px-2.5 py-1 text-[0.71875rem] text-vsc-fg transition-colors duration-100 hover:border-vsc-border-strong hover:bg-surface-2"
                >
                  <GitBranchIcon size={12} className="text-vsc-desc" aria-hidden="true" />
                  <span className="max-w-[140px] truncate font-medium">{currentBranch}</span>
                  <span className="text-vsc-desc">· {t('welcome.worktreeChip')}</span>
                </button>
              ) : (
                <span
                  data-testid="welcome-worktree-chip"
                  className="inline-flex items-center gap-1.5 rounded-[6px] border border-vsc-border bg-surface-1 px-2.5 py-1 text-[0.71875rem] text-vsc-fg"
                >
                  <GitBranchIcon size={12} className="text-vsc-desc" aria-hidden="true" />
                  <span className="max-w-[140px] truncate font-medium">{currentBranch}</span>
                  <span className="text-vsc-desc">· {t('welcome.worktreeChip')}</span>
                </span>
              )
            ) : null}
            {onOpenEnvironments ? (
              <button
                type="button"
                data-testid="welcome-env-chip"
                onClick={onOpenEnvironments}
                className="inline-flex items-center gap-1.5 rounded-[6px] border border-vsc-border bg-surface-1 px-2.5 py-1 text-[0.71875rem] text-vsc-fg transition-colors duration-100 hover:border-vsc-border-strong hover:bg-surface-2"
              >
                <StatusDot tone="done" />
                <span className="font-medium">{envLabel}</span>
                {projectLabel ? <span className="text-vsc-desc">· {projectLabel}</span> : null}
              </button>
            ) : (
              <span
                data-testid="welcome-env-chip"
                className="inline-flex items-center gap-1.5 rounded-[6px] border border-vsc-border bg-surface-1 px-2.5 py-1 text-[0.71875rem] text-vsc-fg"
              >
                <StatusDot tone="done" />
                <span className="font-medium">{envLabel}</span>
                {projectLabel ? <span className="text-vsc-desc">· {projectLabel}</span> : null}
              </span>
            )}
          </div>

          {!embeddedInChat && onStartNewChat ? (
            <div className="mt-2">
              <Button
                variant="primary"
                size="md"
                data-testid="welcome-start-chat"
                onClick={onStartNewChat}
              >
                <MessageSquarePlusIcon size={14} aria-hidden="true" />
                <span>{t('welcome.startChat')}</span>
              </Button>
            </div>
          ) : null}
        </div>

        {/* Recent Sessions Preview */}
        <section aria-label={t('welcome.recentSessions')} className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-[0.6875rem] font-semibold tracking-wider text-vsc-desc uppercase">
              {t('welcome.recentSessions')}
            </span>
            {visibleThreads.length > 0 && onOpenHistory ? (
              <button
                type="button"
                data-testid="welcome-view-all-history"
                onClick={onOpenHistory}
                className="inline-flex items-center gap-1 border-0 bg-transparent p-0 text-[0.71875rem] text-vsc-link hover:underline"
              >
                <span>{t('welcome.viewAll', { count: visibleThreads.length })}</span>
                <ArrowRightIcon size={11} aria-hidden="true" />
              </button>
            ) : null}
          </div>

          {recentThreads.length === 0 ? (
            <p className="m-0 rounded-[6px] border border-dashed border-vsc-border px-3 py-4 text-center text-[0.75rem] text-vsc-desc">
              {t('welcome.noSessions')}
            </p>
          ) : (
            <div className="flex flex-col gap-1">
              {recentThreads.map((thread) => {
                const status = threadStatusInfo(thread, t)
                const age = relativeAge(thread.updatedAt ?? thread.createdAt)
                return (
                  <button
                    key={thread.id}
                    type="button"
                    data-thread-id={thread.id}
                    data-testid={`welcome-recent-${thread.id}`}
                    onClick={() => openThread(thread.id)}
                    className="flex w-full flex-col gap-1 rounded-[6px] border border-vsc-border bg-surface-1 px-2.5 py-2 text-left text-vsc-fg transition-colors duration-100 hover:border-vsc-border-strong hover:bg-list-hover"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <StatusDot tone={status.tone} />
                      <span className="min-w-0 flex-1 truncate text-[0.78125rem] font-medium">
                        {thread.title || t('app.untitledSession')}
                      </span>
                      {age ? (
                        <span className="shrink-0 text-[0.6875rem] text-vsc-faint tabular-nums">
                          {age}
                        </span>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 pl-3.5 text-[0.6875rem] text-vsc-desc">
                      {status.badge ? (
                        <Badge tone={status.badge.tone}>{status.badge.label}</Badge>
                      ) : null}
                      {thread.branch ? (
                        <span className="truncate font-mono text-[0.65625rem]">
                          {thread.branch}
                        </span>
                      ) : null}
                      {thread.environmentLabel ? (
                        <span className="truncate">· {thread.environmentLabel}</span>
                      ) : null}
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
