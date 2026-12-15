import type { ConversationAccess, RpcMethod } from '../../shared/bridge.js'

const edits = new Set<RpcMethod>([
  'saveComposerDraft',
  'restoreComposerDraft',
  'uploadAttachment',
  'pickAttachments',
  'sendMessage',
  'interrupt',
  'forceStop',
  'respondToRequest',
  'dismissRequest',
  'queueAction',
  'answerLinkRequest',
  'answerSecretRequest',
  'stopSubagent',
  'setModel',
  'setModelOption',
  'setModes',
  'revertConversation',
  'startClone',
  'cloneAction',
  'restoreFiles',
  'mcpAppRequest',
  'addSideChatContext',
  'configureWorktree',
  'chooseMachine',
  'chooseProject',
])

/** One writer per server-scoped thread. A focus change is never a handoff. */
export class ConversationViews {
  private readonly owners = new Map<string, { view: string; epoch: number }>()
  private readonly detached = new Map<string, string>()
  private bindings = new Map<string, string>()
  private serial = 0
  private readonly move: (thread: string, from: string, to: string) => void
  constructor(move: (thread: string, from: string, to: string) => void) {
    this.move = move
  }
  reset() {
    this.detached.clear()
    this.owners.clear()
    this.bindings.clear()
  }
  sync(bindings: Map<string, string>) {
    this.bindings = bindings
    for (const [thread, owner] of this.owners) {
      if (bindings.get(owner.view) === thread) continue
      const next = [...bindings].find(([, id]) => id === thread)?.[0]
      if (next) this.assign(thread, owner.view, next)
      else {
        this.detached.set(thread, owner.view)
        this.owners.delete(thread)
      }
    }
    for (const [view, thread] of bindings)
      if (!this.owners.has(thread)) {
        const old = this.detached.get(thread)
        if (old && old !== view) this.move(thread, old, view)
        this.detached.delete(thread)
        this.owners.set(thread, { view, epoch: ++this.serial })
      }
  }
  private assign(thread: string, from: string, to: string) {
    this.move(thread, from, to)
    this.owners.set(thread, { view: to, epoch: ++this.serial })
  }
  access(view: string): ConversationAccess | undefined {
    const thread = this.bindings.get(view)
    const owner = thread && this.owners.get(thread)
    if (!owner) return undefined
    return {
      epoch: owner.epoch,
      readOnly: owner.view !== view,
      location: owner.view === 'sidebar' ? 'sidebar' : 'editor',
    }
  }
  writer(thread: string) {
    return this.owners.get(thread)?.view
  }
  take(thread: string, to: string, epoch: unknown) {
    const owner = this.owners.get(thread)
    if (!owner || owner.epoch !== epoch || this.bindings.get(to) !== thread || owner.view === to)
      throw new Error('The conversation changed. Reopen it before taking over.')
    this.assign(thread, owner.view, to)
  }
  validate(view: string, method: RpcMethod, params: Record<string, unknown>, epoch: unknown) {
    if (!edits.has(method)) return
    const access = this.access(view)
    const thread = this.bindings.get(view)
    const target = params.threadId ?? params.draftKey
    if (
      method === 'stopSubagent' &&
      view === 'sidebar' &&
      !thread &&
      typeof target === 'string' &&
      !this.writer(target)
    )
      return
    if (
      access?.readOnly ||
      access?.epoch !== epoch ||
      (typeof target === 'string' && target !== (thread ?? 'new') && method !== 'respondToRequest')
    )
      throw new Error(
        'This conversation is read-only or has changed. Continue here before editing.',
      )
    if (
      method === 'respondToRequest' &&
      target !== thread &&
      typeof target === 'string' &&
      this.writer(target)
    )
      throw new Error('Open the child conversation to respond to this request.')
  }
}
