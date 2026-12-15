import test from 'node:test'
import assert from 'node:assert/strict'
import {
  remarkEnableLeadingWhitespace,
  remarkKeepLeadingWhitespace,
} from 't3-sdk/shared/markdownLeadingWhitespace'

import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkGfm from 'remark-gfm'
/** The text of every span the plugin adds for typed line-start whitespace. */
function kept(text: string, enabled: boolean): string[] {
  const processor = unified().use(remarkParse).use(remarkGfm)
  if (enabled) processor.use(remarkEnableLeadingWhitespace)
  processor.use(remarkKeepLeadingWhitespace)
  const out: string[] = []
  const walk = (node: any) => {
    if (node.data?.hProperties && 'dataLeadingWhitespace' in node.data.hProperties)
      out.push(node.children?.[0]?.value ?? node.value)
    for (const child of node.children ?? []) walk(child)
  }
  walk(processor.runSync(processor.parse(text), text))
  return out
}

test('sent messages keep spaces typed at the start of a line', () => {
  assert.deepEqual(kept('   Plan\nnext', true), ['   '])
  assert.deepEqual(kept('Plan\n            Deep\n                        Deeper', true), [
    '            ',
    '                        ',
  ])
})

test("replies keep CommonMark's reading and drop line-start spaces", () => {
  assert.deepEqual(kept('   Plan\n   next', false), [])
})
