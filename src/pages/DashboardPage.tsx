import { useEffect, useState, type FormEvent } from 'react'
import { CalendarDays, MapPinned, Plus, Search, LogOut, ArrowRight, X, Trash2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/auth-context'
import ModalDialog from '../components/ModalDialog'
import type { Trip } from '../types/database'
import { seedRajasthanDemoTrip } from '../utils/seedDemoTrip'
import { getErrorMessage, getTripStatus, getUserDisplayName } from '../utils/format'
import { MAX_TEXT_SHORT, sanitizeText, SUPPORTED_CURRENCIES, validateInviteCode, validateTripForm } from '../utils/validation'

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
  const [loading, setLoading] = useState(Boolean(user))
  const [error, setError] = useState('')
  const [showCreate, setShowCreate] = useState(false)
  const [joinCode, setJoinCode] = useState('')
  const [joinCodeError, setJoinCodeError] = useState('')
  const [demoLoading, setDemoLoading] = useState(false)
  const [adminTripIds, setAdminTripIds] = useState<Set<string>>(new Set())
  const [confirmDeleteTrip, setConfirmDeleteTrip] = useState<TripRow | null>(null)
  const [deletingTripId, setDeletingTripId] = useState<string | null>(null)

  const displayName = getUserDisplayName(user)

  useEffect(() => {
    if (!user?.id) return
    let cancelled = false

    const fetchTrips = async () => {
      const { data, error: loadError } = await supabase
        .from('trip_members')
        .select('role, trips (*)')
        .eq('user_id', user.id)
        .order('joined_at', { ascending: false })

      if (cancelled) return
      if (loadError) {
        setError(loadError.message)
      } else {
        setError('')
        const rows = (data ?? []) as unknown as Array<{ role: 'admin' | 'member'; trips: TripRow }>
        setTrips(rows.map(row => row.trips).filter(Boolean))
        setAdminTripIds(
          new Set(
            rows
              .filter(row => row.role === 'admin')
              .map(row => row.trips?.id)
              .filter((id): id is string => typeof id === 'string'),
          ),
        )
      }
      setLoading(false)
    }

    void fetchTrips()
    return () => {
      cancelled = true
    }
  }, [user?.id])

  const signOut = async () => {
    await supabase.auth.signOut()
    navigate('/auth', { replace: true })
  }

  const loadDemo = async () => {
    if (!user) return
    setDemoLoading(true)
    setError('')
    try {
      const tripId = await seedRajasthanDemoTrip(user.id, displayName)
      navigate(`/trip/${tripId}`)
    } catch (caught) {
      setError(getErrorMessage(caught, 'Could not load demo trip'))
    } finally {
      setDemoLoading(false)
    }
  }

  const handleJoinByCode = (event: FormEvent) => {
    event.preventDefault()
    const validation = validateInviteCode(joinCode)
    if (!validation.valid) {
      setJoinCodeError(validation.error ?? 'Enter a valid invite code.')
      return
    }
    setJoinCodeError('')
    navigate(`/join/${encodeURIComponent(validation.normalized)}`)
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
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/85 backdrop-blur-md">
        <nav aria-label="Primary navigation" className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center gap-2 rounded-xl font-bold text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
          >
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-teal-700 text-white">
              <MapPinned size={20} aria-hidden="true" />
            </span>
            TripSplit
          </button>
          <div className="flex items-center gap-2 sm:gap-3">
            <span className="hidden text-sm font-medium text-slate-700 sm:inline">{displayName}</span>
            <button
              type="button"
              onClick={() => void signOut()}
              aria-label="Sign out"
              className="flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
            >
              <LogOut size={16} aria-hidden="true" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </nav>
      </header>

      <main id="main-content" className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-teal-800">My adventures</p>
            <h1 className="mt-1 text-3xl font-bold text-slate-900">Your Trips</h1>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              disabled={demoLoading}
              onClick={() => void loadDemo()}
              className="flex h-11 items-center justify-center gap-2 rounded-xl border border-amber-400 bg-amber-50 px-4 font-bold text-amber-900 transition hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 disabled:opacity-60"
            >
              <MapPinned size={18} aria-hidden="true" />
              {demoLoading ? 'Loading Demo…' : 'Load Pre-Filled Demo Trip (Rajasthan)'}
            </button>
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="flex h-11 items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 font-bold text-white transition hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
            >
              <Plus size={18} aria-hidden="true" /> Create Trip
            </button>
          </div>
        </div>

        <form onSubmit={handleJoinByCode} noValidate className="mb-7">
          <div className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm sm:flex-row">
            <div className="flex min-w-0 flex-1 items-center gap-2 px-2">
              <Search size={18} className="shrink-0 text-slate-500" aria-hidden="true" />
              <label htmlFor="join-trip-code" className="sr-only">
                Enter 6-character trip code
              </label>
              <input
                id="join-trip-code"
                value={joinCode}
                maxLength={12}
                aria-invalid={Boolean(joinCodeError)}
                aria-describedby={joinCodeError ? 'join-trip-code-error' : undefined}
                onChange={event => {
                  setJoinCode(event.target.value.toUpperCase())
                  if (joinCodeError) setJoinCodeError('')
                }}
                placeholder="Enter 6-character trip code"
                className="h-9 w-full bg-transparent uppercase outline-none"
              />
            </div>
            <button
              type="submit"
              className="h-11 w-full rounded-xl bg-slate-900 px-4 text-sm font-bold text-white transition hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 sm:h-auto sm:w-auto"
            >
              Join with Code
            </button>
          </div>
          {joinCodeError && (
            <p id="join-trip-code-error" role="alert" className="mt-2 text-xs font-semibold text-red-700">
              {joinCodeError}
            </p>
          )}
        </form>

        {error && (
          <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
            {error}
          </div>
        )}

        {loading ? (
          <div role="status" aria-label="Loading trips" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-48 animate-pulse rounded-2xl bg-slate-200" />
            ))}
          </div>
        ) : trips.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-teal-50 text-teal-700">
              <MapPinned size={28} aria-hidden="true" />
            </div>
            <h2 className="mt-4 text-xl font-bold text-slate-900">No trips yet</h2>
            <p className="mx-auto mt-2 max-w-sm text-sm text-slate-600">
              Create your first trip or join friends with their invite code.
            </p>
            <button
              type="button"
              onClick={() => void loadDemo()}
              disabled={demoLoading}
              className="mx-auto mt-5 flex h-11 items-center justify-center gap-2 rounded-xl border border-amber-400 bg-amber-50 px-4 font-bold text-amber-900 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 disabled:opacity-60"
            >
              {demoLoading ? 'Loading Demo…' : 'Load Pre-Filled Demo Trip (Rajasthan)'}
            </button>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {trips.map((trip, index) => {
              const status = getTripStatus(trip)
              const isAdmin = trip.created_by === user?.id || adminTripIds.has(trip.id)
              return (
                <article
                  key={trip.id}
                  className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white text-left shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300/80 hover:shadow-md"
                >
                  <div aria-hidden="true" className={`pointer-events-none absolute inset-x-0 top-0 h-1.5 ${tripAccentFor(trip.id, index)}`} />
                  {isAdmin && (
                    <button
                      type="button"
                      title="Delete trip"
                      aria-label={`Delete ${trip.name}`}
                      onClick={event => {
                        event.stopPropagation()
                        event.preventDefault()
                        setConfirmDeleteTrip(trip)
                      }}
                      className="absolute right-3 top-3 z-10 grid h-8 w-8 place-items-center rounded-full text-red-600 hover:bg-red-50 hover:text-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => navigate(`/trip/${trip.id}`)}
                    className="group w-full p-5 pr-10 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-600"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="text-lg font-bold text-slate-900">{trip.name}</h2>
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                          status === 'Active' || status === 'Ongoing'
                            ? 'bg-emerald-50 text-emerald-800'
                            : status === 'Upcoming'
                              ? 'bg-blue-50 text-blue-800'
                              : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {status}
                      </span>
                    </div>
                    <p className="mt-3 flex items-center gap-2 text-sm text-slate-700">
                      <MapPinned size={16} aria-hidden="true" />
                      {trip.origin || 'Origin'} <ArrowRight size={14} aria-hidden="true" /> {trip.destination || 'Destination'}
                    </p>
                    <p className="mt-2 flex items-center gap-2 text-sm text-slate-600">
                      <CalendarDays size={16} aria-hidden="true" />
                      {trip.start_date || 'Start'} — {trip.end_date || 'End'}
                    </p>
                    <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
                      <span className="text-sm font-bold text-teal-800">{trip.base_currency || 'INR'}</span>
                      <span className="text-xs font-medium text-slate-600">Open trip →</span>
                    </div>
                  </button>
                </article>
              )
            })}
          </div>
        )}
      </main>

      {showCreate && (
        <CreateTripModal onClose={() => setShowCreate(false)} onCreated={tripId => navigate(`/trip/${tripId}`)} />
      )}
      {confirmDeleteTrip && (
        <DeleteTripModal
          trip={confirmDeleteTrip}
          onClose={() => setConfirmDeleteTrip(null)}
          onDelete={deleteTrip}
          deleting={deletingTripId !== null}
        />
      )}
    </div>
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
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    const validation = validateTripForm({ name, origin, destination, startDate, endDate, currency })
    if (!validation.valid) {
      setFieldErrors(validation.fieldErrors)
      setError(validation.message ?? 'Please check the trip details.')
      return
    }
    setFieldErrors({})
    setSubmitting(true)
    try {
      let inviteCode = ''
      for (let attempt = 0; attempt < 5; attempt++) {
        inviteCode = crypto.randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase()
        const { data: existing } = await supabase.from('trips').select('id').eq('invite_code', inviteCode).maybeSingle()
        if (!existing) break
      }

      const displayName = getUserDisplayName(user)
      const cleanName = sanitizeText(name, MAX_TEXT_SHORT)
      const cleanOrigin = sanitizeText(origin, MAX_TEXT_SHORT)
      const cleanDestination = sanitizeText(destination, MAX_TEXT_SHORT)

      const { data: trip, error: tripError } = await supabase
        .from('trips')
        .insert({
          name: cleanName,
          origin: cleanOrigin,
          destination: cleanDestination,
          start_date: startDate,
          end_date: endDate,
          base_currency: currency,
          invite_code: inviteCode,
          created_by: user?.id,
        })
        .select()
        .single()
      if (tripError) throw tripError

      const joinedAt = `${startDate}T00:00:00.000Z`
      const { error: memberError } = await supabase.from('trip_members').insert({
        trip_id: trip.id,
        user_id: user?.id,
        display_name: displayName,
        role: 'admin',
        joined_at: joinedAt,
      })
      if (memberError) throw memberError

      const { error: stopsError } = await supabase.from('stops').insert([
        { trip_id: trip.id, name: cleanOrigin, position: 1000, travel_mode_from_prev: null },
        { trip_id: trip.id, name: cleanDestination, position: 2000, travel_mode_from_prev: 'train' },
      ])
      if (stopsError) throw stopsError
      onCreated(trip.id)
    } catch (caught) {
      setError(getErrorMessage(caught, 'Could not create trip'))
    } finally {
      setSubmitting(false)
    }
  }

  const field = 'mt-1.5 h-11 w-full rounded-xl border border-slate-300 px-3 outline-none focus:border-teal-700 focus-visible:ring-2 focus-visible:ring-teal-600/30'
  return (
    <ModalDialog titleId="create-trip-modal-title" onClose={onClose} disableClose={submitting}>
      <section className="p-6">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-teal-800">New adventure</p>
            <h2 id="create-trip-modal-title" className="mt-1 text-2xl font-bold text-slate-900">
              Create Trip
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close create trip dialog"
            onClick={onClose}
            className="grid h-9 w-9 place-items-center rounded-full bg-slate-100 text-slate-700 hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {error && (
          <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-800">
            {error}
          </div>
        )}

        <form onSubmit={submit} noValidate className="space-y-4">
          <div>
            <label htmlFor="trip-name-input" className="block text-sm font-semibold text-slate-800">
              Trip Name
            </label>
            <input
              id="trip-name-input"
              required
              maxLength={MAX_TEXT_SHORT}
              aria-invalid={Boolean(fieldErrors.name)}
              aria-describedby={fieldErrors.name ? 'trip-name-error' : undefined}
              className={field}
              value={name}
              onChange={event => setName(event.target.value)}
              placeholder="Rajasthan Adventure"
            />
            {fieldErrors.name && (
              <p id="trip-name-error" className="mt-1 text-xs font-medium text-red-700">
                {fieldErrors.name}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="trip-origin-input" className="block text-sm font-semibold text-slate-800">
                Origin
              </label>
              <input
                id="trip-origin-input"
                required
                maxLength={MAX_TEXT_SHORT}
                aria-invalid={Boolean(fieldErrors.origin)}
                aria-describedby={fieldErrors.origin ? 'trip-origin-error' : undefined}
                className={field}
                value={origin}
                onChange={event => setOrigin(event.target.value)}
                placeholder="Jaipur"
              />
              {fieldErrors.origin && (
                <p id="trip-origin-error" className="mt-1 text-xs font-medium text-red-700">
                  {fieldErrors.origin}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="trip-destination-input" className="block text-sm font-semibold text-slate-800">
                Destination
              </label>
              <input
                id="trip-destination-input"
                required
                maxLength={MAX_TEXT_SHORT}
                aria-invalid={Boolean(fieldErrors.destination)}
                aria-describedby={fieldErrors.destination ? 'trip-destination-error' : undefined}
                className={field}
                value={destination}
                onChange={event => setDestination(event.target.value)}
                placeholder="Jaisalmer"
              />
              {fieldErrors.destination && (
                <p id="trip-destination-error" className="mt-1 text-xs font-medium text-red-700">
                  {fieldErrors.destination}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="trip-start-date-input" className="block text-sm font-semibold text-slate-800">
                Start Date
              </label>
              <input
                id="trip-start-date-input"
                required
                type="date"
                aria-invalid={Boolean(fieldErrors.startDate)}
                aria-describedby={fieldErrors.startDate ? 'trip-start-date-error' : undefined}
                className={field}
                value={startDate}
                onChange={event => setStartDate(event.target.value)}
              />
              {fieldErrors.startDate && (
                <p id="trip-start-date-error" className="mt-1 text-xs font-medium text-red-700">
                  {fieldErrors.startDate}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="trip-end-date-input" className="block text-sm font-semibold text-slate-800">
                End Date
              </label>
              <input
                id="trip-end-date-input"
                required
                type="date"
                aria-invalid={Boolean(fieldErrors.endDate)}
                aria-describedby={fieldErrors.endDate ? 'trip-end-date-error' : undefined}
                className={field}
                value={endDate}
                onChange={event => setEndDate(event.target.value)}
              />
              {fieldErrors.endDate && (
                <p id="trip-end-date-error" className="mt-1 text-xs font-medium text-red-700">
                  {fieldErrors.endDate}
                </p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="trip-currency-select" className="block text-sm font-semibold text-slate-800">
              Base Currency
            </label>
            <select
              id="trip-currency-select"
              className={field}
              value={currency}
              onChange={event => setCurrency(event.target.value)}
            >
              {SUPPORTED_CURRENCIES.map(code => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="h-12 w-full rounded-xl bg-teal-700 font-bold text-white transition hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 disabled:opacity-60"
          >
            {submitting ? 'Creating…' : 'Create Trip'}
          </button>
        </form>
      </section>
    </ModalDialog>
  )
}

function DeleteTripModal({
  trip,
  onClose,
  onDelete,
  deleting,
}: {
  trip: TripRow
  onClose: () => void
  onDelete: (trip: TripRow) => Promise<void>
  deleting: boolean
}) {
  return (
    <ModalDialog
      titleId="delete-trip-modal-title"
      onClose={onClose}
      disableClose={deleting}
      maxWidthClass="sm:max-w-md"
      alignClass="place-items-center p-4"
    >
      <section className="p-6">
        <div className="grid h-11 w-11 place-items-center rounded-full bg-red-50 text-red-700">
          <Trash2 size={20} aria-hidden="true" />
        </div>
        <h2 id="delete-trip-modal-title" className="mt-4 text-xl font-bold text-slate-900">
          Delete “{trip.name}”?
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          This permanently removes the trip and all of its stops, expenses, splits, and members.
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            disabled={deleting}
            onClick={onClose}
            className="h-10 rounded-xl border border-slate-300 px-4 text-sm font-bold text-slate-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={() => void onDelete(trip)}
            className="h-10 rounded-xl bg-red-700 px-4 text-sm font-bold text-white hover:bg-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 disabled:opacity-60"
          >
            {deleting ? 'Deleting…' : 'Delete Trip'}
          </button>
        </div>
      </section>
    </ModalDialog>
  )
}
