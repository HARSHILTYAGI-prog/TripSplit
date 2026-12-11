import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import ActionTooltip from './ActionTooltip'

describe('ActionTooltip', () => {
  it('shows tooltip on hover/focus and hides on blur/outside pointerdown', () => {
    render(
      <div>
        <ActionTooltip text="Helpful explanation">
          <button type="button">Action</button>
        </ActionTooltip>
        <button type="button">Outside</button>
      </div>,
    )

    const trigger = screen.getByRole('button', { name: 'Action' })
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()

    fireEvent.mouseEnter(trigger.parentElement!)
    expect(screen.getByRole('tooltip')).toHaveTextContent('Helpful explanation')

    fireEvent.mouseLeave(trigger.parentElement!)
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()

    fireEvent.focus(trigger)
    expect(screen.getByRole('tooltip')).toBeInTheDocument()

    fireEvent.pointerDown(screen.getByRole('button', { name: 'Outside' }))
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })
})
