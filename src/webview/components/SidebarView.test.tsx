import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { EnvironmentId, ThreadId } from 't3-sdk/contracts'
import { threadContextRecord } from 't3-sdk/shared/composerContextReferences'
import type { ThreadSummary } from '../../shared/bridge'
import {
  applySideChatReferences,
  isSidebarOverlayHidden,
  queueSideChatReference,
  setSidebarOverlayHidden,
} from '../composerDrafts'
import { createHostState, renderWithState } from '../testing/renderWithState'
import { TooltipProvider } from '../ui'
import { SidebarView } from './SidebarView'

const activeThread: ThreadSummary = {
  id: 'thread-1',
  projectId: 'proj-1',
  title: 'Active sidebar thread',
  status: 'idle',
  runtimeMode: 'approval-required',
  interactionMode: 'default',
  pinned: false,
  activeRunId: null,
  updatedAt: '2026-12-15T14:00:00.000Z',
  archived: false,
  modelSelection: { instanceId: 'claude', model: 'claude-sonnet' },
}

describe('SidebarView (Chat-first Cline shell)', () => {
  it('renders Welcome by default and switches cleanly across full-panel subviews', async () => {
    const user = userEvent.setup()
    const state = createHostState({
      sidebarChat: false,
      environments: {
        local: { label: 'Local', host: '127.0.0.1:3773' },
        rows: [],
        indicator: 'ok',
      },
    })

    renderWithState(
      <TooltipProvider>
        <SidebarView state={state} navigationRequest={0} taskRequest={null} usageRequest={null} />
      </TooltipProvider>,
      { state },
    )

    // Default surface is Welcome
    expect(screen.getByTestId('welcome-section')).toBeInTheDocument()

    // Open History subview and return via ViewHeader Done
    await user.click(screen.getByTestId('navbar-tab-history'))
    expect(screen.getByTestId('history-subview')).toBeVisible()
    await user.click(within(screen.getByTestId('history-subview')).getByTestId('view-header-done'))
    expect(screen.getByTestId('welcome-section')).toBeVisible()

    // Open Worktrees subview
    await user.click(screen.getByTestId('navbar-tab-worktrees'))
    expect(screen.getByTestId('worktrees-subview')).toBeInTheDocument()

    // Open Scheduled Tasks subview
    await user.click(screen.getByTestId('navbar-tab-tasks'))
    expect(screen.getByTestId('tasks-subview')).toBeInTheDocument()

    // Footer Usage pill opens Env & Usage directly on the Usage segment
    await user.click(screen.getByTestId('footer-usage-btn'))
    expect(screen.getByTestId('env-usage-view')).toBeInTheDocument()
    expect(screen.getByTestId('env-usage-panel')).toBeInTheDocument()

    // Footer Machines pill switches to Machines segment
    await user.click(screen.getByTestId('footer-machines-btn'))
    expect(screen.getByTestId('env-machines-panel')).toBeInTheDocument()
  })

  it('tracks overlay visibility for native undo safety and dismisses History when re-selecting the active thread', async () => {
    const user = userEvent.setup()
    const state = createHostState({
      sidebarChat: true,
      activeThreadId: 'thread-1',
      threads: [activeThread],
    })

    renderWithState(
      <TooltipProvider>
        <SidebarView state={state} navigationRequest={0} taskRequest={null} usageRequest={null} />
      </TooltipProvider>,
      { state },
    )

    expect(isSidebarOverlayHidden()).toBe(false)

    // Opening History while in sidebar chat marks overlay hidden for deferred reference insertion
    await user.click(screen.getByTestId('navbar-tab-history'))
    expect(screen.getByTestId('history-subview')).toBeVisible()
    expect(isSidebarOverlayHidden()).toBe(true)

    // Dispatching external overlay dismiss event restores the visible chat immediately
    act(() => {
      window.dispatchEvent(new CustomEvent('t3-dismiss-sidebar-overlay'))
    })
    expect(screen.getByTestId('history-subview')).not.toBeVisible()
    expect(isSidebarOverlayHidden()).toBe(false)

    // Re-opening History and clicking the already-active thread dismisses the overlay
    await user.click(screen.getByTestId('navbar-tab-history'))
    expect(screen.getByTestId('history-subview')).toBeVisible()
    await user.click(
      within(screen.getByTestId('history-subview')).getByRole('button', {
        name: 'Active sidebar thread',
      }),
    )
    expect(screen.getByTestId('history-subview')).not.toBeVisible()
  })

  it('defers side-chat context dispatch while a sidebar overlay hides the composer', () => {
    const received = vi.fn()
    window.addEventListener('t3-insert-side-chat', received)
    try {
      setSidebarOverlayHidden(true)
      queueSideChatReference(
        'thread-side-guard',
        threadContextRecord(
          { environmentId: EnvironmentId.make('local'), threadId: ThreadId.make('child-1') },
          'Side chat',
        ),
      )
      expect(received).not.toHaveBeenCalled()
    } finally {
      window.removeEventListener('t3-insert-side-chat', received)
      setSidebarOverlayHidden(false)
      expect(applySideChatReferences('thread-side-guard')).toBeGreaterThan(0)
    }
  })
})
