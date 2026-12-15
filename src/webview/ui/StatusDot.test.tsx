import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { StatusDot } from './StatusDot'

describe('StatusDot', () => {
  it('renders an accessible image role when a label is provided', () => {
    render(<StatusDot tone="running" label="Running task" />)
    const dot = screen.getByRole('img', { name: 'Running task' })
    expect(dot).toBeInTheDocument()
    expect(dot.className).toContain('ds-status-dot--running')
  })

  it('hides decorative dots from assistive tech when no label is given', () => {
    const { container } = render(<StatusDot tone="done" />)
    const dot = container.querySelector('.ds-status-dot--done')
    expect(dot).toHaveAttribute('aria-hidden', 'true')
  })
})
