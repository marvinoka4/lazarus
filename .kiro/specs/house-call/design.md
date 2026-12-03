# Design Document

## Overview

House call adds the booking, video consultation and health record flow on top of the foundation spec. It reuses `profiles`, `doctors`, `availability_slots`, the Supabase clients, the shared header, and the domain layer in `src/lib/domain`.

Four new tables (`appointments`, `consultation_notes`, `prescriptions`, `prescription_items`), three security definer database functions (`book_appointment`, `cancel_appointment`, `complete_consultation`), four new pure domain modules (`booking-model.ts`, `emergency.ts`, `room-access.ts`, `pdf-text.ts`), a video flow through Daily Prebuilt embedded in an iframe, and a patient health record with PDF download through `pdf-lib`. AI summaries (Requirement 13) are optional and built last, behind an env var check.

Next.js 16 notes relevant to this design (read from `node_modules/next/dist/docs/01-app`):
- Middleware is `src/proxy.ts` with a named `proxy` export (already in place, extended for `/consult`).
- Route handler `params` is a `Promise`, awaited inside the handler.
- `notFound()` renders the segment's `not-found.tsx`; used by the Consult_Page to hide whether an appointment exists.
- Mutations go through Server Functions (`"use server"`), invoked from `<form action={...}>`. Every Server Function re-checks auth itself, it is reachable directly over POST.

## Architecture

```mermaid
sequenceDiagram
    participant P as Patient browser
    participant S as Server (actions/routes)
    participant DB as Postgres (RPC)
    participant D as Daily API

    P->>S: confirm booking form (slot, symptom text)
    S->>S: zod validate, Emergency_Check
    alt warning phrase found
        S-->>P: show Emergency_Message (Continue / Cancel)
        P->>S: Continue booking
    end
    S->>DB: book_appointment(slot_id, symptom_text)
    DB-->>S: appointment row or error code
    S-->>P: booking confirmation

    P->>S: open /consult/[appointmentId]
    S->>DB: select appointment (RLS)
    S->>S: Room_Access_Rule(user, appointment)
    alt denied
        S-->>P: notFound()
    else allowed
        S->>DB: conditional update daily_room_name (admin client, where null)
        alt update applied
            S->>D: create room
            D-->>S: room name
        else update affected 0 rows
            S->>DB: read stored daily_room_name
        end
        S->>D: create meeting token (room, user, exp, is_owner)
        D-->>S: token
        S-->>P: room URL + token
        P->>D: load Daily Prebuilt iframe with token
    end

    Note over P,S: After the call, doctor opens completion form
    P->>S: save notes + prescription items
    S->>DB: complete_consultation(appointment_id, note, items)
    DB-->>S: ok or error code
    S-->>P: redirect to /doctor with confirmation
```

## Data Models

New migration file: `supabase/migrations/0003_house_call.sql` (see Migration File Plan). Builds on `0001_foundation.sql` and `0002_service_role_grants.sql`.

#### Table: public.appointments

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid, primary key, default `gen_random_uuid()` | |
| patient_id | uuid, not null | references `profiles(id)` on delete cascade |
| doctor_id | uuid, not null | references `doctors(id)` on delete cascade |
| slot_id | uuid, not null | references `availability_slots(id)` on delete restrict |
| status | text, not null, default `'booked'` | check: `status in ('booked', 'cancelled', 'completed')` |
| symptom_text | text, not null | check: `char_length(symptom_text) between 1 and 1000` |
| starts_at | timestamptz, not null | copied from the slot at creation |
| ends_at | timestamptz, not null | copied from the slot at creation, check `ends_at > starts_at` |
| daily_room_name | text, not null, default `''` | set once by the consult route, through the admin client |
| created_at | timestamptz, not null, default `now()` | |

Indexes and constraints:
- Partial unique index, the Requirement 1.7 guard against double booking:
  ```sql
  create unique index appointments_active_slot_key
    on public.appointments (slot_id)
    where status in ('booked', 'completed');
  ```
- `create index appointments_patient_idx on public.appointments (patient_id, starts_at);`
- `create index appointments_doctor_idx on public.appointments (doctor_id, starts_at);`

#### Table: public.consultation_notes

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid, primary key, default `gen_random_uuid()` | |
| appointment_id | uuid, not null, unique | references `appointments(id)` on delete cascade |
| note | text, not null | check: `char_length(note) between 1 and 5000` |
| created_at | timestamptz, not null, default `now()` | |

#### Table: public.prescriptions

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid, primary key, default `gen_random_uuid()` | |
| appointment_id | uuid, not null, unique | references `appointments(id)` on delete cascade |
| created_at | timestamptz, not null, default `now()` | |

One prescription per appointment at most, created only when at least one item is given (Requirement 7.5).

#### Table: public.prescription_items

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid, primary key, default `gen_random_uuid()` | |
| prescription_id | uuid, not null | references `prescriptions(id)` on delete cascade |
| medicine | text, not null | check: length 1 to 200 |
| dose | text, not null | check: length 1 to 200 |
| frequency | text, not null | check: length 1 to 200 |
| duration | text, not null | check: length 1 to 200 |
| instructions | text, not null | check: length 1 to 200 |

Index: `create index prescription_items_prescription_idx on public.prescription_items (prescription_id);`

#### Change to public.availability_slots

- `booked` column, added by this migration: `boolean not null default false`.
- Remove `booked` from the `authenticated` update grant (Requirement 1.9, 9.10): only `book_appointment` and `cancel_appointment` change it, both security definer.
- New policy replacing the delete half of `slots_write_own`, so a doctor cannot delete a slot that has an active appointment (Requirement 9.11):
  ```sql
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

  revoke update on public.availability_slots from authenticated;
  grant update (start_time, end_time) on public.availability_slots to authenticated;
  ```

### Database Functions

All three are `language plpgsql security definer`, with `set search_path = public, pg_temp`, deriving the caller from `auth.uid()` (never a function argument). Each one has `revoke execute ... from public`, then `revoke execute ... from anon` as a separate explicit statement, then `grant execute ... to authenticated` (see Grants).

Policy check: every policy in this design follows the rule that insert policies use `with check` only, select and delete policies use `using` only, and update policies use both. The only violation was the old combined slots policy, now split into `slots_insert_own` and `slots_update_own`. All select policies (`appointments`, `consultation_notes`, `prescriptions`, `prescription_items`, `profiles`) and `slots_delete_own_if_unbooked` use `using` only.

#### book_appointment(p_slot_id uuid, p_symptom_text text) returns appointments

1. `v_patient_id := auth.uid()`; raise `no_patient` if null.
1a. Read the caller's `profiles.role`; raise `not_a_patient` if the profile is missing or its role is not `'patient'`.
2. Lock and read the slot (`select ... for update`); raise `slot_not_found` if missing.
3. Raise `slot_in_past` if `start_time <= now()`.
4. Raise `doctor_not_verified` if the owning doctor is not verified.
5. Raise `slot_already_booked` if `booked` is true (defence in depth; the unique index is the real guarantee under concurrency).
6. Raise `invalid_symptom_text` if length is not between 1 and 1000 (defence in depth behind the zod check).
7. Insert into `appointments` (status `booked`, `starts_at`/`ends_at` copied from the slot).
8. Update the slot, `booked = true`.
9. Return the new row.

The insert relies on `appointments_active_slot_key` to reject a race (two concurrent bookings on the same slot); the `for update` lock on the slot row makes the common case fail early with a clear error, the unique index is the last line of defence.

#### cancel_appointment(p_appointment_id uuid) returns appointments

1. `v_caller := auth.uid()`.
2. Read the appointment; raise `appointment_not_found` if missing or `patient_id <> v_caller`.
3. Raise `appointment_not_booked` if `status <> 'booked'`.
4. Raise `appointment_already_started` if `starts_at <= now()`.
5. Update status to `cancelled`.
6. Update the slot, `booked = false`.
7. Return the updated row.

#### complete_consultation(p_appointment_id uuid, p_note text, p_items jsonb) returns appointments

`p_items` is a JSON array of `{medicine, dose, frequency, duration, instructions}`, already validated by zod on the server before the call.

1. `v_doctor_id := auth.uid()`.
2. Read the appointment; raise `appointment_not_found` if missing or `doctor_id <> v_doctor_id`.
3. Raise `appointment_not_booked` if `status <> 'booked'`.
4. Raise `invalid_note` if note length is not between 1 and 5000.
5. Insert into `consultation_notes`.
6. If `jsonb_array_length(p_items) > 0`: insert into `prescriptions`, then insert each item into `prescription_items` (each checked by the column constraints, defence in depth).
7. Update appointment status to `completed`.
8. Return the updated row.

### Row Level Security

All four new tables: `alter table ... enable row level security`, explicit policies, no table left open.

**appointments**
```sql
create policy appointments_select_patient
on public.appointments for select to authenticated
using (patient_id = auth.uid());

create policy appointments_select_doctor
on public.appointments for select to authenticated
using (doctor_id = auth.uid());
```
No insert/update/delete policy for `authenticated`: all writes go through the three functions (Requirement 9.6).

**consultation_notes**
```sql
create policy consultation_notes_select_patient
on public.consultation_notes for select to authenticated
using (
  exists (select 1 from public.appointments a
          where a.id = consultation_notes.appointment_id
            and a.patient_id = auth.uid())
);

create policy consultation_notes_select_doctor
on public.consultation_notes for select to authenticated
using (
  exists (select 1 from public.appointments a
          where a.id = consultation_notes.appointment_id
            and a.doctor_id = auth.uid())
);
```
No write policy (Requirement 9.7, 8.8: writes only through `complete_consultation`, no update/delete ever).

**prescriptions** and **prescription_items**: the same select-only pattern, joined through `appointments` (for `prescriptions`) and through `prescriptions` then `appointments` (for `prescription_items`).

**profiles (doctor reads patient names)**: extends the existing `profiles_select_own_or_verified_doctor` policy with an appointment-based clause, so a doctor can read the full name of a patient who booked them (Requirement 5.8), and no other patient:
```sql
drop policy profiles_select_own_or_verified_doctor on public.profiles;

create policy profiles_select_own_or_verified_doctor_or_booked_patient
on public.profiles for select to authenticated
using (
  id = auth.uid()
  or exists (select 1 from public.doctors d where d.id = profiles.id and d.verified)
  or exists (select 1 from public.appointments a
             where a.patient_id = profiles.id and a.doctor_id = auth.uid())
);
```

**Interaction with the foundation slot policy**: `slots_select` already restricts patients to future slots of verified doctors. Appointment times are copied onto `appointments.starts_at`/`ends_at` at booking time precisely so that later reads (lists, consult page, record) never need to re-read `availability_slots` for a past or now-invisible slot (Requirement 1.6).

### Grants

Per tech.md, every new table gets explicit grants in this migration.

```sql
grant select, insert, update, delete
on public.appointments, public.consultation_notes,
   public.prescriptions, public.prescription_items
to service_role;

grant usage on schema public to authenticated; -- already granted in 0002, repeated here is a no-op if run once

grant select on public.appointments, public.consultation_notes,
  public.prescriptions, public.prescription_items
to authenticated;

-- no insert/update/delete grants to authenticated on any of the four
-- tables: all writes go through the three security definer functions.

revoke execute on function public.book_appointment(uuid, text) from public;
revoke execute on function public.cancel_appointment(uuid) from public;
revoke execute on function public.complete_consultation(uuid, text, jsonb) from public;
revoke execute on function public.book_appointment(uuid, text) from anon;
revoke execute on function public.cancel_appointment(uuid) from anon;
revoke execute on function public.complete_consultation(uuid, text, jsonb) from anon;
grant execute on function public.book_appointment(uuid, text) to authenticated;
grant execute on function public.cancel_appointment(uuid) to authenticated;
grant execute on function public.complete_consultation(uuid, text, jsonb) to authenticated;
```

`anon` gets nothing on the four new tables and no execute on the three functions, matching tech.md.

### Migration File Plan

One file, `supabase/migrations/0003_house_call.sql`, in this order: tables, indexes, the partial unique index, the `booked` column and its grant change, the three functions, RLS enable and policies, the profiles policy replacement, the slot delete-guard policy replacement, grants. The user applies it in the Supabase SQL editor before any house-call code runs, as with the foundation migrations.

## Components and Interfaces

### Domain Modules (src/lib/domain)

All pure, no framework imports, no side effects (Requirement 4.8, 11.8).

**emergency.ts**
```ts
export interface EmergencyCheckResult {
  flagged: boolean;
  matchedPhrases: string[];
}
export function checkForEmergency(symptomText: string): EmergencyCheckResult;
```
Case-insensitive substring match against a fixed list of warning phrases covering chest pain, trouble breathing, heavy bleeding, signs of stroke, and thoughts of self-harm, with 3 to 5 common wordings per category (Requirement 4.3).

**booking-model.ts**
The pure model backing the property tests for Requirement 11.1 to 11.3, mirroring the rules enforced by `book_appointment`/`cancel_appointment` without touching Postgres:
```ts
export interface ModelSlot { id: string; booked: boolean; startsInFuture: boolean; doctorVerified: boolean; }
export interface ModelAppointment { id: string; slotId: string; patientId: string; status: "booked" | "cancelled" | "completed"; }
export type BookAttempt = { type: "book"; slotId: string; patientId: string };
export type CancelAttempt = { type: "cancel"; appointmentId: string; patientId: string; appointmentIsPast: boolean };
export type Attempt = BookAttempt | CancelAttempt;

export interface ModelState { slots: ModelSlot[]; appointments: ModelAppointment[]; }

export function applyAttempt(state: ModelState, attempt: Attempt): ModelState;
export function applySequence(state: ModelState, attempts: Attempt[]): ModelState;
```
`applyAttempt` encodes the same guards as the SQL functions (slot must be free, future, doctor verified to book; appointment must belong to the caller, be `booked`, and not be past, to cancel) and is a no-op (returns the same state) when a guard fails.

**room-access.ts**
```ts
export type AppointmentStatus = "booked" | "cancelled" | "completed";
export interface RoomAccessInput {
  userId: string;
  patientId: string;
  doctorId: string;
  appointmentStatus: AppointmentStatus;
}
export function canJoinRoom(input: RoomAccessInput): boolean;
```
Returns true only when `userId` equals `patientId` or `doctorId`, and `appointmentStatus === "booked"` (Requirement 6.2, 6.3).

**pdf-text.ts**
```ts
export function sanitiseForPdf(text: string): string;
```
Pure, no framework imports. Keeps characters that the Helvetica WinAnsi encoding can draw, maps all others to `?`, and turns line breaks and tabs into spaces.

**directory.ts change**: `filterAndSortDoctors` and the `SlotInput`/`DoctorInput` types gain a `booked: boolean` field on slots; the loop in `filterAndSortDoctors` skips any slot where `booked` is true before calling `isInsideWindow`, so Requirement 2.2 holds without changing the function's existing sort or window logic. Callers (`/patient/doctors/page.tsx`, `/patient/doctors/[id]/page.tsx`, the cron route) pass `booked` from the new column; existing callers that omitted it must be updated in the same change.

### Validators (src/lib/validators.ts additions)

```ts
export const bookingSchema = z.object({
  slotId: z.string().uuid(),
  symptomText: z.string().trim().min(1).max(1000),
});

export const prescriptionItemSchema = z.object({
  medicine: z.string().trim().min(1).max(200),
  dose: z.string().trim().min(1).max(200),
  frequency: z.string().trim().min(1).max(200),
  duration: z.string().trim().min(1).max(200),
  instructions: z.string().trim().min(1).max(200),
});

export const completionSchema = z.object({
  appointmentId: z.string().uuid(),
  note: z.string().trim().min(1).max(5000),
  items: z.array(prescriptionItemSchema).default([]),
});
```

### Routes and Server Actions

Server Functions (`"use server"`) validate with zod, call the matching database function, and never trust a client-supplied patient or doctor id, they read it from the session. Each is directly reachable over POST, so each re-checks `auth.getUser()` itself even though a layout guard also runs for the page.

- `src/app/patient/doctors/[id]/page.tsx`: add the booking form (client component for the symptom text field and emergency flow) and a `bookAppointmentAction` Server Function in a co-located `actions.ts`. On an Emergency_Check match, the form shows the Emergency_Message with Continue/Cancel before calling the action; Continue re-submits with the same text (Requirement 4.6, 4.7). On `slot_already_booked`, the action returns a field-level error shown inline ("This slot is no longer free."), per Requirement 1.8, no page crash.
- `src/app/patient/appointments/page.tsx`: lists upcoming (`status = 'booked'`) and past appointments in two sections, reading only `appointments` joined to `doctors`/`profiles` for the doctor's name and specialty. A `cancelAppointmentAction` Server Function calls `cancel_appointment`.
- `src/app/doctor/page.tsx`: extended to list the doctor's appointments from today onward, ordered by `starts_at`, each with the patient's full name (via the new profiles policy) and `symptom_text`, with a Join link and a link to the completion form.
- `src/app/consult/layout.tsx`: new. `/consult/[appointmentId]` sits outside the patient and doctor layouts, so it needs its own guard, copied from the pattern in `src/app/patient/layout.tsx` and `src/app/doctor/layout.tsx`. A `ConsultGuard` async component calls `await connection()` (from `next/server`) first, then `createClient()` and `auth.getUser()`, and `redirect("/auth/sign-in")` when there is no user. It reads `profiles.role` and `full_name` and renders `AppHeader` and a `<main>` wrapper. The default export wraps `ConsultGuard` in `<Suspense fallback={<div className="min-h-screen bg-surface" />}>`. Without this, the Cache Components "Blocking Route" error returns. The role is not used to redirect (both roles may join); it only feeds the header.
- `src/proxy.ts`: the existing signed-out check is `if (!user && (pathname.startsWith("/patient") || pathname.startsWith("/doctor")))`. Add `|| pathname.startsWith("/consult")` so signed-out visitors are redirected to `/auth/sign-in` before the page runs. The layout check stays as the second line of defence.
- `src/app/consult/[appointmentId]/page.tsx`: server component. Reads the appointment (RLS already scopes it to the caller), runs `canJoinRoom`; calls `notFound()` on denial (Requirement 6.5). On allow, server logic creates or reuses the Daily room and token (see below), then renders a green room step (Doctor's name, Join call button) and, once joined, the Daily Prebuilt iframe. Doctors additionally see a link to the completion form (Requirement 6.14). Any data work sits below the layout's `connection()` call, so it is never prerendered.
- `src/app/doctor/consult/[appointmentId]/complete/page.tsx`: the completion form (notes, dynamic prescription item rows, Add item). `completeConsultationAction` Server Function validates with `completionSchema`, calls `complete_consultation`, redirects to `/doctor` with a confirmation message on success.
- `src/app/patient/record/page.tsx`: lists completed consultations, newest first, each with doctor name, date, note, and a link to the prescription detail when one exists.
- `src/app/patient/record/[appointmentId]/page.tsx`: prescription detail view (doctor, patient, date, every item) plus a Download PDF action.
- `src/app/patient/record/[appointmentId]/pdf/route.ts`: a `GET` route handler returning a real `.pdf` file (see PDF download below).

#### Daily room creation (server-side logic, called from the Consult_Page)

Constant, in the server-only Daily module: `ROOM_EXPIRY_UNIX = 1801440000`. This is 2027-02-01T00:00:00Z (checked with `date -u -r 1801440000`), the end of 31 January 2027, so every room stays usable through the whole judging period. Rooms are created with `properties: { exp: ROOM_EXPIRY_UNIX }`.

The room name is deterministic: `appt-<appointmentId>`. This means two racing requests can only ever refer to one Daily room.

1. Read the appointment with the normal server client (RLS-scoped); run `canJoinRoom`; `notFound()` on denial.
2. If `daily_room_name` is empty: use the admin client to run a conditional update, `update appointments set daily_room_name = $1 where id = $2 and daily_room_name = ''`, with `$1 = appt-<appointmentId>`, and check the affected row count. If no row changed, another request stored a name first, so re-read `daily_room_name` and use that.
3. Ensure the room exists, whether the name was just stored or reused:
   - `GET /v1/rooms/:name`. If it returns 200, use the room it describes.
   - If it returns 404 (never created, or expired and removed), create it with `POST /v1/rooms` using the same name, `privacy: "private"` and the `exp` above.
   - If that `POST` fails because the room already exists (a concurrent request created it first), `GET` it again. No second room is ever created, so there is nothing extra to delete (Requirement 6.8).
4. Take the room URL from the `url` field of the Daily API response. Never build it from a hard-coded subdomain.
5. Call `POST /v1/meeting-tokens` with `properties: { room_name, user_name, is_owner: isDoctor, exp: nowSeconds + 7200 }` to mint a token for this user, scoped to this room, expiring at most 2 hours after issue (Requirement 6.9).
6. Return `{ roomUrl, token }` to the page. `DAILY_API_KEY` is read only in this server-side logic (Requirement 6.10); only the URL and token reach the browser.
7. On any Daily API failure other than the 404 and already-exists cases above, show "The call could not start." with a Try again action, no appointment or health data in the message (Requirement 6.13).

#### Daily Prebuilt embed: iframe

An `<iframe>` pointed at `<roomUrl>?t=<token>` renders Daily Prebuilt with no new package, satisfying Requirement 6.1 ("no custom video code"). The iframe sets `allow="camera; microphone; fullscreen; display-capture; autoplay"` so the call can use the camera, microphone and screen sharing. `@daily-co/daily-js` is not used: it would add a dependency and call-control code for no required benefit.

### PDF download (Requirement 8.5)

The user has approved `pdf-lib` as a new dependency. A route handler at `src/app/patient/record/[appointmentId]/pdf/route.ts` returns a real `.pdf` file. The prescription detail page has a Download PDF link to it.

- Auth: the handler checks the session itself, reads the appointment and prescription with the RLS-scoped server client, and returns a 404 when the prescription is not found, so a patient only ever gets their own.
- Response headers: `Content-Type: application/pdf` and `Content-Disposition: attachment; filename="prescription-YYYY-MM-DD.pdf"`, where the date is the appointment's `starts_at` in Africa/Lagos. The filename contains no names or health data.
- Content: the CureSync logo, the patient's name, the doctor's name, the date from `starts_at`, and every prescription item.
- Logo: embedded with `embedPng` from `public/brand/logo-curesync.png` (pdf-lib cannot read webp). The file exists (about 60 KB), so no fallback is needed.
- Font: `StandardFonts.Helvetica`, which uses WinAnsi encoding and cannot draw every character.
- Sanitising: every string passes through `sanitiseForPdf` before drawing. The pure function `sanitiseForPdf(text: string): string` in `src/lib/domain/pdf-text.ts` keeps characters that WinAnsi can encode, replaces any other character with `?`, and replaces line breaks and tabs with a space. Unusual text therefore never makes the download fail.

### Dependencies

One new dependency: `pdf-lib` (approved by the user). Nothing else is added. `@daily-co/daily-js`, `@react-pdf/renderer` and any other PDF or video library are not used.

### App Header navigation (Requirement 12)

`app-header.tsx` takes a `role` prop (or reads it from the layout, as `name` already is) and renders:
- Patient: Find doctors (`/patient/doctors`), My appointments (`/patient/appointments`), Health record (`/patient/record`).
- Doctor: Consultations (`/doctor`).

Each link compares `usePathname()` (client) or the server-known pathname against its target path and sets `aria-current="page"` when the current path equals the target or is nested under it; at most one link matches because the three patient targets are not nested under each other. Links sit in a horizontally scrollable, non-wrapping row (`overflow-x-auto`, `whitespace-nowrap`) so they stay reachable at 360px without breaking layout (Requirement 12.5).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system, essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: No slot ever has two active appointments

*For any* sequence of book and cancel attempts applied to a `ModelState` via `applySequence`, the resulting state has no `slot_id` shared by two appointments whose status is `booked` or `completed`.

**Validates: Requirements 1.4, 1.7, 1.8, 11.1, 11.2**

### Property 2: Cancelling the only active appointment frees the slot

*For any* `ModelState` and any `CancelAttempt` that succeeds against it (the caller owns a `booked` appointment whose `starts_at` has not passed), the slot of that appointment is free (`booked = false`) in the resulting state, and a subsequent `BookAttempt` on that same slot by any patient succeeds.

**Validates: Requirements 3.1, 3.5, 11.1, 11.3**

### Property 3: Emergency check flags any text containing a warning phrase

*For any* warning phrase in the fixed list, any letter case applied to it, and any prefix and suffix text wrapped around it, `checkForEmergency` on the combined string returns `flagged: true` and includes that phrase's category in `matchedPhrases`.

**Validates: Requirements 4.1, 4.2, 4.3, 11.4, 11.5**

### Property 4: Room access is granted only to the patient or doctor of a booked appointment

*For any* combination of `userId`, `patientId`, `doctorId` and `appointmentStatus`, `canJoinRoom` returns true when and only when `appointmentStatus` is `"booked"` and `userId` equals `patientId` or `doctorId`.

**Validates: Requirements 6.2, 6.3, 11.6, 11.7**

Reflection note: properties 1 and 2 both exercise `applySequence`/`applyAttempt` but check different invariants (uniqueness vs. slot-freed-on-cancel) and are kept separate because neither implies the other. A model could satisfy one and violate the other, for example by never freeing a slot on cancel while still enforcing uniqueness. No further consolidation found.

## Error Handling

| Condition | Where caught | User-facing result |
| --- | --- | --- |
| Symptom text empty or > 1000 chars | zod at the server boundary | Inline field error, no Appointment created (1.11) |
| Slot already booked | `book_appointment` error code `slot_already_booked` | "This slot is no longer free." (1.8) |
| Slot in the past or doctor unverified | `book_appointment` error codes `slot_in_past` / `doctor_not_verified` | Generic "This slot can no longer be booked." |
| Emergency warning phrase found | `checkForEmergency` on the server before calling `book_appointment` | Emergency_Message with Continue/Cancel (4.4–4.7) |
| Cancel on a past, foreign, or non-booked appointment | `cancel_appointment` error codes `appointment_not_found` / `appointment_not_booked` / `appointment_already_started` | "This appointment cannot be cancelled." |
| Room access denied | `canJoinRoom` returns false | `notFound()`, no hint the appointment exists (6.5) |
| Daily API request fails | try/catch around the Daily REST calls | "The call could not start." with Try again, no health data (6.13) |
| Completion form invalid input | zod (`completionSchema`) | Inline field errors, nothing stored (7.9) |
| Complete called by non-doctor or on a non-booked appointment | `complete_consultation` error codes `not_the_doctor` / `appointment_not_booked` | Generic "This consultation cannot be completed." |
| Signed-out access to `/patient/appointments`, `/patient/record`, `/consult/*` | `proxy.ts` path matcher, extended to cover these paths | Redirect to `/auth/sign-in` (5.10, 8.10) |

All error messages avoid echoing `symptom_text`, notes, or prescription content, per the health-safety steering rule.

## Testing Strategy

**Property tests** (fast-check, minimum 100 runs, tagged with the property number and text):
- `src/lib/domain/booking-model.prop.test.ts`: Properties 1 and 2, generating random sequences of book/cancel attempts over a small pool of slots and patients.
- `src/lib/domain/emergency.prop.test.ts`: Property 3, generating random prefix/suffix strings and random casing of each warning phrase.
- `src/lib/domain/room-access.prop.test.ts`: Property 4, generating random id combinations and statuses.

**Unit tests** (Vitest, `*.test.ts`):
- `directory.test.ts` (extend existing): a doctor with only booked slots in the window behaves like a doctor with no slot.
- `validators.test.ts` (extend existing): boundary values for symptom text (0, 1, 1000, 1001 chars) and prescription item fields (0, 1, 200, 201 chars).
- `pdf-text.test.ts`: `sanitiseForPdf` leaves plain ASCII and common accented letters unchanged, replaces emoji and other characters outside WinAnsi with `?`, and replaces line breaks and tabs with a space. A second check passes the sanitised text to `StandardFonts.Helvetica.encodeText` and expects no error.
- `emergency.test.ts`: at least one concrete example per warning category, plus a plain, unflagged symptom description.
- Server action/route tests or manual QA for: slot-already-booked message, cancel guard messages, completion form guard messages, Daily room conditional-update race (simulated with two sequential calls against a stub), the PDF route returns `application/pdf` with the filename pattern and a 404 for another patient's prescription.

**Database-level checks** (`scripts/check-rls.ts` additions, run with `npm run test:rls`):
- A second demo patient cannot select the first demo patient's rows in `appointments`, `consultation_notes` or `prescriptions`.
- A patient's direct insert/update attempt on `consultation_notes` and `prescriptions` is rejected.
- The demo doctor cannot select an appointment belonging to another doctor.
- The demo doctor can select the booked patient's `full_name` from `profiles`, and cannot select an unrelated patient's `full_name`.
- Exits non-zero and prints one failure line per failed check, matching the existing script's pattern.

**Seed script additions** (`scripts/seed.ts`, idempotent):
- A second demo patient account (fictional name, `DEMO_PASSWORD`).
- One past slot for the demo doctor with `booked = true`, and one completed `appointment` between the main demo patient and the demo doctor on that slot, with `starts_at`/`ends_at` set.
- One `consultation_notes` row and one `prescriptions` row with at least two `prescription_items` for that appointment.
- All inserts upserted on a stable natural key (e.g. appointment on `(patient_id, doctor_id, slot_id)`) so a second run leaves exactly one such record, per Requirement 10.5.
- Existing future slots of every doctor are left untouched.

## AI Summaries (optional, build last)

Only after Requirements 1–12 work. `src/lib/ai/index.ts` is the only module that imports `@anthropic-ai/sdk`.

```ts
export interface SummaryResult { text: string; } // or null when hidden
export async function summariseSymptoms(symptomText: string): Promise<SummaryResult | null>;
export async function summariseNote(note: string): Promise<SummaryResult | null>;
```

- Both read `ANTHROPIC_API_KEY` only inside this module (server only); if unset, both return `null` immediately and calling pages hide the AI_Summary UI entirely, no error shown (13.2, 13.3).
- The prompt instructs the model to restate and organise only the given text, never to diagnose, name a condition, or suggest a medicine or dose (13.7).
- An output check (keyword/regex screen for diagnosis- or medicine-like phrasing, or a stricter structured-output schema) runs on the response before it is shown; a failing response is discarded and hidden, original text still shown (13.8, 13.11).
- A 15 second timeout wraps the API call; on failure or timeout, return `null` (13.11).
- The Emergency_Message takes priority: if `checkForEmergency` on the patient's `symptom_text` flags it, that message is shown before `summariseSymptoms` is ever shown to that patient (13.10).
- Neither function creates or edits a `Prescription` or `Consultation_Note`; both are read-only summarisers called from the page that already has the text.
- Every AI_Summary render is labelled "AI summary" next to the text (13.6).
- Inputs and outputs of both functions are kept out of logs, URLs, analytics and error messages (13.12).

`.env.example` gets `DAILY_API_KEY` added alongside the existing `ANTHROPIC_API_KEY`, as a follow-up task.

## Figma Frame Reference

| Screen | Frame |
| --- | --- |
| Book appointment (virtual) | 59193:56998 |
| Booking confirmed | 59707:14692 |
| Call green room | 59930:23433 |
| Call | 59930:23342 |
| Health record overview | 59193:60856 |
| Health record empty state | 59193:60753 |
| Prescription detail | 59193:60344 |

Doctor screens (appointments list, completion form) have no dedicated frames in the brand steering list; build them from the shared components (Buttons 3359:75400, Navigation 3360:93715, Tabs 3359:82059, Modal 3429:871, Alerts and toasts 3408:2787), matching the desktop doctor layout shown in Web / Doctor / Lab tests (61557:178608).
