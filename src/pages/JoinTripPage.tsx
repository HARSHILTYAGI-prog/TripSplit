import { useEffect, useState } from 'react'
import { MapPinned, CalendarDays, ArrowRight, LoaderCircle } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/auth-context'
import type { Trip, TripMember } from '../types/database'
import { getUserDisplayName } from '../utils/format'
import { validateInviteCode } from '../utils/validation'

export default function JoinTripPage() {
  const { code = '' } = useParams()
  const navigate = useNavigate()
  const { user, loading: authLoading } = useAuth()
  const [trip, setTrip] = useState<Trip | null>(null)
  const [loading, setLoading] = useState(true)
  const [joining, setJoining] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (authLoading) return
    if (!user) {
      navigate(`/auth?redirect=${encodeURIComponent(`/join/${code}`)}`, { replace: true })
      return
    }

    let cancelled = false
    const codeValidation = validateInviteCode(code)

    const preview = async () => {
      if (!codeValidation.valid) {
        if (!cancelled) {
          setTrip(null)
          setError(codeValidation.error ?? 'Invalid invite code.')
          setLoading(false)
        }
        return
      }

      const { data, error: rpcError } = await supabase.rpc('preview_trip_by_code', { p_code: codeValidation.normalized })
      if (cancelled) return
      if (rpcError) setError(rpcError.message)
      else {
        setError('')
        setTrip(Array.isArray(data) ? (data[0] as Trip | undefined) ?? null : null)
      }
      setLoading(false)
    }

    void preview()
    return () => {
      cancelled = true
    }
  }, [authLoading, user, code, navigate])

  const join = async () => {
    if (!user) return
    setJoining(true)
    setError('')
    const displayName = getUserDisplayName(user)
    const { data, error: rpcError } = await supabase.rpc('join_trip_by_code', {
      p_code: code.trim().toUpperCase(),
      p_display_name: displayName,
    })
    if (rpcError) setError(rpcError.message)
    else {
      const member = data as TripMember | null
      const tripId = member?.trip_id ?? trip?.id
      if (tripId) navigate(`/trip/${tripId}`, { replace: true })
    }
    setJoining(false)
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200/70 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center px-4 py-4 sm:px-6">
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
        </div>
      </header>

      <main id="main-content" className="grid min-h-[calc(100vh-73px)] place-items-center px-4 py-10">
        <section className="w-full max-w-md" aria-label="Trip invitation">
          {loading ? (
            <div role="status" className="rounded-3xl border border-slate-200 bg-white p-10 text-center">
              <LoaderCircle className="mx-auto animate-spin text-teal-700" aria-hidden="true" />
              <h1 className="mt-3 text-base font-semibold text-slate-700">Looking up trip…</h1>
            </div>
          ) : error && !trip ? (
            <div role="alert" className="rounded-3xl border border-red-200 bg-white p-6 text-center">
              <h1 className="text-xl font-bold text-slate-900">Unable to load invitation</h1>
              <p className="mt-2 text-sm text-red-700">{error}</p>
              <button
                type="button"
                onClick={() => navigate('/')}
                className="mt-5 rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
              >
                Back to Dashboard
              </button>
            </div>
          ) : !trip ? (
            <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center">
              <h1 className="text-xl font-bold text-slate-900">Trip not found</h1>
              <p className="mt-2 text-sm text-slate-600">Check the invite code and try again.</p>
              <button
                type="button"
                onClick={() => navigate('/')}
                className="mt-5 rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
              >
                Back to Dashboard
              </button>
            </div>
          ) : (
            <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl">
              <div className="bg-teal-700 p-6 text-white">
                <p className="text-xs font-bold uppercase tracking-widest text-teal-100">You’re invited</p>
                <h1 className="mt-2 text-3xl font-bold">{String(trip.name)}</h1>
              </div>
              <div className="p-6">
                <div className="space-y-3 text-sm text-slate-700">
                  <p className="flex items-center gap-2">
                    <MapPinned size={17} aria-hidden="true" />
                    {String(trip.origin ?? 'Origin')} <ArrowRight size={14} aria-hidden="true" /> {String(trip.destination ?? 'Destination')}
                  </p>
                  <p className="flex items-center gap-2">
                    <CalendarDays size={17} aria-hidden="true" />
                    {String(trip.start_date ?? '')} — {String(trip.end_date ?? '')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void join()}
                  disabled={joining}
                  className="mt-6 h-12 w-full rounded-xl bg-teal-700 font-bold text-white transition hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 disabled:opacity-60"
                >
                  {joining ? 'Joining…' : 'Join This Trip'}
                </button>
                {error && (
                  <p role="alert" className="mt-3 text-sm font-medium text-red-700">
                    {error}
                  </p>
                )}
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  )
}
