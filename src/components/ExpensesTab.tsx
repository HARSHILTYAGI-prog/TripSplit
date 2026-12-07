import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  BedDouble, UtensilsCrossed, Car, Ticket, ShoppingBag, Shapes,
  Plus, Pencil, Trash2, ChevronDown, ChevronUp, X, ShieldCheck,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import LiveBalancesBar from './LiveBalancesBar'
import {
  calculateEqualSplits,
  formatCurrency,
  getEligibleMemberIds,
  toMinorUnits,
  validateExactSplits,
} from '../utils/finance'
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

const toLocalDateTime = (value?: string) => {
  const date = value ? new Date(value) : new Date()
  if (Number.isNaN(date.getTime())) return ''
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${year}-${month}-${day}T${hours}:${minutes}`
}

export default function ExpensesTab({ tripId, tripStatus, currency, members, expenses, splits, isAdmin, onChanged }: Props) {
  const [categoryFilter, setCategoryFilter] = useState<ExpenseCategory | 'all'>('all')
  const [memberFilter, setMemberFilter] = useState('all')
  const [expanded, setExpanded] = useState<string | null>(null)
  const [modalExpense, setModalExpense] = useState<Expense | null | undefined>(undefined)

  const filtered = useMemo(() => expenses
    .filter(expense => categoryFilter === 'all' || expense.category === categoryFilter)
    .filter(expense => memberFilter === 'all' || expense.paid_by_member_id === memberFilter)
    .sort((a, b) => `${b.expense_date}${b.created_at}`.localeCompare(`${a.expense_date}${a.created_at}`)),
  [expenses, categoryFilter, memberFilter])

  const deleteExpense = async (expense: Expense) => {
    if (tripStatus === 'closed') return
    if (!window.confirm(`Delete "${expense.title}"?`)) return
    const { error } = await supabase.from('expenses').delete().eq('id', expense.id)
    if (error) window.alert(error.message)
    else onChanged()
  }

  return <div className="space-y-5">
    <LiveBalancesBar members={members} expenses={expenses} splits={splits} currency={currency} />

    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex gap-2 overflow-x-auto"><select value={categoryFilter} onChange={event => setCategoryFilter(event.target.value as ExpenseCategory | 'all')} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold"><option value="all">All categories</option>{categories.map(category => <option key={category.value} value={category.value}>{category.label}</option>)}</select><select value={memberFilter} onChange={event => setMemberFilter(event.target.value)} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold"><option value="all">All payers</option>{members.map(member => <option key={member.id} value={member.id}>{member.display_name}</option>)}</select></div>
      {tripStatus !== 'closed' && <button onClick={() => setModalExpense(null)} className="flex h-11 items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 text-sm font-bold text-white"><Plus size={18} /> Add Expense</button>}
    </div>

    {filtered.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center"><Shapes className="mx-auto text-slate-400" /><h2 className="mt-3 font-bold">No expenses yet</h2><p className="mt-1 text-sm text-slate-500">Add the first one for this trip.</p></div> : <div className="space-y-3">
      {filtered.map(expense => {
        const payer = members.find(member => member.id === expense.paid_by_member_id)
        const isExpanded = expanded === expense.id
        const expenseSplits = splits.filter(split => split.expense_id === expense.id)
        const category = categories.find(item => item.value === expense.category) ?? categories[5]
        const Icon = category.icon
        return <article key={expense.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <button onClick={() => setExpanded(isExpanded ? null : expense.id)} className="flex w-full items-center gap-3 p-4 text-left">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-600"><Icon size={19} /></span>
            <span className="min-w-0 flex-1"><span className="flex items-center gap-2"><span className="truncate font-bold">{expense.title}</span>{expense.is_fixed_cost && <span className="shrink-0 rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold text-violet-700">Fixed cost</span>}</span><span className="mt-1 block text-xs text-slate-500">Paid by {payer?.display_name ?? 'Unknown'} · {new Date(expense.expense_date).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span></span>
            <span className="shrink-0 text-right"><span className="block font-extrabold">{formatCurrency(expense.amount_minor, currency)}</span><span className="mt-1 block text-slate-400">{isExpanded ? <ChevronUp size={17} /> : <ChevronDown size={17} />}</span></span>
          </button>
          {isExpanded && <div className="border-t border-slate-100 px-4 py-4">
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">Split breakdown</p>
            <div className="grid gap-2 sm:grid-cols-2">{expenseSplits.map(split => { const member = members.find(item => item.id === split.member_id); return <div key={split.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm"><span>{member?.display_name ?? 'Member'}</span><strong>{formatCurrency(split.share_minor, currency)}</strong></div> })}</div>
            {tripStatus !== 'closed' && <div className="mt-4 flex justify-end gap-2"><button onClick={() => setModalExpense(expense)} className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold"><Pencil size={14} /> Edit</button><button onClick={() => void deleteExpense(expense)} className="flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700"><Trash2 size={14} /> Delete</button></div>}
          </div>}
        </article>
      })}
    </div>}

    {modalExpense !== undefined && <ExpenseModal tripId={tripId} expense={modalExpense} currency={currency} members={members} splits={splits} isAdmin={isAdmin} onClose={() => setModalExpense(undefined)} onSaved={onChanged} />}
  </div>
}

function ExpenseModal({ tripId, expense, currency, members, splits, isAdmin, onClose, onSaved }: {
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
  const [expenseDate, setExpenseDate] = useState(toLocalDateTime(expense?.expense_date ?? new Date().toISOString()))
  const [paidBy, setPaidBy] = useState(expense?.paid_by_member_id ?? '')
  const [fixed, setFixed] = useState(expense?.is_fixed_cost ?? false)
  const [splitType, setSplitType] = useState<SplitType>(existingSplits[0]?.split_type ?? 'equal')
  const [selected, setSelected] = useState<string[]>(existingSplits.map(split => split.member_id))
  const [adminOverride, setAdminOverride] = useState(false)
  const [overrides, setOverrides] = useState<Record<string, boolean>>({})
  const [exact, setExact] = useState<Record<string, string>>(Object.fromEntries(existingSplits.map(split => [split.member_id, (split.share_minor / 100).toFixed(2)])))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!paidBy) {
      const own = members.find(member => member.user_id === user?.id)
      if (own) setPaidBy(own.id)
    }
  }, [members, paidBy, user])

  const eligibleIds = useMemo(() => getEligibleMemberIds(members, expenseDate, fixed), [members, expenseDate, fixed])

  useEffect(() => {
    setSelected(current => {
      const kept = current.filter(id => eligibleIds.includes(id))
      if (expense) return kept.length ? kept : eligibleIds
      return kept.length ? kept : eligibleIds
    })
  }, [eligibleIds, expense])

  const amountMinor = toMinorUnits(Number(amount) || 0)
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
    setSelected(current => current.includes(memberId) ? current.filter(id => id !== memberId) : [...current, memberId])
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    if (!title.trim() || amountMinor <= 0 || selected.length === 0) { setError('Title, amount, and at least one member are required'); return }
    if (splitType === 'exact' && !exactValidation.valid) { setError(`Assign exactly ${formatCurrency(amountMinor, currency)}`); return }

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
        title: title.trim(),
        amount_minor: amountMinor,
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

      const splitRows = splitType === 'equal'
        ? selected.map(memberId => ({ expense_id: expenseId, member_id: memberId, share_minor: equalPreview[memberId] ?? 0, split_type: 'equal' as SplitType }))
        : selected.map(memberId => ({ expense_id: expenseId, member_id: memberId, share_minor: toMinorUnits(Number(exact[memberId] || 0)), split_type: 'exact' as SplitType }))

      const { error: splitError } = await supabase.from('expense_splits').insert(splitRows)
      if (splitError) throw splitError
      onSaved()
      onClose()
    } catch (caught) {
      const message = typeof caught === 'object' && caught !== null && 'message' in caught
        ? String((caught as { message?: unknown }).message)
        : caught instanceof Error
          ? caught.message
          : 'Could not save expense'
      console.error('Supabase expense save failed:', caught)
      setError(message)
    } finally {
      setSaving(false)
    }
  }

  const field = 'mt-1.5 h-11 w-full rounded-xl border border-slate-300 px-3 outline-none focus:border-teal-600'

  return <div className="fixed inset-0 z-50 grid place-items-end bg-slate-950/40 p-0 backdrop-blur-sm sm:place-items-center sm:p-4" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <form onSubmit={submit} className="max-h-[94vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:max-w-2xl sm:rounded-3xl sm:p-6">
      <div className="mb-5 flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-wider text-teal-700">Expense</p><h2 className="mt-1 text-xl font-bold">{expense ? 'Edit Expense' : 'Quick Add Expense'}</h2></div><button type="button" onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full bg-slate-100"><X size={18} /></button></div>
      {error && <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-semibold">Title<input required value={title} onChange={event => setTitle(event.target.value)} placeholder="Dinner at the haveli" className={field} /></label>
        <label className="block text-sm font-semibold">Amount ({currency})<input required type="number" min="0.01" step="0.01" value={amount} onChange={event => setAmount(event.target.value)} placeholder="2400.00" className={field} /></label>
      </div>

      <div className="mt-4"><p className="text-sm font-semibold">Category</p><div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6">{categories.map(item => { const Icon = item.icon; return <button type="button" key={item.value} onClick={() => setCategory(item.value)} className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border text-xs font-bold ${category === item.value ? 'border-teal-600 bg-teal-50 text-teal-700' : 'border-slate-200 text-slate-600'}`}><Icon size={18} />{item.label}</button> })}</div></div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-semibold">Expense Date & Time<input required type="datetime-local" value={expenseDate} onChange={event => setExpenseDate(event.target.value)} className={field} /></label>
        <label className="block text-sm font-semibold">Paid By<select required value={paidBy} onChange={event => setPaidBy(event.target.value)} className={field}><option value="" disabled>Select payer</option>{members.map(member => <option key={member.id} value={member.id}>{member.display_name}</option>)}</select></label>
      </div>

      <label className="mt-4 flex items-center justify-between rounded-xl border border-slate-200 px-4 py-3"><span><span className="block text-sm font-bold">Fixed / Upfront Cost</span><span className="text-xs text-slate-500">Hotel, tickets, cab and other shared costs</span></span><input type="checkbox" checked={fixed} onChange={event => setFixed(event.target.checked)} className="h-5 w-5 accent-teal-600" /></label>

      <div className="mt-5"><div className="flex items-center justify-between"><p className="text-sm font-bold">Split Type</p>{splitType === 'exact' && <span className={`rounded-full px-3 py-1 text-xs font-bold ${exactValidation.valid ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>Remaining: {formatCurrency(exactValidation.remainingMinor, currency)}</span>}</div><div className="mt-2 grid grid-cols-2 rounded-xl bg-slate-100 p-1"><button type="button" onClick={() => setSplitType('equal')} className={`rounded-lg py-2 text-sm font-bold ${splitType === 'equal' ? 'bg-white shadow-sm' : 'text-slate-500'}`}>Equal Split</button><button type="button" onClick={() => setSplitType('exact')} className={`rounded-lg py-2 text-sm font-bold ${splitType === 'exact' ? 'bg-white shadow-sm' : 'text-slate-500'}`}>Exact Amounts</button></div></div>

      {isAdmin && <label className="mt-4 flex items-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2.5 text-violet-800"><ShieldCheck size={17} /><input type="checkbox" checked={adminOverride} onChange={event => setAdminOverride(event.target.checked)} className="accent-violet-600" /><span className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5"><span className="text-sm font-bold">Admin Override</span><span className="text-xs font-normal text-slate-500">— Allows including members who joined after or left before this expense.</span></span></label>}

      <div className="mt-4 space-y-2">{members.map(member => {
        const ineligible = isIneligible(member)
        const checked = selected.includes(member.id)
        return <div key={member.id} className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 ${ineligible ? 'border-slate-200 bg-slate-50 opacity-60' : 'border-slate-200'}`}>
          <input type="checkbox" checked={checked} onChange={() => { if (eligibleIds.includes(member.id)) toggleMember(member.id); else if (isAdmin && adminOverride) toggleMember(member.id) }} disabled={!eligibleIds.includes(member.id) && !(isAdmin && adminOverride)} className="h-4 w-4 accent-teal-600" />
          <div className="min-w-0 flex-1"><p className="text-sm font-bold">{member.display_name}</p>{ineligible && <span className="mt-1 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">{ineligibilityReason(member)}</span>}</div>
          {ineligible && isAdmin && adminOverride && <button type="button" onClick={() => { setOverrides(values => ({ ...values, [member.id]: !values[member.id] })); toggleMember(member.id) }} className={`rounded-lg px-2 py-1 text-xs font-bold ${overrides[member.id] ? 'bg-violet-200 text-violet-800' : 'bg-slate-200 text-slate-600'}`}>{overrides[member.id] ? 'Included' : 'Include'}</button>}
          {splitType === 'equal' && checked && <span className="text-sm font-extrabold">{formatCurrency(equalPreview[member.id] ?? 0, currency)}</span>}
          {splitType === 'exact' && checked && <input type="number" min="0" step="0.01" value={exact[member.id] ?? ''} onChange={event => setExact(values => ({ ...values, [member.id]: event.target.value }))} className="h-9 w-24 rounded-lg border border-slate-300 px-2 text-right text-sm" />}
        </div>
      })}</div>

      <button disabled={saving || (splitType === 'exact' && !exactValidation.valid)} className="mt-5 h-12 w-full rounded-xl bg-teal-600 font-bold text-white disabled:cursor-not-allowed disabled:opacity-50">{saving ? 'Saving…' : expense ? 'Save Changes' : 'Add Expense'}</button>
    </form>
  </div>
}
