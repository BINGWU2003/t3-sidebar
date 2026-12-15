import { readDraftSelection } from '../composerDrafts'
import { ConversationPullRequest } from './ConversationPullRequest'
import { GuestShareIndicator, GuestPendingMessages } from './GuestShareControls'
import type { SessionSearchOptions } from '../../shared/sessionSearch'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  MoreHorizontalIcon,
  SquareArrowOutUpRightIcon,
  ChevronDownIcon,
  GlobeIcon,
  BotIcon,
  ArrowLeftIcon,
  MessagesSquareIcon,
  CornerDownLeftIcon,
  SearchIcon,
  HistoryIcon,
  PlusIcon,
  CalendarClockIcon,
  WandSparklesIcon,
} from 'lucide-react'
import type { HostStateSnapshot } from '../../shared/bridge'
import { useActions } from '../actions'
import { useT } from '../i18n'
import { IconButton, UiIcon } from '../ui'
import { Composer } from './Composer'
import { TranscriptView } from './TranscriptView'
import { TurnAnnouncer } from './TurnAnnouncer'
import type { AssistantCitation } from '../../shared/messageCitations.js'
import { withAssistantCitationComment } from '../../shared/messageCitations.js'
import { readDraft, updateDraft } from '../composerDrafts'
import {
  insertAssistantQuote,
  syncAssistantQuoteLabels,
  type ComposerContext,
} from '../../shared/composerContext'
import type { TextSelection } from '../../shared/composerAttachments'
import { AssistantSelectionMenu } from './AssistantSelectionMenu'
import { CitationCommentEditor } from './CitationCommentEditor'
import type { AssistantCitationSourceAnchor } from './t3/assistantTextSelection'
import { ThreadActionsMenu } from './ThreadActionsMenu'
import { SessionFind, type SearchTarget } from './SessionFind'
import { useSearchPreferences } from '../searchPreferences'
import { ScheduledTaskList } from './ScheduledTaskList'
import { SessionHistory } from './SessionHistory'
import { WorktreeHeader } from './WorktreeHeader'

/** Short enough to stay readable as a draft token, and checked against the draft so one cannot shadow another. */
function quoteContextId(contexts: ReadonlyArray<ComposerContext>): string {
  const taken = (id: string) =>
    contexts.some((context) => context.type === 'assistant' && context.contextId === id)
  for (let attempt = 0; attempt < 8; attempt++) {
    const id = `quote_${crypto.randomUUID().replaceAll('-', '').slice(0, 8)}`
    if (!taken(id)) return id
  }
  // A short id that keeps colliding would drop a quote's payload at send; length beats readability there.
  return `quote_${crypto.randomUUID().replaceAll('-', '')}`
}
export function ChatView({ state }: { readonly state: HostStateSnapshot }) {
  const t = useT()
  const sidebar = state.sidebarChat === true
  const readOnly = state.access?.readOnly === true
  const [taking, setTaking] = useState(false)
  const newChatLabel =
    sidebar || document.body.dataset.secondaryChat === 'true'
      ? t('chat.newChat')
      : t('chat.openNewChatInEditor')
  const [searchPreferences, setSearchPreferences] = useSearchPreferences(state)
  const [findOpen, setFindOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [scheduledOpen, setScheduledOpen] = useState(false)
  const [creating, setCreating] = useState(false)
  const [historyAnchor, setHistoryAnchor] = useState<HTMLButtonElement | null>(null)
  const closeHistory = useCallback(() => setHistoryOpen(false), [])
  const [searchOptions, setSearchOptions] = useState<SessionSearchOptions | null>(null)
  const [searchTarget, setSearchTarget] = useState<SearchTarget | null>(null)
  const closeFind = useCallback(() => {
    setFindOpen(false)
    setSearchTarget(null)
    setSearchOptions(null)
  }, [])
  const [previousThread, setPreviousThread] = useState(state.activeThreadId)
  if (previousThread !== state.activeThreadId) {
    setPreviousThread(state.activeThreadId)
    setFindOpen(false)
    setSearchTarget(null)
    setSearchOptions(null)
    setHistoryOpen(false)
    setScheduledOpen(false)
  }
  const [threadMenu, setThreadMenu] = useState<{
    x: number
    y: number
    alignRight?: boolean
  } | null>(null)
  const closeThreadMenu = useCallback(() => setThreadMenu(null), [])
  const [viewport, setViewport] = useState<HTMLDivElement | null>(null)
  const composerSelection = useRef<TextSelection | undefined>(undefined)
  const rememberSelection = useCallback((selection: TextSelection) => {
    composerSelection.current = selection
  }, [])
  const [commentTarget, setCommentTarget] = useState<{
    citation: AssistantCitation
    draftKey: string
    index?: number
    selection?: TextSelection
    anchor?: AssistantCitationSourceAnchor
  } | null>(null)
  const [citationTarget, setCitationTarget] = useState<AssistantCitation | null>(null)
  const selectMatch = useCallback((target: SearchTarget | null) => {
    setSearchTarget(target)
    if (target) setCitationTarget(null)
  }, [])
  const [previousEpoch, setPreviousEpoch] = useState(state.access?.epoch)
  if (previousThread !== state.activeThreadId || previousEpoch !== state.access?.epoch) {
    setPreviousEpoch(state.access?.epoch)
    setCommentTarget(null)
    setThreadMenu(null)
  }
  useEffect(() => {
    composerSelection.current = state.activeThreadId
      ? readDraftSelection(state.activeThreadId)
      : undefined
  }, [state.activeThreadId, state.access?.epoch])
  const run = useActions()
  /** Where a new quote lands: the caret the composer last reported, or the end of that conversation's draft. */
  const quoteTarget = useCallback(() => {
    const draftKey = state.activeThreadId ?? 'new'
    const end = readDraft(draftKey).text.length
    return { draftKey, selection: composerSelection.current ?? { start: end, end } }
  }, [state.activeThreadId])
  /** Returns the caret the insertion left, so the caller focuses the composer once the editor it may have opened is gone. */
  const insertQuote = useCallback(
    (citation: AssistantCitation, draftKey: string, selection?: TextSelection) => {
      let cursor: number | undefined
      updateDraft(
        draftKey,
        (draft) => {
          const context = {
            type: 'assistant' as const,
            citation,
            contextId: quoteContextId(draft.contexts),
          }
          const contexts = [...draft.contexts, context]
          const inserted = insertAssistantQuote(
            draft.text,
            context,
            selection ?? { start: draft.text.length, end: draft.text.length },
            draft.contexts,
          )
          // Repeated citations share a number; inserting before another quote also renumbers it.
          // Replay the final labels together, rather than nesting a layout-effect edit inside insertText.
          const synced = syncAssistantQuoteLabels(inserted.text, contexts)
          cursor = synced?.map(inserted.cursor) ?? inserted.cursor
          return { ...draft, text: synced?.text ?? inserted.text, contexts }
        },
        'take-focus',
      )
      return cursor
    },
    [],
  )
  const openComment = useCallback(
    (citation: AssistantCitation, anchor: AssistantCitationSourceAnchor) =>
      setCommentTarget({ citation, anchor, ...quoteTarget() }),
    [quoteTarget],
  )
  useEffect(() => {
    const open = (event: Event) => {
      if (!(event instanceof CustomEvent)) return
      const citation: AssistantCitation = event.detail
      if (citation.environmentId !== state.environment?.environmentId) return
      setSearchTarget(null)
      setCitationTarget(citation)
      if (citation.threadId !== state.activeThreadId)
        void run('selectThread', { threadId: citation.threadId }).then((ok) => {
          if (!ok) setCitationTarget(null)
        })
    }
    window.addEventListener('t3-open-citation', open)
    return () => window.removeEventListener('t3-open-citation', open)
  }, [run, state.activeThreadId, state.environment?.environmentId])
  const thread = state.threads.find((item) => item.id === state.activeThreadId)
  const parent =
    thread?.relationshipToParent === 'subagent' || thread?.relationshipToParent === 'side-chat'
      ? state.threads.find((entry) => entry.id === thread.parentThreadId)
      : undefined
  const project = state.projects.find(
    (item) => item.id === (thread?.projectId ?? state.draft.projectId),
  )
  const actions = (
    <>
      {thread ? <GuestShareIndicator key={thread.id} thread={thread} /> : null}
      {thread?.pendingGuestMessageCount ? (
        <span
          className="guest-message-badge"
          title="Guest messages waiting"
          aria-label={`${thread.pendingGuestMessageCount} guest messages waiting`}
        >
          {thread.pendingGuestMessageCount}
        </span>
      ) : null}
      <WorktreeHeader state={state} />
      {thread ? <ConversationPullRequest key={thread.id} thread={thread} /> : null}
      {thread ? (
        <IconButton
          aria-label={t('chat.scheduledTasks')}
          title={`${t('chat.scheduledTasks')} (${state.scheduledTasks?.tasks.filter((task) => task.projectId === thread.projectId && task.originThreadId === thread.id).length ?? 0})`}
          aria-expanded={scheduledOpen}
          onClick={() => setScheduledOpen(!scheduledOpen)}
        >
          <UiIcon icon={CalendarClockIcon} size="md" />
        </IconButton>
      ) : null}
      {thread ? (
        <IconButton
          aria-label={t('chat.findInSession')}
          title={t('chat.findInSessionTitle')}
          onClick={() => {
            setHistoryOpen(false)
            if (findOpen) closeFind()
            else setFindOpen(true)
          }}
        >
          <UiIcon icon={SearchIcon} size="md" />
        </IconButton>
      ) : null}
      {sidebar ? null : (
        <IconButton
          ref={setHistoryAnchor}
          aria-label={t('chat.history')}
          title={t('chat.historyTitle')}
          aria-expanded={historyOpen}
          aria-controls={historyOpen ? 'session-history' : undefined}
          onClick={() => {
            setHistoryOpen(!historyOpen)
            setThreadMenu(null)
          }}
        >
          <UiIcon icon={HistoryIcon} size="md" />
        </IconButton>
      )}
      <IconButton
        aria-label={newChatLabel}
        title={newChatLabel}
        disabled={creating}
        onClick={() => {
          setCreating(true)
          setHistoryOpen(false)
          void run('newChatTab').finally(() => setCreating(false))
        }}
      >
        <UiIcon icon={PlusIcon} size="md" />
      </IconButton>
      <IconButton
        aria-label="Open Web UI"
        title={t('chat.openInBrowser')}
        onClick={() => {
          void run('openWebUi')
        }}
      >
        <UiIcon icon={GlobeIcon} size="md" />
      </IconButton>
      {thread ? (
        <IconButton
          aria-label={t('chat.threadActions')}
          onClick={(event) => {
            const box = event.currentTarget.getBoundingClientRect()
            setThreadMenu(threadMenu ? null : { x: box.right, y: box.bottom + 5, alignRight: true })
          }}
        >
          <UiIcon icon={ChevronDownIcon} size="sm" />
        </IconButton>
      ) : null}
    </>
  )
  return (
    <div
      className="chat-view"
      onKeyDownCapture={(event) => {
        if (
          (event.ctrlKey || event.metaKey) &&
          !event.altKey &&
          event.key.toLowerCase() === 'f' &&
          thread
        ) {
          event.preventDefault()
          event.stopPropagation()
          setHistoryOpen(false)
          setFindOpen(true)
        }
      }}
    >
      <main
        className="chat-main"
        data-reading-layout="one"
        data-thread-id={state.activeThreadId ?? ''}
        onPointerDown={(event) => {
          if (event.target instanceof Element && event.target.closest('.composer-box'))
            setCitationTarget(null)
        }}
        onFocusCapture={(event) => {
          if (event.target instanceof Element && event.target.closest('.composer-box'))
            setCitationTarget(null)
        }}
      >
        <header className="chat-header">
          {sidebar ? (
            <IconButton
              aria-label={t('chat.backToSessions')}
              title={t('chat.backToSessions')}
              onClick={() => void run('showSessions')}
            >
              <UiIcon icon={ArrowLeftIcon} size="md" />
            </IconButton>
          ) : null}
          <div className="chat-heading">
            <span className="project-label">
              {project?.title ??
                state.draft.workspaceRoot?.split(/[\\/]/).findLast(Boolean) ??
                t('sessions.group.noProject')}
            </span>
            <span className="breadcrumb-divider">/</span>
            <strong
              title={thread?.title || t('chat.newConversation')}
              onDoubleClick={
                thread
                  ? (event) => {
                      event.preventDefault()
                      window.getSelection()?.removeAllRanges()
                      void run('threadAction', { threadId: thread.id, action: 'rename' })
                    }
                  : undefined
              }
            >
              {thread?.title || t('chat.newConversation')}
            </strong>
            {thread?.titleRegenerating ? (
              <span
                className="thread-retitling"
                title="Generating a new title…"
                aria-label="Generating a new title"
              >
                <WandSparklesIcon size={12} />
              </span>
            ) : null}
          </div>
          {sidebar && thread ? (
            <IconButton
              className="open-editor"
              title={t('chat.openInEditor')}
              aria-label={t('chat.openInEditor')}
              onClick={() => void run('openEditor', { threadId: thread.id })}
            >
              <UiIcon icon={SquareArrowOutUpRightIcon} size="sm" />
            </IconButton>
          ) : null}
          {sidebar ? (
            <>
              {' '}
              <details
                className="chat-actions"
                onKeyDown={(event) => {
                  if (sidebar && event.key === 'Escape') {
                    event.currentTarget.open = false
                    event.currentTarget.querySelector('summary')?.focus()
                  }
                }}
              >
                <summary
                  className="icon-button ui-icon-btn ui-icon-btn--ghost ui-icon-btn--md"
                  aria-label={t('chat.moreActions')}
                  title={t('chat.moreActions')}
                >
                  <UiIcon icon={MoreHorizontalIcon} size="md" />
                </summary>
                <div
                  className="chat-action-items"
                  onClick={(event) => {
                    if (
                      sidebar &&
                      event.target instanceof Element &&
                      event.target.closest('button')
                    )
                      event.currentTarget.closest('details')!.open = false
                  }}
                >
                  {actions}
                </div>
              </details>
            </>
          ) : (
            actions
          )}
        </header>
        {scheduledOpen && thread ? (
          <div className="chat-scheduled-drawer">
            <ScheduledTaskList
              state={state}
              projectId={thread.projectId}
              originThreadId={thread.id}
              onClose={() => setScheduledOpen(false)}
            />
          </div>
        ) : null}
        {historyOpen && historyAnchor ? (
          <SessionHistory state={state} anchor={historyAnchor} onClose={closeHistory} />
        ) : null}
        {threadMenu && thread ? (
          <ThreadActionsMenu
            thread={thread}
            workspaceRoot={project?.workspaceRoot}
            position={threadMenu}
            onClose={closeThreadMenu}
          />
        ) : null}
        <div
          className="chat-reading"
          data-find-layout={findOpen && thread ? searchPreferences.layout : undefined}
        >
          {findOpen && thread ? (
            <SessionFind
              key={`find:${thread.id}`}
              state={state}
              preferences={searchPreferences}
              onPreferences={setSearchPreferences}
              onClose={closeFind}
              onSearch={setSearchOptions}
              onSelect={selectMatch}
            />
          ) : null}
          <div className="chat-conversation" key="conversation">
            <TurnAnnouncer state={state} />
            {thread?.relationshipToParent === 'subagent' ? (
              <div className="subagent-parent-bar">
                {parent ? (
                  <button
                    className="subagent-parent-link"
                    onClick={() => {
                      void run('selectThread', { threadId: parent.id })
                    }}
                  >
                    <ArrowLeftIcon size={12} />
                    <BotIcon size={12} />
                    <span>Subagent of · {parent.title || 'Untitled'}</span>
                  </button>
                ) : (
                  <span>Subagent conversation · parent unavailable in this workspace</span>
                )}
              </div>
            ) : null}
            {thread?.relationshipToParent === 'side-chat' ? (
              <div className="subagent-parent-bar">
                {parent ? (
                  <button
                    className="subagent-parent-link"
                    onClick={() => {
                      void run('openSessionTab', { threadId: parent.id })
                    }}
                  >
                    <ArrowLeftIcon size={12} />
                    <MessagesSquareIcon size={12} />
                    <span>Side chat of · {parent.title || 'Untitled'}</span>
                  </button>
                ) : null}
                <button
                  className="subagent-parent-link"
                  disabled={!parent || !thread.hasUserMessage || thread.archived}
                  title="Adds this side chat to the main thread's next message."
                  onClick={() => {
                    void run('addSideChatContext', { threadId: thread.id })
                  }}
                >
                  <CornerDownLeftIcon size={12} />
                  <span>Add to main chat</span>
                </button>
              </div>
            ) : null}
            <TranscriptView
              state={state}
              onViewport={setViewport}
              citationTarget={citationTarget}
              searchTarget={findOpen ? searchTarget : null}
              searchOptions={findOpen ? searchOptions : null}
              onNavigate={() => {
                setCitationTarget(null)
                setSearchTarget(null)
              }}
            />
            {readOnly && thread ? (
              <div className="conversation-reader">
                <div role="status">
                  {thread.pendingRuntimeRequest || state.childRequests?.length
                    ? 'Waiting for your response · '
                    : null}
                  Editing in {state.access?.location === 'sidebar' ? 'the sidebar' : 'an editor'}
                </div>
                <button
                  className="primary"
                  disabled={taking}
                  onClick={() => {
                    setTaking(true)
                    void run('takeConversation', { threadId: thread.id }).finally(() =>
                      setTaking(false),
                    )
                  }}
                >
                  {taking ? t('chat.takingControl') : t('chat.continueHere')}
                </button>
              </div>
            ) : (
              <>
                <AssistantSelectionMenu
                  key={`${state.environment?.environmentId}:${state.activeThreadId}`}
                  viewport={viewport}
                  onQuote={openComment}
                />
                {thread ? <GuestPendingMessages key={thread.id} thread={thread} /> : null}
                <Composer
                  key={state.activeThreadId ?? 'draft'}
                  state={state}
                  onSelectionChange={rememberSelection}
                  onUsage={() => {
                    void run('showUsage')
                  }}
                  onEditCitation={(citation, index) =>
                    setCommentTarget({ citation, index, draftKey: state.activeThreadId ?? 'new' })
                  }
                />
                {commentTarget ? (
                  <CitationCommentEditor
                    key={`${commentTarget.citation.messageId}:${commentTarget.citation.start}:${commentTarget.index ?? 'new'}`}
                    citation={commentTarget.citation}
                    anchor={commentTarget.anchor}
                    onClose={() => setCommentTarget(null)}
                    onSave={(comment) => {
                      const context = {
                        type: 'assistant' as const,
                        citation: withAssistantCitationComment(commentTarget.citation, comment),
                      }
                      let cursor: number | undefined
                      // Both branches hand the composer the focus the edit needs to stay in the textarea's undo history.
                      if (commentTarget.index === undefined)
                        cursor = insertQuote(
                          context.citation,
                          commentTarget.draftKey,
                          commentTarget.selection,
                        )
                      else
                        updateDraft(
                          commentTarget.draftKey,
                          (draft) => {
                            // The edited comment is part of its token's label, so this rewrites it here rather than leaving it to the composer,
                            // which would reach the textarea once the comment editor had already taken the focus a native edit needs.
                            const contexts = draft.contexts.map((item, index) =>
                              index === commentTarget.index ? { ...item, ...context } : item,
                            )
                            const synced = syncAssistantQuoteLabels(draft.text, contexts)
                            if (synced)
                              cursor = synced.map(
                                composerSelection.current?.start ?? draft.text.length,
                              )
                            return { ...draft, contexts, ...(synced ? { text: synced.text } : {}) }
                          },
                          'take-focus',
                        )
                      setCommentTarget(null)
                      window.dispatchEvent(
                        new CustomEvent('t3-focus-composer', {
                          detail: { draftKey: commentTarget.draftKey, cursor },
                        }),
                      )
                    }}
                  />
                ) : null}
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}
