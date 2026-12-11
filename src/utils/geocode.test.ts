import { afterEach, describe, expect, it, vi } from 'vitest'
import { geocodePlace } from './geocode'

describe('geocodePlace', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('returns null for blank queries without fetching', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    expect(await geocodePlace('   ')).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('returns parsed lat/lng coordinates for valid Nominatim response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [{ lat: '26.9124', lon: '75.7873' }],
      }),
    )
    expect(await geocodePlace('Jaipur')).toEqual({ lat: 26.9124, lng: 75.7873 })
  })

  it('returns null on non-ok response, empty results, invalid numbers, or network errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }))
    expect(await geocodePlace('Jaipur')).toBeNull()

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => [] }))
    expect(await geocodePlace('Jaipur')).toBeNull()

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => [{ lat: 'NaN', lon: '75' }] }))
    expect(await geocodePlace('Jaipur')).toBeNull()

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('AbortError')))
    expect(await geocodePlace('Jaipur')).toBeNull()
  })
})
