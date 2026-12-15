import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'

const read = (path) => readFileSync(path, 'utf8').replaceAll('\r\n', '\n')
export function parseNote(text) {
  const match =
    /^---\n(?:"t3-sidebar"|'t3-sidebar'|t3-sidebar): (patch|minor|major)\n---\n\s*(新增|修复|其他)：([^\n]+)$/.exec(
      text.trim(),
    )
  assert(
    match && match[3].trim(),
    'Expected one t3-sidebar changeset with 新增：, 修复： or 其他： and a one-line description',
  )
  return { category: match[2], summary: match[3].trim() }
}
export function needsNote(files) {
  return files.some(
    (file) =>
      !/^(docs\/|\.github\/workflows\/|scripts\/|\.changeset\/|.*\.md$|.*\.test\.[cm]?[jt]sx?$)/.test(
        file,
      ),
  )
}
const noteFile = (file) => /^\.changeset\/[\w-]+\.md$/.test(file) && file !== '.changeset/README.md'
function run([mode, base, head]) {
  if (mode === 'check') {
    const diff = (...args) =>
      execFileSync(
        'git',
        ['diff', '--no-renames', '--name-only', '-z', ...args, base + '...' + head],
        { encoding: 'utf8' },
      )
        .split('\0')
        .filter(Boolean)
    const files = diff()
    if (files.includes('package.json')) {
      const ancestor = execFileSync('git', ['merge-base', base, head], { encoding: 'utf8' }).trim()
      const before = JSON.parse(
        execFileSync('git', ['show', ancestor + ':package.json'], { encoding: 'utf8' }),
      )
      const after = JSON.parse(read('package.json'))
      for (const key of ['version', 'preview'])
        assert.equal(after[key], before[key], 'Only the release PR may change ' + key)
    }
    const notes = diff('--diff-filter=A').filter(noteFile)
    assert(!needsNote(files) || notes.length, 'Add a changeset with pnpm exec changeset')
    for (const file of diff('--diff-filter=AM').filter(noteFile)) parseNote(read(file))
    return
  }
  assert.equal(mode, 'version')
  const notes = readdirSync('.changeset')
    .toSorted()
    .map((name) => '.changeset/' + name)
    .filter(noteFile)
    .map((file) => parseNote(read(file)))
  assert(notes.length)
  const previous = JSON.parse(read('package.json')).version
  execFileSync('pnpm', ['exec', 'changeset', 'version'], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  })
  const pkg = JSON.parse(read('package.json'))
  assert.notEqual(pkg.version, previous)
  pkg.preview = process.env.PREVIEW === 'true'
  writeFileSync('package.json', JSON.stringify(pkg, null, 2) + '\n')
  const sections = ['新增', '修复', '其他'].flatMap((category) => {
    const entries = notes
      .filter((note) => note.category === category)
      .map((note) => '- ' + note.summary)
    return entries.length ? ['### ' + category + '\n\n' + entries.join('\n')] : []
  })
  const [title, ...history] = read('CHANGELOG.md').split('\n')
  writeFileSync(
    'CHANGELOG.md',
    [title, '## ' + pkg.version, ...sections, history.join('\n').trim()].join('\n\n') + '\n',
  )
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  run(process.argv.slice(2))
