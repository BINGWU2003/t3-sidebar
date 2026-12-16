import { useEffect, useState } from 'react'
import { preferenceGroups, type Preferences } from '../../shared/preferences'
import { bridge, Events } from '../bridge-client'
import { useLocale, useT } from '../i18n'
import { useActions } from '../actions'
import { ViewHeader, Button } from '../ui'

export function PreferencesView({
  done,
  environments,
}: {
  done: () => void
  environments: () => void
}) {
  const zh = useLocale() === 'zh-CN'
  const labels: Record<string, string> = zh
    ? {
        auto: '自动',
        en: '英语',
        'zh-CN': '简体中文',
        left: '左侧',
        right: '右侧',
        off: '关闭',
        enter: 'Enter 发送',
        'mod-enter': 'Ctrl / ⌘ + Enter 发送',
        'mod-enter-multiline': '多行使用 Ctrl / ⌘ + Enter',
        pooled: '合并',
        perAccount: '按账户',
        standard: '标准',
        inherit: '继承',
        '12-hour': '12 小时',
        '24-hour': '24 小时',
      }
    : {
        auto: 'Automatic',
        en: 'English',
        'zh-CN': '简体中文',
        left: 'Left',
        right: 'Right',
        off: 'Off',
        enter: 'Enter',
        'mod-enter': 'Ctrl / ⌘ + Enter',
        'mod-enter-multiline': 'Ctrl / ⌘ + Enter for multiline',
        pooled: 'Combined',
        perAccount: 'Per account',
        standard: 'Standard',
        inherit: 'Inherit',
      }
  const t = useT()
  const run = useActions()
  const [values, setValues] = useState<Preferences>({})
  const [error, setError] = useState('')
  const [revision, refresh] = useState(0)
  useEffect(() => {
    let stale = false
    const off = bridge.on(Events.preferencesChanged, () => refresh((n) => n + 1))
    void bridge.request<Preferences>('preferences').then(
      (data) => {
        if (!stale) setValues(data)
      },
      (cause) => {
        if (!stale) setError(String(cause))
      },
    )
    return () => {
      stale = true
      off()
    }
  }, [revision])
  const save = async (key: string, value: unknown) => {
    setError('')
    try {
      await bridge.request('preferences', { key, value })
    } catch (cause) {
      setError(String(cause))
    }
    refresh((n) => n + 1)
  }
  return (
    <section className="preferences-page" data-testid="settings-subview">
      <ViewHeader title={zh ? '设置' : 'Settings'} doneLabel={t('nav.done')} onDone={done} />
      <div className="preferences-scroll">
        {error ? <p role="alert">{error}</p> : null}
        {preferenceGroups.map(([name, cn, rows]) => (
          <section key={name}>
            <h2>{zh ? cn : name}</h2>
            {rows.map(([key, en, label]) => {
              const setting = values[key]
              if (!setting) return null
              const { value, choices, min, max } = setting
              return (
                <label key={key}>
                  <span>{zh ? label : en}</span>
                  {choices ? (
                    <select
                      value={String(value)}
                      onChange={(event) => void save(key, event.target.value)}
                    >
                      {choices.map((choice) => (
                        <option key={choice} value={choice}>
                          {labels[choice] ?? choice}
                        </option>
                      ))}
                    </select>
                  ) : typeof value === 'boolean' ? (
                    <input
                      type="checkbox"
                      checked={value}
                      onChange={(event) => void save(key, event.target.checked)}
                    />
                  ) : (
                    <input
                      key={String(value)}
                      type="number"
                      required
                      min={min}
                      max={max}
                      defaultValue={value}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') event.currentTarget.blur()
                      }}
                      onBlur={(event) => {
                        const input = event.currentTarget
                        if (!input.validity.valid) input.value = String(value)
                        else if (input.valueAsNumber !== value) void save(key, input.valueAsNumber)
                      }}
                    />
                  )}
                </label>
              )
            })}
            {name === 'Connection' ? (
              <Button variant="secondary" onClick={environments}>
                {t('nav.envUsage')}
              </Button>
            ) : null}
          </section>
        ))}
        <section>
          <h2>{zh ? '高级' : 'Advanced'}</h2>
          <Button variant="secondary" onClick={() => void run('openSettings')}>
            {zh ? '在 VS Code 设置中管理 T3 Home 和其他选项' : 'T3 Home and other VS Code settings'}
          </Button>
        </section>
      </div>
    </section>
  )
}
