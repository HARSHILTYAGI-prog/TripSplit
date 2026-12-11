import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createQueryBuilder } from '../test/supabaseMock'
import { seedRajasthanDemoTrip } from './seedDemoTrip'

const getUserMock = vi.fn()
const fromMock = vi.fn()

vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      getUser: (...args: unknown[]) => getUserMock(...args),
    },
    from: (...args: unknown[]) => fromMock(...args),
  },
}))

describe('seedRajasthanDemoTrip', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('seeds trip, admin, guest members, stops, and expenses and returns trip id', async () => {
    getUserMock.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null })

    let memberInsertCall = 0
    let expenseCount = 0

    fromMock.mockImplementation((table: string) => {
      if (table === 'trips') {
        return createQueryBuilder({ data: { id: 'demo-trip-1' }, error: null })
      }
      if (table === 'trip_members') {
        memberInsertCall += 1
        if (memberInsertCall === 1) {
          return createQueryBuilder({ data: { id: 'm-aman', display_name: 'Aman' }, error: null })
        }
        return createQueryBuilder({
          data: [
            { id: 'm-riya', display_name: 'Riya' },
            { id: 'm-karan', display_name: 'Karan' },
            { id: 'm-neha', display_name: 'Neha' },
          ],
          error: null,
        })
      }
      if (table === 'stops') {
        return createQueryBuilder({ data: null, error: null })
      }
      if (table === 'expenses') {
        expenseCount += 1
        return createQueryBuilder({ data: { id: `exp-${expenseCount}` }, error: null })
      }
      return createQueryBuilder({ data: null, error: null })
    })

    const tripId = await seedRajasthanDemoTrip('user-1', 'Aman')
    expect(tripId).toBe('demo-trip-1')
    expect(expenseCount).toBe(4)
  })

  it('retries invite code collisions and rejects mismatched session user', async () => {
    getUserMock.mockResolvedValueOnce({ data: { user: null }, error: null })
    await expect(seedRajasthanDemoTrip('user-1', 'Aman')).rejects.toThrow('Your session has expired')

    getUserMock.mockResolvedValueOnce({ data: { user: { id: 'other-user' } }, error: null })
    await expect(seedRajasthanDemoTrip('user-1', 'Aman')).rejects.toThrow('does not match')

    getUserMock.mockResolvedValueOnce({ data: { user: { id: 'user-1' } }, error: null })
    let tripAttempts = 0
    let memberInsertCall = 0
    fromMock.mockImplementation((table: string) => {
      if (table === 'trips') {
        tripAttempts += 1
        if (tripAttempts === 1) {
          return createQueryBuilder({ data: null, error: { message: 'duplicate key value violates unique constraint invite_code' } })
        }
        return createQueryBuilder({ data: { id: 'demo-trip-2' }, error: null })
      }
      if (table === 'trip_members') {
        memberInsertCall += 1
        if (memberInsertCall === 1) {
          return createQueryBuilder({ data: { id: 'm-aman', display_name: 'Aman' }, error: null })
        }
        return createQueryBuilder({
          data: [
            { id: 'm-riya', display_name: 'Riya' },
            { id: 'm-karan', display_name: 'Karan' },
            { id: 'm-neha', display_name: 'Neha' },
          ],
          error: null,
        })
      }
      if (table === 'expenses') {
        return createQueryBuilder({ data: { id: 'exp-1' }, error: null })
      }
      return createQueryBuilder({ data: null, error: null })
    })

    const tripId = await seedRajasthanDemoTrip('user-1', 'Aman')
    expect(tripId).toBe('demo-trip-2')
    expect(tripAttempts).toBe(2)
  })
})
