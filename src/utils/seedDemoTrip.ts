import { supabase } from '../lib/supabase'

function randomInviteCode() {
  return crypto.randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase()
}

const today = new Date()
const localToday = new Date(today.getFullYear(), today.getMonth(), today.getDate())

function dateAtOffset(dayOffset: number): string {
  const date = new Date(localToday)
  date.setDate(date.getDate() + dayOffset)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function timestampAt(dayOffset: number, hour: number, minute = 0): string {
  const date = new Date(localToday)
  date.setDate(date.getDate() + dayOffset)
  date.setHours(hour, minute, 0, 0)
  return date.toISOString()
}

const day1 = dateAtOffset(-3)
const day5 = dateAtOffset(1)

export async function seedRajasthanDemoTrip(userId: string, displayName: string): Promise<string> {
  const { data: authData, error: authError } = await supabase.auth.getUser()
  if (authError) throw new Error(authError.message)
  if (!authData.user) throw new Error('Your session has expired. Please sign in again.')
  if (authData.user.id !== userId) throw new Error('Authenticated user does not match the current session.')

  let trip: { id: string } | null = null

  for (let attempt = 0; attempt < 5; attempt++) {
    const inviteCode = randomInviteCode()

    const { data: tripData, error: tripError } = await supabase.from('trips').insert({
      name: 'Rajasthan Trip',
      description: 'Pre-filled hackathon demo trip',
      origin: 'Delhi',
      destination: 'Udaipur',
      start_date: day1,
      end_date: day5,
      base_currency: 'INR',
      status: 'active',
      invite_code: inviteCode,
      created_by: authData.user.id,
    }).select('id').single()

    if (!tripError && tripData) {
      trip = tripData
      break
    }

    if (tripError) {
      const isUniqueCollision = /duplicate|unique|invite_code/i.test(tripError.message)
      if (!isUniqueCollision || attempt === 4) throw new Error(tripError.message)
    }
  }

  if (!trip) throw new Error('Could not create a unique demo trip.')

  const { data: aman, error: amanError } = await supabase.from('trip_members').insert({
    trip_id: trip.id,
    user_id: authData.user.id,
    display_name: displayName,
    role: 'admin',
    joined_at: timestampAt(-3, 8),
  }).select('id, display_name').single()
  if (amanError) throw new Error(amanError.message)
  if (!aman) throw new Error('Could not add the current user as the trip admin.')

  const { data: members, error: membersError } = await supabase.from('trip_members').insert([
    { trip_id: trip.id, user_id: null, display_name: 'Riya', role: 'member', joined_at: timestampAt(-3, 8) },
    { trip_id: trip.id, user_id: null, display_name: 'Karan', role: 'member', joined_at: timestampAt(-3, 8) },
    { trip_id: trip.id, user_id: null, display_name: 'Neha', role: 'member', joined_at: timestampAt(0, 8) },
  ]).select('id, display_name')
  if (membersError) throw new Error(membersError.message)
  if (!members) throw new Error('Could not add the demo guest members.')

  const riya = members.find(member => member.display_name === 'Riya')
  const karan = members.find(member => member.display_name === 'Karan')
  const neha = members.find(member => member.display_name === 'Neha')
  if (!riya || !karan || !neha) throw new Error('Could not find all inserted demo guest members.')

  const { error: stopsError } = await supabase.from('stops').insert([
    { trip_id: trip.id, name: 'Delhi', position: 1000, arrival: timestampAt(-3, 8), departure: timestampAt(-3, 10), duration_text: 'Train boarding', notes: 'Meet at Hazrat Nizamuddin and begin the Rajasthan journey.', travel_mode_from_prev: null, lat: 28.6139, lng: 77.2090 },
    { trip_id: trip.id, name: 'Jaipur', position: 2000, arrival: timestampAt(-3, 14, 30), departure: timestampAt(-2, 14), duration_text: '1 night', notes: 'Pink City stay, Hawa Mahal visit and dinner.', travel_mode_from_prev: 'train', lat: 26.9124, lng: 75.7873 },
    { trip_id: trip.id, name: 'Ajmer', position: 3000, arrival: timestampAt(-2, 16, 30), departure: timestampAt(-1, 9, 30), duration_text: '0.5 night', notes: 'Quick Ajmer Sharif Dargah stop en route.', travel_mode_from_prev: 'car', lat: 26.4499, lng: 74.6399 },
    { trip_id: trip.id, name: 'Pushkar', position: 4000, arrival: timestampAt(-1, 10, 30), departure: timestampAt(0, 9), duration_text: '1 night', notes: 'Pushkar Lake sunset, café snacks and a relaxed evening.', travel_mode_from_prev: 'car', lat: 26.4897, lng: 74.5511 },
    { trip_id: trip.id, name: 'Udaipur', position: 5000, arrival: timestampAt(0, 14), departure: timestampAt(1, 18), duration_text: '2 nights', notes: 'City Palace, lakeside dinner and return journey.', travel_mode_from_prev: 'bus', lat: 24.5854, lng: 73.7125 },
  ])
  if (stopsError) throw new Error(stopsError.message)

  const expenses = [
    { title: 'Jaipur Hotel Booking', amount_minor: 900000, category: 'stay' as const, is_fixed_cost: true, expense_date: timestampAt(-3, 14), created_at: timestampAt(-3, 14), paid_by_member_id: aman.id, members: [aman.id, riya.id, karan.id], splitShares: [300000, 300000, 300000] },
    { title: 'Jaipur Dinner Day 2', amount_minor: 240000, category: 'food' as const, is_fixed_cost: false, expense_date: timestampAt(-2, 20), created_at: timestampAt(-2, 20), paid_by_member_id: riya.id, members: [aman.id, riya.id, karan.id], splitShares: [80000, 80000, 80000] },
    { title: 'Pushkar Cafe Snacks Day 3', amount_minor: 50000, category: 'food' as const, is_fixed_cost: false, expense_date: timestampAt(-1, 16), created_at: timestampAt(-1, 16), paid_by_member_id: aman.id, members: [aman.id, riya.id, karan.id], splitShares: [16667, 16667, 16666] },
    { title: 'Scooter Rental Day 4', amount_minor: 120000, category: 'transport' as const, is_fixed_cost: false, expense_date: timestampAt(0, 11), created_at: timestampAt(0, 11), paid_by_member_id: karan.id, members: [aman.id, riya.id, karan.id, neha.id], splitShares: [30000, 30000, 30000, 30000] },
  ]

  for (const item of expenses) {
    const { data: expense, error: expenseError } = await supabase.from('expenses').insert({
      trip_id: trip.id,
      paid_by_member_id: item.paid_by_member_id,
      title: item.title,
      amount_minor: item.amount_minor,
      category: item.category,
      is_fixed_cost: item.is_fixed_cost,
      expense_date: item.expense_date,
      created_at: item.created_at,
    }).select('id').single()
    if (expenseError) throw new Error(expenseError.message)
    if (!expense) throw new Error('Could not create a demo expense.')

    const splitRows = item.members.map((memberId, index) => ({
      expense_id: expense.id,
      member_id: memberId,
      share_minor: item.splitShares[index],
      split_type: 'exact' as const,
    }))
    const { error: splitError } = await supabase.from('expense_splits').insert(splitRows)
    if (splitError) throw new Error(splitError.message)
  }

  return trip.id
}
