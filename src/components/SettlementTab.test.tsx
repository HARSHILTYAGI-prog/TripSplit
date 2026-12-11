import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { expectNoA11yViolations } from '../test/a11y'
import { createQueryBuilder } from '../test/supabaseMock'
import type { Expense, ExpenseSplit, TripMember } from '../types/database'
import SettlementTab from './SettlementTab'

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
    title: 'Hotel',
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

describe('SettlementTab', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders KPIs, settlement transfers, WhatsApp copy, admin close flow, and passes axe', async () => {
    const user = userEvent.setup()
    const writeTextMock = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const updateBuilder = createQueryBuilder({ data: null, error: null })
    fromMock.mockImplementation(() => updateBuilder)

    const onChanged = vi.fn()
    const { container } = render(
      <SettlementTab
        tripId="trip-1"
        tripName="Rajasthan Trip"
        tripStatus="active"
        currency="INR"
        members={members}
        expenses={expenses}
        splits={splits}
        isAdmin
        onChanged={onChanged}
      />,
    )

    expect(screen.getByText('Total Trip Cost')).toBeInTheDocument()
    expect(screen.getByText('Minimized Settlement Plan')).toBeInTheDocument()
    expect(screen.getByText('Category-Wise Breakdown')).toBeInTheDocument()
    expect(screen.getByText('Day-Wise Spending Trend')).toBeInTheDocument()
    expect(screen.getByText('Member-Wise Category Spending')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Copy WhatsApp Summary' }))
    expect(writeTextMock).toHaveBeenCalledWith(expect.stringContaining('TripSplit — Rajasthan Trip'))
    expect(screen.getByRole('button', { name: 'Copied!' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Close Trip & Finalize Settlement/i }))
    await waitFor(() => {
      expect(onChanged).toHaveBeenCalled()
    })

    await expectNoA11yViolations(container)
  })

  it('hides close/reopen buttons for non-admins and renders settled empty state', async () => {
    const { container } = render(
      <SettlementTab
        tripId="trip-1"
        tripName="Goa"
        tripStatus="closed"
        currency="INR"
        members={members}
        expenses={[]}
        splits={[]}
        isAdmin={false}
        onChanged={vi.fn()}
      />,
    )

    expect(screen.getByText('Trip Finalized')).toBeInTheDocument()
    expect(screen.getByText('All Settled! No transfers needed.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Reopen Trip/i })).not.toBeInTheDocument()
    await expectNoA11yViolations(container)
  })
})
