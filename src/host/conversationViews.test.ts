import test from 'node:test'
import assert from 'node:assert/strict'
import { ConversationViews } from './views/conversationViews.js'
import { SessionOperations } from './sessions/operations.js'

test('Only explicit takeover changes a live writer, and stale writes are refused', () => {
  const transfers: string[][] = []
  const views = new ConversationViews((...args) => transfers.push(args))
  views.sync(
    new Map([
      ['sidebar', 'A'],
      ['editor', 'A'],
      ['other', 'B'],
    ]),
  )
  const first = views.access('sidebar')!.epoch
  assert.equal(views.access('editor')?.readOnly, true)
  assert.equal(views.access('other')?.readOnly, false)
  for (const method of [
    'sendMessage',
    'interrupt',
    'respondToRequest',
    'queueAction',
    'saveComposerDraft',
  ] as const)
    assert.throws(() => views.validate('editor', method, { threadId: 'A' }, first))
  views.take('A', 'editor', first)
  assert.deepEqual(transfers, [['A', 'sidebar', 'editor']])
  assert.throws(() => views.validate('sidebar', 'sendMessage', { threadId: 'A' }, first))
  assert.throws(() => views.take('A', 'sidebar', first))
  views.sync(
    new Map([
      ['sidebar', 'A'],
      ['editor', 'B'],
      ['other', 'B'],
    ]),
  )
  assert.equal(views.writer('B'), 'other')
  assert.equal(views.writer('A'), 'sidebar')
  assert.throws(() => views.validate('sidebar', 'saveComposerDraft', { draftKey: 'A' }, first))
})
test('Failed transfer leaves the original writer in control', () => {
  const views = new ConversationViews(() => {
    throw new Error('Uploading')
  })
  views.sync(
    new Map([
      ['sidebar', 'A'],
      ['tab', 'A'],
    ]),
  )
  assert.throws(() => views.take('A', 'tab', views.access('tab')?.epoch), /Uploading/)
  assert.equal(views.writer('A'), 'sidebar')
})
test('Duplicate sends and approvals share one operation, errors allow a retry', async () => {
  const ops = new SessionOperations<number>()
  let calls = 0
  const send = async () => ++calls
  assert.deepEqual(await Promise.all([ops.run('one', send), ops.run('one', send)]), [1, 1])
  assert.equal(await ops.run('one', send), 1)
  await assert.rejects(
    ops.run('two', async () => {
      throw new Error('offline')
    }),
  )
  assert.equal(await ops.run('two', send), 2)
})

import { viewsHarness } from './testing/fakeTransport.js'
test('Detached drafts, selection, handoff and workspace navigation survive a round trip', async (t) => {
  let saved: string | undefined
  const { host } = await viewsHarness({
    sidebarNavigation: {
      read: () => saved,
      save: (_, id) => {
        saved = id
      },
    },
  })
  t.after(() => host.dispose())
  assert.equal(host.snapshot().sidebarChat, false)
  await host.selectThread('first')
  assert.equal(saved, 'first')
  host.saveComposerDraft('first', { text: 'keep me', contexts: [] }, { start: 2, end: 4 })
  await host.showSessions()
  assert.equal(saved, undefined)
  host.registerView('editor')
  await host.selectThread('first', 'editor')
  const recovered = await host.restoreComposerDraft('first', 'editor')
  assert.equal(recovered.draft.text, 'keep me')
  assert.deepEqual(recovered.selection, { start: 2, end: 4 })
  await host.selectThread('first')
  const prior = host.snapshot().access!
  assert.equal(prior.readOnly, true)
  await host.takeConversation('sidebar', 'first', prior.epoch)
  assert.equal(host.snapshot('editor').access?.readOnly, true)
  assert.equal((await host.restoreComposerDraft('first')).draft.text, 'keep me')
  await assert.rejects(host.takeConversation('editor', 'first', prior.epoch))
  await host.selectThread('second', 'editor')
  assert.equal(host.snapshot().activeThreadId, 'first')
  assert.equal(host.snapshot('editor').access?.readOnly, false)
})

test('A missing saved session returns to Sessions once archive lookup completes', async (t) => {
  let saved: string | undefined = 'gone'
  const { host } = await viewsHarness({
    sidebarNavigation: {
      read: () => saved,
      save: (_, id) => {
        saved = id
      },
    },
  })
  t.after(() => host.dispose())
  await host.loadArchive()
  assert.equal(host.snapshot().sidebarChat, false)
  assert.equal(saved, undefined)
})

test('A queued action must still own the session when it reaches the head of the queue', async (t) => {
  const { host } = await viewsHarness({
    sidebarNavigation: { read: () => undefined, save: () => {} },
  })
  t.after(() => host.dispose())
  await host.selectThread('first')
  host.registerView('peer')
  await host.selectThread('first', 'peer')
  const epoch = host.snapshot().access!.epoch
  const transfer = host.takeConversation('peer', 'first', epoch)
  const send = host.guardRequest(
    () => host.conversations.validate('sidebar', 'sendMessage', { threadId: 'first' }, epoch),
    () => host.sendMessage('stale', 'first'),
  )
  await transfer
  await assert.rejects(send, /read-only/)
})

test('Sessions and bound conversations reject delayed unbound sends', async (t) => {
  const { host } = await viewsHarness({
    sidebarNavigation: { read: () => undefined, save: () => {} },
  })
  t.after(() => host.dispose())
  assert.throws(() => host.assertSendTarget('sidebar', undefined))
  await host.selectThread('second')
  assert.throws(() => host.assertSendTarget('sidebar', undefined))
  assert.throws(() => host.assertSendTarget('sidebar', 'first'))
  host.assertSendTarget('sidebar', 'second')
})

test('An untouched thread survives while a read-only editor displays it and closes with its last view', async (t) => {
  const { host, client } = await viewsHarness({
    sidebarNavigation: { read: () => undefined, save: () => {} },
  })
  t.after(() => host.dispose())
  await host.newSidebarChat()
  const id = host.snapshot().activeThreadId
  assert.ok(id)
  await host.restoreComposerDraft(id)
  host.registerView('editor', 'sidebar', false)
  await host.selectThread(id, 'editor')
  assert.equal(host.snapshot('editor').access?.readOnly, true)
  await host.showSessions()
  assert.equal(host.snapshot('editor').activeThreadId, id)
  assert.equal(host.snapshot('editor').access?.readOnly, false)
  assert.ok(client.shell.threads.some((thread) => thread.id === id))
  await host.removeView('editor')
  assert.ok(!client.shell.threads.some((thread) => thread.id === id))
})
