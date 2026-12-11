import { Suspense, lazy, useState, type FormEvent } from 'react'
import {
  Bike, Bus, Car, Footprints, Plane, Train, Plus, Pencil, Trash2,
  ArrowUp, ArrowDown, Clock3, CalendarClock, MapPin, X, List, Map as MapIcon,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import { geocodePlace } from '../utils/geocode'
import ModalDialog from './ModalDialog'
import { getErrorMessage, toLocalDateTimeInput } from '../utils/format'
import { calculateInsertPosition, calculateMovePosition, sortStops } from '../utils/route'
import { MAX_TEXT_LONG, MAX_TEXT_SHORT, sanitizeText, validateStopForm } from '../utils/validation'
import type { Stop, TravelMode } from '../types/database'

const RouteMap = lazy(() => import('./RouteMap'))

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

const modeDetails = (mode: TravelMode | null) =>
  modes.find(item => item.value === mode) ?? { value: 'car' as TravelMode, label: 'Add travel leg', icon: Car }

export default function RouteTab({ tripId, stops, readOnly = false, onChanged }: Props) {
  const sorted = sortStops(stops)
  const [editing, setEditing] = useState<Stop | null>(null)
  const [selectorFor, setSelectorFor] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [routeView, setRouteView] = useState<'list' | 'map'>('list')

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
      const isBeforeFirst = sorted.length > 0 && position < sorted[0].position
      const { data, error: insertError } = await supabase
        .from('stops')
        .insert({
          trip_id: tripId,
          name: 'New Stop',
          position,
          travel_mode_from_prev: sorted.length === 0 || isBeforeFirst ? null : 'car',
        })
        .select('*')
        .single()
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
    else {
      setSelectorFor(null)
      onChanged()
    }
    setSaving(false)
  }

  const moveStop = async (index: number, direction: 'up' | 'down') => {
    const position = calculateMovePosition(sorted, index, direction)
    if (position === null) return

    const stop = sorted[index]
    const newIndex = direction === 'up' ? index - 1 : index + 1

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

  const renderInsert = (position: number, label: string, ariaLabel: string) => (
    <div className="relative z-10 my-2 flex justify-center">
      <button
        type="button"
        aria-label={ariaLabel}
        disabled={saving}
        onClick={() => void insertStop(position)}
        className="flex items-center gap-1.5 rounded-full border border-dashed border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:border-teal-500 hover:text-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 disabled:opacity-50"
      >
        <Plus size={14} aria-hidden="true" /> {label}
      </button>
    </div>
  )

  return (
    <section aria-label="Trip route">
      {readOnly && (
        <div role="status" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">
          This trip is closed. The route is read-only.
        </div>
      )}
      {error && (
        <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
          {error}
        </div>
      )}

      <div className="mb-4 flex justify-end">
        <div role="group" aria-label="Route view mode" className="flex rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            aria-pressed={routeView === 'list'}
            onClick={() => setRouteView('list')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
              routeView === 'list' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <List size={15} aria-hidden="true" /> List
          </button>
          <button
            type="button"
            aria-pressed={routeView === 'map'}
            onClick={() => setRouteView('map')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
              routeView === 'map' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <MapIcon size={15} aria-hidden="true" /> Map
          </button>
        </div>
      </div>

      {routeView === 'map' ? (
        <Suspense
          fallback={
            <div role="status" aria-label="Loading route map" className="grid h-[320px] place-items-center rounded-2xl border border-slate-200 bg-white">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-teal-700" />
            </div>
          }
        >
          <RouteMap stops={sorted} />
        </Suspense>
      ) : (
        <>
          {!readOnly && sorted.length > 0 && renderInsert(calculateInsertPosition(sorted, -1), 'Insert Stop', 'Insert stop at beginning')}

          {sorted.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
              <MapPin className="mx-auto text-slate-500" aria-hidden="true" />
              <h2 className="mt-3 font-bold text-slate-900">No stops yet</h2>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => void insertStop(calculateInsertPosition(sorted, 0))}
                  className="mt-3 rounded-xl bg-teal-700 px-4 py-2 text-sm font-bold text-white hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
                >
                  Add First Stop
                </button>
              )}
            </div>
          ) : (
            <div>
              {sorted.map((stop, index) => (
                <div key={stop.id}>
                  <article className="relative rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                    <div className="flex items-start gap-3">
                      <div
                        aria-hidden="true"
                        className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-teal-700 text-sm font-bold text-white"
                      >
                        {index + 1}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h2 className="text-lg font-bold text-slate-900">
                          <span className="sr-only">Stop {index + 1}: </span>
                          {stop.name}
                        </h2>
                        <div className="mt-3 grid gap-2 text-sm text-slate-700 sm:grid-cols-2">
                          <p className="flex items-center gap-2">
                            <CalendarClock size={15} aria-hidden="true" /> Arrival:{' '}
                            {stop.arrival ? new Date(stop.arrival).toLocaleString() : 'Not set'}
                          </p>
                          <p className="flex items-center gap-2">
                            <CalendarClock size={15} aria-hidden="true" /> Departure:{' '}
                            {stop.departure ? new Date(stop.departure).toLocaleString() : 'Not set'}
                          </p>
                          <p className="flex items-center gap-2">
                            <Clock3 size={15} aria-hidden="true" /> Duration: {stop.duration_text || 'Not set'}
                          </p>
                          {stop.notes && (
                            <p className="sm:col-span-2">
                              <span className="font-semibold">Notes:</span> {stop.notes}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>

                    {!readOnly && (
                      <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                        <button
                          type="button"
                          aria-label={`Edit ${stop.name}`}
                          onClick={() => setEditing(stop)}
                          className="flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                        >
                          <Pencil size={14} aria-hidden="true" /> Edit
                        </button>
                        <button
                          type="button"
                          aria-label={`Move ${stop.name} up`}
                          disabled={index === 0 || saving}
                          onClick={() => void moveStop(index, 'up')}
                          className="flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 disabled:opacity-40"
                        >
                          <ArrowUp size={14} aria-hidden="true" /> Move Up
                        </button>
                        <button
                          type="button"
                          aria-label={`Move ${stop.name} down`}
                          disabled={index === sorted.length - 1 || saving}
                          onClick={() => void moveStop(index, 'down')}
                          className="flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 disabled:opacity-40"
                        >
                          <ArrowDown size={14} aria-hidden="true" /> Move Down
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${stop.name}`}
                          disabled={sorted.length <= 2 || saving}
                          onClick={() => void deleteStop(stop)}
                          className="ml-auto flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 disabled:opacity-40"
                        >
                          <Trash2 size={14} aria-hidden="true" /> Delete
                        </button>
                      </div>
                    )}
                  </article>

                  {index < sorted.length - 1 && (
                    <>
                      <div className="relative my-3 flex justify-center">
                        {readOnly ? (
                          <TravelPill mode={sorted[index + 1].travel_mode_from_prev} />
                        ) : selectorFor === sorted[index + 1].id ? (
                          <div
                            role="group"
                            aria-label={`Select travel mode to ${sorted[index + 1].name}`}
                            className="relative z-10 flex flex-wrap justify-center gap-1 rounded-2xl border border-slate-200 bg-white p-2 shadow-lg"
                          >
                            {modes.map(item => {
                              const Icon = item.icon
                              return (
                                <button
                                  key={item.value}
                                  type="button"
                                  disabled={saving}
                                  onClick={() => void setTravelMode(sorted[index + 1], item.value)}
                                  className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-bold text-slate-800 hover:bg-teal-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                                >
                                  <Icon size={14} aria-hidden="true" /> {item.label}
                                </button>
                              )
                            })}
                          </div>
                        ) : (
                          <button
                            type="button"
                            aria-label={`Change travel mode to ${sorted[index + 1].name}`}
                            onClick={() => setSelectorFor(sorted[index + 1].id)}
                            className="relative z-10 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                          >
                            <TravelPill mode={sorted[index + 1].travel_mode_from_prev} />
                          </button>
                        )}
                      </div>
                      {!readOnly &&
                        renderInsert(
                          calculateInsertPosition(sorted, index),
                          'Insert Stop',
                          `Insert stop after ${stop.name}`,
                        )}
                    </>
                  )}
                </div>
              ))}

              {!readOnly &&
                renderInsert(
                  calculateInsertPosition(sorted, sorted.length - 1),
                  'Insert Stop',
                  'Insert stop at end',
                )}
            </div>
          )}
        </>
      )}

      {editing && (
        <StopModal
          stop={editing}
          isFirst={sorted[0]?.id === editing.id}
          onClose={() => setEditing(null)}
          onSave={saveStop}
          saving={saving}
        />
      )}
    </section>
  )
}

function TravelPill({ mode }: { mode: TravelMode | null }) {
  const details = modeDetails(mode)
  const Icon = details.icon
  return (
    <span className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 shadow-sm">
      <Icon size={14} className="text-teal-700" aria-hidden="true" />
      {details.label}
    </span>
  )
}

function StopModal({
  stop,
  isFirst,
  onClose,
  onSave,
  saving,
}: {
  stop: Stop
  isFirst: boolean
  onClose: () => void
  onSave: (values: Partial<Stop>) => void
  saving: boolean
}) {
  const [name, setName] = useState(stop.name)
  const [arrival, setArrival] = useState(() => toLocalDateTimeInput(stop.arrival))
  const [departure, setDeparture] = useState(() => toLocalDateTimeInput(stop.departure))
  const [duration, setDuration] = useState(stop.duration_text ?? '')
  const [notes, setNotes] = useState(stop.notes ?? '')
  const [mode, setMode] = useState<TravelMode | null>(stop.travel_mode_from_prev)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const validation = validateStopForm({ name, arrival, departure })
    if (!validation.valid) {
      setFieldErrors(validation.fieldErrors)
      setError(validation.message ?? 'Please check the stop details.')
      return
    }
    setFieldErrors({})
    setError('')
    onSave({
      name: sanitizeText(name, MAX_TEXT_SHORT),
      arrival: arrival ? new Date(arrival).toISOString() : null,
      departure: departure ? new Date(departure).toISOString() : null,
      duration_text: sanitizeText(duration, MAX_TEXT_SHORT) || null,
      notes: sanitizeText(notes, MAX_TEXT_LONG, true) || null,
      ...(!isFirst ? { travel_mode_from_prev: mode } : { travel_mode_from_prev: null }),
    })
  }

  const field = 'mt-1.5 h-11 w-full rounded-xl border border-slate-300 px-3 outline-none focus:border-teal-700 focus-visible:ring-2 focus-visible:ring-teal-600/30'

  return (
    <ModalDialog titleId="stop-modal-title" onClose={onClose} disableClose={saving}>
      <form onSubmit={submit} noValidate className="p-6">
        <div className="mb-5 flex items-center justify-between">
          <h2 id="stop-modal-title" className="text-xl font-bold text-slate-900">
            Edit Stop
          </h2>
          <button
            type="button"
            aria-label="Close stop editor"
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

        <div className="space-y-4">
          <div>
            <label htmlFor="stop-name-input" className="block text-sm font-semibold text-slate-800">
              Stop Name
            </label>
            <input
              id="stop-name-input"
              required
              maxLength={MAX_TEXT_SHORT}
              aria-invalid={Boolean(fieldErrors.name)}
              aria-describedby={fieldErrors.name ? 'stop-name-error' : undefined}
              value={name}
              onChange={event => setName(event.target.value)}
              className={field}
            />
            {fieldErrors.name && (
              <p id="stop-name-error" className="mt-1 text-xs font-medium text-red-700">
                {fieldErrors.name}
              </p>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="stop-arrival-input" className="block text-sm font-semibold text-slate-800">
                Arrival
              </label>
              <input
                id="stop-arrival-input"
                type="datetime-local"
                value={arrival}
                onChange={event => setArrival(event.target.value)}
                className={field}
              />
            </div>
            <div>
              <label htmlFor="stop-departure-input" className="block text-sm font-semibold text-slate-800">
                Departure
              </label>
              <input
                id="stop-departure-input"
                type="datetime-local"
                aria-invalid={Boolean(fieldErrors.departure)}
                aria-describedby={fieldErrors.departure ? 'stop-departure-error' : undefined}
                value={departure}
                onChange={event => setDeparture(event.target.value)}
                className={field}
              />
              {fieldErrors.departure && (
                <p id="stop-departure-error" className="mt-1 text-xs font-medium text-red-700">
                  {fieldErrors.departure}
                </p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="stop-duration-input" className="block text-sm font-semibold text-slate-800">
              Duration of stay
            </label>
            <input
              id="stop-duration-input"
              maxLength={MAX_TEXT_SHORT}
              value={duration}
              onChange={event => setDuration(event.target.value)}
              placeholder="2 nights"
              className={field}
            />
          </div>

          <div>
            <label htmlFor="stop-notes-input" className="block text-sm font-semibold text-slate-800">
              Notes
            </label>
            <textarea
              id="stop-notes-input"
              maxLength={MAX_TEXT_LONG}
              value={notes}
              onChange={event => setNotes(event.target.value)}
              rows={3}
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 outline-none focus:border-teal-700 focus-visible:ring-2 focus-visible:ring-teal-600/30"
            />
          </div>

          {!isFirst && (
            <div>
              <label htmlFor="stop-mode-select" className="block text-sm font-semibold text-slate-800">
                Travel Mode
              </label>
              <select
                id="stop-mode-select"
                value={mode ?? 'car'}
                onChange={event => setMode(event.target.value as TravelMode)}
                className={field}
              >
                {modes.map(item => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={saving}
          className="mt-5 h-12 w-full rounded-xl bg-teal-700 font-bold text-white transition hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 disabled:opacity-60"
        >
          {saving ? 'Saving…' : 'Save Stop'}
        </button>
      </form>
    </ModalDialog>
  )
}
