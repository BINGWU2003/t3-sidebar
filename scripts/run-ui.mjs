import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const home = mkdtempSync(join(tmpdir(), 't3-sidebar-ui-'))
try {
  for (const script of [
    'scripts/e2e/cline-shell.mjs',
    'scripts/verify-ui.mjs',
    'scripts/verify-views.ts',
    'scripts/verify-selection-markdown.ts',
    'scripts/verify-worktrees.mjs',
  ]) {
    console.log('Running', script)
    const result = spawnSync(process.execPath, ['--import', 'tsx', script], {
      stdio: 'inherit',
      env: { ...process.env, T3CODE_HOME: home },
    })
    if (result.error) throw result.error
    if (result.status !== 0) {
      console.error(script, 'failed', result.signal ?? result.status)
      process.exitCode = result.status ?? 1
    }
  }
} finally {
  rmSync(home, { recursive: true, force: true })
}
