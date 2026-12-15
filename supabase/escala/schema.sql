-- MFC-CE residency schedule — Supabase/Postgres schema
-- Apply to create the escala schema and tables. Safe to re-run on an empty project; drops are NOT included.
--
-- Everything lives in a dedicated `escala` schema so this app can share an existing
-- Supabase project with another app: nothing is created in `public`. After running:
--   1. Project Settings -> API -> "Exposed schemas": add `escala`.
--   2. Client initialises with { db: { schema: 'escala' } } (lib/escala/supabase.ts).
-- To start over: drop schema escala cascade; then run this file again.

create schema if not exists escala;
set search_path = escala, public;

create extension if not exists pgcrypto;

create type cohort as enum ('R1','R2','R3','graduated','inactive');
-- Tauá residents work differently: they may choose multiple services in the same month.
-- R3 residents may be registered to occupy slots freely (no requirement/status constraints).
create type resident_variant as enum ('standard','taua');
create type shift_type as enum ('morning','afternoon');
create type month_state as enum ('open','closed');
create type slot_month_state as enum ('open','closed');
create type resident_month_status as enum (
  'rotation','vacation','vacation_rotation','elective','pics_surgery',
  'immersion','palliative_care','leave','unregistered'
);
create type service_kind as enum ('mandatory','optional','special');
create type swap_state as enum ('pending','approved','rejected','cancelled');
create type app_role as enum ('coordinator','resident');

create table if not exists residents (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  cohort cohort not null,
  variant resident_variant not null default 'standard',
  city text,
  active boolean not null default true,
  source_sheet text,       -- 'Escala R1' | 'Escala R2'
  source_row int,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (full_name, cohort)
);

-- Spelling variants found in the sheets (Endo, Geri, SM G, Regu...) mapped to the
-- canonical full name/area/kind. This is the only alias table: there is no separate
-- services entity and no resident short-name alias table. Slots carry
-- service_name/area/kind directly.
create table if not exists spelling_aliases (
  id uuid primary key default gen_random_uuid(),
  alias text not null unique,
  canonical_name text not null,     -- e.g. 'Endocrinologia'
  area text not null,               -- grouping tag (replaces spreadsheet 'categoria')
  kind service_kind not null,
  source text not null default 'controle_dictionary'
);
create table if not exists months (
  id uuid primary key default gen_random_uuid(),
  year int not null,
  month int not null check (month between 1 and 12),
  label_pt text not null,           -- 'Dezembro/26'
  state month_state not null default 'open',
  unique (year, month)
);

create table if not exists slots (
  id uuid primary key default gen_random_uuid(),
  service_name text not null,       -- canonical full name, e.g. 'Endocrinologia'
  area text not null,               -- legacy compatibility column; UI and requirements use service_name
  kind service_kind not null,
  name text not null,               -- full ambulatory name as offered
  weekday int not null check (weekday between 1 and 5),  -- 1=Mon .. 5=Fri
  shift shift_type not null,
  start_time time,
  location text,
  preceptor text,
  capacity int not null default 1 check (capacity > 0),
  mandatory boolean,
  active boolean not null default true,
  source_row int,
  created_at timestamptz not null default now(),
  service_id uuid references services(id),
  location_id uuid references locations(id)
);

-- Catalogs for normalised ambulatory services and locations. Each catalog item
-- has a color for consistent visual tagging in the table and filters.
create table if not exists services (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  color text not null default '#1d5fa8',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists locations (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  color text not null default '#6b6157',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists slot_months (
  slot_id uuid not null references slots(id) on delete cascade,
  month_id uuid not null references months(id) on delete cascade,
  state slot_month_state not null default 'open',  -- 'closed' = spreadsheet 'X'
  capacity_override int check (capacity_override > 0),
  primary key (slot_id, month_id)
);

create table if not exists allocations (
  id uuid primary key default gen_random_uuid(),
  resident_id uuid references residents(id) on delete set null,  -- null = unresolved legacy name
  slot_id uuid not null references slots(id) on delete cascade,
  month_id uuid not null references months(id) on delete cascade,
  raw_name text,                    -- exact text from the general schedule
  source text not null default 'escala_geral',
  observation text,
  created_at timestamptz not null default now(),
  unique (resident_id, slot_id, month_id)
);
create index if not exists allocations_month_idx on allocations(month_id);
create index if not exists allocations_resident_idx on allocations(resident_id, month_id);

-- One row per resident per month: status/reason + source cell. Allocation presence is
-- derived from allocations; this table carries vacation/elective/PICS/etc. and provenance.
create table if not exists resident_months (
  resident_id uuid not null references residents(id) on delete cascade,
  month_id uuid not null references months(id) on delete cascade,
  status resident_month_status not null default 'unregistered',
  source_text text,                 -- exact R1/R2 cell text
  controle_text text,               -- classified Controle cell, e.g. '# Cardio'
  primary key (resident_id, month_id)
);

create table if not exists requirements (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  label_pt text not null,
  required_count int not null default 1 check (required_count > 0),
  sort_order int not null default 0
);

-- A requirement is satisfied by any of its option areas (equivalence groups).
create table if not exists requirement_areas (
  requirement_id uuid not null references requirements(id) on delete cascade,
  area text not null,
  primary key (requirement_id, area)
);

create table if not exists profiles (
  id uuid primary key,              -- auth.users.id
  role app_role not null default 'resident',
  resident_id uuid references residents(id),
  display_name text,
  created_at timestamptz not null default now()
);

create table if not exists swap_requests (
  id uuid primary key default gen_random_uuid(),
  resident_id uuid not null references residents(id),
  month_id uuid not null references months(id),
  current_allocation_id uuid references allocations(id),
  desired_slot_id uuid not null references slots(id),
  justification text,
  state swap_state not null default 'pending',
  decision_note text,
  decided_by uuid references profiles(id),
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists swap_requests_state_idx on swap_requests(state, created_at);

create table if not exists saved_options (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references profiles(id) on delete cascade,
  resident_id uuid references residents(id) on delete cascade,
  slot_id uuid not null references slots(id) on delete cascade,
  month_id uuid not null references months(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (profile_id, slot_id, month_id)
);

create table if not exists audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references profiles(id),
  action text not null,
  entity text not null,
  entity_id text,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);

-- Spreadsheet sync bookkeeping: last synced value/hash per external cell.
create table if not exists sync_state (
  id uuid primary key default gen_random_uuid(),
  source text not null,             -- 'escala_r1' | 'escala_r2' | 'escala_geral'
  external_ref text not null,       -- e.g. 'Escala R1!K2'
  resident_id uuid references residents(id),
  month_id uuid references months(id),
  last_value text,
  last_hash text,
  last_synced_at timestamptz,
  divergence boolean not null default false,
  unique (source, external_ref)
);

-- Convenience views -----------------------------------------------------------
-- security_invoker: the caller's RLS applies, instead of the view owner's.
create or replace view v_slot_month_occupancy with (security_invoker = true) as
select sm.slot_id, sm.month_id, sm.state,
       coalesce(sm.capacity_override, s.capacity) as capacity,
       count(a.id) as allocated_count,
       greatest(coalesce(sm.capacity_override, s.capacity) - count(a.id), 0) as free_count
from slot_months sm
join slots s on s.id = sm.slot_id
left join allocations a on a.slot_id = sm.slot_id and a.month_id = sm.month_id
group by sm.slot_id, sm.month_id, sm.state, sm.capacity_override, s.capacity;

-- Residents with no allocation in a month, with their registered reason.
create or replace view v_unallocated with (security_invoker = true) as
select rm.month_id, r.id as resident_id, r.full_name, r.cohort, r.variant,
       rm.status, rm.source_text
from resident_months rm
join residents r on r.id = rm.resident_id and r.active and r.cohort in ('R1','R2')  -- R3 occupies freely, never 'unallocated'
where not exists (
  select 1 from allocations a
  where a.resident_id = rm.resident_id and a.month_id = rm.month_id
);

-- Row Level Security ----------------------------------------------------------
alter table residents enable row level security;
alter table spelling_aliases enable row level security;
alter table months enable row level security;
alter table slots enable row level security;
alter table slot_months enable row level security;
alter table allocations enable row level security;
alter table resident_months enable row level security;
alter table requirements enable row level security;
alter table requirement_areas enable row level security;
alter table profiles enable row level security;
alter table swap_requests enable row level security;
alter table saved_options enable row level security;
alter table audit_log enable row level security;
alter table sync_state enable row level security;

create or replace function is_coordinator() returns boolean
language sql stable security definer set search_path = escala, public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'coordinator');
$$;

-- Public read for schedule data (resident view is public).
do $$
declare t text;
begin
  foreach t in array array['residents','spelling_aliases','months',
                           'slots','slot_months','allocations','resident_months',
                           'requirements','requirement_areas']
  loop
    execute format('drop policy if exists %I on %I', t || '_public_read', t);
    execute format('create policy %I on %I for select using (true)', t || '_public_read', t);
    execute format('drop policy if exists %I on %I', t || '_coordinator_write', t);
    execute format('create policy %I on %I for all using (is_coordinator()) with check (is_coordinator())',
                   t || '_coordinator_write', t);
  end loop;
end $$;

drop policy if exists profiles_self_read on profiles;
create policy profiles_self_read on profiles for select using (id = auth.uid() or is_coordinator());
drop policy if exists profiles_coordinator_write on profiles;
create policy profiles_coordinator_write on profiles for all
  using (is_coordinator()) with check (is_coordinator());

-- Swap requests: anyone may submit; coordinator manages; requester profile may read own.
drop policy if exists swap_insert on swap_requests;
create policy swap_insert on swap_requests for insert with check (true);
drop policy if exists swap_coordinator_all on swap_requests;
create policy swap_coordinator_all on swap_requests for all
  using (is_coordinator()) with check (is_coordinator());

drop policy if exists saved_options_own on saved_options;
create policy saved_options_own on saved_options for all
  using (profile_id = auth.uid() or is_coordinator())
  with check (profile_id = auth.uid() or is_coordinator());

drop policy if exists audit_coordinator on audit_log;
create policy audit_coordinator on audit_log for all
  using (is_coordinator()) with check (is_coordinator());
drop policy if exists sync_coordinator on sync_state;
create policy sync_coordinator on sync_state for all
  using (is_coordinator()) with check (is_coordinator());

-- Data API privileges ---------------------------------------------------------
-- A custom schema does not inherit the default grants that `public` has, so the
-- Data API roles need them explicitly. Row visibility is still governed by the RLS
-- policies above: anon reads schedule data only, writes require is_coordinator().
grant usage on schema escala to anon, authenticated, service_role;

grant select on all tables in schema escala to anon, authenticated;
grant insert, update, delete on all tables in schema escala to authenticated;
grant all on all tables in schema escala to service_role;

alter default privileges in schema escala grant select on tables to anon, authenticated;
alter default privileges in schema escala grant insert, update, delete on tables to authenticated;
alter default privileges in schema escala grant all on tables to service_role;
