import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { createHostState, renderWithState } from '../testing/renderWithState'
import { StatusFooter } from './StatusFooter'

describe('StatusFooter', () => {
  it('displays local + remote count, triggers Machines/Usage callbacks, and toggles language', async () => {
    const user = userEvent.setup()
    const onOpenMachines = vi.fn()
    const onOpenUsage = vi.fn()
    const state = createHostState({
      locale: 'en',
      environments: {
        local: { label: 'Local', host: '127.0.0.1:3773' },
        rows: [
          {
            environmentId: 'env-remote-1',
            label: 'VPS-Tokyo',
            status: 'connected',
            host: 'vps.example.dev',
          } as never,
        ],
        indicator: 'ok',
      },
    })

    const { actionSpy } = renderWithState(
      <StatusFooter state={state} onOpenMachines={onOpenMachines} onOpenUsage={onOpenUsage} />,
      { state },
    )

    expect(screen.getByText('Local (+1)')).toBeInTheDocument()
    await user.click(screen.getByTestId('footer-machines-btn'))
    expect(onOpenMachines).toHaveBeenCalledTimes(1)

    await user.click(screen.getByTestId('footer-usage-btn'))
    expect(onOpenUsage).toHaveBeenCalledTimes(1)

    await user.click(screen.getByTestId('footer-lang-btn'))
    expect(actionSpy).toHaveBeenCalledWith('setLanguage', { value: 'zh-CN' })
  })
})
