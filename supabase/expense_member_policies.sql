-- Run this entire script in the Supabase SQL Editor.
-- It replaces expense/split RLS policies for authenticated trip members.

create or replace function public.is_trip_member(p_trip_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    exists (
      select 1
      from public.trips t
      where t.id = p_trip_id
        and t.created_by = auth.uid()
    )
    or exists (
      select 1
      from public.trip_members tm
      where tm.trip_id = p_trip_id
        and tm.user_id = auth.uid()
        and tm.left_at is null
    );
$$;

grant execute on function public.is_trip_member(uuid) to authenticated;

alter table public.expenses enable row level security;
alter table public.expense_splits enable row level security;
alter table public.stops enable row level security;

-- Expenses: remove old policies before recreating them.
drop policy if exists "Members can view expenses" on public.expenses;
drop policy if exists "Admins can manage expenses" on public.expenses;
drop policy if exists "Trip members can view expenses" on public.expenses;
drop policy if exists "Trip members can insert expenses" on public.expenses;
drop policy if exists "Trip members can update expenses" on public.expenses;
drop policy if exists "Trip members can delete expenses" on public.expenses;

create policy "Members can view expenses"
  on public.expenses for select
  to authenticated
  using (public.is_trip_member(trip_id));

create policy "Trip members can insert expenses"
  on public.expenses for insert
  to authenticated
  with check (
    public.is_trip_member(expenses.trip_id)
    and exists (
      select 1
      from public.trip_members tm
      where tm.id = expenses.paid_by_member_id
        and tm.trip_id = expenses.trip_id
    )
  );

create policy "Trip members can update expenses"
  on public.expenses for update
  to authenticated
  using (public.is_trip_member(expenses.trip_id))
  with check (
    public.is_trip_member(expenses.trip_id)
    and exists (
      select 1
      from public.trip_members tm
      where tm.id = expenses.paid_by_member_id
        and tm.trip_id = expenses.trip_id
    )
  );

create policy "Trip members can delete expenses"
  on public.expenses for delete
  to authenticated
  using (public.is_trip_member(trip_id));

-- Expense splits: remove old policies before recreating them.
drop policy if exists "Members can view expense splits" on public.expense_splits;
drop policy if exists "Admins can manage expense splits" on public.expense_splits;
drop policy if exists "Trip members can view expense splits" on public.expense_splits;
drop policy if exists "Trip members can insert expense splits" on public.expense_splits;
drop policy if exists "Trip members can update expense splits" on public.expense_splits;
drop policy if exists "Trip members can delete expense splits" on public.expense_splits;

create policy "Trip members can view expense splits"
  on public.expense_splits for select
  to authenticated
  using (
    exists (
      select 1
      from public.expenses e
      where e.id = expense_id
        and public.is_trip_member(e.trip_id)
    )
  );

create policy "Trip members can insert expense splits"
  on public.expense_splits for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.expenses e
      join public.trip_members split_member
        on split_member.trip_id = e.trip_id
       and split_member.id = member_id
      where e.id = expense_id
        and public.is_trip_member(e.trip_id)
    )
  );

create policy "Trip members can update expense splits"
  on public.expense_splits for update
  to authenticated
  using (
    exists (
      select 1
      from public.expenses e
      where e.id = expense_id
        and public.is_trip_member(e.trip_id)
    )
  )
  with check (
    exists (
      select 1
      from public.expenses e
      join public.trip_members split_member
        on split_member.trip_id = e.trip_id
       and split_member.id = member_id
      where e.id = expense_id
        and public.is_trip_member(e.trip_id)
    )
  );

create policy "Trip members can delete expense splits"
  on public.expense_splits for delete
  to authenticated
  using (
    exists (
      select 1
      from public.expenses e
      where e.id = expense_id
        and public.is_trip_member(e.trip_id)
    )
  );

-- Stops: replace admin-only management with member collaboration policies.
drop policy if exists "Members can view stops" on public.stops;
drop policy if exists "Admins can manage stops" on public.stops;
drop policy if exists "Trip members can view stops" on public.stops;
drop policy if exists "Trip members can insert stops" on public.stops;
drop policy if exists "Trip members can update stops" on public.stops;
drop policy if exists "Trip members can delete stops" on public.stops;

create policy "Trip members can view stops"
  on public.stops for select
  to authenticated
  using (public.is_trip_member(trip_id));

create policy "Trip members can insert stops"
  on public.stops for insert
  to authenticated
  with check (public.is_trip_member(trip_id));

create policy "Trip members can update stops"
  on public.stops for update
  to authenticated
  using (public.is_trip_member(trip_id))
  with check (public.is_trip_member(trip_id));

create policy "Trip members can delete stops"
  on public.stops for delete
  to authenticated
  using (public.is_trip_member(trip_id));

notify pgrst, 'reload schema';
