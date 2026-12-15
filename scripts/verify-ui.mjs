import { verifyMessageOptions } from './verify-message-options.mjs'
/** Browser verification of the actual built webview, using deterministic host snapshots. */
import assert from 'node:assert/strict'
import { readFile, mkdir } from 'node:fs/promises'
import { createServer } from 'node:http'
import { launchBrowser, evidenceDir } from './testBrowser.ts'
import { verifyOnboarding } from './verify-onboarding.mjs'

const evidence = evidenceDir('t3-sidebar-ui')
await mkdir(evidence, { recursive: true })
const now = '2026-10-06T12:00:00.000Z'
const appearance = { fontSizeInterface: 16, fontSizePrompt: 14, fontSizeCode: 13 }
const selection = { instanceId: 'codex', model: 'gpt-6-astra' }
const capabilities = {
  optionDescriptors: [
    {
      id: 'effort',
      type: 'select',
      label: 'Effort',
      options: [
        { id: 'low', label: 'Low' },
        { id: 'max', label: 'Max', isDefault: true },
      ],
    },
  ],
}
const baseItem = {
  threadId: 'thread-one',
  runId: null,
  nodeId: null,
  providerThreadId: null,
  providerTurnId: null,
  nativeItemRef: null,
  parentItemId: null,
  title: null,
  startedAt: now,
  completedAt: now,
  updatedAt: now,
  status: 'completed',
}
let ordinal = 0
const row = (type, fields) => {
  const id = `${type}-${++ordinal}`
  return {
    key: id,
    sourceThreadId: 'thread-one',
    toolLabel: null,
    output: null,
    needsDetail: false,
    item: { ...baseItem, id, ordinal, type, ...fields },
  }
}
const user = row('user_message', {
  messageId: 'message-one',
  createdBy: 'user',
  creationSource: 'web',
  inputIntent: 'turn',
  text: 'Migrate the T3 chat experience into VS Code.',
  attachments: [],
})
const assistant = row('assistant_message', {
  messageId: 'message-two',
  text: 'The core chat is ready.\n\n- **Projects and threads** stay in sync.\n- Models come from the server catalog.\n- Approvals and questions appear above the composer.\n\n```ts\nconst client = new T3Client();\nawait client.connect(server, session);\n```\n\nOpen [the client](src/host/t3Client.ts) to inspect the transport.',
  streaming: false,
})
const commandOutput = `Typecheck passed\n${Array.from({ length: 80 }, (_, line) => `Output line ${line}`).join('\n')}`
const command = {
  ...row('command_execution', { input: 'pnpm run typecheck', output: commandOutput, exitCode: 0 }),
  output: commandOutput,
}
const diff = row('file_change', {
  fileName: 'src/host/t3Client.ts',
  additions: 2,
  deletions: 1,
  diffStr:
    '@@ -1,2 +1,3 @@\n-const thread = oldThread;\n+const thread = createdThread;\n+subscribe(thread);',
})
// MCP/OpenCode tools return image blocks in their own output (T3 0.1.8).
const toolImages = row('dynamic_tool', {
  toolName: 'screenshot',
  status: 'completed',
  title: 'screenshot',
  input: { url: 'https://example.test' },
  output: {
    content: [
      { type: 'text', text: 'captured' },
      { type: 'image', mimeType: 'image/png', data: 'iVBORw0KGgo=' },
    ],
  },
})
assistant.item.text +=
  '\n\n[Windows docs](D:/code/docs/development.md:156) [Installer](D:/code/build.vsix) [Hidden](<C:\\src\\.config\\a b.ts#L2C3>) [Unsafe](javascript:alert) [Command](command:delete)'
const fixtures = { user, assistant, command, diff, toolImages }
const initial = {
  revision: 1,
  phase: 'ready',
  home: '/tmp/t3-sidebar-fixture',
  workspaceRoots: [],
  appearance,
  environment: { environmentId: 'fixture', label: 'Local development', serverVersion: '0.0.46' },
  projects: [
    { id: 'project-one', title: 't3-sidebar', workspaceRoot: '/tmp/t3-sidebar' },
    { id: 'project-two', title: 'myt3code', workspaceRoot: '/tmp/myt3code' },
  ],
  threads: [
    {
      id: 'thread-one',
      projectId: 'project-one',
      title: 'Migrate the T3 chat experience',
      status: 'idle',
      modelSelection: selection,
      runtimeMode: 'auto',
      interactionMode: 'default',
      updatedAt: now,
      archived: false,
      pinned: true,
      activeRunId: null,
    },
    {
      id: 'thread-two',
      projectId: 'project-two',
      title: 'Server integration checks',
      status: 'idle',
      modelSelection: selection,
      runtimeMode: 'auto',
      interactionMode: 'default',
      updatedAt: now,
      archived: false,
      pinned: false,
      activeRunId: null,
    },
  ],
  favoriteModels: [],
  // T3 0.1.6 contracts require ServerProvider.auth; usage-limit aggregation reads provider.auth.email.
  providers: [
    {
      instanceId: 'codex',
      driver: 'codex',
      displayName: 'Codex',
      installed: true,
      enabled: true,
      auth: { status: 'authenticated' },
      supportedRuntimeModes: ['approval-required', 'auto', 'full-access'],
      models: [{ slug: 'gpt-6-astra', name: 'GPT-6 Astra', isCustom: false, capabilities }],
    },
    {
      instanceId: 'kimi-acp',
      driver: 'acp',
      displayName: 'Kimi via ACP',
      installed: true,
      enabled: true,
      auth: { status: 'authenticated' },
      models: [{ slug: 'kimi-for-coding', name: 'Kimi for Coding', isCustom: false, capabilities }],
    },
  ],
  draft: {
    projectId: 'project-one',
    workspaceRoot: '/tmp/t3-sidebar',
    supportsNoProject: true,
    modelSelection: selection,
    runtimeMode: 'auto',
    interactionMode: 'default',
  },
  reader: { mode: 'off', sensitivity: 5 },
  activeThreadId: 'thread-one',
  transcript: [user, assistant, command, diff],
  pending: { approvals: [], userInputs: [], secrets: [] },
  history: { hasMore: false, loading: false, error: null },
  threadLoading: false,
  sending: false,
}

/** Effort now lives in the model picker's Reasoning column; open it, choose, and close it again. */
async function chooseEffort(page, value) {
  if (!(await page.locator('.model-picker').count()))
    await page.getByRole('button', { name: 'Choose model', exact: true }).click()
  await page.locator(`[aria-label="Effort level"] .model-choice[data-value="${value}"]`).click()
  // Ultrathink edits the prompt and closes the picker itself; any other level leaves it open.
  if (await page.locator('.model-picker').count()) {
    await page
      .locator(
        `[aria-label="Effort level"] .model-choice[data-value="${value}"][aria-pressed="true"]:not(:disabled)`,
      )
      .waitFor()
    await page.getByRole('button', { name: 'Choose model', exact: true }).click()
  }
  await page.waitForFunction(() => !document.querySelector('.model-picker'))
}
/** The effort the composer shows, read from its model trigger. */
const effortValue = (page) => page.locator('.model-trigger').getAttribute('data-effort')

function mockBridge() {
  window.t3Requests = []
  window.t3Drafts = {}
  if (location.pathname === '/secondary-chat') {
    document.body.dataset.secondaryChat = 'true'
    window.t3RestoreDelay = 350
    window.t3Drafts['thread-one'] = { draft: { text: 'Review ', contexts: [] } }
  }
  window.t3InitialForWide = window.t3State
  window.t3Replace = (patch) => {
    window.t3State = { ...window.t3State, ...patch, revision: window.t3State.revision + 1 }
    window.t3State.pending = { secrets: [], ...window.t3State.pending }
    window.postMessage({ event: 'stateChanged', data: window.t3State }, '*')
  }
  window.acquireVsCodeApi = () => ({
    getState: () => null,
    setState: () => {},
    postMessage: (request) => {
      window.t3Requests.push(request)
      const params = request.params ?? {}
      if (window.t3SideChatFixture && request.method === 'composerSuggestions') {
        const { record } = window.t3SideChatFixture
        const result =
          params.kind === 'path'
            ? [
                {
                  id: 'side',
                  kind: 'thread',
                  label: record.title,
                  value: record.threadId,
                  description: 'Side chat · Working',
                  threadContext: record,
                },
              ]
            : params.kind === 'slash-command'
              ? [
                  {
                    id: 'side',
                    kind: 'command',
                    label: '/side',
                    value: '/side ',
                    description: 'Ask a side question in a new side chat',
                  },
                  {
                    id: 'btw',
                    kind: 'command',
                    label: '/btw',
                    value: '/btw ',
                    description: 'Same as /side',
                  },
                ]
              : []
        window.postMessage({ id: request.id, result }, '*')
        return
      }
      if (window.t3SideChatFixture && request.method === 'addSideChatContext') {
        window.t3SideChatFixture.onAdd()
        window.postMessage({ id: request.id, result: true }, '*')
        return
      }
      if (request.method === 'restoreComposerDraft') {
        setTimeout(
          () =>
            window.postMessage(
              {
                id: request.id,
                result: {
                  draft: window.t3Drafts[params.draftKey]?.draft ?? { text: '', contexts: [] },
                  selection: window.t3Drafts[params.draftKey]?.selection,
                },
              },
              '*',
            ),
          window.t3RestoreDelay ?? 0,
        )
        return
      }
      // Replies with a value rather than a state, as a dialog outcome would; the view must keep its state.
      if (request.method === 'saveImage') {
        window.postMessage({ id: request.id, result: true }, '*')
        return
      }
      if (request.method === 'saveComposerDraft') {
        window.t3Drafts[params.draftKey] = params
        window.postMessage({ id: request.id, result: true }, '*')
        return
      }
      if (request.method === 'uploadAttachment') {
        const image = {
          key: 'pasted-upload',
          name: params.name,
          mimeType: params.mimeType,
          sizeBytes: atob(params.base64).length,
          previewUrl: `data:${params.mimeType};base64,${params.base64}`,
          environmentId: 'fixture',
          attachment: {
            type: 'image',
            id: 'pending-pasted',
            name: params.name,
            mimeType: params.mimeType,
            sizeBytes: atob(params.base64).length,
          },
        }
        setTimeout(
          () => window.postMessage({ id: request.id, result: image }, '*'),
          window.t3UploadDelayMs ?? 50,
        )
        return
      }
      if (request.method === 'pickAttachments') {
        const file = {
          key: 'picked-upload',
          name: 'outside-workspace.txt',
          mimeType: 'text/plain',
          sizeBytes: 3,
          environmentId: 'fixture',
          attachment: {
            type: 'file',
            id: 'pending-picked',
            name: 'outside-workspace.txt',
            mimeType: 'text/plain',
            sizeBytes: 3,
          },
        }
        window.postMessage({ id: request.id, result: { attachments: [file], errors: [] } }, '*')
        return
      }
      if (request.method === 'chatAsset') {
        setTimeout(
          () =>
            window.postMessage(
              {
                id: request.id,
                result: {
                  url: `${location.origin}/${params.reference.kind === 'media' || params.reference.kind === 'attachment' || params.reference.kind === 'tool-output-image' ? 'image.svg' : 'visual.html'}`,
                  expiresAt: Date.now() + 60_000,
                },
              },
              '*',
            ),
          0,
        )
        return
      }
      if (['selectThread', 'openSessionTab'].includes(request.method))
        window.t3Replace({ activeThreadId: params.threadId })
      if (request.method === 'setModel')
        window.t3Replace(
          params.threadId
            ? {
                threads: Array.from(window.t3State.threads, (thread) =>
                  thread.id === params.threadId
                    ? { ...thread, modelSelection: params.modelSelection }
                    : thread,
                ),
              }
            : { draft: { ...window.t3State.draft, modelSelection: params.modelSelection } },
        )
      if (request.method === 'setModelOption') {
        const textSelection = params.threadId
          ? window.t3State.threads.find((thread) => thread.id === params.threadId).modelSelection
          : window.t3State.draft.modelSelection
        const modelSelection = {
          ...textSelection,
          options: [
            ...(textSelection.options ?? []).filter((option) => option.id !== params.optionId),
            { id: params.optionId, value: params.value },
          ],
        }
        window.t3Replace(
          params.threadId
            ? {
                threads: Array.from(window.t3State.threads, (thread) =>
                  thread.id === params.threadId ? { ...thread, modelSelection } : thread,
                ),
              }
            : { draft: { ...window.t3State.draft, modelSelection } },
        )
      }
      if (request.method === 'toggleFavoriteModel') {
        const exists = window.t3State.favoriteModels.some(
          (favorite) =>
            favorite.instanceId === params.instanceId && favorite.model === params.model,
        )
        window.t3Replace({
          favoriteModels: exists
            ? window.t3State.favoriteModels.filter(
                (favorite) =>
                  favorite.instanceId !== params.instanceId || favorite.model !== params.model,
              )
            : [...window.t3State.favoriteModels, params],
        })
      }
      if (request.method === 'setModes')
        window.t3Replace(
          params.threadId
            ? {
                threads: Array.from(window.t3State.threads, (thread) =>
                  thread.id === params.threadId ? { ...thread, ...params } : thread,
                ),
              }
            : { draft: { ...window.t3State.draft, ...params } },
        )
      if (request.method === 'chooseProject')
        window.t3Replace({
          draft: { ...window.t3State.draft, projectId: null, workspaceRoot: '/tmp/picked-project' },
        })
      if (request.method === 'chooseMachine')
        window.t3Replace({
          draft: {
            ...window.t3State.draft,
            environmentId: params.environmentId === 'fixture' ? undefined : params.environmentId,
          },
        })
      if (request.method === 'respondToRequest')
        window.t3Replace({ pending: { approvals: [], userInputs: [] } })
      if (request.method === 'sendMessage') {
        if (!params.threadId) {
          delete window.t3Drafts.new
          const draft = window.t3State.draft
          const project = {
            id: 'first-project',
            title: draft.workspaceRoot ? 'picked-project' : 'No project',
            workspaceRoot: draft.workspaceRoot ?? '/tmp/fixture/scratch',
          }
          const thread = {
            id: 'first-thread',
            projectId: project.id,
            title: 'First conversation',
            status: 'idle',
            modelSelection: draft.modelSelection,
            runtimeMode: draft.runtimeMode,
            interactionMode: draft.interactionMode,
            updatedAt: new Date().toISOString(),
            archived: false,
            pinned: false,
            activeRunId: null,
          }
          window.t3Replace({ activeThreadId: thread.id, projects: [project], threads: [thread] })
        }
        window.t3Replace({
          transcript: [
            ...window.t3State.transcript,
            {
              ...window.t3Fixtures.assistant,
              key: 'new-response',
              item: {
                ...window.t3Fixtures.assistant.item,
                id: 'new-response',
                text: 'UI verification reply',
              },
            },
          ],
        })
      }
      if (request.method === 'loadHistory')
        window.t3Replace({
          ...(window.t3HistoryRows
            ? { transcript: [...window.t3HistoryRows, ...window.t3State.transcript] }
            : {}),
          history: { hasMore: false, loading: false, error: null },
        })
      const result =
        request.method === 'listCopyableFiles'
          ? [
              { path: '.env', checked: true },
              { path: '.vscode/settings.json', checked: false },
            ]
          : window.t3State
      setTimeout(() => window.postMessage({ id: request.id, result }, '*'), 0)
    },
  })
}
const visualsJs = await readFile(new URL('../dist/mermaid.js', import.meta.url))
const js = await readFile(new URL('../dist/webview.js', import.meta.url))
const json = (value) => JSON.stringify(value).replaceAll('<', '\\u003c')
const server = createServer((request, response) => {
  if (request.url?.startsWith('/math/') && !request.url.includes('..')) {
    readFile(new URL(`../dist${request.url}`, import.meta.url)).then(
      (content) => {
        response.writeHead(200, {
          'Content-Type': request.url.endsWith('.css') ? 'text/css' : 'font/woff2',
        })
        response.end(content)
      },
      () => {
        response.writeHead(404)
        response.end()
      },
    )
    return
  }
  if (request.url === '/mermaid.js') {
    response.writeHead(200, { 'Content-Type': 'text/javascript' })
    response.end(visualsJs)
    return
  }
  if (request.url === '/image.svg') {
    response.writeHead(200, { 'Content-Type': 'image/svg+xml' })
    response.end(
      '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="80"><rect width="240" height="80" fill="#165ba8"/><text x="20" y="48" fill="white">Inline graphic</text></svg>',
    )
    return
  }
  if (request.url === '/visual.html') {
    response.writeHead(200, { 'Content-Type': 'text/html' })
    response.end(`<!doctype html><html><style>html{background:var(--background);color:var(--foreground);font-family:var(--font-sans)}body{margin:0}canvas{display:block;width:100%;height:100px}</style><body><h2>Interactive graphic</h2><canvas id="chart" width="500" height="100"></canvas><button id="counter">Count: 0</button><script>
      const button=document.getElementById('counter');let count=0;button.onclick=()=>button.textContent='Count: '+(++count);
      const ctx=document.getElementById('chart').getContext('2d');ctx.fillStyle='#165ba8';ctx.fillRect(20,20,250,70);
      function theme(t){for(const[k,v]of Object.entries(t.variables||{}))document.documentElement.style.setProperty(k,v)}
      if(location.hash.startsWith('#t3-theme='))theme(JSON.parse(decodeURIComponent(location.hash.slice(10))));
      addEventListener('message',e=>{if(e.data?.method==='ui/notifications/host-context-changed')theme({variables:e.data.params.styles.variables})});
      window.parent.postMessage({event:'showNavigation'},'*');
      document.getElementById('counter').dataset.escaped=String(typeof acquireVsCodeApi!=='undefined');
    </script></body></html>`)
    return
  }
  if (request.url === '/webview.js') {
    response.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' })
    response.end(js)
    return
  }
  if (request.url === '/native-host') {
    response.writeHead(200, { 'Content-Type': 'text/html' })
    response.end(
      '<!doctype html><iframe title="Native host" src="/native-content" style="width:100%;height:900px"></iframe><script>addEventListener("message",event=>{const frame=document.querySelector("iframe");if(event.source===frame.contentWindow&&event.data?.id)frame.contentWindow.postMessage({id:event.data.id,result:event.data.method==="restoreComposerDraft"?{draft:{text:"",contexts:[]}}:' +
        json(initial) +
        '},location.origin)})</script>',
    )
    return
  }
  if (request.url === '/native-content') {
    response.writeHead(200, { 'Content-Type': 'text/html' })
    response.end(
      '<!doctype html><body data-surface="panel"><div id="root"></div><script>const nativeParent=window.parent;window.parent=window;window.acquireVsCodeApi=()=>({getState:()=>null,setState:()=>{},postMessage:message=>nativeParent.postMessage(message,location.origin)})</script><script src="/webview.js"></script>',
    )
    return
  }
  response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
  response.end(
    `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' 'nonce-preview'; style-src 'self' 'unsafe-inline'; img-src data: http: https:; font-src 'self'; connect-src 'self'; frame-src http://127.0.0.1:*; media-src data: http: https:"><link rel="stylesheet" href="/math/katex.css"></head><body class="vscode-dark" data-surface="panel"><div id="root"></div><script nonce="preview">window.t3State=${json(initial)};window.t3Fixtures=${json(fixtures)};(${mockBridge.toString()})();</script><script nonce="preview" src="/webview.js"></script></body></html>`,
  )
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const browser = await launchBrowser()
const errors = []

const setup = ({ record: currentRecord, activeThreadId }) => {
  const parent = {
    ...window.t3State.threads[0],
    hasUserMessage: true,
    sideChatBlock: undefined,
    sideChatAttention: 'approval',
  }
  const sideChat = {
    ...parent,
    id: currentRecord.threadId,
    title: currentRecord.title,
    parentThreadId: parent.id,
    relationshipToParent: 'side-chat',
    sideChatBlock: 'side-chat',
    pinned: false,
    sideChatAttention: undefined,
    pendingRuntimeRequest: { kind: 'approval' },
  }
  const oldSide = {
    ...sideChat,
    id: 'side-two',
    title: 'Compare draft recovery',
    pendingRuntimeRequest: undefined,
  }
  const agent = {
    ...oldSide,
    id: 'agent-one',
    title: 'Check the bridge',
    relationshipToParent: 'subagent',
  }
  const inherited = Array.from(
    [window.t3Fixtures.user, window.t3Fixtures.assistant],
    (candidate) => ({
      ...candidate,
      visibility: 'inherited',
    }),
  )
  const local = {
    ...window.t3Fixtures.user,
    key: 'side-question',
    sourceThreadId: sideChat.id,
    item: {
      ...window.t3Fixtures.user.item,
      id: 'side-question',
      threadId: sideChat.id,
      text: 'How do preview tabs work beside the main chat?',
    },
  }
  window.t3SideChatFixture = { record: currentRecord, onAdd: () => {} }
  window.t3Replace({
    threads: [parent, sideChat, oldSide, agent],
    activeThreadId,
    transcript: activeThreadId === sideChat.id ? [...inherited, local] : inherited,
    archiveLoaded: true,
  })
}

try {
  const chat = await browser.newPage({ viewport: { width: 360, height: 800 } })
  await chat.goto(`http://127.0.0.1:${server.address().port}/secondary-chat`)
  await chat.waitForFunction(() =>
    window.t3Requests.some((request) => request.method === 'restoreComposerDraft'),
  )
  const input = chat.getByRole('textbox', { name: 'Message', exact: true })
  for (const label of ['cold.ts', 'warm.ts']) {
    await chat.evaluate(
      (expectedLabel) =>
        window.postMessage(
          {
            event: 'insertReference',
            data: {
              draftKey: 'thread-one',
              reference: {
                type: 'file',
                label: expectedLabel,
                uri: 'file:///tmp/t3-sidebar/' + expectedLabel,
                path: '/tmp/t3-sidebar/' + expectedLabel,
              },
            },
          },
          '*',
        ),
      label,
    )
    await chat.waitForFunction(
      (expectedLabel) =>
        document.querySelector('textarea[aria-label="Message"]')?.value.includes(expectedLabel),
      label,
      { timeout: 5000 },
    )
    const inserted = await input.inputValue()
    assert.ok(inserted.startsWith('Review '))
    await input.press('Control+z')
    assert.equal(await input.inputValue(), 'Review ')
    await input.press('Control+y')
    assert.equal(await input.inputValue(), inserted)
    await input.press('Control+z')
  }
  await chat.close()
  console.log('PASS: secondary chat restores the draft and undoes cold and warm references.')
  const matrix = await browser.newPage()
  await matrix.goto('http://127.0.0.1:' + server.address().port)
  await matrix.getByRole('textbox', { name: 'Message', exact: true }).waitFor()
  await matrix.evaluate(() => {
    document.body.dataset.surface = 'sidebar'
    window.t3Replace({
      sidebarChat: true,
      threads: Array.from(window.t3State.threads, (candidate) => ({
        ...candidate,
        title: 'Long session — ' + candidate.title.repeat(12),
      })),
    })
  })
  await matrix.getByLabel('Back to Sessions').waitFor()
  for (const width of [300, 360, 400]) {
    await matrix.setViewportSize({ width, height: 760 })
    for (const theme of ['vscode-light', 'vscode-dark', 'vscode-high-contrast']) {
      await matrix.evaluate((themeName) => {
        document.body.className = themeName
        const dark = themeName !== 'vscode-light',
          contrast = themeName === 'vscode-high-contrast'
        const background = contrast ? '#000000' : dark ? '#1f1f1f' : '#ffffff'
        const foreground = contrast ? '#ffffff' : dark ? '#e4e4e7' : '#242424'
        const border = contrast ? '#6fc3df' : dark ? '#424242' : '#cccccc'
        const tokens = {
          'editor-background': background,
          'editor-foreground': foreground,
          'sideBar-background': background,
          'editorWidget-background': background,
          foreground,
          descriptionForeground: dark ? '#c0c5cc' : '#505b6c',
          'panel-border': border,
          'widget-border': border,
          'input-border': border,
          focusBorder: contrast ? '#f38518' : '#007acc',
          'textLink-foreground': dark ? '#75beff' : '#005fb8',
          'textCodeBlock-background': dark ? '#242424' : '#f8f8f8',
        }
        for (const [key, value] of Object.entries(tokens))
          document.documentElement.style.setProperty('--vscode-' + key, value)
      }, theme)
      await matrix
        .getByRole('textbox', { name: 'Message', exact: true })
        .fill('Review these files\nKeep this change\nWhat happens next?')
      await matrix.waitForFunction(
        () =>
          !!document.querySelector(
            ".sidebar-conversation .permission-current,.sidebar-conversation select[aria-label='Permission mode']",
          ),
      )
      await matrix.screenshot({ path: evidence + '/sidebar-' + width + '-' + theme + '.png' })
      const overflow = await matrix.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      )
      assert.ok(overflow <= 0, theme + ' at ' + width + 'px overflowed by ' + overflow)
      for (const label of ['Back to Sessions', 'Open in editor', 'Choose model', 'Send message']) {
        const button = matrix.locator('.sidebar-conversation').getByLabel(label, { exact: true })
        assert.ok(await button.isVisible(), label + ' must remain visible')
        await button.focus()
        assert.ok(
          await button.evaluate((el) => el === document.activeElement),
          label + ' must be focusable',
        )
      }
      assert.ok(
        await matrix
          .locator(
            '.sidebar-conversation .permission-current:visible,.sidebar-conversation select[aria-label="Permission mode"]:visible',
          )
          .count(),
      )
    }
  }
  await matrix.close()
  console.log(
    'PASS: sidebar navigation, permissions and keyboard controls at three widths and three themes',
  )
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.goto(`http://127.0.0.1:${server.address().port}/native-host`)
  const nativeContent = page.frameLocator('iframe[title="Native host"]')
  await nativeContent.getByRole('textbox', { name: 'Message', exact: true }).waitFor()
  assert.equal(await nativeContent.locator('body').evaluate(() => window.parent === window), true)
  await page.goto(`http://127.0.0.1:${server.address().port}`)
  await page.getByRole('textbox', { name: 'Message', exact: true }).waitFor()
  await page.getByText('The core chat is ready.', { exact: false }).waitFor()
  assert.ok(await page.locator('.markdown strong').count())
  for (const [label, href] of [
    ['Windows docs', 'file:///D:/code/docs/development.md:156'],
    ['Installer', 'file:///D:/code/build.vsix'],
    ['Hidden', 'file:///C:/src/.config/a%20b.ts#L2C3'],
    ['the client', 'src/host/t3Client.ts'],
  ]) {
    await page.getByRole('link', { name: label, exact: true }).click()
    assert.deepEqual(
      await page.evaluate(
        () => window.t3Requests.findLast((request) => request.method === 'openLink')?.params,
      ),
      { href, threadId: 'thread-one' },
    )
  }
  for (const label of ['Unsafe', 'Command'])
    assert.equal(await page.getByText(label, { exact: true }).getAttribute('href'), null)
  await verifyMessageOptions(page)
  await page.getByRole('button', { name: 'Ran 1 command · 1 tool call' }).click()
  await page.getByRole('button', { name: 'pnpm run typecheck' }).click()
  await page.getByText('Typecheck passed', { exact: false }).waitFor()
  assert.equal(
    await page.locator('.command-input').evaluate((element) => {
      const style = getComputedStyle(element)
      return (
        element.clientHeight + 1 >=
        parseFloat(style.lineHeight) +
          parseFloat(style.paddingTop) +
          parseFloat(style.paddingBottom)
      )
    }),
    true,
    'A command remains at least one full line tall beside long output',
  )
  assert.equal(
    await page
      .locator('.tool-output')
      .evaluate((element) => element.scrollHeight > element.clientHeight),
    true,
  )
  await page.getByRole('button', { name: 'Edited src/host/t3Client.ts' }).click()
  await page.locator('.diff-add').first().waitFor()
  await page.screenshot({ path: `${evidence}/chat-wide.png` })
  await page.getByRole('button', { name: 'Choose model', exact: true }).click()
  await page.getByRole('textbox', { name: 'Search models' }).fill('kimi')
  await page.getByRole('button', { name: 'Kimi for Coding', exact: true }).click()
  await page
    .getByRole('button', { name: 'Choose model', exact: true })
    .filter({ hasText: 'Kimi for Coding' })
    .waitFor()
  assert.equal(await page.getByRole('combobox', { name: 'Interaction mode' }).count(), 0)
  await chooseEffort(page, 'low')
  assert.equal(await effortValue(page), 'low')
  await page.getByRole('textbox', { name: 'Message', exact: true }).fill('Browser fixture message')
  await page.getByRole('button', { name: 'Send message', exact: true }).click()
  await page.getByText('UI verification reply', { exact: true }).waitFor()
  await page.evaluate(() =>
    window.t3Replace({
      pending: {
        userInputs: [],
        approvals: [
          {
            requestId: 'approval',
            requestKind: 'command',
            createdAt: '2026-10-06T12:00:00Z',
            detail: 'pnpm run test',
            responseCapability: 'live',
          },
        ],
      },
    }),
  )
  await page.getByRole('button', { name: 'Approve', exact: true }).click()
  assert.ok(
    await page.evaluate(() =>
      window.t3Requests.some(
        (request) => request.method === 'respondToRequest' && request.params.decision === 'accept',
      ),
    ),
  )
  await page.evaluate(() =>
    window.t3Replace({
      pending: {
        approvals: [],
        userInputs: [
          {
            requestId: 'question',
            createdAt: '2026-10-06T12:00:00Z',
            responseCapability: 'live',
            dismissible: false,
            questions: [
              {
                id: 'layout',
                header: 'Layout',
                question: 'Which layout should we use?',
                multiSelect: false,
                options: [
                  { label: 'Compact', description: 'Fits the sidebar', value: 'compact' },
                  { label: 'Spacious', description: 'Fits an editor tab', value: 'spacious' },
                ],
              },
            ],
          },
        ],
      },
    }),
  )
  // Digits pick an option of a waiting question (T3 Code #50222), but only outside text fields, and never submit.
  const answered = () =>
    page.evaluate(
      () => window.t3Requests.filter((request) => request.method === 'respondToRequest').length,
    )
  const answersBefore = await answered()
  const composerBox = page.getByRole('textbox', { name: 'Message', exact: true })
  const composerBefore = await composerBox.inputValue()
  await composerBox.focus()
  await page.keyboard.press('End')
  await page.keyboard.type('2')
  assert.equal(
    await composerBox.inputValue(),
    `${composerBefore}2`,
    'a digit typed in the composer stays text',
  )
  assert.equal(await page.getByLabel('Spacious', { exact: false }).isChecked(), false)
  await page.keyboard.press('Backspace')
  assert.deepEqual(await page.locator('.question-option-key').allTextContents(), ['1', '2'])
  await page.locator('.question-card legend').click()
  await page.keyboard.press('2')
  assert.equal(await page.getByLabel('Spacious', { exact: false }).isChecked(), true)
  await page.locator('.question-card').screenshot({ path: `${evidence}/question-digit-keys.png` })
  await page.keyboard.press('3')
  assert.equal(
    await page.getByLabel('Spacious', { exact: false }).isChecked(),
    true,
    'a digit past the last option does nothing',
  )
  await page.getByRole('textbox', { name: 'Answer: Layout' }).focus()
  await page.keyboard.type('1')
  assert.equal(
    await page.getByRole('textbox', { name: 'Answer: Layout' }).inputValue(),
    '1',
    'a digit typed in the answer field stays text',
  )
  await page.getByRole('textbox', { name: 'Answer: Layout' }).fill('')
  assert.equal(await composerBox.inputValue(), composerBefore)
  assert.equal(await answered(), answersBefore, 'picking with a digit must not submit')
  await page.getByLabel('Compact', { exact: false }).check()
  await page.getByRole('button', { name: 'Submit answers' }).click()
  assert.ok(
    await page.evaluate(() =>
      window.t3Requests.some(
        (request) =>
          request.method === 'respondToRequest' && request.params.answers?.layout === 'compact',
      ),
    ),
  )
  await page.evaluate(() =>
    window.t3Replace({
      pending: {
        approvals: [],
        userInputs: [
          {
            requestId: 'multi',
            createdAt: '2026-10-06T12:00:00Z',
            responseCapability: 'message',
            dismissible: true,
            questions: [
              {
                id: 'checks',
                header: 'Checks',
                question: 'Which checks?',
                multiSelect: true,
                options: [
                  { label: 'Browser', description: 'Check the rendered app', value: 'browser' },
                ],
              },
            ],
          },
        ],
      },
    }),
  )
  await page.getByLabel('Browser', { exact: false }).check()
  await page.getByRole('textbox', { name: 'Answer: Checks' }).fill('real server')
  await page.getByRole('button', { name: 'Submit answers' }).click()
  // T3's pending-input rules: a typed answer replaces checked options, even on multi-select questions.
  assert.equal(
    await page.evaluate(
      () =>
        window.t3Requests.findLast((request) => request.method === 'respondToRequest').params
          .answers.checks,
    ),
    'real server',
  )
  await page.setViewportSize({ width: 360, height: 820 })
  await page.evaluate(() => {
    document.body.dataset.surface = 'sidebar'
    window.t3Replace({})
  })
  await page.getByRole('button', { name: 'Server integration checks', exact: true }).click()
  await page.evaluate(() => {
    document.body.dataset.surface = 'panel'
    window.t3Replace({})
  })
  await page
    .locator('.chat-heading strong')
    .filter({ hasText: 'Server integration checks' })
    .waitFor()
  assert.equal(await page.locator('.projects-sidebar').count(), 0)
  await page.evaluate(() =>
    window.t3Replace({
      transcript: [window.t3Fixtures.user, window.t3Fixtures.assistant],
      pending: { approvals: [], userInputs: [] },
    }),
  )
  await page.getByText('The core chat is ready.', { exact: false }).waitFor()
  // T3 0.1.7 records the model/effort in force when a message was sent, if it had just changed.
  assert.equal(
    await page.locator('.model-switch-row').count(),
    0,
    'A message without a recorded switch draws no row',
  )
  await page.evaluate(() => {
    const { user: fixtureUser, assistant: fixtureAssistant } = window.t3Fixtures
    const switched = {
      ...fixtureUser,
      key: 'switch-user',
      item: {
        ...fixtureUser.item,
        id: 'switch-user',
        modelSwitch: {
          from: {
            instanceId: 'codex',
            model: 'gpt-6-astra',
            options: [{ id: 'reasoningEffort', value: 'low' }],
          },
          to: {
            instanceId: 'kimi-acp',
            model: 'kimi-for-coding',
            options: [{ id: 'reasoningEffort', value: 'max' }],
          },
        },
      },
    }
    window.t3Replace({ transcript: [switched, fixtureAssistant] })
  })
  await page.locator('.model-switch-row').waitFor()
  assert.equal(
    await page.locator('.model-switch-from').textContent(),
    'GPT-6 Astra (low)',
    'The switch names the catalog model it moved from, with its effort',
  )
  assert.equal(
    await page.locator('.model-switch-to').textContent(),
    'Kimi for Coding (max)',
    'and the model it moved to',
  )
  assert.equal(
    await page.locator('.model-switch-what').textContent(),
    'Model',
    'A model change is labelled as one',
  )
  // A slug the catalog no longer advertises still renders, rather than the change disappearing.
  await page.evaluate(() => {
    const { user: fixtureUser, assistant: fixtureAssistant } = window.t3Fixtures
    const retired = {
      ...fixtureUser,
      key: 'retired-user',
      item: {
        ...fixtureUser.item,
        id: 'retired-user',
        modelSwitch: {
          from: { instanceId: 'codex', model: 'retired-slug' },
          to: { instanceId: 'codex', model: 'gpt-6-astra' },
        },
      },
    }
    window.t3Replace({ transcript: [retired, fixtureAssistant] })
  })
  await page.locator('.model-switch-row').waitFor()
  assert.equal(
    await page.locator('.model-switch-from').textContent(),
    'retired-slug',
    'An unadvertised model falls back to its slug',
  )
  await page.evaluate(() =>
    window.t3Replace({ transcript: [window.t3Fixtures.user, window.t3Fixtures.assistant] }),
  )
  await page.waitForFunction(() => !document.querySelector('.model-switch-row'))
  // T3 0.1.9 shows details for background work: what still holds a Waiting conversation.
  await page.evaluate(() =>
    window.t3Replace({
      threads: Array.from(window.t3State.threads, (thread) =>
        thread.id === window.t3State.activeThreadId
          ? {
              ...thread,
              backgroundWork: {
                subagents: 0,
                monitors: 1,
                tasks: 0,
                commands: 2,
                holdsCompletion: true,
                startedAt: null,
                items: [
                  { kind: 'command', label: 'pnpm run dev', awaited: true },
                  { kind: 'command', label: 'tail -f log' },
                  { kind: 'monitor', label: 'watch tests' },
                ],
              },
            }
          : thread,
      ),
    }),
  )
  const backgroundSummary = page.locator('.background-section .activity-summary')
  await backgroundSummary.waitFor()
  assert.match(
    await backgroundSummary.textContent(),
    /1 monitor, 2 commands running/,
    'The summary names commands, not just subagents',
  )
  assert.equal(await page.locator('.background-list li').count(), 0, 'The roster starts collapsed')
  await backgroundSummary.click()
  assert.deepEqual(await page.locator('.background-list li > span').allTextContents(), [
    'pnpm run dev',
    'tail -f log',
    'watch tests',
  ])
  assert.equal(
    await page.locator('.background-list li').first().locator('small').textContent(),
    'Awaited',
    'Work the agent waits on is marked',
  )
  await page.evaluate(() =>
    window.t3Replace({
      threads: window.t3State.threads.map(
        ({ backgroundWork: _backgroundWork, ...thread }) => thread,
      ),
    }),
  )
  await page.waitForFunction(() => !document.querySelector('.background-section'))
  // T3 0.1.9 announces a turn's progress, so a screen reader can follow without leaving the composer.
  const announcer = page.locator('.turn-announcer')
  await announcer.waitFor({ state: 'attached' })
  assert.equal(
    await announcer.getAttribute('aria-live'),
    'polite',
    'Announcements must not interrupt',
  )
  // The visually-hidden pattern: still rendered (so it is announced), but occupying no layout.
  assert.equal(
    await announcer.evaluate((element) => {
      const box = element.getBoundingClientRect()
      const style = getComputedStyle(element)
      return (
        box.width <= 1 && box.height <= 1 && style.clipPath !== 'none' && style.display !== 'none'
      )
    }),
    true,
    'The live region is clipped away visually but still readable by assistive technology',
  )
  await page.evaluate(() =>
    window.t3Replace({
      pending: {
        approvals: [
          { id: 'a', kind: 'command', title: 'Run tests', createdAt: new Date().toISOString() },
        ],
        userInputs: [],
        secrets: [],
      },
    }),
  )
  await page.waitForFunction(
    () => document.querySelector('.turn-announcer')?.textContent === 'Approval needed',
  )
  await page.evaluate(() =>
    window.t3Replace({ pending: { approvals: [], userInputs: [], secrets: [] } }),
  )
  // A detached frame posts with a null `source`, which must not bypass the sender checks: a child
  // graphic could otherwise forge host state (fake approvals, attacker text in the composer).
  const titleBefore = await page.locator('.chat-heading strong').first().textContent()
  await page.evaluate(() => {
    // A detached frame's message arrives with source null; dispatching one directly exercises that
    // path without an inline script, which this page's CSP rightly refuses.
    const forged = {
      ...window.t3State,
      activeThreadId: 'forged',
      threads: [],
      projects: [],
      transcript: [],
      revision: window.t3State.revision + 1000,
    }
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { event: 'stateChanged', data: forged },
        source: null,
        origin: 'https://evil.example',
      }),
    )
  })
  await page.waitForTimeout(300)
  assert.equal(
    await page.locator('.chat-heading strong').first().textContent(),
    titleBefore,
    'a forged stateChanged with a null source must be ignored',
  )

  // T3 0.1.8 predicts a next prompt once a run finishes.
  await page.evaluate(() =>
    window.t3Replace({
      promptSuggestion: { runId: 'run-1', text: 'Add a regression test for the fix.' },
    }),
  )
  const suggestion = page.locator('.prompt-suggestion-apply')
  await suggestion.waitFor()
  const message = page.getByRole('textbox', { name: 'Message', exact: true })
  await message.fill('my own draft')
  await page.waitForFunction(() => !document.querySelector('.prompt-suggestion'), null, {
    timeout: 5000,
  })
  await message.fill('')
  await suggestion.waitFor()
  await suggestion.click()
  assert.equal(
    await message.inputValue(),
    'Add a regression test for the fix.',
    'Applying the suggestion fills the composer',
  )
  // Protected behaviour: the insertion must join the textarea's own undo history.
  await message.press('Control+z')
  assert.equal(await message.inputValue(), '', 'Applying a suggestion is one native undo step')
  await page.evaluate(() => window.t3Replace({ promptSuggestion: undefined }))
  await page.waitForFunction(() => !document.querySelector('.prompt-suggestion'))
  await message.fill('')
  // T3 0.1.8: images a tool returned in its own output lead its details, ahead of the inputs.
  await page.evaluate(() => window.t3Replace({ transcript: [window.t3Fixtures.toolImages] }))
  // The row may sit inside a collapsed work group; expand it only if it is not already reachable.
  const screenshotRow = page.getByRole('button', { name: /screenshot/i })
  if (!(await screenshotRow.count())) await page.locator('.work-group-toggle').first().click()
  await screenshotRow.first().waitFor()
  await screenshotRow.first().click()
  // A mid-run image is a chip that opens the overlay, not a full-width preview.
  await page.locator('.tool-output-images .inline-attachment[data-image-src]').first().waitFor()
  assert.equal(
    await page.locator('.tool-output-images .inline-attachment').count(),
    1,
    'The image block renders; the text block is not an image',
  )
  assert.equal(
    await page.locator('.tool-output-images img').count(),
    0,
    'Mid-run images do not take a full-width preview',
  )
  // Right-click offers the image's own actions; with no file behind it there is no path to copy.
  await page.locator('.tool-output-images .inline-attachment').first().click({ button: 'right' })
  assert.deepEqual(
    await page.getByRole('menu', { name: 'Image' }).getByRole('menuitem').allTextContents(),
    ['Copy image', 'Save image as…', 'Open in editor'],
  )
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !document.querySelector('.image-context-menu'))
  // Saving sends PNG bytes, and a reply that is not a state must not unmount the conversation.
  await page.locator('.tool-output-images .inline-attachment').first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Save image as…' }).click()
  await page.waitForFunction(() => !document.querySelector('.image-context-menu'))
  assert.equal(
    await page.evaluate(() =>
      window.t3Requests.some(
        (request) =>
          request.method === 'saveImage' &&
          typeof request.params.data === 'string' &&
          atob(request.params.data.slice(0, 8)).startsWith('\x89PNG'),
      ),
    ),
    true,
    'Save sends PNG bytes',
  )
  assert.equal(
    await page.locator('.tool-output-images .inline-attachment').count(),
    1,
    'The conversation stays rendered after a non-state reply',
  )
  assert.equal(
    await page.evaluate(() =>
      window.t3Requests.some(
        (request) =>
          request.method === 'chatAsset' &&
          request.params.reference.kind === 'tool-output-image' &&
          request.params.reference.index === 0,
      ),
    ),
    true,
    'The image is requested by its position in the output',
  )
  assert.equal(
    await page.evaluate(() => {
      const images = document.querySelector('.tool-output-images')
      const field = document.querySelector('.command-input')
      return (
        !!images &&
        !!field &&
        (images.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
      )
    }),
    true,
    'Output images come before the tool inputs',
  )
  // An open row that starts needing its full detail (a body trimmed once it settled) loads it without being reopened.
  await page.evaluate(() =>
    window.t3Replace({
      transcript: Array.from(window.t3State.transcript, (candidate) => ({
        ...candidate,
        needsDetail: true,
        item: { ...candidate.item, updatedAt: '2026-10-06T12:00:05.000Z' },
      })),
    }),
  )
  await page.waitForFunction(() =>
    window.t3Requests.some(
      (request) =>
        request.method === 'loadItemDetail' &&
        request.params.itemId === window.t3Fixtures.toolImages.item.id,
    ),
  )
  // Full detail arrives, then a later snapshot trims the same revision again: it loads again.
  await page.evaluate(() =>
    window.t3Replace({
      transcript: Array.from(window.t3State.transcript, (candidate) => ({
        ...candidate,
        needsDetail: false,
      })),
    }),
  )
  await page.waitForFunction(
    () => !document.querySelector('.work-entry')?.textContent?.includes('Loading details'),
  )
  await page.evaluate(() =>
    window.t3Replace({
      transcript: Array.from(window.t3State.transcript, (candidate) => ({
        ...candidate,
        needsDetail: true,
      })),
    }),
  )
  await page.waitForFunction(
    () =>
      window.t3Requests.filter(
        (request) =>
          request.method === 'loadItemDetail' &&
          request.params.itemId === window.t3Fixtures.toolImages.item.id,
      ).length === 2,
  )
  await page.evaluate(() =>
    window.t3Replace({ transcript: [window.t3Fixtures.user, window.t3Fixtures.assistant] }),
  )
  await page.getByPlaceholder('Ask anything, or describe a task…').waitFor()
  await page.waitForFunction(() => {
    let node = document.querySelector('.assistant-message')
    if (!node) return false
    for (; node; node = node.parentElement) if (getComputedStyle(node).opacity === '0') return false
    return true
  })
  await page.evaluate(() => {
    document.body.dataset.surface = 'sidebar'
    window.t3Replace({})
  })
  await page.waitForFunction(() => !document.querySelector('.chat-header'))
  await page.evaluate(() => window.postMessage({ event: 'showNavigation' }, '*'))
  await page.getByRole('textbox', { name: 'Search threads' }).waitFor()
  assert.equal(await page.locator('.account-usage').evaluate((element) => element.open), false)
  assert.equal(await page.getByRole('button', { name: 'Chat', exact: true }).count(), 0)
  await page.evaluate(() =>
    window.t3Replace({
      environments: {
        local: { label: 'Local workstation', host: 'localhost' },
        indicator: 'ok',
        rows: ['both', 'conversations'].map((environmentId) => ({
          environmentId,
          label: environmentId === 'both' ? 'Build machine' : 'Conversation machine',
          host: `${environmentId}.example`,
          status: 'connected',
          expiresAt: null,
          ignored: false,
        })),
      },
      peerLinks: {
        environmentId: 'fixture',
        loaded: true,
        machines: [
          {
            environmentId: 'both',
            label: 'Build machine',
            urls: ['https://both.example'],
            paired: true,
            linked: true,
          },
        ],
        links: [
          {
            environmentId: 'both',
            label: 'Build machine',
            status: 'reachable',
            access: 'read-only',
            paired: true,
          },
          {
            environmentId: 'vps',
            label: 'Agent VPS',
            status: 'reachable',
            access: 'approval-required',
            paired: false,
          },
        ],
      },
    }),
  )
  await page.locator('.environments summary').click()
  assert.equal(await page.locator('.environments .env-row').count(), 4)
  assert.equal(
    await page
      .locator('.environments .env-chip:not(.env-chip-missing)')
      .filter({ hasText: /^Conversations$/ })
      .count(),
    3,
  )
  assert.deepEqual(
    await page
      .locator('.environments .env-chip:not(.env-chip-missing)')
      .filter({ hasText: /^Agents/ })
      .allTextContents(),
    ['Agents (Read only)', 'Agents (Supervised)'],
  )
  // A missing capability is a solid red tag that enables it; the local machine never offers agents.
  assert.deepEqual(
    await page
      .locator('.environments .env-row')
      .evaluateAll((rows) =>
        rows.map((candidateRow) => [
          candidateRow.querySelector('.env-name span')?.textContent,
          [...candidateRow.querySelectorAll('.env-chip-missing')].map((tag) => tag.textContent),
        ]),
      ),
    [
      ['Local workstation', []],
      ['Build machine', []],
      ['Conversation machine', ['Agents']],
      ['Agent VPS', ['Conversations']],
    ],
  )
  assert.equal(
    await page
      .locator('.environments .env-chip-missing')
      .first()
      .evaluate((tag) => getComputedStyle(tag).backgroundColor),
    'rgb(198, 40, 40)',
  )
  assert.equal(
    await page.locator('.environments .env-meta:not(.machine-capabilities)').count(),
    0,
    'machine addresses are not shown',
  )
  // The explanation lives in the title's info icon once machines are listed.
  assert.match(
    await page.locator('.environments .env-info').getAttribute('title'),
    /Conversations: .*Agents: /,
  )
  assert.equal(
    await page
      .locator('.environments-body > .env-hint')
      .filter({ hasText: /^Conversations:/ })
      .count(),
    0,
  )
  // Health is a solid light on each machine's icon; a healthy machine shows no "Connected" text.
  assert.equal(
    await page
      .locator('.environments .env-row')
      .filter({ hasText: /Connected|Reachable/ })
      .count(),
    0,
  )
  assert.equal(
    await page.locator('.environments .env-row .env-icon > .env-dot').count(),
    await page.locator('.environments .env-row').count(),
  )
  assert.equal(
    await page
      .locator('.environments .env-row')
      .first()
      .locator('.env-icon > .env-dot')
      .evaluate((dot) => getComputedStyle(dot).backgroundColor),
    'rgb(0, 200, 83)',
  )
  assert.equal(
    await page
      .locator('.environments .env-row')
      .first()
      .locator('.env-icon')
      .getAttribute('aria-label'),
    'This computer: Connected',
  )
  await page.locator('.environments').screenshot({ path: `${evidence}/machines-status-light.png` })
  // Rename shows only for a connected server that takes names (T3 0.1.15); the local machine names no environment.
  assert.equal(
    await page
      .locator('.environments')
      .getByRole('button', { name: /^Rename / })
      .count(),
    0,
  )
  await page.evaluate(() =>
    window.t3Replace({
      environments: {
        ...window.t3State.environments,
        local: { ...window.t3State.environments.local, canRename: true },
        rows: Array.from(window.t3State.environments.rows, (candidate) =>
          candidate.environmentId === 'both' ? { ...candidate, canRename: true } : candidate,
        ),
      },
    }),
  )
  await page.getByRole('button', { name: 'Rename Build machine' }).click()
  await page.waitForFunction(() =>
    window.t3Requests.some(
      (request) =>
        request.method === 'environmentAction' &&
        request.params.action === 'rename' &&
        request.params.environmentId === 'both',
    ),
  )
  await page.getByRole('button', { name: 'Rename Local workstation' }).click()
  await page.waitForFunction(() =>
    window.t3Requests.some(
      (request) =>
        request.method === 'environmentAction' &&
        request.params.action === 'rename' &&
        request.params.environmentId === undefined,
    ),
  )
  assert.equal(await page.getByRole('button', { name: 'Rename Conversation machine' }).count(), 0)
  await page.locator('.environments').screenshot({ path: `${evidence}/machines-rename.png` })
  // Actions are always visible on the machine's name line, in solid color, and never cover the name.
  const buildRow = page.locator('.environments .env-row').filter({ hasText: 'Build machine' })
  await page.mouse.move(0, 0)
  assert.equal(
    await buildRow.getByRole('button', { name: 'Reconnect Build machine' }).isVisible(),
    true,
  )
  const [nameBox, actionsBox] = [
    await buildRow.locator('.env-name span').first().boundingBox(),
    await buildRow.locator('.env-actions').boundingBox(),
  ]
  assert.ok(
    actionsBox.x >= nameBox.x + nameBox.width - 1 &&
      Math.abs(actionsBox.y + actionsBox.height / 2 - (nameBox.y + nameBox.height / 2)) < 8,
    `actions sit beside the name: ${JSON.stringify([nameBox, actionsBox])}`,
  )
  // One remove per machine asks which capability to remove and describes each.
  const both = page.locator('.environments .env-row').filter({ hasText: 'Build machine' })
  await both.hover()
  await both.getByRole('button', { name: 'Remove Build machine…' }).click()
  const removeMenu = page.getByRole('menu', { name: 'Remove Build machine' })
  assert.deepEqual(
    await removeMenu
      .getByRole('menuitem')
      .evaluateAll((items) => items.map((item) => item.querySelector('strong')?.textContent)),
    ['Remove from VS Code', 'Remove agent access'],
  )
  assert.match(
    await removeMenu.getByRole('menuitem', { name: /Remove agent access/ }).getAttribute('title'),
    /can no longer launch or drive threads/,
  )
  assert.match(
    await removeMenu.getByRole('menuitem', { name: /Remove from VS Code/ }).getAttribute('title'),
    /Nothing is deleted on that machine/,
  )
  await page.screenshot({ path: `${evidence}/machines-remove-menu.png` })
  await removeMenu.getByRole('menuitem', { name: /Remove agent access/ }).click()
  await removeMenu.getByRole('menuitem', { name: 'Remove agent access', exact: true }).click()
  await page.waitForFunction(() =>
    window.t3Requests.some(
      (request) => request.method === 'unlinkPeer' && request.params.environmentId === 'both',
    ),
  )
  const vps = page.locator('.environments .env-row').filter({ hasText: 'Agent VPS' })
  await vps.hover()
  await vps.getByRole('button', { name: 'Remove Agent VPS…' }).click()
  assert.deepEqual(
    await page
      .getByRole('menu', { name: 'Remove Agent VPS' })
      .getByRole('menuitem')
      .evaluateAll((items) => items.map((item) => item.querySelector('strong')?.textContent)),
    ['Remove agent access'],
  )
  await page.keyboard.press('Escape')
  assert.equal(
    await page.evaluate(() => document.activeElement?.getAttribute('aria-label')),
    'Remove Agent VPS…',
    'Escape returns focus to the remove button',
  )
  // Present repositories have no project action; a connected machine missing it gets a green triangle.
  await page.evaluate(() =>
    window.t3Replace({
      projectMachines: {
        title: 't3-sidebar',
        present: ['both'],
        targets: [
          {
            environmentId: 'conversations',
            label: 'Conversation machine',
            available: true,
            defaultDestination: '~/code/t3-sidebar',
          },
        ],
        clones: [],
        cloneSource: {
          title: 't3-sidebar',
          sshUrl: 'git@github.com:busFred/t3-sidebar.git',
          httpsUrl: 'https://github.com/busFred/t3-sidebar.git',
          protocol: 'ssh',
        },
      },
    }),
  )
  await page.locator('.environments .env-project-missing').waitFor()
  assert.deepEqual(
    await page
      .locator('.environments .env-row')
      .evaluateAll((rows) =>
        rows.map((candidateRow) => [
          candidateRow.querySelector('.env-name span')?.textContent,
          (
            candidateRow.querySelector('.env-project') ??
            candidateRow.querySelector('.env-project-add')
          )?.getAttribute('aria-label') ?? null,
        ]),
      ),
    [
      ['Local workstation', null],
      ['Build machine', null],
      ['Conversation machine', 'Add t3-sidebar to Conversation machine…'],
      ['Agent VPS', null],
    ],
  )
  assert.equal(
    await page.locator('.environments .env-project').count(),
    0,
    'Present repositories do not show a replacement project icon',
  )
  const missingProjectRow = page
    .locator('.environments .env-row')
    .filter({ hasText: 'Conversation machine' })
  assert.match(
    await missingProjectRow.locator('.env-project-missing title').textContent(),
    /t3-sidebar is not on Conversation machine.*Add t3-sidebar to Conversation machine button/,
  )
  assert.equal(
    await missingProjectRow
      .locator('.env-project-missing')
      .evaluate((icon) => getComputedStyle(icon).color),
    'rgb(0, 130, 54)',
  )
  assert.equal(
    await page.locator('.environments summary .env-project-missing').count(),
    0,
    'Missing repositories never change the collapsed-title icon',
  )
  assert.equal(
    await page
      .locator('.environments summary .env-dot')
      .evaluate((dot) => getComputedStyle(dot).backgroundColor),
    'rgb(0, 200, 83)',
  )
  // Connection problems take priority over repository availability.
  await page.evaluate(() =>
    window.t3Replace({
      environments: {
        ...window.t3State.environments,
        rows: Array.from(window.t3State.environments.rows, (candidate) =>
          candidate.environmentId === 'conversations'
            ? { ...candidate, status: 'reconnecting' }
            : candidate,
        ),
      },
    }),
  )
  await missingProjectRow.locator('.env-icon > .env-dot.warn').waitFor()
  assert.equal(await missingProjectRow.locator('.env-project-missing').count(), 0)
  await page.evaluate(() =>
    window.t3Replace({
      environments: {
        ...window.t3State.environments,
        rows: Array.from(window.t3State.environments.rows, (candidate) =>
          candidate.environmentId === 'conversations'
            ? { ...candidate, status: 'connected' }
            : candidate,
        ),
      },
    }),
  )
  await page.getByRole('button', { name: 'Add t3-sidebar to Conversation machine…' }).click()
  await page.getByRole('button', { name: 'Clone to Conversation machine' }).click()
  await page.waitForFunction(() =>
    window.t3Requests.some(
      (request) =>
        request.method === 'cloneToMachine' &&
        request.params.environmentId === 'conversations' &&
        request.params.destinationPath === '~/code/t3-sidebar',
    ),
  )
  await page.screenshot({ path: `${evidence}/machines-project.png` })
  await page.evaluate(() =>
    window.t3Replace({
      projectMachines: {
        title: 't3-sidebar',
        present: ['both'],
        targets: [],
        clones: [
          {
            environmentId: 'conversations',
            label: 'Conversation machine',
            projectId: 'p',
            name: 't3-sidebar',
            phase: 'running',
            stage: 'Receiving objects',
            percent: 42,
            detail: null,
            error: null,
          },
        ],
      },
    }),
  )
  await page
    .locator('.env-project-clone', { hasText: 'Adding t3-sidebar · Receiving objects 42%' })
    .waitFor()
  await page
    .getByRole('button', { name: 'Cancel adding t3-sidebar to Conversation machine' })
    .click()
  await page.waitForFunction(() =>
    window.t3Requests.some(
      (request) =>
        request.method === 'machineCloneAction' &&
        request.params.environmentId === 'conversations' &&
        request.params.action === 'cancel',
    ),
  )
  await page.evaluate(() =>
    window.t3Replace({
      projectMachines: {
        title: 't3-sidebar',
        present: [],
        targets: [],
        clones: [
          {
            environmentId: 'conversations',
            label: 'Conversation machine',
            projectId: 'p',
            name: 't3-sidebar',
            phase: 'failed',
            stage: 'Receiving objects',
            percent: null,
            detail: null,
            error: 'Permission denied (publickey).',
          },
        ],
      },
    }),
  )
  await page
    .getByRole('alert')
    .filter({ hasText: 'Adding t3-sidebar failed: Permission denied (publickey).' })
    .waitFor()
  const failedCloneIcon = page.getByRole('img', {
    name: 'Could not add t3-sidebar to Conversation machine',
    exact: true,
  })
  await failedCloneIcon.waitFor()
  assert.equal(
    await failedCloneIcon.locator('.animate-spin').count(),
    0,
    'Failed clones must not look as though they are still running',
  )
  assert.ok(
    (
      await page
        .locator('.env-name')
        .filter({ hasText: 'Conversation machine' })
        .getAttribute('title')
    )?.includes('Conversation machine'),
    'The full machine name remains available in its tooltip',
  )
  for (const action of ['retry', 'remove']) {
    await page
      .getByRole('button', {
        name: `${action[0].toUpperCase()}${action.slice(1)} adding t3-sidebar to Conversation machine`,
      })
      .click()
    await page.waitForFunction(
      (operation) =>
        window.t3Requests.some(
          (request) =>
            request.method === 'machineCloneAction' && request.params.action === operation,
        ),
      action,
    )
  }
  await page.evaluate(() => window.t3Replace({ projectMachines: undefined }))
  // Projects with the same name on several machines name their machine in project pickers.
  const savedProjects = await page.evaluate(() => window.t3State.projects)
  const savedThreads = await page.evaluate(() => window.t3State.threads)
  await page.evaluate(() =>
    window.t3Replace({
      projects: [
        { id: 'project-one', title: 't3-sidebar', workspaceRoot: '/tmp/t3-sidebar' },
        {
          id: 'remote-one',
          title: 't3-sidebar',
          workspaceRoot: '/home/me/t3-sidebar',
          environmentId: 'gpu',
          environmentLabel: 'GPU box',
        },
      ],
      worktrees: {
        loading: false,
        settings: [],
        preparations: [],
        branches: [],
        items: [
          {
            id: 'local-main',
            projectId: 'project-one',
            path: '/tmp/t3-sidebar',
            branch: 'main',
            root: true,
            missing: false,
            active: false,
            threadIds: [],
          },
        ],
      },
      threads: [
        ...window.t3State.threads,
        {
          ...window.t3State.threads[0],
          id: 'remote-checkout-session',
          title: 'GPU checkout session',
          projectId: 'remote-one',
          worktreePath: '/home/me/feature',
        },
      ],
      machineCheckouts: {
        gpu: {
          loading: false,
          branches: [],
          items: [
            {
              id: 'remote-main',
              projectId: 'remote-one',
              path: '/home/me/t3-sidebar',
              branch: 'main',
              root: true,
              missing: false,
              active: false,
              threadIds: [],
            },
            {
              id: 'remote-feature',
              projectId: 'remote-one',
              path: '/home/me/feature',
              branch: 'feature/gpu',
              root: false,
              missing: false,
              active: false,
              threadIds: [],
            },
          ],
        },
      },
    }),
  )
  await page.getByRole('tab', { name: 'Tasks' }).click()
  const taskMachines = page.locator('#tasks-manager details.worktree-repository')
  await taskMachines.nth(1).locator('summary strong').waitFor()
  assert.deepEqual(await taskMachines.locator('summary strong').allTextContents(), [
    'Local workstation',
    'GPU box',
  ])
  await page
    .getByText('Scheduled tasks are not available for this machine in VS Code.', { exact: true })
    .waitFor()
  assert.equal(await page.getByLabel('Task project', { exact: true }).count(), 0)
  await page.getByRole('button', { name: 'New task on Local workstation', exact: true }).waitFor()
  assert.equal(
    await taskMachines.nth(1).getByRole('button').count(),
    0,
    'remote tasks have no local controls',
  )
  await taskMachines.nth(0).locator('summary').click()
  assert.equal(await taskMachines.nth(0).getAttribute('open'), null)
  await page.getByRole('tab', { name: 'Sessions' }).click()
  await page.getByRole('tab', { name: 'Tasks' }).click()
  assert.equal(
    await taskMachines.nth(0).getAttribute('open'),
    null,
    'task machine fold survives navigation',
  )
  await taskMachines.nth(0).locator('summary').click()
  await page.screenshot({ path: `${evidence}/tasks-machines.png` })
  await page.getByRole('tab', { name: 'Worktrees' }).click()
  const worktreeMachines = page.locator('#worktrees-manager [data-machine-id]')
  await worktreeMachines.nth(1).locator(':scope > details > summary strong').waitFor()
  assert.deepEqual(
    await worktreeMachines.locator(':scope > details > summary strong').allTextContents(),
    ['Local workstation', 'GPU box'],
  )
  assert.equal(await worktreeMachines.nth(1).locator('.worktree-checkout').count(), 2)
  await worktreeMachines.nth(1).locator('.worktree-checkout').nth(1).locator('summary').click()
  await worktreeMachines
    .nth(1)
    .getByRole('button', { name: 'GPU checkout session', exact: true })
    .waitFor()
  assert.equal(
    await worktreeMachines
      .nth(1)
      .locator('.worktree-checkout')
      .nth(1)
      .locator(':scope > summary .shelf-count')
      .textContent(),
    '1',
  )
  assert.equal(
    await worktreeMachines
      .nth(1)
      .getByRole('button', { name: /^Manage/ })
      .count(),
    0,
  )
  assert.equal(
    await worktreeMachines
      .nth(1)
      .getByRole('button', { name: /^Worktree settings/ })
      .count(),
    0,
  )
  await page.screenshot({ path: `${evidence}/worktrees-machines.png` })
  // A paired machine's checkouts offer no Chat or Manage: both would act on this computer's draft.
  const gpuGroup = worktreeMachines
    .locator(':scope > details')
    .filter({ has: page.locator('summary strong', { hasText: 'GPU box' }) })
  assert.equal(await gpuGroup.getByRole('button', { name: 'Chat', exact: true }).count(), 0)
  assert.equal(await gpuGroup.getByRole('button', { name: /^Manage / }).count(), 0)
  await page.getByRole('button', { name: 'Visible machines', exact: true }).click()
  const machineDialog = page.getByRole('dialog', { name: 'Visible machines' })
  await machineDialog.getByLabel('GPU box').uncheck()
  assert.equal(await worktreeMachines.count(), 1)
  await machineDialog.getByLabel('GPU box').check()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'New worktree chat', exact: true }).click()
  assert.deepEqual(
    await page.getByLabel('New worktree project').locator('option').allTextContents(),
    ['Local workstation', 'GPU box'],
  )
  await page.keyboard.press('Escape')
  await page.evaluate(() =>
    window.t3Replace({
      projects: [
        ...window.t3State.projects,
        { id: 'project-two', title: 'notes', workspaceRoot: '/tmp/notes' },
      ],
    }),
  )
  await worktreeMachines
    .nth(0)
    .locator(':scope > details > details > summary strong')
    .nth(1)
    .waitFor()
  assert.deepEqual(
    await worktreeMachines
      .nth(0)
      .locator(':scope > details > details > summary strong')
      .allTextContents(),
    ['t3-sidebar', 'notes'],
  )
  await page.screenshot({ path: `${evidence}/worktrees-machines-multiroot.png` })
  await page.getByRole('tab', { name: 'Sessions' }).click()
  await page.evaluate(
    ({ projects, threads }) =>
      window.t3Replace({ projects, threads, worktrees: undefined, machineCheckouts: undefined }),
    { projects: savedProjects, threads: savedThreads },
  )
  const localMachine = page
    .locator('.environments .env-row')
    .filter({ hasText: 'Local workstation' })
  assert.equal(await localMachine.getByRole('button', { name: /agent access/ }).count(), 0)
  await page.screenshot({ path: `${evidence}/machines-merged.png` })
  await page
    .getByRole('button', { name: 'Enable agent access to Conversation machine', exact: true })
    .click()
  assert.equal(await page.getByLabel('Pairing code', { exact: true }).count(), 0)
  await page.getByRole('button', { name: 'Let agents use this', exact: true }).click()
  await page.waitForFunction(() =>
    window.t3Requests.some(
      (request) =>
        request.method === 'linkPeer' &&
        request.params.environmentId === 'conversations' &&
        !request.params.pairingCode,
    ),
  )
  await page.getByRole('button', { name: 'Add machine…', exact: true }).click()
  await page.getByLabel('Machine address', { exact: true }).fill('https://new.example')
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  assert.equal(await page.getByLabel('Conversations in VS Code', { exact: true }).isChecked(), true)
  assert.equal(await page.getByLabel('Let agents use it', { exact: true }).isChecked(), true)
  await page.screenshot({ path: `${evidence}/machines-add.png` })
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  // Section titles stay on screen however long the lists are; the Machines list height is adjustable.
  await page.evaluate(() =>
    window.t3Replace({
      environments: {
        local: { label: 'Local workstation', host: 'localhost' },
        indicator: 'ok',
        rows: Array.from({ length: 40 }, (_, index) => ({
          environmentId: `machine-${index}`,
          label: `Machine ${index}`,
          host: `machine-${index}.example`,
          status: 'connected',
          expiresAt: null,
          ignored: false,
        })),
      },
    }),
  )
  if (!(await page.locator('.account-usage').evaluate((element) => element.open)))
    await page.locator('.account-usage > summary').click()
  const titlesOnScreen = async () => {
    const viewport = page.viewportSize()
    for (const target of [
      page.locator('.account-usage > summary'),
      page.locator('.environments > summary'),
      page.getByRole('tab', { name: 'Sessions' }),
    ]) {
      const box = await target.boundingBox()
      assert.ok(
        box && box.y >= 0 && box.y + box.height <= viewport.height + 0.5 && box.height >= 18,
        `section title off screen at ${viewport.height}px: ${JSON.stringify(box)} ${await page.evaluate(() => JSON.stringify([...document.querySelectorAll('.sidebar-front, .sidebar-front > *')].map((element) => [element.className, Math.round(element.getBoundingClientRect().height), getComputedStyle(element).minHeight, getComputedStyle(element).display])))}`,
      )
    }
  }
  for (const height of [820, 420, 260]) {
    await page.setViewportSize({ width: 360, height })
    await page.locator('.environments .env-row').nth(5).hover()
    await page.mouse.wheel(0, 4000)
    await page.locator('.sidebar-front').evaluate((element) => element.scrollTo(0, 99999))
    await page.evaluate(() => document.scrollingElement.scrollTo(0, 99999))
    await page.mouse.move(180, height - 5)
    await page.mouse.wheel(0, 4000)
    await titlesOnScreen()
  }
  await page.setViewportSize({ width: 360, height: 820 })
  const separator = page.getByRole('separator', { name: 'Resize machines list' })
  const listHeight = () =>
    page.locator('.environments').evaluate((element) => element.getBoundingClientRect().height)
  const before = await listHeight()
  // A click without movement keeps the automatic (capped) height; arrow keys start from the visible height.
  await separator.click()
  assert.equal(await page.locator('.environments').getAttribute('data-sized'), null)
  assert.ok(
    Math.abs((await listHeight()) - before) <= 1,
    'clicking the separator does not resize the list',
  )
  await separator.press('ArrowDown')
  assert.ok(
    Math.abs((await listHeight()) - (before - 20)) <= 2,
    `ArrowDown shrinks bottom-docked list from the visible height: ${before} -> ${await listHeight()}`,
  )
  await separator.focus()
  await separator.press('Home')
  assert.equal(await page.locator('.environments').getAttribute('data-sized'), 'true')
  assert.ok(
    (await listHeight()) < before && (await listHeight()) <= 22 + 60 + 2,
    'Home shrinks the machines list to its minimum',
  )
  for (let index = 0; index < 5; index++) await separator.press('ArrowUp')
  assert.ok(
    Math.abs((await listHeight()) - (22 + 160)) <= 2,
    `ArrowUp grows bottom-docked list in 20 px steps: ${await listHeight()}`,
  )
  const box = await separator.boundingBox()
  await page.mouse.move(box.x + box.width / 2, box.y + 3)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2, box.y - 97, { steps: 4 })
  await page.mouse.up()
  assert.ok(
    Math.abs((await listHeight()) - (22 + 260)) <= 3,
    `dragging upward resizes the bottom-docked list: ${await listHeight()}`,
  )
  await titlesOnScreen()
  await page.screenshot({ path: `${evidence}/sections-pinned.png` })
  await separator.press('End')
  await titlesOnScreen()
  await separator.dblclick()
  assert.equal(await page.locator('.environments').getAttribute('data-sized'), null)
  // Per-account usage and machine rows stay compact.
  await separator.dblclick()
  await page.evaluate(() => {
    const checkedAt = Date.now()
    const at = (hours) => new Date(checkedAt + hours * 3_600_000).toISOString()
    const account = (email, values) => ({
      id: `${email}.json`,
      driver: 'claudeAgent',
      email,
      plan: 'Claude Subscription',
      usageLimits: {
        checkedAt: at(0),
        windows: [
          {
            id: 'five_hour',
            kind: 'session',
            label: 'Session',
            usedPercent: values[0],
            resetsAt: at(4),
          },
          {
            id: 'seven_day',
            kind: 'weekly',
            label: 'Weekly',
            usedPercent: values[1],
            resetsAt: at(100),
          },
          {
            id: 'seven_day_fable',
            kind: 'weekly',
            label: 'Fable',
            usedPercent: values[2],
            resetsAt: at(102),
          },
        ],
      },
    })
    window.t3Replace({
      usagePanelAccounts: 'perAccount',
      environments: {
        local: { label: 'Local workstation', host: 'localhost' },
        indicator: 'ok',
        rows: ['Build machine', 'GPU box'].map((label, index) => ({
          environmentId: `compact-${index}`,
          label,
          host: `compact-${index}.example`,
          status: 'connected',
          expiresAt: null,
          ignored: false,
        })),
      },
      usageLimitSources: [
        {
          id: 'hub',
          kind: 'cliproxy',
          label: 'CLI Proxy',
          checkedAt: at(0),
          accounts: [
            account('a@example.test', [3, 47, 2]),
            account('b@example.test', [0, 100, 0]),
            account('c@example.test', [100, 100, 4]),
          ],
        },
      ],
    })
  })
  const usageChoice = page.getByLabel('Usage provider')
  if (await usageChoice.count()) {
    const claude = await usageChoice
      .locator('option', { hasText: 'Claude' })
      .first()
      .getAttribute('value')
    if (claude) await usageChoice.selectOption(claude)
  }
  if (await page.getByLabel('Multiple accounts').count())
    await page.getByLabel('Multiple accounts').selectOption('perAccount')
  await page.screenshot({ path: `${evidence}/sidebar-compact.png` })
  const rowGap = await page
    .locator('.account-limit-account')
    .evaluateAll((rows) =>
      rows.length > 1
        ? rows[1].getBoundingClientRect().top - rows[0].getBoundingClientRect().bottom
        : 0,
    )
  assert.ok(
    rowGap >= 2 && rowGap <= 5,
    `per-account usage bars keep a small gap: ${rowGap}px apart`,
  )
  // Each window folds to its title, which then shows the lowest remaining share.
  const sessionGroup = page.locator('.account-limit-group').filter({ hasText: 'Session' })
  await sessionGroup.locator('summary').click()
  assert.equal(await sessionGroup.evaluate((element) => element.open), false)
  await sessionGroup.locator('summary', { hasText: /lowest 0%/ }).waitFor()
  assert.equal(await sessionGroup.locator('.account-limit-account').first().isVisible(), false)
  await page.screenshot({ path: `${evidence}/usage-folded.png` })
  await sessionGroup.locator('summary').click()
  assert.equal(await sessionGroup.evaluate((element) => element.open), true)
  // The per-model filter was removed: there was no room for a third control, and the panel already lists each quota.
  assert.equal(
    await page.getByLabel('Usage model').count(),
    0,
    'No model filter in the usage header',
  )
  // Both header dropdowns share one type size and padding; "Pooled" only sizes to its content.
  const sizes = await page.evaluate(() =>
    [...document.querySelectorAll('.usage-account-choice select')].map((node) => {
      const style = getComputedStyle(node)
      return `${style.fontSize} ${style.padding}`
    }),
  )
  assert.equal(sizes.length, 2)
  assert.equal(sizes[0], sizes[1], `Account and Pooled dropdowns must match: ${sizes.join(' vs ')}`)
  // Pooled windows are one line each and never fold; a provider with a single kind of limit never folds either.
  await page.getByLabel('Multiple accounts').selectOption('pooled')
  await page.waitForFunction(
    () =>
      document.querySelectorAll('.account-limit-group').length === 0 &&
      document.querySelectorAll('.account-limit-bar').length === 3,
    null,
    { timeout: 5000 },
  )
  await page.evaluate(() =>
    window.t3Replace({
      usageLimitSources: [
        {
          id: 'hub',
          kind: 'cliproxy',
          label: 'CLI Proxy',
          checkedAt: new Date().toISOString(),
          accounts: [
            {
              id: 'solo.json',
              driver: 'claudeAgent',
              email: 'solo@example.test',
              plan: 'Claude Subscription',
              usageLimits: {
                checkedAt: new Date().toISOString(),
                windows: [
                  {
                    id: 'seven_day',
                    kind: 'weekly',
                    label: 'Weekly',
                    usedPercent: 40,
                    resetsAt: new Date(Date.now() + 3_600_000).toISOString(),
                  },
                ],
              },
            },
          ],
        },
      ],
    }),
  )
  await page.waitForFunction(
    () =>
      document.querySelectorAll('.account-limit-group').length === 0 &&
      document.querySelectorAll('.account-limit-bar').length === 1,
    null,
    { timeout: 5000 },
  )
  await page.locator('.account-usage > summary').click()
  await page.evaluate(() =>
    window.t3Replace({
      environments: undefined,
      peerLinks: undefined,
      usageLimitSources: undefined,
    }),
  )
  await page.evaluate(() => {
    document.body.dataset.surface = 'panel'
    window.t3Replace({})
  })
  await page.getByRole('textbox', { name: 'Search threads' }).waitFor({ state: 'hidden' })
  await page.screenshot({ path: `${evidence}/chat-sidebar.png` })
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  )
  assert.equal(overflow, false, 'Sidebar must not overflow horizontally')
  // Start the virtualization case with a mounted chat and a fresh scroll position.
  await page.reload()
  await page.getByText('The core chat is ready.', { exact: false }).waitFor()
  await page.evaluate(() => (document.body.className = 'vscode-light'))
  await page.waitForFunction(() => !document.documentElement.classList.contains('dark'))
  await page.screenshot({ path: `${evidence}/chat-light.png` })
  await page.evaluate(() =>
    window.t3Replace({
      transcript: Array.from({ length: 1000 }, (_, index) => ({
        ...window.t3Fixtures.assistant,
        key: `long-${index}`,
        item: {
          ...window.t3Fixtures.assistant.item,
          id: `long-${index}`,
          text: `Message ${index}`,
        },
      })),
    }),
  )
  await page.getByText('Message 999', { exact: true }).waitFor()
  await page.waitForFunction(() => {
    let node = document.querySelector('.assistant-message')
    if (!node) return false
    for (; node; node = node.parentElement) if (getComputedStyle(node).opacity === '0') return false
    return true
  })
  assert.ok(
    (await page.locator('.timeline-row').count()) < 100,
    'Long conversations must be virtualized',
  )
  // Message navigation must work across rows that are currently unmounted.
  await page.evaluate(() => {
    const { user: fixtureUser, assistant: fixtureAssistant } = window.t3Fixtures
    window.t3NavigationRows = Array.from({ length: 250 }, (_, index) => [
      {
        ...fixtureUser,
        key: `nav-user-${index}`,
        item: {
          ...fixtureUser.item,
          id: `nav-user-${index}`,
          text: `Prompt ${index}`,
          messageId: `prompt-${index}`,
        },
      },
      {
        ...fixtureAssistant,
        key: `nav-answer-${index}`,
        item: {
          ...fixtureAssistant.item,
          id: `nav-answer-${index}`,
          text: `Response ${index}`,
          messageId: `answer-${index}`,
        },
      },
    ]).flat()
    window.t3Replace({ activeThreadId: 'thread-one', transcript: window.t3NavigationRows })
  })
  await page.getByText('Response 249', { exact: true }).waitFor()
  const rail = page.getByRole('listbox', { name: 'Past messages' })
  assert.equal(await rail.getByRole('option').count(), 250)
  await page.getByRole('textbox', { name: 'Message', exact: true }).fill('Keep this unsent draft')
  await rail.focus()
  await rail.press('Home')
  await page.getByRole('button', { name: 'Jump to message 1', exact: true }).click()
  await page.locator('.timeline-row .user-message').getByText('Prompt 0', { exact: true }).waitFor()
  await page.waitForFunction(() => {
    const candidateRow = document.querySelector('.timeline-row[data-message-key="nav-user-0"]')
    const viewport = document.querySelector('.transcript-container')
    if (!candidateRow || !viewport) return false
    const r = candidateRow.getBoundingClientRect(),
      v = viewport.getBoundingClientRect()
    return r.top >= v.top - 1 && r.top < v.bottom
  })
  assert.ok((await page.locator('.timeline-row').count()) < 100)
  await rail.hover()
  await page.mouse.wheel(0, 100)
  const wheelPreview = await page.locator('.message-nav-preview strong').textContent()
  assert.ok(wheelPreview.startsWith('Prompt '))
  await rail.focus()
  await rail.press('Home')
  await rail.press('ArrowDown')
  await page.getByRole('button', { name: 'Jump to message 2', exact: true }).waitFor()
  // Appending streamed text cannot pull the reader back to the end.
  await page.evaluate(() =>
    window.t3Replace({
      transcript: Array.from(window.t3NavigationRows, (candidateRow) =>
        candidateRow.key === 'nav-answer-249'
          ? {
              ...candidateRow,
              item: {
                ...candidateRow.item,
                streaming: true,
                text: 'Response 249 is still streaming',
              },
            }
          : candidateRow,
      ),
    }),
  )
  assert.equal(
    await page
      .locator('.timeline-row .user-message')
      .getByText('Prompt 0', { exact: true })
      .count(),
    1,
  )
  assert.equal(
    await page.getByRole('textbox', { name: 'Message', exact: true }).inputValue(),
    'Keep this unsent draft',
  )
  // Pagination prepends markers while a preview keeps its original key.
  await page.evaluate(() => {
    const { user: fixtureUser, assistant: fixtureAssistant } = window.t3Fixtures
    window.t3HistoryRows = [
      {
        ...fixtureUser,
        key: 'earlier-user',
        item: { ...fixtureUser.item, id: 'earlier-user', text: 'Earlier prompt' },
      },
      {
        ...fixtureAssistant,
        key: 'earlier-answer',
        item: { ...fixtureAssistant.item, id: 'earlier-answer', text: 'Earlier response' },
      },
    ]
    window.t3Replace({ history: { hasMore: true, loading: false, error: null } })
  })
  // The reader is already at the top after jumping to message 1, so the page arrives without a click.
  await page.getByRole('button', { name: 'Jump to message 3', exact: true }).waitFor()
  assert.equal(await page.locator('.message-nav-earlier').count(), 0)
  assert.equal(await page.locator('.message-nav-preview strong').textContent(), 'Prompt 1')
  await rail.focus()
  await rail.press('Home')
  await rail.press('Enter')
  await page
    .locator('.timeline-row .user-message')
    .getByText('Earlier prompt', { exact: true })
    .waitFor()
  await page.getByRole('button', { name: 'Jump to latest message' }).click()
  await page.getByText('Response 249 is still streaming', { exact: true }).waitFor()
  // Manually returning to the bottom after a rail jump resumes streaming follow.
  await rail.focus()
  await rail.press('Home')
  await rail.press('Enter')
  await page
    .locator('.timeline-row .user-message')
    .getByText('Earlier prompt', { exact: true })
    .waitFor()
  // An actual wheel gesture cancels the virtualizer's pending rail jump. A scrollTop
  // assignment alone can race the remaining animation frames that align the earlier row.
  await page.locator('.transcript-list').hover()
  await page.mouse.wheel(0, 1000000)
  await page.getByRole('button', { name: 'Jump to latest message' }).waitFor({ state: 'hidden' })
  await page.evaluate(() =>
    window.t3Replace({
      transcript: [
        ...window.t3State.transcript,
        {
          ...window.t3Fixtures.assistant,
          key: 'stream-after-return',
          item: {
            ...window.t3Fixtures.assistant.item,
            id: 'stream-after-return',
            text: 'Streaming after manual return to bottom',
            streaming: true,
          },
        },
      ],
    }),
  )
  await page.getByText('Streaming after manual return to bottom', { exact: true }).waitFor()
  await page.waitForFunction(() => {
    const item = [...document.querySelectorAll('.assistant-message')].find((entry) =>
      entry.textContent.includes('Streaming after manual return to bottom'),
    )
    const viewport = document.querySelector('.transcript-list')
    return (
      item && item.getBoundingClientRect().bottom <= viewport.getBoundingClientRect().bottom + 2
    )
  })
  // Scrolling up to the top loads the next earlier page on its own.
  await page.evaluate(() => {
    const { user: fixtureUser, assistant: fixtureAssistant } = window.t3Fixtures
    window.t3HistoryRows = [
      {
        ...fixtureUser,
        key: 'auto-user',
        item: { ...fixtureUser.item, id: 'auto-user', text: 'Automatically loaded prompt' },
      },
      {
        ...fixtureAssistant,
        key: 'auto-answer',
        item: {
          ...fixtureAssistant.item,
          id: 'auto-answer',
          text: 'Automatically loaded response',
        },
      },
    ]
    window.t3Replace({ history: { hasMore: true, loading: false, error: null } })
  })
  await page.locator('.transcript-list').hover()
  for (
    let step = 0;
    step < 400 && !(await page.getByText('Automatically loaded prompt', { exact: true }).count());
    step++
  )
    await page.mouse.wheel(0, -4000)
  await page
    .locator('.timeline-row .user-message')
    .getByText('Automatically loaded prompt', { exact: true })
    .waitFor()
  await page.getByRole('button', { name: 'Jump to latest message' }).click()
  await page.evaluate(() => window.t3Replace({ messageNavigation: 'right' }))
  await page.locator('.message-navigator.right').waitFor()
  await page.evaluate(() => window.t3Replace({ messageNavigation: 'off' }))
  await rail.waitFor({ state: 'hidden' })
  await page.evaluate(() => window.t3Replace({ messageNavigation: 'left' }))
  await rail.focus()
  await rail.press('Home')
  await page.screenshot({ path: `${evidence}/message-navigation-sidebar.png` })
  for (const width of [170, 300, 760]) {
    await page.setViewportSize({ width, height: 820 })
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
      `Rail overflows at ${width}px`,
    )
    await page.waitForFunction(() => {
      const p = document.querySelector('.message-nav-preview')
      if (!p) return true
      const r = p.getBoundingClientRect()
      return r.left >= 0 && r.right <= innerWidth
    })
  }
  // A centred composer leaves the rail's strip free, so the rail is centred in the whole conversation;
  // where the composer runs underneath, it is centred in the transcript above it.
  const railInsets = () =>
    page.evaluate(() => {
      const railBounds = document.querySelector('.message-navigator').getBoundingClientRect(),
        list = document.querySelector('.transcript-container').getBoundingClientRect(),
        host = document.querySelector('.chat-conversation').getBoundingClientRect()
      return {
        top: Math.round(railBounds.top - list.top),
        bottom: Math.round(list.bottom - railBounds.bottom),
        bottomOfConversation: Math.round(host.bottom - railBounds.bottom),
      }
    })
  await page.setViewportSize({ width: 1200, height: 820 })
  await page.waitForFunction(
    () =>
      document.querySelector('.message-navigator').getBoundingClientRect().bottom >
      document.querySelector('.transcript-container').getBoundingClientRect().bottom,
  )
  let insets = await railInsets()
  assert.equal(
    insets.top,
    insets.bottomOfConversation,
    `Wide rail insets ${JSON.stringify(insets)}`,
  )
  await page.screenshot({ path: `${evidence}/message-navigation-wide.png` })
  assert.equal(
    await page.evaluate(() =>
      document
        .querySelector('.chat-conversation')
        .firstElementChild.contains(document.querySelector('.message-navigator')),
    ),
    true,
    'The rail comes first in reading and Tab order',
  )
  await page.setViewportSize({ width: 300, height: 820 })
  await page.waitForFunction(
    () =>
      document.querySelector('.message-navigator').getBoundingClientRect().bottom <
      document.querySelector('.transcript-container').getBoundingClientRect().bottom,
  )
  insets = await railInsets()
  assert.equal(insets.top, insets.bottom, `Narrow rail insets ${JSON.stringify(insets)}`)
  await page.setViewportSize({ width: 760, height: 820 })
  await page.evaluate(() => {
    document.body.dataset.surface = 'panel'
    window.t3Replace({})
  })
  await page.locator('.chat-header').waitFor()
  await rail.press('End')
  await rail.press('Enter')
  await page
    .locator('.timeline-row .user-message')
    .getByText('Prompt 249', { exact: true })
    .waitFor()
  await page.screenshot({ path: `${evidence}/message-navigation-editor.png` })
  // Graphics: interactive HTML, a diagram, a local SVG and attachment images.
  await page.setViewportSize({ width: 900, height: 1000 })
  await page.evaluate(() => {
    const { user: fixtureUser, assistant: fixtureAssistant } = window.t3Fixtures
    window.t3Replace({
      activeThreadId: 'thread-two',
      history: { hasMore: false, loading: false, error: null },
      transcript: [
        {
          ...fixtureUser,
          key: 'visual-user',
          item: {
            ...fixtureUser.item,
            id: 'visual-user',
            text: 'Show chat graphics',
            attachments: [
              {
                type: 'image',
                id: 'image-attachment',
                name: 'Attached image',
                mimeType: 'image/svg+xml',
                sizeBytes: 300,
              },
            ],
          },
        },
        {
          ...fixtureAssistant,
          key: 'visual-html',
          sourceItemId: 'visual-html',
          item: {
            ...fixtureAssistant.item,
            id: 'visual-html',
            type: 'dynamic_tool',
            status: 'completed',
            toolName: 'mcp__t3_code__html_render',
            input: {},
            output: {
              structuredContent: {
                htmlRender: {
                  attachmentId: 'fixture-html',
                  title: 'Interactive graphic',
                  height: 220,
                  heights: [
                    [360, 250],
                    [728, 220],
                  ],
                },
              },
            },
          },
        },
        {
          ...fixtureAssistant,
          key: 'visual-answer',
          item: {
            ...fixtureAssistant.item,
            id: 'visual-answer',
            streaming: false,
            text: '```mermaid\nflowchart LR\n A[Prompt] --> B[Response]\n```\n\n![Local graphic](assets/chart.svg)\n\n<table><tr><td>Rendered table</td></tr></table>\n<script>window.t3Unsafe=true</script>',
          },
        },
      ],
    })
  })
  await page.evaluate(() => {
    const rows = window.t3State.transcript.slice()
    const last = rows.at(-1)
    last.item.text += String.raw`

Inline loss $\mathcal{L}=\frac{1}{N}\sum_{i=1}^N (y_i-\hat y_i)^2$.

$$
\begin{aligned}\nabla_{\theta}\mathcal{L} &= X^\top(X\theta-y) \\\ W &= \begin{bmatrix}1&2\\3&4\end{bmatrix}\end{aligned}
$$

Escaped delimiters \(\alpha+\beta\) and \[\int_0^1 x^2\,dx=\frac{1}{3}\].`
    window.t3Replace({ transcript: rows })
  })
  await page.locator('.katex-display').first().waitFor()
  assert.ok((await page.locator('.katex').count()) >= 4)
  const equation = page.locator('.katex').first()
  const latex = await equation.locator('annotation').textContent()
  await page.screenshot({ path: `${evidence}/chat-math-before-copy.png` })
  await equation.locator('.katex-html .mord').first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Copy LaTeX', exact: true }).click()
  assert.equal(
    await page.evaluate(
      () => window.t3Requests.findLast((request) => request.method === 'copyText').params.text,
    ),
    latex,
  )
  await equation.locator('.katex-html .mord').first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Copy MathML', exact: true }).click()
  assert.ok(
    (
      await page.evaluate(
        () => window.t3Requests.findLast((request) => request.method === 'copyText').params.text,
      )
    ).startsWith('<math'),
  )
  const displayEquation = page.locator('.katex-display .katex').first()
  await displayEquation.locator('.katex-html .mord').first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Copy LaTeX with delimiters', exact: true }).click()
  assert.ok(
    (
      await page.evaluate(
        () => window.t3Requests.findLast((request) => request.method === 'copyText').params.text,
      )
    ).startsWith('$$\n'),
  )
  await page.evaluate(() => {
    const rows = window.t3State.transcript.slice()
    rows.at(-1).item.text += '\n\n```tex\n\\(literal code\\)\n```'
    window.t3Replace({ transcript: rows })
  })
  assert.equal(await page.locator('pre code.language-tex').textContent(), '\\(literal code\\)\n')
  await page.waitForFunction(
    () => document.fonts.check('16px KaTeX_Main') && document.fonts.check('16px KaTeX_Math'),
  )
  assert.equal(
    await page.locator('.katex-error').count(),
    0,
    'ML equations and matrices must render without parse errors',
  )
  await page.locator('.mermaid-svg svg').waitFor()
  assert.ok((await page.locator('.chat-image img').count()) >= 2)
  await page.waitForFunction(() =>
    [...document.querySelectorAll('.chat-image img')].every(
      (image) => image.complete && image.naturalWidth > 0,
    ),
  )
  assert.equal(await page.evaluate(() => window.t3Unsafe), undefined)
  const visualFrame = page.frameLocator('iframe[title="Interactive graphic"]')
  await visualFrame.getByRole('button', { name: 'Count: 0' }).click()
  await visualFrame.getByRole('button', { name: 'Count: 1' }).waitFor()
  assert.equal(await visualFrame.locator('#counter').getAttribute('data-escaped'), 'false')
  assert.equal(
    await page.locator('iframe').getAttribute('sandbox'),
    'allow-scripts allow-forms allow-popups allow-modals',
  )
  assert.ok(
    await page.getByRole('textbox', { name: 'Message', exact: true }).count(),
    'An HTML frame cannot send extension bridge events',
  )
  await page.evaluate(() =>
    document.documentElement.style.setProperty('--vscode-editor-foreground', '#121212'),
  )
  await visualFrame.locator('body').evaluate(
    (body) =>
      new Promise((resolve) => {
        if (getComputedStyle(body).color === 'rgb(18, 18, 18)') return resolve()
        new MutationObserver(() => {
          if (getComputedStyle(body).color === 'rgb(18, 18, 18)') resolve()
        }).observe(document.documentElement, { attributes: true })
      }),
  )
  await page.getByRole('button', { name: 'Expand diagram' }).click()
  await page.getByRole('dialog', { name: 'Mermaid diagram' }).waitFor()
  await page.getByRole('button', { name: 'Close preview' }).click()
  await page.screenshot({ path: `${evidence}/chat-graphics-light.png` })
  await page.evaluate(() => {
    document.body.className = 'vscode-dark'
    document.documentElement.style.setProperty('--vscode-editor-foreground', '#f0f0f0')
    document.documentElement.style.setProperty('--vscode-editor-background', '#181818')
  })
  await page.locator('.mermaid-svg svg').waitFor()
  await page.screenshot({ path: `${evidence}/chat-graphics-dark.png` })
  await page.setViewportSize({ width: 300, height: 900 })
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
    false,
    'Graphics must fit the sidebar',
  )
  await page.screenshot({ path: `${evidence}/chat-graphics-narrow.png` })
  // Reflow a tall graphic after paging through a long conversation, then Latest
  // must reach the measured bottom rather than the earlier virtual estimate.
  await page.evaluate(() => {
    const { user: fixtureUser, assistant: fixtureAssistant } = window.t3Fixtures
    const earlier = Array.from({ length: 25 }, (_, index) => [
      {
        ...fixtureUser,
        key: `rich-prompt-${index}`,
        item: { ...fixtureUser.item, id: `rich-prompt-${index}`, text: `Rich prompt ${index}` },
      },
      {
        ...fixtureAssistant,
        key: `rich-answer-${index}`,
        item: {
          ...fixtureAssistant.item,
          id: `rich-answer-${index}`,
          text: `Rich answer ${index}`,
        },
      },
    ]).flat()
    window.t3Replace({
      transcript: [
        ...earlier,
        ...Array.from(window.t3State.transcript, (candidateRow) =>
          candidateRow.key === 'visual-html'
            ? {
                ...candidateRow,
                item: {
                  ...candidateRow.item,
                  output: {
                    htmlRender: {
                      attachmentId: 'fixture-html',
                      title: 'Interactive graphic',
                      height: 1650,
                      heights: [
                        [360, 1422],
                        [728, 728],
                      ],
                    },
                  },
                },
              }
            : candidateRow,
        ),
      ],
    })
  })
  const richRail = page.getByRole('listbox', { name: 'Past messages' })
  await richRail.focus()
  await richRail.press('Home')
  await richRail.press('Enter')
  await page
    .locator('.timeline-row .user-message')
    .getByText('Rich prompt 0', { exact: true })
    .waitFor()
  await richRail.press('End')
  await richRail.press('Enter')
  await page.locator('iframe[title="Interactive graphic"]').waitFor()
  await page.setViewportSize({ width: 1100, height: 900 })
  await page.getByRole('button', { name: 'Jump to latest message' }).click()
  await page.getByRole('button', { name: 'Jump to latest message' }).waitFor({ state: 'hidden' })
  await page.waitForFunction(() => {
    const scroller = document.querySelector('.transcript-list')
    return scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 40
  })
  // Paste into the middle of a paragraph and preserve the provider reference position.
  await page
    .getByRole('textbox', { name: 'Message', exact: true })
    .fill('Compare here then explain.')
  await page.getByRole('textbox', { name: 'Message', exact: true }).evaluate((element) => {
    element.focus()
    element.setSelectionRange(12, 12)
  })
  // Paste the same image bytes a browser supplies for a system screenshot.
  const png =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a53sAAAAASUVORK5CYII='
  await page.getByRole('textbox', { name: 'Message', exact: true }).evaluate((element, bytes) => {
    const transfer = new DataTransfer()
    transfer.items.add(
      new File([Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0))], 'clipboard.png', {
        type: 'image/png',
      }),
    )
    element.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true }),
    )
  }, png)
  await page.getByRole('button', { name: 'Preview clipboard.png', exact: true }).waitFor()
  await page.waitForFunction(() =>
    [...document.querySelectorAll('.composer-attachment img')].some(
      (image) => image.complete && image.naturalWidth > 0,
    ),
  )
  assert.match(
    await page.getByRole('textbox', { name: 'Message', exact: true }).inputValue(),
    /^Compare here!\[clipboard\.png\]\(t3-context:\/\/v1\/image\/image_[a-z0-9_-]+\) then explain\.$/,
  )
  // Regression guard: undo removes a pasted image reference as one native step, and redo restores it.
  const pastedText = await page.getByRole('textbox', { name: 'Message', exact: true }).inputValue()
  await page.getByRole('textbox', { name: 'Message', exact: true }).press('Control+z')
  await page
    .waitForFunction(
      () =>
        document.querySelector('textarea[aria-label="Message"]').value ===
        'Compare here then explain.',
      null,
      { timeout: 3000 },
    )
    .catch(async () => {
      throw new Error(
        `Ctrl+Z after pasting an image left ${JSON.stringify(await page.getByRole('textbox', { name: 'Message', exact: true }).inputValue())}`,
      )
    })
  await page.getByRole('textbox', { name: 'Message', exact: true }).press('Control+y')
  await page.waitForFunction(
    (value) => document.querySelector('textarea[aria-label="Message"]').value === value,
    pastedText,
    { timeout: 3000 },
  )
  // A plain click only moves the caret, so an image reference can be retyped by hand; Ctrl+click edits its caption.
  await page.getByRole('textbox', { name: 'Message', exact: true }).evaluate((element) => {
    element.setSelectionRange(30, 30)
    element.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  })
  assert.equal(
    await page.getByRole('dialog', { name: 'clipboard.png', exact: true }).count(),
    0,
    'A plain click must not open the image preview',
  )
  await page.getByRole('textbox', { name: 'Message', exact: true }).evaluate((element) => {
    element.setSelectionRange(30, 30)
    element.dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: true }))
  })
  const caption = page.getByRole('dialog', { name: 'Edit image caption', exact: true })
  await caption.waitFor()
  await caption.getByRole('button', { name: 'Preview image', exact: true }).click()
  await page.getByRole('dialog', { name: 'clipboard.png', exact: true }).waitFor()
  await page.getByRole('button', { name: 'Close preview', exact: true }).click()
  await caption.waitFor()
  const beforeCaption = await page
    .getByRole('textbox', { name: 'Message', exact: true })
    .inputValue()
  await caption.getByRole('textbox', { name: 'Image caption', exact: true }).fill('Training chart')
  await caption.getByRole('button', { name: 'Save', exact: true }).click()
  assert.equal(
    await page.getByRole('textbox', { name: 'Message', exact: true }).inputValue(),
    beforeCaption.replace('[clipboard.png]', '[Training chart]'),
  )
  await page.getByRole('textbox', { name: 'Message', exact: true }).press('Control+z')
  assert.equal(
    await page.getByRole('textbox', { name: 'Message', exact: true }).inputValue(),
    beforeCaption,
    'Caption edit is one native undo step',
  )
  await page
    .getByRole('textbox', { name: 'Message', exact: true })
    .evaluate((field) => field.setSelectionRange(field.value.length, field.value.length))
  await page.getByRole('button', { name: 'Attach files', exact: true }).click()
  await page.getByRole('button', { name: 'Remove outside-workspace.txt', exact: true }).waitFor()
  await page.screenshot({ path: `${evidence}/composer-attachments.png` })
  await page.getByRole('button', { name: 'Remove outside-workspace.txt', exact: true }).click()
  await page.getByRole('button', { name: 'Send message', exact: true }).click()
  await page.waitForFunction(() =>
    window.t3Requests.some(
      (request) =>
        request.method === 'sendMessage' &&
        request.params.text.includes('t3-context://v1/image/') &&
        request.params.attachmentIds?.includes('pending-pasted') &&
        request.params.attachmentReferences?.[0]?.attachmentId === 'pending-pasted',
    ),
  )
  await page.waitForFunction(() => !document.querySelector('.composer-attachment'))
  assert.equal(
    await page.locator('.composer-attachment').count(),
    0,
    'Only a successful send clears attachment thumbnails',
  )
  await page
    .getByRole('textbox', { name: 'Message', exact: true })
    .fill('Compare this result, then explain.')
  await page.getByRole('textbox', { name: 'Message', exact: true }).evaluate((element, bytes) => {
    element.focus()
    element.setSelectionRange(8, 19)
    const transfer = new DataTransfer()
    transfer.items.add(
      new File([Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0))], 'clipboard.png', {
        type: 'image/png',
      }),
    )
    element.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true }),
    )
  }, png)
  await page.waitForFunction(() =>
    document.querySelector('textarea').value.includes('![this result](t3-context://v1/image/'),
  )
  // The caret must already sit after the reference, before the next paint. Asserting only the final
  // text would also pass if it were never restored, because Control+End moves to the end anyway.
  assert.equal(
    await page.evaluate(() => {
      const field = document.querySelector('textarea')
      return (
        field.selectionStart ===
        field.value.indexOf(')', field.value.indexOf('![this result](')) + 1
      )
    }),
    true,
    'Pasting leaves the caret after the inserted reference',
  )
  await page.getByRole('textbox', { name: 'Message', exact: true }).press('Control+End')
  await page
    .getByRole('textbox', { name: 'Message', exact: true })
    .pressSequentially(' More context.')
  await page.waitForFunction(
    () =>
      !document
        .querySelector('.composer-attachment .attachment-state')
        ?.textContent.includes('Uploading'),
  )
  assert.match(
    await page.getByRole('textbox', { name: 'Message', exact: true }).inputValue(),
    /^Compare !\[this result\]\(t3-context:\/\/v1\/image\/image_[a-z0-9_-]+\), then explain\. More context\.$/,
  )
  await page.getByRole('button', { name: 'Send message', exact: true }).click()
  await page.waitForFunction(() =>
    window.t3Requests.some(
      (request) =>
        request.method === 'sendMessage' &&
        request.params.text.includes('![this result]') &&
        request.params.attachmentIds?.includes('pending-pasted'),
    ),
  )
  await page.waitForFunction(() => !document.querySelector('.composer-attachment'))
  // T3 0.1.9: sending is allowed while an attachment is still uploading. The send waits the upload
  // out and still carries its id, rather than the button refusing the click.
  await page.evaluate(() => {
    window.t3UploadDelayMs = 1500
    window.t3Requests.length = 0
  })
  await page.getByRole('textbox', { name: 'Message', exact: true }).fill('Still uploading.')
  await page.getByRole('textbox', { name: 'Message', exact: true }).evaluate((element, bytes) => {
    element.focus()
    element.setSelectionRange(element.value.length, element.value.length)
    const transfer = new DataTransfer()
    transfer.items.add(
      new File([Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0))], 'slow.png', {
        type: 'image/png',
      }),
    )
    element.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true }),
    )
  }, png)
  await page.waitForFunction(() =>
    document
      .querySelector('.composer-attachment .attachment-state')
      ?.textContent.includes('Uploading'),
  )
  assert.equal(
    await page.getByRole('button', { name: 'Send message', exact: true }).isEnabled(),
    true,
    'Send stays available while an attachment uploads',
  )
  await page.getByRole('button', { name: 'Send message', exact: true }).click()
  assert.equal(
    await page.evaluate(() =>
      window.t3Requests.some((request) => request.method === 'sendMessage'),
    ),
    false,
    'The send waits for the upload instead of dropping the attachment',
  )
  await page.waitForFunction(
    () =>
      window.t3Requests.some(
        (request) =>
          request.method === 'sendMessage' &&
          request.params.attachmentIds?.includes('pending-pasted'),
      ),
    null,
    { timeout: 15000 },
  )
  await page.waitForFunction(() => !document.querySelector('.composer-attachment'))
  assert.equal(
    await page.getByRole('textbox', { name: 'Message', exact: true }).inputValue(),
    '',
    'A completed send clears the draft it was holding',
  )
  await page.evaluate(() => {
    window.t3UploadDelayMs = 50
  })
  await page.evaluate(() =>
    window.t3Replace({
      activeThreadId: undefined,
      projects: [],
      threads: [],
      transcript: [],
      draft: {
        projectId: null,
        workspaceRoot: null,
        supportsNoProject: true,
        modelSelection: { instanceId: 'codex', model: 'gpt-6-astra' },
        runtimeMode: 'auto',
        interactionMode: 'default',
      },
    }),
  )
  await page
    .getByRole('button', { name: 'Choose project', exact: true })
    .filter({ hasText: 'No project' })
    .waitFor()
  // A paired machine with this repository: the new chat chooses where it runs from a chip above the message box.
  // Theme colours a real dark VS Code provides, so the screenshots show the chip as users see it.
  const machineTheme = {
    'sideBar-background': '#1f1f1f',
    'list-hoverBackground': '#2a2d2e',
    'list-activeSelectionBackground': '#04395e',
    'list-inactiveSelectionBackground': '#37373d',
  }
  await page.evaluate((theme) => {
    for (const [key, value] of Object.entries(theme))
      document.documentElement.style.setProperty(`--vscode-${key}`, value)
  }, machineTheme)
  await page.evaluate(() =>
    window.t3Replace({
      draft: {
        ...window.t3State.draft,
        machines: [
          { environmentId: 'fixture', label: 'hungtien-p1g6l', local: true, status: 'connected' },
          {
            environmentId: 'p520',
            label: 'hungtien-P520-Linux',
            local: false,
            status: 'connected',
          },
          { environmentId: 'pgx', label: 'hungtien-pgx', local: false, status: 'reconnecting' },
        ],
      },
    }),
  )
  const machineChip = page.getByRole('button', { name: /^Run on: hungtien-p1g6l$/ })
  await machineChip.waitFor()
  const chipBox = await machineChip.boundingBox(),
    messageBox = await page.locator('.composer-box').boundingBox()
  assert.ok(
    chipBox.y + chipBox.height <= messageBox.y,
    'the chip sits in the gap above the message box',
  )
  await machineChip.click()
  const machineMenu = page.getByRole('menu', { name: 'Run on' })
  assert.deepEqual(await machineMenu.getByRole('menuitemradio').allTextContents(), [
    'hungtien-p1g6lthis computer',
    'hungtien-P520-Linux',
    'hungtien-pgxreconnecting…',
  ])
  assert.equal(
    await machineMenu
      .getByRole('menuitemradio', { name: /hungtien-pgx/ })
      .getAttribute('aria-disabled'),
    'true',
  )
  await page.screenshot({ path: `${evidence}/machine-chip-menu.png` })
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await page.waitForFunction(() =>
    window.t3Requests.some(
      (request) => request.method === 'chooseMachine' && request.params.environmentId === 'p520',
    ),
  )
  await page.getByRole('button', { name: /^Run on: hungtien-P520-Linux$/ }).waitFor()
  // The machine drops while writing: the draft stays and sending waits for it.
  await page.evaluate(() =>
    window.t3Replace({
      draft: {
        ...window.t3State.draft,
        machines: Array.from(window.t3State.draft.machines, (machine) =>
          machine.environmentId === 'p520' ? { ...machine, status: 'reconnecting' } : machine,
        ),
      },
    }),
  )
  await page
    .getByRole('button', { name: 'Run on: hungtien-P520-Linux, reconnecting…', exact: true })
    .waitFor()
  await page
    .getByRole('textbox', { name: 'Message', exact: true })
    .fill('Kept while the machine is away')
  assert.equal(
    await page.getByRole('button', { name: 'Send message', exact: true }).isDisabled(),
    true,
  )
  await page.getByText('Your draft is kept', { exact: true }).waitFor()
  await page.screenshot({ path: `${evidence}/machine-chip-away.png` })
  // A started conversation shows where it runs as a plain label in the same place.
  await page.evaluate(() =>
    window.t3Replace({
      activeThreadId: 'remote-label-thread',
      remoteSession: { environmentId: 'p520', label: 'hungtien-P520-Linux' },
      threads: [
        {
          id: 'remote-label-thread',
          projectId: 'first-project',
          title: 'Remote',
          status: 'idle',
          modelSelection: window.t3State.draft.modelSelection,
          runtimeMode: 'auto',
          interactionMode: 'default',
          updatedAt: new Date().toISOString(),
          archived: false,
          pinned: false,
          activeRunId: null,
          branch: 'fix/rail',
        },
      ],
    }),
  )
  await page
    .locator('.machine-label')
    .filter({ hasText: 'Runs on hungtien-P520-Linux' })
    .filter({ hasText: 'fix/rail' })
    .waitFor()
  assert.equal(await page.getByRole('button', { name: /^Run on:/ }).count(), 0)
  await page.screenshot({ path: `${evidence}/machine-label.png` })
  // A paired machine without this repository can get a clone of it from the same menu.
  await page.evaluate(() =>
    window.t3Replace({
      activeThreadId: undefined,
      remoteSession: undefined,
      threads: [],
      draft: {
        ...window.t3State.draft,
        environmentId: undefined,
        machines: Array.from(window.t3State.draft.machines, (machine) => ({
          ...machine,
          status: machine.environmentId === 'pgx' ? 'reconnecting' : 'connected',
        })),
        cloneSource: {
          title: 't3-sidebar',
          sshUrl: 'git@github.com:busFred/t3-sidebar.git',
          httpsUrl: 'https://github.com/busFred/t3-sidebar.git',
          protocol: 'ssh',
        },
        addTargets: [
          {
            environmentId: 'i7',
            label: 'hungtien-p1g6l-i7',
            available: true,
            defaultDestination: '~/t3-projects/t3-sidebar',
          },
          {
            environmentId: 'nas',
            label: 'hungtien-nas',
            available: false,
            reason: 'needs source-control access',
            defaultDestination: '~/t3-sidebar',
          },
        ],
      },
    }),
  )
  await page.getByRole('button', { name: /^Run on: hungtien-p1g6l$/ }).click()
  await page.getByRole('menuitem', { name: 'Add to another machine' }).click()
  const addMenu = page.getByRole('menu', { name: 'Add to another machine' })
  assert.equal(
    await addMenu.getByRole('menuitem', { name: /hungtien-nas/ }).getAttribute('aria-disabled'),
    'true',
  )
  await page.screenshot({ path: `${evidence}/machine-add-menu.png` })
  await addMenu.getByRole('menuitem', { name: /hungtien-p1g6l-i7/ }).click()
  const cloneDialog = page.getByRole('dialog', { name: 'Add t3-sidebar to hungtien-p1g6l-i7' })
  await cloneDialog.getByRole('checkbox', { name: '.env', exact: true }).waitFor()
  assert.equal(
    await cloneDialog.getByRole('textbox', { name: 'Destination folder' }).inputValue(),
    '~/t3-projects/t3-sidebar',
  )
  assert.equal(
    await cloneDialog.getByRole('checkbox', { name: '.env', exact: true }).isChecked(),
    true,
  )
  assert.equal(
    await cloneDialog.getByRole('checkbox', { name: '.vscode/settings.json' }).isChecked(),
    false,
  )
  await cloneDialog.getByRole('combobox', { name: 'Clone protocol' }).selectOption('https')
  await page.screenshot({ path: `${evidence}/machine-clone-dialog.png` })
  await cloneDialog.getByRole('button', { name: 'Clone to hungtien-p1g6l-i7' }).click()
  await page.waitForFunction(() =>
    window.t3Requests.some(
      (request) =>
        request.method === 'startClone' &&
        request.params.environmentId === 'i7' &&
        request.params.protocol === 'https' &&
        request.params.files.join() === '.env',
    ),
  )
  // While it clones the chat waits; a failure keeps Retry and Remove.
  await page.evaluate(() =>
    window.t3Replace({
      draft: {
        ...window.t3State.draft,
        environmentId: 'i7',
        addTargets: undefined,
        clone: {
          environmentId: 'i7',
          label: 'hungtien-p1g6l-i7',
          projectId: 'cloned',
          name: 'busFred/t3-sidebar',
          phase: 'running',
          stage: 'Receiving objects',
          percent: 42,
          detail: null,
          error: null,
        },
      },
    }),
  )
  await page
    .getByRole('status')
    .filter({ hasText: 'Cloning busFred/t3-sidebar on hungtien-p1g6l-i7' })
    .waitFor()
  await page
    .getByRole('button', { name: 'Run on: hungtien-p1g6l-i7, cloning…', exact: true })
    .waitFor()
  await page
    .getByRole('textbox', { name: 'Message', exact: true })
    .fill('Set up the dev environment')
  assert.equal(
    await page.getByRole('button', { name: 'Send message', exact: true }).isDisabled(),
    true,
  )
  await page.getByText('Cloning repository', { exact: true }).waitFor()
  await page.screenshot({ path: `${evidence}/machine-cloning.png` })
  await page.evaluate(() =>
    window.t3Replace({
      draft: {
        ...window.t3State.draft,
        clone: {
          ...window.t3State.draft.clone,
          phase: 'failed',
          error: 'Permission denied (publickey).',
        },
      },
    }),
  )
  await page
    .getByRole('alert')
    .filter({ hasText: 'Clone failed on hungtien-p1g6l-i7: Permission denied (publickey).' })
    .getByRole('button', { name: 'Remove' })
    .click()
  await page.waitForFunction(() =>
    window.t3Requests.some(
      (request) => request.method === 'cloneAction' && request.params.action === 'remove',
    ),
  )
  await page.evaluate(() =>
    window.t3Replace({
      draft: { ...window.t3State.draft, environmentId: undefined, clone: undefined },
    }),
  )
  // With one window folder the project is fixed, so the message box shows no project chip.
  const rootsBefore = await page.evaluate(() => window.t3State.workspaceRoots)
  await page.evaluate(() => window.t3Replace({ workspaceRoots: ['/tmp/t3-sidebar'] }))
  await page.waitForFunction(() => !document.querySelector('.composer-project'))
  await page.evaluate((roots) => window.t3Replace({ workspaceRoots: roots }), rootsBefore)
  await page.evaluate((theme) => {
    for (const key of Object.keys(theme))
      document.documentElement.style.removeProperty(`--vscode-${key}`)
  }, machineTheme)
  await page.evaluate(() => {
    const { environmentId: _machine, machines: _machines, ...draft } = window.t3State.draft
    window.t3Replace({ activeThreadId: undefined, remoteSession: undefined, threads: [], draft })
  })
  await page.getByRole('textbox', { name: 'Message', exact: true }).fill('')
  await page.getByRole('button', { name: 'Choose model', exact: true }).click()
  await page.getByRole('textbox', { name: 'Search models' }).fill('kimi')
  await page.getByRole('button', { name: 'Kimi for Coding', exact: true }).click()
  await page
    .getByRole('button', { name: 'Choose model', exact: true })
    .filter({ hasText: 'Kimi for Coding' })
    .waitFor()
  await chooseEffort(page, 'max')
  await page.getByRole('combobox', { name: 'Permission mode' }).selectOption('full-access')
  await page
    .getByRole('textbox', { name: 'Message', exact: true })
    .fill('First message without a project')
  await page.screenshot({ path: `${evidence}/empty-sidebar.png` })
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
    false,
  )
  await page.getByRole('button', { name: 'Send message', exact: true }).click()
  await page.getByText('UI verification reply', { exact: true }).waitFor()
  const firstThread = await page.evaluate(() => window.t3State.threads[0])
  await page.waitForFunction(() =>
    window.t3Requests.some(
      (request) =>
        request.method === 'restoreComposerDraft' && request.params.draftKey === 'first-thread',
    ),
  )
  assert.equal(
    await page.evaluate(() =>
      window.t3Requests
        .slice(window.t3Requests.findLastIndex((request) => request.method === 'sendMessage') + 1)
        .some(
          (request) => request.method === 'saveComposerDraft' && request.params.draftKey === 'new',
        ),
    ),
    false,
    'Do not retry saving the unbound draft after a first send',
  )
  assert.equal(firstThread.modelSelection.instanceId, 'kimi-acp')
  assert.equal(firstThread.runtimeMode, 'full-access')
  assert.equal(firstThread.interactionMode, 'default')
  assert.deepEqual(firstThread.modelSelection.options, [{ id: 'effort', value: 'max' }])
  assert.equal(await page.evaluate(() => window.t3State.projects[0].title), 'No project')
  assert.equal(
    await page.evaluate(
      () =>
        window.t3Requests.findLast((request) => request.method === 'sendMessage').params.threadId,
    ),
    undefined,
  )
  assert.ok(
    await page.evaluate(() =>
      window.t3Requests.some(
        (request) => request.method === 'setModel' && !request.params.threadId,
      ),
    ),
  )
  await page.evaluate(() =>
    window.t3Replace({
      activeThreadId: undefined,
      projects: [],
      threads: [],
      transcript: [],
      draft: { ...window.t3State.draft, supportsNoProject: false },
    }),
  )
  await page
    .getByRole('button', { name: 'Choose project', exact: true })
    .filter({ hasText: 'Choose project' })
    .waitFor()
  await page.getByRole('button', { name: 'Choose project', exact: true }).click()
  await page
    .getByRole('button', { name: 'Choose project', exact: true })
    .filter({ hasText: 'picked-project' })
    .waitFor()
  await page.evaluate(() =>
    window.t3Replace({ providers: [], draft: { ...window.t3State.draft, modelSelection: null } }),
  )
  await page
    .getByText('No models available. Configure a provider in T3 Code.', { exact: true })
    .waitFor()
  assert.equal(
    await page.getByRole('button', { name: 'Send message', exact: true }).isDisabled(),
    true,
  )
  await page
    .getByRole('textbox', { name: 'Message', exact: true })
    .fill('Draft survives server setup')
  await verifyOnboarding(page, evidence)
  assert.equal(
    await page.getByRole('textbox', { name: 'Message', exact: true }).inputValue(),
    'Draft survives server setup',
  )
  // Subagent cards stay live after their parent transcript is already mounted.
  await page.setViewportSize({ width: 1100, height: 900 })
  await page.evaluate((initialState) => {
    document.body.dataset.surface = 'panel'
    const parent = initialState.threads[0]
    const child = {
      ...parent,
      id: 'subagent-one',
      title: 'Regression Audit',
      pinned: false,
      parentThreadId: parent.id,
      relationshipToParent: 'subagent',
      activityRunStatus: 'running',
      providerNativeSubagent: true,
    }
    window.t3Replace({
      ...initialState,
      threads: [...initialState.threads, child],
      transcript: [
        {
          ...window.t3Fixtures.assistant,
          key: 'subagent-task',
          item: {
            ...window.t3Fixtures.assistant.item,
            id: 'subagent-task',
            type: 'subagent',
            status: 'completed',
            subagentId: 'task',
            origin: 'provider_native',
            driver: 'codex',
            providerInstanceId: 'codex',
            childThreadId: child.id,
            prompt: 'Check existing features',
            progress: 'Reviewing current changes',
            result: null,
            title: 'Regression Audit',
          },
        },
      ],
    })
  }, initial)
  await page.getByRole('button', { name: 'Open subagent Regression Audit', exact: true }).hover()
  await page.getByRole('tooltip').getByText('Running', { exact: true }).waitFor()
  await page.evaluate(() =>
    window.t3Replace({
      threads: Array.from(window.t3State.threads, (thread) =>
        thread.id === 'subagent-one'
          ? {
              ...thread,
              activityRunStatus: null,
              pendingRuntimeRequest: {
                id: 'input',
                kind: 'user_input',
                createdAt: '2026-10-06T12:00:00Z',
              },
            }
          : thread,
      ),
    }),
  )
  await page.getByRole('tooltip').getByText('Input needed', { exact: true }).waitFor()
  await page.getByRole('button', { name: 'Open subagent Regression Audit', exact: true }).click()
  await page.locator('.subagent-parent-link').waitFor()
  assert.equal(await page.getByRole('textbox', { name: 'Message', exact: true }).isDisabled(), true)
  await page.locator('.subagent-parent-link').click()
  await page.waitForFunction(
    () => document.querySelector('.chat-main').dataset.threadId === 'thread-one',
  )
  assert.equal(
    await page.getByRole('textbox', { name: 'Message', exact: true }).isDisabled(),
    false,
  )
  await page.evaluate(() => {
    document.body.dataset.surface = 'sidebar'
    window.t3Replace({
      threads: [
        ...window.t3State.threads,
        {
          ...window.t3State.threads.find((thread) => thread.id === 'subagent-one'),
          id: 'subagent-archive',
          title: 'Archived Audit',
          archived: true,
          pendingRuntimeRequest: null,
        },
        {
          ...window.t3State.threads.find((thread) => thread.id === 'subagent-one'),
          id: 'subagent-settled',
          title: 'Settled Audit',
          settled: true,
          pendingRuntimeRequest: null,
        },
      ],
      archiveLoaded: true,
    })
  })
  await page.setViewportSize({ width: 360, height: 820 })
  await page.locator('.dedicated-sessions').waitFor()
  await page.evaluate(() => {
    document.body.className = 'vscode-light'
    for (const [key, value] of Object.entries({
      foreground: '#202020',
      'editor-foreground': '#202020',
      'editor-background': '#ffffff',
      'sideBar-background': '#f3f3f3',
      'sideBar-foreground': '#202020',
      'list-activeSelectionBackground': '#005fb8',
      'list-activeSelectionForeground': '#ffffff',
      'input-background': '#ffffff',
      'input-foreground': '#202020',
    }))
      document.documentElement.style.setProperty(`--vscode-${key}`, value)
  })
  for (const fontSize of [12, 16, 20]) {
    const bands = await page.evaluate((size) => {
      document.documentElement.style.fontSize = `${size}px`
      return [
        ...document.querySelectorAll(
          '.sidebar-tabs, .dedicated-sessions .history-shelf > summary, .dedicated-sessions .history-settings',
        ),
      ].map((element) => ({
        height: element.getBoundingClientRect().height + (element.tagName === 'SUMMARY' ? 1 : 0),
      }))
    }, fontSize)
    // The sidebar has no footer band any more: Settings and Reconnect are title-bar actions.
    assert.equal(bands.length, 3)
    assert.ok(
      bands.every((band) => Math.abs(band.height - bands[0].height) < 1),
      `Sidebar shelf bands match tab height at ${fontSize}px`,
    )
  }
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '16px'
  })
  assert.equal(await page.locator('.project-heading').count(), 0)
  assert.equal((await page.locator('.session-list > .session-tree-node').count()) > 0, true)
  // Tag filters are multi-select and sit directly before sort.
  await page.evaluate(() =>
    window.t3Replace({
      threads: Array.from(window.t3State.threads, (thread) => ({
        ...thread,
        tags: thread.id === 'thread-one' ? ['work'] : thread.id === 'thread-two' ? ['review'] : [],
      })),
    }),
  )
  const tagButton = page.getByRole('button', { name: 'Filter by tag', exact: true })
  assert.equal(
    await tagButton.evaluate((button) => button.nextElementSibling?.getAttribute('aria-label')),
    'Sort sessions',
  )
  await tagButton.click()
  const tagMenu = page.getByRole('menu', { name: 'Filter sessions by tag' })
  await tagMenu.getByRole('menuitemcheckbox', { name: 'work' }).click()
  assert.equal(await page.locator('.session-list .thread[data-thread-id="thread-two"]').count(), 0)
  await tagMenu.getByRole('menuitemcheckbox', { name: 'review' }).click()
  assert.equal(await page.locator('.session-list .thread[data-thread-id="thread-one"]').count(), 1)
  assert.equal(await page.locator('.session-list .thread[data-thread-id="thread-two"]').count(), 1)
  await page.screenshot({ path: `${evidence}/tag-menu-light.png` })
  await page.evaluate(() => {
    document.body.className = 'vscode-dark'
  })
  await page.screenshot({ path: `${evidence}/tag-menu-dark.png` })
  await page.evaluate(() => {
    document.body.className = 'vscode-light'
  })
  await tagMenu.getByRole('menuitem', { name: 'Clear' }).click()
  await page.keyboard.press('Escape')
  assert.equal(await tagButton.evaluate((button) => document.activeElement === button), true)
  // The sessions band is gone; its primary + sits in the top bar while tag/sort stay inline inside the search field.
  assert.equal(await page.locator('.dedicated-sessions .history-heading').count(), 0)
  assert.equal(
    await page
      .locator('.sidebar-topbar')
      .getByRole('button', { name: 'New thread', exact: true })
      .count(),
    1,
  )
  assert.equal(await page.getByRole('button', { name: /^New thread in / }).count(), 0)
  assert.equal(
    await page.locator('.session-list .thread[data-thread-id="subagent-one"]').count(),
    0,
  )
  await page
    .locator('.session-list')
    .getByRole('button', { name: 'Expand session of Migrate the T3 chat experience', exact: true })
    .click()
  await page.locator('.session-list .thread[data-thread-id="subagent-one"]').waitFor()
  // Past subagents sit in a Past group that is collapsed by default (3ecaa8d) while one subagent is running.
  await page.locator('.session-task-group.nested > summary').filter({ hasText: /^Past/ }).click()
  await page.locator('.session-list .thread[data-thread-id="subagent-archive"]').waitFor()
  await page.locator('.session-list .thread[data-thread-id="subagent-settled"]').waitFor()
  const archiveShelf = page
    .locator('.history-shelf')
    .filter({ has: page.locator('summary > span', { hasText: /^Archive$/ }) })
  const settledShelf = page
    .locator('.history-shelf')
    .filter({ has: page.locator('summary > span', { hasText: /^Settled$/ }) })
  assert.equal(await archiveShelf.locator('.shelf-count').textContent(), '0')
  assert.equal(await settledShelf.locator('.shelf-count').textContent(), '0')
  assert.equal(
    await page.locator('.thread[data-thread-id="thread-one"]').count(),
    1,
    'A parent appears exactly once, regardless of child states',
  )
  assert.equal(await page.getByText('Parent session', { exact: true }).count(), 0)
  // Settling the ordinary parent moves its complete tree; its menu can genuinely unsettle it.
  await page.evaluate(() =>
    window.t3Replace({
      threads: Array.from(window.t3State.threads, (thread) =>
        thread.id === 'thread-one' ? { ...thread, settled: true } : thread,
      ),
    }),
  )
  await settledShelf.locator(':scope > summary').click()
  await settledShelf.locator('.thread[data-thread-id="thread-one"]').click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Un-settle thread', exact: true }).waitFor()
  await page.keyboard.press('Escape')
  assert.equal(await settledShelf.locator('.shelf-count').textContent(), '1')
  assert.equal(await page.locator('.session-list .thread[data-thread-id="thread-one"]').count(), 0)
  await page.evaluate(() =>
    window.t3Replace({
      threads: Array.from(window.t3State.threads, (thread) =>
        thread.id === 'thread-one' ? { ...thread, settled: false } : thread,
      ),
    }),
  )
  await page.locator('.session-list .thread[data-thread-id="thread-one"]').waitFor()
  assert.equal(await settledShelf.locator('.shelf-count').textContent(), '0')
  // The browser's details content box scrolls independently of all shelf headers.
  await page.evaluate(() => {
    const base = window.t3State.threads.find((thread) => thread.id === 'thread-two')
    window.t3Replace({
      threads: [
        ...window.t3State.threads,
        ...Array.from({ length: 45 }, (_, i) => ({
          ...base,
          id: `settled-many-${i}`,
          title: `Settled row ${i}`,
          settled: true,
          pinned: false,
        })),
      ],
    })
  })
  await settledShelf.locator('.thread[data-thread-id="settled-many-0"]').waitFor()
  const shelfMetrics = await settledShelf.evaluate((element) => {
    const style = getComputedStyle(element, '::details-content')
    const body = element.querySelector(':scope > div')
    body.lastElementChild.scrollIntoView({ block: 'end' })
    const first = body.firstElementChild.getBoundingClientRect()
    const last = body.lastElementChild.getBoundingClientRect()
    const header = element.querySelector('summary').getBoundingClientRect()
    return {
      overflow: style.overflowY,
      firstTop: first.top,
      lastBottom: last.bottom,
      headerBottom: header.bottom,
      shelfBottom: element.getBoundingClientRect().bottom,
    }
  })
  assert.equal(shelfMetrics.overflow, 'auto')
  assert.ok(
    shelfMetrics.firstTop < shelfMetrics.headerBottom &&
      shelfMetrics.lastBottom <= shelfMetrics.shelfBottom + 1,
    'Settled body scrolls to its final row',
  )
  const bounds = await page.evaluate(() => {
    // Scope to the Sessions shelves; the Worktrees tab also uses .history-shelf for hidden (zero-size) rows.
    const container = document.querySelector('.history-shelves').getBoundingClientRect()
    return [...document.querySelectorAll('.history-shelves > .history-shelf > summary')].map(
      (element) => {
        const rect = element.getBoundingClientRect()
        return {
          top: rect.top,
          bottom: rect.bottom,
          containerTop: container.top,
          containerBottom: container.bottom,
          viewport: innerHeight,
        }
      },
    )
  })
  assert.ok(
    bounds.every(
      (rect) =>
        rect.top >= rect.containerTop &&
        rect.bottom <= rect.containerBottom + 1 &&
        rect.top >= 0 &&
        rect.bottom <= rect.viewport,
    ),
  )
  await page.screenshot({ path: `${evidence}/settled-scrolled-light.png` })
  await page.evaluate(() => {
    document.body.className = 'vscode-dark'
  })
  await page.screenshot({ path: `${evidence}/settled-scrolled-dark.png` })
  await page.evaluate(() => {
    document.body.className = 'vscode-light'
    window.t3Replace({
      threads: window.t3State.threads.filter((thread) => !thread.id.startsWith('settled-many-')),
    })
  })
  // A child-only match stays beneath its real parent in the parent's shelf.
  await page.getByRole('textbox', { name: 'Search threads' }).fill('Settled Audit')
  await page.locator('.session-list .thread[data-thread-id="subagent-settled"]').waitFor()
  assert.equal(await settledShelf.locator('.shelf-count').textContent(), '0')
  assert.equal(
    await page.locator('.session-list .thread[data-thread-id="subagent-archive"]').count(),
    0,
  )
  await page.screenshot({ path: `${evidence}/subagent-session-tree.png` })
  await page.getByRole('textbox', { name: 'Search threads' }).fill('')
  // Compact History can discover archived-only children without opening the Archive shelf.
  await page.evaluate((initialState) => {
    document.body.dataset.surface = 'panel'
    window.t3Replace({ ...initialState, threads: initialState.threads, archiveLoaded: false })
    window.t3ArchiveRequestsBefore = window.t3Requests.filter(
      (request) => request.method === 'loadArchive',
    ).length
  }, initial)
  await page.getByRole('button', { name: 'History', exact: true }).click()
  await page
    .locator('.compact-history')
    .getByRole('button', {
      name: 'Expand subagents of Migrate the T3 chat experience',
      exact: true,
    })
    .click()
  await page.waitForFunction(
    () =>
      window.t3Requests.filter((request) => request.method === 'loadArchive').length >
      window.t3ArchiveRequestsBefore,
  )
  await page.evaluate(() =>
    window.t3Replace({
      archiveLoaded: true,
      threads: [
        ...window.t3State.threads,
        {
          ...window.t3State.threads[0],
          id: 'archived-only-child',
          title: 'Archived-only child',
          pinned: false,
          archived: true,
          parentThreadId: 'thread-one',
          relationshipToParent: 'subagent',
        },
      ],
    }),
  )
  await page
    .locator('.compact-history .session-list .thread[data-thread-id="archived-only-child"]')
    .waitFor()
  assert.equal(
    await page
      .locator('.compact-history .history-shelf')
      .filter({ hasText: 'Archive' })
      .locator('.shelf-count')
      .textContent(),
    '0',
  )
  assert.equal(
    await page.locator('.compact-history .thread[data-thread-id="thread-one"]').count(),
    1,
  )
  await page.keyboard.press('Escape')
  // Wide editors retain the virtualized single-column layout after removing the reader.
  await page.setViewportSize({ width: 1640, height: 920 })
  await page.evaluate(() => {
    document.body.dataset.surface = 'panel'
    const { user: fixtureUser, assistant: fixtureAssistant } = window.t3Fixtures
    const transcript = []
    for (let index = 0; index < 30; index++) {
      transcript.push({
        ...fixtureUser,
        key: `wide-user-${index}`,
        item: {
          ...fixtureUser.item,
          id: `wide-user-${index}`,
          text: `Reading prompt ${index}`,
          attachments: [],
        },
      })
      transcript.push({
        ...fixtureAssistant,
        key: `wide-reply-${index}`,
        item: {
          ...fixtureAssistant.item,
          id: `wide-reply-${index}`,
          messageId: `wide-message-${index}`,
          text: `Reading response ${index}. The equation stays with its explanation.\n\n$$\n${Array.from({ length: 50 }, (_, term) => `x_{${term}}`).join('+')}\n$$\n\nContinue reading in one column.`,
          streaming: false,
        },
      })
    }
    window.t3Replace({
      ...window.t3InitialForWide,
      activeThreadId: 'thread-one',
      transcript,
      history: { hasMore: false, loading: false, error: null },
      pending: { approvals: [], userInputs: [] },
    })
  })
  await page.locator('[data-reading-layout="one"] .transcript-list').waitFor()
  assert.equal(
    await page.locator('.reader-flow, .reader-toggle, .composer-layout-control').count(),
    0,
  )
  await page
    .getByRole('textbox', { name: 'Message', exact: true })
    .fill('Draft preserved while resizing the editor')
  const originalTextarea = await page
    .getByRole('textbox', { name: 'Message', exact: true })
    .elementHandle()
  assert.ok(
    (await page.locator('.timeline-row').count()) < 60,
    'Wide conversations must remain virtualized',
  )
  const wideMath = page.locator('.katex-display').last()
  assert.equal(
    await wideMath.evaluate((element) => element.scrollWidth > element.clientWidth),
    true,
    'Wide equations retain horizontal scrolling',
  )
  await wideMath.locator('.katex').click()
  await page.getByRole('dialog', { name: 'Equation preview', exact: true }).waitFor()
  await page.locator('.equation-preview .katex').click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Copy LaTeX with delimiters', exact: true }).click()
  assert.ok(
    (
      await page.evaluate(
        () => window.t3Requests.findLast((request) => request.method === 'copyText').params.text,
      )
    ).startsWith('$$\n'),
    'Preview copying preserves display-equation delimiters',
  )
  await page.getByRole('button', { name: 'Close preview', exact: true }).click()
  await page.screenshot({ path: `${evidence}/single-column-wide.png` })
  await page.setViewportSize({ width: 620, height: 900 })
  await page.locator('[data-reading-layout="one"] .transcript-list').waitFor()
  assert.equal(
    await page.getByRole('textbox', { name: 'Message', exact: true }).inputValue(),
    'Draft preserved while resizing the editor',
  )
  assert.equal(
    await originalTextarea.evaluate(
      (element) => element === document.querySelector('textarea[aria-label="Message"]'),
    ),
    true,
  )
  assert.equal(
    await page.locator('.reader-flow, .reader-toggle, .composer-layout-control').count(),
    0,
  )
  console.log(
    'PASS: virtualized single-column chat in wide/narrow editors, draft retention on resize, wide equation scrolling, preview and delimiter-aware copying',
  )
  // Protected native undo, enforced as a rule: while a draft restores, the message box is held
  // read-only and never disabled, because toggling `disabled` clears a live textarea's undo stack
  // (as when a periodic restore fails on a draft already in use). This mounts a box for a key the
  // view has never shown, with the restore delayed so the restoring state is certain; observing
  // read-only proves the path ran. The new box has no history yet, so this checks the rule, not a loss.
  await page.evaluate(() => {
    window.t3RestoreDelay = 400
    // The composer remounts per conversation, so watch every message box on the page, including the
    // one about to mount: a box born while restoring reveals itself when that attribute is removed.
    window.t3RestoreSeen = { disabled: false, readOnly: false }
    window.t3RestoreObserver = new MutationObserver((records) => {
      for (const record of records) {
        if (
          !(record.target instanceof HTMLTextAreaElement) ||
          record.target.getAttribute('aria-label') !== 'Message'
        )
          continue
        if (record.attributeName === 'disabled') window.t3RestoreSeen.disabled = true
        if (record.attributeName === 'readonly') window.t3RestoreSeen.readOnly = true
      }
    })
    window.t3RestoreObserver.observe(document.body, {
      subtree: true,
      attributes: true,
      attributeFilter: ['disabled', 'readonly'],
    })
    window.t3Replace({
      activeThreadId: 'thread-first-send',
      threads: [
        ...window.t3State.threads,
        { ...window.t3State.threads[0], id: 'thread-first-send', title: 'First send' },
      ],
    })
  })
  await page.waitForFunction(() =>
    window.t3Requests.some(
      (request) =>
        request.method === 'restoreComposerDraft' &&
        request.params.draftKey === 'thread-first-send',
    ),
  )
  await page.waitForTimeout(600) // past the 400ms restore delay
  await page.waitForFunction(
    () => {
      const field = document.querySelector('textarea[aria-label="Message"]')
      return !field.disabled && !field.readOnly
    },
    null,
    { timeout: 5000 },
  )
  const restoreSeen = await page.evaluate(() => {
    window.t3RestoreObserver.disconnect()
    window.t3RestoreDelay = 0
    return window.t3RestoreSeen
  })
  assert.equal(
    restoreSeen.disabled,
    false,
    "Restoring a draft key (a new chat's first send) must hold the field read-only, never toggle `disabled`, which clears a live textarea's undo stack",
  )
  assert.equal(
    restoreSeen.readOnly,
    true,
    'The restoring state must actually occur, or this check proves nothing',
  )
  console.log(
    'PASS: restoring a never-seen draft key holds the composer read-only and never disables it (protected native undo)',
  )
  const previewUrl = `http://127.0.0.1:${server.address().port}`
  const main = await browser.newPage({ viewport: { width: 920, height: 820 } })
  const side = await browser.newPage({ viewport: { width: 680, height: 820 } })
  for (const screen of [main, side]) {
    screen.on('pageerror', (error) => errors.push(error.message))
    await screen.goto(previewUrl)
    await screen.getByRole('textbox', { name: 'Message', exact: true }).waitFor()
  }
  const record = {
    version: 1,
    kind: 'thread',
    contextId: 'thread_side-one',
    threadId: 'side-one',
    environmentId: 'fixture',
    label: 'Check preview tabs',
    title: 'Check preview tabs',
  }

  await main.evaluate(setup, { record, activeThreadId: 'thread-one' })
  await side.evaluate(setup, { record, activeThreadId: record.threadId })
  const history = side.getByRole('button', { name: '2 earlier messages from the main chat' })
  await side.getByRole('button', { name: /Side chat of · Migrate/ }).waitFor()
  await history.waitFor()
  assert.equal(await history.getAttribute('aria-expanded'), 'false')
  await side.screenshot({ path: `${evidence}/side-chat-tab.png` })
  await history.click()
  await side.getByText('Migrate the T3 chat experience into VS Code.', { exact: true }).waitFor()
  await side.getByRole('button', { name: 'Add to main chat' }).click()
  await side.waitForFunction(() =>
    window.t3Requests.some((request) => request.method === 'addSideChatContext'),
  )
  // Forward the resulting event to the parent page as the editor provider does.
  const mainMessage = main.getByRole('textbox', { name: 'Message', exact: true })
  await main.getByRole('button', { name: 'Thread actions', exact: true }).click()
  const start = main.getByRole('menuitem', { name: 'Start side chat' })
  assert.equal(
    await start.getAttribute('title'),
    'Ask a side question while this thread keeps working.',
  )
  assert.equal(
    await start.evaluate((element) => element.parentElement.previousElementSibling?.textContent),
    'Duplicate thread',
  )
  await main.keyboard.press('Escape')
  await mainMessage.pressSequentially('/')
  await main.getByRole('option', { name: /\/side Ask a side question/ }).waitFor()
  await main.getByRole('option', { name: /\/btw Same as/ }).waitFor()
  await mainMessage.fill('')
  await mainMessage.pressSequentially('Use this')
  await main.evaluate(
    (currentRecord) =>
      window.postMessage(
        { event: 'insertSideChatContext', data: { draftKey: 'thread-one', record: currentRecord } },
        '*',
      ),
    record,
  )
  const chip = main.getByRole('button', { name: 'Side chat: Check preview tabs', exact: true })
  await chip.waitFor()
  const inserted = await mainMessage.inputValue()
  assert.match(inserted, /t3-context:\/\/v1\/thread\//)
  await main.screenshot({ path: `${evidence}/side-chat-chip.png` })
  await mainMessage.press('Control+z')
  assert.equal(await mainMessage.inputValue(), 'Use this')
  await chip.waitFor({ state: 'hidden' })
  await mainMessage.press('Control+y')
  assert.equal(await mainMessage.inputValue(), inserted)
  await chip.waitFor()
  await main.getByRole('button', { name: 'Send message', exact: true }).click()
  await main.waitForFunction(
    (currentRecord) =>
      window.t3Requests.some(
        (request) =>
          request.method === 'sendMessage' &&
          request.params.threadRecords?.[0]?.contextId === currentRecord.contextId,
      ),
    record,
  )
  await mainMessage.fill('')
  await mainMessage.pressSequentially('Read @check')
  const mention = main.getByRole('option', { name: /Check preview tabs Side chat · Working/ })
  await mention.waitFor()
  await main.screenshot({ path: `${evidence}/side-chat-mentions.png` })
  await mention.click()
  const mentioned = await mainMessage.inputValue()
  await mainMessage.press('Control+z')
  assert.equal(await mainMessage.inputValue(), 'Read @check')
  await mainMessage.press('Control+y')
  assert.equal(await mainMessage.inputValue(), mentioned)
  await main.evaluate((currentRecord) => {
    const sent = window.t3Fixtures.user
    window.t3Replace({
      transcript: [
        {
          ...sent,
          item: {
            ...sent.item,
            text: `Read [${currentRecord.title}](t3-context://v1/thread/${currentRecord.contextId})`,
            context: { version: 1, records: [currentRecord] },
          },
        },
      ],
    })
  }, record)
  await main.locator('.reply-reference').filter({ hasText: 'Check preview tabs' }).waitFor()
  await main.setViewportSize({ width: 420, height: 820 })
  await main.evaluate(() => {
    document.body.dataset.surface = 'sidebar'
    window.t3Replace({})
  })
  await main
    .getByRole('button', { name: 'Expand session of Migrate the T3 chat experience' })
    .click()
  await main.getByText('Side chat needs approval', { exact: true }).waitFor()
  const groups = await main
    .locator('.session-expanded-groups > details > summary')
    .evaluateAll((entries) => entries.slice(0, 3).map((entry) => entry.firstChild.textContent))
  assert.deepEqual(groups, ['Side chats', 'Subagents', 'Scheduled tasks'])
  await main.getByRole('button', { name: 'Check preview tabs', exact: true }).waitFor()
  await main.screenshot({ path: `${evidence}/side-chat-sessions.png` })
  console.log(
    'PASS: side-chat tab and inherited fold, side-chat slash menu, Add to main chat and @ mention undo/redo, sent reference, and Sessions grouping and approval badge.',
  )
  assert.deepEqual(errors, [])
  console.log(
    'PASS: configurable instant message rail, pagination, virtualized jumps, streaming read position, nested subagents/live hover cards/parent return, native frame bridge, interactive HTML, images, Mermaid, KaTeX and equation copying; markdown, collapsed work groups, tool details, diff, model catalog, modes, send, approvals, questions, narrow navigation, themes, virtualization, projectless first message, draft controls, folder selection, empty model catalog',
  )
  console.log(`Screenshots: ${evidence}`)
} finally {
  await browser.close()
  await new Promise((resolve) => server.close(resolve))
}
