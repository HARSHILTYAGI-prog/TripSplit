import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '../context/auth-context'
import { expectNoA11yViolations } from '../test/a11y'
import { createQueryBuilder } from '../test/supabaseMock'
import type { Expense, ExpenseSplit, TripMember } from '../types/database'
import ExpensesTab from './ExpensesTab'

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
    joined_at: '2026-02-01T00:00:00Z',
    left_at: null,
  },
  {
    id: 'm2',
    trip_id: 'trip-1',
    user_id: 'user-2',
    display_name: 'Riya',
    role: 'member',
    joined_at: '2026-02-01T00:00:00Z',
    left_at: null,
  },
]

const expenses: Expense[] = [
  {
    id: 'e1',
    trip_id: 'trip-1',
    paid_by_member_id: 'm1',
    title: 'Hotel Stay',
    amount_minor: 200000,
    category: 'stay',
    is_fixed_cost: true,
    expense_date: '2026-02-02T12:00:00Z',
    created_at: '2026-02-02T12:00:00Z',
    updated_at: '2026-02-02T12:00:00Z',
  },
]

const splits: ExpenseSplit[] = [
  { id: 'sp1', expense_id: 'e1', member_id: 'm1', share_minor: 100000, split_type: 'equal', created_at: '2026-02-02T12:00:00Z' },
  { id: 'sp2', expense_id: 'e1', member_id: 'm2', share_minor: 100000, split_type: 'equal', created_at: '2026-02-02T12:00:00Z' },
]

function renderExpenses(isAdmin = true) {
  const user = { id: isAdmin ? 'user-1' : 'user-2', email: 'test@example.com' }
  const onChanged = vi.fn()
  const view = render(
    <AuthContext.Provider value={{ user: user as never, session: null, loading: false }}>
      <ExpensesTab
        tripId="trip-1"
        tripStatus="active"
        currency="INR"
        members={members}
        expenses={expenses}
        splits={splits}
        isAdmin={isAdmin}
        onChanged={onChanged}
      />
    </AuthContext.Provider>,
  )
  return { ...view, onChanged }
}

describe('ExpensesTab', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('filters expenses, expands split breakdown, and allows deleting an expense', async () => {
    const user = userEvent.setup()
    const deleteBuilder = createQueryBuilder({ data: null, error: null })
    fromMock.mockImplementation(() => deleteBuilder)
    vi.spyOn(window, 'confirm').mockReturnValue(true)

    const { container, onChanged } = renderExpenses(true)
    expect(screen.getByText('Hotel Stay')).toBeInTheDocument()

    // Expand expense details
    await user.click(screen.getByRole('button', { name: /Hotel Stay/i }))
    expect(screen.getByText('Split breakdown')).toBeInTheDocument()
    await expectNoA11yViolations(container)

    // Delete expense
    await user.click(screen.getByRole('button', { name: 'Delete Hotel Stay' }))
    await waitFor(() => {
      expect(onChanged).toHaveBeenCalled()
    })

    // Category filter hides mismatched category
    await user.selectOptions(screen.getByLabelText('Filter by category'), 'food')
    expect(screen.getByText('No expenses yet')).toBeInTheDocument()
  })

  it('validates and creates an expense with exact splits and respects admin override permissions', async () => {
    const user = userEvent.setup()
    const insertExpenseBuilder = createQueryBuilder({ data: { id: 'e-new' }, error: null })
    const insertSplitBuilder = createQueryBuilder({ data: null, error: null })

    fromMock.mockImplementation((table: string) => {
      if (table === 'expenses') {
        return {
          ...createQueryBuilder({ data: null, error: null }),
          insert: vi.fn(() => insertExpenseBuilder),
        }
      }
      return {
        ...createQueryBuilder({ data: null, error: null }),
        insert: vi.fn(() => insertSplitBuilder),
      }
    })

    // Non-admin should NOT see Admin Override control
    const nonAdmin = renderExpenses(false)
    await user.click(screen.getByRole('button', { name: 'Add Expense' }))
    expect(screen.queryByLabelText(/Admin Override/i)).not.toBeInTheDocument()
    await user.keyboard('{Escape}')
    nonAdmin.unmount()

    // Admin sees Admin Override and can add expense with validation
    const { container, onChanged } = renderExpenses(true)
    await user.click(screen.getByRole('button', { name: 'Add Expense' }))
    const dialog = screen.getByRole('dialog')
    expect(dialog).toBeInTheDocument()
    expect(screen.getByLabelText(/Admin Override/i)).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Add Expense' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Expense title is required.')

    await user.type(screen.getByLabelText('Title'), 'Dinner')
    await user.type(screen.getByLabelText(/Amount \(INR\)/), '100')
    await user.click(screen.getByRole('button', { name: 'Exact Amounts' }))

    await user.type(screen.getByLabelText('Exact share for Aman'), '40')
    await user.type(screen.getByLabelText('Exact share for Riya'), '60')

    await expectNoA11yViolations(container)

    await user.click(within(dialog).getByRole('button', { name: 'Add Expense' }))
    await waitFor(() => {
      expect(onChanged).toHaveBeenCalled()
    })
  })

  it('allows editing an existing expense and toggling ineligible member via admin override', async () => {
    const user = userEvent.setup()
    const updateBuilder = createQueryBuilder({ data: null, error: null })
    const deleteBuilder = createQueryBuilder({ data: null, error: null })
    const insertBuilder = createQueryBuilder({ data: null, error: null })

    fromMock.mockImplementation((table: string) => {
      if (table === 'expenses') {
        return {
          ...createQueryBuilder({ data: null, error: null }),
          update: vi.fn(() => updateBuilder),
        }
      }
      return {
        ...createQueryBuilder({ data: null, error: null }),
        delete: vi.fn(() => deleteBuilder),
        insert: vi.fn(() => insertBuilder),
      }
    })

    const lateJoiner: TripMember = {
      id: 'm3',
      trip_id: 'trip-1',
      user_id: null,
      display_name: 'Neha',
      role: 'member',
      joined_at: '2026-02-10T00:00:00Z',
      left_at: null,
    }

    const onChanged = vi.fn()
    render(
      <AuthContext.Provider value={{ user: { id: 'user-1', email: 'aman@example.com' } as never, session: null, loading: false }}>
        <ExpensesTab
          tripId="trip-1"
          tripStatus="active"
          currency="INR"
          members={[...members, lateJoiner]}
          expenses={[{ ...expenses[0], is_fixed_cost: false }]}
          splits={splits}
          isAdmin
          onChanged={onChanged}
        />
      </AuthContext.Provider>,
    )

    await user.click(screen.getByRole('button', { name: /Hotel Stay/i }))
    await user.click(screen.getByRole('button', { name: 'Edit Hotel Stay' }))
    expect(screen.getByRole('heading', { name: 'Edit Expense' })).toBeInTheDocument()

    // Neha joined after 2026-02-02, so she is ineligible until Admin Override is enabled
    expect(screen.getByText('Joined after this date')).toBeInTheDocument()
    await user.click(screen.getByLabelText(/Admin Override/i))
    await user.click(screen.getByRole('button', { name: 'Include' }))
    expect(screen.getByRole('button', { name: 'Included' })).toBeInTheDocument()

    const titleInput = screen.getByLabelText('Title')
    await user.clear(titleInput)
    await user.type(titleInput, 'Updated Hotel')
    await user.click(screen.getByRole('button', { name: 'Save Changes' }))

    await waitFor(() => {
      expect(onChanged).toHaveBeenCalled()
    })
  })
})
