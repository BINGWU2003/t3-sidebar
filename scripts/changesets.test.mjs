import assert from 'node:assert/strict'
import test from 'node:test'
import { needsNote, parseNote } from './changesets.mjs'

test('product changes require a note, docs, tests and workflows alone do not', () => {
  assert.equal(
    needsNote([
      'src/host/file.test.ts',
      'docs/guide.md',
      '.github/workflows/check.yml',
      'scripts/verify-ui.mjs',
    ]),
    false,
  )
  assert.equal(needsNote(['src/host/file.test.ts', 'src/host/file.ts']), true)
  assert.equal(needsNote(['package.json']), true)
})
test('release notes require the extension, a semver bump and a categorized description', () => {
  const note = '---\n"t3-sidebar": minor\n---\n\n新增：支持主题切换'
  assert.deepEqual(parseNote(note), { category: '新增', summary: '支持主题切换' })
  for (const bad of ['minor', 't3-sidebar', '新增：', '支持主题切换'])
    assert.throws(() => parseNote(note.replace(bad, '')))
})
