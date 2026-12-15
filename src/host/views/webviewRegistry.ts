import type * as vscode from 'vscode'
import { Events, type BridgeEvent, type HostStateSnapshot } from '../../shared/bridge.js'
import { TranscriptEncoder, type WireState } from '../../shared/transcriptWire.js'
import { SIDEBAR_VIEW_ID } from '../hostState.js'

export class WebviewRegistry {
  private readonly handoffs = new Map<
    string,
    { waiting: Set<string>; finish: (error?: Error) => void }
  >()
  confirmHandoff(id: string, token: string, ok: boolean) {
    const entry = this.handoffs.get(token)
    if (!entry?.waiting.delete(id)) return
    if (!ok) entry.finish(new Error('Draft transfer failed. Check uploads and try again.'))
    else if (!entry.waiting.size) entry.finish()
  }
  async handoff(source: string, target: string, thread: string, commit: () => Promise<void>) {
    const token = crypto.randomUUID()
    if (this.handoffs.size) throw new Error('A draft transfer is already in progress.')
    const participants = [source, target]
    const views = participants.map((id) => this.webviews.get(id))
    if (participants.some((id) => !this.ready.has(id)))
      throw new Error('Wait for both views to finish opening.')
    try {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('The draft transfer timed out.')), 15000)
        this.handoffs.set(token, {
          waiting: new Set(participants),
          finish: (error) => {
            clearTimeout(timer)
            if (error) reject(error)
            else resolve()
          },
        })
        for (const id of participants)
          this.postWhenReady(id, Events.prepareHandoff, { token, thread, source: id === source })
      })
      if (participants.some((id, index) => views[index] !== this.webviews.get(id)))
        throw new Error('A conversation view was closed during transfer.')
      await commit()
    } finally {
      this.handoffs.delete(token)
      participants.forEach((id, index) => {
        if (this.ready.has(id) && this.webviews.get(id) === views[index])
          this.postWhenReady(id, Events.finishHandoff, { token })
      })
    }
  }
  private readonly webviews = new Map<string, vscode.Webview>()
  private readonly chatViews = new Set<string>()
  private readonly ready = new Set<string>()
  private readonly pending = new Map<string, Array<{ event: BridgeEvent; data: unknown }>>()
  /** Keyed by webview, not view id: a view re-resolved under the same id gets a fresh webview and a late reply for the old one must not advance it. */
  private readonly encoders = new WeakMap<vscode.Webview, TranscriptEncoder>()
  /** Views off screen receive no state pushes; `stale` ones get the latest state when shown again. */
  private readonly hidden = new Set<string>()
  private readonly stale = new Set<string>()
  private stateSource: ((viewId: string) => HostStateSnapshot) | null = null
  private focused = SIDEBAR_VIEW_ID
  private readonly focusListeners = new Set<() => void>()
  get focusedViewId(): string {
    return this.chatViews.has(this.focused) ? this.focused : SIDEBAR_VIEW_ID
  }
  focus(id: string): void {
    if (this.chatViews.has(id) && this.focused !== id) {
      this.focused = id
      this.focusListeners.forEach((listener) => listener())
    }
  }
  onDidFocusView(listener: () => void): () => void {
    this.focusListeners.add(listener)
    return () => this.focusListeners.delete(listener)
  }
  add(id: string, webview: vscode.Webview, acceptsChatFocus = true): void {
    if (this.webviews.has(id)) this.remove(id)
    this.webviews.set(id, webview)
    this.hidden.delete(id)
    this.stale.delete(id)
    if (acceptsChatFocus) this.chatViews.add(id)
    else this.chatViews.delete(id)
    this.ready.delete(id)
  }
  remove(id: string): void {
    for (const [token] of this.handoffs) this.confirmHandoff(id, token, false)
    this.webviews.delete(id)
    this.hidden.delete(id)
    this.stale.delete(id)
    this.chatViews.delete(id)
    this.ready.delete(id)
    this.pending.delete(id)
    if (this.focused === id) {
      this.focused = SIDEBAR_VIEW_ID
      this.focusListeners.forEach((listener) => listener())
    }
  }
  postWhenReady(id: string, event: BridgeEvent, data: unknown): void {
    if (this.ready.has(id)) {
      void this.webviews.get(id)?.postMessage({ event, data })
      return
    }
    const queue = this.pending.get(id) ?? []
    queue.push({ event, data })
    this.pending.set(id, queue)
  }
  discardSideChatDrafts(ids: string[]): void {
    if (ids.length)
      for (const id of this.webviews.keys())
        this.postWhenReady(id, Events.discardSideChatDrafts, ids)
  }
  markReady(id: string): void {
    const webview = this.webviews.get(id)
    if (!webview) return
    this.ready.add(id)
    const queue = this.pending.get(id)
    this.pending.delete(id)
    for (const message of queue ?? []) void webview.postMessage(message)
  }
  setVisible(id: string, visible: boolean): void {
    if (!visible) {
      this.hidden.add(id)
      return
    }
    this.hidden.delete(id)
    if (this.stale.delete(id) && this.stateSource) this.postState(id, this.stateSource)
  }
  pushStates(stateForView: (viewId: string) => HostStateSnapshot): void {
    this.stateSource = stateForView
    for (const viewId of this.webviews.keys()) {
      if (this.hidden.has(viewId)) {
        this.stale.add(viewId)
        continue
      }
      this.postState(viewId, stateForView)
    }
  }
  private postState(viewId: string, stateForView: (viewId: string) => HostStateSnapshot): void {
    const webview = this.webviews.get(viewId)
    if (webview)
      void webview.postMessage({
        event: Events.stateChanged,
        data: this.encodeState(webview, stateForView(viewId)),
      })
  }
  /** Call immediately before posting, so each webview decodes states in the order they were encoded. */
  encodeState(webview: vscode.Webview, state: HostStateSnapshot, whole = false): WireState {
    let encoder = this.encoders.get(webview)
    if (!encoder) this.encoders.set(webview, (encoder = new TranscriptEncoder()))
    if (whole) encoder.reset()
    return encoder.encode(state)
  }
}
