import * as vscode from 'vscode'
import { createHash } from 'node:crypto'
import { BridgeHandler, WebviewRegistry } from './bridge.js'
import { HostState, SIDEBAR_VIEW_ID } from './hostState.js'
import { Events } from '../shared/bridge.js'
import type { FileReference } from '../shared/composerContext.js'
import type { DraftTransfer } from '../shared/viewDraft.js'
import type { ScheduledTaskEditorRequest } from '../shared/scheduledTasks.js'
import { usageAccounts } from '../shared/usage.js'

/**
 * Sidebar WebviewViewProvider + editor-tab WebviewPanel host. Same HTML, same
 * bundle, same BridgeHandler — only the container differs (architecture doc §5).
 * Sessions and conversation pages share a sidebar. Editor tabs reuse the same chat UI.
 */
export class T3WebviewProvider
  implements vscode.WebviewViewProvider, vscode.CustomReadonlyEditorProvider
{
  async newChat(sourceViewId?: string): Promise<string> {
    if (sourceViewId && this.panels.has(sourceViewId)) return this.createNewPanel(sourceViewId)
    return this.enqueue(async () => {
      await vscode.commands.executeCommand('t3-sidebar.sessions.focus')
      const id = SIDEBAR_VIEW_ID
      await this.host.newSidebarChat()
      this.registry.postWhenReady(id, Events.sidebarAction, 'none')
      this.registry.focus(id)
      return id
    })
  }

  private sidebar: vscode.WebviewView | undefined
  private readonly editorUris = new Map<string, vscode.Uri>()
  private readonly taskRequests = new Map<string, ScheduledTaskEditorRequest>()
  private readonly restoredSelections: Record<string, string>
  private readonly selectionStorage: vscode.Memento | undefined
  private editorQueue: Promise<unknown> = Promise.resolve()
  private enqueue<T>(work: () => Promise<T>): Promise<T> {
    const result = this.editorQueue.then(work)
    this.editorQueue = result.catch(() => {})
    return result
  }
  openCustomDocument(uri: vscode.Uri): vscode.CustomDocument {
    return { uri, dispose() {} }
  }
  async resolveCustomEditor(
    document: vscode.CustomDocument,
    panel: vscode.WebviewPanel,
    token: vscode.CancellationToken,
  ): Promise<void> {
    const request: {
      threadId?: string
      task?: ScheduledTaskEditorRequest
    } = JSON.parse(document.uri.query)
    const initial = this.host.snapshot()
    if (initial.phase === 'error' || initial.phase === 'no-server')
      throw new Error(initial.notice ?? 'Connect T3 Code before reopening this tab.')
    // Restored tabs may resolve before the connection has finished.
    if (this.host.snapshot().phase !== 'ready')
      await new Promise<void>((resolve, reject) => {
        const off = this.host.onDidChangeState((state) => {
          if (state.phase === 'ready') {
            off()
            cancel.dispose()
            resolve()
          } else if (state.phase === 'error' || state.phase === 'no-server') {
            off()
            cancel.dispose()
            reject(new Error(state.notice ?? 'T3 Code connection failed.'))
          }
        })
        const cancel = token.onCancellationRequested(() => {
          off()
          cancel.dispose()
          reject(new Error('Editor opening cancelled.'))
        })
        if (token.isCancellationRequested) {
          off()
          cancel.dispose()
          reject(new Error('Editor opening cancelled.'))
        }
      })
    // Ready precedes the initial scheduled-task fetch. Serialize a refresh behind
    // startup before validating a restored task URI against the task list.
    if (request.task?.taskId) {
      await this.host.refreshScheduledTasks()
      const error = this.host.snapshot().scheduledTasks?.error
      if (error) throw new Error(error)
    }
    const id = `panel_${crypto.randomUUID()}`
    this.host.registerView(id, request.task ? undefined : SIDEBAR_VIEW_ID, false)
    try {
      if (request.threadId)
        await this.host.selectThread(
          this.restoredSelections[document.uri.toString()] ?? request.threadId,
          id,
        )
      else if (request.task)
        this.taskRequests.set(id, this.host.scheduledTaskEditorRequest({ ...request.task }))
      else throw new Error('Invalid T3 editor resource.')
      if (token.isCancellationRequested) throw new Error('Editor opening cancelled.')
      this.editorUris.set(id, document.uri)
      this.mountPanel(id, panel.viewColumn ?? vscode.ViewColumn.Active, undefined, panel)
      if (request.task) this.registry.postWhenReady(id, Events.editScheduledTask, request.task)
    } catch (error) {
      this.taskRequests.delete(id)
      this.editorUris.delete(id)
      await this.host.removeView(id)
      throw error
    }
  }
  async keepTab(id: string): Promise<void> {
    const uri = this.editorUris.get(id),
      panel = this.panels.get(id)
    if (
      uri &&
      panel &&
      vscode.window.tabGroups.all.some((group) =>
        group.tabs.some(
          (tab) =>
            tab.isPreview &&
            tab.input instanceof vscode.TabInputCustom &&
            tab.input.uri.toString() === uri.toString(),
        ),
      )
    )
      await vscode.commands.executeCommand('vscode.openWith', uri, 't3-sidebar.session', {
        preview: false,
        preserveFocus: true,
        viewColumn: panel.viewColumn,
      })
  }
  closeTaskTab(id: string): void {
    if (this.taskRequests.has(id)) this.panels.get(id)?.dispose()
  }
  private async openResource(
    request: { threadId?: string; task?: ScheduledTaskEditorRequest },
    preview: boolean,
    column = vscode.ViewColumn.Active,
  ): Promise<string> {
    const requestedTask = request.task
    if (requestedTask) {
      const existing = Array.from(this.taskRequests).find(
        ([, task]) =>
          task.projectId === requestedTask.projectId &&
          task.taskId === requestedTask.taskId &&
          task.originThreadId === requestedTask.originThreadId,
      )
      if (existing) {
        const [id] = existing
        if (!preview) await this.keepTab(id)
        this.panels.get(id)?.reveal(this.panels.get(id)?.viewColumn, preview)
        return id
      }
    }
    // A tab can change its session through History. Use a document identity per
    // tab, and reuse by its current session/task above instead of an obsolete URI.
    const identity = request.threadId ?? request.task?.taskId ?? 'new-task'
    const uri = vscode.Uri.from({
      scheme: 't3-sidebar-session',
      authority: createHash('sha256').update(this.host.snapshot().home).digest('hex').slice(0, 16),
      path: `/${encodeURIComponent(identity)}/${crypto.randomUUID()}`,
      query: JSON.stringify(request),
    })
    await vscode.commands.executeCommand('vscode.openWith', uri, 't3-sidebar.session', {
      preview,
      preserveFocus: preview,
      viewColumn: column,
    })
    return [...this.editorUris].find(([, value]) => value.toString() === uri.toString())?.[0] ?? ''
  }
  private readonly panels = new Map<string, vscode.WebviewPanel>()
  private readonly extensionUri: vscode.Uri
  private readonly registry: WebviewRegistry
  private readonly bridge: BridgeHandler
  private readonly host: HostState

  constructor(
    extensionUri: vscode.Uri,
    registry: WebviewRegistry,
    bridge: BridgeHandler,
    host: HostState,
    selectionStorage?: vscode.Memento,
  ) {
    this.extensionUri = extensionUri
    this.registry = registry
    this.bridge = bridge
    this.host = host
    this.selectionStorage = selectionStorage
    this.restoredSelections =
      selectionStorage?.get<Record<string, string>>('editorSessionSelections', {}) ?? {}
  }

  resolveWebviewView(webviewView: vscode.WebviewView): void {
    this.sidebar = webviewView
    const id = SIDEBAR_VIEW_ID
    webviewView.webview.options = this.webviewOptions()
    this.registry.add(id, webviewView.webview)
    this.bridge.attach(webviewView.webview, id)
    webviewView.webview.html = this.htmlFor(webviewView.webview, 'sidebar')
    const sync = () => {
      if (this.sidebar !== webviewView) return
      this.registry.setVisible(id, webviewView.visible)
      this.host.setViewVisible(id, webviewView.visible)
    }
    sync()
    webviewView.onDidChangeVisibility(sync)
    webviewView.onDidDispose(() => {
      if (this.sidebar === webviewView) {
        this.host.setViewVisible(id, false)
        this.registry.remove(id)
        this.sidebar = undefined
      }
    })
    this.updateTitles()
  }

  updateTitles(): void {
    if (this.sidebar) this.sidebar.title = 'T3 Sidebar'
    for (const [id, panel] of this.panels) {
      const state = this.host.viewTitle(id, this.taskRequests.get(id)?.taskId)
      const resource = this.editorUris.get(id)?.toString()
      if (
        resource &&
        !this.taskRequests.has(id) &&
        state.activeThreadId &&
        this.restoredSelections[resource] !== state.activeThreadId
      ) {
        delete this.restoredSelections[resource]
        this.restoredSelections[resource] = state.activeThreadId
        // Retain recent closed tabs for Reopen Closed Editor without unbounded storage.
        const entries = Object.keys(this.restoredSelections)
        for (const stale of entries.slice(0, Math.max(0, entries.length - 500)))
          if (![...this.editorUris.values()].some((uri) => uri.toString() === stale))
            delete this.restoredSelections[stale]
        void this.selectionStorage?.update('editorSessionSelections', this.restoredSelections)
      }
      panel.title = this.taskRequests.has(id)
        ? state.taskTitle || 'New task'
        : state.threadTitle?.trim() || 'New conversation'
    }
  }

  async editScheduledTask(request: ScheduledTaskEditorRequest, preview = false): Promise<void> {
    await this.enqueue(() => this.openResource({ task: request }, preview))
  }
  async sidebarAction(action: string) {
    await vscode.commands.executeCommand('t3-sidebar.sessions.focus')
    this.registry.postWhenReady(SIDEBAR_VIEW_ID, Events.sidebarAction, action)
  }
  async showThreads(): Promise<void> {
    await vscode.commands.executeCommand('t3-sidebar.sessions.focus')
    this.registry.postWhenReady(SIDEBAR_VIEW_ID, Events.showNavigation, undefined)
  }
  async showUsage(accountKey?: string, sourceViewId = this.registry.focusedViewId): Promise<void> {
    const state = this.host.snapshot(sourceViewId)
    const instanceId =
      state.threads.find((thread) => thread.id === state.activeThreadId)?.modelSelection
        .instanceId ?? state.draft.modelSelection?.instanceId
    const key =
      accountKey ??
      usageAccounts(state).find((account) => account.instanceIds.includes(instanceId ?? ''))?.key
    await vscode.commands.executeCommand('t3-sidebar.sessions.focus')
    this.registry.postWhenReady(SIDEBAR_VIEW_ID, Events.showUsage, key)
  }
  async createNewPanel(
    sourceViewId?: string,
    projectId?: string,
    choice?: unknown,
  ): Promise<string> {
    // Capture the invoking group before project selection or server I/O can move focus.
    const column =
      (sourceViewId ? this.panels.get(sourceViewId)?.viewColumn : undefined) ??
      vscode.window.tabGroups.activeTabGroup.viewColumn
    const id = `panel_${crypto.randomUUID()}`
    // Inherit project/model choices, but never the source chat's attachment ownership.
    this.host.registerView(id, sourceViewId ?? this.registry.focusedViewId, false)
    try {
      this.host.beginNewChat(id)
      if (choice !== undefined) await this.host.configureWorktree(choice, projectId, id)
      // A chat bound for another machine has no thread until its first message launches one there.
      if (!this.host.draftOnOtherMachine(id)) {
        const threadId = await this.host.newThread(projectId, id)
        await this.host.composerState(threadId, true, false, id)
      }
      this.mountPanel(id, column)
      return id
    } catch (cause) {
      await this.host.removeView(id)
      throw cause
    }
  }
  async openSession(
    threadId: string,
    preview = false,
    sourceViewId?: string,
    forceEditor = false,
  ): Promise<string> {
    return this.enqueue(async () => {
      // The source tab may have closed meanwhile (a side chat appears up to seconds after /side); fall back to the sidebar's view.
      let state: ReturnType<typeof this.host.snapshot>
      try {
        state = this.host.snapshot(sourceViewId)
      } catch {
        state = this.host.snapshot(SIDEBAR_VIEW_ID)
      }
      const thread = state.threads.find((entry) => entry.id === threadId)
      const parentId = thread?.relationshipToParent === 'side-chat' ? thread.parentThreadId : null
      if (!forceEditor && (!sourceViewId || sourceViewId === SIDEBAR_VIEW_ID) && !parentId) {
        await vscode.commands.executeCommand('t3-sidebar.sessions.focus')
        await this.host.selectThread(threadId, SIDEBAR_VIEW_ID)
        this.registry.focus(SIDEBAR_VIEW_ID)
        return SIDEBAR_VIEW_ID
      }
      const existing = await this.revealSession(threadId, preview, sourceViewId)
      if (existing) return existing
      if (parentId) {
        // Beside is relative to the active editor group. Activate the parent even from Sessions.
        const parentVisible =
          this.sidebar?.visible && this.host.viewTitle(SIDEBAR_VIEW_ID).activeThreadId === parentId
        if (!parentVisible && !(await this.revealSession(parentId, false, sourceViewId)))
          await this.openResource({ threadId: parentId }, false)
      }
      return this.openResource(
        { threadId },
        preview && !parentId,
        parentId ? vscode.ViewColumn.Beside : vscode.ViewColumn.Active,
      )
    })
  }
  private async revealSession(
    threadId: string,
    preview: boolean,
    preferredViewId?: string,
  ): Promise<string | undefined> {
    const matches = (id: string) =>
      !this.taskRequests.has(id) && this.host.viewTitle(id).activeThreadId === threadId
    const id =
      preferredViewId && this.panels.has(preferredViewId) && matches(preferredViewId)
        ? preferredViewId
        : [...this.panels.keys()].find(matches)
    if (!id) return undefined
    const panel = this.panels.get(id)!
    if (!preview) await this.keepTab(id)
    panel.reveal(panel.viewColumn, preview)
    this.registry.focus(id)
    return id
  }
  async insertReference(reference: FileReference): Promise<void> {
    const focusedId = this.registry.focusedViewId
    let id = focusedId
    const active = this.host.snapshot(focusedId)
    if (active.activeThreadId)
      id = this.host.conversations.writer(active.activeThreadId) ?? focusedId
    else if (focusedId === SIDEBAR_VIEW_ID && !active.sidebarChat) id = await this.newChat()
    const target = this.host.snapshot(id)
    const threadId = target.activeThreadId
    if (id === SIDEBAR_VIEW_ID) await vscode.commands.executeCommand('t3-sidebar.sessions.focus')
    if (threadId) await this.host.composerState(threadId, undefined, true, id)
    const current = this.host.snapshot(id)
    if (
      current.activeThreadId !== threadId ||
      current.access?.epoch !== target.access?.epoch ||
      current.access?.readOnly ||
      current.sidebarChat === false
    )
      throw new Error(
        'The conversation changed. Select the destination and insert the reference again.',
      )
    this.registry.postWhenReady(id, Events.insertReference, {
      draftKey: threadId ?? 'new',
      epoch: target.access?.epoch,
      reference: this.host.referenceForView(reference, id),
    })
    const panel = this.panels.get(id)
    if (panel) panel.reveal(panel.viewColumn)
  }

  async createPanel(sourceViewId = SIDEBAR_VIEW_ID, transfer?: DraftTransfer): Promise<string> {
    const threadId = this.host.snapshot(sourceViewId).activeThreadId
    if (threadId)
      for (const [id, panel] of this.panels)
        if (!this.taskRequests.has(id) && this.host.snapshot(id).activeThreadId === threadId) {
          await this.keepTab(id)
          panel.reveal(panel.viewColumn)
          this.registry.focus(id)
          return id
        }
    const id = `panel_${crypto.randomUUID()}`
    this.host.registerView(id, sourceViewId)
    this.mountPanel(id, vscode.ViewColumn.Active, transfer)
    return id
  }

  private mountPanel(
    id: string,
    column: vscode.ViewColumn,
    transfer?: DraftTransfer,
    existing?: vscode.WebviewPanel,
  ): void {
    const panel =
      existing ??
      vscode.window.createWebviewPanel('t3SidebarPanel', 'T3 Sidebar', column, {
        ...this.webviewOptions(),
        retainContextWhenHidden: true,
      })
    panel.iconPath = {
      light: vscode.Uri.joinPath(this.extensionUri, 'resources', 't3-tab-light.svg'),
      dark: vscode.Uri.joinPath(this.extensionUri, 'resources', 't3-tab-dark.svg'),
    }
    this.panels.set(id, panel)
    panel.webview.options = this.webviewOptions()
    this.registry.add(id, panel.webview, !this.taskRequests.has(id))
    this.registry.focus(id)
    this.bridge.attach(panel.webview, id)
    if (transfer) this.registry.postWhenReady(id, Events.initializeDraft, transfer)
    panel.webview.html = this.htmlFor(panel.webview, this.taskRequests.has(id) ? 'task' : 'panel')
    this.updateTitles()
    // A conversation counts as read only while its tab is on screen.
    this.host.setViewVisible(id, panel.visible)
    this.registry.setVisible(id, panel.visible)
    panel.onDidChangeViewState(({ webviewPanel }) => {
      if (webviewPanel.active) this.registry.focus(id)
      this.host.setViewVisible(id, webviewPanel.visible)
      this.registry.setVisible(id, webviewPanel.visible)
    })
    const initialThreadId = this.host.viewTitle(id).activeThreadId
    panel.onDidDispose(() => {
      const activeThreadId = this.host.viewTitle(id).activeThreadId
      this.host.setViewVisible(id, false)
      this.registry.remove(id)
      this.panels.delete(id)
      this.editorUris.delete(id)
      this.taskRequests.delete(id)
      void this.host
        .removeView(id)
        .then(async () => {
          for (const threadId of new Set([initialThreadId, activeThreadId])) {
            if (
              threadId &&
              ![...this.panels.keys()].some(
                (other) => this.host.viewTitle(other).activeThreadId === threadId,
              )
            )
              // oxlint-disable-next-line no-await-in-loop -- Discarding a side chat changes the shared session list.
              await this.host.discardUnusedSideChat(threadId)
          }
        })
        .catch((cause) => vscode.window.showErrorMessage(String(cause)))
    })
  }

  private webviewOptions(): vscode.WebviewOptions {
    return {
      enableScripts: true,
      localResourceRoots: [vscode.Uri.joinPath(this.extensionUri, 'dist')],
    }
  }

  private htmlFor(webview: vscode.Webview, surface: 'sidebar' | 'panel' | 'task'): string {
    const mathCssUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.extensionUri, 'dist', 'math', 'katex.css'),
    )
    const visualsUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.extensionUri, 'dist', 'mermaid.js'),
    )
    const scriptUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.extensionUri, 'dist', 'webview.js'),
    )
    const nonce = [...crypto.getRandomValues(new Uint8Array(16))]
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
    const csp = [
      `default-src 'none'`,
      `style-src ${webview.cspSource} 'unsafe-inline'`,
      `img-src ${webview.cspSource} data: blob: http: https:`,
      `font-src ${webview.cspSource}`,
      `media-src ${webview.cspSource} data: blob: http: https:`,
      `connect-src ${webview.cspSource}`,
      `worker-src ${webview.cspSource} blob:`,
      `frame-src http://127.0.0.1:* http://localhost:* http://[::1]:*`,
      `script-src 'nonce-${nonce}' ${webview.cspSource}`,
    ].join('; ')
    return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy" content="${csp}" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>T3 Sidebar</title>
  <link rel="stylesheet" href="${mathCssUri.toString()}" />
</head>
<body data-native-navigation="true" data-secondary-chat="${surface === 'sidebar'}" data-surface="${surface}" data-mermaid-url="${visualsUri.toString()}">
  <div id="root"></div>
  <script nonce="${nonce}" src="${scriptUri.toString()}"></script>
</body>
</html>`
  }
}
