export interface FinanceMember {
  id: string
  display_name: string
  joined_at: string
  left_at: string | null
}

export interface FinanceExpense {
  id: string
  paid_by_member_id: string
  amount_minor: number
  category: string
  expense_date: string
  is_fixed_cost: boolean
}

export interface FinanceSplit {
  expense_id: string
  member_id: string
  share_minor: number
}

export interface MemberBalance {
  memberId: string
  member_id: string
  memberName: string
  displayName: string
  display_name: string
  totalPaidMinor: number
  totalPaid_minor: number
  totalConsumedMinor: number
  totalConsumed_minor: number
  netBalanceMinor: number
  netBalance_minor: number
}

export interface DebtTransfer {
  fromMemberId: string
  fromName: string
  toMemberId: string
  toName: string
  amountMinor: number
}

export interface CategoryBreakdownEntry {
  category: string
  amountMinor: number
  amount_minor: number
}

export interface DaySpendingEntry {
  date: string
  amountMinor: number
  amount_minor: number
}

export interface PaidVsConsumedEntry {
  memberId: string
  member_id: string
  memberName: string
  displayName: string
  paidMinor: number
  totalPaidMinor: number
  consumedMinor: number
  totalConsumedMinor: number
  netBalanceMinor: number
}

export interface TripAnalytics {
  totalSpendMinor: number
  perPersonAvgMinor: number
  categoryBreakdown: CategoryBreakdownEntry[]
  dayWiseSpending: DaySpendingEntry[]
  paidVsConsumed: PaidVsConsumedEntry[]
}

export function toMinorUnits(amount: number): number {
  if (!Number.isFinite(amount)) return 0
  return Math.round(amount * 100)
}

export function formatCurrency(minor: number, currency: string): string {
  const safeMinor = Number.isSafeInteger(minor) ? minor : 0
  const locale = currency.toUpperCase() === 'USD' ? 'en-US' : 'en-IN'
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: currency.toUpperCase(),
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safeMinor / 100)
}

export function getEligibleMemberIds(
  members: FinanceMember[],
  expenseDate: string,
  isFixedCost: boolean,
): string[] {
  if (isFixedCost) return members.map(member => member.id)

  const expenseTime = new Date(expenseDate).getTime()
  if (!Number.isFinite(expenseTime)) return []

  return members
    .filter(member => {
      const joinedTime = new Date(member.joined_at).getTime()
      if (!Number.isFinite(joinedTime) || joinedTime > expenseTime) return false
      if (member.left_at == null) return true
      const leftTime = new Date(member.left_at).getTime()
      return Number.isFinite(leftTime) && leftTime >= expenseTime
    })
    .map(member => member.id)
}

export function calculateEqualSplits(amountMinor: number, memberIds: string[]): Record<string, number> {
  const sortedIds = [...new Set(memberIds)].sort((a, b) => a.localeCompare(b))
  const n = sortedIds.length
  if (n === 0) return {}

  const safeAmount = Number.isSafeInteger(amountMinor) && amountMinor > 0 ? amountMinor : 0
  const base = Math.floor(safeAmount / n)
  const remainder = safeAmount % n
  const result: Record<string, number> = {}

  sortedIds.forEach((id, index) => {
    result[id] = base + (index < remainder ? 1 : 0)
  })
  return result
}

export function validateExactSplits(
  amountMinor: number,
  splits: number[] | FinanceSplit[],
): { valid: boolean; remainingMinor: number } {
  let sum = 0
  let negative = false

  for (const split of splits) {
    const value = typeof split === 'number' ? split : split.share_minor
    if (!Number.isSafeInteger(value) || value < 0) negative = true
    else sum += value
  }

  const remainingMinor = amountMinor - sum
  return { valid: !negative && sum === amountMinor, remainingMinor }
}

export function calculateMemberBalances(
  members: FinanceMember[],
  expenses: FinanceExpense[],
  splits: FinanceSplit[],
): MemberBalance[] {
  const balances = new Map<string, MemberBalance>()

  for (const member of members) {
    const name = member.display_name
    balances.set(member.id, {
      memberId: member.id,
      member_id: member.id,
      memberName: name,
      displayName: name,
      display_name: name,
      totalPaidMinor: 0,
      totalPaid_minor: 0,
      totalConsumedMinor: 0,
      totalConsumed_minor: 0,
      netBalanceMinor: 0,
      netBalance_minor: 0,
    })
  }

  for (const expense of expenses) {
    const payerId = expense.paid_by_member_id
    const amountMinor = expense.amount_minor
    if (payerId && balances.has(payerId)) {
      const balance = balances.get(payerId)!
      balance.totalPaidMinor += amountMinor
      balance.totalPaid_minor += amountMinor
    }
  }

  for (const split of splits) {
    const memberId = split.member_id
    const shareMinor = split.share_minor
    if (memberId && balances.has(memberId)) {
      const balance = balances.get(memberId)!
      balance.totalConsumedMinor += shareMinor
      balance.totalConsumed_minor += shareMinor
    }
  }

  for (const balance of balances.values()) {
    balance.netBalanceMinor = balance.totalPaidMinor - balance.totalConsumedMinor
    balance.netBalance_minor = balance.netBalanceMinor
  }

  return [...balances.values()].sort((a, b) => a.memberId.localeCompare(b.memberId))
}

export function simplifyDebts(
  balances: Array<Partial<MemberBalance> & {
    memberId?: string
    member_id?: string
    memberName?: string
    displayName?: string
    display_name?: string
    netBalanceMinor?: number
    netBalance_minor?: number
  }>,
): DebtTransfer[] {
  const normalized = balances
    .map(balance => {
      const id = balance.memberId ?? balance.member_id ?? ''
      const name = balance.memberName ?? balance.displayName ?? balance.display_name ?? id
      return {
        id,
        name,
        net: balance.netBalanceMinor ?? balance.netBalance_minor ?? 0,
      }
    })
    .filter(item => item.id && item.net !== 0)
    .sort((a, b) => a.id.localeCompare(b.id))

  const debtors = normalized.filter(item => item.net < 0).sort((a, b) => a.net - b.net || a.id.localeCompare(b.id))
  const creditors = normalized.filter(item => item.net > 0).sort((a, b) => b.net - a.net || a.id.localeCompare(b.id))
  const transfers: DebtTransfer[] = []

  let debtorIndex = 0
  let creditorIndex = 0
  while (debtorIndex < debtors.length && creditorIndex < creditors.length) {
    const debtor = debtors[debtorIndex]
    const creditor = creditors[creditorIndex]
    const amountMinor = Math.min(-debtor.net, creditor.net)

    transfers.push({
      fromMemberId: debtor.id,
      fromName: debtor.name,
      toMemberId: creditor.id,
      toName: creditor.name,
      amountMinor,
    })

    debtor.net += amountMinor
    creditor.net -= amountMinor
    if (debtor.net === 0) debtorIndex += 1
    if (creditor.net === 0) creditorIndex += 1
  }

  return transfers
}

export function computeTripAnalytics(
  members: FinanceMember[],
  expenses: FinanceExpense[],
  splits: FinanceSplit[],
): TripAnalytics {
  let totalSpendMinor = 0
  const categoryMap = new Map<string, number>()
  const dayMap = new Map<string, number>()

  for (const expense of expenses) {
    const amountMinor = expense.amount_minor
    const category = expense.category
    const date = expense.expense_date
    totalSpendMinor += amountMinor
    categoryMap.set(category, (categoryMap.get(category) ?? 0) + amountMinor)
    if (date) dayMap.set(date, (dayMap.get(date) ?? 0) + amountMinor)
  }

  const perPersonAvgMinor = members.length === 0 ? 0 : Math.floor(totalSpendMinor / members.length)

  const categoryBreakdown = [...categoryMap.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([category, amountMinor]) => ({
    category,
    amountMinor,
    amount_minor: amountMinor,
  }))

  const dayWiseSpending = [...dayMap.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([date, amountMinor]) => ({
    date,
    amountMinor,
    amount_minor: amountMinor,
  }))

  const balances = calculateMemberBalances(members, expenses, splits)
  const paidVsConsumed = balances.map(balance => ({
    memberId: balance.memberId,
    member_id: balance.member_id,
    memberName: balance.memberName,
    displayName: balance.displayName,
    paidMinor: balance.totalPaidMinor,
    totalPaidMinor: balance.totalPaidMinor,
    consumedMinor: balance.totalConsumedMinor,
    totalConsumedMinor: balance.totalConsumedMinor,
    netBalanceMinor: balance.netBalanceMinor,
  }))

  return { totalSpendMinor, perPersonAvgMinor, categoryBreakdown, dayWiseSpending, paidVsConsumed }
}
