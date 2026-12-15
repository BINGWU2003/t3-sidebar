import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { isolatedHome } from './isolatedHome.ts'

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'sidebar checks '))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  return root
}

test('Markdown checks local paths, reference images and duplicate heading anchors', (t) => {
  const cwd = fixture(t)
  execFileSync('git', ['init', '--quiet'], { cwd })
  const check = () =>
    spawnSync(process.execPath, [fileURLToPath(new URL('./check-docs.mjs', import.meta.url))], {
      cwd,
      encoding: 'utf8',
    })
  writeFileSync(join(cwd, 'guide page.md'), '# Setup\n\n# Setup\n')
  writeFileSync(
    join(cwd, 'README.md'),
    '[guide](guide%20page.md#setup-1)\n\n`[example](missing.md)`\n',
  )
  const ok = check()
  assert.equal(ok.status, 0, ok.stderr)
  writeFileSync(
    join(cwd, 'README.md'),
    '[bad](guide%20page.md#unknown)\n\n![logo][icon]\n\n[icon]: missing.png\n',
  )
  const bad = check()
  assert.equal(bad.status, 1)
  assert.match(bad.stderr, /missing heading/)
  assert.match(bad.stderr, /missing local file missing.png/)
})

test('Live checks require an explicit home and reject nested normal data on this OS', async (t) => {
  await assert.rejects(isolatedHome([]), /--base-dir/)
  const root = fixture(t)
  const child = join(root, '.t3', 'nested')
  mkdirSync(child, { recursive: true })
  const result = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      "import { isolatedHome } from './scripts/isolatedHome.ts'; await isolatedHome(['--base-dir',process.env.TEST_CHILD])",
    ],
    { env: { ...process.env, HOME: root, USERPROFILE: root, TEST_CHILD: child }, encoding: 'utf8' },
  )
  assert.equal(result.status, 1)
  assert.match(result.stderr, /Never verify against normal T3 data/)
  assert.ok(await isolatedHome(['--base-dir', root]))
})
