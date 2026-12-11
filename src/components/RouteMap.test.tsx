import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { expectNoA11yViolations } from '../test/a11y'
import type { Stop } from '../types/database'
import RouteMap from './RouteMap'

vi.mock('react-leaflet', () => ({
  MapContainer: ({ children, ...props }: { children: ReactNode; 'aria-label'?: string }) => (
    <div data-testid="leaflet-map" aria-label={props['aria-label']}>
      {children}
    </div>
  ),
  TileLayer: () => null,
  Polyline: () => null,
  Marker: ({ title }: { title?: string }) => <div data-testid="map-marker">{title}</div>,
  useMap: () => ({ setView: vi.fn(), fitBounds: vi.fn() }),
  useMapEvents: () => null,
}))

const makeStop = (id: string, name: string, position: number, lat: number | null, lng: number | null): Stop => ({
  id,
  trip_id: 'trip-1',
  name,
  position,
  arrival: null,
  departure: null,
  duration_text: null,
  notes: null,
  travel_mode_from_prev: null,
  lat,
  lng,
  created_at: '2026-02-01T00:00:00Z',
  updated_at: '2026-02-01T00:00:00Z',
})

describe('RouteMap', () => {
  it('renders empty state when stops lack coordinates', () => {
    render(<RouteMap stops={[makeStop('s1', 'Delhi', 1000, null, null)]} />)
    expect(screen.getByText('No stop coordinates yet')).toBeInTheDocument()
  })

  it('disables playback for a single coordinate stop and enables Play/Stop for 2+ stops', async () => {
    const user = userEvent.setup()
    const { rerender, container } = render(<RouteMap stops={[makeStop('s1', 'Delhi', 1000, 28.6139, 77.209)]} />)
    expect(screen.getByRole('button', { name: 'Play route animation' })).toBeDisabled()
    expect(screen.getByRole('status')).toHaveTextContent('Add at least two stops')

    rerender(
      <RouteMap
        stops={[
          makeStop('s1', 'Delhi', 1000, 28.6139, 77.209),
          makeStop('s2', 'Jaipur', 2000, 26.9124, 75.7873),
        ]}
      />,
    )

    const playBtn = screen.getByRole('button', { name: 'Play route animation' })
    expect(playBtn).toBeEnabled()
    expect(screen.getByRole('status')).toHaveTextContent('Route ready')
    await expectNoA11yViolations(container)

    await user.click(playBtn)
    expect(screen.getByRole('button', { name: 'Stop route animation' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Stop route animation' }))
    expect(screen.getByRole('button', { name: 'Play route animation' })).toBeInTheDocument()
  })
})
