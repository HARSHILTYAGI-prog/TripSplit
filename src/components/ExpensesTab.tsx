import { useMemo, useState, type FormEvent } from 'react'
import {
  BedDouble, UtensilsCrossed, Car, Ticket, ShoppingBag, Shapes,
  Plus, Pencil, Trash2, ChevronDown, ChevronUp, X, ShieldCheck,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/auth-context'
import LiveBalancesBar from './LiveBalancesBar'
import ModalDialog from './ModalDialog'
import {
  calculateEqualSplits,
  formatCurrency,
  getEligibleMemberIds,
  toMinorUnits,
  validateExactSplits,
} from '../utils/finance'
import { getErrorMessage, toLocalDateTimeInput } from '../utils/format'
import { MAX_EXPENSE_MAJOR, MAX_TEXT_SHORT, sanitizeText, validateExpenseAmount } from '../utils/validation'
import type { Expense, ExpenseCategory, ExpenseSplit, SplitType, TripMember } from '../types/database'

interface Props {
  tripId: string
  tripStatus: 'active' | 'closed'
  currency: string
  members: TripMember[]
  expenses: Expense[]
  splits: ExpenseSplit[]
  isAdmin: boolean
  onChanged: () => void
}

const categories: Array<{ value: ExpenseCategory; label: string; icon: typeof BedDouble }> = [
  { value: 'stay', label: 'Stay', icon: BedDouble },
  { value: 'food', label: 'Food', icon: UtensilsCrossed },
  { value: 'transport', label: 'Transport', icon: Car },
  { value: 'activities', label: 'Activities', icon: Ticket },
  { value: 'shopping', label: 'Shopping', icon: ShoppingBag },
  { value: 'other', label: 'Other', icon: Shapes },
]

export default function ExpensesTab({
  tripId,
  tripStatus,
  currency,
  members,
  expenses,
  splits,
  isAdmin,
  onChanged,
}: Props) {
  const [categoryFilter, setCategoryFilter] = useState<ExpenseCategory | 'all'>('all')
  const [memberFilter, setMemberFilter] = useState('all')
  const [expanded, setExpanded] = useState<string | null>(null)
  const [modalExpense, setModalExpense] = useState<Expense | null | undefined>(undefined)
  const [actionError, setActionError] = useState('')

  const filtered = useMemo(
    () =>
      expenses
        .filter(expense => categoryFilter === 'all' || expense.category === categoryFilter)
        .filter(expense => memberFilter === 'all' || expense.paid_by_member_id === memberFilter)
        .sort((a, b) => `${b.expense_date}${b.created_at}`.localeCompare(`${a.expense_date}${a.created_at}`)),
    [expenses, categoryFilter, memberFilter],
  )

  const deleteExpense = async (expense: Expense) => {
    if (tripStatus === 'closed') return
    if (!window.confirm(`Delete "${expense.title}"?`)) return
    setActionError('')
    const { error } = await supabase.from('expenses').delete().eq('id', expense.id)
    if (error) setActionError(error.message)
    else onChanged()
  }

  return (
    <section aria-label="Trip expenses" className="space-y-5">
      <LiveBalancesBar members={members} expenses={expenses} splits={splits} currency={currency} />

      {actionError && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
          {actionError}
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-2 overflow-x-auto">
          <div>
            <label htmlFor="expense-category-filter" className="sr-only">
              Filter by category
            </label>
            <select
              id="expense-category-filter"
              value={categoryFilter}
              onChange={event => setCategoryFilter(event.target.value as ExpenseCategory | 'all')}
              className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
            >
              <option value="all">All categories</option>
              {categories.map(category => (
                <option key={category.value} value={category.value}>
                  {category.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="expense-member-filter" className="sr-only">
              Filter by payer
            </label>
            <select
              id="expense-member-filter"
              value={memberFilter}
              onChange={event => setMemberFilter(event.target.value)}
              className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
            >
              <option value="all">All payers</option>
              {members.map(member => (
                <option key={member.id} value={member.id}>
                  {member.display_name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {tripStatus !== 'closed' && (
          <button
            type="button"
            onClick={() => setModalExpense(null)}
            className="flex h-11 items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-bold text-white transition hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
          >
            <Plus size={18} aria-hidden="true" /> Add Expense
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <Shapes className="mx-auto text-slate-500" aria-hidden="true" />
          <h2 className="mt-3 font-bold text-slate-900">No expenses yet</h2>
          <p className="mt-1 text-sm text-slate-600">Add the first one for this trip.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(expense => {
            const payer = members.find(member => member.id === expense.paid_by_member_id)
            const isExpanded = expanded === expense.id
            const expenseSplits = splits.filter(split => split.expense_id === expense.id)
            const category = categories.find(item => item.value === expense.category) ?? categories[5]
            const Icon = category.icon
            return (
              <article key={expense.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  aria-controls={`expense-details-${expense.id}`}
                  onClick={() => setExpanded(isExpanded ? null : expense.id)}
                  className="flex w-full items-center gap-3 p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-600"
                >
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-700">
                    <Icon size={19} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate font-bold text-slate-900">{expense.title}</span>
                      {expense.is_fixed_cost && (
                        <span className="shrink-0 rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold text-violet-800">
                          Fixed cost
                        </span>
                      )}
                    </span>
                    <span className="mt-1 block text-xs text-slate-600">
                      Paid by {payer?.display_name ?? 'Unknown'} ·{' '}
                      {new Date(expense.expense_date).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block font-extrabold text-slate-900">{formatCurrency(expense.amount_minor, currency)}</span>
                    <span className="mt-1 block text-slate-500">
                      {isExpanded ? <ChevronUp size={17} aria-hidden="true" /> : <ChevronDown size={17} aria-hidden="true" />}
                    </span>
                  </span>
                </button>

                {isExpanded && (
                  <div id={`expense-details-${expense.id}`} className="border-t border-slate-100 px-4 py-4">
                    <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-600">Split breakdown</p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {expenseSplits.map(split => {
                        const member = members.find(item => item.id === split.member_id)
                        return (
                          <div key={split.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm">
                            <span className="text-slate-800">{member?.display_name ?? 'Member'}</span>
                            <strong className="text-slate-900">{formatCurrency(split.share_minor, currency)}</strong>
                          </div>
                        )
                      })}
                    </div>
                    {tripStatus !== 'closed' && (
                      <div className="mt-4 flex justify-end gap-2">
                        <button
                          type="button"
                          aria-label={`Edit ${expense.title}`}
                          onClick={() => setModalExpense(expense)}
                          className="flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                        >
                          <Pencil size={14} aria-hidden="true" /> Edit
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${expense.title}`}
                          onClick={() => void deleteExpense(expense)}
                          className="flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                        >
                          <Trash2 size={14} aria-hidden="true" /> Delete
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}

      {modalExpense !== undefined && (
        <ExpenseModal
          tripId={tripId}
          expense={modalExpense}
          currency={currency}
          members={members}
          splits={splits}
          isAdmin={isAdmin}
          onClose={() => setModalExpense(undefined)}
          onSaved={onChanged}
        />
      )}
    </section>
  )
}

function ExpenseModal({
  tripId,
  expense,
  currency,
  members,
  splits,
  isAdmin,
  onClose,
  onSaved,
}: {
  tripId: string
  expense: Expense | null
  currency: string
  members: TripMember[]
  splits: ExpenseSplit[]
  isAdmin: boolean
  onClose: () => void
  onSaved: () => void
}) {
  const { user } = useAuth()
  const existingSplits = expense ? splits.filter(split => split.expense_id === expense.id) : []
  const [title, setTitle] = useState(expense?.title ?? '')
  const [amount, setAmount] = useState(expense ? (expense.amount_minor / 100).toFixed(2) : '')
  const [category, setCategory] = useState<ExpenseCategory>(expense?.category ?? 'stay')
  const [expenseDate, setExpenseDate] = useState(() => toLocalDateTimeInput(expense?.expense_date))
  const [paidBy, setPaidBy] = useState(
    () => expense?.paid_by_member_id ?? members.find(member => member.user_id === user?.id)?.id ?? '',
  )
  const [fixed, setFixed] = useState(expense?.is_fixed_cost ?? false)
  const [splitType, setSplitType] = useState<SplitType>(existingSplits[0]?.split_type ?? 'equal')
  const [selected, setSelected] = useState<string[]>(() => {
    const initialDate = toLocalDateTimeInput(expense?.expense_date)
    const initialEligible = getEligibleMemberIds(members, initialDate, expense?.is_fixed_cost ?? false)
    if (existingSplits.length > 0) {
      const kept = existingSplits.map(split => split.member_id).filter(id => initialEligible.includes(id))
      return kept.length > 0 ? kept : initialEligible
    }
    return initialEligible
  })
  const [adminOverride, setAdminOverride] = useState(false)
  const [overrides, setOverrides] = useState<Record<string, boolean>>({})
  const [exact, setExact] = useState<Record<string, string>>(
    Object.fromEntries(existingSplits.map(split => [split.member_id, (split.share_minor / 100).toFixed(2)])),
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const eligibleIds = useMemo(
    () => getEligibleMemberIds(members, expenseDate, fixed),
    [members, expenseDate, fixed],
  )

  const syncEligibility = (nextDate: string, nextFixed: boolean) => {
    const nextEligible = getEligibleMemberIds(members, nextDate, nextFixed)
    setSelected(current => {
      const kept = current.filter(id => nextEligible.includes(id))
      return kept.length > 0 ? kept : nextEligible
    })
  }

  const parsedAmount = Number(amount)
  const amountMinor = Number.isFinite(parsedAmount) ? toMinorUnits(parsedAmount) : 0
  const equalPreview = calculateEqualSplits(amountMinor, selected)
  const exactArray = selected.map(id => toMinorUnits(Number(exact[id] || 0)))
  const exactValidation = validateExactSplits(amountMinor, exactArray)

  const isIneligible = (member: TripMember) => !eligibleIds.includes(member.id)
  const ineligibilityReason = (member: TripMember) => {
    if (!member.joined_at) return 'Ineligible'
    if (new Date(member.joined_at).getTime() > new Date(expenseDate).getTime()) return 'Joined after this date'
    return 'Left before this date'
  }

  const toggleMember = (memberId: string) => {
    setSelected(current => (current.includes(memberId) ? current.filter(id => id !== memberId) : [...current, memberId]))
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    const nextFieldErrors: Record<string, string> = {}
    const cleanTitle = sanitizeText(title, MAX_TEXT_SHORT)
    if (!cleanTitle) {
      nextFieldErrors.title = 'Expense title is required.'
    }
    const amountValidation = validateExpenseAmount(amount)
    if (!amountValidation.valid) {
      nextFieldErrors.amount = amountValidation.error ?? 'Enter a valid positive amount.'
    }
    if (selected.length === 0) {
      nextFieldErrors.members = 'Select at least one member.'
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors)
      setError(Object.values(nextFieldErrors)[0])
      return
    }
    setFieldErrors({})

    if (splitType === 'exact' && !exactValidation.valid) {
      setError(`Assign exactly ${formatCurrency(amountValidation.amountMinor, currency)}`)
      return
    }

    const ownMember = members.find(member => member.user_id === user?.id && member.trip_id === tripId && member.left_at == null)
    const resolvedPaidBy = paidBy || ownMember?.id
    const payer = members.find(member => member.id === resolvedPaidBy && member.trip_id === tripId)

    if (!payer) {
      setError('Could not resolve your trip member row. Refresh and try again.')
      return
    }

    const invalidSplitMember = selected.find(memberId => {
      const member = members.find(item => item.id === memberId)
      return !member || member.trip_id !== tripId
    })
    if (invalidSplitMember) {
      setError('One of the selected split members does not belong to this trip.')
      return
    }

    setSaving(true)
    try {
      const payload = {
        trip_id: tripId,
        paid_by_member_id: payer.id,
        title: cleanTitle,
        amount_minor: amountValidation.amountMinor,
        category,
        is_fixed_cost: fixed,
        expense_date: new Date(expenseDate).toISOString(),
      }
      let expenseId = expense?.id
      if (expenseId) {
        const { error: updateError } = await supabase.from('expenses').update(payload).eq('id', expenseId)
        if (updateError) throw updateError
        const { error: deleteError } = await supabase.from('expense_splits').delete().eq('expense_id', expenseId)
        if (deleteError) throw deleteError
      } else {
        const { data, error: insertError } = await supabase.from('expenses').insert(payload).select('id').single()
        if (insertError) throw insertError
        expenseId = data.id
      }

      const splitRows =
        splitType === 'equal'
          ? selected.map(memberId => ({
              expense_id: expenseId,
              member_id: memberId,
              share_minor: equalPreview[memberId] ?? 0,
              split_type: 'equal' as SplitType,
            }))
          : selected.map(memberId => ({
              expense_id: expenseId,
              member_id: memberId,
              share_minor: toMinorUnits(Number(exact[memberId] || 0)),
              split_type: 'exact' as SplitType,
            }))

      const { error: splitError } = await supabase.from('expense_splits').insert(splitRows)
      if (splitError) throw splitError
      onSaved()
      onClose()
    } catch (caught) {
      setError(getErrorMessage(caught, 'Could not save expense'))
    } finally {
      setSaving(false)
    }
  }

  const field = 'mt-1.5 h-11 w-full rounded-xl border border-slate-300 px-3 outline-none focus:border-teal-700 focus-visible:ring-2 focus-visible:ring-teal-600/30'

  return (
    <ModalDialog
      titleId="expense-modal-title"
      onClose={onClose}
      disableClose={saving}
      maxWidthClass="sm:max-w-2xl"
    >
      <form onSubmit={submit} noValidate className="p-5 sm:p-6">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-teal-800">Expense</p>
            <h2 id="expense-modal-title" className="mt-1 text-xl font-bold text-slate-900">
              {expense ? 'Edit Expense' : 'Quick Add Expense'}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close expense dialog"
            onClick={onClose}
            className="grid h-9 w-9 place-items-center rounded-full bg-slate-100 text-slate-700 hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {error && (
          <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
            {error}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="expense-title-input" className="block text-sm font-semibold text-slate-800">
              Title
            </label>
            <input
              id="expense-title-input"
              required
              maxLength={MAX_TEXT_SHORT}
              aria-invalid={Boolean(fieldErrors.title)}
              aria-describedby={fieldErrors.title ? 'expense-title-error' : undefined}
              value={title}
              onChange={event => setTitle(event.target.value)}
              placeholder="Dinner at the haveli"
              className={field}
            />
            {fieldErrors.title && (
              <p id="expense-title-error" className="mt-1 text-xs font-medium text-red-700">
                {fieldErrors.title}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="expense-amount-input" className="block text-sm font-semibold text-slate-800">
              Amount ({currency})
            </label>
            <input
              id="expense-amount-input"
              required
              type="number"
              min="0.01"
              max={MAX_EXPENSE_MAJOR}
              step="0.01"
              aria-invalid={Boolean(fieldErrors.amount)}
              aria-describedby={fieldErrors.amount ? 'expense-amount-error' : undefined}
              value={amount}
              onChange={event => setAmount(event.target.value)}
              placeholder="2400.00"
              className={field}
            />
            {fieldErrors.amount && (
              <p id="expense-amount-error" className="mt-1 text-xs font-medium text-red-700">
                {fieldErrors.amount}
              </p>
            )}
          </div>
        </div>

        <fieldset className="mt-4">
          <legend className="text-sm font-semibold text-slate-800">Category</legend>
          <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6">
            {categories.map(item => {
              const Icon = item.icon
              return (
                <button
                  type="button"
                  key={item.value}
                  aria-pressed={category === item.value}
                  onClick={() => setCategory(item.value)}
                  className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                    category === item.value
                      ? 'border-teal-700 bg-teal-50 text-teal-800'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Icon size={18} aria-hidden="true" />
                  {item.label}
                </button>
              )
            })}
          </div>
        </fieldset>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="expense-date-input" className="block text-sm font-semibold text-slate-800">
              Expense Date &amp; Time
            </label>
            <input
              id="expense-date-input"
              required
              type="datetime-local"
              value={expenseDate}
              onChange={event => {
                const nextDate = event.target.value
                setExpenseDate(nextDate)
                syncEligibility(nextDate, fixed)
              }}
              className={field}
            />
          </div>

          <div>
            <label htmlFor="expense-paid-by-select" className="block text-sm font-semibold text-slate-800">
              Paid By
            </label>
            <select
              id="expense-paid-by-select"
              required
              value={paidBy}
              onChange={event => setPaidBy(event.target.value)}
              className={field}
            >
              <option value="" disabled>
                Select payer
              </option>
              {members.map(member => (
                <option key={member.id} value={member.id}>
                  {member.display_name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between rounded-xl border border-slate-200 px-4 py-3">
          <label htmlFor="expense-fixed-checkbox" className="flex-1 cursor-pointer pr-3">
            <span className="block text-sm font-bold text-slate-900">Fixed / Upfront Cost</span>
            <span className="text-xs text-slate-600">Hotel, tickets, cab and other shared costs</span>
          </label>
          <input
            id="expense-fixed-checkbox"
            type="checkbox"
            checked={fixed}
            onChange={event => {
              const nextFixed = event.target.checked
              setFixed(nextFixed)
              syncEligibility(expenseDate, nextFixed)
            }}
            className="h-5 w-5 accent-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
          />
        </div>

        <div className="mt-5">
          <div className="flex items-center justify-between">
            <p className="text-sm font-bold text-slate-800">Split Type</p>
            {splitType === 'exact' && (
              <span
                role="status"
                aria-live="polite"
                className={`rounded-full px-3 py-1 text-xs font-bold ${
                  exactValidation.valid ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900'
                }`}
              >
                Remaining: {formatCurrency(exactValidation.remainingMinor, currency)}
              </span>
            )}
          </div>
          <div role="group" aria-label="Split type" className="mt-2 grid grid-cols-2 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              aria-pressed={splitType === 'equal'}
              onClick={() => setSplitType('equal')}
              className={`rounded-lg py-2 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                splitType === 'equal' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Equal Split
            </button>
            <button
              type="button"
              aria-pressed={splitType === 'exact'}
              onClick={() => setSplitType('exact')}
              className={`rounded-lg py-2 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                splitType === 'exact' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Exact Amounts
            </button>
          </div>
        </div>

        {isAdmin && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2.5 text-violet-900">
            <ShieldCheck size={17} aria-hidden="true" />
            <input
              id="expense-admin-override"
              type="checkbox"
              checked={adminOverride}
              onChange={event => setAdminOverride(event.target.checked)}
              className="accent-violet-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-600"
            />
            <label htmlFor="expense-admin-override" className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 cursor-pointer">
              <span className="text-sm font-bold">Admin Override</span>
              <span className="text-xs font-normal text-slate-700">
                — Allows including members who joined after or left before this expense.
              </span>
            </label>
          </div>
        )}

        <div className="mt-4 space-y-2">
          {members.map(member => {
            const ineligible = isIneligible(member)
            const checked = selected.includes(member.id)
            const memberCheckboxId = `split-member-${member.id}`
            return (
              <div
                key={member.id}
                className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 ${
                  ineligible ? 'border-slate-200 bg-slate-50 opacity-75' : 'border-slate-200'
                }`}
              >
                <input
                  id={memberCheckboxId}
                  type="checkbox"
                  checked={checked}
                  onChange={() => {
                    if (eligibleIds.includes(member.id) || (isAdmin && adminOverride)) {
                      toggleMember(member.id)
                    }
                  }}
                  disabled={!eligibleIds.includes(member.id) && !(isAdmin && adminOverride)}
                  className="h-4 w-4 accent-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                />
                <label htmlFor={memberCheckboxId} className="min-w-0 flex-1 cursor-pointer">
                  <span className="block text-sm font-bold text-slate-900">{member.display_name}</span>
                  {ineligible && (
                    <span className="mt-1 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                      {ineligibilityReason(member)}
                    </span>
                  )}
                </label>
                {ineligible && isAdmin && adminOverride && (
                  <button
                    type="button"
                    onClick={() => {
                      setOverrides(values => ({ ...values, [member.id]: !values[member.id] }))
                      toggleMember(member.id)
                    }}
                    className={`rounded-lg px-2 py-1 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-600 ${
                      overrides[member.id] ? 'bg-violet-200 text-violet-900' : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {overrides[member.id] ? 'Included' : 'Include'}
                  </button>
                )}
                {splitType === 'equal' && checked && (
                  <span className="text-sm font-extrabold text-slate-900">
                    {formatCurrency(equalPreview[member.id] ?? 0, currency)}
                  </span>
                )}
                {splitType === 'exact' && checked && (
                  <input
                    type="number"
                    min="0"
                    max={MAX_EXPENSE_MAJOR}
                    step="0.01"
                    aria-label={`Exact share for ${member.display_name}`}
                    value={exact[member.id] ?? ''}
                    onChange={event => setExact(values => ({ ...values, [member.id]: event.target.value }))}
                    className="h-9 w-24 rounded-lg border border-slate-300 px-2 text-right text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                  />
                )}
              </div>
            )
          })}
        </div>

        <button
          type="submit"
          disabled={saving || (splitType === 'exact' && !exactValidation.valid)}
          className="mt-5 h-12 w-full rounded-xl bg-teal-700 font-bold text-white transition hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? 'Saving…' : expense ? 'Save Changes' : 'Add Expense'}
        </button>
      </form>
    </ModalDialog>
  )
}
