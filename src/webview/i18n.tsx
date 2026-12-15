import { createContext, useCallback, useContext } from 'react'
import { t as translate, type Locale, type MessageKey } from '../shared/i18n'

export const LocaleContext = createContext<Locale>('en')

export function useLocale(): Locale {
  return useContext(LocaleContext)
}

export function useT() {
  const locale = useLocale()
  return useCallback(
    (key: MessageKey, params?: Readonly<Record<string, string | number>>) =>
      translate(locale, key, params),
    [locale],
  )
}
