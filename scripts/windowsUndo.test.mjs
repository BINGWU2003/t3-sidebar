import assert from 'node:assert/strict'
import { test } from 'node:test'
import { windowsCode, windowsCommand } from './windowsUndo.mjs'

test('native Windows undo finds Code.exe even when the user installation is on another drive', () => {
  const code = 'D:\\Apps\\Microsoft VS Code\\Code.exe'
  const env = { PATH: 'C:\\Other;D:\\Apps\\Microsoft VS Code\\bin', LOCALAPPDATA: 'C:\\User' }
  assert.equal(
    windowsCode(env, (path) => path === code),
    code,
  )
  assert.equal(
    windowsCode({ ProgramFiles: 'C:\\Program Files' }, (path) => path.endsWith('.exe')),
    'C:\\Program Files\\Microsoft VS Code\\Code.exe',
  )
  assert.equal(
    windowsCode({ ...env, VSCODE_BIN: code }, (path) => path.endsWith('.exe')),
    code,
  )
  assert.throws(() => windowsCode({ VSCODE_BIN: code }, () => true), /Portable/)
  for (const path of ['code', 'C:\\Code\\bin\\code.cmd', 'Code.exe']) {
    assert.throws(
      () => windowsCode({ ...env, VSCODE_BIN: path }, (filePath) => filePath.endsWith('.exe')),
      /VSCODE_BIN/,
    )
  }
  assert.throws(() => windowsCode(env, () => false), /VSCODE_BIN/)
})

test('CreateProcess preserves literal arguments, Unicode, spaces and trailing backslashes', () => {
  assert.equal(
    windowsCommand('C:\\Code.exe', ['--extensionDevelopmentPath=D:\\a & b\\', 'D:\\测试']),
    '"C:\\Code.exe" "--extensionDevelopmentPath=D:\\a & b\\\\" "D:\\测试"',
  )
  assert.throws(() => windowsCommand('Code.exe', ['bad"argument']), /quote/)
})
