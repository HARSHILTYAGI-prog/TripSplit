drop table if exists public.expense_splits, public.expenses, public.stops, public.trip_members, public.trips cascade;

create table if not exists public.trips (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  invite_code text not null unique,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  origin text not null default '',
  destination text not null default '',
  start_date date,
  end_date date,
  base_currency text not null default 'INR',
  status text not null default 'active' check (status in ('active', 'closed'))
);

create table if not exists public.trip_members (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  display_name text not null,
  role text not null check (role in ('admin', 'member')),
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  unique (trip_id, user_id)
);

create table if not exists public.stops (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  name text not null,
  position double precision not null,
  arrival timestamptz,
  departure timestamptz,
  duration_text text,
  notes text,
  travel_mode_from_prev text check (travel_mode_from_prev in ('car', 'bus', 'train', 'flight', 'bike', 'walking')),
  lat double precision,
  lng double precision,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  paid_by_member_id uuid not null references public.trip_members(id) on delete restrict,
  title text not null,
  amount_minor integer not null check (amount_minor > 0 and amount_minor <= 1000000000),
  category text not null check (category in ('stay', 'food', 'transport', 'activities', 'shopping', 'other')),
  is_fixed_cost boolean not null default false,
  expense_date timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.expense_splits (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.expenses(id) on delete cascade,
  member_id uuid not null references public.trip_members(id) on delete restrict,
  share_minor integer not null check (share_minor >= 0 and share_minor <= 1000000000),
  split_type text not null check (split_type in ('equal', 'exact')),
  created_at timestamptz not null default now(),
  unique (expense_id, member_id)
);

create index if not exists trip_members_trip_id_idx on public.trip_members(trip_id);
create index if not exists trip_members_user_id_idx on public.trip_members(user_id);
create index if not exists stops_trip_position_idx on public.stops(trip_id, position);
create index if not exists expenses_trip_id_idx on public.expenses(trip_id);
create index if not exists expense_splits_expense_id_idx on public.expense_splits(expense_id);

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

create or replace function public.is_trip_admin(p_trip_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.trip_members tm
    where tm.trip_id = p_trip_id
      and tm.user_id = auth.uid()
      and tm.role = 'admin'
      and tm.left_at is null
  );
$$;

grant execute on function public.is_trip_member(uuid) to authenticated;
grant execute on function public.is_trip_admin(uuid) to authenticated;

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

grant execute on function public.preview_trip_by_code(text) to authenticated;
grant execute on function public.join_trip_by_code(text, text) to authenticated;

alter table public.trips enable row level security;
alter table public.trip_members enable row level security;
alter table public.stops enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_splits enable row level security;

drop policy if exists "Trip members can view trips" on public.trips;
create policy "Trip members and creators can view trips"
  on public.trips for select
  to authenticated
  using (
    created_by = auth.uid()
    or public.is_trip_member(id)
  );

create policy "Creators can create trips"
  on public.trips for insert
  to authenticated
  with check (created_by = auth.uid());

create policy "Trip admins can update trips"
  on public.trips for update
  to authenticated
  using (public.is_trip_admin(id))
  with check (public.is_trip_admin(id));

create policy "Trip admins can delete trips"
  on public.trips for delete
  to authenticated
  using (
    created_by = auth.uid()
    or public.is_trip_admin(id)
  );

create policy "Trip members can view members"
  on public.trip_members for select
  to authenticated
  using (public.is_trip_member(trip_id));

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

create policy "Trip admins can update members"
  on public.trip_members for update
  to authenticated
  using (public.is_trip_admin(trip_id))
  with check (public.is_trip_admin(trip_id));

create policy "Trip admins can remove members"
  on public.trip_members for delete
  to authenticated
  using (public.is_trip_admin(trip_id));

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

create policy "Trip members can view expenses"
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
      join public.trip_members payer
        on payer.trip_id = e.trip_id
       and payer.id = member_id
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

alter table public.trips replica identity full;
alter table public.trip_members replica identity full;
alter table public.stops replica identity full;
alter table public.expenses replica identity full;
alter table public.expense_splits replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'trips'
  ) then
    alter publication supabase_realtime add table public.trips;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'trip_members'
  ) then
    alter publication supabase_realtime add table public.trip_members;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'stops'
  ) then
    alter publication supabase_realtime add table public.stops;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'expenses'
  ) then
    alter publication supabase_realtime add table public.expenses;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'expense_splits'
  ) then
    alter publication supabase_realtime add table public.expense_splits;
  end if;
end $$;

notify pgrst, 'reload schema';
