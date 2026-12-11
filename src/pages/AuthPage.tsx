import { useEffect, useState, type FormEvent } from 'react'
import { MapPinned, Mail, Lock, User } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/auth-context'
import { getErrorMessage } from '../utils/format'
import { MAX_TEXT_SHORT, sanitizeText, validateAuthInput } from '../utils/validation'

export default function AuthPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { user, loading } = useAuth()
  const [tab, setTab] = useState<'login' | 'signup'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!loading && user) {
      navigate(searchParams.get('redirect') || '/', { replace: true })
    }
  }, [loading, user, navigate, searchParams])

  const switchTab = (nextTab: 'login' | 'signup') => {
    setTab(nextTab)
    setError('')
    setFieldErrors({})
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    const validation = validateAuthInput(tab, email, password, displayName)
    if (!validation.valid) {
      setFieldErrors(validation.fieldErrors)
      setError(validation.message ?? 'Check your form inputs.')
      return
    }
    setFieldErrors({})
    setSubmitting(true)
    try {
      const cleanEmail = sanitizeText(email, 254)
      if (tab === 'signup') {
        const cleanName = sanitizeText(displayName, MAX_TEXT_SHORT)
        const { error: signUpError } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: { data: { display_name: cleanName } },
        })
        if (signUpError) throw signUpError
      } else {
        const { error: loginError } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        })
        if (loginError) throw loginError
      }
    } catch (caught) {
      setError(getErrorMessage(caught, 'Authentication failed'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main
      id="main-content"
      className="relative grid min-h-screen place-items-center overflow-hidden bg-[linear-gradient(135deg,#effdf9_0%,#eff6ff_52%,#fff7ed_100%)] px-4 py-10"
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0">
        <div className="absolute -left-24 -top-24 h-80 w-80 rounded-full bg-teal-300/20 blur-3xl" />
        <div className="absolute -right-28 top-10 h-72 w-72 rounded-full bg-sky-300/20 blur-3xl" />
        <div className="absolute bottom-[-8rem] left-1/3 h-72 w-72 rounded-full bg-amber-300/15 blur-3xl" />
        <svg
          aria-hidden="true"
          className="absolute inset-0 h-full w-full text-slate-500/10"
          fill="none"
          viewBox="0 0 1200 800"
          preserveAspectRatio="xMidYMid slice"
        >
          <path d="M-80 620C150 430 290 700 510 520s320-230 610-120" stroke="currentColor" strokeWidth="2" strokeDasharray="10 14" />
          <path d="M80 120c90 60 160 48 220-20" stroke="currentColor" strokeWidth="2" strokeDasharray="8 12" />
          <g transform="translate(1050 170)">
            <path d="M0 0c38 0 68 30 68 68 0 52-68 112-68 112S-68 120-68 68C-68 30-38 0 0 0Z" fill="currentColor" />
            <circle cy="68" r="22" fill="#ffffff" fillOpacity="0.45" />
          </g>
        </svg>
      </div>

      <section
        aria-label="Authentication"
        className="relative z-10 w-full max-w-md rounded-2xl border border-slate-200/80 bg-white/95 p-6 shadow-xl shadow-slate-200/50 backdrop-blur-sm sm:p-8"
      >
        <div className="mb-7 flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-2xl bg-teal-700 text-white">
            <MapPinned size={23} aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">TripSplit</h1>
            <p className="text-sm text-slate-600">Plan trips. Split fairly.</p>
          </div>
        </div>

        <div role="tablist" aria-label="Authentication mode" className="mb-6 grid grid-cols-2 rounded-xl bg-slate-100 p-1">
          {(['login', 'signup'] as const).map(item => (
            <button
              key={item}
              type="button"
              role="tab"
              id={`auth-tab-${item}`}
              aria-selected={tab === item}
              aria-controls="auth-form-panel"
              onClick={() => switchTab(item)}
              className={`rounded-lg py-2.5 text-sm font-semibold capitalize transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                tab === item ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item === 'login' ? 'Log In' : 'Sign Up'}
            </button>
          ))}
        </div>

        {error && (
          <div
            id="auth-error-banner"
            role="alert"
            className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
          >
            {error}
          </div>
        )}

        <div id="auth-form-panel" role="tabpanel" aria-labelledby={`auth-tab-${tab}`}>
          <form onSubmit={submit} noValidate className="space-y-4">
          {tab === 'signup' && (
            <div>
              <label htmlFor="auth-display-name" className="block text-sm font-semibold text-slate-700">
                Display Name
              </label>
              <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-slate-300 px-3 focus-within:border-teal-700 focus-within:ring-2 focus-within:ring-teal-600/20">
                <User size={18} className="shrink-0 text-slate-500" aria-hidden="true" />
                <input
                  id="auth-display-name"
                  maxLength={MAX_TEXT_SHORT}
                  aria-invalid={Boolean(fieldErrors.displayName)}
                  aria-describedby={fieldErrors.displayName ? 'auth-display-name-error' : undefined}
                  className="h-11 w-full bg-transparent outline-none"
                  value={displayName}
                  onChange={event => setDisplayName(event.target.value)}
                  placeholder="Aman Sharma"
                />
              </div>
              {fieldErrors.displayName && (
                <p id="auth-display-name-error" className="mt-1 text-xs font-medium text-red-700">
                  {fieldErrors.displayName}
                </p>
              )}
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-sm font-semibold text-slate-700">
              Email
            </label>
            <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-slate-300 px-3 focus-within:border-teal-700 focus-within:ring-2 focus-within:ring-teal-600/20">
              <Mail size={18} className="shrink-0 text-slate-500" aria-hidden="true" />
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                required
                maxLength={254}
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={fieldErrors.email ? 'auth-email-error' : undefined}
                className="h-11 w-full bg-transparent outline-none"
                value={email}
                onChange={event => setEmail(event.target.value)}
                placeholder="you@example.com"
              />
            </div>
            {fieldErrors.email && (
              <p id="auth-email-error" className="mt-1 text-xs font-medium text-red-700">
                {fieldErrors.email}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-sm font-semibold text-slate-700">
              Password
            </label>
            <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-slate-300 px-3 focus-within:border-teal-700 focus-within:ring-2 focus-within:ring-teal-600/20">
              <Lock size={18} className="shrink-0 text-slate-500" aria-hidden="true" />
              <input
                id="auth-password"
                type="password"
                autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
                required
                minLength={6}
                aria-invalid={Boolean(fieldErrors.password)}
                aria-describedby={fieldErrors.password ? 'auth-password-error' : undefined}
                className="h-11 w-full bg-transparent outline-none"
                value={password}
                onChange={event => setPassword(event.target.value)}
                placeholder="••••••••"
              />
            </div>
            {fieldErrors.password && (
              <p id="auth-password-error" className="mt-1 text-xs font-medium text-red-700">
                {fieldErrors.password}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="h-12 w-full rounded-xl bg-teal-700 font-bold text-white transition hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 disabled:opacity-60"
          >
            {submitting ? 'Please wait…' : tab === 'login' ? 'Log In' : 'Create Account'}
          </button>
          </form>
        </div>

        <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-700">
          Demo Mode: Email verification is disabled for instant access. Sign up with any email address (e.g., alex@example.com) and a 6+ character password—no inbox confirmation required.
        </div>
      </section>
    </main>
  )
}
