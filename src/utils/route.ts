import type { Stop } from '../types/database'

export function sortStops(stops: readonly Stop[]): Stop[] {
  return [...stops].sort((a, b) => a.position - b.position)
}

export function calculateInsertPosition(sortedStops: readonly Stop[], insertAfterIndex: number): number {
  if (sortedStops.length === 0) return 1000
  if (insertAfterIndex < 0) return sortedStops[0].position - 1000
  if (insertAfterIndex >= sortedStops.length - 1) {
    return sortedStops[sortedStops.length - 1].position + 1000
  }
  return (sortedStops[insertAfterIndex].position + sortedStops[insertAfterIndex + 1].position) / 2
}

export function calculateMovePosition(
  sortedStops: readonly Stop[],
  index: number,
  direction: 'up' | 'down',
): number | null {
  if (index < 0 || index >= sortedStops.length) return null
  if (direction === 'up') {
    if (index === 0) return null
    const targetIndex = index - 1
    if (targetIndex === 0) return sortedStops[0].position - 1000
    return (sortedStops[targetIndex - 1].position + sortedStops[targetIndex].position) / 2
  }
  if (index === sortedStops.length - 1) return null
  const targetIndex = index + 1
  if (targetIndex === sortedStops.length - 1) {
    return sortedStops[sortedStops.length - 1].position + 1000
  }
  return (sortedStops[targetIndex].position + sortedStops[targetIndex + 1].position) / 2
}

export function calculateStopDurationMinutes(
  arrival: string | null | undefined,
  departure: string | null | undefined,
): number | null {
  if (!arrival || !departure) return null
  const start = new Date(arrival).getTime()
  const end = new Date(departure).getTime()
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null
  return Math.round((end - start) / 60_000)
}

export function formatStopDuration(
  arrival: string | null | undefined,
  departure: string | null | undefined,
): string {
  const totalMinutes = calculateStopDurationMinutes(arrival, departure)
  if (totalMinutes === null) return ''
  const days = Math.floor(totalMinutes / (60 * 24))
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60)
  const minutes = totalMinutes % 60
  const parts: string[] = []
  if (days > 0) parts.push(`${days}d`)
  if (hours > 0) parts.push(`${hours}h`)
  if (minutes > 0 || parts.length === 0) parts.push(`${minutes}m`)
  return parts.join(' ')
}

export type LatLngPair = readonly [number, number, (number | undefined)?]

export function haversineDistanceKm(a: LatLngPair, b: LatLngPair): number {
  const toRad = (value: number) => (value * Math.PI) / 180
  const lat1 = toRad(a[0])
  const lat2 = toRad(b[0])
  const deltaLat = toRad(b[0] - a[0])
  const deltaLng = toRad(b[1] - a[1])
  const h = Math.sin(deltaLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLng / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
}
