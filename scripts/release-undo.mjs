/** Linux release job. Use only its pinned CLI and a local provider with no credentials. */
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { chmod, copyFile, mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { delimiter, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { isolatedHome } from './isolatedHome.ts'

const home = await isolatedHome(['--base-dir', process.env.T3CODE_HOME])
const bin = join(process.env.RUNNER_TEMP, 'cli')
const cli = join(bin, 't3')
const peer = await mkdtemp(join(home, 'provider-'))
const env = {
  ...process.env,
  T3CODE_HOME: home,
  CODEX_HOME: peer,
  T3_VSCODE_TEST_MODEL: 'undo-fixture',
  PATH: [peer, bin, process.env.PATH].join(delimiter),
}
function node(...args) {
  execFileSync(process.execPath, args, { env, stdio: 'inherit' })
}

async function withServer(verify) {
  const child = spawn(
    cli,
    ['serve', '--base-dir', home, '--host', '127.0.0.1', '--port', '47777', '--no-browser'],
    { env, stdio: 'inherit' },
  )
  await once(child, 'spawn')
  const exited = once(child, 'exit')
  try {
    const deadline = Date.now() + 60_000
    async function waitUntilReady() {
      if (Date.now() >= deadline) throw new Error('Isolated T3 did not become ready in 60 seconds')
      if (child.exitCode !== null || child.signalCode)
        throw new Error('Isolated T3 exited during startup')
      const runtime = await readFile(join(home, 'userdata/server-runtime.json'), 'utf8')
        .then(JSON.parse)
        .catch(() => null)
      if (
        runtime?.pid &&
        runtime.origin === 'http://127.0.0.1:47777' &&
        (await fetch(runtime.origin, { method: 'HEAD', signal: AbortSignal.timeout(1000) }).catch(
          () => false,
        ))
      ) {
        // Allow the provider catalog to initialize before pairing.
        await delay(5000)
        verify()
        return
      }
      await delay(1000)
      return waitUntilReady()
    }
    await waitUntilReady()
  } finally {
    child.kill()
    const force = setTimeout(() => child.kill('SIGKILL'), 5000)
    await exited
    clearTimeout(force)
  }
}

try {
  const provider = join(peer, 'codex')
  await copyFile(join(import.meta.dirname, 'undo-provider.mjs'), provider)
  await chmod(provider, 0o755)
  const prepare = ['--import', 'tsx', 'scripts/prepare-rich-fixture.ts', '--base-dir', home]
  await withServer(() => node(...prepare))
  node(...prepare, '--seed')
  await withServer(() => node('scripts/verify-edh.mjs', '--base-dir', home, '--undo-only'))
  if (!(await stat(join(peer, 'undo-turns.log'))).size) throw new Error('No local provider turns')
} finally {
  await rm(peer, { recursive: true, force: true })
}
