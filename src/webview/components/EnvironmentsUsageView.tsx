import type { HostStateSnapshot } from '../../shared/bridge'
import { useT } from '../i18n'
import { SegmentedControl, ViewHeader } from '../ui'
import { AccountUsage } from './AccountUsage'
import { EnvironmentsSection } from './EnvironmentsSection'

export type EnvUsageSegment = 'machines' | 'usage'

export interface EnvironmentsUsageViewProps {
  readonly state: HostStateSnapshot
  readonly segment: EnvUsageSegment
  readonly onSegmentChange: (segment: EnvUsageSegment) => void
  readonly usageRequest: { accountKey?: string } | null
  readonly selectedUsageKey?: string | undefined
  readonly onSelectUsageKey: (key: string) => void
  readonly onDone: () => void
}

/** Combined full-panel subview for Remote Machines/Peers and Account Usage & Quotas. */
export function EnvironmentsUsageView({
  state,
  segment,
  onSegmentChange,
  usageRequest,
  selectedUsageKey,
  onSelectUsageKey,
  onDone,
}: EnvironmentsUsageViewProps) {
  const t = useT()
  const machineCount = (state.environments?.rows.length ?? 0) + (state.environments?.local ? 1 : 0)

  return (
    <div
      data-testid="env-usage-view"
      className="flex min-h-0 flex-1 flex-col overflow-hidden bg-vsc-sidebar"
    >
      <ViewHeader
        title={t('envUsage.title')}
        doneLabel={t('nav.done')}
        onDone={onDone}
        testId="env-usage-header"
      />
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 py-3">
        <div className="t3-readable-col flex flex-col gap-3">
          <SegmentedControl
            ariaLabel={t('envUsage.title')}
            value={segment}
            onChange={onSegmentChange}
            options={[
              {
                value: 'machines',
                label: t('envUsage.tabMachines'),
                ...(machineCount > 0 ? { count: machineCount } : {}),
              },
              {
                value: 'usage',
                label: t('envUsage.tabUsage'),
              },
            ]}
          />

          {segment === 'machines' ? (
            <div data-testid="env-machines-panel">
              {state.environments ? (
                <EnvironmentsSection state={state} embedded />
              ) : (
                <p className="m-0 rounded-[6px] border border-vsc-border bg-surface-1 px-3 py-4 text-center text-[0.75rem] text-vsc-desc">
                  {state.environment?.label ?? t('sessions.footer.localDefault')}
                </p>
              )}
            </div>
          ) : (
            <div data-testid="env-usage-panel">
              <AccountUsage
                state={state}
                request={usageRequest}
                embedded
                selectedKey={selectedUsageKey}
                onSelectKey={onSelectUsageKey}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
