-- 0003_house_call.sql
-- House call: appointments, consultation notes and prescriptions.
-- The file is built in three parts, in this order:
--   1. Tables, indexes and the availability_slots change.
--   2. Functions: book_appointment, cancel_appointment,
--      complete_consultation.
--   3. Row level security, policies and grants.
-- Run the whole file once, after 0001 and 0002.

-- ===========================================================
-- PART 1: TABLES AND INDEXES
-- ===========================================================

-- Table: public.appointments
-- One row per booking. Starts and ends are copied from the slot.
create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.profiles (id) on delete cascade,
  doctor_id uuid not null references public.doctors (id) on delete cascade,
  slot_id uuid not null
    references public.availability_slots (id) on delete restrict,
  status text not null default 'booked'
    check (status in ('booked', 'cancelled', 'completed')),
  symptom_text text not null
    check (char_length(symptom_text) between 1 and 1000),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  daily_room_name text not null default '',
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

-- A slot can have only one active appointment. Cancelled
-- appointments are ignored, so a cancelled slot can be booked
-- again. This index is the final guard against double booking.
create unique index appointments_active_slot_key
  on public.appointments (slot_id)
  where status in ('booked', 'completed');

create index appointments_patient_idx
  on public.appointments (patient_id, starts_at);

create index appointments_doctor_idx
  on public.appointments (doctor_id, starts_at);

-- Table: public.consultation_notes
-- The doctor's note. At most one per appointment.
create table public.consultation_notes (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null unique
    references public.appointments (id) on delete cascade,
  note text not null
    check (char_length(note) between 1 and 5000),
  created_at timestamptz not null default now()
);

-- Table: public.prescriptions
-- At most one per appointment. Created only when the doctor adds
-- at least one item.
create table public.prescriptions (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null unique
    references public.appointments (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Table: public.prescription_items
-- The medicines on a prescription.
create table public.prescription_items (
  id uuid primary key default gen_random_uuid(),
  prescription_id uuid not null
    references public.prescriptions (id) on delete cascade,
  medicine text not null
    check (char_length(medicine) between 1 and 200),
  dose text not null
    check (char_length(dose) between 1 and 200),
  frequency text not null
    check (char_length(frequency) between 1 and 200),
  duration text not null
    check (char_length(duration) between 1 and 200),
  instructions text not null
    check (char_length(instructions) between 1 and 200)
);

create index prescription_items_prescription_idx
  on public.prescription_items (prescription_id);

-- Change to public.availability_slots
-- Marks a slot as taken. Only the booking and cancelling functions
-- (part 2) change this value. Part 3 keeps it out of the update
-- grant for signed-in users.
alter table public.availability_slots
  add column booked boolean not null default false;

-- ===========================================================
-- PART 2: FUNCTIONS
-- ===========================================================
-- All three functions run as the table owner (security definer)
-- with a fixed search path. The caller always comes from
-- auth.uid(), never from an argument. Errors are raised with a
-- short code as the message, which the server maps to plain text.
-- Execute rights are set in part 3.

-- Function: public.book_appointment
-- Books a free future slot of a verified doctor for the caller.
create function public.book_appointment(
  p_slot_id uuid,
  p_symptom_text text
)
returns public.appointments
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_patient_id uuid := auth.uid();
  v_role text;
  v_slot public.availability_slots;
  v_verified boolean;
  v_appointment public.appointments;
begin
  if v_patient_id is null then
    raise exception 'no_patient';
  end if;

  select p.role into v_role
  from public.profiles p
  where p.id = v_patient_id;

  if v_role is null or v_role <> 'patient' then
    raise exception 'not_a_patient';
  end if;

  -- Lock the slot row so concurrent bookings queue up here.
  select * into v_slot
  from public.availability_slots s
  where s.id = p_slot_id
  for update;

  if not found then
    raise exception 'slot_not_found';
  end if;

  if v_slot.start_time <= now() then
    raise exception 'slot_in_past';
  end if;

  select d.verified into v_verified
  from public.doctors d
  where d.id = v_slot.doctor_id;

  if v_verified is not true then
    raise exception 'doctor_not_verified';
  end if;

  if v_slot.booked then
    raise exception 'slot_already_booked';
  end if;

  if p_symptom_text is null
     or char_length(p_symptom_text) not between 1 and 1000 then
    raise exception 'invalid_symptom_text';
  end if;

  begin
    insert into public.appointments (
      patient_id, doctor_id, slot_id, status, symptom_text,
      starts_at, ends_at
    )
    values (
      v_patient_id, v_slot.doctor_id, v_slot.id, 'booked',
      p_symptom_text, v_slot.start_time, v_slot.end_time
    )
    returning * into v_appointment;
  exception
    when unique_violation then
      -- The unique index caught a race on the same slot.
      raise exception 'slot_already_booked';
  end;

  update public.availability_slots
  set booked = true
  where id = v_slot.id;

  return v_appointment;
end;
$$;

-- Function: public.cancel_appointment
-- Cancels the caller's own booked appointment before it starts
-- and frees the slot.
create function public.cancel_appointment(p_appointment_id uuid)
returns public.appointments
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_caller uuid := auth.uid();
  v_appointment public.appointments;
begin
  select * into v_appointment
  from public.appointments a
  where a.id = p_appointment_id
  for update;

  if not found or v_appointment.patient_id is distinct from v_caller then
    raise exception 'appointment_not_found';
  end if;

  if v_appointment.status <> 'booked' then
    raise exception 'appointment_not_booked';
  end if;

  if v_appointment.starts_at <= now() then
    raise exception 'appointment_already_started';
  end if;

  update public.appointments
  set status = 'cancelled'
  where id = v_appointment.id
  returning * into v_appointment;

  update public.availability_slots
  set booked = false
  where id = v_appointment.slot_id;

  return v_appointment;
end;
$$;

-- Function: public.complete_consultation
-- Saves the doctor's note and optional prescription, then marks
-- the appointment completed. p_items is a JSON array of objects
-- with medicine, dose, frequency, duration and instructions.
create function public.complete_consultation(
  p_appointment_id uuid,
  p_note text,
  p_items jsonb
)
returns public.appointments
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_doctor_id uuid := auth.uid();
  v_appointment public.appointments;
  v_prescription_id uuid;
begin
  select * into v_appointment
  from public.appointments a
  where a.id = p_appointment_id
  for update;

  if not found or v_appointment.doctor_id is distinct from v_doctor_id then
    raise exception 'appointment_not_found';
  end if;

  if v_appointment.status <> 'booked' then
    raise exception 'appointment_not_booked';
  end if;

  if p_note is null or char_length(p_note) not between 1 and 5000 then
    raise exception 'invalid_note';
  end if;

  if p_items is not null and jsonb_typeof(p_items) <> 'array' then
    raise exception 'invalid_items';
  end if;

  insert into public.consultation_notes (appointment_id, note)
  values (v_appointment.id, p_note);

  if p_items is not null and jsonb_array_length(p_items) > 0 then
    insert into public.prescriptions (appointment_id)
    values (v_appointment.id)
    returning id into v_prescription_id;

    -- The column constraints check each value (defence in depth).
    insert into public.prescription_items (
      prescription_id, medicine, dose, frequency, duration, instructions
    )
    select
      v_prescription_id,
      i->>'medicine',
      i->>'dose',
      i->>'frequency',
      i->>'duration',
      i->>'instructions'
    from jsonb_array_elements(p_items) as i;
  end if;

  update public.appointments
  set status = 'completed'
  where id = v_appointment.id
  returning * into v_appointment;

  return v_appointment;
end;
$$;

-- ===========================================================
-- PART 3: ROW LEVEL SECURITY, POLICIES AND GRANTS
-- ===========================================================
-- Policy rules used below:
--   insert: with check only.
--   select and delete: using only.
--   update: using and with check.
-- The four new tables have select policies only. All writes go
-- through the three functions in part 2.

alter table public.appointments enable row level security;
alter table public.consultation_notes enable row level security;
alter table public.prescriptions enable row level security;
alter table public.prescription_items enable row level security;

-- appointments: a patient sees their own, a doctor sees those
-- booked with them.
create policy appointments_select_patient
on public.appointments
for select
to authenticated
using (patient_id = auth.uid());

create policy appointments_select_doctor
on public.appointments
for select
to authenticated
using (doctor_id = auth.uid());

-- consultation_notes: visible to the patient and the doctor of
-- the appointment. No write policy: notes are saved only by
-- complete_consultation and are never edited or deleted.
create policy consultation_notes_select_patient
on public.consultation_notes
for select
to authenticated
using (
  exists (
    select 1 from public.appointments a
    where a.id = consultation_notes.appointment_id
      and a.patient_id = auth.uid()
  )
);

create policy consultation_notes_select_doctor
on public.consultation_notes
for select
to authenticated
using (
  exists (
    select 1 from public.appointments a
    where a.id = consultation_notes.appointment_id
      and a.doctor_id = auth.uid()
  )
);

-- prescriptions: same pattern, joined through appointments.
create policy prescriptions_select_patient
on public.prescriptions
for select
to authenticated
using (
  exists (
    select 1 from public.appointments a
    where a.id = prescriptions.appointment_id
      and a.patient_id = auth.uid()
  )
);

create policy prescriptions_select_doctor
on public.prescriptions
for select
to authenticated
using (
  exists (
    select 1 from public.appointments a
    where a.id = prescriptions.appointment_id
      and a.doctor_id = auth.uid()
  )
);

-- prescription_items: joined through prescriptions, then
-- appointments.
create policy prescription_items_select_patient
on public.prescription_items
for select
to authenticated
using (
  exists (
    select 1
    from public.prescriptions p
    join public.appointments a on a.id = p.appointment_id
    where p.id = prescription_items.prescription_id
      and a.patient_id = auth.uid()
  )
);

create policy prescription_items_select_doctor
on public.prescription_items
for select
to authenticated
using (
  exists (
    select 1
    from public.prescriptions p
    join public.appointments a on a.id = p.appointment_id
    where p.id = prescription_items.prescription_id
      and a.doctor_id = auth.uid()
  )
);

-- profiles: replaces the foundation select policy. A doctor can
-- now also read the profile (name) of a patient who booked them,
-- and no other patient. There is no recursion: the appointments
-- policies above only compare columns with auth.uid() and never
-- read profiles.
drop policy profiles_select_own_or_verified_doctor on public.profiles;

create policy profiles_select_own_or_verified_doctor_or_booked_patient
on public.profiles
for select
to authenticated
using (
  id = auth.uid()
  or exists (
    select 1 from public.doctors d
    where d.id = profiles.id and d.verified
  )
  or exists (
    select 1 from public.appointments a
    where a.patient_id = profiles.id
      and a.doctor_id = auth.uid()
  )
);

-- availability_slots: replaces the foundation slots_write_own
-- policy (for all) with one policy per operation.
drop policy slots_write_own on public.availability_slots;

create policy slots_insert_own
on public.availability_slots
for insert
to authenticated
with check (doctor_id = auth.uid());

create policy slots_update_own
on public.availability_slots
for update
to authenticated
using (doctor_id = auth.uid())
with check (doctor_id = auth.uid());

-- A doctor cannot delete a slot that has an active appointment.
create policy slots_delete_own_if_unbooked
on public.availability_slots
for delete
to authenticated
using (
  doctor_id = auth.uid()
  and not exists (
    select 1 from public.appointments a
    where a.slot_id = availability_slots.id
      and a.status in ('booked', 'completed')
  )
);

-- availability_slots: 0002 gave authenticated a table-wide update
-- grant. Replace it with a column grant that leaves out booked
-- (and id and doctor_id), so only the security definer functions
-- can change booked.
revoke update on public.availability_slots from authenticated;
grant update (start_time, end_time)
on public.availability_slots to authenticated;

-- Grants on the new tables. The service role gets full access,
-- signed-in users can only read (policies decide which rows),
-- and anon gets nothing. Schema usage was granted in 0002.
grant select, insert, update, delete
on public.appointments,
   public.consultation_notes,
   public.prescriptions,
   public.prescription_items
to service_role;

grant select
on public.appointments,
   public.consultation_notes,
   public.prescriptions,
   public.prescription_items
to authenticated;

-- Function execute rights. New functions are executable by
-- public by default, so revoke that, revoke anon explicitly, then
-- grant only to signed-in users.
revoke execute on function public.book_appointment(uuid, text) from public;
revoke execute on function public.cancel_appointment(uuid) from public;
revoke execute on function public.complete_consultation(uuid, text, jsonb) from public;

revoke execute on function public.book_appointment(uuid, text) from anon;
revoke execute on function public.cancel_appointment(uuid) from anon;
revoke execute on function public.complete_consultation(uuid, text, jsonb) from anon;

grant execute on function public.book_appointment(uuid, text) to authenticated;
grant execute on function public.cancel_appointment(uuid) to authenticated;
grant execute on function public.complete_consultation(uuid, text, jsonb) to authenticated;
