import { useEffect, useState, type FormEvent } from 'react'
import { MapPinned, Mail, Lock, User } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'

export default function AuthPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { user, loading } = useAuth()
  const [tab, setTab] = useState<'login' | 'signup'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!loading && user) {
      navigate(searchParams.get('redirect') || '/', { replace: true })
    }
  }, [loading, user, navigate, searchParams])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      if (tab === 'signup') {
        if (!displayName.trim()) throw new Error('Display name is required')
        const { error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { display_name: displayName.trim() } },
        })
        if (signUpError) throw signUpError
      } else {
        const { error: loginError } = await supabase.auth.signInWithPassword({ email, password })
        if (loginError) throw loginError
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Authentication failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="min-h-screen grid place-items-center bg-slate-50 px-4 py-10">
      <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-200/60 sm:p-8">
        <div className="mb-7 flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-2xl bg-teal-600 text-white"><MapPinned size={23} /></div>
          <div><h1 className="text-xl font-bold">TripSplit</h1><p className="text-sm text-slate-500">Plan trips. Split fairly.</p></div>
        </div>

        <div className="mb-6 grid grid-cols-2 rounded-xl bg-slate-100 p-1">
          {(['login', 'signup'] as const).map(item => (
            <button key={item} type="button" onClick={() => { setTab(item); setError('') }} className={`rounded-lg py-2.5 text-sm font-semibold capitalize transition ${tab === item ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}>{item === 'login' ? 'Log In' : 'Sign Up'}</button>
          ))}
        </div>

        {error && <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

        <form onSubmit={submit} className="space-y-4">
          {tab === 'signup' && <label className="block text-sm font-semibold text-slate-700">Display Name<div className="mt-1.5 flex items-center gap-2 rounded-xl border border-slate-300 px-3 focus-within:border-teal-600"><User size={18} className="text-slate-400" /><input className="h-11 w-full outline-none" value={displayName} onChange={event => setDisplayName(event.target.value)} placeholder="Aman Sharma" /></div></label>}
          <label className="block text-sm font-semibold text-slate-700">Email<div className="mt-1.5 flex items-center gap-2 rounded-xl border border-slate-300 px-3 focus-within:border-teal-600"><Mail size={18} className="text-slate-400" /><input type="email" required className="h-11 w-full outline-none" value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com" /></div></label>
          <label className="block text-sm font-semibold text-slate-700">Password<div className="mt-1.5 flex items-center gap-2 rounded-xl border border-slate-300 px-3 focus-within:border-teal-600"><Lock size={18} className="text-slate-400" /><input type="password" required minLength={6} className="h-11 w-full outline-none" value={password} onChange={event => setPassword(event.target.value)} placeholder="••••••••" /></div></label>
          <button disabled={submitting} className="h-12 w-full rounded-xl bg-teal-600 font-bold text-white hover:bg-teal-700 disabled:opacity-60">{submitting ? 'Please wait…' : tab === 'login' ? 'Log In' : 'Create Account'}</button>
        </form>
      </section>
    </main>
  )
}
