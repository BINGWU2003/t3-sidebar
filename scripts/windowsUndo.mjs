import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join, win32 } from 'node:path'
import { fileURLToPath } from 'node:url'

export function windowsCode(env = process.env, exists = existsSync) {
  const roots = [
    env.LOCALAPPDATA && win32.join(env.LOCALAPPDATA, 'Programs'),
    env.ProgramFiles,
    env['ProgramFiles(x86)'],
  ].filter(Boolean)
  const bins = (env.PATH ?? '').split(';').filter((bin) => /[\\/]bin[\\/]?$/i.test(bin))
  const candidates = env.VSCODE_BIN
    ? [env.VSCODE_BIN]
    : [
        ...roots.map((root) => win32.join(root, 'Microsoft VS Code', 'Code.exe')),
        ...bins.map((bin) => win32.resolve(bin, '..', 'Code.exe')),
      ]
  const found = candidates.find(
    (path) => win32.isAbsolute(path) && /\.exe$/i.test(path) && exists(path),
  )
  if (!found) throw new Error('Set VSCODE_BIN to the full path of Code.exe.')
  if (exists(win32.join(win32.dirname(found), 'data'))) {
    throw new Error(
      'Portable VS Code can override test profile isolation. Set VSCODE_BIN to an installed Code.exe.',
    )
  }
  return found
}

function windowsPowerShell(script, env, stdio) {
  return spawn(
    join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe'),
    [
      '-NoProfile',
      '-NonInteractive',
      '-STA',
      '-File',
      fileURLToPath(new URL(script, import.meta.url)),
    ],
    { windowsHide: true, stdio, env },
  )
}

export function windowsCommand(code, args) {
  // The command goes directly to CreateProcessW, never through cmd or PowerShell parsing.
  return [code, ...args]
    .map((arg) => {
      if (arg.includes('"')) throw new Error('Unexpected quote in Code argument')
      return '"' + arg.replace(/\\+$/, (tail) => tail + tail) + '"'
    })
    .join(' ')
}

export function launchWindowsUndo(code, args, environment) {
  const command = windowsCommand(code, args)
  const env = {
    ...environment,
    VSCODE_BIN: code,
    T3_UNDO_COMMAND: command,
    T3_UNDO_PARENT: String(process.pid),
  }
  for (const key of Object.keys(env)) if (key.toUpperCase() === 'VSCODE_PORTABLE') delete env[key]
  return windowsPowerShell('./windowsUndo.ps1', env, ['ignore', 'pipe', 'pipe'])
}

export async function withNativeImage(home, paste) {
  const helper =
    process.platform === 'darwin'
      ? spawn(
          '/usr/bin/swift',
          [
            fileURLToPath(new URL('./macClipboard.swift', import.meta.url)),
            join(home, 'clipboard-fixture.png'),
          ],
          { stdio: ['pipe', 'pipe', 'inherit'] },
        )
      : windowsPowerShell(
          './windowsUndoClipboard.ps1',
          { ...process.env, T3_UNDO_PNG: join(home, 'clipboard-fixture.png') },
          ['pipe', 'pipe', 'inherit'],
        )
  const done = new Promise((resolve, reject) => {
    helper.once('error', reject)
    helper.once('close', (code) =>
      code === 0 ? resolve() : reject(new Error('Clipboard helper failed: ' + code)),
    )
  })
  try {
    const ready = new Promise((resolve) =>
      helper.stdout.once('data', (data) => resolve(data.toString().trim())),
    )
    if ((await Promise.race([ready, done])) !== 'ready')
      throw new Error('Clipboard helper did not start')
    await paste()
  } finally {
    helper.stdin.end('\n')
    await done
  }
}
