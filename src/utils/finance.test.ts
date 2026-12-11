import { describe, expect, it } from 'vitest'
import {
  calculateEqualSplits,
  calculateMemberBalances,
  computeTripAnalytics,
  formatCurrency,
  getEligibleMemberIds,
  simplifyDebts,
  toMinorUnits,
  validateExactSplits,
  type FinanceExpense,
  type FinanceMember,
  type FinanceSplit,
} from './finance'

const member = (id: string, joined_at: string, left_at: string | null = null, name = id): FinanceMember => ({
  id,
  display_name: name,
  joined_at,
  left_at,
})

const expense = (
  id: string,
  payerId: string,
  amountMinor: number,
  date: string,
  category = 'other',
  isFixedCost = false,
): FinanceExpense => ({
  id,
  paid_by_member_id: payerId,
  amount_minor: amountMinor,
  expense_date: date,
  category,
  is_fixed_cost: isFixedCost,
})

const split = (expenseId: string, memberId: string, shareMinor: number): FinanceSplit => ({
  expense_id: expenseId,
  member_id: memberId,
  share_minor: shareMinor,
})

describe('minor units and currency', () => {
  it('converts decimal amounts to rounded paise', () => {
    expect(toMinorUnits(100)).toBe(10000)
    expect(toMinorUnits(10.999)).toBe(1100)
  })

  it('formats integer minor units as currency', () => {
    expect(formatCurrency(10000, 'INR')).toContain('100')
    expect(formatCurrency(10000, 'INR')).toContain('₹')
  })
})

describe('member eligibility', () => {
  it('excludes a mid-trip joiner from earlier expenses', () => {
    const members = [member('A', '2026-01-01'), member('N', '2026-01-04')]
    expect(getEligibleMemberIds(members, '2026-01-03', false)).toEqual(['A'])
  })

  it('excludes an early leaver from later expenses', () => {
    const members = [member('A', '2026-01-01'), member('R', '2026-01-01', '2026-01-03')]
    expect(getEligibleMemberIds(members, '2026-01-04', false)).toEqual(['A'])
  })

  it('includes every member for fixed costs', () => {
    const members = [member('A', '2026-01-01'), member('N', '2026-01-04')]
    expect(getEligibleMemberIds(members, '2026-01-01', true)).toEqual(['A', 'N'])
  })
})

describe('splits and validation', () => {
  it('handles partial subset splits', () => {
    expect(calculateEqualSplits(1000, ['C', 'A'])).toEqual({ A: 500, C: 500 })
  })

  it('keeps a payer in their own split', () => {
    const members = [member('A', '2026-01-01'), member('B', '2026-01-01')]
    const expenses = [expense('E1', 'A', 1000, '2026-01-02')]
    const splits = [split('E1', 'A', 500), split('E1', 'B', 500)]
    const balances = calculateMemberBalances(members, expenses, splits)
    expect(balances.find(balance => balance.memberId === 'A')?.totalConsumedMinor).toBe(500)
  })

  it('rounds ₹100 evenly for three sorted members', () => {
    const splits = calculateEqualSplits(10000, ['C', 'A', 'B'])
    expect(splits).toEqual({ A: 3334, B: 3333, C: 3333 })
    expect(Object.values(splits).reduce((sum, value) => sum + value, 0)).toBe(10000)
  })

  it('validates exact sums and rejects negatives', () => {
    expect(validateExactSplits(1000, [400, 600])).toEqual({ valid: true, remainingMinor: 0 })
    expect(validateExactSplits(1000, [400, 500])).toEqual({ valid: false, remainingMinor: 100 })
    expect(validateExactSplits(1000, [400, -1, 601])).toEqual({ valid: false, remainingMinor: -1 })
  })
})

describe('debt simplification', () => {
  it('reduces pure circular debt to zero transfers', () => {
    const balances = [
      { memberId: 'A', memberName: 'Aman', netBalanceMinor: 0 },
      { memberId: 'B', memberName: 'Riya', netBalanceMinor: 0 },
      { memberId: 'C', memberName: 'Neha', netBalanceMinor: 0 },
    ]
    expect(simplifyDebts(balances)).toEqual([])
  })

  it('handles partial circular debt with one or more remaining settlements', () => {
    const balances = [
      { memberId: 'A', memberName: 'Aman', netBalanceMinor: 1000 },
      { memberId: 'B', memberName: 'Riya', netBalanceMinor: -400 },
      { memberId: 'C', memberName: 'Neha', netBalanceMinor: -600 },
    ]
    expect(simplifyDebts(balances)).toEqual([
      { fromMemberId: 'C', fromName: 'Neha', toMemberId: 'A', toName: 'Aman', amountMinor: 600 },
      { fromMemberId: 'B', fromName: 'Riya', toMemberId: 'A', toName: 'Aman', amountMinor: 400 },
    ])
  })
})

describe('Rajasthan trip scenario', () => {
  const members = [
    member('A', '2026-02-01', null, 'Aman'),
    member('R', '2026-02-01', null, 'Riya'),
    member('N', '2026-02-04', null, 'Neha'),
    member('K', '2026-02-01', null, 'Karan'),
  ]

  const expenses = [
    expense('hotel', 'A', 900000, '2026-02-02', 'stay', true),
    expense('dinner', 'R', 240000, '2026-02-02', 'food', false),
    expense('scooter', 'K', 120000, '2026-02-04', 'transport', false),
  ]

  const splits = [
    ...Object.entries(calculateEqualSplits(900000, ['A', 'R', 'N', 'K'])).map(([id, amountMinor]) => split('hotel', id, amountMinor)),
    ...Object.entries(calculateEqualSplits(240000, ['A', 'R', 'K'])).map(([id, amountMinor]) => split('dinner', id, amountMinor)),
    ...Object.entries(calculateEqualSplits(120000, ['A', 'R', 'N', 'K'])).map(([id, amountMinor]) => split('scooter', id, amountMinor)),
  ]

  it('calculates exact balances and simplified settlements', () => {
    const balances = calculateMemberBalances(members, expenses, splits)
    expect(balances.find(b => b.memberId === 'A')?.netBalanceMinor).toBe(565000)
    expect(balances.find(b => b.memberId === 'R')?.netBalanceMinor).toBe(-95000)
    expect(balances.find(b => b.memberId === 'N')?.netBalanceMinor).toBe(-255000)
    expect(balances.find(b => b.memberId === 'K')?.netBalanceMinor).toBe(-215000)

    expect(simplifyDebts(balances)).toEqual([
      { fromMemberId: 'N', fromName: 'Neha', toMemberId: 'A', toName: 'Aman', amountMinor: 255000 },
      { fromMemberId: 'K', fromName: 'Karan', toMemberId: 'A', toName: 'Aman', amountMinor: 215000 },
      { fromMemberId: 'R', fromName: 'Riya', toMemberId: 'A', toName: 'Aman', amountMinor: 95000 },
    ])
  })

  it('computes full trip analytics', () => {
    const analytics = computeTripAnalytics(members, expenses, splits)
    expect(analytics.totalSpendMinor).toBe(1260000)
    expect(analytics.perPersonAvgMinor).toBe(315000)
    expect(analytics.categoryBreakdown.find(entry => entry.category === 'stay')?.amountMinor).toBe(900000)
    expect(analytics.dayWiseSpending).toEqual([
      { date: '2026-02-02', amountMinor: 1140000, amount_minor: 1140000 },
      { date: '2026-02-04', amountMinor: 120000, amount_minor: 120000 },
    ])
  })
})

describe('edge cases and guards', () => {
  it('guards NaN, Infinity, and unsafe integers in minor units and formatting', () => {
    expect(toMinorUnits(Number.NaN)).toBe(0)
    expect(toMinorUnits(Number.POSITIVE_INFINITY)).toBe(0)
    expect(toMinorUnits(Number.NEGATIVE_INFINITY)).toBe(0)
    expect(formatCurrency(Number.NaN, 'USD')).toBe('$0.00')
    expect(formatCurrency(2550, 'USD')).toBe('$25.50')
  })

  it('guards zero, negative, non-integer, and empty member lists in calculateEqualSplits', () => {
    expect(calculateEqualSplits(1000, [])).toEqual({})
    expect(calculateEqualSplits(0, ['A', 'B'])).toEqual({ A: 0, B: 0 })
    expect(calculateEqualSplits(-500, ['A', 'B'])).toEqual({ A: 0, B: 0 })
    expect(calculateEqualSplits(Number.NaN, ['A', 'B'])).toEqual({ A: 0, B: 0 })
    expect(calculateEqualSplits(100, ['B', 'A', 'B'])).toEqual({ A: 50, B: 50 })
  })

  it('handles invalid dates and exact boundary timestamps in getEligibleMemberIds', () => {
    const members = [
      member('A', '2026-02-01T10:00:00.000Z', '2026-02-05T10:00:00.000Z'),
      member('B', 'invalid-date', null),
    ]
    expect(getEligibleMemberIds(members, 'not-a-date', false)).toEqual([])
    expect(getEligibleMemberIds(members, '2026-02-01T10:00:00.000Z', false)).toEqual(['A'])
    expect(getEligibleMemberIds(members, '2026-02-05T10:00:00.000Z', false)).toEqual(['A'])
    expect(getEligibleMemberIds(members, '2026-02-05T10:00:01.000Z', false)).toEqual([])
  })

  it('validates FinanceSplit arrays and non-integer values in validateExactSplits', () => {
    expect(validateExactSplits(1000, [split('e1', 'A', 400), split('e1', 'B', 600)])).toEqual({
      valid: true,
      remainingMinor: 0,
    })
    expect(validateExactSplits(1000, [100.5, 899.5])).toEqual({
      valid: false,
      remainingMinor: 1000,
    })
  })

  it('supports snake_case balances in simplifyDebts and empty analytics', () => {
    const transfers = simplifyDebts([
      { member_id: 'A', display_name: 'Aman', netBalance_minor: 500 },
      { member_id: 'B', display_name: 'Riya', netBalance_minor: 500 },
      { member_id: 'C', display_name: 'Karan', netBalance_minor: -1000 },
      { member_id: 'D', display_name: 'Neha', netBalance_minor: 0 },
    ])
    expect(transfers).toEqual([
      { fromMemberId: 'C', fromName: 'Karan', toMemberId: 'A', toName: 'Aman', amountMinor: 500 },
      { fromMemberId: 'C', fromName: 'Karan', toMemberId: 'B', toName: 'Riya', amountMinor: 500 },
    ])

    const emptyAnalytics = computeTripAnalytics([], [], [])
    expect(emptyAnalytics).toEqual({
      totalSpendMinor: 0,
      perPersonAvgMinor: 0,
      categoryBreakdown: [],
      dayWiseSpending: [],
      paidVsConsumed: [],
    })
  })
})
