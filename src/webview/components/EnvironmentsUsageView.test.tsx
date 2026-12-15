import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { createHostState, renderWithState } from '../testing/renderWithState'
import { EnvironmentsUsageView } from './EnvironmentsUsageView'

describe('EnvironmentsUsageView', () => {
  it('switches between Machines & Peers and Account & Usage segments and fires Done', async () => {
    const user = userEvent.setup()
    const onSegmentChange = vi.fn()
    const onDone = vi.fn()
    const state = createHostState({
      environments: {
        local: { label: 'Local', host: '127.0.0.1:3773' },
        rows: [],
        indicator: 'ok',
      },
    })

    renderWithState(
      <EnvironmentsUsageView
        state={state}
        segment="machines"
        onSegmentChange={onSegmentChange}
        usageRequest={null}
        onSelectUsageKey={vi.fn()}
        onDone={onDone}
      />,
      { state },
    )

    expect(screen.getByTestId('env-machines-panel')).toBeInTheDocument()
    await user.click(screen.getByTestId('segment-usage'))
    expect(onSegmentChange).toHaveBeenCalledWith('usage')

    await user.click(screen.getByTestId('view-header-done'))
    expect(onDone).toHaveBeenCalledTimes(1)
  })
})
