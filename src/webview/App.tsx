import { LinkRequestPeers } from './peerLinks'
import { TaskEditorPanel } from './components/TaskEditorPanel'
import { DateFormatContext, TimeFormatContext } from './timeFormat'
import { LocaleContext } from './i18n'
import { t as translate } from '../shared/i18n'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { XIcon } from 'lucide-react'
import { TooltipProvider } from './ui'
import type { ScheduledTaskEditorRequest } from '../shared/scheduledTasks'
import type { HostStateSnapshot, RpcMethod } from '../shared/bridge'
import { bridge, Events, Methods } from './bridge-client'
import { Actions } from './actions'
import { ChatView } from './components/ChatView'
import { StatusView } from './components/StatusView'
import { DEFAULT_APPEARANCE } from '../shared/appearance'
import { useDraftHandoff } from './useDraftHandoff'
import {
  addEditorReference,
  deferSidebarReference,
  discardRendererDraft,
  isSidebarOverlayHidden,
  queueSideChatReference,
  readDraft,
  updateDraft,
} from './composerDrafts'
import { SidebarView } from './components/SidebarView'
import { ServerSetup } from './components/ServerSetup'
import { MathContextMenu } from './components/MathContextMenu'
import { ImageContextMenu } from './components/ImageContextMenu'
import { EquationPreview } from './components/EquationPreview'
import { VisualDialog } from './components/ChatMedia'
import { settleDraftAttachments } from './composerAttachments'
import { latestHostState, receiveHostState } from './latestHostState'

function isSnapshot(value: unknown): value is HostStateSnapshot {
  return (
    !!value &&
    typeof value === 'object' &&
    'revision' in value &&
    typeof value.revision === 'number' &&
    'phase' in value
  )
}

export function App() {
  const [state, setState] = useState<HostStateSnapshot | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [navigationRequest, setNavigationRequest] = useState(0)
  const [remembered, rememberSidebar] = useState<HostStateSnapshot | null>(null)
  const [taskRequest, setTaskRequest] = useState<ScheduledTaskEditorRequest | null>(null)
  const [usageRequest, setUsageRequest] = useState<{ accountKey?: string } | null>(null)
  const appearance = state?.appearance ?? DEFAULT_APPEARANCE
  useLayoutEffect(() => {
    const root = document.documentElement
    root.style.fontSize = `${appearance.fontSizeInterface}px`
    root.style.setProperty('--font-size-prompt', `${appearance.fontSizePrompt}px`)
    root.style.setProperty('--font-size-code', `${appearance.fontSizeCode}px`)
  }, [appearance.fontSizeInterface, appearance.fontSizePrompt, appearance.fontSizeCode])
  const latest = useRef(-1)
  const epochs = useRef(new Map<string, number>())
  const receive = useCallback((next: HostStateSnapshot) => {
    if (next.revision < latest.current) return
    latest.current = next.revision
    bridge.setEpoch(next.access?.epoch)
    if (next.access && next.activeThreadId) {
      const key = next.activeThreadId
      const previous = epochs.current.get(key)
      if (previous !== undefined && previous !== next.access.epoch) discardRendererDraft(key)
      epochs.current.set(key, next.access.epoch)
    }
    if (document.body.dataset.surface === 'sidebar' && next.phase === 'ready') rememberSidebar(next)
    receiveHostState(next)
    setState((previous) => (previous && previous.revision > next.revision ? previous : next))
  }, [])
  // A composer that is gone cannot show its own message, so it reports here.
  useEffect(() => {
    const show = (event: Event) => {
      if (event instanceof CustomEvent && typeof event.detail === 'string') setError(event.detail)
    }
    window.addEventListener('t3-composer-error', show)
    return () => window.removeEventListener('t3-composer-error', show)
  }, [])
  useDraftHandoff(state)
  const run = useCallback(
    async (method: RpcMethod, params?: unknown) => {
      try {
        setError(null)
        // Most actions reply with the view's state. One that replies with a value instead (a link, a
        // dialog outcome) must not replace the state, or the whole view unmounts until the next push.
        const reply = await bridge.request<unknown>(method, params)
        if (isSnapshot(reply)) receive(reply)
        return true
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : String(cause))
        return false
      }
    },
    [receive],
  )
  useEffect(
    () => bridge.on(Events.showNavigation, () => setNavigationRequest((value) => value + 1)),
    [],
  )
  useEffect(() => bridge.on(Events.editScheduledTask, (data) => setTaskRequest(data)), [])
  useEffect(
    () =>
      bridge.on(Events.showUsage, (data) =>
        setUsageRequest(typeof data === 'string' ? { accountKey: data } : {}),
      ),
    [],
  )
  useEffect(
    () =>
      bridge.on(Events.openInTab, (data) => {
        const draftKey = typeof data === 'string' ? data : (state?.activeThreadId ?? 'new')
        void settleDraftAttachments(draftKey).then(() =>
          run(Methods.openInTab, { draftKey, draft: readDraft(draftKey) }),
        )
      }),
    [state?.activeThreadId, run],
  )
  useEffect(() => {
    const off = bridge.on(Events.stateChanged, (data) => receive(data))
    const offDiscardSideChats = bridge.on(Events.discardSideChatDrafts, (data) => {
      for (const key of data) discardRendererDraft(key)
    })
    const offReference = bridge.on(Events.insertReference, (event) => {
      const live = latestHostState()
      if (
        event.epoch !== undefined &&
        (live?.access?.epoch !== event.epoch ||
          live.access.readOnly ||
          live.activeThreadId !== event.draftKey)
      ) {
        setError(translate(live?.locale ?? 'en', 'app.referenceDestinationChanged'))
        return
      }
      if (isSidebarOverlayHidden()) {
        deferSidebarReference(event.draftKey, event.reference)
        window.dispatchEvent(new CustomEvent('t3-dismiss-sidebar-overlay'))
        return
      }
      if (
        document.body.dataset.secondaryChat === 'true' &&
        deferSidebarReference(event.draftKey, event.reference)
      )
        return
      const cursor = addEditorReference(event.draftKey, event.reference)
      window.dispatchEvent(
        new CustomEvent('t3-focus-composer', { detail: { draftKey: event.draftKey, cursor } }),
      )
    })
    const offSideChat = bridge.on(Events.insertSideChatContext, ({ draftKey, record }) => {
      if (isSidebarOverlayHidden()) {
        window.dispatchEvent(new CustomEvent('t3-dismiss-sidebar-overlay'))
      }
      queueSideChatReference(draftKey, record)
    })
    const offDraft = bridge.on(Events.initializeDraft, (transfer) => {
      updateDraft(transfer.draftKey, () => transfer.draft)
    })
    let notified = false
    const focus = () => {
      if (!notified) {
        notified = true
        void run(Methods.focusView)
      }
    }
    const blur = () => {
      notified = false
    }
    window.addEventListener('focus', focus)
    window.addEventListener('blur', blur)
    window.addEventListener('pointerdown', focus)
    void bridge
      .request<HostStateSnapshot>(Methods.getState)
      .then(receive, (cause: unknown) =>
        setError(cause instanceof Error ? cause.message : String(cause)),
      )
    return () => {
      off()
      offReference()
      offSideChat()
      offDiscardSideChats()
      offDraft()
      window.removeEventListener('focus', focus)
      window.removeEventListener('blur', blur)
      window.removeEventListener('pointerdown', focus)
    }
  }, [run, receive])
  const locale = state?.locale ?? 'en'
  const sidebar = document.body.dataset.surface === 'sidebar'
  let content
  if (!state)
    content = (
      <StatusView
        title={translate(locale, 'app.openingTitle')}
        detail={translate(locale, 'app.openingDetail')}
      />
    )
  else if (state.phase === 'ready')
    content =
      document.body.dataset.surface === 'sidebar' ? (
        <SidebarView
          navigationRequest={navigationRequest}
          taskRequest={taskRequest}
          state={state}
          usageRequest={usageRequest}
        />
      ) : document.body.dataset.surface === 'task' ? (
        <TaskEditorPanel state={state} request={taskRequest} />
      ) : (
        <ChatView state={state} />
      )
  else if (state.phase === 'no-server' || state.phase === 'error')
    content = <ServerSetup state={state} />
  else
    content = (
      <StatusView
        title={translate(
          locale,
          state.phase === 'pairing' ? 'app.pairingTitle' : 'app.connectingTitle',
        )}
        detail={state.notice ?? state.environment?.label ?? state.home}
        {...(state.localManagedPolicy
          ? { managedOrganization: state.localManagedPolicy.organization }
          : {})}
      />
    )
  if (sidebar && remembered) {
    // Retain sidebar shell, navigation, drafts and active conversation during same-server recovery.
    content = (
      <>
        <div
          className="retained-sidebar"
          style={{ display: state?.phase === 'ready' ? 'flex' : 'none' }}
        >
          <SidebarView
            key={remembered.environment?.environmentId}
            navigationRequest={navigationRequest}
            taskRequest={taskRequest}
            state={remembered}
            usageRequest={usageRequest}
            visible={state?.phase === 'ready'}
          />
        </div>
        {state?.phase !== 'ready' ? content : null}
      </>
    )
  }
  return (
    <LocaleContext.Provider value={locale}>
      <DateFormatContext.Provider value={state?.dateFormat ?? 'yyyy-MM-dd'}>
        <TimeFormatContext.Provider value={state?.timeFormat ?? 'automatic'}>
          <Actions value={run}>
            <LinkRequestPeers value={state?.linkRequestPeers}>
              <TooltipProvider>
                <div className="app">
                  {error ? (
                    <div className="error-banner" role="alert">
                      <span>{error}</span>
                      <button
                        aria-label={translate(locale, 'app.dismissError')}
                        onClick={() => setError(null)}
                      >
                        <XIcon size={14} strokeWidth={1.55} />
                      </button>
                    </div>
                  ) : null}
                  {content}
                  <MathContextMenu />
                  <ImageContextMenu />
                  <VisualDialog />
                  <EquationPreview />
                </div>
              </TooltipProvider>
            </LinkRequestPeers>
          </Actions>
        </TimeFormatContext.Provider>
      </DateFormatContext.Provider>
    </LocaleContext.Provider>
  )
}
