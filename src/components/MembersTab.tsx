import { useState, type FormEvent } from 'react'
import { CalendarClock, Plus, RotateCcw, LogOut, Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { TripMember } from '../types/database'
import { toLocalDateTimeInput } from '../utils/format'
import { MAX_TEXT_SHORT, sanitizeText } from '../utils/validation'
import ActionTooltip from './ActionTooltip'

interface Props {
  tripId: string
  tripStatus: 'active' | 'closed'
  members: TripMember[]
  isAdmin: boolean
  onChanged: () => void
}

export default function MembersTab({ tripId, tripStatus, members, isAdmin, onChanged }: Props) {
  const [guestName, setGuestName] = useState('')
  const [guestJoinAt, setGuestJoinAt] = useState(() => toLocalDateTimeInput())
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState('')
  const [editingJoin, setEditingJoin] = useState<string | null>(null)
  const [joinedAt, setJoinedAt] = useState('')
  const [markingLeft, setMarkingLeft] = useState<string | null>(null)
  const [leftAt, setLeftAt] = useState<Record<string, string>>({})
  const managementEnabled = isAdmin && tripStatus !== 'closed'
  const activeAdmins = members.filter(member => member.role === 'admin' && member.left_at == null).length

  const submitGuest = async (event: FormEvent) => {
    event.preventDefault()
    const cleanGuestName = sanitizeText(guestName, MAX_TEXT_SHORT)
    if (!cleanGuestName) {
      setError('Guest name is required.')
      return
    }
    setAdding(true)
    setError('')
    const { error: insertError } = await supabase.from('trip_members').insert({
      trip_id: tripId,
      user_id: null,
      display_name: cleanGuestName,
      role: 'member',
      joined_at: new Date(guestJoinAt).toISOString(),
    })
    if (insertError) setError(insertError.message)
    else {
      setGuestName('')
      setGuestJoinAt(toLocalDateTimeInput())
      onChanged()
    }
    setAdding(false)
  }

  const updateMember = async (id: string, values: Partial<TripMember>) => {
    setError('')
    const { error: updateError } = await supabase.from('trip_members').update(values).eq('id', id)
    if (updateError) setError(updateError.message)
    else {
      setEditingJoin(null)
      setMarkingLeft(null)
      onChanged()
    }
  }

  const confirmMarkLeft = async (member: TripMember) => {
    const value = leftAt[member.id] || toLocalDateTimeInput()
    await updateMember(member.id, { left_at: new Date(value).toISOString() })
  }

  const saveJoinDate = async (member: TripMember) => {
    if (!joinedAt) return
    await updateMember(member.id, { joined_at: new Date(joinedAt).toISOString() })
  }

  const removeMember = async (member: TripMember) => {
    setError('')
    const [expenseResult, splitResult] = await Promise.all([
      supabase.from('expenses').select('id').eq('paid_by_member_id', member.id).limit(1),
      supabase.from('expense_splits').select('id').eq('member_id', member.id).limit(1),
    ])
    if (expenseResult.error) {
      setError(expenseResult.error.message)
      return
    }
    if (splitResult.error) {
      setError(splitResult.error.message)
      return
    }
    if ((expenseResult.data?.length ?? 0) > 0 || (splitResult.data?.length ?? 0) > 0) {
      setError(
        "This member has recorded expenses. Use 'Mark Left' instead to exclude them from future expenses while preserving settlement history.",
      )
      return
    }
    if (!window.confirm(`Remove ${member.display_name} from this trip?`)) return
    const { error: deleteError } = await supabase.from('trip_members').delete().eq('id', member.id)
    if (deleteError) setError(deleteError.message)
    else onChanged()
  }

  return (
    <section aria-label="Trip members" className="space-y-4">
      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
          {error}
        </div>
      )}

      {managementEnabled && (
        <form onSubmit={submitGuest} noValidate className="rounded-2xl border border-slate-200 bg-white p-4">
          <label htmlFor="guest-member-name" className="block text-sm font-semibold text-slate-800">
            + Add Guest Member
          </label>
          <div className="mt-2 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
            <input
              id="guest-member-name"
              required
              maxLength={MAX_TEXT_SHORT}
              value={guestName}
              onChange={event => setGuestName(event.target.value)}
              placeholder="Guest name"
              className="h-11 min-w-0 rounded-xl border border-slate-300 px-3 outline-none focus:border-teal-700 focus-visible:ring-2 focus-visible:ring-teal-600/30"
            />
            <input
              id="guest-join-date"
              aria-label="Guest join date"
              type="datetime-local"
              value={guestJoinAt}
              onChange={event => setGuestJoinAt(event.target.value)}
              className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 sm:w-auto"
            />
            <button
              type="submit"
              disabled={adding}
              className="flex h-11 items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 font-bold text-white transition hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 disabled:opacity-60 sm:col-start-2"
            >
              <Plus size={17} aria-hidden="true" />
              {adding ? 'Adding…' : 'Add'}
            </button>
          </div>
        </form>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white">
        {members.map(member => {
          const active = member.left_at == null
          const isEditingJoin = editingJoin === member.id
          const isMarkingLeft = markingLeft === member.id
          const soleRemainingAdmin = member.role === 'admin' && activeAdmins <= 1
          const editJoinId = `edit-join-${member.id}`
          const exitDateId = `exit-date-${member.id}`

          return (
            <article key={member.id} className="border-b border-slate-100 p-4 last:border-b-0">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="break-words font-bold text-slate-900">{member.display_name}</h2>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        member.role === 'admin' ? 'bg-violet-100 text-violet-800' : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {member.role === 'admin' ? 'Admin' : 'Member'}
                    </span>
                  </div>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600">
                    <CalendarClock size={13} aria-hidden="true" /> Joined {new Date(member.joined_at).toLocaleString()}
                  </p>
                  {!active && (
                    <p className="mt-1 text-xs font-semibold text-amber-800">
                      Left {new Date(member.left_at!).toLocaleString()}
                    </p>
                  )}
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                    active ? 'bg-emerald-50 text-emerald-800' : 'border border-red-200 bg-red-50 text-red-800'
                  }`}
                >
                  {active ? 'Active' : 'Left'}
                </span>
              </div>

              {managementEnabled && (
                <div className="mt-4 border-t border-slate-100 pt-3">
                  {isEditingJoin ? (
                    <div className="space-y-2">
                      <label htmlFor={editJoinId} className="block text-xs font-bold text-slate-700">
                        Edit joined timestamp
                      </label>
                      <input
                        id={editJoinId}
                        type="datetime-local"
                        value={joinedAt}
                        onChange={event => setJoinedAt(event.target.value)}
                        className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void saveJoinDate(member)}
                          className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingJoin(null)}
                          className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : isMarkingLeft ? (
                    <div className="space-y-2">
                      <label htmlFor={exitDateId} className="block text-xs font-bold text-slate-700">
                        Exit date and time
                      </label>
                      <input
                        id={exitDateId}
                        type="datetime-local"
                        value={leftAt[member.id] || toLocalDateTimeInput()}
                        onChange={event => setLeftAt(values => ({ ...values, [member.id]: event.target.value }))}
                        className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void confirmMarkLeft(member)}
                          className="rounded-lg bg-red-700 px-3 py-2 text-xs font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setMarkingLeft(null)}
                          className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        aria-label={`Edit join date for ${member.display_name}`}
                        onClick={() => {
                          setEditingJoin(member.id)
                          setJoinedAt(toLocalDateTimeInput(member.joined_at))
                        }}
                        className="flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                      >
                        <CalendarClock size={14} aria-hidden="true" /> Edit Join Date
                      </button>
                      {active ? (
                        (member.role !== 'admin' || !soleRemainingAdmin) && (
                          <ActionTooltip
                            key="mark-left"
                            text="Excludes this member from future expenses while keeping their past splits and settlement history."
                          >
                            <button
                              type="button"
                              aria-label={`Mark ${member.display_name} left`}
                              onClick={() => setMarkingLeft(member.id)}
                              className="flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                            >
                              <LogOut size={14} aria-hidden="true" /> Mark Left
                            </button>
                          </ActionTooltip>
                        )
                      ) : (
                        <button
                          type="button"
                          aria-label={`Reactivate ${member.display_name}`}
                          onClick={() => void updateMember(member.id, { left_at: null })}
                          className="flex items-center gap-1.5 rounded-lg border border-amber-400 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                        >
                          <RotateCcw size={14} aria-hidden="true" /> Reactivate
                        </button>
                      )}
                      {member.role !== 'admin' && (
                        <ActionTooltip
                          key="remove-member"
                          text="Permanently deletes this member only if they have no recorded expenses yet."
                        >
                          <button
                            type="button"
                            aria-label={`Remove ${member.display_name}`}
                            onClick={() => void removeMember(member)}
                            className="flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                          >
                            <Trash2 size={14} aria-hidden="true" /> Remove
                          </button>
                        </ActionTooltip>
                      )}
                    </div>
                  )}
                </div>
              )}
            </article>
          )
        })}
      </div>
    </section>
  )
}
