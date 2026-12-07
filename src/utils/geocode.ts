export interface GeocodedCoordinate {
  lat: number
  lng: number
}

export async function geocodePlace(query: string): Promise<GeocodedCoordinate | null> {
  const trimmed = query.trim()
  if (!trimmed) return null

  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 4000)

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(trimmed)}`
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { 'Accept-Language': 'en', 'User-Agent': 'TripSplit-Demo/1.0' },
    })
    if (!response.ok) return null

    const results = await response.json() as Array<{ lat?: string; lon?: string }>
    const first = results[0]
    if (!first?.lat || !first?.lon) return null

    const lat = Number(first.lat)
    const lng = Number(first.lon)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
    return { lat, lng }
  } catch {
    return null
  } finally {
    window.clearTimeout(timeout)
  }
}
