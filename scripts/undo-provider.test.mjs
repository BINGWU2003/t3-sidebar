import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

test('native undo provider advertises only the fixture and answers locally without login', (t) => {
  const home = mkdtempSync(join(tmpdir(), 't3-undo-peer-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const result = spawnSync(
    process.execPath,
    [fileURLToPath(new URL('./undo-provider.mjs', import.meta.url)), 'app-server'],
    {
      env: { CODEX_HOME: home },
      encoding: 'utf8',
      timeout: 10000,
      input: [
        { id: 1, method: 'model/list' },
        { id: 2, method: 'turn/start', params: { threadId: 'test' } },
      ]
        .map((request) => JSON.stringify(request) + '\n')
        .join(''),
    },
  )
  assert.equal(result.status, 0, result.stderr)
  const events = result.stdout
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))
  assert.deepEqual(
    events[0].result.data.map((entry) => entry.model),
    ['undo-fixture'],
  )
  assert.equal(events.find((event) => event.method === 'item/completed').params.item.text, 'OK')
  assert.equal(events.at(-1).params.turn.status, 'completed')
  assert.equal(readFileSync(join(home, 'undo-turns.log'), 'utf8'), 'turn\n')
})
