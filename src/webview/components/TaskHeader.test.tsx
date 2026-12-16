import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { ThreadSummary } from '../../shared/bridge'
import { createHostState, renderWithState } from '../testing/renderWithState'
import { TaskHeader } from './TaskHeader'

const activeThread: ThreadSummary = {
  id: 'thread-1',
  projectId: 'proj-1',
  title: 'Refactor sidebar UI',
  status: 'idle',
  runtimeMode: 'approval-required',
  interactionMode: 'default',
  pinned: false,
  activeRunId: null,
  updatedAt: '2026-12-15T14:00:00.000Z',
  archived: false,
  modelSelection: { instanceId: 'claude', model: 'claude-sonnet' },
}

describe('TaskHeader', () => {
  it('renders title, context meter, and toggles expandable task details', async () => {
    const user = userEvent.setup()
    const onToggleFind = vi.fn()
    const state = createHostState({
      activeThreadId: 'thread-1',
      threads: [activeThread],
      contextUsage: {
        usedTokens: 48_200,
        maxTokens: 200_000,
        updatedAt: '2026-12-15T14:00:00.000Z',
      },
      transcript: [
        {
          key: 'u-1',
          item: {
            id: 'u-1',
            type: 'user_message',
            text: 'Refactor the sidebar UI to follow Cline design patterns.',
            createdAt: '2026-12-15T14:00:00.000Z',
          },
        } as never,
      ],
    })

    renderWithState(
      <TaskHeader
        state={state}
        thread={activeThread}
        sidebar
        findOpen={false}
        scheduledOpen={false}
        historyOpen={false}
        creating={false}
        onToggleFind={onToggleFind}
        onToggleScheduled={vi.fn()}
        onToggleHistory={vi.fn()}
        onHistoryAnchor={vi.fn()}
        onNewChat={vi.fn()}
        onOpenThreadMenu={vi.fn()}
      />,
      { state },
    )

    expect(screen.getByTestId('task-header')).toBeInTheDocument()
    expect(screen.getByText('Refactor sidebar UI')).toBeInTheDocument()
    expect(screen.getByTestId('task-header-context')).toHaveTextContent('48k / 200k')
    expect(screen.getByTestId('task-header-details')).toBeVisible()
    await user.click(screen.getByTestId('task-header-toggle'))
    expect(screen.queryByTestId('task-header-details')).not.toBeInTheDocument()

    // Expand details drawer
    await user.click(screen.getByTestId('task-header-toggle'))
    expect(screen.getByTestId('task-header-details')).toBeInTheDocument()
    expect(
      screen.getByText('Refactor the sidebar UI to follow Cline design patterns.'),
    ).toBeInTheDocument()

    // Find button works
    await user.click(screen.getByLabelText('Find in session'))
    expect(onToggleFind).toHaveBeenCalledTimes(1)
  })
})
