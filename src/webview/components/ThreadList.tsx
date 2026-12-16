import { SquareArrowOutUpRightIcon, MoreHorizontalIcon, ChevronRightIcon } from '../ui/Codicons'

import { pullRequestLabel } from '../../shared/pullRequests'
import './pullRequests.css'
import { GripVerticalIcon } from 'lucide-react'
import { filterThreadListTags } from '../../shared/threadListTags'
import { compareSessions } from '../../shared/sessionSort'
import { UserIcon } from 'lucide-react'
import { useDateTimeFormat } from '../timeFormat'
import {
  Fragment,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  PinIcon,
  LoaderCircleIcon,
  CircleStopIcon,
  ArrowDownUpIcon,
  WandSparklesIcon,
  TagIcon,
} from 'lucide-react'
import { snoozeWakeLabel } from 't3-sdk/client-runtime/state/thread-settled'
import type { HostStateSnapshot, ThreadSearchMatch, ThreadSummary } from '../../shared/bridge'
import { searchThreads } from '../../shared/composerSuggestions'
import { useActions } from '../actions'
import { useLocale, useT } from '../i18n'
import { IconButton, SearchInput, StatusDot, UiIcon, type StatusDotTone } from '../ui'
import { useBridgeQuery } from '../useBridgeQuery'
import { ThreadActionsMenu } from './ThreadActionsMenu'
import { ScheduledTaskRows } from './ScheduledTaskList'
import { SessionTagMenu } from './SessionTagMenu'
import { SessionSortMenu, sessionSortLabel } from './SessionSortMenu'
import { useSessionSort } from '../sessionSortPreference'
import { withRemoteSubagents } from '../../shared/remoteSubagents'
import {
  sessionShelves,
  threadIsWorking as working,
  threadIsWaiting as waiting,
  waitingSummary,
  type SessionTreeNode,
} from '../../shared/sessionTree'
import { sessionActivityLabel } from '../../shared/sessionActivity'

// A new snooze can start just before the minute timer ticks.
function WakeLabel({ until, now }: { until: string; now: number }) {
  const [started] = useState(Date.now)
  return snoozeWakeLabel(until, { now: new Date(Math.max(started, now)).toISOString() })
}
function elapsedLabel(start: string | null | undefined, now: number): string {
  if (!start || !Number.isFinite(Date.parse(start))) return ''
  const seconds = Math.max(0, Math.floor((now - Date.parse(start)) / 1000))
  return seconds < 60
    ? '<1m'
    : seconds < 3600
      ? `${Math.floor(seconds / 60)}m`
      : `${Math.floor(seconds / 3600)}h ${Math.floor(seconds / 60) % 60}m`
}

const isRunning = (child: SessionTreeNode) =>
  working(child.thread) || waiting(child.thread) || !!child.thread.pendingRuntimeRequest

export function ThreadList({
  state,
  onSelect,
  onOpenThread,
  compact = false,
}: {
  readonly state: HostStateSnapshot
  readonly onSelect?: (threadId: string) => void
  readonly onOpenThread?: (threadId: string) => void
  readonly compact?: boolean
}) {
  const locale = useLocale()
  const t = useT()
  const [sort, setSort] = useSessionSort()
  const [sortOpen, setSortOpen] = useState(false)
  const [sortAnchor, setSortAnchor] = useState<HTMLButtonElement | null>(null)
  const closeSort = useCallback(() => setSortOpen(false), [])
  const [tagFilter, setTagFilter] = useState<ReadonlySet<string>>(new Set())
  const [tagOpen, setTagOpen] = useState(false)
  const [tagAnchor, setTagAnchor] = useState<HTMLButtonElement | null>(null)
  const closeTags = useCallback(() => setTagOpen(false), [])
  const tags = useMemo(
    () => [...new Set(state.threads.flatMap((thread) => thread.tags ?? []))].toSorted(),
    [state.threads],
  )
  // A tag removed from every thread leaves the filter, so it cannot hide the whole list with no row to uncheck.
  if ([...tagFilter].some((tag) => !tags.includes(tag)))
    setTagFilter(new Set([...tagFilter].filter((tag) => tags.includes(tag))))
  const hiddenEnvironments = [
    ...new Map(
      state.threads
        .filter((thread) => thread.hiddenThreadTags?.length)
        .map((thread) => [thread.environmentId ?? 'local', thread]),
    ).values(),
  ]
  const tagLabel = tagFilter.size
    ? t('sessions.filterByTagValue', { tags: [...tagFilter].toSorted().join(', ') })
    : t('sessions.filterByTag')
  const [draggingPin, setDraggingPin] = useState<string | null>(null)
  const [pinBusy, setPinBusy] = useState(false)
  const [stopping, setStopping] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [collapsedGroups, setCollapsedGroups] = useState<ReadonlySet<string>>(new Set())
  const [openedGroups, setOpenedGroups] = useState<ReadonlySet<string>>(new Set())
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set())
  // Remote tasks have no local child shell; expanded parents must load their roster to discover them.
  const watchedKey = useMemo(() => {
    if (state.sidebarChat) return ''
    const parents = new Set(
      state.threads.filter((thread) => !thread.readOnlyHint).map((thread) => thread.id),
    )
    return [...new Set([...expanded].map((key) => key.slice(key.indexOf(':') + 1)))]
      .filter((id) => parents.has(id))
      .slice(0, 50)
      .join('\n')
  }, [expanded, state.threads, state.sidebarChat])
  const watchedSent = useRef<string | null>(null)
  const run = useActions()
  useEffect(() => {
    if (watchedSent.current === watchedKey) return
    watchedSent.current = watchedKey
    void run('watchSessions', { threadIds: watchedKey ? watchedKey.split('\n') : [] })
  }, [watchedKey, run])
  // The chat tab's history popover unmounts when closed; its watched sessions must not stay subscribed.
  useEffect(
    () => () => {
      watchedSent.current = null
      void run('watchSessions', { threadIds: [] })
    },
    [run],
  )
  const [archiveOpen, setArchiveOpen] = useState(false)
  const [menu, setMenu] = useState<{ threadId: string; x: number; y: number } | null>(null)
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const refresh = () => setNow(Date.now())
    const timer = setInterval(refresh, 60_000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  const closeMenu = useCallback(() => setMenu(null), [])
  const menuThread = state.threads.find((thread) => thread.id === menu?.threadId)
  const query = search.trim()
  const hits = useBridgeQuery(
    'searchThreads',
    { query },
    query.length >= 2
      ? `${state.environment?.environmentId}:${state.archiveLoaded}:${state.workspaceRoots.join('\0')}:${query}`
      : null,
  )
  const sessionThreads = useMemo(
    () => filterThreadListTags(withRemoteSubagents(state.threads), tagFilter),
    [state.threads, tagFilter],
  )
  const pins = sessionThreads
    .filter(
      (thread) =>
        thread.pinned &&
        thread.relationshipToParent !== 'side-chat' &&
        !thread.archived &&
        !thread.readOnlyHint,
    )
    .toSorted((a, b) => compareSessions(a, b, sort))
  const reorderPin = async (threadId: string, beforeThreadId: string | null) => {
    if (pinBusy) return
    setPinBusy(true)
    await run('reorderPins', { threadId, beforeThreadId })
    setPinBusy(false)
    setDraggingPin(null)
  }
  const stopAgent = async (thread: ThreadSummary) => {
    if (!thread.stopSubagent || stopping) return
    setStopping(thread.id)
    await run('stopSubagent', thread.stopSubagent)
    setStopping(null)
  }
  const matching = useMemo(
    () => searchThreads(sessionThreads, query, new Set(hits.data?.map((hit) => hit.threadId))),
    [sessionThreads, query, hits.data],
  )
  const { active, snoozed, settled, archived } = useMemo(
    () => sessionShelves(sessionThreads, matching, sort),
    [sessionThreads, matching, sort],
  )
  const [closedDates, setClosedDates] = useState<ReadonlySet<string>>(new Set())
  const dated = useMemo(() => {
    const today = new Date(now)
    today.setHours(0, 0, 0, 0)
    const yesterday = new Date(today)
    yesterday.setDate(today.getDate() - 1)
    const groups = new Map<string, SessionTreeNode[]>()
    for (const node of active) {
      const { pinned, lastActiveAt, updatedAt } = node.thread
      const time = Date.parse(lastActiveAt ?? updatedAt)
      const label =
        query || !sort.startsWith('date')
          ? ''
          : pinned
            ? locale === 'zh-CN'
              ? '置顶'
              : 'Pinned'
            : time >= today.getTime()
              ? locale === 'zh-CN'
                ? '今天'
                : 'Today'
              : time >= yesterday.getTime()
                ? locale === 'zh-CN'
                  ? '昨天'
                  : 'Yesterday'
                : locale === 'zh-CN'
                  ? '更早'
                  : 'Earlier'
      const rows = groups.get(label) ?? []
      rows.push(node)
      groups.set(label, rows)
    }
    return [...groups]
  }, [active, locale, now, query, sort])
  const matchesById = useMemo(
    () => new Map<string, ThreadSearchMatch>(hits.data?.map((hit) => [hit.threadId, hit])),
    [hits.data],
  )
  const tasksByThread = useMemo(() => {
    const groups = new Map<
      string,
      NonNullable<HostStateSnapshot['scheduledTasks']>['tasks'][number][]
    >()
    for (const task of state.scheduledTasks?.tasks ?? []) {
      const key = JSON.stringify([task.originThreadId, task.projectId])
      const group = groups.get(key) ?? []
      group.push(task)
      groups.set(key, group)
    }
    return groups
  }, [state.scheduledTasks?.tasks])
  const previousChat = useRef(state.sidebarChat)
  const lastRow = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (previousChat.current && !state.sidebarChat && lastRow.current) {
      document
        .querySelector<HTMLElement>(
          '.dedicated-sessions .thread[data-thread-id="' + CSS.escape(lastRow.current) + '"]',
        )
        ?.focus({ preventScroll: true })
    }
    previousChat.current = state.sidebarChat
  }, [state.sidebarChat])
  const openThread = useCallback(
    (threadId: string, preview: boolean) => {
      lastRow.current = threadId
      if (onSelect) {
        onSelect(threadId)
        return
      }
      onOpenThread?.(threadId)
      void run('openSessionTab', { threadId, preview })
    },
    [run, onSelect, onOpenThread],
  )
  const treeRow = (node: SessionTreeNode, section: string, depth = 0): ReactNode => {
    const expansionKey = `${section}:${node.thread.id}`
    const open = !!query || expanded.has(expansionKey)
    const tasks =
      tasksByThread.get(JSON.stringify([node.thread.id, node.thread.projectId])) ?? EMPTY_TASKS
    const group = (
      name: string,
      count: number,
      children: ReactNode,
      nested = false,
      defaultOpen = true,
      scope = '',
    ) => (
      <details
        className={`session-task-group${nested ? ' nested' : ''}`}
        open={
          !!query ||
          (defaultOpen
            ? !collapsedGroups.has(`${expansionKey}:${scope}:${name}`)
            : openedGroups.has(`${expansionKey}:${scope}:${name}`))
        }
        onToggle={(event) => {
          const isOpen = event.currentTarget.open
          const key = `${expansionKey}:${scope}:${name}`
          if (defaultOpen)
            setCollapsedGroups((previous) => {
              if (previous.has(key) === !isOpen) return previous
              const next = new Set(previous)
              if (isOpen) next.delete(key)
              else next.add(key)
              return next
            })
          else
            setOpenedGroups((previous) => {
              if (previous.has(key) === isOpen) return previous
              const next = new Set(previous)
              if (isOpen) next.add(key)
              else next.delete(key)
              return next
            })
        }}
      >
        <summary>
          {name}
          <small>{count}</small>
        </summary>
        {children}
      </details>
    )
    const sideChats = node.children.filter(
      (child) => child.thread.relationshipToParent === 'side-chat',
    )
    const subagents = node.children.filter(
      (child) => child.thread.relationshipToParent !== 'side-chat',
    )

    const childRows = (name: string, children: SessionTreeNode[]) => {
      const running = children.filter(isRunning),
        past = children.filter((child) => !isRunning(child))
      const rows = (entries: SessionTreeNode[]) => (
        <div className="session-tree-children">
          {entries.map((child) => treeRow(child, section, depth + 1))}
        </div>
      )
      return (
        <div
          className="session-tree-children"
          aria-label={`${name} of ${node.thread.title || 'Untitled'}`}
        >
          {running.length && past.length ? (
            <>
              {group('Running', running.length, rows(running), true, true, name)}
              {group('Past', past.length, rows(past), true, false, name)}
            </>
          ) : children.length ? (
            children.map((child) => treeRow(child, section, depth + 1))
          ) : (
            <p className="empty-list">No subagents.</p>
          )}
        </div>
      )
    }
    return (
      <div className="session-tree-node" key={node.thread.id} data-session-depth={depth}>
        <div
          className="session-tree-row"
          onDragOver={(event) => {
            if (draggingPin && node.thread.pinned && draggingPin !== node.thread.id)
              event.preventDefault()
          }}
          onDrop={(event) => {
            if (!draggingPin || !node.thread.pinned || draggingPin === node.thread.id) return
            event.preventDefault()
            event.stopPropagation()
            void reorderPin(draggingPin, node.thread.id)
          }}
        >
          {!compact &&
          node.thread.pinned &&
          node.thread.relationshipToParent !== 'side-chat' &&
          !node.thread.archived &&
          !node.thread.readOnlyHint ? (
            <button
              className="icon-button pin-grip"
              aria-label={`Reorder pinned thread ${node.thread.title}`}
              title="Drag to reorder; use arrow keys to move"
              disabled={pinBusy}
              draggable={!pinBusy}
              onDragStart={(event) => {
                event.dataTransfer.setData('application/x-t3-pinned-thread', node.thread.id)
                event.dataTransfer.effectAllowed = 'move'
                setDraggingPin(node.thread.id)
              }}
              onDragEnd={() => setDraggingPin(null)}
              onKeyDown={(event) => {
                const index = pins.findIndex((thread) => thread.id === node.thread.id)
                if (event.key === 'ArrowUp' && index > 0) {
                  event.preventDefault()
                  void reorderPin(node.thread.id, pins[index - 1]!.id)
                }
                if (event.key === 'ArrowDown' && index < pins.length - 1) {
                  event.preventDefault()
                  void reorderPin(node.thread.id, pins[index + 2]?.id ?? null)
                }
              }}
            >
              <GripVerticalIcon size={12} />
            </button>
          ) : null}
          {!compact || node.children.length > 0 || !state.archiveLoaded ? (
            <button
              className="session-tree-toggle icon-button"
              aria-label={`${open ? 'Collapse' : 'Expand'} ${compact && !sideChats.length ? 'subagents' : 'session'} of ${node.thread.title || 'Untitled'}`}
              aria-expanded={open}
              onClick={() => {
                if (!open && !state.archiveLoaded) void run('loadArchive')
                setExpanded((previous) => {
                  const next = new Set(previous)
                  if (next.has(expansionKey)) next.delete(expansionKey)
                  else next.add(expansionKey)
                  return next
                })
              }}
            >
              <ChevronRightIcon size={12} className={open ? 'rotate-90' : ''} />
            </button>
          ) : null}
          <ThreadRow
            thread={node.thread}
            match={matchesById.get(node.thread.id)}
            selected={node.thread.id === state.activeThreadId}
            compact={compact}
            now={now}
            selectionOnly={!!onSelect}
            openThread={openThread}
            setMenu={setMenu}
          />
          {!compact ? <RowAge thread={node.thread} now={now} /> : null}
          {!compact && state.sidebarChat !== undefined ? (
            <IconButton
              size="sm"
              variant="ghost"
              className="row-editor ds-row-action"
              aria-label={`${t('sessions.openInEditor')}: ${node.thread.title}`}
              title={t('sessions.openInEditor')}
              onClick={() => void run('openEditor', { threadId: node.thread.id })}
            >
              <UiIcon icon={SquareArrowOutUpRightIcon} size="xs" />
            </IconButton>
          ) : null}
          {!compact && node.thread.stopSubagent ? (
            <IconButton
              size="sm"
              variant="ghost"
              className="subagent-stop ds-row-action"
              aria-label={`Stop subagent ${node.thread.title}`}
              title="Stop subagent"
              disabled={stopping !== null}
              onClick={() => {
                void stopAgent(node.thread)
              }}
            >
              <UiIcon icon={CircleStopIcon} size="xs" />
            </IconButton>
          ) : null}
          {!compact && !node.thread.readOnlyHint ? (
            <IconButton
              size="sm"
              variant="ghost"
              className="ds-row-more ds-row-action"
              aria-label={`${t('sessions.moreActions')}: ${node.thread.title}`}
              title={t('sessions.moreActions')}
              onClick={(event) => {
                const box = event.currentTarget.getBoundingClientRect()
                setMenu({ threadId: node.thread.id, x: box.right, y: box.bottom + 4 })
              }}
            >
              <UiIcon icon={MoreHorizontalIcon} size="xs" />
            </IconButton>
          ) : null}
        </div>
        {open ? (
          compact ? (
            node.children.length ? (
              <div
                className="session-tree-children"
                aria-label={`${sideChats.length ? 'Related chats' : 'Subagents'} of ${node.thread.title || 'Untitled'}`}
              >
                {node.children.map((child) => treeRow(child, section, depth + 1))}
              </div>
            ) : null
          ) : (
            <div className="session-expanded-groups">
              {sideChats.length
                ? group('Side chats', sideChats.length, childRows('Side chats', sideChats))
                : null}
              {group('Subagents', subagents.length, childRows('Subagents', subagents))}
              {group(
                'Scheduled tasks',
                tasks.length,
                <ScheduledTaskRows state={state} tasks={tasks} />,
              )}
            </div>
          )
        ) : null}
      </div>
    )
  }
  return (
    <aside
      className={compact ? 'compact-history' : 'projects-sidebar dedicated-sessions'}
      aria-label={compact ? 'Conversation history' : 'Sessions'}
    >
      {compact ? (
        <div className="history-heading">
          <strong>History</strong>
          <span>Current workspace</span>
        </div>
      ) : null}
      <div className="sidebar-search-row">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder={t('sessions.searchPlaceholder')}
          ariaLabel={t('sessions.searchAria')}
          clearLabel={t('sessions.clearSearch')}
          endAdornment={
            compact ? null : (
              <>
                <IconButton
                  ref={setTagAnchor}
                  size="sm"
                  variant="ghost"
                  active={tagFilter.size > 0 || tagOpen}
                  badgeDot={tagFilter.size > 0}
                  aria-label={tagLabel}
                  title={tagLabel}
                  aria-pressed={tagFilter.size > 0}
                  aria-haspopup="menu"
                  aria-expanded={tagOpen}
                  onClick={() => {
                    setTagOpen(!tagOpen)
                    setSortOpen(false)
                    setMenu(null)
                  }}
                >
                  <UiIcon icon={TagIcon} size="sm" />
                </IconButton>
                <IconButton
                  ref={setSortAnchor}
                  size="sm"
                  variant="ghost"
                  active={sortOpen}
                  aria-label={t('sessions.sortSessions')}
                  aria-haspopup="menu"
                  aria-expanded={sortOpen}
                  title={t('sessions.sortSessionsTitle', {
                    label: sessionSortLabel(sort, locale),
                  })}
                  onClick={() => {
                    setSortOpen(!sortOpen)
                    setTagOpen(false)
                    setMenu(null)
                  }}
                >
                  <UiIcon icon={ArrowDownUpIcon} size="sm" />
                </IconButton>
              </>
            )
          }
        />
      </div>
      {hits.pending ? (
        <p className="search-status" role="status">
          {t('sessions.status.searching')}
        </p>
      ) : hits.error ? (
        <p className="search-status turn-error" role="status">
          {hits.error}
        </p>
      ) : null}
      <div className="thread-sections">
        <section className="ds-shelf">
          <div className="ds-shelf-head">
            <span>{t('sessions.group.active')}</span>
            <span className="ds-shelf-count shelf-count">{active.length}</span>
          </div>
          <nav className="session-list" aria-label={t('sessions.group.activeAria')}>
            {dated.map(([label, nodes]) => (
              <Fragment key={label}>
                {label ? (
                  <button
                    className="date-toggle"
                    aria-expanded={!closedDates.has(label)}
                    onClick={() =>
                      setClosedDates((old) => {
                        const next = new Set(old)
                        if (next.has(label)) next.delete(label)
                        else next.add(label)
                        return next
                      })
                    }
                  >
                    {closedDates.has(label) ? '›' : '⌄'} {label} <span>{nodes.length}</span>
                  </button>
                ) : null}
                {!closedDates.has(label) ? nodes.map((node) => treeRow(node, 'active')) : null}
              </Fragment>
            ))}
            {draggingPin ? (
              <div
                className="pin-drop-end"
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault()
                  void reorderPin(draggingPin, null)
                }}
              >
                Move pinned thread to end
              </div>
            ) : null}
            {query &&
            !active.length &&
            !settled.length &&
            !archived.length &&
            !hits.pending &&
            !hits.error ? (
              <p className="empty-list">{t('sessions.emptySearch')}</p>
            ) : null}
            {!query && !active.length ? (
              <p className="empty-list">{t('sessions.status.noActive')}</p>
            ) : null}
          </nav>
        </section>

        {snoozed.length ? (
          <details
            className="ds-shelf history-shelf"
            key={`snoozed:${!!query}`}
            open={query ? true : undefined}
          >
            <summary className="ds-shelf-head">
              <span className="ds-shelf-head-left">
                <ChevronRightIcon size={11} className="ds-shelf-chevron" />
                <span>{t('sessions.group.snoozed')}</span>
              </span>
              <span className="ds-shelf-count shelf-count">{snoozed.length}</span>
            </summary>
            <div className="ds-shelf-list">{snoozed.map((node) => treeRow(node, 'snoozed'))}</div>
          </details>
        ) : null}

        <details
          className="ds-shelf history-shelf"
          key={`settled:${!!query}`}
          open={query ? settled.length > 0 : undefined}
        >
          <summary className="ds-shelf-head">
            <span className="ds-shelf-head-left">
              <ChevronRightIcon size={11} className="ds-shelf-chevron" />
              <span>{t('sessions.group.settled')}</span>
            </span>
            <span className="ds-shelf-count shelf-count">{settled.length}</span>
          </summary>
          <div className="ds-shelf-list">
            {settled.map((node) => treeRow(node, 'settled'))}
            {!settled.length ? (
              <p className="empty-list">{t('sessions.status.noSettled')}</p>
            ) : null}
          </div>
        </details>

        <details
          className="ds-shelf history-shelf"
          open={archiveOpen}
          onToggle={(event) => {
            const open = event.currentTarget.open
            setArchiveOpen(open)
            if (open && !state.archiveLoaded) void run('loadArchive')
          }}
        >
          <summary className="ds-shelf-head">
            <span className="ds-shelf-head-left">
              <ChevronRightIcon size={11} className="ds-shelf-chevron" />
              <span>{t('sessions.group.archive')}</span>
            </span>
            <span className="ds-shelf-count shelf-count">
              {state.archiveLoading ? (
                <LoaderCircleIcon
                  size={11}
                  className="animate-spin"
                  aria-label={t('sessions.loadingArchive')}
                />
              ) : state.archiveLoaded ? (
                archived.length
              ) : null}
            </span>
          </summary>
          <div className="ds-shelf-list">
            {state.archiveError ? (
              <p className="empty-list" role="status">
                Could not load archive.{' '}
                <button
                  className="text-button"
                  onClick={() => {
                    void run('loadArchive')
                  }}
                >
                  Retry
                </button>
              </p>
            ) : null}
            {archived.map((node) => treeRow(node, 'archive'))}
            {state.archiveLoaded &&
            !state.archiveLoading &&
            !state.archiveError &&
            !archived.length ? (
              <p className="empty-list">{t('sessions.status.noArchived')}</p>
            ) : null}
          </div>
        </details>
      </div>
      {compact ? (
        <div className="history-picker-hint">
          Switch this tab · drafts stay with each conversation
        </div>
      ) : null}
      {tagOpen && tagAnchor ? (
        <SessionTagMenu
          anchor={tagAnchor}
          tags={tags}
          selected={tagFilter}
          onChange={setTagFilter}
          environments={hiddenEnvironments}
          onToggle={(threadId) => {
            void run('threadAction', { threadId, action: 'toggle-tag-hiding' })
          }}
          onClose={closeTags}
        />
      ) : null}
      {sortOpen && sortAnchor ? (
        <SessionSortMenu anchor={sortAnchor} value={sort} onChange={setSort} onClose={closeSort} />
      ) : null}
      {menu && menuThread ? (
        <ThreadActionsMenu
          thread={menuThread}
          workspaceRoot={
            state.projects.find((project) => project.id === menuThread.projectId)?.workspaceRoot
          }
          position={menu}
          onClose={closeMenu}
        />
      ) : null}
    </aside>
  )
}

const EMPTY_TASKS: NonNullable<HostStateSnapshot['scheduledTasks']>['tasks'] = []

const RowAge = memo(function RowAge({
  thread,
  now,
}: {
  readonly thread: ThreadSummary
  readonly now: number
}) {
  const { dateTime } = useDateTimeFormat()
  const activity = sessionActivityLabel(thread.lastActiveAt, now, dateTime)
  if (!activity) return null
  const exactActivity = dateTime(new Date(thread.lastActiveAt!))
  return (
    <time
      className="thread-age ds-row-age"
      dateTime={thread.lastActiveAt!}
      title={`Last active: ${exactActivity}`}
      aria-label={`Last active: ${exactActivity}`}
    >
      {activity}
    </time>
  )
})

const ThreadRow = memo(function ThreadRow({
  thread,
  match,
  selected,
  compact,
  now,
  selectionOnly,
  openThread,
  setMenu,
}: {
  thread: ThreadSummary
  match: ThreadSearchMatch | undefined
  selected: boolean
  compact: boolean
  now: number
  selectionOnly: boolean
  openThread: (threadId: string, preview: boolean) => void
  setMenu: (menu: { threadId: string; x: number; y: number }) => void
}) {
  const t = useT()
  const { dateTime } = useDateTimeFormat()
  const isWorking = working(thread)
  const isWaiting = !isWorking && waiting(thread)
  const elapsedStart = thread.backgroundWork?.startedAt ?? thread.workingStartedAt
  const sideChatAttention = thread.sideChatAttention
    ? `Side chat needs ${thread.sideChatAttention}`
    : undefined
  const ownAttention = thread.pendingRuntimeRequest
    ? thread.pendingRuntimeRequest.kind === 'user_input'
      ? t('sessions.status.needsInput')
      : t('sessions.status.needsApproval')
    : undefined
  const attention =
    ownAttention || sideChatAttention
      ? 'input'
      : isWorking || isWaiting
        ? null
        : thread.unseen === 'failed'
          ? 'failed'
          : thread.woke
            ? 'woke'
            : thread.unseen === 'done'
              ? 'done'
              : null

  const dotTone: StatusDotTone =
    ownAttention || sideChatAttention || isWaiting
      ? 'waiting'
      : isWorking
        ? 'running'
        : thread.subagentOutcome === 'failed' || attention === 'failed'
          ? 'error'
          : attention === 'done'
            ? 'done'
            : 'idle'

  const elapsed = elapsedLabel(isWorking ? thread.workingStartedAt : elapsedStart, now)
  const pr = pullRequestLabel(thread)

  // Single highest-priority secondary line: calm, dense, zero visual clutter.
  let subtitle: ReactNode = null
  if (thread.pendingRuntimeRequest) {
    subtitle = <span className="ds-sub-waiting thread-input">{ownAttention}</span>
  } else if (sideChatAttention) {
    subtitle = <span className="ds-sub-waiting thread-input">{sideChatAttention}</span>
  } else if (isWorking) {
    subtitle = (
      <span className="ds-sub-running thread-working">
        {t('sessions.status.working')}
        {elapsed ? (
          <>
            {' · '}
            <time title={thread.workingStartedAt ?? undefined}>{elapsed}</time>
          </>
        ) : null}
      </span>
    )
  } else if (isWaiting) {
    subtitle = (
      <span className="ds-sub-waiting thread-waiting" title={waitingSummary(thread)}>
        {t('sessions.status.waiting')}
        {elapsed ? (
          <>
            {' · '}
            <time title={elapsedStart ?? undefined}>{elapsed}</time>
          </>
        ) : null}
      </span>
    )
  } else if (thread.subagentOutcome === 'failed' || attention === 'failed') {
    subtitle = (
      <span className="ds-sub-error thread-outcome failed">{t('sessions.status.failed')}</span>
    )
  } else if (thread.subagentOutcome === 'stopped') {
    subtitle = <span className="thread-outcome stopped">{t('sessions.status.stopped')}</span>
  } else if (attention === 'done') {
    subtitle = <span className="ds-sub-done thread-outcome done">{t('sessions.status.done')}</span>
  } else if (attention === 'woke') {
    subtitle = (
      <span className="ds-sub-waiting thread-outcome woke">{t('sessions.status.woke')}</span>
    )
  } else if (thread.snoozedUntil) {
    subtitle = (
      <span
        className="thread-snoozed"
        title={`Snoozed until ${dateTime(new Date(thread.snoozedUntil))}`}
      >
        wakes in <WakeLabel key={thread.snoozedUntil} until={thread.snoozedUntil} now={now} />
      </span>
    )
  } else if (match) {
    subtitle = (
      <span className="thread-match">
        {match.source === 'user' ? t('sessions.status.you') : t('sessions.status.assistant')}:{' '}
        {match.snippet}
      </span>
    )
  } else if (thread.readOnlyHint) {
    subtitle = <span>{thread.readOnlyHint}</span>
  } else {
    const parts: ReactNode[] = []
    if (thread.branch) parts.push(<span key="branch">{thread.branch}</span>)
    if (pr)
      parts.push(
        <span key="pr" className="ds-sub-pr thread-pr">
          {pr}
        </span>,
      )
    if (thread.environmentLabel) parts.push(<span key="env">{thread.environmentLabel}</span>)
    if (thread.tags?.length)
      parts.push(
        <span key="tags" className="ds-sub-tag">
          {thread.tags.map((tag) => `#${tag}`).join(' ')}
        </span>,
      )
    if (parts.length) subtitle = parts
  }

  return (
    <button
      key={thread.id}
      data-thread-id={thread.id}
      disabled={!!thread.readOnlyHint}
      title={thread.readOnlyHint}
      className={`thread${selected ? ' active' : ''}`}
      onClick={(event) => {
        openThread(thread.id, event.detail < 2)
      }}
      onDoubleClick={selectionOnly ? undefined : () => openThread(thread.id, false)}
      onContextMenu={
        compact || thread.readOnlyHint
          ? undefined
          : (event) => {
              event.preventDefault()
              setMenu({ threadId: thread.id, x: event.clientX, y: event.clientY })
            }
      }
      onKeyDown={(event) => {
        if (
          !compact &&
          !thread.readOnlyHint &&
          (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10'))
        ) {
          event.preventDefault()
          const box = event.currentTarget.getBoundingClientRect()
          setMenu({ threadId: thread.id, x: box.left + 16, y: box.bottom })
        }
      }}
      aria-label={thread.title || t('app.untitledSession')}
      aria-description={
        ownAttention ??
        sideChatAttention ??
        (isWorking
          ? t('sessions.status.working')
          : isWaiting
            ? waitingSummary(thread)
            : thread.subagentOutcome === 'failed'
              ? 'Subagent failed'
              : thread.subagentOutcome === 'stopped'
                ? 'Subagent stopped'
                : attention
                  ? {
                      input: 'Input needed',
                      failed: 'Unread: failed',
                      woke: 'Unread: woke from snooze',
                      done: 'Unread: finished',
                    }[attention]
                  : undefined)
      }
      aria-current={selected ? 'page' : undefined}
    >
      <StatusDot tone={dotTone} {...(attention ? { className: `thread-dot ${attention}` } : {})} />
      <span className="ds-row-body">
        <span className="ds-row-title-line">
          <span
            className="thread-title ds-row-title"
            title={thread.title || t('app.untitledSession')}
          >
            {thread.title || t('app.untitledSession')}
          </span>
          {thread.pinned ? <PinIcon size={11} className="ds-row-pin" aria-hidden="true" /> : null}
          {thread.guestShare ? (
            <span title="Shared with guest" aria-label="Shared with guest">
              <UserIcon size={11} className="ds-row-pin" />
            </span>
          ) : null}
          {thread.pendingGuestMessageCount ? (
            <span
              className="guest-message-badge"
              title="Guest messages waiting"
              aria-label={`${thread.pendingGuestMessageCount} guest messages waiting`}
            >
              {thread.pendingGuestMessageCount}
            </span>
          ) : null}
          {thread.titleRegenerating ? (
            <span
              className="thread-retitling"
              title="Generating a new title…"
              aria-label="Generating a new title"
            >
              <WandSparklesIcon size={11} />
            </span>
          ) : null}
        </span>
        {subtitle ? <span className="ds-row-sub">{subtitle}</span> : null}
      </span>
    </button>
  )
})
