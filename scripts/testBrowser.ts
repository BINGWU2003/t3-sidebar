import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'

export function evidenceDir(name: string) {
  return process.env.T3_VSCODE_UI_EVIDENCE ?? join(tmpdir(), name)
}

export function browserPath(path = process.env.CHROMIUM_PATH ?? chromium.executablePath()) {
  if (!path || !existsSync(path))
    throw new Error(
      'Chromium missing at ' +
        path +
        '. Run pnpm test:install or set CHROMIUM_PATH to an executable.',
    )
  return path
}

export function launchBrowser() {
  return chromium.launch({ executablePath: browserPath(), headless: true, args: ['--no-sandbox'] })
}
