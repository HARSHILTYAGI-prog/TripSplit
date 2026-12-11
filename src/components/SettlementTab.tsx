import { useMemo, useState } from 'react'
import {
  BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, LabelList,
} from 'recharts'
import { CheckCircle2, LockKeyhole, Printer, Share2, RotateCcw, ArrowRight, ReceiptText } from 'lucide-react'
import { supabase } from '../lib/supabase'
import {
  computeTripAnalytics,
  formatCurrency,
  calculateMemberBalances,
  simplifyDebts,
} from '../utils/finance'
import { buildWhatsAppSummary } from '../utils/format'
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
const DAY_COLORS = ['#0D9488', '#4F46E5', '#D97706', '#E11D48', '#059669', '#7C3AED']

interface DaySpendingGroup {
  date: string
  label: string
  expenses: Expense[]
  totalMinor: number
  color: string
}

export default function SettlementTab({
  tripId,
  tripName,
  tripStatus,
  currency,
  members,
  expenses,
  splits,
  isAdmin,
  onChanged,
}: Props) {
  const [updating, setUpdating] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')

  const [hoveredTooltip, setHoveredTooltip] = useState<{ title: string; x: number; y: number } | null>(null)
  const [activeCategory, setActiveCategory] = useState<string | null>(null)

  const analytics = useMemo(() => computeTripAnalytics(members, expenses, splits), [members, expenses, splits])
  const balances = useMemo(() => calculateMemberBalances(members, expenses, splits), [members, expenses, splits])
  const transfers = useMemo(() => simplifyDebts(balances), [balances])

  const categoryData = analytics.categoryBreakdown.map(row => ({
    name: row.category,
    amount: row.amountMinor / 100,
    minor: row.amountMinor,
  }))

  const memberCategoryChart = useMemo(() => {
    const expenseCategoryById = new Map(expenses.map(expense => [expense.id, expense.category]))
    const categoryNames: string[] = [
      ...new Set(
        splits
          .map(split => expenseCategoryById.get(split.expense_id))
          .filter((category): category is Expense['category'] => category !== undefined)
          .map(category => String(category)),
      ),
    ].sort()
    const rows = balances
      .map(balance => {
        const member = members.find(item => item.id === balance.memberId)
        if (!member) return null
        const categoryMinor: Record<string, number> = {}
        for (const split of splits) {
          if (split.member_id !== member.id) continue
          const category = expenseCategoryById.get(split.expense_id)
          if (!category) continue
          categoryMinor[category] = (categoryMinor[category] ?? 0) + split.share_minor
        }
        const totalMinor = Object.values(categoryMinor).reduce((sum, value) => sum + value, 0)
        const row: Record<string, string | number> = {
          name: member.display_name,
          totalMinor,
          totalFormatted: formatCurrency(totalMinor, currency),
          __totalTop: 0,
        }
        for (const category of categoryNames) row[category] = (categoryMinor[category] ?? 0) / 100
        return row
      })
      .filter((row): row is Record<string, string | number> => row !== null)
    return { categoryNames, rows }
  }, [members, expenses, splits, balances, currency])

  const dayGroups = useMemo<DaySpendingGroup[]>(() => {
    const map = new Map<string, Expense[]>()
    expenses.forEach(expense => {
      const date = new Date(expense.expense_date)
      if (Number.isNaN(date.getTime())) return
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
      map.set(key, [...(map.get(key) ?? []), expense])
    })

    return [...map.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, dayExpenses], index) => {
        const [year, month, day] = date.split('-').map(Number)
        const label = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(
          new Date(year, month - 1, day),
        )
        return {
          date,
          label,
          expenses: dayExpenses,
          totalMinor: dayExpenses.reduce((sum, expense) => sum + expense.amount_minor, 0),
          color: DAY_COLORS[index % DAY_COLORS.length],
        }
      })
  }, [expenses])

  const maxDayMinor = Math.max(0, ...dayGroups.map(day => day.totalMinor))
  const chartMaxMinor = maxDayMinor > 0 ? Math.ceil(maxDayMinor / 100) * 100 : 100

  const setStatus = async (status: 'active' | 'closed') => {
    const confirmed =
      status === 'closed'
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
    const summary = buildWhatsAppSummary(tripName, analytics.totalSpendMinor, transfers, currency)
    await navigator.clipboard.writeText(summary)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1800)
  }

  const kpis = [
    { label: 'Total Trip Cost', value: formatCurrency(analytics.totalSpendMinor, currency) },
    { label: 'Per-Person Average', value: formatCurrency(analytics.perPersonAvgMinor, currency) },
    { label: 'Expenses Logged', value: String(expenses.length) },
    { label: 'Transfers Needed', value: String(transfers.length) },
  ]

  return (
    <div className="space-y-5">
      {tripStatus === 'active' ? (
        <div className="rounded-2xl border border-teal-200 bg-teal-50 p-4 sm:flex sm:items-center sm:justify-between sm:gap-4">
          <div>
            <p className="font-bold text-teal-950">Live settlement preview</p>
            <p className="mt-1 text-sm text-teal-800">
              Transfers update as expenses are added or edited. Finalize when everyone is ready.
            </p>
          </div>
          {isAdmin && (
            <button
              type="button"
              disabled={updating}
              onClick={() => void setStatus('closed')}
              className="no-print mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-bold text-white hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 sm:mt-0 sm:w-auto"
            >
              <LockKeyhole size={17} aria-hidden="true" />
              {updating ? 'Closing…' : 'Close Trip & Finalize Settlement'}
            </button>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 sm:flex sm:items-center sm:justify-between sm:gap-4">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="text-emerald-800" aria-hidden="true" />
            <div>
              <p className="font-bold text-emerald-950">Trip Finalized</p>
              <p className="mt-1 text-sm text-emerald-800">Settlement is locked for this trip.</p>
            </div>
          </div>
          {isAdmin && (
            <button
              type="button"
              disabled={updating}
              onClick={() => void setStatus('active')}
              className="no-print mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-white px-4 text-sm font-bold text-emerald-900 hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 sm:mt-0 sm:w-auto"
            >
              <RotateCcw size={16} aria-hidden="true" />
              {updating ? 'Reopening…' : 'Reopen Trip'}
            </button>
          )}
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map(kpi => (
          <div key={kpi.label} className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-bold text-slate-600">{kpi.label}</p>
            <p className="mt-2 text-lg font-extrabold text-slate-900 sm:text-xl">{kpi.value}</p>
          </div>
        ))}
      </div>

      <section aria-label="Spending charts" className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <h2 className="text-lg font-bold text-slate-900">Category-Wise Breakdown</h2>
          {categoryData.length ? (
            <>
              <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                  <Pie
                    data={categoryData}
                    dataKey="amount"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={58}
                    outerRadius={95}
                    paddingAngle={2}
                  >
                    {categoryData.map((entry, index) => (
                      <Cell key={entry.name} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={value => formatCurrency(Number(value) * 100, currency)} />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-2">
                {categoryData.map((entry, index) => {
                  const percentage = analytics.totalSpendMinor === 0 ? 0 : (entry.minor / analytics.totalSpendMinor) * 100
                  return (
                    <div key={entry.name} className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-2">
                        <span
                          aria-hidden="true"
                          className="h-3 w-3 rounded-full"
                          style={{ backgroundColor: CHART_COLORS[index % CHART_COLORS.length] }}
                        />
                        <span className="font-semibold capitalize text-slate-800">{entry.name}</span>
                      </div>
                      <span className="text-slate-700">
                        <strong className="text-slate-900">{formatCurrency(entry.minor, currency)}</strong> · {percentage.toFixed(1)}%
                      </span>
                    </div>
                  )
                })}
              </div>
            </>
          ) : (
            <div className="grid h-64 place-items-center text-sm text-slate-600">No category data yet</div>
          )}
        </div>

        <div className="relative rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <h2 className="text-lg font-bold text-slate-900">Day-Wise Spending Trend</h2>
          {dayGroups.length ? (
            <>
              <div className="mt-4 flex gap-2 overflow-x-auto pb-2">
                {dayGroups.map((day, index) => (
                  <div
                    key={day.date}
                    className="flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-1 text-[10px] font-bold text-slate-800"
                    style={{ borderColor: `${day.color}55`, backgroundColor: `${day.color}12` }}
                  >
                    <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ backgroundColor: day.color }} />
                    Day {index + 1} · {day.label}
                  </div>
                ))}
              </div>
              <div className={dayGroups.length > 6 ? 'mt-3 overflow-x-auto' : 'mt-3'}>
                <div
                  className="relative h-[330px]"
                  style={{ width: '100%', minWidth: dayGroups.length > 6 ? `${dayGroups.length * 118 + 68}px` : undefined }}
                  onMouseLeave={() => setHoveredTooltip(null)}
                >
                  <div aria-hidden="true" className="absolute bottom-[44px] left-0 top-8 w-16 min-w-[68px] shrink-0 text-right">
                    {[1, 0.75, 0.5, 0.25, 0].map(ratio => {
                      const bottom = ratio * 220
                      const tickMinor = Math.round(chartMaxMinor * ratio)
                      const label = formatCurrency(tickMinor, currency).replace(/\.00$/, '')
                      return (
                        <span
                          key={ratio}
                          className="absolute right-2 -translate-y-1/2 whitespace-nowrap text-[10px] font-bold text-slate-700"
                          style={{ bottom: `${bottom}px` }}
                        >
                          {label}
                        </span>
                      )
                    })}
                  </div>

                  <div
                    className="absolute bottom-[44px] left-[68px] right-0 top-8 border-b border-l border-slate-300"
                    style={{
                      backgroundImage: 'linear-gradient(to bottom, rgb(226 232 240 / 0.9) 1px, transparent 1px)',
                      backgroundSize: '100% 55px',
                    }}
                  >
                    <div className="flex h-[220px] items-end">
                      {dayGroups.map(day => {
                        const outerHeight = chartMaxMinor ? (day.totalMinor / chartMaxMinor) * 220 : 0
                        const totalLabel = formatCurrency(day.totalMinor, currency)
                        return (
                          <div key={day.date} className="relative flex h-full min-w-[118px] flex-1 items-end justify-center">
                            <span
                              className="pointer-events-none absolute left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-md bg-white px-1.5 py-0.5 text-[10px] font-extrabold shadow-sm"
                              style={{ bottom: `${outerHeight + 8}px`, color: day.color }}
                            >
                              {totalLabel}
                            </span>
                            <div
                              className="relative overflow-hidden rounded-t-lg border px-1.5 pt-1.5"
                              style={{
                                height: `${outerHeight}px`,
                                width: '72%',
                                borderColor: day.color,
                                backgroundColor: `${day.color}20`,
                              }}
                            >
                              <div className="flex h-full items-end gap-1 overflow-hidden">
                                {day.expenses.map(expense => {
                                  const expenseHeight = chartMaxMinor
                                    ? Math.min((expense.amount_minor / chartMaxMinor) * 220, Math.max(0, outerHeight - 6))
                                    : 0
                                  return (
                                    <button
                                      key={expense.id}
                                      type="button"
                                      aria-label={`${day.label}: ${expense.title} (${formatCurrency(expense.amount_minor, currency)})`}
                                      onMouseEnter={event => {
                                        event.stopPropagation()
                                        setHoveredTooltip({ title: expense.title, x: event.clientX, y: event.clientY })
                                      }}
                                      onMouseMove={event => {
                                        event.stopPropagation()
                                        setHoveredTooltip({ title: expense.title, x: event.clientX, y: event.clientY })
                                      }}
                                      onMouseLeave={event => {
                                        event.stopPropagation()
                                        setHoveredTooltip(null)
                                      }}
                                      onFocus={event => {
                                        event.stopPropagation()
                                        const rect = event.currentTarget.getBoundingClientRect()
                                        setHoveredTooltip({ title: expense.title, x: rect.left + rect.width / 2, y: rect.top })
                                      }}
                                      onBlur={event => {
                                        event.stopPropagation()
                                        setHoveredTooltip(null)
                                      }}
                                      className="relative min-w-[14px] flex-1 rounded-t-sm transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
                                      style={{ height: `${expenseHeight}px`, backgroundColor: day.color }}
                                    />
                                  )
                                })}
                              </div>
                            </div>
                            <span className="pointer-events-none absolute bottom-[-30px] left-1/2 -translate-x-1/2 whitespace-nowrap text-[11px] font-bold text-slate-800">
                              {day.label}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="grid h-64 place-items-center text-sm text-slate-600">No spending trend yet</div>
          )}

          {hoveredTooltip && (
            <div
              role="tooltip"
              className="pointer-events-none fixed z-50 max-w-56 -translate-x-1/2 -translate-y-full rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-white shadow-lg"
              style={{ left: hoveredTooltip.x, top: hoveredTooltip.y - 10 }}
            >
              {hoveredTooltip.title}
            </div>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <h2 className="text-lg font-bold text-slate-900">Member-Wise Category Spending</h2>
        {memberCategoryChart.rows.length ? (
          <>
            <div className="mt-4 flex flex-wrap gap-2">
              {memberCategoryChart.categoryNames.map((category, index) => {
                const categoryIndex = categoryData.findIndex(item => item.name === category)
                const color = CHART_COLORS[categoryIndex >= 0 ? categoryIndex : index % CHART_COLORS.length]
                return (
                  <div
                    key={category}
                    className="flex items-center gap-1.5 rounded-full border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-800"
                  >
                    <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
                    <span className="capitalize">{category}</span>
                  </div>
                )
              })}
            </div>

            <div className="mt-3 h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={memberCategoryChart.rows} margin={{ top: 28, right: 16, left: 8, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#334155' }} />
                  <YAxis
                    width={68}
                    tick={{ fontSize: 10, fill: '#334155' }}
                    tickFormatter={value => formatCurrency(Number(value) * 100, currency).replace(/\.00$/, '')}
                  />
                  <Tooltip
                    cursor={false}
                    shared={false}
                    active={activeCategory !== null}
                    content={({ active, payload }) => {
                      if (!active || !activeCategory || !payload?.length) return null
                      const row = payload[0].payload as Record<string, string | number>
                      const amountMinor = Math.round(Number(row[activeCategory] ?? 0) * 100)
                      const label = activeCategory.charAt(0).toUpperCase() + activeCategory.slice(1)
                      return (
                        <div className="pointer-events-none rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-white shadow-lg">
                          {label} • {formatCurrency(amountMinor, currency)}
                        </div>
                      )
                    }}
                  />

                  {memberCategoryChart.categoryNames.map((category, index) => {
                    const categoryIndex = categoryData.findIndex(item => item.name === category)
                    const color = CHART_COLORS[categoryIndex >= 0 ? categoryIndex : index % CHART_COLORS.length]
                    return (
                      <Bar
                        key={category}
                        dataKey={category}
                        name={category}
                        stackId="categories"
                        fill={color}
                        stroke="none"
                        radius={index === memberCategoryChart.categoryNames.length - 1 ? [5, 5, 0, 0] : 0}
                        className="outline-none"
                        isAnimationActive={false}
                        onMouseEnter={() => setActiveCategory(category)}
                        onMouseLeave={() => setActiveCategory(null)}
                      />
                    )
                  })}

                  <Bar
                    dataKey="__totalTop"
                    stackId="categories"
                    fill="transparent"
                    stroke="none"
                    isAnimationActive={false}
                    className="outline-none"
                  >
                    <LabelList dataKey="totalFormatted" position="top" offset={8} fill="#334155" fontSize={12} fontWeight={600} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase text-slate-600">
                  <tr>
                    <th scope="col" className="px-3 py-2">
                      Member
                    </th>
                    {memberCategoryChart.categoryNames.map((category, index) => {
                      const categoryIndex = categoryData.findIndex(item => item.name === category)
                      const color = CHART_COLORS[categoryIndex >= 0 ? categoryIndex : index % CHART_COLORS.length]
                      return (
                        <th key={category} scope="col" className="px-3 py-2 capitalize">
                          <span aria-hidden="true" className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
                          {category}
                        </th>
                      )
                    })}
                    <th scope="col" className="px-3 py-2 text-right">
                      Final Total
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {memberCategoryChart.rows.map(row => (
                    <tr key={String(row.name)} className="border-b border-slate-100 last:border-0">
                      <td className="px-3 py-3 font-bold text-slate-900">{String(row.name)}</td>
                      {memberCategoryChart.categoryNames.map(category => (
                        <td key={category} className="px-3 py-3 text-slate-700">
                          {formatCurrency(Math.round(Number(row[category] ?? 0) * 100), currency)}
                        </td>
                      ))}
                      <td className="px-3 py-3 text-right font-bold text-slate-900">
                        {formatCurrency(Number(row.totalMinor), currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <div className="grid h-64 place-items-center text-sm text-slate-600">No member spending yet</div>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">Minimized Settlement Plan</h2>
          <ReceiptText className="text-slate-500" aria-hidden="true" />
        </div>
        {transfers.length === 0 ? (
          <div className="rounded-2xl border border-emerald-100 bg-emerald-50 px-5 py-8 text-center">
            <CheckCircle2 className="mx-auto text-emerald-700" aria-hidden="true" />
            <p className="mt-3 font-bold text-emerald-900">All Settled! No transfers needed.</p>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {transfers.map((transfer, index) => (
              <div key={`${transfer.fromMemberId}-${transfer.toMemberId}-${index}`} className="flex items-center gap-3 rounded-2xl border border-slate-200 p-4">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold text-slate-900">{transfer.fromName}</p>
                  <p className="mt-1 flex items-center gap-1.5 text-xs font-bold text-slate-600">
                    <ArrowRight size={14} aria-hidden="true" /> pays
                  </p>
                  <p className="mt-1 truncate font-bold text-teal-800">{transfer.toName}</p>
                </div>
                <strong className="shrink-0 text-lg text-slate-900">{formatCurrency(transfer.amountMinor, currency)}</strong>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="no-print flex flex-col gap-2 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={() => void copyWhatsApp()}
          className="no-print flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
        >
          <Share2 size={17} aria-hidden="true" />
          {copied ? 'Copied!' : 'Copy WhatsApp Summary'}
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="no-print flex h-11 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-bold text-white hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
        >
          <Printer size={17} aria-hidden="true" />
          Export / Print PDF
        </button>
        <span className="sr-only" aria-live="polite">
          {copied ? 'Settlement summary copied to clipboard.' : ''}
        </span>
      </div>
    </div>
  )
}
