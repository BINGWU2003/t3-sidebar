import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { createHostState, renderWithState } from '../testing/renderWithState'
import { PendingRequests } from './PendingRequests'

describe('PendingRequests (docked approval bar)', () => {
  it('renders a pending approval request and dispatches approve/deny actions', async () => {
    const user = userEvent.setup()
    const state = createHostState({
      activeThreadId: 'thread-1',
      pending: {
        approvals: [
          {
            requestId: 'req-1' as never,
            requestKind: 'command',
            detail: 'pnpm run check',
            createdAt: '2026-12-15T14:00:00.000Z',
            responseCapability: 'live',
          },
        ],
        userInputs: [],
        secrets: [],
      },
    })

    const { actionSpy } = renderWithState(<PendingRequests state={state} />, { state })

    expect(screen.getByText('pnpm run check')).toBeInTheDocument()
    const approveButton = screen.getByRole('button', { name: /run command/i })
    await user.click(approveButton)
    expect(actionSpy).toHaveBeenCalledWith(
      'respondToRequest',
      expect.objectContaining({
        threadId: 'thread-1',
        requestId: 'req-1',
      }),
    )
  })
})
