import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { resolve } from 'node:path'
import { launchBrowser } from '../testBrowser.ts'
import { openFooterPanel, openSidebarSubview } from './helpers.ts'

const script = await readFile(resolve('dist/webview.js'), 'utf8')
const initial = {
  revision: 1,
  phase: 'ready',
  home: '/tmp/t3-cline-shell',
  workspaceRoots: ['/tmp/t3-sidebar'],
  locale: 'en',
  appearance: { fontSizeInterface: 16, fontSizePrompt: 14, fontSizeCode: 13 },
  sidebarChat: false,
  environment: { environmentId: 'local', label: 'Local' },
  environments: {
    local: { label: 'Local', host: '127.0.0.1:3773' },
    rows: [
      {
        environmentId: 'remote-1',
        label: 'VPS-Tokyo',
        host: 'vps.example.dev',
        status: 'connected',
        expiresAt: null,
        ignored: false,
      },
    ],
    indicator: 'ok',
  },
  projects: [{ id: 'proj-1', title: 't3-sidebar', workspaceRoot: '/tmp/t3-sidebar' }],
  threads: [
    {
      id: 'thread-1',
      projectId: 'proj-1',
      title: 'Refactor sidebar UI',
      status: 'idle',
      runtimeMode: 'approval-required',
      interactionMode: 'default',
      pinned: false,
      activeRunId: null,
      branch: 'feat/ui-refactor',
      createdAt: '2026-12-15T10:00:00.000Z',
      updatedAt: '2026-12-15T14:00:00.000Z',
      archived: false,
      hasUserMessage: true,
      pendingRuntimeRequest: null,
      modelSelection: { instanceId: 'claude', model: 'claude-sonnet' },
    },
  ],
  providers: [],
  favoriteModels: [],
  draft: {
    projectId: 'proj-1',
    workspaceRoot: '/tmp/t3-sidebar',
    supportsNoProject: false,
    modelSelection: null,
    runtimeMode: 'approval-required',
    interactionMode: 'default',
  },
  worktrees: {
    loading: false,
    items: [
      {
        id: 'wt-1',
        projectId: 'proj-1',
        path: '/tmp/t3-sidebar',
        branch: 'feat/ui-refactor',
        root: true,
        openInWindow: true,
        missing: false,
        active: true,
        threadIds: ['thread-1'],
      },
    ],
    branches: [],
    settings: [],
    preparations: [],
  },
  contextUsage: {
    usedTokens: 48_200,
    maxTokens: 200_000,
    updatedAt: '2026-12-15T14:00:00.000Z',
  },
  transcript: [
    {
      key: 'u-1',
      item: {
        id: 'u-1',
        type: 'user_message',
        status: 'completed',
        text: 'Refactor the sidebar to match Cline patterns.',
        attachments: [],
        createdAt: '2026-12-15T14:00:00.000Z',
        updatedAt: '2026-12-15T14:00:00.000Z',
      },
    },
  ],
  pending: { approvals: [], userInputs: [], secrets: [] },
  history: { hasMore: false, loading: false, error: null },
  threadLoading: false,
  sending: false,
}

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8" /></head>
<body class="vscode-dark" data-surface="sidebar">
<div id="root"></div>
<script>
  window.t3State = ${JSON.stringify(initial)};
  window.t3Requests = [];
  window.t3Replace = (patch) => {
    window.t3State = { ...window.t3State, ...patch, revision: (window.t3State.revision || 0) + 1 };
    window.postMessage({ event: 'stateChanged', data: window.t3State }, '*');
  };
  window.acquireVsCodeApi = () => ({
    getState: () => undefined,
    setState: () => {},
    postMessage: (msg) => {
      window.t3Requests.push(msg);
      if (msg.method === 'preferences') {
        if(msg.params?.key==='language')window.language=msg.params.value;
        window.postMessage({id:msg.id,result:{language:{value:window.language||'auto',choices:['auto','en','zh-CN']}}},'*');
        return;
      }
      if (msg.method === 'getState') {
        window.postMessage({ id: msg.id, result: window.t3State }, '*');
        return;
      }
      if (msg.method === 'restoreComposerDraft') {
        window.postMessage({ id: msg.id, result: { draft: { text: '', contexts: [] } } }, '*');
        return;
      }
      if (msg.method === 'selectThread') {
        window.t3State = { ...window.t3State, sidebarChat: true, activeThreadId: msg.params.threadId, revision: window.t3State.revision + 1 };
        window.postMessage({ id: msg.id, result: window.t3State }, '*');
        return;
      }
      window.postMessage({ id: msg.id, result: window.t3State }, '*');
    },
  });
</script>
<script src="/webview.js"></script>
</body></html>`

const server = createServer((req, res) => {
  if (req.url === '/webview.js') {
    res.writeHead(200, { 'content-type': 'application/javascript; charset=utf-8' })
    res.end(script)
    return
  }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
  res.end(html)
})

await new Promise((resolveListen) => server.listen(0, '127.0.0.1', resolveListen))
const browser = await launchBrowser()
const errors = []

try {
  const page = await browser.newPage({ viewport: { width: 380, height: 780 } })
  page.on('pageerror', (error) => {
    errors.push(error.message)
    console.error('PAGEERROR:', error)
  })
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.error('CONSOLE:', msg.text())
  })
  await page.goto(`http://127.0.0.1:${server.address().port}/`)

  // 1. Default Welcome surface with Recent Sessions preview & quick Worktree chip
  await page.getByTestId('welcome-section').waitFor({ state: 'visible' })
  await page.getByTestId('welcome-worktree-chip').waitFor({ state: 'visible' })
  await page.getByTestId('welcome-recent-thread-1').waitFor({ state: 'visible' })

  // 2. Unified Navbar switches across full-panel subviews
  await openSidebarSubview(page, 'history')
  await page.getByTestId('history-subview').waitFor({ state: 'visible' })
  await openSidebarSubview(page, 'worktrees')
  await page.getByTestId('worktrees-subview').waitFor({ state: 'visible' })
  await openSidebarSubview(page, 'tasks')
  await page.getByTestId('tasks-subview').waitFor({ state: 'visible' })

  // 3. Slim Footer opens Environments & Usage directly on requested segment
  await openFooterPanel(page, 'usage')
  await openFooterPanel(page, 'machines')
  await page.getByTestId('env-usage-view').getByTestId('view-header-done').click()
  await page.getByTestId('welcome-section').waitFor({ state: 'visible' })

  // 4. Selecting recent session enters Chat with collapsible TaskHeader + Context meter
  await page.getByTestId('welcome-recent-thread-1').click()
  await page.getByTestId('task-header').waitFor({ state: 'visible' })
  assert.match((await page.getByTestId('task-header-context').textContent()) ?? '', /48k \/ 200k/)
  await page.getByTestId('task-header-details').waitFor({ state: 'visible' })
  await page.getByTestId('task-header-toggle').click()
  await page.getByTestId('task-header-details').waitFor({ state: 'hidden' })
  await page.getByTestId('task-header-toggle').click()
  await page.getByTestId('task-header-details').waitFor({ state: 'visible' })

  // 5. Responsive check: zero horizontal overflow in narrow sidebar and wide editor tab
  for (const width of [320, 380, 760]) {
    await page.setViewportSize({ width, height: 780 })
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    )
    assert.ok(overflow <= 0, `Horizontal overflow at ${width}px: ${overflow}`)
  }

  // A native host supplies commands and needs neither an in-webview navbar nor a footer.
  await page.evaluate(() => {
    document.body.dataset.nativeNavigation = 'true'
    window.t3Replace({})
  })
  await page.getByTestId('app-navbar').waitFor({ state: 'detached' })
  assert.equal(await page.getByTestId('status-footer').count(), 0)
  const input = page.locator('.composer-box textarea')
  await input.fill('preserve my draft')
  const original = await input.elementHandle()
  const nativeCommand = (action) =>
    page.evaluate((data) => window.postMessage({ event: 'sidebarAction', data }, '*'), action)
  await page.locator('.composer-add').click()
  await page.locator('.composer-formatting:popover-open').waitFor()
  await nativeCommand('settings')
  await page.locator('.composer-formatting:popover-open').waitFor({ state: 'hidden' })
  await page.getByLabel('Language').selectOption('zh-CN')
  await page.waitForFunction(() => window.language === 'zh-CN')
  await nativeCommand('tasks')
  await page.getByLabel('Task scope').selectOption('chat')
  await nativeCommand('worktrees')
  await page.getByTestId('worktrees-subview').waitFor()
  await nativeCommand('environments')
  await page.getByTestId('env-machines-panel').waitFor()
  await page.getByTestId('env-usage-view').getByTestId('view-header-done').click()
  assert.equal(
    await original.evaluate((el) => el === document.querySelector('.composer-box textarea')),
    true,
  )
  assert.equal(await input.inputValue(), 'preserve my draft')
  assert.deepEqual(errors, [])
  console.log(
    'PASS: Cline Chat-first shell, Welcome preview, Navbar subviews, TaskHeader context bar, Footer navigation and responsive widths.',
  )
} finally {
  await browser.close()
  await new Promise((resolveClose) => server.close(resolveClose))
}
