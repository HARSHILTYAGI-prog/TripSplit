import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '../context/auth-context'
import { expectNoA11yViolations } from '../test/a11y'
import JoinTripPage from './JoinTripPage'

const rpcMock = vi.fn()

vi.mock('../lib/supabase', () => ({
  supabase: {
    rpc: (...args: unknown[]) => rpcMock(...args),
  },
}))

function renderJoin(code = 'RAJ123') {
  const user = { id: 'user-2', email: 'neha@example.com', user_metadata: { display_name: 'Neha' } }
  return render(
    <AuthContext.Provider value={{ user: user as never, session: null, loading: false }}>
      <MemoryRouter initialEntries={[`/join/${code}`]}>
        <Routes>
          <Route path="/join/:code" element={<JoinTripPage />} />
          <Route path="/trip/:id" element={<div>Joined Trip Workspace</div>} />
          <Route path="/" element={<div>Dashboard</div>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

describe('JoinTripPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('previews a valid trip invite, joins via RPC, and passes axe', async () => {
    const user = userEvent.setup()
    rpcMock
      .mockResolvedValueOnce({
        data: [
          {
            id: 'trip-1',
            name: 'Rajasthan Trip',
            origin: 'Delhi',
            destination: 'Udaipur',
            start_date: '2026-02-01',
            end_date: '2026-02-05',
          },
        ],
        error: null,
      })
      .mockResolvedValueOnce({ data: { trip_id: 'trip-1' }, error: null })

    const { container } = renderJoin('RAJ123')
    expect(await screen.findByRole('heading', { level: 1, name: 'Rajasthan Trip' })).toBeInTheDocument()
    await expectNoA11yViolations(container)

    await user.click(screen.getByRole('button', { name: 'Join This Trip' }))
    await waitFor(() => {
      expect(rpcMock).toHaveBeenCalledWith('join_trip_by_code', {
        p_code: 'RAJ123',
        p_display_name: 'Neha',
      })
      expect(screen.getByText('Joined Trip Workspace')).toBeInTheDocument()
    })
  })

  it('handles missing trip and invalid invite code gracefully', async () => {
    rpcMock.mockResolvedValueOnce({ data: [], error: null })
    const { container } = renderJoin('NONE99')
    expect(await screen.findByRole('heading', { level: 1, name: 'Trip not found' })).toBeInTheDocument()
    await expectNoA11yViolations(container)
  })
})
