import { useClock } from '../useClock'
import { useDateTimeFormat, useTimeFormat } from '../timeFormat'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ChevronDownIcon, ChevronRightIcon, RefreshCwIcon, Settings2Icon } from 'lucide-react'
import { useCollapsedUsageSections } from '../usageSections'
import { collectExternalUsageLinks, remainingPercent } from 't3-sdk/shared/usageLimits'
import { formatResetsIn } from 't3-sdk/shared/usageLimitsCopy'
import type { ServerProviderUsageWindow } from 't3-sdk/contracts'
import type { HostStateSnapshot } from '../../shared/bridge'
import {
  usageAccountName,
  accountWindows,
  groupOf,
  groupTitle,
  limitPresentations,
  perAccountRows,
  pooledAccount,
  soonestReset,
  usageGroups,
  usageNotices,
  type AccountRow,
  type AccountsDisplay,
  type UsageGroup,
} from '../../shared/usage'
import { meterResetLabel } from '../../shared/usageMeter'
import { ProviderIcon } from './ProviderIcon'
import { useActions } from '../actions'
import { useT } from '../i18n'

export function AccountUsage({
  state,
  request,
  embedded = false,
  selectedKey,
  onSelectKey,
}: {
  readonly state: HostStateSnapshot
  readonly request: { accountKey?: string } | null
  readonly embedded?: boolean
  readonly selectedKey?: string | undefined
  readonly onSelectKey?: (key: string) => void
}) {
  const timeOptions = useTimeFormat()
  const { dateTime } = useDateTimeFormat()
  const t = useT()
  const details = useRef<HTMLDetailsElement>(null)
  const groups = useMemo(() => usageGroups(state), [state])
  const [localKey, setLocalKey] = useState<string | undefined>(() =>
    request?.accountKey
      ? (groupOf(groups, request.accountKey)?.key ?? request.accountKey)
      : selectedKey,
  )
  const key = selectedKey ?? localKey
  const setKey = (next: string) => {
    setLocalKey(next)
    onSelectKey?.(next)
  }
  const [display, setDisplay] = useState<AccountsDisplay>(state.usagePanelAccounts ?? 'pooled')
  const [previousDisplay, setPreviousDisplay] = useState(state.usagePanelAccounts)
  if (previousDisplay !== state.usagePanelAccounts) {
    setPreviousDisplay(state.usagePanelAccounts)
    setDisplay(state.usagePanelAccounts ?? 'pooled')
  }
  const [refreshing, setRefreshing] = useState(false)
  const [collapsed, setCollapsed] = useCollapsedUsageSections()
  const [previousRequest, setPreviousRequest] = useState(request)
  if (previousRequest !== request) {
    setPreviousRequest(request)
    if (request?.accountKey) setKey(groupOf(groups, request.accountKey)?.key ?? request.accountKey)
  }
  useEffect(() => {
    if (!request || !details.current) return
    // A status meter names an account or a provider; either opens its provider.
    details.current.open = true
    details.current.querySelector<HTMLSelectElement>('select')?.focus()
  }, [request])
  const activeInstance =
    state.threads.find((thread) => thread.id === state.activeThreadId)?.modelSelection.instanceId ??
    state.draft.modelSelection?.instanceId
  const group =
    groupOf(groups, key) ??
    groups.find((usageGroup) =>
      usageGroup.accounts.some((account) => account.instanceIds.includes(activeInstance ?? '')),
    ) ??
    groups[0]
  const now = useClock()
  const account = group ? pooledAccount(group, now) : undefined
  const checkedAt = account?.limits.checkedAt
  const several = (group?.reporting.length ?? 0) > 1
  const perAccount = several && display === 'perAccount'
  // Per account, each window folds when the provider reports more than one kind of limit (Claude's session/week/Fable,
  // Kimi's week/month); pooled windows are one line each, and a lone window never folds.
  const foldable =
    perAccount && !!account && accountWindows(account).filter((row) => row.window).length > 1
  const pooledRows = account ? accountWindows(account) : []
  const notices = usageNotices(state, group?.driver)
  const links = collectExternalUsageLinks(limitPresentations(state))
  const run = useActions()
  const chooseDisplay = (value: AccountsDisplay) => {
    setDisplay(value)
    void run('setUsagePanelAccounts', { value })
  }
  // Two lines at most: value and reset share one, the bar owns the other, and an unreported window keeps only its label.
  const limit = (
    usageGroup: UsageGroup,
    window: ServerProviderUsageWindow | null,
    label: string,
  ) => {
    const reset = window ? meterResetLabel(window.resetsAt, now) : ''
    const first = several && window ? soonestReset(usageGroup, window, now) : undefined
    const resetTitle = window
      ? [formatResetsIn(window, now), first ? `soonest: ${usageAccountName(first)}` : '']
          .filter(Boolean)
          .join(' · ')
      : ''
    const heading = (
      <>
        <span>{label}</span>
        {window ? (
          <span className="account-limit-value">
            <span>{t('usage.left', { percent: remainingPercent(window) })}</span>
            {reset ? <small title={resetTitle || undefined}>{reset}</small> : null}
          </span>
        ) : (
          <span className="account-limit-missing" title={t('usage.unavailableTitle')}>
            {t('usage.unavailable')}
          </span>
        )}
      </>
    )
    const bar = window ? (
      <div
        className="account-limit-bar"
        role="meter"
        aria-label={`${account?.label} ${label} remaining`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={remainingPercent(window)}
      >
        <i style={{ width: `${remainingPercent(window)}%` }} />
      </div>
    ) : null
    return (
      <div className="account-limit" key={window?.id ?? label}>
        <div>{heading}</div>
        {bar}
      </div>
    )
  }
  /** One usage window that folds to its title line; only offered when the provider reports more than one window. */
  const fold = (
    usageGroup: UsageGroup,
    label: string,
    fieldKey: string,
    heading: (open: boolean) => ReactNode,
    body: ReactNode,
  ) => {
    const id = `${usageGroup.key}:${label}`,
      open = !collapsed.has(id)
    return (
      <details
        className="account-limit account-limit-group"
        key={fieldKey}
        open={open}
        onToggle={(event) => setCollapsed(id, !event.currentTarget.open)}
      >
        <summary>
          {open ? <ChevronDownIcon size={11} /> : <ChevronRightIcon size={11} />}
          {heading(open)}
        </summary>
        {body}
      </details>
    )
  }
  // Every account gets the same bar length and slot in each window, so a column reads as one account.
  // Folded, a window's title keeps the lowest remaining share across accounts in view.
  const accountRows = (row: AccountRow, usageGroup: UsageGroup) => {
    const remaining = row.columns.flatMap(({ window }) =>
      window ? [remainingPercent(window)] : [],
    )
    const body = (
      <div className="account-limit-accounts">
        {row.columns.map(({ account: candidateAccount, window }) => {
          const name = usageAccountName(candidateAccount)
          const reset = window ? meterResetLabel(window.resetsAt, now) : ''
          const title = window
            ? [`${name} · ${remainingPercent(window)}% left`, formatResetsIn(window, now)]
                .filter(Boolean)
                .join(' · ')
            : `${name} · not reported`
          return (
            <div className="account-limit-account" key={candidateAccount.key} title={title}>
              <div
                className="account-limit-bar"
                role="meter"
                aria-label={`${name} ${row.label} remaining`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={window ? remainingPercent(window) : undefined}
              >
                {window ? <i style={{ width: `${remainingPercent(window)}%` }} /> : null}
              </div>
              <span className="account-limit-value">
                {window ? (
                  <>
                    {remainingPercent(window)}%{reset ? <small>{reset}</small> : null}
                  </>
                ) : (
                  <span className="account-limit-missing">—</span>
                )}
              </span>
            </div>
          )
        })}
      </div>
    )
    const heading = (open: boolean) => (
      <>
        <span>{row.label}</span>
        {!open && remaining.length ? (
          <span className="account-limit-value" title="Lowest remaining across accounts">
            lowest {Math.min(...remaining)}%
          </span>
        ) : null}
      </>
    )
    return foldable ? (
      fold(usageGroup, row.label, row.window?.id ?? row.label, heading, body)
    ) : (
      <div className="account-limit" key={row.window?.id ?? row.label}>
        <div>{heading(true)}</div>
        {body}
      </div>
    )
  }
  // Rows: provider and display choice; source machine beside the actions; plan beside the update time.
  // Without a plan the update time joins the actions row instead of sitting alone on its own.
  const status = (
    <small role="status">
      {refreshing ? (
        'Refreshing limits…'
      ) : checkedAt ? (
        <>
          Updated{' '}
          <time dateTime={checkedAt} title={dateTime(new Date(checkedAt))}>
            {new Date(checkedAt).toLocaleTimeString(undefined, timeOptions)}
          </time>
        </>
      ) : (
        'No update reported'
      )}
    </small>
  )
  return (
    <details className="account-usage" ref={details} open={embedded || undefined}>
      <summary>
        <ChevronDownIcon size={12} />
        <strong>{t('usage.title')}</strong>
      </summary>
      <div className="account-usage-body">
        {group ? (
          <div className="usage-account-choice">
            <ProviderIcon brand={group.brand} />
            <select
              aria-label="Usage provider"
              value={group.key}
              onChange={(event) => setKey(event.target.value)}
            >
              {groups.map((usageGroup) => (
                <option value={usageGroup.key} key={usageGroup.key}>
                  {groupTitle(usageGroup)}
                </option>
              ))}
            </select>
            {several ? (
              <select
                className="usage-display-choice"
                aria-label="Multiple accounts"
                title="How to show several accounts"
                value={display}
                onChange={(event) =>
                  chooseDisplay(event.target.value === 'perAccount' ? 'perAccount' : 'pooled')
                }
              >
                <option value="pooled">{t('usage.pooled')}</option>
                <option value="perAccount">{t('usage.perAccount')}</option>
              </select>
            ) : null}
          </div>
        ) : null}
        <div className="account-usage-update">
          {group?.source ? (
            <small className="account-source" title={group.source}>
              {group.source}
            </small>
          ) : null}
          {group?.plan ? null : status}
          <button
            className="icon-button"
            aria-label={t('usage.refresh')}
            title={t('usage.refresh')}
            disabled={refreshing}
            onClick={() => {
              setRefreshing(true)
              void run('refreshUsage').finally(() => setRefreshing(false))
            }}
          >
            <RefreshCwIcon size={13} />
          </button>
          <button
            className="icon-button"
            aria-label={t('usage.configure')}
            title={t('usage.configure')}
            onClick={() => {
              void run('configureUsage')
            }}
          >
            <Settings2Icon size={13} />
          </button>
        </div>
        {group?.plan ? (
          <div className="account-plan subtle">
            <p>{group.plan}</p>
            {status}
          </div>
        ) : null}
        {group && account ? (
          <>
            {perAccount
              ? perAccountRows(group, now).map((row) => accountRows(row, group))
              : pooledRows.map((row) => limit(group, row.window, row.label))}
          </>
        ) : (
          <p className="subtle">No provider accounts reported yet.</p>
        )}
        {notices.map((notice) => (
          <p className="usage-notice" key={notice}>
            {notice}
          </p>
        ))}
        {links.map((link) => (
          <button
            key={link.url}
            className="text-button provider-usage-link"
            onClick={() => {
              void run('openLink', { href: link.url })
            }}
          >
            {link.label}
          </button>
        ))}
      </div>
    </details>
  )
}
