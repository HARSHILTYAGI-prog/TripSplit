import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { expectNoA11yViolations } from '../test/a11y'
import { createQueryBuilder } from '../test/supabaseMock'
import type { Stop } from '../types/database'
import RouteTab from './RouteTab'

const fromMock = vi.fn()
const geocodeMock = vi.fn()

vi.mock('../lib/supabase', () => ({
  supabase: {
    from: (...args: unknown[]) => fromMock(...args),
  },
}))

vi.mock('../utils/geocode', () => ({
  geocodePlace: (...args: unknown[]) => geocodeMock(...args),
}))

vi.mock('./RouteMap', () => ({
  default: ({ stops }: { stops: Stop[] }) => (
    <div data-testid="route-map-mock">Map with {stops.length} stops</div>
  ),
}))

const sampleStops: Stop[] = [
  {
    id: 's1',
    trip_id: 'trip-1',
    name: 'Delhi',
    position: 1000,
    arrival: null,
    departure: null,
    duration_text: '2 hours',
    notes: 'Meet at station',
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
    duration_text: '1 night',
    notes: null,
    travel_mode_from_prev: 'train',
    lat: 26.9124,
    lng: 75.7873,
    created_at: '2026-02-01T00:00:00Z',
    updated_at: '2026-02-01T00:00:00Z',
  },
  {
    id: 's3',
    trip_id: 'trip-1',
    name: 'Udaipur',
    position: 3000,
    arrival: null,
    departure: null,
    duration_text: '2 nights',
    notes: null,
    travel_mode_from_prev: 'bus',
    lat: 24.5854,
    lng: 73.7125,
    created_at: '2026-02-01T00:00:00Z',
    updated_at: '2026-02-01T00:00:00Z',
  },
]

describe('RouteTab', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    geocodeMock.mockResolvedValue({ lat: 26.45, lng: 74.64 })
  })

  it('inserts a stop, opens edit dialog, validates stop form, and toggles List/Map views', async () => {
    const user = userEvent.setup()
    const insertedStop: Stop = {
      ...sampleStops[1],
      id: 's-new',
      name: 'New Stop',
      position: 1500,
      lat: null,
      lng: null,
    }
    const insertBuilder = createQueryBuilder({ data: insertedStop, error: null })
    const updateBuilder = createQueryBuilder({ data: null, error: null })
    fromMock.mockImplementation(() => ({
      ...createQueryBuilder({ data: null, error: null }),
      insert: vi.fn(() => insertBuilder),
      update: vi.fn(() => updateBuilder),
    }))

    const onChanged = vi.fn()
    const { container } = render(<RouteTab tripId="trip-1" stops={sampleStops} onChanged={onChanged} />)

    await expectNoA11yViolations(container)

    // Insert stop between Delhi and Jaipur
    await user.click(screen.getByRole('button', { name: 'Insert stop after Delhi' }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    await expectNoA11yViolations(container)

    // Edit stop name and save
    const nameInput = screen.getByLabelText('Stop Name')
    await user.clear(nameInput)
    await user.click(screen.getByRole('button', { name: 'Save Stop' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Stop name is required.')

    await user.type(nameInput, 'Ajmer')
    await user.click(screen.getByRole('button', { name: 'Save Stop' }))

    await waitFor(() => {
      expect(geocodeMock).toHaveBeenCalledWith('Ajmer')
      expect(onChanged).toHaveBeenCalled()
    })

    // Toggle to Map view and back
    await user.click(screen.getByRole('button', { name: 'Map' }))
    expect(await screen.findByTestId('route-map-mock')).toHaveTextContent('Map with 3 stops')

    await user.click(screen.getByRole('button', { name: 'List' }))
    expect(screen.getByText('Delhi')).toBeInTheDocument()
  })

  it('reorders stops up/down and enforces minimum two-stop delete guard', async () => {
    const user = userEvent.setup()
    const updateFn = vi.fn(() => createQueryBuilder({ data: null, error: null }))
    const deleteFn = vi.fn(() => createQueryBuilder({ data: null, error: null }))
    fromMock.mockImplementation(() => ({
      ...createQueryBuilder({ data: null, error: null }),
      update: updateFn,
      delete: deleteFn,
    }))
    vi.spyOn(window, 'confirm').mockReturnValue(true)

    const onChanged = vi.fn()
    render(<RouteTab tripId="trip-1" stops={sampleStops} onChanged={onChanged} />)

    expect(screen.getByRole('button', { name: 'Move Delhi up' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Move Udaipur down' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Move Jaipur up' }))
    await waitFor(() => {
      expect(updateFn).toHaveBeenCalledWith({ position: 0 })
      expect(onChanged).toHaveBeenCalled()
    })

    await user.click(screen.getByRole('button', { name: 'Delete Jaipur' }))
    await waitFor(() => {
      expect(deleteFn).toHaveBeenCalled()
    })

    // With only 2 stops, delete buttons are disabled
    render(<RouteTab tripId="trip-1" stops={sampleStops.slice(0, 2)} onChanged={onChanged} />)
    const deleteButtons = screen.getAllByRole('button', { name: /^Delete / })
    expect(deleteButtons.slice(-2).every(btn => (btn as HTMLButtonElement).disabled)).toBe(true)
  })

  it('changes travel mode between stops and respects readOnly closed trip mode', async () => {
    const user = userEvent.setup()
    const updateFn = vi.fn(() => createQueryBuilder({ data: null, error: null }))
    fromMock.mockImplementation(() => ({
      ...createQueryBuilder({ data: null, error: null }),
      update: updateFn,
    }))

    const onChanged = vi.fn()
    render(<RouteTab tripId="trip-1" stops={sampleStops} onChanged={onChanged} />)

    await user.click(screen.getByRole('button', { name: 'Change travel mode to Jaipur' }))
    await user.click(screen.getByRole('button', { name: 'Flight' }))

    await waitFor(() => {
      expect(updateFn).toHaveBeenCalledWith({ travel_mode_from_prev: 'flight' })
      expect(onChanged).toHaveBeenCalled()
    })

    // Read-only view shows banner and hides edit/insert/delete controls
    render(<RouteTab tripId="trip-1" stops={sampleStops} readOnly onChanged={onChanged} />)
    expect(screen.getByText('This trip is closed. The route is read-only.')).toBeInTheDocument()
  })
})
