import { useEffect, useState, type FormEvent } from 'react'
import { CalendarDays, MapPinned, Plus, Search, LogOut, ArrowRight, X, Trash2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import type { Trip } from '../types/database'
import { seedRajasthanDemoTrip } from '../utils/seedDemoTrip'

type TripRow = Trip

const tripAccents = [
  'bg-gradient-to-r from-teal-500 to-emerald-400',
  'bg-gradient-to-r from-indigo-500 to-sky-400',
  'bg-gradient-to-r from-amber-400 to-orange-400',
  'bg-gradient-to-r from-rose-400 to-pink-400',
]

const tripAccentFor = (tripId: string, index: number) => {
  const hash = [...tripId].reduce((total, character) => ((total * 31) + character.charCodeAt(0)) >>> 0, 0)
  return tripAccents[(hash + index) % tripAccents.length]
}

export default function DashboardPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [trips, setTrips] = useState<TripRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showCreate, setShowCreate] = useState(false)
  const [joinCode, setJoinCode] = useState('')
  const [demoLoading, setDemoLoading] = useState(false)
  const [adminTripIds, setAdminTripIds] = useState<Set<string>>(new Set())
  const [confirmDeleteTrip, setConfirmDeleteTrip] = useState<TripRow | null>(null)
  const [deletingTripId, setDeletingTripId] = useState<string | null>(null)

  const displayName = (user?.user_metadata?.display_name as string | undefined) || user?.email?.split('@')[0] || 'Traveler'

  const loadTrips = async () => {
    setLoading(true)
    setError('')
    const { data, error: loadError } = await supabase
      .from('trip_members')
      .select('role, trips (*)')
      .eq('user_id', user?.id)
      .order('joined_at', { ascending: false })

    if (loadError) setError(loadError.message)
    else {
      const rows = (data ?? []) as unknown as Array<{ role: 'admin' | 'member'; trips: TripRow }>
      setTrips(rows.map(row => row.trips).filter(Boolean))
      setAdminTripIds(new Set(rows.filter(row => row.role === 'admin').map(row => row.trips?.id).filter((id): id is string => typeof id === 'string')))
    }
    setLoading(false)
  }

  useEffect(() => {
    if (user) void loadTrips()
  }, [user?.id])

  const signOut = async () => {
    await supabase.auth.signOut()
    navigate('/auth', { replace: true })
  }

  const statusOf = (trip: TripRow) => {
    const now = new Date()
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    if (trip.status === 'closed' || (trip.end_date && trip.end_date < today)) return 'Completed'
    if (trip.start_date && trip.start_date > today) return 'Upcoming'
    if (trip.start_date && trip.end_date && trip.start_date <= today && trip.end_date >= today) return 'Ongoing'
    return 'Active'
  }

  const loadDemo = async () => {
    if (!user) return
    setDemoLoading(true)
    setError('')
    try {
      const tripId = await seedRajasthanDemoTrip(user.id, displayName)
      navigate(`/trip/${tripId}`)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setDemoLoading(false)
    }
  }

  const deleteTrip = async (trip: TripRow) => {
    if (!user) return
    setDeletingTripId(trip.id)
    setError('')
    const { error: deleteError } = await supabase.from('trips').delete().eq('id', trip.id)
    if (deleteError) {
      setError(deleteError.message)
    } else {
      setTrips(current => current.filter(item => item.id !== trip.id))
      setAdminTripIds(current => {
        const next = new Set(current)
        next.delete(trip.id)
        return next
      })
      setConfirmDeleteTrip(null)
    }
    setDeletingTripId(null)
  }

  return (
    <main className="min-h-screen">
      <nav className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <button onClick={() => navigate('/')} className="flex items-center gap-2 font-bold text-slate-900"><span className="grid h-9 w-9 place-items-center rounded-xl bg-teal-600 text-white"><MapPinned size={20} /></span>TripSplit</button>
          <div className="flex items-center gap-2 sm:gap-3"><span className="hidden text-sm font-medium text-slate-600 sm:inline">{displayName}</span><button onClick={signOut} className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"><LogOut size={16} /><span className="hidden sm:inline">Sign Out</span></button></div>
        </div>
      </nav>

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div><p className="text-sm font-semibold text-teal-700">My adventures</p><h1 className="mt-1 text-3xl font-bold">Your Trips</h1></div>
          <div className="flex flex-col gap-2 sm:flex-row"><button disabled={demoLoading} onClick={() => void loadDemo()} className="flex h-11 items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 font-bold text-amber-800 disabled:opacity-60"><MapPinned size={18} />{demoLoading ? 'Loading Demo…' : 'Load Pre-Filled Demo Trip (Rajasthan)'}</button><button onClick={() => setShowCreate(true)} className="flex h-11 items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 font-bold text-white hover:bg-teal-700"><Plus size={18} /> Create Trip</button></div>
        </div>

        <div className="mb-7 flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm sm:flex-row">
          <div className="flex min-w-0 flex-1 items-center gap-2 px-2"><Search size={18} className="shrink-0 text-slate-400" /><input value={joinCode} onChange={event => setJoinCode(event.target.value.toUpperCase())} placeholder="Enter 6-character trip code" className="h-9 w-full outline-none uppercase" /></div>
          <button disabled={!joinCode.trim()} onClick={() => navigate(`/join/${encodeURIComponent(joinCode.trim())}`)} className="h-11 w-full rounded-xl bg-slate-900 px-4 text-sm font-bold text-white disabled:opacity-40 sm:h-auto sm:w-auto">Join with Code</button>
        </div>

        {error && <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        {loading ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[1,2,3].map(i => <div key={i} className="h-48 animate-pulse rounded-2xl bg-slate-200" />)}</div> : trips.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center"><div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-teal-50 text-teal-700"><MapPinned size={28} /></div><h2 className="mt-4 text-xl font-bold">No trips yet</h2><p className="mx-auto mt-2 max-w-sm text-sm text-slate-500">Create your first trip or join friends with their invite code.</p>
          <button onClick={() => void loadDemo()} disabled={demoLoading} className="mx-auto mt-5 flex h-11 items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 font-bold text-amber-800 disabled:opacity-60">
            {demoLoading ? 'Loading Demo…' : 'Load Pre-Filled Demo Trip (Rajasthan)'}
          </button>
        </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {trips.map((trip, index) => {
              const status = statusOf(trip)
              const isAdmin = trip.created_by === user?.id || adminTripIds.has(trip.id)
              return <article key={trip.id} className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white text-left shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300/80 hover:shadow-md">
                <div aria-hidden="true" className={`pointer-events-none absolute inset-x-0 top-0 h-1.5 ${tripAccentFor(trip.id, index)}`} />
                {isAdmin && <button type="button" title="Delete trip" aria-label="Delete trip" onClick={event => { event.stopPropagation(); event.preventDefault(); setConfirmDeleteTrip(trip) }} className="absolute right-3 top-3 z-10 grid h-8 w-8 place-items-center rounded-full text-red-500 hover:bg-red-50 hover:text-red-700"><Trash2 size={16} /></button>}
                <button type="button" onClick={() => navigate(`/trip/${trip.id}`)} className="group w-full p-5 pr-8 text-left">
                  <div className="flex items-start justify-between gap-3"><h2 className="text-lg font-bold">{trip.name}</h2><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${status === 'Active' || status === 'Ongoing' ? 'bg-emerald-50 text-emerald-700' : status === 'Upcoming' ? 'bg-blue-50 text-blue-700' : 'bg-slate-100 text-slate-600'}`}>{status}</span></div>
                  <p className="mt-3 flex items-center gap-2 text-sm text-slate-600"><MapPinned size={16} />{trip.origin || 'Origin'} <ArrowRight size={14} /> {trip.destination || 'Destination'}</p>
                  <p className="mt-2 flex items-center gap-2 text-sm text-slate-500"><CalendarDays size={16} />{trip.start_date || 'Start'} — {trip.end_date || 'End'}</p>
                  <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4"><span className="text-sm font-bold text-teal-700">{trip.base_currency || 'INR'}</span><span className="text-xs text-slate-400">Open trip →</span></div>
                </button>
              </article>
            })}
          </div>
        )}

      </div>

      {showCreate && <CreateTripModal onClose={() => setShowCreate(false)} onCreated={tripId => navigate(`/trip/${tripId}`)} />}
      {confirmDeleteTrip && <DeleteTripModal trip={confirmDeleteTrip} onClose={() => setConfirmDeleteTrip(null)} onDelete={deleteTrip} deleting={deletingTripId !== null} />}
    </main>
  )
}

function CreateTripModal({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const { user } = useAuth()
  const [name, setName] = useState('')
  const [origin, setOrigin] = useState('')
  const [destination, setDestination] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [currency, setCurrency] = useState('INR')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    if (endDate < startDate) { setError('End date must be on or after start date'); return }
    setSubmitting(true)
    try {
      let inviteCode = ''
      for (let attempt = 0; attempt < 5; attempt++) {
        inviteCode = crypto.randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase()
        const { data: existing } = await supabase.from('trips').select('id').eq('invite_code', inviteCode).maybeSingle()
        if (!existing) break
      }

      const displayName = (user?.user_metadata?.display_name as string | undefined) || user?.email?.split('@')[0] || 'Traveler'
      const { data: trip, error: tripError } = await supabase.from('trips').insert({
        name: name.trim(), origin, destination, start_date: startDate, end_date: endDate,
        base_currency: currency, invite_code: inviteCode, created_by: user?.id,
      }).select().single()
      if (tripError) throw tripError

      const joinedAt = `${startDate}T00:00:00.000Z`
      const { error: memberError } = await supabase.from('trip_members').insert({ trip_id: trip.id, user_id: user?.id, display_name: displayName, role: 'admin', joined_at: joinedAt })
      if (memberError) throw memberError

      const { error: stopsError } = await supabase.from('stops').insert([
        { trip_id: trip.id, name: origin.trim(), position: 1000, travel_mode_from_prev: null },
        { trip_id: trip.id, name: destination.trim(), position: 2000, travel_mode_from_prev: 'train' },
      ])
      if (stopsError) throw stopsError
      onCreated(trip.id)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not create trip')
    } finally {
      setSubmitting(false)
    }
  }

  const field = 'mt-1.5 h-11 w-full rounded-xl border border-slate-300 px-3 outline-none focus:border-teal-600'
  return <div className="fixed inset-0 z-50 grid place-items-end bg-slate-950/40 p-0 backdrop-blur-sm sm:place-items-center sm:p-4" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-6 shadow-2xl sm:max-w-lg sm:rounded-3xl">
      <div className="mb-5 flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-wider text-teal-700">New adventure</p><h2 className="mt-1 text-2xl font-bold">Create Trip</h2></div><button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full bg-slate-100"><X size={18} /></button></div>
      {error && <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      <form onSubmit={submit} className="space-y-4">
        <label className="block text-sm font-semibold">Trip Name<input required className={field} value={name} onChange={event => setName(event.target.value)} placeholder="Rajasthan Adventure" /></label>
        <div className="grid grid-cols-2 gap-3"><label className="block text-sm font-semibold">Origin<input required className={field} value={origin} onChange={event => setOrigin(event.target.value)} placeholder="Jaipur" /></label><label className="block text-sm font-semibold">Destination<input required className={field} value={destination} onChange={event => setDestination(event.target.value)} placeholder="Jaisalmer" /></label></div>
        <div className="grid grid-cols-2 gap-3"><label className="block text-sm font-semibold">Start Date<input required type="date" className={field} value={startDate} onChange={event => setStartDate(event.target.value)} /></label><label className="block text-sm font-semibold">End Date<input required type="date" className={field} value={endDate} onChange={event => setEndDate(event.target.value)} /></label></div>
        <label className="block text-sm font-semibold">Base Currency<select className={field} value={currency} onChange={event => setCurrency(event.target.value)}><option>INR</option><option>USD</option><option>EUR</option><option>GBP</option></select></label>
        <button disabled={submitting} className="h-12 w-full rounded-xl bg-teal-600 font-bold text-white disabled:opacity-60">{submitting ? 'Creating…' : 'Create Trip'}</button>
      </form>
    </section>
  </div>
}

function DeleteTripModal({ trip, onClose, onDelete, deleting }: { trip: TripRow; onClose: () => void; onDelete: (trip: TripRow) => Promise<void>; deleting: boolean }) {
  return <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4 backdrop-blur-sm" onMouseDown={event => { if (event.target === event.currentTarget && !deleting) onClose() }}>
    <section className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
      <div className="grid h-11 w-11 place-items-center rounded-full bg-red-50 text-red-600"><Trash2 size={20} /></div>
      <h2 className="mt-4 text-xl font-bold">Delete “{trip.name}”?</h2>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">This permanently removes the trip and all of its stops, expenses, splits, and members.</p>
      <div className="mt-6 flex justify-end gap-2">
        <button type="button" disabled={deleting} onClick={onClose} className="h-10 rounded-xl border border-slate-200 px-4 text-sm font-bold disabled:opacity-50">Cancel</button>
        <button type="button" disabled={deleting} onClick={() => void onDelete(trip)} className="h-10 rounded-xl bg-red-600 px-4 text-sm font-bold text-white disabled:opacity-60">{deleting ? 'Deleting…' : 'Delete Trip'}</button>
      </div>
    </section>
  </div>
}
