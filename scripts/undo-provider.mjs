#!/usr/bin/env node
// A local Codex stdio peer for the isolated native UI suite. Never executes prompts.
import { randomUUID } from 'node:crypto'
import { createInterface } from 'node:readline'
import { appendFileSync } from 'node:fs'
import { join } from 'node:path'

const model = 'undo-fixture'
if (process.argv.includes('--version') || process.argv.includes('-V')) {
  console.log('codex-cli 0.177.4')
  process.exit(0)
}
if (!process.argv.includes('app-server') || !process.env.CODEX_HOME) process.exit(1)
const send = (message) => process.stdout.write(JSON.stringify(message) + '\n')
const pending = new Map()
const now = () => Math.floor(Date.now() / 1000)
function session(params) {
  const id = params.threadId ?? randomUUID()
  const cwd = params.cwd ?? process.cwd()
  const thread = {
    id,
    sessionId: id,
    preview: '',
    ephemeral: false,
    modelProvider: 'openai',
    createdAt: now(),
    updatedAt: now(),
    recencyAt: now(),
    status: { type: 'idle' },
    path: null,
    cwd,
    cliVersion: '0.177.4',
    source: 'vscode',
    agentNickname: null,
    agentRole: null,
    gitInfo: null,
    name: null,
    turns: [],
    forkedFromId: null,
    parentThreadId: null,
    threadSource: null,
    projectId: null,
    historyMode: 'legacy',
    extra: null,
    canAcceptDirectInput: true,
  }
  return {
    thread,
    model,
    modelProvider: 'openai',
    cwd,
    approvalPolicy: 'never',
    approvalsReviewer: 'user',
    sandbox: { type: 'readOnly' },
    reasoningEffort: 'low',
    serviceTier: null,
    instructionSources: [],
    runtimeWorkspaceRoots: [cwd],
    activePermissionProfile: null,
    multiAgentMode: 'explicitRequestOnly',
  }
}
function handle({ id, method, params = {} }) {
  if (id === undefined) return undefined
  const reply = (result) => send({ id, result })
  switch (method) {
    case 'initialize':
      return reply({
        userAgent: 'codex-cli/0.177.4',
        codexHome: process.env.CODEX_HOME,
        platformFamily: 'unix',
        platformOs: 'linux',
      })
    case 'account/read':
      return reply({ account: { type: 'apiKey' }, requiresOpenaiAuth: false })
    case 'model/list':
      return reply({
        data: [
          {
            id: model,
            model,
            displayName: 'Undo fixture',
            description: 'Local deterministic response',
            hidden: false,
            isDefault: true,
            supportedReasoningEfforts: [{ reasoningEffort: 'low', description: 'Low' }],
            defaultReasoningEffort: 'low',
            inputModalities: ['text', 'image'],
            supportsPersonality: false,
            upgrade: null,
            availabilityNux: null,
          },
        ],
        nextCursor: null,
      })
    case 'skills/list':
    case 'thread/list':
      return reply({ data: [], nextCursor: null })
    case 'thread/start':
    case 'thread/resume':
    case 'thread/read':
    case 'thread/fork':
      return reply(session(params))
    case 'turn/start': {
      const { threadId } = params
      const turn = {
        id: randomUUID(),
        items: [],
        itemsView: 'notLoaded',
        error: null,
        status: 'inProgress',
        startedAt: now(),
        completedAt: null,
        durationMs: null,
      }
      const notify = (event, data) =>
        send({ jsonrpc: '2.0', method: event, params: { threadId, ...data } })
      reply({ turn })
      notify('turn/started', { turn })
      const finish = (status) => {
        pending.delete(turn.id)
        if (status === 'completed') {
          const item = {
            type: 'agentMessage',
            id: randomUUID(),
            text: 'OK',
            phase: 'final_answer',
            memoryCitation: null,
          }
          notify('item/started', { turnId: turn.id, item: { ...item, text: '' } })
          notify('item/agentMessage/delta', { turnId: turn.id, itemId: item.id, delta: item.text })
          notify('item/completed', { turnId: turn.id, item })
        }
        notify('turn/completed', { turn: { ...turn, status, completedAt: now() } })
      }
      const timer = setTimeout(() => finish('completed'), 600)
      pending.set(turn.id, () => {
        clearTimeout(timer)
        finish('interrupted')
      })
      appendFileSync(join(process.env.CODEX_HOME, 'undo-turns.log'), 'turn\n')
      return undefined
    }
    case 'turn/interrupt':
      reply({})
      pending.get(params.turnId)?.()
      return undefined
    default:
      return send({ id, error: { code: -32601, message: 'Unsupported fixture method: ' + method } })
  }
}
createInterface({ input: process.stdin }).on('line', (line) => handle(JSON.parse(line)))
