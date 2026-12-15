/** Every contributed command must be registered, or it appears in the palette and fails when chosen. */
import ts from 'typescript'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

function registrations(source) {
  const file = ts.createSourceFile('commands.ts', source, ts.ScriptTarget.Latest)
  const names = []
  function visit(node) {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.name.text === 'registerCommand' &&
      node.arguments[0] &&
      ts.isStringLiteralLike(node.arguments[0])
    )
      names.push(node.arguments[0].text)
    ts.forEachChild(node, visit)
  }
  visit(file)
  return names
}
test('Registration parsing preserves duplicates across quotes and line breaks', () => {
  assert.deepEqual(
    registrations(`commands.registerCommand(
    'example', handler)
    commands.registerCommand("example", handler)
    // commands.registerCommand('ignored')`),
    ['example', 'example'],
  )
})

const root = new URL('../', import.meta.url)
const manifest = JSON.parse(await readFile(new URL('package.json', root), 'utf8'))
// Environment commands register from their own module.
const source = (
  await Promise.all(
    ['src/extension.ts', 'src/host/environmentCommands.ts'].map((file) =>
      readFile(new URL(file, root), 'utf8'),
    ),
  )
).join('\n')

test('Contributed commands are registered, including the usage refresh', () => {
  const declared = manifest.contributes.commands.map((command) => command.command)
  const registered = registrations(source)
  // Only this direction is a defect: a command invoked in code need not be in the palette, but a
  // palette entry with no handler fails when chosen.
  for (const command of declared)
    assert.ok(registered.includes(command), `${command} is in the palette but never registered`)
  // Refreshing the meters is distinct from choosing which account the status bar shows.
  assert.ok(declared.includes('t3-sidebar.refreshUsage'))
  assert.ok(declared.includes('t3-sidebar.configureUsage'))
})

test('Each command is registered once; a duplicate fails extension activation', () => {
  const registered = registrations(source)
  const duplicates = registered.filter((command, index) => registered.indexOf(command) !== index)
  assert.deepEqual(duplicates, [])
})

test('Each command is declared once in the manifest', () => {
  const declared = manifest.contributes.commands.map((command) => command.command)
  assert.deepEqual(
    declared.filter((command, index) => declared.indexOf(command) !== index),
    [],
  )
})

test('T3 Sidebar can be installed alongside T3 VSCode without claiming its shortcuts or resources', () => {
  assert.equal(manifest.publisher + '.' + manifest.name, 'BINGWU2003.t3-sidebar')
  const c = manifest.contributes
  assert.ok(c.commands.every(({ command }) => command.startsWith('t3-sidebar.')))
  assert.ok(
    c.configuration.every(({ properties }) =>
      Object.keys(properties).every((key) => key.startsWith('t3-sidebar.')),
    ),
  )
  assert.ok(c.viewsContainers.activitybar.every(({ id }) => id !== 't3-sidebar'))
  assert.deepEqual(
    Object.values(c.views)
      .flat()
      .map(({ id }) => id),
    ['t3-sidebar.sessions'],
  )
  assert.ok(
    c.customEditors.every(
      ({ viewType, selector }) =>
        viewType.startsWith('t3-sidebar.') &&
        selector.every(({ filenamePattern }) => filenamePattern !== '*.t3-session'),
    ),
  )
  assert.deepEqual(c.keybindings, [
    {
      key: 'ctrl+alt+l',
      command: 't3-sidebar.insertReference',
      when: 'editorTextFocus && resourceScheme == file',
      args: { omitCursorLine: true },
    },
  ])
})
