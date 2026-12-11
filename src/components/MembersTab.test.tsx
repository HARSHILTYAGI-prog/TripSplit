import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { expectNoA11yViolations } from '../test/a11y'
import { createQueryBuilder } from '../test/supabaseMock'
import type { TripMember } from '../types/database'
import MembersTab from './MembersTab'

const fromMock = vi.fn()

vi.mock('../lib/supabase', () => ({
  supabase: {
    from: (...args: unknown[]) => fromMock(...args),
  },
}))

const members: TripMember[] = [
  {
    id: 'm1',
    trip_id: 'trip-1',
    user_id: 'user-1',
    display_name: 'Aman',
    role: 'admin',
    joined_at: '2026-02-01T08:00:00Z',
    left_at: null,
  },
  {
    id: 'm2',
    trip_id: 'trip-1',
    user_id: null,
    display_name: 'Riya',
    role: 'member',
    joined_at: '2026-02-01T08:00:00Z',
    left_at: null,
  },
  {
    id: 'm3',
    trip_id: 'trip-1',
    user_id: null,
    display_name: 'Karan',
    role: 'member',
    joined_at: '2026-02-01T08:00:00Z',
    left_at: '2026-02-03T12:00:00Z',
  },
]

describe('MembersTab', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('hides management actions for non-admin members and passes axe', async () => {
    const { container } = render(
      <MembersTab tripId="trip-1" tripStatus="active" members={members} isAdmin={false} onChanged={vi.fn()} />,
    )
    expect(screen.getByText('Aman')).toBeInTheDocument()
    expect(screen.getByText('Riya')).toBeInTheDocument()
    expect(screen.queryByLabelText('+ Add Guest Member')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Mark Left/i })).not.toBeInTheDocument()
    await expectNoA11yViolations(container)
  })

  it('allows admin to add guest, reactivate left member, and block removal when expenses exist', async () => {
    const user = userEvent.setup()
    const insertBuilder = createQueryBuilder({ data: null, error: null })
    const updateBuilder = createQueryBuilder({ data: null, error: null })
    const expenseCheckBuilder = createQueryBuilder({ data: [{ id: 'e1' }], error: null })
    const splitCheckBuilder = createQueryBuilder({ data: [], error: null })

    fromMock.mockImplementation((table: string) => {
      if (table === 'expenses') return expenseCheckBuilder
      if (table === 'expense_splits') return splitCheckBuilder
      return {
        ...createQueryBuilder({ data: null, error: null }),
        insert: vi.fn(() => insertBuilder),
        update: vi.fn(() => updateBuilder),
      }
    })

    const onChanged = vi.fn()
    const { container } = render(
      <MembersTab tripId="trip-1" tripStatus="active" members={members} isAdmin onChanged={onChanged} />,
    )

    // Add guest member
    await user.type(screen.getByLabelText('+ Add Guest Member'), 'Neha')
    await user.click(screen.getByRole('button', { name: 'Add' }))
    await waitFor(() => {
      expect(onChanged).toHaveBeenCalled()
    })

    // Reactivate left member Karan
    await user.click(screen.getByRole('button', { name: 'Reactivate Karan' }))
    await waitFor(() => {
      expect(onChanged).toHaveBeenCalledTimes(2)
    })

    // Removing Riya when she has recorded expenses shows guidance alert
    await user.click(screen.getByRole('button', { name: 'Remove Riya' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/Use 'Mark Left' instead/i)

    // Edit join date for Aman
    await user.click(screen.getByRole('button', { name: 'Edit join date for Aman' }))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => {
      expect(onChanged).toHaveBeenCalledTimes(3)
    })

    // Mark Riya as left
    await user.click(screen.getByRole('button', { name: 'Mark Riya left' }))
    await user.click(screen.getByRole('button', { name: 'Confirm' }))
    await waitFor(() => {
      expect(onChanged).toHaveBeenCalledTimes(4)
    })

    // Cleanly remove member without expenses
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    fromMock.mockImplementation((table: string) => {
      if (table === 'expenses' || table === 'expense_splits') {
        return createQueryBuilder({ data: [], error: null })
      }
      return createQueryBuilder({ data: null, error: null })
    })
    await user.click(screen.getByRole('button', { name: 'Remove Riya' }))
    await waitFor(() => {
      expect(onChanged).toHaveBeenCalledTimes(5)
    })

    await expectNoA11yViolations(container)
  })
})
