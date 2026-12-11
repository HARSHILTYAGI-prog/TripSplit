import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '../context/auth-context'
import { expectNoA11yViolations } from '../test/a11y'
import AuthPage from './AuthPage'

const signInMock = vi.fn()
const signUpMock = vi.fn()

vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      signInWithPassword: (...args: unknown[]) => signInMock(...args),
      signUp: (...args: unknown[]) => signUpMock(...args),
    },
  },
}))

function renderAuth(user: { id: string; email: string } | null = null, initialPath = '/auth') {
  return render(
    <AuthContext.Provider value={{ user: user as never, session: null, loading: false }}>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/" element={<div>Dashboard Redirect</div>} />
          <Route path="/trip/:id" element={<div>Trip Redirect</div>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

describe('AuthPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('validates login inputs, shows demo mode notice, and handles Supabase auth errors', async () => {
    const user = userEvent.setup()
    const { container } = renderAuth()

    expect(screen.getByRole('heading', { level: 1, name: 'TripSplit' })).toBeInTheDocument()
    expect(screen.getByText(/Demo Mode:/i)).toBeInTheDocument()

    // Invalid submission shows accessible error banner and invalid field states
    await user.click(screen.getByRole('button', { name: 'Log In' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid email address.')
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true')

    // Valid login form calls signInWithPassword and displays returned error
    signInMock.mockResolvedValueOnce({ error: new Error('Invalid login credentials') })
    await user.type(screen.getByLabelText('Email'), 'alex@example.com')
    await user.type(screen.getByLabelText('Password'), 'secret123')
    await user.click(screen.getByRole('button', { name: 'Log In' }))

    await waitFor(() => {
      expect(signInMock).toHaveBeenCalledWith({ email: 'alex@example.com', password: 'secret123' })
    })
    expect(screen.getByRole('alert')).toHaveTextContent('Invalid login credentials')

    await expectNoA11yViolations(container)
  })

  it('supports signup tab validation and registration with display name', async () => {
    const user = userEvent.setup()
    const { container } = renderAuth()

    await user.click(screen.getByRole('tab', { name: 'Sign Up' }))
    expect(screen.getByRole('tab', { name: 'Sign Up' })).toHaveAttribute('aria-selected', 'true')

    await user.type(screen.getByLabelText('Email'), 'riya@example.com')
    await user.type(screen.getByLabelText('Password'), 'pass123')
    await user.click(screen.getByRole('button', { name: 'Create Account' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Display name is required.')

    signUpMock.mockResolvedValueOnce({ error: null })
    await user.type(screen.getByLabelText('Display Name'), ' Riya Sharma ')
    await user.click(screen.getByRole('button', { name: 'Create Account' }))

    await waitFor(() => {
      expect(signUpMock).toHaveBeenCalledWith({
        email: 'riya@example.com',
        password: 'pass123',
        options: { data: { display_name: 'Riya Sharma' } },
      })
    })

    await expectNoA11yViolations(container)
  })

  it('redirects already authenticated users to the redirect query or dashboard', () => {
    renderAuth({ id: 'user-1', email: 'alex@example.com' }, '/auth?redirect=%2Ftrip%2F123')
    expect(screen.getByText('Trip Redirect')).toBeInTheDocument()
  })
})
