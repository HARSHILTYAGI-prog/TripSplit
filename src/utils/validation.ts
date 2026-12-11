import { toMinorUnits } from './finance'

export const MAX_TEXT_SHORT = 100
export const MAX_TEXT_LONG = 500
export const MAX_EXPENSE_MAJOR = 10_000_000
export const SUPPORTED_CURRENCIES = ['INR', 'USD', 'EUR', 'GBP'] as const
export type SupportedCurrency = (typeof SUPPORTED_CURRENCIES)[number]

const INVITE_CODE_REGEX = /^[A-Z0-9]{4,12}$/
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function stripControlChars(value: string, allowNewlines: boolean): string {
  let result = ''
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i)
    const isLineBreak = code === 10 || code === 13
    const isControl = code < 32 || code === 127
    if (isControl) {
      if (allowNewlines && isLineBreak) result += value[i]
      else if (!allowNewlines) result += ' '
    } else {
      result += value[i]
    }
  }
  return result
}

export function sanitizeText(value: string, maxLength = MAX_TEXT_SHORT, allowNewlines = false): string {
  return stripControlChars(value, allowNewlines).trim().slice(0, maxLength)
}

export function isSafeHttpUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false
  const trimmed = url.trim()
  if (!trimmed) return false
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
  } catch {
    return false
  }
}

export function validateInviteCode(rawCode: string): { valid: boolean; normalized: string; error?: string } {
  const normalized = sanitizeText(rawCode, 12).toUpperCase()
  if (!normalized) {
    return { valid: false, normalized, error: 'Enter a trip invite code.' }
  }
  if (!INVITE_CODE_REGEX.test(normalized)) {
    return { valid: false, normalized, error: 'Invite code must be 4–12 letters or numbers.' }
  }
  return { valid: true, normalized }
}

export function validateAuthInput(
  mode: 'login' | 'signup',
  email: string,
  password: string,
  displayName: string,
): { valid: boolean; fieldErrors: Record<string, string>; message?: string } {
  const fieldErrors: Record<string, string> = {}
  const trimmedEmail = sanitizeText(email, 254)
  const trimmedName = sanitizeText(displayName, MAX_TEXT_SHORT)

  if (mode === 'signup' && !trimmedName) {
    fieldErrors.displayName = 'Display name is required.'
  }
  if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail)) {
    fieldErrors.email = 'Enter a valid email address.'
  }
  if (password.length < 6) {
    fieldErrors.password = 'Password must be at least 6 characters.'
  }

  const firstMessage = fieldErrors.displayName || fieldErrors.email || fieldErrors.password
  return {
    valid: Object.keys(fieldErrors).length === 0,
    fieldErrors,
    message: firstMessage,
  }
}

export function validateTripForm(input: {
  name: string
  origin: string
  destination: string
  startDate: string
  endDate: string
  currency: string
}): { valid: boolean; fieldErrors: Record<string, string>; message?: string } {
  const fieldErrors: Record<string, string> = {}
  if (!sanitizeText(input.name, MAX_TEXT_SHORT)) {
    fieldErrors.name = 'Trip name is required.'
  }
  if (!sanitizeText(input.origin, MAX_TEXT_SHORT)) {
    fieldErrors.origin = 'Origin is required.'
  }
  if (!sanitizeText(input.destination, MAX_TEXT_SHORT)) {
    fieldErrors.destination = 'Destination is required.'
  }
  if (!input.startDate) {
    fieldErrors.startDate = 'Start date is required.'
  }
  if (!input.endDate) {
    fieldErrors.endDate = 'End date is required.'
  } else if (input.startDate && input.endDate < input.startDate) {
    fieldErrors.endDate = 'End date must be on or after start date.'
  }
  if (!SUPPORTED_CURRENCIES.includes(input.currency as SupportedCurrency)) {
    fieldErrors.currency = 'Select a supported currency.'
  }

  const firstMessage = Object.values(fieldErrors)[0]
  return {
    valid: Object.keys(fieldErrors).length === 0,
    fieldErrors,
    message: firstMessage,
  }
}

export function validateExpenseAmount(rawAmount: string): { valid: boolean; amountMinor: number; error?: string } {
  const trimmed = rawAmount.trim()
  if (!trimmed) {
    return { valid: false, amountMinor: 0, error: 'Amount is required.' }
  }
  const numeric = Number(trimmed)
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return { valid: false, amountMinor: 0, error: 'Amount must be greater than zero.' }
  }
  if (numeric > MAX_EXPENSE_MAJOR) {
    return { valid: false, amountMinor: 0, error: `Amount must be at most ${MAX_EXPENSE_MAJOR.toLocaleString()}.` }
  }
  const amountMinor = toMinorUnits(numeric)
  if (amountMinor <= 0) {
    return { valid: false, amountMinor: 0, error: 'Amount must be at least 0.01.' }
  }
  return { valid: true, amountMinor }
}

export function validateStopForm(input: {
  name: string
  arrival: string
  departure: string
}): { valid: boolean; fieldErrors: Record<string, string>; message?: string } {
  const fieldErrors: Record<string, string> = {}
  if (!sanitizeText(input.name, MAX_TEXT_SHORT)) {
    fieldErrors.name = 'Stop name is required.'
  }
  if (input.arrival && input.departure) {
    const arrivalMs = new Date(input.arrival).getTime()
    const departureMs = new Date(input.departure).getTime()
    if (Number.isFinite(arrivalMs) && Number.isFinite(departureMs) && departureMs < arrivalMs) {
      fieldErrors.departure = 'Departure must be on or after arrival.'
    }
  }
  return {
    valid: Object.keys(fieldErrors).length === 0,
    fieldErrors,
    message: Object.values(fieldErrors)[0],
  }
}
