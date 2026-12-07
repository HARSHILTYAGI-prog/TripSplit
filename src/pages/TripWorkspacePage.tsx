import { useEffect, useState } from 'react'
import { ArrowLeft, Copy, Radio, MapPinned, ReceiptText, Users, Scale, Check } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import MembersTab from '../components/MembersTab'
import RouteTab from '../components/RouteTab'
import ExpensesTab from '../components/ExpensesTab'
import LiveBalancesBar from '../components/LiveBalancesBar'
import SettlementTab from '../components/SettlementTab'
import type { Trip, TripMember, Stop, Expense, ExpenseSplit } from '../types/database'

export default function TripWorkspacePage() {
  const { tripId = '' } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const [trip, setTrip] = useState<Trip | null>(null)
  const [members, setMembers] = useState<TripMember[]>([])
  const [stops, setStops] = useState<Stop[]>([])
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [splits, setSplits] = useState<ExpenseSplit[]>([])
  const [tab, setTab] = useState<'route' | 'expenses' | 'members' | 'settlement'>('route')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [syncing, setSyncing] = useState(true)
  const [copied, setCopied] = useState('')

  const load = async () => {
    setError('')
    const [tripResult, membersResult, stopsResult, expensesResult] = await Promise.all([
      supabase.from('trips').select('*').eq('id', tripId).single(),
      supabase.from('trip_members').select('*').eq('trip_id', tripId).order('joined_at'),
      supabase.from('stops').select('*').eq('trip_id', tripId).order('position'),
      supabase.from('expenses').select('*').eq('trip_id', tripId).order('expense_date'),
    ])

    const expensesData = expensesResult.data as Expense[] | null
    const expenseIds = (expensesData ?? []).map(expense => expense.id)

    let expenseSplits: ExpenseSplit[] = []
    let splitsError: { message: string } | null = null

    if (expenseIds.length > 0) {
      const splitsResult = await supabase
        .from('expense_splits')
        .select('*')
        .in('expense_id', expenseIds)

      splitsError = splitsResult.error
      expenseSplits = (splitsResult.data ?? []) as unknown as ExpenseSplit[]
    }

    const failure = [
      tripResult.error,
      membersResult.error,
      stopsResult.error,
      expensesResult.error,
      splitsError,
    ].find(Boolean)
    if (failure) setError(failure.message)
    if (tripResult.data) setTrip(tripResult.data as Trip)
    if (membersResult.data) setMembers(membersResult.data as TripMember[])
    if (stopsResult.data) setStops(stopsResult.data as Stop[])
    if (expensesData) setExpenses(expensesData)
    setSplits(expenseSplits)
    setLoading(false)
  }

  useEffect(() => {
    void load()
    const channel = supabase.channel(`trip-${tripId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trips', filter: `id=eq.${tripId}` }, () => void load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trip_members', filter: `trip_id=eq.${tripId}` }, () => void load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'stops', filter: `trip_id=eq.${tripId}` }, () => void load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'expenses', filter: `trip_id=eq.${tripId}` }, () => void load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'expense_splits' }, () => void load())
      .subscribe(status => setSyncing(status === 'SUBSCRIBED'))

    return () => { void supabase.removeChannel(channel) }
  }, [tripId])

  const copy = async (value: string, key: string) => {
    await navigator.clipboard.writeText(value)
    setCopied(key)
    window.setTimeout(() => setCopied(''), 1500)
  }

  const status = () => {
    const now = new Date()
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    if (trip?.status === 'closed' || (trip?.end_date && trip.end_date < today)) return 'Completed'
    if (trip?.start_date && trip.start_date > today) return 'Upcoming'
    if (trip?.start_date && trip?.end_date && trip.start_date <= today && trip.end_date >= today) return 'Ongoing'
    return 'Active'
  }

  const isAdmin = trip?.created_by === user?.id
    || members.some(member => member.user_id === user?.id && member.role === 'admin' && member.left_at == null)

  if (loading) return <main className="grid min-h-screen place-items-center bg-slate-50"><div className="h-10 w-10 animate-spin rounded-full border-4 border-slate-200 border-t-teal-600" /></main>
  if (!trip) return <main className="grid min-h-screen place-items-center bg-slate-50 px-4"><div className="rounded-2xl bg-white p-8 text-center shadow"><h1 className="font-bold">Trip unavailable</h1><p className="mt-2 text-sm text-red-600">{error || 'You may not be a member.'}</p><button onClick={() => navigate('/')} className="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white">Dashboard</button></div></main>

  const tabs = [
    { id: 'route' as const, label: 'Route', icon: MapPinned },
    { id: 'expenses' as const, label: 'Expenses', icon: ReceiptText },
    { id: 'members' as const, label: 'Members', icon: Users },
    { id: 'settlement' as const, label: 'Settlement', icon: Scale },
  ]

  const inviteLink = `${window.location.origin}/join/${trip.invite_code}`

  return <main className="min-h-screen bg-slate-50">
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto max-w-6xl px-4 py-4 sm:px-6"><div className="flex items-center gap-3"><button onClick={() => navigate('/')} className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-slate-200"><ArrowLeft size={18} /></button><div className="min-w-0 flex-1"><div className="flex items-center gap-2"><h1 className="truncate text-xl font-bold sm:text-2xl">{trip.name}</h1><span className="rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700">{status()}</span></div><div className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-slate-500"><Radio size={13} className={syncing ? 'text-emerald-500' : 'text-slate-400'} />{syncing ? 'Live Sync' : 'Reconnecting'}</div></div></div>
        <div className="mt-4 flex gap-2"><button onClick={() => copy(inviteLink, 'link')} className="flex h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 text-xs font-bold sm:flex-none sm:px-4">{copied === 'link' ? <Check size={15} /> : <Copy size={15} />} Copy Invite Link</button><button onClick={() => copy(trip.invite_code, 'code')} className="flex h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 text-xs font-bold sm:flex-none sm:px-4">{copied === 'code' ? <Check size={15} /> : <Copy size={15} />} Copy Code</button></div>
      </div>
    </header>

    <nav className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur"><div className="mx-auto flex max-w-6xl overflow-x-auto px-2 sm:px-6">{tabs.map(({ id, label, icon: Icon }) => <button key={id} onClick={() => setTab(id)} className={`flex min-w-[82px] flex-1 items-center justify-center gap-1.5 border-b-2 px-3 py-3 text-xs font-bold sm:text-sm ${tab === id ? 'border-teal-600 text-teal-700' : 'border-transparent text-slate-500'}`}><Icon size={16} />{label}</button>)}</div></nav>

    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      {error && <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      <div className="mb-5"><LiveBalancesBar members={members} expenses={expenses} splits={splits} currency={trip.base_currency ?? 'INR'} compact /></div>
      {tab === 'route' && <RouteTab tripId={tripId} stops={stops} readOnly={trip.status === 'closed'} onChanged={() => void load()} />}
      {tab === 'expenses' && <ExpensesTab tripId={tripId} tripStatus={trip.status} currency={trip.base_currency ?? 'INR'} members={members} expenses={expenses} splits={splits} isAdmin={isAdmin} onChanged={() => void load()} />}
      {tab === 'members' && <MembersTab tripId={tripId} tripStatus={trip.status} members={members} isAdmin={isAdmin} onChanged={() => void load()} />}
      {tab === 'settlement' && <SettlementTab tripId={tripId} tripName={trip.name} tripStatus={trip.status} currency={trip.base_currency ?? 'INR'} members={members} expenses={expenses} splits={splits} isAdmin={isAdmin} onChanged={() => void load()} />}
    </div>
  </main>
}
