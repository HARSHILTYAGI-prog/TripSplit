import { describe, expect, it } from 'vitest'
import {
  isSafeHttpUrl,
  MAX_EXPENSE_MAJOR,
  sanitizeText,
  validateAuthInput,
  validateExpenseAmount,
  validateInviteCode,
  validateStopForm,
  validateTripForm,
} from './validation'

describe('sanitizeText and URL safety', () => {
  it('strips control characters, trims, and caps max length', () => {
    expect(sanitizeText('  Hello\u0000World\u0007  ', 20)).toBe('Hello World')
    expect(sanitizeText('Line1\nLine2\u0000', 50, true)).toBe('Line1\nLine2')
    expect(sanitizeText('abcdefghij', 5)).toBe('abcde')
  })

  it('validates http and https URLs safely', () => {
    expect(isSafeHttpUrl('https://example.com/photo.jpg')).toBe(true)
    expect(isSafeHttpUrl('http://localhost:3000')).toBe(true)
    expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false)
    expect(isSafeHttpUrl('data:text/html,<script>')).toBe(false)
    expect(isSafeHttpUrl('not a url')).toBe(false)
  })
})

describe('form and domain validators', () => {
  it('validates invite codes', () => {
    expect(validateInviteCode('')).toEqual({ valid: false, normalized: '', error: 'Enter a trip invite code.' })
    expect(validateInviteCode('ab')).toEqual({
      valid: false,
      normalized: 'AB',
      error: 'Invite code must be 4–12 letters or numbers.',
    })
    expect(validateInviteCode(' raj123 ')).toEqual({ valid: true, normalized: 'RAJ123' })
  })

  it('validates auth inputs for login and signup', () => {
    expect(validateAuthInput('signup', 'bad', '123', '')).toEqual({
      valid: false,
      fieldErrors: {
        displayName: 'Display name is required.',
        email: 'Enter a valid email address.',
        password: 'Password must be at least 6 characters.',
      },
      message: 'Display name is required.',
    })
    expect(validateAuthInput('login', 'alex@example.com', 'secret123', '')).toEqual({
      valid: true,
      fieldErrors: {},
      message: undefined,
    })
  })

  it('validates trip creation form and date ordering', () => {
    const invalid = validateTripForm({
      name: ' ',
      origin: 'Delhi',
      destination: 'Jaipur',
      startDate: '2026-03-10',
      endDate: '2026-03-05',
      currency: 'JPY',
    })
    expect(invalid.valid).toBe(false)
    expect(invalid.fieldErrors.name).toBe('Trip name is required.')
    expect(invalid.fieldErrors.endDate).toBe('End date must be on or after start date.')
    expect(invalid.fieldErrors.currency).toBe('Select a supported currency.')

    const valid = validateTripForm({
      name: 'Rajasthan',
      origin: 'Delhi',
      destination: 'Udaipur',
      startDate: '2026-03-05',
      endDate: '2026-03-10',
      currency: 'INR',
    })
    expect(valid).toEqual({ valid: true, fieldErrors: {}, message: undefined })
  })

  it('validates positive finite expense amounts within integer bounds', () => {
    expect(validateExpenseAmount('').valid).toBe(false)
    expect(validateExpenseAmount('0').valid).toBe(false)
    expect(validateExpenseAmount('-50').valid).toBe(false)
    expect(validateExpenseAmount('NaN').valid).toBe(false)
    expect(validateExpenseAmount(String(MAX_EXPENSE_MAJOR + 1)).valid).toBe(false)
    expect(validateExpenseAmount('2400.50')).toEqual({ valid: true, amountMinor: 240050 })
  })

  it('validates stop form name and departure >= arrival', () => {
    expect(validateStopForm({ name: '', arrival: '', departure: '' }).valid).toBe(false)
    expect(
      validateStopForm({
        name: 'Jaipur',
        arrival: '2026-02-02T12:00',
        departure: '2026-02-02T10:00',
      }).fieldErrors.departure,
    ).toBe('Departure must be on or after arrival.')
    expect(
      validateStopForm({
        name: 'Jaipur',
        arrival: '2026-02-02T10:00',
        departure: '2026-02-02T12:00',
      }).valid,
    ).toBe(true)
  })
})
