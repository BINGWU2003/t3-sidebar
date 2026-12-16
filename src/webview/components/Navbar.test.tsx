import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderWithState } from '../testing/renderWithState'
import { TooltipProvider } from '../ui'
import { Navbar } from './Navbar'

describe('Navbar', () => {
  it('renders unified navigation icons and triggers view callbacks', async () => {
    const user = userEvent.setup()
    const onNewChat = vi.fn()
    const onSelectSubview = vi.fn()
    const onOpenInEditor = vi.fn()

    renderWithState(
      <TooltipProvider>
        <Navbar
          title="Refactor UI"
          activeSubview="none"
          hasActiveSessions
          taskCount={2}
          showOpenInEditor
          onNewChat={onNewChat}
          onSelectSubview={onSelectSubview}
          onOpenInEditor={onOpenInEditor}
        />
      </TooltipProvider>,
    )

    expect(screen.getByText('Refactor UI')).toBeInTheDocument()
    await user.click(screen.getByTestId('navbar-tab-new'))
    expect(onNewChat).toHaveBeenCalledTimes(1)

    await user.click(screen.getByTestId('navbar-tab-history'))
    expect(onSelectSubview).toHaveBeenCalledWith('history')

    await user.click(screen.getByTestId('navbar-tab-worktrees'))
    expect(onSelectSubview).toHaveBeenCalledWith('worktrees')

    await user.click(screen.getByTestId('navbar-tab-tasks'))
    expect(onSelectSubview).toHaveBeenCalledWith('tasks')

    await user.click(screen.getByTestId('navbar-tab-env'))
    expect(onSelectSubview).toHaveBeenCalledWith('env')

    await user.click(screen.getByTestId('navbar-tab-editor'))
    expect(onOpenInEditor).toHaveBeenCalledTimes(1)
  })

  it('toggles an active subview back to none when clicked again', async () => {
    const user = userEvent.setup()
    const onSelectSubview = vi.fn()

    renderWithState(
      <TooltipProvider>
        <Navbar
          title="Worktrees"
          activeSubview="worktrees"
          onNewChat={vi.fn()}
          onSelectSubview={onSelectSubview}
        />
      </TooltipProvider>,
    )

    await user.click(screen.getByTestId('navbar-tab-worktrees'))
    expect(onSelectSubview).toHaveBeenCalledWith('none')
  })
})
