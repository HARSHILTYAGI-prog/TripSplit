import { useState, type FormEvent } from 'react'
import {
  Bike, Bus, Car, Footprints, Plane, Train, Plus, Pencil, Trash2,
  ArrowUp, ArrowDown, Clock3, CalendarClock, MapPin, X, List, Map as MapIcon,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import { geocodePlace } from '../utils/geocode'
import RouteMap from './RouteMap'
import type { Stop, TravelMode } from '../types/database'

interface Props {
  tripId: string
  stops: Stop[]
  readOnly?: boolean
  onChanged: () => void
}

const modes: Array<{ value: TravelMode; label: string; icon: typeof Car }> = [
  { value: 'car', label: 'Car/Cab', icon: Car },
  { value: 'bus', label: 'Bus', icon: Bus },
  { value: 'train', label: 'Train', icon: Train },
  { value: 'flight', label: 'Flight', icon: Plane },
  { value: 'bike', label: 'Bike/Two-Wheeler', icon: Bike },
  { value: 'walking', label: 'Walking', icon: Footprints },
]

const modeDetails = (mode: TravelMode | null) => modes.find(item => item.value === mode) ?? { value: 'car' as TravelMode, label: 'Add travel leg', icon: Car }
const toLocalInput = (value: string | null) => value ? new Date(value).toISOString().slice(0, 16) : ''

export default function RouteTab({ tripId, stops, readOnly = false, onChanged }: Props) {
  const sorted = [...stops].sort((a, b) => a.position - b.position)
  const [editing, setEditing] = useState<Stop | null>(null)
  const [selectorFor, setSelectorFor] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [routeView, setRouteView] = useState<'list' | 'map'>('list')

  const getErrorMessage = (caught: unknown, fallback: string) => {
    if (typeof caught === 'object' && caught !== null && 'message' in caught) {
      return String((caught as { message?: unknown }).message)
    }
    return caught instanceof Error ? caught.message : fallback
  }

  const saveStop = async (values: Partial<Stop>) => {
    setSaving(true)
    setError('')
    try {
      if (!editing) return
      let finalValues = { ...values }
      if (typeof editing.lat !== 'number' || typeof editing.lng !== 'number') {
        const coordinate = await geocodePlace(String(values.name ?? editing.name))
        if (coordinate) finalValues = { ...finalValues, lat: coordinate.lat, lng: coordinate.lng }
      }
      const { error: updateError } = await supabase.from('stops').update(finalValues).eq('id', editing.id)
      if (updateError) throw updateError
      setEditing(null)
      onChanged()
    } catch (caught) {
      setError(getErrorMessage(caught, 'Could not update stop'))
    } finally {
      setSaving(false)
    }
  }

  const insertStop = async (position: number) => {
    setSaving(true)
    setError('')
    try {
      const { data, error: insertError } = await supabase.from('stops').insert({
        trip_id: tripId,
        name: 'New Stop',
        position,
        travel_mode_from_prev: position === sorted[0]?.position ? null : 'car',
      }).select('*').single()
      if (insertError) throw insertError
      onChanged()
      setEditing(data as Stop)
    } catch (caught) {
      setError(getErrorMessage(caught, 'Could not insert stop'))
    } finally {
      setSaving(false)
    }
  }

  const deleteStop = async (stop: Stop) => {
    if (sorted.length <= 2) return
    if (!window.confirm(`Delete "${stop.name}" from this route?`)) return
    setSaving(true)
    setError('')
    const { error: deleteError } = await supabase.from('stops').delete().eq('id', stop.id)
    if (deleteError) setError(getErrorMessage(deleteError, 'Could not delete stop'))
    else onChanged()
    setSaving(false)
  }

  const setTravelMode = async (destination: Stop, mode: TravelMode) => {
    setSaving(true)
    setError('')
    const { error: updateError } = await supabase.from('stops').update({ travel_mode_from_prev: mode }).eq('id', destination.id)
    if (updateError) setError(getErrorMessage(updateError, 'Could not update travel mode'))
    else { setSelectorFor(null); onChanged() }
    setSaving(false)
  }

  const moveStop = async (index: number, direction: 'up' | 'down') => {
    if (direction === 'up' && index === 0) return
    if (direction === 'down' && index === sorted.length - 1) return

    const stop = sorted[index]
    const newIndex = direction === 'up' ? index - 1 : index + 1
    let position: number

    if (direction === 'up') {
      if (newIndex === 0) position = sorted[0].position - 1000
      else position = (sorted[newIndex - 1].position + sorted[newIndex].position) / 2
    } else {
      if (newIndex === sorted.length - 1) position = sorted[sorted.length - 1].position + 1000
      else position = (sorted[newIndex].position + sorted[newIndex + 1].position) / 2
    }

    setSaving(true)
    setError('')

    try {
      const { error: updateError } = await supabase.from('stops').update({ position }).eq('id', stop.id)
      if (updateError) throw updateError

      if (newIndex === 0) {
        const { error: firstModeError } = await supabase.from('stops').update({ travel_mode_from_prev: null }).eq('id', stop.id)
        if (firstModeError) throw firstModeError
        const oldFirst = sorted[0]
        if (oldFirst.id !== stop.id) {
          const { error: oldFirstError } = await supabase.from('stops').update({ travel_mode_from_prev: 'car' }).eq('id', oldFirst.id)
          if (oldFirstError) throw oldFirstError
        }
      } else if (index === 0) {
        const { error: stopModeError } = await supabase.from('stops').update({ travel_mode_from_prev: 'car' }).eq('id', stop.id)
        if (stopModeError) throw stopModeError
        const newFirst = sorted[1]
        const { error: newFirstError } = await supabase.from('stops').update({ travel_mode_from_prev: null }).eq('id', newFirst.id)
        if (newFirstError) throw newFirstError
      }

      onChanged()
    } catch (caught) {
      setError(getErrorMessage(caught, 'Could not move stop'))
    } finally {
      setSaving(false)
    }
  }

  const renderInsert = (position: number, label: string) => (
    <div className="relative z-10 my-2 flex justify-center">
      <button disabled={saving} onClick={() => void insertStop(position)} className="flex items-center gap-1.5 rounded-full border border-dashed border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-600 hover:border-teal-400 hover:text-teal-700 disabled:opacity-50"><Plus size={14} /> {label}</button>
    </div>
  )

  return <section>
    {readOnly && <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">This trip is closed. The route is read-only.</div>}
    {error && <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

    <div className="mb-4 flex justify-end">
      <div className="flex rounded-xl bg-slate-100 p-1">
        <button type="button" onClick={() => setRouteView('list')} className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold ${routeView === 'list' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}><List size={15} /> List</button>
        <button type="button" onClick={() => setRouteView('map')} className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold ${routeView === 'map' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}><MapIcon size={15} /> Map</button>
      </div>
    </div>

    {routeView === 'map' ? <RouteMap stops={sorted} /> : <>
      {!readOnly && sorted.length > 0 && renderInsert(sorted[0].position - 1000, 'Insert Stop')}

      {sorted.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center"><MapPin className="mx-auto text-slate-400" /><p className="mt-3 font-bold">No stops yet</p>{!readOnly && <button onClick={() => void insertStop(1000)} className="mt-3 rounded-xl bg-teal-600 px-4 py-2 text-sm font-bold text-white">Add First Stop</button>}</div> : (
        <div>
          {sorted.map((stop, index) => (
            <div key={stop.id}>
              <article className="relative rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                <div className="flex items-start gap-3">
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-teal-600 text-sm font-bold text-white">{index + 1}</div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-lg font-bold text-slate-900">{stop.name}</h3>
                    <div className="mt-3 grid gap-2 text-sm text-slate-600 sm:grid-cols-2">
                      <p className="flex items-center gap-2"><CalendarClock size={15} /> Arrival: {stop.arrival ? new Date(stop.arrival).toLocaleString() : 'Not set'}</p>
                      <p className="flex items-center gap-2"><CalendarClock size={15} /> Departure: {stop.departure ? new Date(stop.departure).toLocaleString() : 'Not set'}</p>
                      <p className="flex items-center gap-2"><Clock3 size={15} /> Duration: {stop.duration_text || 'Not set'}</p>
                      {stop.notes && <p className="sm:col-span-2"><span className="font-semibold">Notes:</span> {stop.notes}</p>}
                    </div>
                  </div>
                </div>

                {!readOnly && <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                  <button onClick={() => setEditing(stop)} className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold"><Pencil size={14} /> Edit</button>
                  <button disabled={index === 0 || saving} onClick={() => void moveStop(index, 'up')} className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold disabled:opacity-40"><ArrowUp size={14} /> Move Up</button>
                  <button disabled={index === sorted.length - 1 || saving} onClick={() => void moveStop(index, 'down')} className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold disabled:opacity-40"><ArrowDown size={14} /> Move Down</button>
                  <button disabled={sorted.length <= 2 || saving} onClick={() => void deleteStop(stop)} className="ml-auto flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700 disabled:opacity-40"><Trash2 size={14} /> Delete</button>
                </div>}
              </article>

              {index < sorted.length - 1 && (
                <>
                  <div className="relative my-3 flex justify-center">
                    {readOnly ? <TravelPill mode={sorted[index + 1].travel_mode_from_prev} /> : selectorFor === sorted[index + 1].id ? <div className="relative z-10 flex flex-wrap justify-center gap-1 rounded-2xl border border-slate-200 bg-white p-2 shadow-lg">{modes.map(item => { const Icon = item.icon; return <button key={item.value} disabled={saving} onClick={() => void setTravelMode(sorted[index + 1], item.value)} className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-bold hover:bg-teal-50"><Icon size={14} /> {item.label}</button> })}</div> : <button onClick={() => setSelectorFor(sorted[index + 1].id)} className="relative z-10"><TravelPill mode={sorted[index + 1].travel_mode_from_prev} /></button>}
                  </div>
                  {!readOnly && renderInsert((stop.position + sorted[index + 1].position) / 2, 'Insert Stop')}
                </>
              )}
            </div>
          ))}

          {!readOnly && renderInsert(sorted[sorted.length - 1].position + 1000, 'Insert Stop')}
        </div>
      )}
    </>}

      {editing && <StopModal stop={editing} isFirst={sorted[0]?.id === editing.id} onClose={() => setEditing(null)} onSave={saveStop} saving={saving} />}
  </section>
}

function TravelPill({ mode }: { mode: TravelMode | null }) {
  const details = modeDetails(mode)
  const Icon = details.icon
  return <span className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-sm"><Icon size={14} className="text-teal-700" />{details.label}</span>
}

function StopModal({ stop, isFirst, onClose, onSave, saving }: { stop: Stop; isFirst: boolean; onClose: () => void; onSave: (values: Partial<Stop>) => void; saving: boolean }) {
  const [name, setName] = useState(stop.name)
  const [arrival, setArrival] = useState(toLocalInput(stop.arrival))
  const [departure, setDeparture] = useState(toLocalInput(stop.departure))
  const [duration, setDuration] = useState(stop.duration_text ?? '')
  const [notes, setNotes] = useState(stop.notes ?? '')
  const [mode, setMode] = useState<TravelMode | null>(stop.travel_mode_from_prev)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    onSave({
      name: name.trim(),
      arrival: arrival ? new Date(arrival).toISOString() : null,
      departure: departure ? new Date(departure).toISOString() : null,
      duration_text: duration.trim() || null,
      notes: notes.trim() || null,
      ...(!isFirst ? { travel_mode_from_prev: mode } : { travel_mode_from_prev: null }),
    })
  }

  const field = 'mt-1.5 h-11 w-full rounded-xl border border-slate-300 px-3 outline-none focus:border-teal-600'
  return <div className="fixed inset-0 z-50 grid place-items-end bg-slate-950/40 p-0 backdrop-blur-sm sm:place-items-center sm:p-4" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <form onSubmit={submit} className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-6 sm:max-w-lg sm:rounded-3xl">
      <div className="mb-5 flex items-center justify-between"><h2 className="text-xl font-bold">Edit Stop</h2><button type="button" onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full bg-slate-100"><X size={18} /></button></div>
      <div className="space-y-4">
        <label className="block text-sm font-semibold">Stop Name<input required value={name} onChange={event => setName(event.target.value)} className={field} /></label>
        <div className="grid gap-3 sm:grid-cols-2"><label className="block text-sm font-semibold">Arrival<input type="datetime-local" value={arrival} onChange={event => setArrival(event.target.value)} className={field} /></label><label className="block text-sm font-semibold">Departure<input type="datetime-local" value={departure} onChange={event => setDeparture(event.target.value)} className={field} /></label></div>
        <label className="block text-sm font-semibold">Duration of stay<input value={duration} onChange={event => setDuration(event.target.value)} placeholder="2 nights" className={field} /></label>
        <label className="block text-sm font-semibold">Notes<textarea value={notes} onChange={event => setNotes(event.target.value)} rows={3} className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 outline-none focus:border-teal-600" /></label>
        {!isFirst && <label className="block text-sm font-semibold">Travel Mode<select value={mode ?? 'car'} onChange={event => setMode(event.target.value as TravelMode)} className={field}>{modes.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>}
      </div>
      <button disabled={saving} className="mt-5 h-12 w-full rounded-xl bg-teal-600 font-bold text-white disabled:opacity-60">{saving ? 'Saving…' : 'Save Stop'}</button>
    </form>
  </div>
}
