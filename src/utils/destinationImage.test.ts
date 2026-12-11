import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  cleanDestinationTitle,
  getFallbackImageUrl,
  isValidPhotoUrl,
  resolveDestinationImage,
} from './destinationImage'

describe('cleanDestinationTitle', () => {
  it('removes generic trip keywords and years and normalizes whitespace', () => {
    expect(cleanDestinationTitle('Rajasthan Trip 2026!')).toBe('rajasthan')
    expect(cleanDestinationTitle('Goa Road Trip Adventure 2025')).toBe('goa')
    expect(cleanDestinationTitle('  Manali   Getaway  ')).toBe('manali')
    expect(cleanDestinationTitle('')).toBe('')
  })
})

describe('isValidPhotoUrl and resolution fallback', () => {
  it('accepts valid http/https photo URLs and rejects SVGs, maps, flags, and unsafe schemes', () => {
    expect(isValidPhotoUrl('https://upload.wikimedia.org/wikipedia/commons/1280px-Amber_Fort.jpg')).toBe(true)
    expect(isValidPhotoUrl('https://upload.wikimedia.org/wikipedia/commons/india.svg')).toBe(false)
    expect(isValidPhotoUrl('https://upload.wikimedia.org/wikipedia/commons/rajasthan_map.png')).toBe(false)
    expect(isValidPhotoUrl('https://upload.wikimedia.org/wikipedia/commons/flag_of_india.png')).toBe(false)
    expect(isValidPhotoUrl('https://upload.wikimedia.org/wikipedia/commons/locator_dot.png')).toBe(false)
    expect(isValidPhotoUrl('https://upload.wikimedia.org/wikipedia/commons/state_emblem.png')).toBe(false)
    expect(isValidPhotoUrl('https://upload.wikimedia.org/wikipedia/commons/coat_of_arms.png')).toBe(false)
    expect(isValidPhotoUrl('javascript:alert(1)')).toBe(false)
    expect(isValidPhotoUrl('')).toBe(false)
    expect(isValidPhotoUrl(null)).toBe(false)
  })

  it('downgrades 1280px thumbnail URLs to 960px', () => {
    const hiRes = 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Hawa_Mahal.jpg/1280px-Hawa_Mahal.jpg'
    expect(getFallbackImageUrl(hiRes)).toBe(
      'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Hawa_Mahal.jpg/960px-Hawa_Mahal.jpg',
    )
    expect(getFallbackImageUrl('https://example.com/photo.jpg')).toBeNull()
  })
})

describe('resolveDestinationImage', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.restoreAllMocks()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('maps curated destinations to landmark queries and caches in localStorage', async () => {
    const photoUrl = 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Amber_Fort.jpg/1280px-Amber_Fort.jpg'
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        query: {
          pages: {
            '1': { thumbnail: { source: photoUrl } },
          },
        },
      }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const resolved = await resolveDestinationImage('Rajasthan Trip 2026', ['Delhi', 'Jaipur'])
    expect(resolved).toBe(photoUrl)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0][0]).toContain(encodeURIComponent('Amber Fort'))
    expect(localStorage.getItem('tripsplit_banner_v2_rajasthan')).toBe(photoUrl)

    // Subsequent lookup reads from localStorage cache without calling fetch
    const cached = await resolveDestinationImage('Rajasthan Trip', [])
    expect(cached).toBe(photoUrl)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('falls back to Wikipedia search and stop names when exact title fails or returns invalid URL', async () => {
    const fallbackUrl = 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/bc/Hawa_Mahal.jpg/1280px-Hawa_Mahal.jpg'
    const fetchMock = vi
      .fn()
      // Candidate 1 ("customname") exact title -> returns svg (rejected)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ query: { pages: { '1': { thumbnail: { source: 'https://example.com/map.svg' } } } } }),
      })
      // Candidate 1 search -> no pages
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ query: {} }),
      })
      // Candidate 2 (stop "Jaipur" -> mapped "Hawa Mahal") exact title -> returns valid photo
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ query: { pages: { '2': { thumbnail: { source: fallbackUrl } } } } }),
      })

    vi.stubGlobal('fetch', fetchMock)

    const result = await resolveDestinationImage('CustomName Trip', ['Jaipur'])
    expect(result).toBe(fallbackUrl)
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(fetchMock.mock.calls[2][0]).toContain(encodeURIComponent('Hawa Mahal'))
  })

  it('returns null when neither title nor stops have usable keywords or fetch fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network down')))
    expect(await resolveDestinationImage('Trip 2026', [])).toBeNull()
    expect(await resolveDestinationImage('Unknown Place', [])).toBeNull()
  })
})
