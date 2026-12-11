-- Run this non-destructive security patch in the Supabase SQL Editor
-- on an existing TripSplit project (without dropping tables).

-- 1. Fix unqualified trip_id reference in expenses RLS policies
drop policy if exists "Trip members can insert expenses" on public.expenses;
drop policy if exists "Trip members can update expenses" on public.expenses;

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

-- 2. Qualify trip_members insert policy against trips.id
drop policy if exists "Trip creators and admins can add members" on public.trip_members;

create policy "Trip creators and admins can add members"
  on public.trip_members for insert
  to authenticated
  with check (
    exists (
      select 1 from public.trips t
      where t.id = trip_members.trip_id and t.created_by = auth.uid()
    )
    or public.is_trip_admin(trip_members.trip_id)
  );

-- 3. Harden RPC input bounds while preserving SET search_path = public
create or replace function public.preview_trip_by_code(p_code text)
returns setof public.trips
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if p_code is null or btrim(p_code) = '' or char_length(btrim(p_code)) > 32 then
    return;
  end if;

  return query
  select t.*
  from public.trips t
  where upper(t.invite_code) = upper(btrim(p_code));
end;
$$;

create or replace function public.join_trip_by_code(p_code text, p_display_name text)
returns public.trip_members
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_trip public.trips;
  v_member public.trip_members;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_display_name is null or btrim(p_display_name) = '' or char_length(btrim(p_display_name)) > 100 then
    raise exception 'Display name must be between 1 and 100 characters';
  end if;

  if p_code is null or btrim(p_code) = '' or char_length(btrim(p_code)) > 32 then
    raise exception 'Trip code not found';
  end if;

  select * into v_trip
  from public.trips
  where upper(invite_code) = upper(btrim(p_code));

  if v_trip.id is null then
    raise exception 'Trip code not found';
  end if;

  select * into v_member
  from public.trip_members
  where trip_id = v_trip.id and user_id = v_user_id;

  if v_member.id is not null then
    update public.trip_members
    set display_name = btrim(p_display_name), left_at = null
    where id = v_member.id
    returning * into v_member;
  else
    insert into public.trip_members (trip_id, user_id, display_name, role)
    values (v_trip.id, v_user_id, btrim(p_display_name), 'member')
    returning * into v_member;
  end if;

  return v_member;
end;
$$;

notify pgrst, 'reload schema';
