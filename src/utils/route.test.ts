import { describe, expect, it } from 'vitest'
import type { Stop } from '../types/database'
import {
  calculateInsertPosition,
  calculateMovePosition,
  calculateStopDurationMinutes,
  formatStopDuration,
  haversineDistanceKm,
  sortStops,
} from './route'

const makeStop = (id: string, position: number, overrides: Partial<Stop> = {}): Stop => ({
  id,
  trip_id: 'trip-1',
  name: id,
  position,
  arrival: null,
  departure: null,
  duration_text: null,
  notes: null,
  travel_mode_from_prev: null,
  lat: null,
  lng: null,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
  ...overrides,
})

describe('route stop ordering and positioning', () => {
  it('sorts stops by ascending fractional position without mutating input', () => {
    const input = [makeStop('c', 3000), makeStop('a', 1000), makeStop('b', 1500)]
    const sorted = sortStops(input)
    expect(sorted.map(stop => stop.id)).toEqual(['a', 'b', 'c'])
    expect(input.map(stop => stop.id)).toEqual(['c', 'a', 'b'])
  })

  it('computes fractional insert positions for empty, start, middle, and end', () => {
    expect(calculateInsertPosition([], 0)).toBe(1000)
    const stops = [makeStop('a', 1000), makeStop('b', 2000), makeStop('c', 3000)]
    expect(calculateInsertPosition(stops, -1)).toBe(0)
    expect(calculateInsertPosition(stops, 0)).toBe(1500)
    expect(calculateInsertPosition(stops, 1)).toBe(2500)
    expect(calculateInsertPosition(stops, 2)).toBe(4000)
  })

  it('computes move positions up and down and respects route boundaries', () => {
    const stops = [makeStop('a', 1000), makeStop('b', 2000), makeStop('c', 3000), makeStop('d', 4000)]
    expect(calculateMovePosition(stops, 0, 'up')).toBeNull()
    expect(calculateMovePosition(stops, 3, 'down')).toBeNull()
    expect(calculateMovePosition(stops, -1, 'up')).toBeNull()
    expect(calculateMovePosition(stops, 1, 'up')).toBe(0)
    expect(calculateMovePosition(stops, 2, 'up')).toBe(1500)
    expect(calculateMovePosition(stops, 1, 'down')).toBe(3500)
    expect(calculateMovePosition(stops, 2, 'down')).toBe(5000)
  })
})

describe('stop duration and distance calculations', () => {
  it('calculates stop duration in minutes and formats days, hours, and minutes', () => {
    expect(calculateStopDurationMinutes(null, '2026-02-01T10:00:00.000Z')).toBeNull()
    expect(calculateStopDurationMinutes('2026-02-02T10:00:00.000Z', '2026-02-01T10:00:00.000Z')).toBeNull()
    expect(calculateStopDurationMinutes('bad', '2026-02-01T10:00:00.000Z')).toBeNull()

    expect(calculateStopDurationMinutes('2026-02-01T08:00:00.000Z', '2026-02-02T10:30:00.000Z')).toBe(1590)
    expect(formatStopDuration('2026-02-01T08:00:00.000Z', '2026-02-02T10:30:00.000Z')).toBe('1d 2h 30m')
    expect(formatStopDuration('2026-02-01T08:00:00.000Z', '2026-02-01T08:00:00.000Z')).toBe('0m')
    expect(formatStopDuration(null, null)).toBe('')
  })

  it('calculates haversine distance between coordinates accurately', () => {
    const delhi: [number, number] = [28.6139, 77.209]
    const jaipur: [number, number] = [26.9124, 75.7873]
    expect(haversineDistanceKm(delhi, delhi)).toBe(0)
    const km = haversineDistanceKm(delhi, jaipur)
    expect(km).toBeGreaterThan(220)
    expect(km).toBeLessThan(260)
  })
})
