import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '../context/auth-context'
import { expectNoA11yViolations } from '../test/a11y'
import { createQueryBuilder } from '../test/supabaseMock'
import type { Trip } from '../types/database'
import DashboardPage from './DashboardPage'

const fromMock = vi.fn()
const signOutMock = vi.fn()
const seedDemoMock = vi.fn()

vi.mock('../lib/supabase', () => ({
  supabase: {
    from: (...args: unknown[]) => fromMock(...args),
    auth: {
      signOut: (...args: unknown[]) => signOutMock(...args),
    },
  },
}))

vi.mock('../utils/seedDemoTrip', () => ({
  seedRajasthanDemoTrip: (...args: unknown[]) => seedDemoMock(...args),
}))

const sampleTrips: Array<{ role: 'admin' | 'member'; trips: Trip }> = [
  {
    role: 'admin',
    trips: {
      id: 'trip-1',
      name: 'Rajasthan Adventure',
      description: null,
      origin: 'Delhi',
      destination: 'Udaipur',
      start_date: '2026-02-01',
      end_date: '2026-02-10',
      base_currency: 'INR',
      status: 'active',
      invite_code: 'RAJ123',
      created_by: 'user-1',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
  },
  {
    role: 'member',
    trips: {
      id: 'trip-2',
      name: 'Goa Weekend',
      description: null,
      origin: 'Mumbai',
      destination: 'Goa',
      start_date: '2099-05-01',
      end_date: '2099-05-04',
      base_currency: 'USD',
      status: 'active',
      invite_code: 'GOA999',
      created_by: 'other-user',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
  },
]

function renderDashboard() {
  const user = {
    id: 'user-1',
    email: 'aman@example.com',
    user_metadata: { display_name: 'Aman' },
  }
  return render(
    <AuthContext.Provider value={{ user: user as never, session: null, loading: false }}>
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/auth" element={<div>Auth View</div>} />
          <Route path="/join/:code" element={<div>Join View</div>} />
          <Route path="/trip/:id" element={<div>Trip View</div>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

describe('DashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders trips, shows delete only for admin trips, and passes axe accessibility', async () => {
    fromMock.mockImplementation(() => createQueryBuilder({ data: sampleTrips, error: null }))
    const { container } = renderDashboard()

    expect(await screen.findByText('Rajasthan Adventure')).toBeInTheDocument()
    expect(screen.getByText('Goa Weekend')).toBeInTheDocument()

    // Delete button appears only for admin trip ("Rajasthan Adventure"), not member trip ("Goa Weekend")
    expect(screen.getByRole('button', { name: 'Delete Rajasthan Adventure' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete Goa Weekend' })).not.toBeInTheDocument()

    await expectNoA11yViolations(container)
  })

  it('renders empty state and seeds demo trip on click', async () => {
    const user = userEvent.setup()
    fromMock.mockImplementation(() => createQueryBuilder({ data: [], error: null }))
    seedDemoMock.mockResolvedValueOnce('demo-trip-99')

    const { container } = renderDashboard()
    expect(await screen.findByText('No trips yet')).toBeInTheDocument()
    await expectNoA11yViolations(container)

    const demoButtons = screen.getAllByRole('button', { name: /Load Pre-Filled Demo Trip/i })
    await user.click(demoButtons[0])
    await waitFor(() => {
      expect(seedDemoMock).toHaveBeenCalledWith('user-1', 'Aman')
      expect(screen.getByText('Trip View')).toBeInTheDocument()
    })
  })

  it('validates join invite code and navigates on valid code', async () => {
    const user = userEvent.setup()
    fromMock.mockImplementation(() => createQueryBuilder({ data: [], error: null }))
    renderDashboard()
    await screen.findByText('No trips yet')

    await user.click(screen.getByRole('button', { name: 'Join with Code' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a trip invite code.')

    await user.type(screen.getByLabelText('Enter 6-character trip code'), 'ab')
    await user.click(screen.getByRole('button', { name: 'Join with Code' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Invite code must be 4–12 letters or numbers.')

    await user.clear(screen.getByLabelText('Enter 6-character trip code'))
    await user.type(screen.getByLabelText('Enter 6-character trip code'), 'raj123')
    await user.click(screen.getByRole('button', { name: 'Join with Code' }))
    expect(screen.getByText('Join View')).toBeInTheDocument()
  })

  it('validates and submits Create Trip modal with Escape-to-close and accessible dialog', async () => {
    const user = userEvent.setup()
    const tripInsertBuilder = createQueryBuilder({ data: { id: 'new-trip-1' }, error: null })
    const memberInsertBuilder = createQueryBuilder({ data: null, error: null })
    const stopsInsertBuilder = createQueryBuilder({ data: null, error: null })

    fromMock.mockImplementation((table: string) => {
      if (table === 'trip_members') {
        return {
          ...createQueryBuilder({ data: [], error: null }),
          insert: vi.fn(() => memberInsertBuilder),
        }
      }
      if (table === 'trips') {
        return {
          ...createQueryBuilder({ data: null, error: null }),
          insert: vi.fn(() => tripInsertBuilder),
        }
      }
      return stopsInsertBuilder
    })

    const { container } = renderDashboard()
    await screen.findByText('No trips yet')

    await user.click(screen.getByRole('button', { name: 'Create Trip' }))
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    await expectNoA11yViolations(container)

    // Invalid date range shows inline error
    await user.type(screen.getByLabelText('Trip Name'), 'Manali Escape')
    await user.type(screen.getByLabelText('Origin'), 'Delhi')
    await user.type(screen.getByLabelText('Destination'), 'Manali')
    await user.type(screen.getByLabelText('Start Date'), '2026-05-10')
    await user.type(screen.getByLabelText('End Date'), '2026-05-05')
    await user.click(within(dialog).getByRole('button', { name: 'Create Trip' }))

    expect(screen.getByRole('alert')).toHaveTextContent('End date must be on or after start date.')

    // Fix end date and submit
    await user.clear(screen.getByLabelText('End Date'))
    await user.type(screen.getByLabelText('End Date'), '2026-05-15')
    await user.click(within(dialog).getByRole('button', { name: 'Create Trip' }))

    await waitFor(() => {
      expect(screen.getByText('Trip View')).toBeInTheDocument()
    })
  })

  it('allows admin to confirm and delete a trip via modal and closes on Escape', async () => {
    const user = userEvent.setup()
    const deleteBuilder = createQueryBuilder({ data: null, error: null })
    fromMock.mockImplementation((table: string) => {
      if (table === 'trips') return deleteBuilder
      return createQueryBuilder({ data: sampleTrips, error: null })
    })

    renderDashboard()
    await screen.findByText('Rajasthan Adventure')

    await user.click(screen.getByRole('button', { name: 'Delete Rajasthan Adventure' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    // Pressing Escape closes modal
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    // Reopen and confirm delete
    await user.click(screen.getByRole('button', { name: 'Delete Rajasthan Adventure' }))
    await user.click(screen.getByRole('button', { name: 'Delete Trip' }))

    await waitFor(() => {
      expect(screen.queryByText('Rajasthan Adventure')).not.toBeInTheDocument()
    })
  })
})
