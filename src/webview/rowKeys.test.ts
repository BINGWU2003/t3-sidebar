import test from 'node:test'
import assert from 'node:assert/strict'
import { keyedRows } from './rowKeys'

const keys = (rows: string[]) => keyedRows(rows, (label) => label).map((row) => row.key)
test('repeated labels have unique keys stable across unrelated insertions', () => {
  const original = keys(['check', '1:check', 'check'])
  assert.equal(new Set(original).size, original.length)
  assert.deepEqual(keys(['new', 'check', '1:check', 'check']).slice(1), original)
})
