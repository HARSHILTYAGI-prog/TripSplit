import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '../context/auth-context'
import { expectNoA11yViolations } from '../test/a11y'
import { createChannelMock, createQueryBuilder } from '../test/supabaseMock'
import TripWorkspacePage from './TripWorkspacePage'

const fromMock = vi.fn()
const channelMock = vi.fn()
const removeChannelMock = vi.fn()
const resolveImageMock = vi.fn()

vi.mock('../lib/supabase', () => ({
  supabase: {
    from: (...args: unknown[]) => fromMock(...args),
    channel: (...args: unknown[]) => channelMock(...args),
    removeChannel: (...args: unknown[]) => removeChannelMock(...args),
  },
}))

vi.mock('../utils/destinationImage', () => ({
  resolveDestinationImage: (...args: unknown[]) => resolveImageMock(...args),
  getFallbackImageUrl: (url: string) => (url.includes('1280px-') ? url.replace(/1280px-/g, '960px-') : null),
}))

const tripData = {
  id: 'trip-1',
  name: 'Rajasthan Trip',
  description: null,
  origin: 'Delhi',
  destination: 'Udaipur',
  start_date: '2026-02-01',
  end_date: '2026-02-05',
  base_currency: 'INR',
  status: 'active',
  invite_code: 'RAJ123',
  created_by: 'user-1',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
}

const membersData = [
  {
    id: 'm1',
    trip_id: 'trip-1',
    user_id: 'user-1',
    display_name: 'Aman',
    role: 'admin',
    joined_at: '2026-02-01T08:00:00Z',
    left_at: null,
  },
]

const stopsData = [
  {
    id: 's1',
    trip_id: 'trip-1',
    name: 'Delhi',
    position: 1000,
    arrival: null,
    departure: null,
    duration_text: null,
    notes: null,
    travel_mode_from_prev: null,
    lat: 28.6139,
    lng: 77.209,
    created_at: '2026-02-01T00:00:00Z',
    updated_at: '2026-02-01T00:00:00Z',
  },
  {
    id: 's2',
    trip_id: 'trip-1',
    name: 'Jaipur',
    position: 2000,
    arrival: null,
    departure: null,
    duration_text: null,
    notes: null,
    travel_mode_from_prev: 'train',
    lat: 26.9124,
    lng: 75.7873,
    created_at: '2026-02-01T00:00:00Z',
    updated_at: '2026-02-01T00:00:00Z',
  },
]

function setupMocks() {
  fromMock.mockImplementation((table: string) => {
    if (table === 'trips') return createQueryBuilder({ data: tripData, error: null })
    if (table === 'trip_members') return createQueryBuilder({ data: membersData, error: null })
    if (table === 'stops') return createQueryBuilder({ data: stopsData, error: null })
    if (table === 'expenses') return createQueryBuilder({ data: [], error: null })
    return createQueryBuilder({ data: [], error: null })
  })
  channelMock.mockImplementation(() => createChannelMock())
  resolveImageMock.mockResolvedValue(
    'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Amber_Fort.jpg/1280px-Amber_Fort.jpg',
  )
}

function renderWorkspace() {
  const user = { id: 'user-1', email: 'aman@example.com' }
  return render(
    <AuthContext.Provider value={{ user: user as never, session: null, loading: false }}>
      <MemoryRouter initialEntries={['/trip/trip-1']}>
        <Routes>
          <Route path="/trip/:tripId" element={<TripWorkspacePage />} />
          <Route path="/" element={<div>Dashboard</div>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

describe('TripWorkspacePage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    setupMocks()
  })

  it('renders header, Live Sync status, accessible tabs with keyboard navigation, and passes axe', async () => {
    const user = userEvent.setup()
    const writeTextMock = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    })

    const { container } = renderWorkspace()
    expect(await screen.findByRole('heading', { level: 1, name: 'Rajasthan Trip' })).toBeInTheDocument()
    expect(screen.getByText('Live Sync')).toBeInTheDocument()

    // Test invite link and invite code copy
    await user.click(screen.getByRole('button', { name: 'Copy invite link' }))
    expect(writeTextMock).toHaveBeenCalledWith(expect.stringContaining('/join/RAJ123'))
    await user.click(screen.getByRole('button', { name: 'Copy trip invite code' }))
    expect(writeTextMock).toHaveBeenCalledWith('RAJ123')

    // Test banner 1280px -> 960px fallback on error
    await waitFor(() => {
      const img = container.querySelector('img')
      expect(img).toHaveAttribute('src', expect.stringContaining('1280px-'))
    })
    const bannerImg = container.querySelector('img')!
    fireEvent.error(bannerImg)
    await waitFor(() => {
      expect(bannerImg).toHaveAttribute('src', expect.stringContaining('960px-'))
    })
    fireEvent.error(bannerImg)
    await waitFor(() => {
      expect(container.querySelector('img')).toBeNull()
    })

    // Accessible tablist navigation
    const routeTab = screen.getByRole('tab', { name: 'Route' })
    expect(routeTab).toHaveAttribute('aria-selected', 'true')
    routeTab.focus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'Expenses' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', 'tab-expenses')

    await user.click(screen.getByRole('tab', { name: 'Members' }))
    expect(screen.getByRole('tab', { name: 'Members' })).toHaveAttribute('aria-selected', 'true')

    await user.click(screen.getByRole('tab', { name: 'Settlement' }))
    expect(await screen.findByText('Minimized Settlement Plan', {}, { timeout: 4000 })).toBeInTheDocument()

    await expectNoA11yViolations(container)
  })
})
