import { render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from './context/AuthContext'
import { useAuth } from './context/auth-context'
import App from './App'
import { createQueryBuilder } from './test/supabaseMock'

const getSessionMock = vi.fn()
const onAuthStateChangeMock = vi.fn()
const fromMock = vi.fn()

vi.mock('./lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: (...args: unknown[]) => getSessionMock(...args),
      onAuthStateChange: (...args: unknown[]) => onAuthStateChangeMock(...args),
      signInWithPassword: vi.fn(),
      signUp: vi.fn(),
      signOut: vi.fn(),
    },
    from: (...args: unknown[]) => fromMock(...args),
  },
}))

function AuthConsumer() {
  const { user, loading } = useAuth()
  if (loading) return <div>Loading Auth</div>
  return <div>User: {user?.email ?? 'none'}</div>
}

describe('AuthProvider and App routing', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    onAuthStateChangeMock.mockReturnValue({
      data: { subscription: { unsubscribe: vi.fn() } },
    })
  })

  it('provides auth state from getSession and updates on auth state change', async () => {
    let authCallback: ((event: string, session: unknown) => void) | undefined
    onAuthStateChangeMock.mockImplementation((cb: (event: string, session: unknown) => void) => {
      authCallback = cb
      return { data: { subscription: { unsubscribe: vi.fn() } } }
    })
    getSessionMock.mockResolvedValueOnce({ data: { session: null } })

    render(
      <AuthProvider>
        <AuthConsumer />
      </AuthProvider>,
    )

    expect(await screen.findByText('User: none')).toBeInTheDocument()

    authCallback?.('SIGNED_IN', { user: { id: 'u1', email: 'aman@example.com' } })
    expect(await screen.findByText('User: aman@example.com')).toBeInTheDocument()
  })

  it('redirects unauthenticated users to /auth via ProtectedRoute and renders skip link', async () => {
    getSessionMock.mockResolvedValue({ data: { session: null } })
    window.history.pushState({}, '', '/')

    render(<App />)

    expect(screen.getByRole('link', { name: 'Skip to main content' })).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'TripSplit' })).toBeInTheDocument()
    })
  })

  it('renders Dashboard when authenticated', async () => {
    getSessionMock.mockResolvedValue({
      data: { session: { user: { id: 'u1', email: 'aman@example.com', user_metadata: {} } } },
    })
    fromMock.mockImplementation(() => createQueryBuilder({ data: [], error: null }))
    window.history.pushState({}, '', '/')

    render(<App />)

    expect(await screen.findByRole('heading', { level: 1, name: 'Your Trips' })).toBeInTheDocument()
  })
})
