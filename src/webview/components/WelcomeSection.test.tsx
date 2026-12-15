import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { ThreadSummary } from '../../shared/bridge'
import { createHostState, renderWithState } from '../testing/renderWithState'
import { WelcomeSection } from './WelcomeSection'

const sampleThread: ThreadSummary = {
  id: 'thread-1',
  projectId: 'proj-1',
  title: 'Refactor sidebar UI',
  status: 'idle',
  runtimeMode: 'approval-required',
  interactionMode: 'default',
  pinned: false,
  activeRunId: null,
  branch: 'feat/ui-refactor',
  createdAt: '2026-12-15T10:00:00.000Z',
  updatedAt: '2026-12-15T14:00:00.000Z',
  archived: false,
  hasUserMessage: true,
  pendingRuntimeRequest: {
    id: 'req-1',
    kind: 'approval',
    createdAt: '2026-12-15T14:00:00.000Z',
  },
  modelSelection: { instanceId: 'claude', model: 'claude-sonnet' },
}

describe('WelcomeSection', () => {
  it('shows recent sessions preview and triggers thread selection and view callbacks', async () => {
    const user = userEvent.setup()
    const onOpenHistory = vi.fn()
    const onStartNewChat = vi.fn()
    const state = createHostState({ threads: [sampleThread] })

    const { actionSpy } = renderWithState(
      <WelcomeSection
        state={state}
        onOpenHistory={onOpenHistory}
        onStartNewChat={onStartNewChat}
      />,
    )

    expect(screen.getByTestId('welcome-section')).toBeInTheDocument()
    expect(screen.getByText('Refactor sidebar UI')).toBeInTheDocument()
    expect(screen.getByText('Needs approval')).toBeInTheDocument()

    await user.click(screen.getByTestId('welcome-recent-thread-1'))
    expect(actionSpy).toHaveBeenCalledWith('selectThread', { threadId: 'thread-1' })

    await user.click(screen.getByTestId('welcome-view-all-history'))
    expect(onOpenHistory).toHaveBeenCalledTimes(1)

    await user.click(screen.getByTestId('welcome-start-chat'))
    expect(onStartNewChat).toHaveBeenCalledTimes(1)
  })
})
