import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Accordion } from './Accordion'
import { Badge } from './Badge'
import { Button } from './Button'
import { Progress } from './Progress'
import { SegmentedControl } from './SegmentedControl'
import { Switch } from './Switch'
import { ViewHeader } from './ViewHeader'

describe('UI primitives', () => {
  it('renders Button variants and triggers onClick', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    render(
      <Button variant="primary" size="header" onClick={onClick}>
        Done
      </Button>,
    )
    const btn = screen.getByRole('button', { name: 'Done' })
    await user.click(btn)
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('renders Badge with semantic tone', () => {
    render(<Badge tone="ok">PR #128</Badge>)
    expect(screen.getByText('PR #128').className).toContain('text-vsc-ok')
  })

  it('clamps Progress percentage and sets ARIA attributes', () => {
    render(<Progress value={140} max={100} tone="auto" ariaLabel="Context usage" />)
    const bar = screen.getByRole('progressbar', { name: 'Context usage' })
    expect(bar).toHaveAttribute('aria-valuenow', '100')
  })

  it('toggles Accordion body on click', async () => {
    const user = userEvent.setup()
    render(
      <Accordion title="src/webview/App.tsx" monoTitle headerTestId="diff-acc">
        <div>diff line</div>
      </Accordion>,
    )
    const trigger = screen.getByTestId('diff-acc')
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('diff line')).not.toBeInTheDocument()
    await user.click(trigger)
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('diff line')).toBeInTheDocument()
  })

  it('handles SegmentedControl click and ArrowRight keyboard navigation', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(
      <SegmentedControl
        ariaLabel="Environment view"
        value="machines"
        onChange={onChange}
        options={[
          { value: 'machines', label: 'Machines', count: 2 },
          { value: 'usage', label: 'Usage' },
        ]}
      />,
    )
    const machinesTab = screen.getByRole('tab', { name: /Machines/ })
    machinesTab.focus()
    await user.keyboard('{ArrowRight}')
    expect(onChange).toHaveBeenCalledWith('usage')
  })

  it('toggles Switch state via @base-ui/react/switch', async () => {
    const user = userEvent.setup()
    const onCheckedChange = vi.fn()
    render(<Switch checked={false} onCheckedChange={onCheckedChange} ariaLabel="Enable task" />)
    const toggle = screen.getByRole('switch', { name: 'Enable task' })
    await user.click(toggle)
    expect(onCheckedChange).toHaveBeenCalledWith(true, expect.anything())
  })

  it('renders ViewHeader title, actions, and Done callback', async () => {
    const user = userEvent.setup()
    const onDone = vi.fn()
    render(
      <ViewHeader
        title="Worktrees"
        subtitle="main"
        doneLabel="Done"
        onDone={onDone}
        actions={<Button size="xs">New</Button>}
      />,
    )
    expect(screen.getByRole('heading', { name: 'Worktrees' })).toBeInTheDocument()
    expect(screen.getByText('main')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'New' })).toBeInTheDocument()
    await user.click(screen.getByTestId('view-header-done'))
    expect(onDone).toHaveBeenCalledTimes(1)
  })
})
