import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'

export function evidenceDir(name: string) {
  return process.env.T3_VSCODE_UI_EVIDENCE ?? join(tmpdir(), name)
}

export function launchBrowser() {
  const executablePath =
    process.env.CHROMIUM_PATH ??
    [
      '/usr/bin/chromium',
      '/usr/bin/google-chrome',
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      ...[
        process.env.ProgramFiles,
        process.env['ProgramFiles(x86)'],
        process.env.LOCALAPPDATA,
      ].flatMap((root) =>
        root
          ? [
              join(root, 'Google/Chrome/Application/chrome.exe'),
              join(root, 'Microsoft/Edge/Application/msedge.exe'),
            ]
          : [],
      ),
    ].find((path) => existsSync(path))
  if (!executablePath || !existsSync(executablePath))
    throw new Error('Set CHROMIUM_PATH to a Chromium or Chrome executable.')
  return chromium.launch({ executablePath, headless: true, args: ['--no-sandbox'] })
}
