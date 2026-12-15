import assert from 'node:assert/strict'
import test from 'node:test'
import { EN_MESSAGES, ZH_CN_MESSAGES, resolveLocale, t, type MessageKey } from './i18n.js'

test('resolveLocale honors explicit preference and falls back to host language', () => {
  assert.equal(resolveLocale('zh-CN', 'en'), 'zh-CN')
  assert.equal(resolveLocale('en', 'zh-cn'), 'en')
  assert.equal(resolveLocale('auto', 'zh-cn'), 'zh-CN')
  assert.equal(resolveLocale('auto', 'zh-TW'), 'zh-CN')
  assert.equal(resolveLocale('auto', 'en-US'), 'en')
  assert.equal(resolveLocale(undefined, undefined), 'en')
  assert.equal(resolveLocale('unknown', 'zh-Hans'), 'zh-CN')
})

const placeholders = (text: string) =>
  [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1] ?? '').toSorted((a, b) => a.localeCompare(b))

test('EN and ZH-CN dictionaries have identical keys and matching interpolation placeholders', () => {
  const enKeys = Object.keys(EN_MESSAGES).toSorted((a, b) => a.localeCompare(b)) as MessageKey[]
  const zhKeys = Object.keys(ZH_CN_MESSAGES).toSorted((a, b) => a.localeCompare(b)) as MessageKey[]
  assert.deepEqual(zhKeys, enKeys)
  for (const key of enKeys) {
    assert.ok(EN_MESSAGES[key].length > 0, `empty en value for ${key}`)
    assert.ok(ZH_CN_MESSAGES[key].length > 0, `empty zh-CN value for ${key}`)
    assert.deepEqual(
      placeholders(ZH_CN_MESSAGES[key]),
      placeholders(EN_MESSAGES[key]),
      `placeholder mismatch for ${key}`,
    )
  }
})

test('t interpolates parameters in both English and Simplified Chinese', () => {
  assert.equal(t('en', 'usage.left', { percent: 42 }), '42% left')
  assert.equal(t('zh-CN', 'usage.left', { percent: 42 }), '剩余 42%')
  assert.equal(
    t('zh-CN', 'app.notificationNeedsApproval', { title: '重构 UI' }),
    'T3 Sidebar：「重构 UI」需要你的审批。',
  )
})
