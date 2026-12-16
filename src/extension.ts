import { Events } from './shared/bridge.js'
import { T3WebviewProvider } from './host/editorProvider.js'
import { resolveDateFormat, resolveTimeFormat, timeFormatOptions } from './shared/timeFormat.js'
import { resolveLocale, t } from './shared/i18n.js'
/**
 * Activation: build the host state machine, register the sidebar webview view
 * and the pop-out editor tab command, and bridge everything together. All T3
 * connection/state lives in the extension host (see host/hostState.ts).
 */

import { createHash } from 'node:crypto'
import { ComposerDraftStore } from './host/composerDraftStore.js'
import { basename, resolve } from 'node:path'
import * as vscode from 'vscode'
import { resolveSnoozePresets } from 't3-sdk/client-runtime/state/thread-settled'
import { BridgeHandler, WebviewRegistry } from './host/bridge.js'
import { HostState, SIDEBAR_VIEW_ID } from './host/hostState.js'
import { resolveT3Home } from './host/serverDiscovery.js'
import { SecretCredentialStore } from './host/sessionStore.js'
import { T3Client } from './host/t3Client.js'
import { coalescedRun } from './host/coalescedRun.js'
import { recordKey, renewDpopToken } from './host/environmentAuth.js'
import { MultiEnvironmentClient } from './host/multiEnvironmentClient.js'
import { EnvironmentCatalog } from './host/environmentCatalog.js'
import { registerEnvironmentCommands } from './host/environmentCommands.js'
import { getWorkspaceContext } from './host/workspaceContext.js'
import { type ProjectSelection, type ProjectSummary } from './shared/bridge.js'
import { resolveMessageNavigation } from './shared/messageNavigation.js'
import { FONT_SIZE_KEYS, resolveAppearance, type AppearanceSettings } from './shared/appearance.js'
import { editorReference } from './host/editorReference.js'
import { registerNativeDiff } from './host/nativeDiff.js'
import { readRefreshSettings, UsageStatusBar } from './host/usageStatusBar.js'
import { InputNotificationTracker } from './host/inputNotifications.js'
import { TaskOriginStore } from './host/taskOrigins.js'
import { ModelPreferenceStore } from './host/modelPreferenceStore.js'

let hostState: HostState | null = null
let environments: MultiEnvironmentClient | null = null

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  const config = vscode.workspace.getConfiguration('t3-sidebar')
  const home = resolveT3Home(config.get<string>('t3Home'))
  const serverStartupHint =
    context.extensionMode === vscode.ExtensionMode.Development &&
    resolve(home) === `/tmp/t3-sidebar-dev-${basename(context.extensionUri.fsPath)}`
      ? 'This F5 session uses an isolated development server. In the original VS Code window, run Terminal → Run Task → T3 Sidebar: start isolated server. Leave its terminal running, then retry the connection.'
      : undefined

  // Paired remote machines are shared by every profile through SecretStorage.
  const catalog = new EnvironmentCatalog(
    context.secrets,
    resolve(context.globalStorageUri.fsPath, 'environment-locks'),
  )
  const client = (environments = new MultiEnvironmentClient(new T3Client(), {
    renewToken: async (record) => {
      const key = await recordKey(record)
      if (!key)
        throw new Error("This pairing's sign-in key is unavailable. Pair the machine again.")
      return catalog.updateToken(record, await renewDpopToken(record, key))
    },
  }))
  const output = vscode.window.createOutputChannel('T3 Sidebar', { log: true })
  context.subscriptions.push(output)
  const environmentControls = registerEnvironmentCommands({
    catalog,
    client,
    localEnvironmentId: () => hostState?.snapshot().environment?.environmentId,
  })
  const modelPreferences = new ModelPreferenceStore(context.globalState)
  const taskOrigins = new TaskOriginStore(context.globalState)
  hostState = new HostState(
    {
      draftStore: new ComposerDraftStore(
        resolve(
          (context.storageUri ?? context.globalStorageUri).fsPath,
          'composer-drafts',
          createHash('sha256').update(home).digest('hex').slice(0, 24),
        ),
      ),
      home,
      serverStartupHint,
      credentials: new SecretCredentialStore(context.secrets),
      sidebarNavigation: {
        read: (env) =>
          context.workspaceState.get<{ thread: string }>('sidebarPage.' + env)?.thread ?? 'new',
        machine: (env) =>
          context.workspaceState.get<{ machine?: string }>('sidebarPage.' + env)?.machine,
        save: (env, thread, machine) => {
          void context.workspaceState.update(
            'sidebarPage.' + env,
            thread ? { thread, machine } : undefined,
          )
        },
      },
      worktreeRefreshMinutes: () => readRefreshSettings().worktreeIntervalMinutes,
      worktreeStorageRoot: resolve(context.globalStorageUri.fsPath, 'worktrees'),
      restoreStorageRoot: resolve(context.globalStorageUri.fsPath, 'restore'),
      assertTrustedWorkspace: async () => {
        if (!vscode.workspace.isTrusted)
          throw new Error(
            'Trust this workspace using Manage Workspace Trust before running worktree setup or actions.',
          )
      },
      taskOrigins: () => taskOrigins.read(),
      saveTaskOrigin: (origin) => taskOrigins.save(origin),
      workspaceRoots: () => getWorkspaceContext().roots,
      pickProject: pickConversationProject,
      dateFormat: () =>
        resolveDateFormat(vscode.workspace.getConfiguration('t3-sidebar').get('dateFormat')),
      timeFormat: () =>
        resolveTimeFormat(vscode.workspace.getConfiguration('t3-sidebar').get('timeFormat')),
      locale: () =>
        resolveLocale(
          vscode.workspace.getConfiguration('t3-sidebar').get('language'),
          vscode.env.language,
        ),
      saveLanguage: (value) => {
        const currentConfig = vscode.workspace.getConfiguration('t3-sidebar')
        return currentConfig.update(
          'language',
          value,
          currentConfig.inspect('language')?.workspaceValue !== undefined
            ? vscode.ConfigurationTarget.Workspace
            : vscode.ConfigurationTarget.Global,
        )
      },
      appearance: readAppearance,
      messageNavigation: () =>
        resolveMessageNavigation(
          vscode.workspace.getConfiguration('t3-sidebar').get('messageNavigation'),
        ),
      sendShortcut: () => vscode.workspace.getConfiguration('t3-sidebar').get('sendShortcut'),
      taskDefaultSpeed: () =>
        vscode.workspace.getConfiguration('t3-sidebar').get('scheduledTasks.defaultSpeed'),
      usagePanelAccounts: () =>
        vscode.workspace.getConfiguration('t3-sidebar').get('usage.panelAccounts'),
      saveUsagePanelAccounts: (value) => {
        // Write where the effective value lives, or a workspace value would hide the choice.
        const currentConfig = vscode.workspace.getConfiguration('t3-sidebar')
        return currentConfig.update(
          'usage.panelAccounts',
          value,
          currentConfig.inspect('usage.panelAccounts')?.workspaceValue !== undefined
            ? vscode.ConfigurationTarget.Workspace
            : vscode.ConfigurationTarget.Global,
        )
      },
      modelPreferences: () => modelPreferences.read(),
      searchPreferences: context.workspaceState.get('sessionSearchPreferences', {}),
      saveSearchPreferences: (preferences) =>
        context.workspaceState.update('sessionSearchPreferences', preferences),
      saveModelPreferences: (preferences) => modelPreferences.save(preferences),
    },
    client,
  )

  const registry = new WebviewRegistry()
  const showSettings = () =>
    vscode.commands.executeCommand('workbench.action.openSettings', `@ext:${context.extension.id}`)
  let provider: T3WebviewProvider
  const meters = new UsageStatusBar(
    () => hostState!.snapshot(registry.focusedViewId),
    async (instanceId) => {
      await hostState?.refreshUsage(instanceId)
    },
    () => hostState?.busy ?? false,
  )
  const bridge = new BridgeHandler(
    hostState,
    registry,
    showSettings,
    undefined,
    registerNativeDiff(context),
    {
      openSessionTab: (threadId, preview, sourceViewId) =>
        provider.openSession(threadId, preview, sourceViewId),
      keepTab: (id) => provider.keepTab(id),
      closeTaskTab: (id) => provider.closeTaskTab(id),
      openInTab: (id, draft) => provider.createPanel(id, draft),
      openEditor: (id, thread) =>
        thread ? provider.openSession(thread, false, id, true) : provider.createNewPanel(id),
      newChatTab: (id) => provider.newChat(id),
      newWorktreeChat: (id, projectId, choice) => provider.createNewPanel(id, projectId, choice),
      editScheduledTask: (request, preview) => provider.editScheduledTask(request, preview),
      showUsage: (id, key) => provider.showUsage(key, id),
      configureUsage: () => meters.configure(),
      addMachine: (input) => environmentControls.addMachine(input),
      environmentAction: (action, environmentId) =>
        environmentControls.environmentAction(action, environmentId),
    },
  )
  provider = new T3WebviewProvider(
    context.extensionUri,
    registry,
    bridge,
    hostState,
    context.workspaceState,
  )
  const notifications = new InputNotificationTracker()
  const unlisten = hostState.onDidChangeState((state) => {
    bridge.pushState()
    provider.updateTitles()
    meters.update()
    for (const thread of notifications.update(state)) {
      const currentLocale = state.locale ?? 'en'
      const openSessionLabel = t(currentLocale, 'app.notificationOpenSession')
      const title = thread.title || t(currentLocale, 'app.untitledSession')
      void vscode.window
        .showInformationMessage(
          t(
            currentLocale,
            thread.pendingRuntimeRequest?.kind === 'user_input'
              ? 'app.notificationNeedsInput'
              : 'app.notificationNeedsApproval',
            { title },
          ),
          openSessionLabel,
        )
        .then(async (choice) => {
          if (
            choice !== openSessionLabel ||
            !hostState?.snapshot().threads.some((item) => item.id === thread.id)
          )
            return
          try {
            await provider.openSession(thread.id)
          } catch (cause) {
            await vscode.window.showErrorMessage(String(cause))
          }
        })
    }
  })
  const unfocus = registry.onDidFocusView(() => meters.update())
  hostState.setWindowFocused(vscode.window.state.focused)
  context.subscriptions.push(
    vscode.window.registerCustomEditorProvider('t3-sidebar.session', provider, {
      webviewOptions: { retainContextWhenHidden: true },
      supportsMultipleEditorsPerDocument: false,
    }),
    meters,
    { dispose: unlisten },
    { dispose: unfocus },
    vscode.window.registerWebviewViewProvider('t3-sidebar.sessions', provider, {
      webviewOptions: { retainContextWhenHidden: true },
    }),
    vscode.commands.registerCommand('t3-sidebar.openInTab', () => provider.createNewPanel()),
    vscode.commands.registerCommand('t3-sidebar.openExistingChatInTab', (viewId?: string) =>
      provider.createPanel(viewId ?? registry.focusedViewId),
    ),
    vscode.commands.registerCommand('t3-sidebar.pair', () => hostState?.pairNow()),
    vscode.commands.registerCommand('t3-sidebar.reconnect', () => {
      client.reconnectRemotes()
      return hostState?.reconnect()
    }),
    vscode.commands.registerCommand('t3-sidebar.newThread', () => provider.newChat()),
    vscode.commands.registerCommand('t3-sidebar.showThreads', () => provider.showThreads()),
    vscode.commands.registerCommand('t3-sidebar.showUsage', (accountKey?: string) =>
      provider.showUsage(accountKey),
    ),
    // Refreshes every provider's figures now, rather than waiting for the interval or a connect.
    vscode.commands.registerCommand('t3-sidebar.refreshUsage', async () => {
      if (!hostState) {
        await vscode.window.showInformationMessage('T3 Sidebar is not connected yet.')
        return
      }
      try {
        await hostState.refreshUsage()
      } catch (cause) {
        await vscode.window.showWarningMessage(
          `Could not refresh usage: ${cause instanceof Error ? cause.message : String(cause)}`,
        )
      }
    }),
    vscode.commands.registerCommand('t3-sidebar.configureUsage', () => meters.configure()),
    vscode.commands.registerCommand('t3-sidebar.openWebUi', async () => {
      try {
        await vscode.env.openExternal(vscode.Uri.parse(hostState!.webUiUrl(SIDEBAR_VIEW_ID)))
      } catch (cause) {
        await vscode.window.showInformationMessage(String(cause))
      }
    }),
    vscode.commands.registerCommand('t3-sidebar.fontSettings', showSettings),
    vscode.commands.registerCommand('t3-sidebar.settings', () =>
      hostState?.snapshot(SIDEBAR_VIEW_ID).phase === 'ready'
        ? provider.sidebarAction('settings')
        : showSettings(),
    ),
    vscode.commands.registerCommand('t3-sidebar.worktrees', () =>
      provider.sidebarAction('worktrees'),
    ),
    vscode.commands.registerCommand('t3-sidebar.tasks', () => provider.sidebarAction('tasks')),
    vscode.commands.registerCommand('t3-sidebar.environments', () =>
      provider.sidebarAction('environments'),
    ),
    vscode.commands.registerCommand('t3-sidebar.moveToEditor', () =>
      provider.sidebarAction('moveToEditor'),
    ),
    vscode.commands.registerCommand(
      't3-sidebar.insertReference',
      async (options?: { omitCursorLine?: boolean }) => {
        const editor = vscode.window.activeTextEditor
        if (!editor) {
          await vscode.window.showInformationMessage(
            'Select text in a file to reference it in T3 Sidebar.',
          )
          return
        }
        try {
          const root = vscode.workspace.getWorkspaceFolder(editor.document.uri)?.uri.fsPath
          await provider.insertReference(editorReference(editor, root, options))
        } catch (cause) {
          await vscode.window.showErrorMessage(String(cause))
        }
      },
    ),
    // Read state follows what the person can see: an unfocused window reads nothing.
    vscode.window.onDidChangeWindowState((state) => hostState?.setWindowFocused(state.focused)),
    vscode.workspace.onDidChangeWorkspaceFolders(() => {
      void hostState
        ?.workspaceChanged()
        .catch((cause) => vscode.window.showErrorMessage(String(cause)))
    }),
    vscode.commands.registerCommand('t3-sidebar.threadActions', async () => {
      const state = hostState?.snapshot()
      const thread = state?.threads.find((item) => item.id === state.activeThreadId)
      if (!thread || !hostState) return
      const snoozable = thread.canSnooze !== undefined && !thread.archived && !thread.settled
      const choice = await vscode.window.showQuickPick(
        [
          {
            label: thread.pinned ? '$(pinned) Unpin thread' : '$(pin) Pin thread',
            action: thread.pinned ? 'unpin' : 'pin',
          },
          ...(!thread.archived
            ? [
                {
                  label: thread.settled
                    ? '$(debug-restart) Unsettle thread'
                    : '$(check) Settle thread',
                  action: thread.settled ? 'unsettle' : 'settle',
                },
              ]
            : []),
          ...(snoozable && thread.snoozedUntil
            ? [{ label: '$(bell) Wake thread', action: 'unsnooze' }]
            : snoozable && thread.canSnooze
              ? [{ label: '$(clock) Snooze…', action: 'snooze-menu' }]
              : []),
          { label: '$(edit) Rename thread', action: 'rename' },
          ...(thread.canRegenerateTitle
            ? [
                {
                  label: thread.titleRegenerating
                    ? '$(sparkle) Stop regenerating title'
                    : '$(sparkle) Regenerate title',
                  action: thread.titleRegenerating ? 'stop-title-regeneration' : 'regenerate-title',
                },
              ]
            : []),
          ...(!thread.providerNativeSubagent && !thread.activeRunId
            ? [{ label: '$(copy) Duplicate thread', action: 'duplicate' }]
            : []),
          ...(!thread.archived && !thread.sideChatBlock
            ? [{ label: '$(comment-discussion) Start side chat', action: 'start-side-chat' }]
            : []),
          ...(thread.canMarkUnread
            ? [{ label: '$(mail) Mark unread', action: 'mark-unread' }]
            : []),
          ...(thread.autoSettle !== undefined
            ? [
                {
                  label: thread.autoSettle
                    ? '$(watch) Turn auto-settle off'
                    : '$(watch) Turn auto-settle on',
                  action: thread.autoSettle ? 'auto-settle-off' : 'auto-settle-on',
                },
              ]
            : []),
          { label: '$(clippy) Copy…', action: 'copy-menu' },
          {
            label: thread.archived ? '$(archive) Restore thread' : '$(archive) Archive thread',
            action: thread.archived ? 'unarchive' : 'archive',
          },
          { label: '$(trash) Delete thread', action: 'delete' },
        ],
        { title: thread.title, placeHolder: 'Thread actions' },
      )
      if (!choice) return
      if (choice.action === 'snooze-menu') {
        const clock = timeFormatOptions(
          resolveTimeFormat(vscode.workspace.getConfiguration('t3-sidebar').get('timeFormat')),
        )
        const time = (iso: string) =>
          new Date(iso).toLocaleString(undefined, {
            weekday: 'short',
            hour: 'numeric',
            minute: '2-digit',
            ...clock,
          })
        const preset = await vscode.window.showQuickPick(
          [
            ...resolveSnoozePresets(new Date()).map((item) => ({
              label: item.label,
              description: time(item.snoozedUntil),
              until: item.snoozedUntil as string | undefined,
            })),
            { label: 'Custom…', description: '', until: undefined },
          ],
          { title: `Snooze ${thread.title}` },
        )
        if (preset) await bridge.performThreadAction(thread.id, 'snooze', preset.until)
        return
      }
      if (choice.action === 'copy-menu') {
        const path =
          thread.worktreePath ??
          state?.projects.find((project) => project.id === thread.projectId)?.workspaceRoot
        const item = await vscode.window.showQuickPick(
          Array.from(
            [
              ...(path ? [{ label: 'Path', value: path }] : []),
              ...(thread.branch ? [{ label: 'Branch', value: thread.branch }] : []),
              { label: 'Thread ID', value: thread.id },
            ],
            (entry) => ({ ...entry, description: entry.value }),
          ),
          { title: `Copy from ${thread.title}` },
        )
        if (item) await vscode.env.clipboard.writeText(item.value)
        return
      }
      await bridge.performThreadAction(thread.id, choice.action)
    }),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration('t3-sidebar'))
        registry.postWhenReady(SIDEBAR_VIEW_ID, Events.preferencesChanged, undefined)
      if (
        event.affectsConfiguration('t3-sidebar.language') ||
        event.affectsConfiguration('t3-sidebar.dateFormat') ||
        event.affectsConfiguration('t3-sidebar.timeFormat') ||
        event.affectsConfiguration('t3-sidebar.messageNavigation') ||
        event.affectsConfiguration('t3-sidebar.sendShortcut') ||
        event.affectsConfiguration('t3-sidebar.scheduledTasks.defaultSpeed') ||
        event.affectsConfiguration('t3-sidebar.usage.panelAccounts') ||
        FONT_SIZE_KEYS.some((key) => event.affectsConfiguration(`t3-sidebar.${key}`))
      )
        hostState?.refreshAppearance()
      if (
        event.affectsConfiguration('t3-sidebar.usage') ||
        event.affectsConfiguration('t3-sidebar.refresh')
      )
        meters.update()
      if (
        event.affectsConfiguration('t3-sidebar.refresh.defaultIntervalMinutes') ||
        event.affectsConfiguration('t3-sidebar.refresh.worktreeIntervalMinutes')
      )
        hostState?.refreshIntervalsChanged()
      if (event.affectsConfiguration('t3-sidebar.t3Home')) {
        void vscode.window
          .showInformationMessage(
            'T3 home setting changed. Reload the window to apply it.',
            'Reload',
          )
          .then((choice) => {
            if (choice === 'Reload') {
              void vscode.commands.executeCommand('workbench.action.reloadWindow')
            }
          })
      }
    }),
  )

  // One sync at a time: a removal arriving mid-read gets a fresh pass, so an older read never reconnects a removed machine.
  const syncEnvironments = coalescedRun(async () => {
    await client.setRemoteEnvironments(await catalog.list())
  })
  client.onRemoteStatus = () => {
    environmentControls.clearRecoveredIgnores()
    hostState?.remoteEnvironmentsChanged()
  }
  context.subscriptions.push(
    catalog.onDidChange(() => {
      void syncEnvironments()
    }),
    ...environmentControls.disposables,
  )
  // Load the catalog before restoring a remote route. Connections proceed independently.
  await syncEnvironments()
  await hostState.start()
}

export async function deactivate(): Promise<void> {
  await hostState?.dispose()
  await environments?.dispose()
  hostState = null
  environments = null
}

function readAppearance(): AppearanceSettings {
  const config = vscode.workspace.getConfiguration('t3-sidebar')
  return resolveAppearance({
    fontSizeInterface: config.get('fontSizeInterface'),
    fontSizePrompt: config.get('fontSizePrompt'),
    fontSizeCode: config.get('fontSizeCode'),
  })
}

async function pickConversationProject(
  projects: ReadonlyArray<ProjectSummary>,
  supportsNoProject: boolean,
  workspaceRoots: ReadonlyArray<string>,
): Promise<ProjectSelection | null> {
  if (workspaceRoots.length) {
    const choices = workspaceRoots.map((root) => {
      const project = projects.find((entry) => resolve(entry.workspaceRoot) === resolve(root))
      return {
        label: project?.title ?? basename(root),
        description: root,
        selection: project ? { projectId: project.id } : { workspaceRoot: root },
      }
    })
    if (choices.length === 1) return choices[0]!.selection
    return (
      (
        await vscode.window.showQuickPick(choices, {
          title: 'Conversation workspace folder',
          matchOnDescription: true,
        })
      )?.selection ?? null
    )
  }
  if (projects.length || supportsNoProject) {
    const choices: Array<vscode.QuickPickItem & { selection: ProjectSelection | null }> = [
      ...(supportsNoProject
        ? [
            {
              label: '$(comment-discussion) No project',
              description: 'Start without a project',
              selection: { noProject: true } as const,
            },
          ]
        : []),
      ...projects.map((project) => ({
        label: project.title,
        description: project.workspaceRoot,
        selection: { projectId: project.id },
      })),
      {
        label: '$(folder-opened) Choose folder…',
        description: 'Use a folder as a T3 project',
        selection: null,
      },
    ]
    const choice = await vscode.window.showQuickPick(choices, {
      title: 'Conversation project',
      matchOnDescription: true,
    })
    if (!choice) return null
    if (choice.selection) return choice.selection
  }
  const folders = await vscode.window.showOpenDialog({
    canSelectFiles: false,
    canSelectFolders: true,
    canSelectMany: false,
    title: 'Choose a T3 project folder',
    openLabel: 'Use project folder',
  })
  return folders?.[0] ? { workspaceRoot: folders[0].fsPath } : null
}
