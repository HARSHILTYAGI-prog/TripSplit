import { Suspense, lazy, useCallback, useEffect, useState, type KeyboardEvent } from 'react'
import { ArrowLeft, Copy, Radio, MapPinned, ReceiptText, Users, Scale, Check } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/auth-context'
import RouteTab from '../components/RouteTab'
import ExpensesTab from '../components/ExpensesTab'
import MembersTab from '../components/MembersTab'
import LiveBalancesBar from '../components/LiveBalancesBar'
import { getFallbackImageUrl, resolveDestinationImage } from '../utils/destinationImage'
import { getTripStatus } from '../utils/format'
import type { Trip, TripMember, Stop, Expense, ExpenseSplit } from '../types/database'

const SettlementTab = lazy(() => import('../components/SettlementTab'))

type WorkspaceTab = 'route' | 'expenses' | 'members' | 'settlement'

const tabs: Array<{ id: WorkspaceTab; label: string; icon: typeof MapPinned }> = [
  { id: 'route', label: 'Route', icon: MapPinned },
  { id: 'expenses', label: 'Expenses', icon: ReceiptText },
  { id: 'members', label: 'Members', icon: Users },
  { id: 'settlement', label: 'Settlement', icon: Scale },
]

export default function TripWorkspacePage() {
  const { tripId = '' } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const [trip, setTrip] = useState<Trip | null>(null)
  const [members, setMembers] = useState<TripMember[]>([])
  const [stops, setStops] = useState<Stop[]>([])
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [splits, setSplits] = useState<ExpenseSplit[]>([])
  const [tab, setTab] = useState<WorkspaceTab>('route')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [syncing, setSyncing] = useState(true)
  const [copied, setCopied] = useState<'' | 'link' | 'code'>('')
  const [bannerState, setBannerState] = useState<{ key: string; url: string | null; retried: boolean }>({
    key: '',
    url: null,
    retried: false,
  })

  const fetchTripWorkspace = useCallback(async () => {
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

    return {
      errorMessage: failure ? failure.message : '',
      trip: (tripResult.data as Trip | null) ?? null,
      members: (membersResult.data as TripMember[] | null) ?? null,
      stops: (stopsResult.data as Stop[] | null) ?? null,
      expenses: expensesData,
      splits: expenseSplits,
    }
  }, [tripId])

  const load = useCallback(async () => {
    const result = await fetchTripWorkspace()
    setError(result.errorMessage)
    if (result.trip) setTrip(result.trip)
    if (result.members) setMembers(result.members)
    if (result.stops) setStops(result.stops)
    if (result.expenses) setExpenses(result.expenses)
    setSplits(result.splits)
    setLoading(false)
  }, [fetchTripWorkspace])

  useEffect(() => {
    let cancelled = false

    void fetchTripWorkspace().then(result => {
      if (cancelled) return
      setError(result.errorMessage)
      if (result.trip) setTrip(result.trip)
      if (result.members) setMembers(result.members)
      if (result.stops) setStops(result.stops)
      if (result.expenses) setExpenses(result.expenses)
      setSplits(result.splits)
      setLoading(false)
    })

    const channel = supabase
      .channel(`trip-${tripId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trips', filter: `id=eq.${tripId}` }, () => void load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trip_members', filter: `trip_id=eq.${tripId}` }, () => void load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'stops', filter: `trip_id=eq.${tripId}` }, () => void load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'expenses', filter: `trip_id=eq.${tripId}` }, () => void load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'expense_splits' }, () => void load())
      .subscribe(status => {
        if (!cancelled) setSyncing(status === 'SUBSCRIBED')
      })

    return () => {
      cancelled = true
      void supabase.removeChannel(channel)
    }
  }, [tripId, fetchTripWorkspace, load])

  const stopNamesKey = stops.map(stop => stop.name).join('|')
  const bannerLookupKey = trip ? `${trip.id}:${trip.name}:${stopNamesKey}` : ''

  useEffect(() => {
    if (!trip) return
    let cancelled = false

    void resolveDestinationImage(
      trip.name,
      stops.map(stop => stop.name),
    ).then(url => {
      if (!cancelled) {
        setBannerState({ key: bannerLookupKey, url, retried: false })
      }
    })

    return () => {
      cancelled = true
    }
  }, [trip, stops, bannerLookupKey])

  const activeBannerUrl = bannerState.key === bannerLookupKey ? bannerState.url : null

  const copy = async (value: string, key: 'link' | 'code') => {
    await navigator.clipboard.writeText(value)
    setCopied(key)
    window.setTimeout(() => setCopied(''), 1500)
  }

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
    event.preventDefault()
    const nextIndex =
      event.key === 'ArrowRight'
        ? (currentIndex + 1) % tabs.length
        : (currentIndex - 1 + tabs.length) % tabs.length
    const nextTab = tabs[nextIndex]
    setTab(nextTab.id)
    document.getElementById(`tab-${nextTab.id}`)?.focus()
  }

  const isAdmin =
    trip?.created_by === user?.id ||
    members.some(member => member.user_id === user?.id && member.role === 'admin' && member.left_at == null)

  if (loading) {
    return (
      <main id="main-content" className="grid min-h-screen place-items-center bg-slate-50">
        <div
          role="status"
          aria-label="Loading trip workspace"
          className="h-10 w-10 animate-spin rounded-full border-4 border-slate-200 border-t-teal-700"
        />
      </main>
    )
  }

  if (!trip) {
    return (
      <main id="main-content" className="grid min-h-screen place-items-center bg-slate-50 px-4">
        <div role="alert" className="rounded-2xl bg-white p-8 text-center shadow">
          <h1 className="text-xl font-bold text-slate-900">Trip unavailable</h1>
          <p className="mt-2 text-sm text-red-700">{error || 'You may not be a member.'}</p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
          >
            Dashboard
          </button>
        </div>
      </main>
    )
  }

  const inviteLink = `${window.location.origin}/join/${trip.invite_code}`
  const tripStatusLabel = getTripStatus(trip)

  return (
    <div className="min-h-screen">
      <header className="relative flex min-h-[150px] w-full items-center overflow-hidden bg-gradient-to-r from-slate-900 via-teal-900 to-slate-800 md:min-h-[168px]">
        {activeBannerUrl && (
          <img
            src={activeBannerUrl}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0 h-full w-full select-none object-cover object-center opacity-100 transition-opacity duration-700"
            onError={() => {
              const fallback = getFallbackImageUrl(activeBannerUrl)
              if (!bannerState.retried && fallback) {
                setBannerState({ key: bannerLookupKey, url: fallback, retried: true })
              } else {
                setBannerState({ key: bannerLookupKey, url: null, retried: false })
              }
            }}
          />
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[5] bg-gradient-to-r from-slate-950/85 via-slate-900/60 to-slate-900/35"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[5] bg-gradient-to-t from-black/60 via-transparent to-black/25"
        />

        <div className="relative z-10 mx-auto w-full max-w-6xl px-4 py-5 sm:px-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <button
                type="button"
                onClick={() => navigate('/')}
                aria-label="Back to dashboard"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/40 bg-slate-950/60 text-white backdrop-blur-md transition hover:bg-slate-950/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900"
              >
                <ArrowLeft size={19} aria-hidden="true" />
              </button>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="max-w-full truncate text-2xl font-bold text-white drop-shadow-sm sm:text-3xl">
                    {trip.name}
                  </h1>
                  <span className="shrink-0 rounded-full border border-emerald-300/50 bg-slate-950/65 px-2.5 py-1 text-[11px] font-bold text-emerald-100 backdrop-blur-sm">
                    {tripStatusLabel}
                  </span>
                </div>
                <div
                  role="status"
                  aria-live="polite"
                  className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-teal-300/45 bg-slate-950/65 px-2.5 py-1 text-xs font-semibold text-teal-100 backdrop-blur-sm"
                >
                  <span
                    aria-hidden="true"
                    className={`h-2 w-2 rounded-full ${
                      syncing ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]' : 'bg-amber-300'
                    }`}
                  />
                  <Radio size={12} aria-hidden="true" className={syncing ? 'text-teal-100' : 'text-amber-200'} />
                  {syncing ? 'Live Sync' : 'Reconnecting'}
                </div>
              </div>
            </div>

            <div className="ml-[52px] flex gap-2 sm:ml-0">
              <button
                type="button"
                aria-label="Copy invite link"
                onClick={() => void copy(inviteLink, 'link')}
                className="flex items-center gap-2 rounded-lg border border-white/40 bg-slate-950/60 px-3.5 py-2 text-sm font-medium text-white shadow-sm backdrop-blur-md transition hover:border-white/60 hover:bg-slate-950/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900"
              >
                {copied === 'link' ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                {copied === 'link' ? 'Copied!' : 'Copy Invite Link'}
              </button>
              <button
                type="button"
                aria-label="Copy trip invite code"
                onClick={() => void copy(trip.invite_code, 'code')}
                className="flex items-center gap-2 rounded-lg border border-white/40 bg-slate-950/60 px-3.5 py-2 text-sm font-medium text-white shadow-sm backdrop-blur-md transition hover:border-white/60 hover:bg-slate-950/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900"
              >
                {copied === 'code' ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                {copied === 'code' ? 'Copied!' : 'Copy Code'}
              </button>
            </div>
          </div>
        </div>
        <div className="sr-only" aria-live="polite">
          {copied === 'link' ? 'Invite link copied to clipboard.' : copied === 'code' ? 'Invite code copied to clipboard.' : ''}
        </div>
      </header>

      <nav aria-label="Trip sections" className="sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div role="tablist" aria-label="Trip workspace tabs" className="mx-auto flex max-w-6xl overflow-x-auto px-2 sm:px-6">
          {tabs.map(({ id, label, icon: Icon }, index) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`tab-${id}`}
              aria-selected={tab === id}
              aria-controls={`panel-${id}`}
              tabIndex={tab === id ? 0 : -1}
              onClick={() => setTab(id)}
              onKeyDown={event => handleTabKeyDown(event, index)}
              className={`flex min-w-[82px] flex-1 items-center justify-center gap-1.5 border-b-2 px-3 py-3 text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-600 sm:text-sm ${
                tab === id ? 'border-teal-700 text-teal-800' : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon size={16} aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
      </nav>

      <main id="main-content" className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {error && (
          <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
            {error}
          </div>
        )}
        <div className="mb-5">
          <LiveBalancesBar members={members} expenses={expenses} splits={splits} currency={trip.base_currency ?? 'INR'} compact />
        </div>

        <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
          {tab === 'route' && (
            <RouteTab tripId={tripId} stops={stops} readOnly={trip.status === 'closed'} onChanged={() => void load()} />
          )}
          {tab === 'expenses' && (
            <ExpensesTab
              tripId={tripId}
              tripStatus={trip.status}
              currency={trip.base_currency ?? 'INR'}
              members={members}
              expenses={expenses}
              splits={splits}
              isAdmin={isAdmin}
              onChanged={() => void load()}
            />
          )}
          {tab === 'members' && (
            <MembersTab
              tripId={tripId}
              tripStatus={trip.status}
              members={members}
              isAdmin={isAdmin}
              onChanged={() => void load()}
            />
          )}
          {tab === 'settlement' && (
            <Suspense
              fallback={
                <div role="status" aria-label="Loading settlement analytics" className="grid h-64 place-items-center rounded-2xl border border-slate-200 bg-white">
                  <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-teal-700" />
                </div>
              }
            >
              <SettlementTab
                tripId={tripId}
                tripName={trip.name}
                tripStatus={trip.status}
                currency={trip.base_currency ?? 'INR'}
                members={members}
                expenses={expenses}
                splits={splits}
                isAdmin={isAdmin}
                onChanged={() => void load()}
              />
            </Suspense>
          )}
        </div>
      </main>
    </div>
  )
}
