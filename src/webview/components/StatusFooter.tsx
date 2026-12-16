import { useMemo } from 'react'
import { remainingPercent } from 't3-sdk/shared/usageLimits'
import type { HostStateSnapshot } from '../../shared/bridge'
import { accountWindows, pooledAccount, usageGroups } from '../../shared/usage'
import { useActions } from '../actions'
import { useLocale, useT } from '../i18n'
import { cn } from '../lib/utils'
import { StatusDot, type StatusDotTone } from '../ui'
import { useClock } from '../useClock'

export interface StatusFooterProps {
  readonly state: HostStateSnapshot
  readonly onOpenMachines: () => void
  readonly onOpenUsage: () => void
  readonly className?: string
}

/** Slim 28px bottom status strip offering one-click access to Machines, Usage, and Language. */
export function StatusFooter({ state, onOpenMachines, onOpenUsage, className }: StatusFooterProps) {
  const run = useActions()
  const locale = useLocale()
  const t = useT()
  const now = useClock()

  const primaryUsage = useMemo(() => {
    const groups = usageGroups(state)
    const activeInstance =
      state.threads.find((thread) => thread.id === state.activeThreadId)?.modelSelection
        .instanceId ?? state.draft.modelSelection?.instanceId
    const group =
      groups.find((entry) =>
        entry.accounts.some((account) => account.instanceIds.includes(activeInstance ?? '')),
      ) ?? groups[0]
    if (!group) return null
    const pooled = pooledAccount(group, now)
    if (!pooled) return null
    const firstWindow = accountWindows(pooled).find((row) => row.window)?.window
    if (!firstWindow) return null
    return {
      percent: remainingPercent(firstWindow),
      label: group.label,
    }
  }, [state, now])

  const envTone: StatusDotTone =
    state.environments?.indicator === 'error'
      ? 'error'
      : state.environments?.indicator === 'warn'
        ? 'waiting'
        : 'done'

  const envLabel =
    state.environments?.local?.label ??
    state.environment?.label ??
    t('sessions.footer.localDefault')
  const remoteCount = state.environments?.rows.length ?? 0
  const envCaption = remoteCount > 0 ? `${envLabel} (+${remoteCount})` : envLabel

  return (
    <footer
      data-testid="status-footer"
      aria-label={t('sessions.footer.aria')}
      className={cn(
        'ds-footer-bar flex h-7 shrink-0 items-center justify-between gap-1.5 border-t border-vsc-border bg-surface-1 px-2 text-[0.6875rem] text-vsc-desc select-none',
        className,
      )}
    >
      <button
        type="button"
        data-testid="footer-machines-btn"
        aria-label={t('sessions.footer.openMachines')}
        title={t('sessions.footer.openMachines')}
        onClick={onOpenMachines}
        className="inline-flex h-[22px] min-w-0 items-center gap-1.5 rounded-[4px] border-0 bg-transparent px-1.5 text-vsc-desc transition-colors duration-100 hover:bg-toolbar-hover hover:text-vsc-fg"
      >
        <StatusDot tone={envTone} />
        <span className="truncate font-medium">{envCaption}</span>
      </button>

      <div className="flex shrink-0 items-center gap-0.5">
        <button
          type="button"
          data-testid="footer-usage-btn"
          aria-label={t('sessions.footer.openUsage')}
          title={
            primaryUsage
              ? `${primaryUsage.label} · ${t('usage.left', { percent: primaryUsage.percent })}`
              : t('sessions.footer.openUsage')
          }
          onClick={onOpenUsage}
          className="inline-flex h-[22px] items-center gap-1.5 rounded-[4px] border-0 bg-transparent px-1.5 text-vsc-desc transition-colors duration-100 hover:bg-toolbar-hover hover:text-vsc-fg"
        >
          {primaryUsage ? (
            <>
              <span
                aria-hidden="true"
                className="h-1 w-7 shrink-0 overflow-hidden rounded-full bg-surface-2"
              >
                <span
                  className={cn(
                    'block h-full rounded-full',
                    primaryUsage.percent <= 15
                      ? 'bg-vsc-err'
                      : primaryUsage.percent <= 35
                        ? 'bg-vsc-warn'
                        : 'bg-vsc-ok',
                  )}
                  style={{ width: `${Math.max(6, primaryUsage.percent)}%` }}
                />
              </span>
              <span className="tabular-nums font-medium">{primaryUsage.percent}%</span>
            </>
          ) : (
            <span>{t('sessions.footer.usage')}</span>
          )}
        </button>

        <button
          type="button"
          data-testid="footer-lang-btn"
          aria-label={t('lang.switchTo', {
            target: locale === 'zh-CN' ? t('lang.en') : t('lang.zhCN'),
          })}
          title={t('lang.switchTo', {
            target: locale === 'zh-CN' ? t('lang.en') : t('lang.zhCN'),
          })}
          onClick={() => void run('setLanguage', { value: locale === 'zh-CN' ? 'en' : 'zh-CN' })}
          className="inline-flex h-[22px] items-center rounded-[4px] border-0 bg-transparent px-1.5 text-[0.65625rem] font-semibold tracking-wide text-vsc-faint transition-colors duration-100 hover:bg-toolbar-hover hover:text-vsc-fg"
        >
          {locale === 'zh-CN' ? '中' : 'EN'}
        </button>
      </div>
    </footer>
  )
}
