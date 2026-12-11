import { useMemo } from 'react'
import { calculateMemberBalances, formatCurrency, simplifyDebts } from '../utils/finance'
import type { Expense, ExpenseSplit, TripMember } from '../types/database'

interface Props {
  members: TripMember[]
  expenses: Expense[]
  splits: ExpenseSplit[]
  currency: string
  compact?: boolean
}

export default function LiveBalancesBar({ members, expenses, splits, currency, compact = false }: Props) {
  const balances = useMemo(
    () => calculateMemberBalances(members, expenses, splits),
    [members, expenses, splits],
  )
  const transfers = useMemo(() => simplifyDebts(balances), [balances])

  return (
    <section
      aria-label="Live member balances"
      className={compact ? 'flex gap-2 overflow-x-auto pb-1' : 'grid gap-2 sm:grid-cols-2 lg:grid-cols-3'}
    >
      {balances.map(balance => {
        const net = balance.netBalanceMinor
        const tone = net > 0
          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
          : net < 0
            ? 'border-red-200 bg-red-50 text-red-800'
            : 'border-slate-200 bg-slate-50 text-slate-700'
        const amount = formatCurrency(Math.abs(net), currency)

        let relationText = ''
        if (net < 0) {
          const recipients = transfers.filter(transfer => transfer.fromMemberId === balance.memberId)
          relationText = recipients.length === 1
            ? `→ to ${recipients[0].toName}`
            : recipients.length > 1
              ? `→ to ${recipients.map(recipient => `${recipient.toName} (${formatCurrency(recipient.amountMinor, currency)})`).join(', ')}`
              : ''
        } else if (net > 0) {
          const payers = transfers.filter(transfer => transfer.toMemberId === balance.memberId)
          if (payers.length === 1) {
            relationText = `← from ${payers[0].fromName} (${formatCurrency(payers[0].amountMinor, currency)})`
          } else if (payers.length === 2) {
            relationText = `← from ${payers.map(payer => `${payer.fromName} (${formatCurrency(payer.amountMinor, currency)})`).join(', ')}`
          } else if (payers.length > 2) {
            relationText = `← from ${payers.map(payer => payer.fromName).join(', ')}`
          }
        }

        return (
          <div
            key={balance.memberId}
            className={`shrink-0 rounded-xl border px-3 py-2 ${tone} ${compact ? 'min-w-[155px] max-w-[220px]' : 'min-w-0'}`}
          >
            <p className="truncate text-xs font-bold" title={balance.memberName}>
              {balance.memberName}
            </p>
            <p className="mt-0.5 text-sm font-extrabold">
              {net > 0 ? `+${amount} gets back` : net < 0 ? `-${amount} owes` : 'Settled'}
            </p>
            {relationText && <p className="mt-0.5 break-words text-xs leading-snug">{relationText}</p>}
          </div>
        )
      })}
    </section>
  )
}
