import { describe, expect, it } from 'vitest'
import {
  buildWhatsAppSummary,
  getErrorMessage,
  getTripStatus,
  getUserDisplayName,
  toLocalDateTimeInput,
} from './format'

describe('format helpers', () => {
  it('computes trip status accurately relative to reference date', () => {
    const now = new Date(2026, 1, 10) // 2026-02-10
    expect(getTripStatus(null, now)).toBe('Active')
    expect(getTripStatus({ status: 'closed', start_date: '2026-02-01', end_date: '2026-02-20' }, now)).toBe('Completed')
    expect(getTripStatus({ status: 'active', start_date: '2026-02-01', end_date: '2026-02-09' }, now)).toBe('Completed')
    expect(getTripStatus({ status: 'active', start_date: '2026-02-15', end_date: '2026-02-20' }, now)).toBe('Upcoming')
    expect(getTripStatus({ status: 'active', start_date: '2026-02-08', end_date: '2026-02-12' }, now)).toBe('Ongoing')
    expect(getTripStatus({ status: 'active', start_date: null, end_date: null }, now)).toBe('Active')
  })

  it('formats local datetime input strings cleanly', () => {
    expect(toLocalDateTimeInput(null)).toBe('')
    expect(toLocalDateTimeInput('invalid')).toBe('')
    const sample = new Date(2026, 4, 15, 9, 5)
    expect(toLocalDateTimeInput(sample)).toBe('2026-05-15T09:05')
  })

  it('derives display name from metadata, email, or fallback', () => {
    expect(getUserDisplayName({ user_metadata: { display_name: ' Aman ' }, email: 'a@b.com' })).toBe('Aman')
    expect(getUserDisplayName({ user_metadata: {}, email: 'riya@example.com' })).toBe('riya')
    expect(getUserDisplayName(null)).toBe('Traveler')
  })

  it('extracts error messages safely', () => {
    expect(getErrorMessage({ message: 'RLS denied' }, 'Fallback')).toBe('RLS denied')
    expect(getErrorMessage(new Error('Boom'), 'Fallback')).toBe('Boom')
    expect(getErrorMessage('raw', 'Fallback')).toBe('Fallback')
  })

  it('formats WhatsApp settlement summary for transfers and settled trips', () => {
    const withTransfers = buildWhatsAppSummary(
      'Rajasthan',
      10000,
      [{ fromMemberId: 'b', fromName: 'Riya', toMemberId: 'a', toName: 'Aman', amountMinor: 5000 }],
      'INR',
    )
    expect(withTransfers).toContain('TripSplit — Rajasthan')
    expect(withTransfers).toContain('Riya → pays Aman')
    expect(withTransfers).toContain('50.00')

    const settled = buildWhatsAppSummary('Goa', 0, [], 'INR')
    expect(settled).toContain('All settled! No transfers needed.')
  })
})
