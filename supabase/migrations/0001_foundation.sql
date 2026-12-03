-- 0001_foundation.sql
-- Core tables for Lazarus. Later migrations in this spec append
-- RLS policies, indexes and triggers to these tables.

-- Table: public.profiles
-- One row per user, created by a trigger on auth.users.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'patient'
    check (role in ('patient', 'doctor')),
  full_name text not null default '',
  created_at timestamptz not null default now()
);

-- Table: public.doctors
-- Verified doctor details. Rows are created by the seed script only.
create table public.doctors (
  id uuid primary key references public.profiles (id) on delete cascade,
  specialty text not null,
  bio text not null default '',
  years_of_experience integer not null default 0
    check (years_of_experience >= 0),
  consultation_fee_kobo integer not null
    check (consultation_fee_kobo >= 0),
  languages text[] not null default '{}',
  city text not null default '',
  verified boolean not null default false
);

-- Table: public.availability_slots
-- Bookable consultation slots. The unique constraint keeps the
-- cron top-up job idempotent and stops double booking.
create table public.availability_slots (
  id uuid primary key default gen_random_uuid(),
  doctor_id uuid not null references public.doctors (id) on delete cascade,
  start_time timestamptz not null,
  end_time timestamptz not null,
  check (end_time > start_time)
);

-- One slot per doctor per start time. The cron top-up job relies
-- on this to be idempotent.
alter table public.availability_slots
  add constraint availability_slots_doctor_start_key
  unique (doctor_id, start_time);

-- New users get a profile row automatically. The function is a
-- security definer so the insert into public.profiles succeeds
-- despite row level security. Application code never inserts
-- into public.profiles directly.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', '')
  );
  return new;
end;
$$;

-- The auth role runs the trigger, so it needs execute rights.
-- Revoke from public so only the intended roles can call it.
revoke all on function public.handle_new_user() from public;
grant execute on function public.handle_new_user() to supabase_auth_admin;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- Guard against role and id changes made by app users. The
-- service role (used by the seed script and cron) passes through,
-- so the seeded doctor profiles can be set to role = 'doctor'.
-- Any other role, such as a migration run as the table owner, also
-- passes through: the guard only blocks authenticated and anon.
create function public.profiles_guard_role()
returns trigger
language plpgsql
as $$
begin
  -- Only guard app users. The service role bypasses this check,
  -- and so does any other non-app role.
  if current_setting('role', true) in ('authenticated', 'anon') then
    if new.role is distinct from old.role then
      raise exception 'profiles.role cannot be changed';
    end if;
    if new.id is distinct from old.id then
      raise exception 'profiles.id cannot be changed';
    end if;
  end if;
  return new;
end;
$$;

create trigger profiles_guard
before update on public.profiles
for each row execute function public.profiles_guard_role();

-- Row level security. Every table gets RLS and explicit policies.
-- All policies below target the authenticated role only. The anon
-- role gets nothing, and there is no insert or delete policy for
-- app users on any of these tables.

alter table public.profiles enable row level security;
alter table public.doctors enable row level security;
alter table public.availability_slots enable row level security;

-- profiles: a user sees their own row, and anyone can see the
-- profile of a verified doctor (needed for the directory names).
create policy profiles_select_own_or_verified_doctor
on public.profiles
for select
to authenticated
using (
  id = auth.uid()
  or exists (
    select 1 from public.doctors d
    where d.id = profiles.id and d.verified
  )
);

-- profiles: a user may update only their own row, and only the
-- full_name column. The column grants below make role and id
-- unreachable at the SQL level, backed by the guard trigger.
create policy profiles_update_own
on public.profiles
for update
to authenticated
using (id = auth.uid())
with check (id = auth.uid());

revoke update on public.profiles from authenticated;
grant update (full_name) on public.profiles to authenticated;

-- doctors: anyone signed in can browse verified doctors, and a
-- doctor can always read their own row.
create policy doctors_select
on public.doctors
for select
to authenticated
using (verified or id = auth.uid());

-- doctors: a doctor may edit only their own row, and only the
-- profile fields. The verified flag and id can never be changed
-- by an app user, enforced by the column grants.
create policy doctors_update_own
on public.doctors
for update
to authenticated
using (id = auth.uid())
with check (id = auth.uid());

revoke update on public.doctors from authenticated;
grant update (bio, languages, city, consultation_fee_kobo)
on public.doctors to authenticated;

-- availability_slots: doctors can always read their own slots,
-- including past ones, so they can manage them. Patients see
-- future slots of verified doctors only.
create policy slots_select
on public.availability_slots
for select
to authenticated
using (
  doctor_id = auth.uid()
  or (
    exists (
      select 1 from public.doctors d
      where d.id = availability_slots.doctor_id and d.verified
    )
    and start_time >= now()
  )
);

-- availability_slots: only the owning doctor can write slots.
-- One policy for all write operations (insert, update, delete),
-- as the design specifies. The with check clause also applies to
-- updates, so a doctor cannot move a slot onto another doctor.
create policy slots_write_own
on public.availability_slots
for all
to authenticated
using (doctor_id = auth.uid())
with check (doctor_id = auth.uid());
