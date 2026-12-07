import { useMemo, useState } from 'react'
import {
  BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer,
} from 'recharts'
import { CheckCircle2, LockKeyhole, Printer, Share2, RotateCcw, ArrowRight, ReceiptText } from 'lucide-react'
import { supabase } from '../lib/supabase'
import {
  computeTripAnalytics,
  formatCurrency,
  calculateMemberBalances,
  simplifyDebts,
} from '../utils/finance'
import type { Expense, ExpenseSplit, TripMember } from '../types/database'

interface Props {
  tripId: string
  tripName: string
  tripStatus: 'active' | 'closed'
  currency: string
  members: TripMember[]
  expenses: Expense[]
  splits: ExpenseSplit[]
  isAdmin: boolean
  onChanged: () => void
}

const CHART_COLORS = ['#0f766e', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#64748b']

export default function SettlementTab({
  tripId, tripName, tripStatus, currency, members, expenses, splits, isAdmin, onChanged,
}: Props) {
  const [updating, setUpdating] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')

  const analytics = useMemo(() => computeTripAnalytics(members, expenses, splits), [members, expenses, splits])
  const balances = useMemo(() => calculateMemberBalances(members, expenses, splits), [members, expenses, splits])
  const transfers = useMemo(() => simplifyDebts(balances), [balances])

  const paidVsConsumed = analytics.paidVsConsumed.map(row => ({
    name: row.memberName,
    paid: row.paidMinor / 100,
    consumed: row.consumedMinor / 100,
  }))
  const dayData = analytics.dayWiseSpending.map(row => ({ date: row.date, amount: row.amountMinor / 100 }))
  const categoryData = analytics.categoryBreakdown.map(row => ({ name: row.category, amount: row.amountMinor / 100, minor: row.amountMinor }))

  const setStatus = async (status: 'active' | 'closed') => {
    const confirmed = status === 'closed'
      ? window.confirm('Close this trip and finalize the settlement? Editing expenses and the route may be disabled.')
      : window.confirm('Reopen this trip?')
    if (!confirmed) return

    setUpdating(true)
    setError('')
    const { error: updateError } = await supabase.from('trips').update({ status }).eq('id', tripId)
    if (updateError) setError(updateError.message)
    else onChanged()
    setUpdating(false)
  }

  const copyWhatsApp = async () => {
    const lines = [
      `TripSplit — ${tripName}`,
      `Total cost: ${formatCurrency(analytics.totalSpendMinor, currency)}`,
      `Settlement transfers: ${transfers.length}`,
      '',
      ...transfers.map(transfer => `${transfer.fromName} → pays ${transfer.toName}: ${formatCurrency(transfer.amountMinor, currency)}`),
      ...(transfers.length === 0 ? ['All settled! No transfers needed.'] : []),
    ]
    await navigator.clipboard.writeText(lines.join('\n'))
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1800)
  }

  const kpis = [
    { label: 'Total Trip Cost', value: formatCurrency(analytics.totalSpendMinor, currency) },
    { label: 'Per-Person Average', value: formatCurrency(analytics.perPersonAvgMinor, currency) },
    { label: 'Expenses Logged', value: String(expenses.length) },
    { label: 'Transfers Needed', value: String(transfers.length) },
  ]

  return <div className="space-y-5">
    {tripStatus === 'active' ? (
      <div className="rounded-2xl border border-teal-200 bg-teal-50 p-4 sm:flex sm:items-center sm:justify-between sm:gap-4">
        <div><p className="font-bold text-teal-900">Live settlement preview</p><p className="mt-1 text-sm text-teal-700">Transfers update as expenses are added or edited. Finalize when everyone is ready.</p></div>
        {isAdmin && <button disabled={updating} onClick={() => void setStatus('closed')} className="no-print mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-bold text-white sm:mt-0 sm:w-auto"><LockKeyhole size={17} />{updating ? 'Closing…' : 'Close Trip & Finalize Settlement'}</button>}
      </div>
    ) : (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 sm:flex sm:items-center sm:justify-between sm:gap-4">
        <div className="flex items-center gap-3"><CheckCircle2 className="text-emerald-700" /><div><p className="font-bold text-emerald-900">Trip Finalized</p><p className="mt-1 text-sm text-emerald-700">Settlement is locked for this trip.</p></div></div>
        {isAdmin && <button disabled={updating} onClick={() => void setStatus('active')} className="no-print mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-white px-4 text-sm font-bold text-emerald-800 sm:mt-0 sm:w-auto"><RotateCcw size={16} />{updating ? 'Reopening…' : 'Reopen Trip'}</button>}
      </div>
    )}

    {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{kpis.map(kpi => <div key={kpi.label} className="rounded-2xl border border-slate-200 bg-white p-4"><p className="text-xs font-bold text-slate-500">{kpi.label}</p><p className="mt-2 text-lg font-extrabold text-slate-900 sm:text-xl">{kpi.value}</p></div>)}</div>

    <section className="grid gap-4 lg:grid-cols-2">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <h2 className="text-lg font-bold">Category-Wise Breakdown</h2>
        {categoryData.length ? <>
          <ResponsiveContainer width="100%" height={280}><PieChart><Pie data={categoryData} dataKey="amount" nameKey="name" cx="50%" cy="50%" innerRadius={58} outerRadius={95} paddingAngle={2}>{categoryData.map((entry, index) => <Cell key={entry.name} fill={CHART_COLORS[index % CHART_COLORS.length]} />)}</Pie><Tooltip formatter={(value) => formatCurrency(Number(value) * 100, currency)} /></PieChart></ResponsiveContainer>
          <div className="space-y-2">{categoryData.map((entry, index) => { const percentage = analytics.totalSpendMinor === 0 ? 0 : (entry.minor / analytics.totalSpendMinor) * 100; return <div key={entry.name} className="flex items-center justify-between text-sm"><div className="flex items-center gap-2"><span className="h-3 w-3 rounded-full" style={{ backgroundColor: CHART_COLORS[index % CHART_COLORS.length] }} /><span className="font-semibold capitalize">{entry.name}</span></div><span className="text-slate-600"><strong className="text-slate-900">{formatCurrency(entry.minor, currency)}</strong> · {percentage.toFixed(1)}%</span></div> })}</div>
        </> : <div className="grid h-64 place-items-center text-sm text-slate-500">No category data yet</div>}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <h2 className="text-lg font-bold">Day-Wise Spending Trend</h2>
        {dayData.length ? <ResponsiveContainer width="100%" height={280}><BarChart data={dayData} margin={{ top: 15, right: 5, left: 0, bottom: 5 }}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="date" tick={{ fontSize: 11 }} /><YAxis tick={{ fontSize: 11 }} tickFormatter={value => `${currency} ${value}`} /><Tooltip formatter={(value) => formatCurrency(Number(value) * 100, currency)} /><Bar dataKey="amount" fill="#0f766e" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer> : <div className="grid h-64 place-items-center text-sm text-slate-500">No spending trend yet</div>}
      </div>
    </section>

    <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <h2 className="text-lg font-bold">Paid vs. Actual Consumed</h2>
      {paidVsConsumed.length ? <>
        <ResponsiveContainer width="100%" height={280}><BarChart data={paidVsConsumed} margin={{ top: 15, right: 5, left: 0, bottom: 5 }}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" tick={{ fontSize: 11 }} /><YAxis tick={{ fontSize: 11 }} tickFormatter={value => `${currency} ${value}`} /><Tooltip formatter={(value) => formatCurrency(Number(value) * 100, currency)} /><Bar dataKey="paid" name="Paid" fill="#0f766e" radius={[5, 5, 0, 0]} /><Bar dataKey="consumed" name="Consumed" fill="#94a3b8" radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer>
        <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[520px] text-left text-sm"><thead className="border-b border-slate-200 text-xs uppercase text-slate-500"><tr><th className="px-3 py-2">Member</th><th className="px-3 py-2">Paid</th><th className="px-3 py-2">Consumed</th><th className="px-3 py-2">Net Balance</th></tr></thead><tbody>{balances.map(balance => <tr key={balance.memberId} className="border-b border-slate-100 last:border-0"><td className="px-3 py-3 font-bold">{balance.memberName}</td><td className="px-3 py-3">{formatCurrency(balance.totalPaidMinor, currency)}</td><td className="px-3 py-3">{formatCurrency(balance.totalConsumedMinor, currency)}</td><td className={`px-3 py-3 font-bold ${balance.netBalanceMinor > 0 ? 'text-emerald-700' : balance.netBalanceMinor < 0 ? 'text-red-700' : 'text-slate-500'}`}>{balance.netBalanceMinor > 0 ? '+' : ''}{formatCurrency(balance.netBalanceMinor, currency)}</td></tr>)}</tbody></table></div>
      </> : <div className="grid h-64 place-items-center text-sm text-slate-500">No member spending yet</div>}
    </section>

    <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-bold">Minimized Settlement Plan</h2><ReceiptText className="text-slate-400" /></div>
      {transfers.length === 0 ? <div className="rounded-2xl border border-emerald-100 bg-emerald-50 px-5 py-8 text-center"><CheckCircle2 className="mx-auto text-emerald-600" /><p className="mt-3 font-bold text-emerald-800">All Settled! No transfers needed.</p></div> : <div className="grid gap-3 sm:grid-cols-2">{transfers.map((transfer, index) => <div key={`${transfer.fromMemberId}-${transfer.toMemberId}-${index}`} className="flex items-center gap-3 rounded-2xl border border-slate-200 p-4"><div className="min-w-0 flex-1"><p className="truncate font-bold">{transfer.fromName}</p><p className="mt-1 flex items-center gap-1.5 text-xs font-bold text-slate-500"><ArrowRight size={14} /> pays</p><p className="mt-1 truncate font-bold text-teal-700">{transfer.toName}</p></div><strong className="shrink-0 text-lg">{formatCurrency(transfer.amountMinor, currency)}</strong></div>)}</div>}
    </section>

    <div className="no-print flex flex-col gap-2 sm:flex-row sm:justify-end"><button onClick={() => void copyWhatsApp()} className="no-print flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold"><Share2 size={17} />{copied ? 'Copied!' : 'Copy WhatsApp Summary'}</button><button onClick={() => window.print()} className="no-print flex h-11 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-bold text-white"><Printer size={17} />Export / Print PDF</button></div>
  </div>
}
