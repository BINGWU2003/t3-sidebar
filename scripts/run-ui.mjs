import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const home = mkdtempSync(join(tmpdir(), 't3-sidebar-ui-'))
try {
  for (const suite of ['ui.mjs', 'views.ts', 'selection-markdown.ts', 'worktrees.mjs']) {
    const script = 'scripts/verify-' + suite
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
