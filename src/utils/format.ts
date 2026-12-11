import type { Trip } from '../types/database'
import { formatCurrency, type DebtTransfer } from './finance'

export type TripDisplayStatus = 'Completed' | 'Upcoming' | 'Ongoing' | 'Active'

export function getTripStatus(
  trip: Pick<Trip, 'status' | 'start_date' | 'end_date'> | null | undefined,
  now: Date = new Date(),
): TripDisplayStatus {
  if (!trip) return 'Active'
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  if (trip.status === 'closed' || (trip.end_date && trip.end_date < today)) return 'Completed'
  if (trip.start_date && trip.start_date > today) return 'Upcoming'
  if (trip.start_date && trip.end_date && trip.start_date <= today && trip.end_date >= today) return 'Ongoing'
  return 'Active'
}

export function toLocalDateTimeInput(value?: string | Date | null): string {
  if (value === null) return ''
  const date = value instanceof Date ? value : value ? new Date(value) : new Date()
  if (Number.isNaN(date.getTime())) return ''
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${year}-${month}-${day}T${hours}:${minutes}`
}

export function getUserDisplayName(
  user: { user_metadata?: Record<string, unknown>; email?: string | null } | null | undefined,
): string {
  const metadataName = user?.user_metadata?.display_name
  if (typeof metadataName === 'string' && metadataName.trim()) {
    return metadataName.trim()
  }
  const emailPrefix = user?.email?.split('@')[0]?.trim()
  return emailPrefix || 'Traveler'
}

export function getErrorMessage(caught: unknown, fallback: string): string {
  if (typeof caught === 'object' && caught !== null && 'message' in caught) {
    const message = (caught as { message?: unknown }).message
    if (typeof message === 'string' && message.trim()) return message
  }
  if (caught instanceof Error && caught.message.trim()) return caught.message
  return fallback
}

export function buildWhatsAppSummary(
  tripName: string,
  totalSpendMinor: number,
  transfers: readonly DebtTransfer[],
  currency: string,
): string {
  const lines = [
    `TripSplit — ${tripName}`,
    `Total cost: ${formatCurrency(totalSpendMinor, currency)}`,
    `Settlement transfers: ${transfers.length}`,
    '',
    ...transfers.map(
      transfer => `${transfer.fromName} → pays ${transfer.toName}: ${formatCurrency(transfer.amountMinor, currency)}`,
    ),
    ...(transfers.length === 0 ? ['All settled! No transfers needed.'] : []),
  ]
  return lines.join('\n')
}
