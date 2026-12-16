import { spawnSync } from 'node:child_process'
import { globSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { browserPath } from './testBrowser.ts'

const [, , suite, ...args] = process.argv
const root = join(import.meta.dirname, '..')
const home = mkdtempSync(join(tmpdir(), 't3-sidebar-tests-'))

function run(command, options, keepGoing = false) {
  const result = spawnSync(command, options, {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, T3CODE_HOME: home },
  })
  if (result.error) throw result.error
  if (result.status !== 0) {
    const message = options.slice(0, 3).join(' ') + ' failed: ' + (result.signal ?? result.status)
    if (!keepGoing) throw new Error(message)
    console.error(message)
    process.exitCode = result.status ?? 1
  }
}

function unit() {
  browserPath()
  run('git', ['--version'])
  const files = [
    'src/host/*.test.ts',
    'src/shared/*.test.ts',
    'src/webview/*.test.ts',
    'scripts/*.test.mjs',
  ].flatMap((pattern) => {
    const matches = globSync(pattern, { cwd: root })
    if (!matches.length) throw new Error('No tests found for ' + pattern)
    return matches.toSorted()
  })
  run(process.execPath, ['--import', 'tsx', '--test', ...args, ...files])
}

function webview(watch = false) {
  run(process.execPath, [
    join(root, 'node_modules/vitest/vitest.mjs'),
    watch ? 'watch' : 'run',
    ...args,
  ])
}

function ui() {
  browserPath()
  for (const script of [
    'scripts/e2e/cline-shell.mjs',
    'scripts/verify-ui.mjs',
    'scripts/verify-views.ts',
    'scripts/verify-selection-markdown.ts',
    'scripts/verify-worktrees.mjs',
  ]) {
    console.log('Running', script)
    run(process.execPath, ['--import', 'tsx', script], true)
  }
}

try {
  if (suite === 'unit') unit()
  else if (suite === 'webview') webview()
  else if (suite === 'watch') webview(true)
  else if (suite === 'ui') ui()
  else if (suite === 'check' || suite === 'all') {
    const pnpm = process.env.npm_execpath
    if (!pnpm) throw new Error('Run pnpm check or pnpm check:all')
    const task = (step) =>
      /\.[cm]?js$/i.test(pnpm)
        ? run(process.execPath, [pnpm, 'run', step])
        : run(pnpm, ['run', step])
    for (const step of ['format:check', 'lint', 'boundaries', 'docs:check', 'typecheck']) task(step)
    unit()
    webview()
    task('build')
    if (suite === 'all') ui()
  } else throw new Error('Unknown test suite: ' + suite)
} finally {
  rmSync(home, { recursive: true, force: true, maxRetries: 5 })
}
