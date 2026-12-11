import { isSafeHttpUrl } from './validation'

const CACHE_PREFIX = 'tripsplit_banner_v2_'

const DESTINATION_MAP: Record<string, string> = {
  rajasthan: 'Amber Fort',
  jaipur: 'Hawa Mahal',
  udaipur: 'City Palace, Udaipur',
  goa: 'Palolem Beach',
  kerala: 'Kerala backwaters',
  himachal: 'Solang Valley',
  manali: 'Manali, Himachal Pradesh',
  ladakh: 'Pangong Tso',
  kashmir: 'Dal Lake',
  uttarakhand: 'Rishikesh',
  sikkim: 'Tsomgo Lake',
  meghalaya: 'Nohkalikai Falls',
  delhi: 'India Gate',
  agra: 'Taj Mahal',
  varanasi: 'Dashashwamedh Ghat',
  mumbai: 'Marine Drive, Mumbai',
  karnataka: 'Hampi',
  'tamil nadu': 'Meenakshi Temple',
}

export function cleanDestinationTitle(title: string): string {
  const genericWords = [
    'road trip', 'roadtrip', 'trip', 'tour', 'vacation', 'getaway', 'holiday',
    '2025', '2026', '2027', '2024', '2023', 'adventure', 'exploration', 'expedition',
  ]

  let cleaned = (title || '').toLowerCase()
  for (const word of genericWords) {
    cleaned = cleaned.replace(new RegExp(`\\b${word.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\$&')}\\b`, 'gi'), ' ')
  }

  return cleaned.replace(/[^a-z0-9,.'& -]/gi, ' ').replace(/\s+/g, ' ').trim()
}

function normalizeKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'destination'
}

function readCache(key: string): string | null {
  try {
    return localStorage.getItem(`${CACHE_PREFIX}${key}`)
  } catch {
    return null
  }
}

function writeCache(key: string, value: string): void {
  try {
    localStorage.setItem(`${CACHE_PREFIX}${key}`, value)
  } catch {
    // Storage can be unavailable in private browsing or restricted contexts.
  }
}

export function isValidPhotoUrl(url: unknown): url is string {
  if (!isSafeHttpUrl(url)) return false
  const lower = url.toLowerCase()
  return !lower.endsWith('.svg') &&
    !lower.includes('map') &&
    !lower.includes('flag') &&
    !lower.includes('locator') &&
    !lower.includes('emblem') &&
    !lower.includes('seal') &&
    !lower.includes('coat_of_arms')
}

export function getFallbackImageUrl(url: string): string | null {
  if (!url.includes('1280px-')) return null
  return url.replace(/1280px-/g, '960px-')
}

function mapDestination(destination: string): string {
  const lower = destination.toLowerCase()
  const match = Object.keys(DESTINATION_MAP)
    .sort((a, b) => b.length - a.length)
    .find(key => lower === key || lower.includes(key))
  return match ? DESTINATION_MAP[match] : destination
}

async function fetchExactTitle(searchTerm: string): Promise<string | null> {
  try {
    const url = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(searchTerm)}&redirects=1&prop=pageimages&piprop=thumbnail&pithumbsize=1280&format=json&origin=*`
    const response = await fetch(url)
    if (!response.ok) return null
    const data = await response.json() as {
      query?: { pages?: Record<string, { thumbnail?: { source?: string } }> }
    }
    const pages = data.query?.pages
    if (!pages) return null

    for (const page of Object.values(pages)) {
      if (isValidPhotoUrl(page.thumbnail?.source)) return page.thumbnail.source
    }
    return null
  } catch {
    return null
  }
}

async function fetchSearch(searchTerm: string): Promise<string | null> {
  try {
    const url = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(`${searchTerm} tourism landmark`)}&gsrlimit=5&prop=pageimages&piprop=thumbnail&pithumbsize=1280&format=json&origin=*`
    const response = await fetch(url)
    if (!response.ok) return null
    const data = await response.json() as {
      query?: { pages?: Record<string, { thumbnail?: { source?: string } }> }
    }
    const pages = data.query?.pages
    if (!pages) return null

    for (const page of Object.values(pages)) {
      if (isValidPhotoUrl(page.thumbnail?.source)) return page.thumbnail.source
    }
    return null
  } catch {
    return null
  }
}

async function lookupDestination(destination: string): Promise<string | null> {
  const mapped = mapDestination(destination)
  return (await fetchExactTitle(mapped)) || (await fetchSearch(mapped))
}

export async function resolveDestinationImage(tripTitle: string, stopNames: string[]): Promise<string | null> {
  const cleanedTitle = cleanDestinationTitle(tripTitle)
  const fallbackStop = (stopNames.find(name => cleanDestinationTitle(name)) || '').trim()

  const candidates = cleanedTitle ? [cleanedTitle] : []
  if (fallbackStop) candidates.push(fallbackStop)
  if (!candidates.length) return null

  for (const candidate of candidates) {
    const cacheKey = normalizeKey(candidate)
    const cached = readCache(cacheKey)
    if (cached && isValidPhotoUrl(cached)) return cached

    const imageUrl = await lookupDestination(candidate)
    if (imageUrl) {
      writeCache(cacheKey, imageUrl)
      return imageUrl
    }
  }

  return null
}
