export type TripRole = 'admin' | 'member'
export type TravelMode = 'car' | 'bus' | 'train' | 'flight' | 'bike' | 'walking'
export type ExpenseCategory = 'stay' | 'food' | 'transport' | 'activities' | 'shopping' | 'other'
export type SplitType = 'equal' | 'exact'

export interface Trip {
  id: string
  name: string
  description: string | null
  origin: string
  destination: string
  start_date: string | null
  end_date: string | null
  base_currency: 'INR' | 'USD' | 'EUR' | 'GBP'
  status: 'active' | 'closed'
  invite_code: string
  created_by: string
  created_at: string
  updated_at: string
}

export interface TripMember {
  id: string
  trip_id: string
  user_id: string | null
  display_name: string
  role: TripRole
  joined_at: string
  left_at: string | null
}

export interface Stop {
  id: string
  trip_id: string
  name: string
  position: number
  arrival: string | null
  departure: string | null
  duration_text: string | null
  notes: string | null
  travel_mode_from_prev: TravelMode | null
  lat: number | null
  lng: number | null
  created_at: string
  updated_at: string
}

export interface Expense {
  id: string
  trip_id: string
  paid_by_member_id: string
  title: string
  amount_minor: number
  category: ExpenseCategory
  is_fixed_cost: boolean
  expense_date: string
  created_at: string
  updated_at: string
}

export interface ExpenseSplit {
  id: string
  expense_id: string
  member_id: string
  share_minor: number
  split_type: SplitType
  created_at: string
}
