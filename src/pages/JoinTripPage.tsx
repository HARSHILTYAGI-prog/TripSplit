import { useEffect, useState } from 'react'
import { MapPinned, CalendarDays, ArrowRight, LoaderCircle } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import type { Trip, TripMember } from '../types/database'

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

    const preview = async () => {
      setLoading(true)
      setError('')
      const { data, error: rpcError } = await supabase.rpc('preview_trip_by_code', { p_code: code })
      if (rpcError) setError(rpcError.message)
      else setTrip(Array.isArray(data) ? (data[0] as Trip | undefined) ?? null : null)
      setLoading(false)
    }
    void preview()
  }, [authLoading, user, code, navigate])

  const join = async () => {
    if (!user) return
    setJoining(true)
    setError('')
    const displayName = (user.user_metadata?.display_name as string | undefined) || user.email?.split('@')[0] || 'Traveler'
    const { data, error: rpcError } = await supabase.rpc('join_trip_by_code', { p_code: code, p_display_name: displayName })
    if (rpcError) setError(rpcError.message)
    else {
      const member = data as TripMember | null
      const tripId = member?.trip_id ?? (trip?.id as string | undefined)
      if (tripId) navigate(`/trip/${tripId}`, { replace: true })
    }
    setJoining(false)
  }

  return <main className="grid min-h-screen place-items-center bg-slate-50 px-4 py-10">
    <section className="w-full max-w-md">
      <button onClick={() => navigate('/')} className="mb-6 flex items-center gap-2 font-bold"><span className="grid h-9 w-9 place-items-center rounded-xl bg-teal-600 text-white"><MapPinned size={20} /></span>TripSplit</button>
      {loading ? <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center"><LoaderCircle className="mx-auto animate-spin text-teal-600" /><p className="mt-3 text-sm text-slate-500">Looking up trip…</p></div> : error ? <div className="rounded-3xl border border-red-200 bg-white p-6 text-red-700">{error}</div> : !trip ? <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center"><h1 className="text-xl font-bold">Trip not found</h1><p className="mt-2 text-sm text-slate-500">Check the invite code and try again.</p><button onClick={() => navigate('/')} className="mt-5 rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white">Back to Dashboard</button></div> : <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl">
        <div className="bg-teal-700 p-6 text-white"><p className="text-xs font-bold uppercase tracking-widest text-teal-100">You’re invited</p><h1 className="mt-2 text-3xl font-bold">{String(trip.name)}</h1></div>
        <div className="p-6">
          <div className="space-y-3 text-sm text-slate-600"><p className="flex items-center gap-2"><MapPinned size={17} />{String(trip.origin ?? 'Origin')} <ArrowRight size={14} /> {String(trip.destination ?? 'Destination')}</p><p className="flex items-center gap-2"><CalendarDays size={17} />{String(trip.start_date ?? '')} — {String(trip.end_date ?? '')}</p></div>
          <button onClick={join} disabled={joining} className="mt-6 h-12 w-full rounded-xl bg-teal-600 font-bold text-white hover:bg-teal-700 disabled:opacity-60">{joining ? 'Joining…' : 'Join This Trip'}</button>
          {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
        </div>
      </div>}
    </section>
  </main>
}
