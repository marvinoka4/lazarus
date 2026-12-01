# Design Document

## Overview

This design covers the foundation layer of Lazarus by CureSync: authentication, the core data model with row-level security, the patient dashboard and doctor directory, the doctor profile, the shared app header, the seed script, and the daily slot top-up job. It follows the approved requirements in `requirements.md` and the steering files (tech, structure, product, health-safety, brand, writing).

The stack is fixed by tech.md: Next.js App Router with TypeScript in strict mode, Tailwind CSS, Geist via next/font, Supabase (Postgres, Auth), `@supabase/ssr` clients, zod validation at server boundaries, Vitest with fast-check. All money is stored in kobo as integers.

## Architecture

```
src/
  proxy.ts                        session refresh + route protection (exists, to be extended)
  app/
    auth/sign-in/page.tsx         sign-in form
    auth/sign-up/page.tsx         patient sign-up form
    patient/page.tsx              patient dashboard (empty state)
    patient/doctors/page.tsx      doctor directory with filters
    patient/doctors/[id]/page.tsx doctor profile
    doctor/page.tsx               doctor dashboard shell
    api/cron/keep-alive/route.ts  daily keep-alive + slot top-up
  components/
    app-header.tsx                server component: logo + sign-out
    sign-out-button.tsx           client component
    doctor-card.tsx               directory result card
    filter-chips.tsx              specialty chips
  lib/
    domain/directory.ts           pure filtering and sorting function
    domain/windows.ts             window boundary computation (Africa/Lagos)
    domain/money.ts               exists, reused
    supabase/client.ts, server.ts  exist, reused
    supabase/admin.ts             service role client, server-only
scripts/
  seed.ts                         npm run seed: demo users, doctors, slots
  check-rls.ts                    npm run test:rls: scripted RLS checks
supabase/
  migrations/0001_foundation.sql  schema, trigger, RLS
```

`supabase/seed.sql` is deleted: demo data comes from the seed script, not raw SQL inserts into `auth.users`.

Next.js 16 note: the middleware convention is now `src/proxy.ts` with a named `proxy` export. The existing `src/proxy.ts` already refreshes the Supabase session on every request; route protection is added there (see Routes).

## Data Models

One migration file: `supabase/migrations/0001_foundation.sql`.

### Table: public.profiles

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid, primary key | references `auth.users(id)` on delete cascade |
| role | text, not null | check constraint: `role in ('patient', 'doctor')`, default `'patient'` |
| full_name | text, not null, default `''` | |
| created_at | timestamptz, not null, default `now()` | |

Trigger on `auth.users`:

```sql
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();
```

Every user created through sign-up gets `role = 'patient'`. Doctor profiles are seeded as patients by the trigger, then the seed script (which runs with service-level access, bypassing RLS) sets `role = 'doctor'` on the seeded doctors. Application code never writes `role`.

### Table: public.doctors

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid, primary key | references `profiles(id)` on delete cascade |
| specialty | text, not null | |
| bio | text, not null, default `''` | |
| years_of_experience | integer, not null, default 0 | check `>= 0` |
| consultation_fee_kobo | integer, not null | check `>= 0` |
| languages | text[], not null, default `'{}'` | |
| city | text, not null, default `''` | |
| verified | boolean, not null, default false | |

### Table: public.availability_slots

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid, primary key, default `gen_random_uuid()` | |
| doctor_id | uuid, not null | references `doctors(id)` on delete cascade |
| start_time | timestamptz, not null | |
| end_time | timestamptz, not null | check `end_time > start_time` |

Additional constraint: `unique (doctor_id, start_time)`. The top-up job relies on this to be idempotent.

## Row-level security

All three tables get `alter table ... enable row level security`. Policies:

### profiles

- **Select** (`profiles_select_own_or_verified_doctor`, for authenticated):
  `id = auth.uid() or exists (select 1 from public.doctors d where d.id = profiles.id and d.verified)`
- **Update** (`profiles_update_own`, for authenticated): `id = auth.uid()`, with check `id = auth.uid()`.
- **Insert**: no insert policy for authenticated. Inserts happen only inside the `security definer` trigger.
- **Column-level restriction** (full_name only):
  `revoke update on public.profiles from authenticated; grant update (full_name) on public.profiles to authenticated;`
  Postgres enforces at the column level that a session cannot set `role` or `id`.
- **Role change guard** (belt and braces, so a future grant cannot silently reopen it):

```sql
create function public.profiles_guard_role()
returns trigger
language plpgsql
as $$
begin
  -- Only guard app users (authenticated or anon sessions).
  -- The service role (used by the seed script and cron) runs with
  -- current_setting('role') = 'service_role' and is allowed through.
  if current_setting('role', true) in ('authenticated', 'anon')
     and new.role is distinct from old.role then
    raise exception 'profiles.role cannot be changed';
  end if;
  if current_setting('role', true) in ('authenticated', 'anon')
     and new.id is distinct from old.id then
    raise exception 'profiles.id cannot be changed';
  end if;
  return new;
end;
$$;

create trigger profiles_guard before update on public.profiles
for each row execute function public.profiles_guard_role();
```

The seed script runs with the service role key, so `current_setting('role', true)` is `'service_role'` and its `role = 'doctor'` update on the seeded profiles succeeds. Any authenticated or anon session attempting a role or id change is blocked by the trigger, in addition to the column-level revoke.

### doctors

- **Select** (`doctors_select`, for authenticated): `verified or id = auth.uid()`.
- **Update** (`doctors_update_own`, for authenticated): `id = auth.uid()` with check `id = auth.uid()`.
- **Column-level restriction** (bio, languages, city, consultation_fee_kobo, and also specialty and years_of_experience remain readable but not updatable):
  `revoke update on public.doctors from authenticated; grant update (bio, languages, city, consultation_fee_kobo) on public.doctors to authenticated;`
  A doctor can therefore never set `verified` or change `id`.
- **Insert / delete**: no policy for authenticated. Rows are created only by the seed script and migration.

### availability_slots

- **Select** (`slots_select`, for authenticated):
  `doctor_id = auth.uid() or (exists (select 1 from public.doctors d where d.id = availability_slots.doctor_id and d.verified) and start_time > now())`
  Doctors can always read their own slots (including past ones) so they can manage them.
- **Insert / update / delete** (`slots_write_own`, for authenticated): `doctor_id = auth.uid()`, with the same check. Only used later by the doctor's own tooling; the cron job writes with the service role.

### No public access

No policy grants anything to `anon`. Only the three authenticated policies above exist.

## Components and Interfaces

### Supabase clients

- `src/lib/supabase/client.ts`: browser client for `@supabase/ssr`.
- `src/lib/supabase/server.ts`: server client, used by server components, server actions and pages.
- `src/lib/supabase/admin.ts`: service role client, built from `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, with `import "server-only"` at the top so it can never be pulled into a client bundle. It is used only by the cron route. The seed and RLS check scripts build their own service clients from the same env vars, outside the app bundle.

`SUPABASE_SERVICE_ROLE_KEY` is a server-only environment variable and must never be exposed as `NEXT_PUBLIC_*`. `CRON_SECRET` is also a server-only variable. `.env.example` gets placeholders for both:

```
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
CRON_SECRET=your-cron-secret
```

### Server actions

- `signInAction(formData)`: validates with `signInSchema`, calls `auth.signInWithPassword`, reads the profile role, redirects by role or returns an error string for inline display.
- `signUpAction(formData)`: validates with `signUpSchema`, calls `auth.signUp` with the full name in `data`, redirects to `/patient` on success or returns field errors.

Both live under `src/app/auth/actions.ts` with `"use server"`.

### Pure domain module

- `filterAndSortDoctors(doctors, options)`: see the Pure filtering function section. Returns entries with the doctor and its `nextSlot`.
- `lagosDayEnd(now, dayOffset)`: window boundary helper.
- `missingSlotDays(existingSlots, now)`: returns the day offsets (0 to 6) on which a doctor lacks slots; used by the cron route.

### App header

- `AppHeader`: server component, props none (reads the session and profile itself).
- `SignOutButton`: client component, calls `signOut()` and replaces to `/auth/sign-in`.

### Doctor card and filters

- `DoctorCard`: props `entry: DirectoryEntry`; renders initials avatar, name, specialty, city, next slot in Africa/Lagos time or "No upcoming slots", fee via `formatNaira`, link to the profile.
- `SpecialtyChips`: props `specialties: string[]`, `active: string | null`; renders links that set or clear the `specialty` search param.
- Availability selector: three links (`Any time`, `Today`, `Next 7 days`) setting the `availability` search param.

### Cron route

- `GET /api/cron/keep-alive`: checks the bearer token, touches the database, and tops up slots for the next 7 days. Returns 200 with `{ "ok": true }` or 401.

## Routes

### Pages

- `/auth/sign-in`: shared sign-in form. Email and password, zod-validated on submit. Server action calls `supabase.auth.signInWithPassword`; on success it reads the profile role and redirects to `/patient` or `/doctor`. On failure it shows an inline error and does not redirect.
- `/auth/sign-up`: patient sign-up. Full name, email, password, zod-validated. Server action calls `supabase.auth.signUp` with `emailRedirectTo` unset and `options.data.full_name` set so the trigger can store the name. The trigger creates the profile; the app never inserts into `profiles`. Redirects to `/patient`. There is no doctor sign-up path.
- `/patient`: server component. Empty-state dashboard (Figma 59193:61451) with a prompt and a link to `/patient/doctors`.
- `/patient/doctors`: server component. Fetches verified doctors with their slots (joined with `profiles` for `full_name`) and renders the directory. Filters are read from search params (`?specialty=...&availability=today|next7|any`), so filtering is linkable and works without client JavaScript. The pure function in `src/lib/domain/directory.ts` does the filtering and sorting server-side.
- `/patient/doctors/[id]`: server component. Fetches one doctor (verified only; anything else returns `notFound()`), renders full name, specialty, bio, years of experience, languages, city, fee via `formatNaira`, upcoming slots in Africa/Lagos time, and a disabled "Book" button labelled "Booking coming soon".
- `/doctor`: server component. Placeholder dashboard showing the doctor's full name.

### Proxy (src/proxy.ts)

The existing session refresh stays. After `supabase.auth.getUser()`:

- If the user is signed out and the path starts with `/patient` or `/doctor`, redirect to `/auth/sign-in`.
- If the user is signed in and the path starts with `/auth`, redirect to `/patient`. No role is read here; the patient layout forwards doctors on to `/doctor`.

That is all the proxy does. It holds no role logic, because the Supabase session cookie does not carry the profile role, and reading the profile on every request would cost a query per request. The proxy is a signed-in check only (optimistic).

### Role checks in the layouts

Role separation is enforced in the layouts, which already read the profile for the header:

- `src/app/patient/layout.tsx`: if the profile role is `doctor`, redirect to `/doctor`.
- `src/app/doctor/layout.tsx`: if the profile role is `patient`, redirect to `/patient`.

## Pure filtering function

`src/lib/domain/directory.ts`, no framework imports.

```ts
export type AvailabilityFilter = "any" | "today" | "next7";

export interface SlotInput {
  startTime: Date; // instant (UTC internally)
  endTime: Date;
}

export interface DoctorInput {
  id: string;
  fullName: string;
  specialty: string;
  verified: boolean;
  slots: SlotInput[];
}

export interface DirectoryEntry {
  doctor: DoctorInput;
  nextSlot: Date | null; // earliest slot inside the window, null if none
}

export function filterAndSortDoctors(
  doctors: DoctorInput[],
  options: { specialty: string | null; availability: AvailabilityFilter; now: Date }
): DirectoryEntry[];
```

Rules:

1. Unverified doctors are dropped first, always.
2. If `specialty` is non-null, keep only exact matches (case-insensitive comparison of the trimmed value).
3. Window (computed in `src/lib/domain/windows.ts`):
   - `"today"`: `now` to 23:59:59.999 Africa/Lagos on the current day.
   - `"next7"`: `now` to 23:59:59.999 Africa/Lagos on the 7th day, counting today as day 1.
   - `"any"`: no restriction; `nextSlot` is the earliest slot after `now`, and doctors with no such slot still appear, sorted last and labelled "No upcoming slots" by the UI.
   - Africa/Lagos is UTC+1 all year, so window boundaries are derived by shifting the UTC instant by 60 minutes, taking the local calendar day, and converting the 23:59:59.999 boundary back to UTC. A small helper `lagosDayEnd(now, dayOffset)` implements this; no date library is needed.
4. For `"today"` and `"next7"`, doctors with no slot strictly after `now` and inside the window are excluded.
5. `nextSlot` = the doctor's earliest slot after `now` that is inside the window.
6. Sorting: by `nextSlot` ascending (nulls last), ties broken by `fullName` ascending (localeCompare, case-insensitive).

The page fetches all verified doctors and their future slots from Supabase (RLS already restricts this), maps them to `DoctorInput[]`, and calls the function with the search params.

## Zod schemas

`src/lib/validators.ts` (new):

- `signUpSchema`: `fullName` (trimmed, 1 to 100 chars), `email`, `password` (min 8).
- `signInSchema`: `email`, `password` (non-empty).
- `directorySearchSchema`: `specialty` (string, optional), `availability` (enum `"any" | "today" | "next7"`, default `"any"`).

Server actions and the directory page validate with these before use.

## Seed data (scripts/seed.ts)

Seeding is a script, `scripts/seed.ts`, run with `npm run seed`. It never touches `auth.users` directly and never inserts into `auth.users`. It builds its own Supabase client from env vars (`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` from `.env.local`), separate from the app's clients.

Flow:

1. For each of the 10 demo accounts, call `auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name } })`. The `handle_new_user` trigger creates each profile with `role = 'patient'`. If a user with that email already exists (`createUser` returns the existing user or the list is checked first), skip it: the script is safe to run twice.
2. After the users exist, set `role = 'doctor'` on the 9 doctor profiles. This update runs with the service role, so the `profiles_guard` trigger (which only guards authenticated and anon sessions) allows it.
3. Insert the `doctors` rows for the 9 doctors (upsert on `id`).
4. For every verified doctor, insert slots on day offsets 0 to 6 (today plus the next 6 days), one-hour slots between 08:00 and 17:00 Africa/Lagos (UTC+1), with `on conflict (doctor_id, start_time) do nothing`. Not every doctor needs a slot today; the demo doctor gets today slots so "Today" always has at least one result.

Accounts: 1 demo patient, 1 demo doctor (verified, General practice), 7 more verified doctors, 1 unverified doctor. Demo credentials (documented in the README):

- Patient: `demo.patient@lazarus.ng` / `lazarus-demo`
- Doctor: `demo.doctor@lazarus.ng` / `lazarus-demo`

8 verified doctors covering: General practice (2), Paediatrics, Obstetrics and gynaecology, Dermatology, Cardiology, Mental health, and one more from that set. The 9th doctor (also General practice) is unverified. All names, bios, languages and cities are fictional.

`supabase/seed.sql` is deleted; the migration directory holds only the schema.

## Slot top-up job

`src/app/api/cron/keep-alive/route.ts`, a single route handler scheduled once a day by `vercel.json`:

```json
{ "crons": [{ "path": "/api/cron/keep-alive", "schedule": "5 3 * * *" }] }
```

The handler:

1. Verifies the `Authorization: Bearer ${CRON_SECRET}` header (Vercel cron sends this). The secret is a server env var.
2. Keep-alive: `select 1` against Postgres using the service-role client from `src/lib/supabase/admin.ts`.
3. Top-up: runs every day, no date gate. For each verified doctor, for each of day offsets 0 to 6 (today plus the next 6 days, matching `missingSlotDays`), if the doctor has no slot that day, insert slots for 08:00 to 17:00 Lagos time. The insert uses `on conflict (doctor_id, start_time) do nothing`, and the existence check makes a second run on the same day a no-op. Runs with the service role, which bypasses RLS.

Slot insertion SQL is a single statement per doctor-day, so the job is cheap on the credit budget.

## Shared app header

`src/components/app-header.tsx` (server component): reads the profile with the server Supabase client, renders the CureSync logo (`public/brand/logo-curesync.webp`), the user's name, and `SignOutButton`. `src/components/sign-out-button.tsx` is a client component that calls `signOut()` on the browser client and then `router.replace('/auth/sign-in')`. Used in the layouts of `/patient` and `/doctor`.

## Doctor card

`src/components/doctor-card.tsx`: avatar with initials on brand 200, full name, specialty, city, next slot formatted in Africa/Lagos time (or "No upcoming slots"), and fee via `formatNaira`. Links to the profile page.

## Error handling

- Sign-in failure: inline message "Incorrect email or password", no redirect (requirements 1.4).
- Unknown or unverified doctor id: `notFound()`, custom 404 page.
- Empty directory results: empty-state message with a prompt to clear filters.
- Cron without a valid secret: 401.
- No health data exists in this spec; nothing personal is logged. Health-safety rules carry forward unchanged.

## Correctness Properties

*A property is a characteristic that should hold across all valid executions. These properties back the property-based tests in `src/lib/domain/directory.prop.test.ts`, run with fast-check, minimum 100 iterations each. Each test is tagged `**Feature: foundation, Property N: ...**`.*

### Property 1: Specialty match

*For any* set of doctors and any specialty choice, every result's specialty equals the chosen specialty (case-insensitive), and when no specialty is chosen all verified doctors are candidates.

**Validates: Requirements 4.2, 4.4, 8.2**

### Property 2: Window membership

*For any* set of doctors with arbitrary slots, any `now`, and availability `"today"` or `"next7"`, every result has at least one slot whose start is strictly after `now` and inside the window boundary; under `"any"` every verified doctor appears regardless of slots.

**Validates: Requirements 4.3, 4.4, 8.2**

### Property 3: Verified only

*For any* set of doctors, including unverified ones with valid-looking slots, no unverified doctor appears in the results, under every combination of filters.

**Validates: Requirements 4.8, 8.2**

### Property 4: Deterministic sorting

*For any* set of doctors and any filter combination, the results are ordered by next free slot ascending (doctors with no upcoming slot last, under "Any time"), with ties broken by full name ascending; the output order is identical for any permutation of the input array.

**Validates: Requirements 4.5, 4.6, 8.2**

### Property 5: Completeness

*For any* set of doctors and filter combination, every doctor that is verified, matches the specialty, and has a slot in the window (or any doctor at all under "Any time") appears in the results; no matching doctor is dropped.

**Validates: Requirements 4.1, 4.4, 8.2**

### Property 6: Top-up idempotence

*For any* doctor and any existing slot set, computing the missing slot days and inserting them, then repeating the computation, yields the same slot set; running the top-up twice never creates a duplicate `(doctor_id, start_time)` pair.

**Validates: Requirements 7.6**

## Testing strategy

- **Property tests** (`directory.prop.test.ts`, fast-check): Properties 1 to 5 over generated doctors, slots, specialties and `now` instants. Property 6 over generated slot sets for the pure `missingSlotDays` helper that backs the cron route.
- **Unit tests** (`windows.test.ts`): boundary examples for the Lagos window, such as a `now` at 22:58 UTC (23:58 Lagos, inside today), a slot exactly at the window end, and the day-7 boundary. Also `nextSlot` labelling cases.
- **Integration checks** (manual, not in this build window): seed smoke checks (8 verified doctors, 1 unverified, demo logins, slots present).
- **Scripted RLS checks** (`scripts/check-rls.ts`, run with `npm run test:rls`): signs in as the demo accounts against the real project and prints pass or fail for each of four checks:
  1. The demo patient cannot see the unverified doctor (no `doctors` row for the unverified id, and no slots for it).
  2. The demo patient cannot change their own `role` on `public.profiles`.
  3. The demo doctor cannot set `verified` on their own `doctors` row (the column-level revoke blocks it).
  4. A signed-out (anon) client reads nothing from `profiles`, `doctors` and `availability_slots`.

  The script uses the browser-style client with `signInWithPassword` for the demo patient and doctor, and a fresh anonymous client for check 4. It exits non-zero if any check fails. It needs the demo seed to have run first.

## Build order

1. Migration 0001 (tables, trigger, RLS, column grants).
2. Seed script (`scripts/seed.ts`, `npm run seed`), README setup notes (email confirmation off, demo credentials, env vars).
3. Auth pages, server actions, zod validators, proxy signed-in check, layout role redirects.
4. Domain function and property tests.
5. Directory and profile pages, doctor card, header, dashboards.
6. Admin client (`src/lib/supabase/admin.ts`), `.env.example` placeholders, cron route and vercel.json.
7. RLS check script (`scripts/check-rls.ts`, `npm run test:rls`).

Simplest options were chosen throughout: search-param filters instead of client state, one cron route shared with keep-alive, no date library, column-level grants instead of trigger-only enforcement.
