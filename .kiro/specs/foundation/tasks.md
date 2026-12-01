# Implementation Plan: foundation

## Overview

Build the foundation layer of Lazarus: the database migration with row-level security, the seed script, auth pages with role redirects, the pure directory filtering module with property tests, the doctor directory and profile pages, dashboard shells, the admin Supabase client, and the daily slot top-up cron route. The build order follows the design document: migration first, then seed, auth, domain logic, pages, cron, and finally the RLS check script. `supabase/seed.sql` is deleted and replaced by `scripts/seed.ts`.

Language: TypeScript in strict mode, per the workspace tech rules.

## Tasks

- [ ] 1. Remove the SQL seed file
  - Delete `supabase/seed.sql`; demo data now comes from `scripts/seed.ts` (task 3).
  - Confirm `supabase/migrations` still exists and is empty of other files.
  - _Requirements: 2.4, 7.1_

- [ ] 2. Migration: tables, trigger, RLS
  - [ ] 2.1 Write `supabase/migrations/0001_foundation.sql`: create `public.profiles` (id uuid primary key referencing `auth.users(id)` on delete cascade, role text not null default 'patient' with a check for 'patient' or 'doctor', full_name text not null default '', created_at timestamptz not null default now()), `public.doctors` (id uuid primary key referencing `profiles(id)` on delete cascade, specialty text not null, bio text not null default '', years_of_experience integer not null default 0 with a check for 0 or more, consultation_fee_kobo integer not null with a check for 0 or more, languages text[] not null default '{}', city text not null default '', verified boolean not null default false), and `public.availability_slots` (id uuid primary key default gen_random_uuid(), doctor_id uuid not null referencing `doctors(id)` on delete cascade, start_time timestamptz not null, end_time timestamptz not null with a check that end_time is after start_time).
  - Add the unique constraint `unique (doctor_id, start_time)` on `availability_slots`; the top-up job relies on it for idempotence.
  - _Requirements: 2.1, 2.2, 2.3_

  - [ ] 2.2 Add the `handle_new_user` trigger: a `security definer` function on `public` that inserts into `profiles` on every insert to `auth.users`, using `raw_user_meta_data ->> 'full_name'` for the name, with the role defaulting to 'patient'. Application code never inserts into `profiles`.
  - _Requirements: 1.1, 3.2_

  - [ ] 2.3 Add the `profiles_guard_role` trigger on update of `public.profiles`: raise an exception when `current_setting('role', true)` is 'authenticated' or 'anon' and the `role` or `id` column changes; let 'service_role' through so the seed script can set doctor roles.
  - _Requirements: 3.2_

  - [ ] 2.4 Enable row level security on all three tables and add the policies: `profiles_select_own_or_verified_doctor` (own row or verified doctor rows), `profiles_update_own` (own row only), `doctors_select` (verified or own row), `doctors_update_own` (own row only), `slots_select` (own slots, or future slots of verified doctors), `slots_write_own` (own slots). No policy for `anon`, and no insert policy on profiles or doctors for authenticated.
  - Add the column-level grants: revoke update on `profiles` from authenticated, then grant update on `full_name` only; revoke update on `doctors` from authenticated, then grant update on `bio`, `languages`, `city`, `consultation_fee_kobo` only.
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9_

- [ ] 3. Seed script and README notes
  - [ ] 3.1 Write `scripts/seed.ts` and add `npm run seed` to `package.json` (run with tsx or ts-node, decide based on what is already installed).
  - Build a service-role Supabase client in the script from `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, never the app clients, and never insert into `auth.users` directly: use `auth.admin.createUser` with `email_confirm: true` and `user_metadata.full_name`.
  - The script must be idempotent: if a user with the email already exists, skip creation; doctors rows are upserted on `id`; slots insert with `on conflict (doctor_id, start_time) do nothing`.
  - _Requirements: 7.1, 7.4, 7.5_

  - [ ] 3.2 Seed 9 doctors: 8 verified covering General practice (2), Paediatrics, Obstetrics and gynaecology, Dermatology, Cardiology, Mental health, plus one more from that set, and 1 unverified General practice doctor. All names, bios, languages and cities are fictional. Set `role = 'doctor'` on the 9 doctor profiles after the users exist (service role passes the guard trigger).
  - Seed 1 demo patient and use the demo doctor as one of the 8 verified: `demo.patient@lazarus.ng` and `demo.doctor@lazarus.ng`, both with password `lazarus-demo`.
  - _Requirements: 7.1, 7.2, 7.4, 7.5_

  - [ ] 3.3 Seed slots: for each verified doctor, one-hour slots from 08:00 to 17:00 Africa/Lagos time (UTC+1) on day offsets 0 to 6, dates computed from the seed run time so filters always have data. The demo doctor gets slots today so the "Today" filter always has a result.
  - _Requirements: 7.3_

  - [ ] 3.4 Update `README.md`: document the Supabase setup steps (create the project, run the migration, switch off email confirmation in Auth settings, set the env vars) and the demo logins for judges. Follow the writing style: British English, short sentences, no em dashes, no hype words.
  - _Requirements: 1.5, 7.4_

- [ ] 4. Pure domain module
  - [ ] 4.1 Write `src/lib/domain/windows.ts` with `lagosDayEnd(now: Date, dayOffset: number): Date` (23:59:59.999 Africa/Lagos, derived by shifting UTC by 60 minutes, no date library) and any small helpers it needs.
  - _Requirements: 4.3_

  - [ ] 4.2 Write `src/lib/domain/directory.ts` with the types `AvailabilityFilter`, `SlotInput`, `DoctorInput`, `DirectoryEntry` and the pure function `filterAndSortDoctors(doctors, options)`: drop unverified doctors, filter by specialty (case-insensitive trimmed match), apply the window, compute `nextSlot`, sort by nextSlot ascending with nulls last and ties by full name (localeCompare, case-insensitive). No framework imports.
  - Write `missingSlotDays(existingSlots, now)` in the same module or `windows.ts`: returns day offsets 0 to 6 on which the doctor lacks slots, for the cron route.
  - _Requirements: 4.2, 4.3, 4.4, 4.5, 4.6, 4.8, 8.1, 7.6_

  - [ ] 4.3 Write unit tests `src/lib/domain/windows.test.ts`: a `now` of 22:58 UTC (23:58 Lagos, inside today), a slot exactly at the window end, the day-7 boundary, and the "Any time" null-slot case.
  - _Requirements: 4.3, 4.5_

  - [ ]* 4.4 Write property tests `src/lib/domain/directory.prop.test.ts` with fast-check, minimum 100 iterations, each tagged with the feature and property number:
    - **Property 1: Specialty match** - every result's specialty equals the chosen specialty, case-insensitive. **Validates: Requirements 4.2, 4.4, 8.2**
    - **Property 2: Window membership** - every result under "today" or "next7" has a slot strictly after `now` and inside the window; under "any" every verified doctor appears. **Validates: Requirements 4.3, 4.4, 8.2**
    - **Property 3: Verified only** - no unverified doctor appears under any filter combination. **Validates: Requirements 4.8, 8.2**
    - **Property 4: Deterministic sorting** - results ordered by next free slot ascending, nulls last, ties by full name, and the order is stable under input permutation. **Validates: Requirements 4.5, 4.6, 8.2**
    - **Property 5: Completeness** - every verified, specialty-matching doctor with a slot in the window appears; no matching doctor is dropped. **Validates: Requirements 4.1, 4.4, 8.2**
    - **Property 6: Top-up idempotence** - computing missing days, inserting, recomputing, yields the same slot set; no duplicate (doctor_id, start_time). **Validates: Requirements 7.6**
  - Run with `vitest --run` and fix failures.

- [ ] 5. Zod validators and Supabase admin client
  - [ ] 5.1 Write `src/lib/validators.ts` with `signUpSchema` (fullName trimmed, 1 to 100 characters; email; password min 8), `signInSchema` (email, non-empty password) and `directorySearchSchema` (optional specialty, availability enum defaulting to "any").
  - _Requirements: 1.1, 1.3, 4.2, 4.3_

  - [ ] 5.2 Write `src/lib/supabase/admin.ts`: service role client built from `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, with `import "server-only"` at the top so it can never reach a client bundle.
  - Update `.env.example` with `SUPABASE_SERVICE_ROLE_KEY=your-service-role-key` and `CRON_SECRET=your-cron-secret` placeholders, no `NEXT_PUBLIC_` prefix on either.
  - _Requirements: 3.9_

- [ ] 6. Auth pages and actions
  - [ ] 6.1 Write `src/app/auth/actions.ts` ("use server") with `signInAction` (zod-validated, `auth.signInWithPassword`, read the profile role, redirect to `/patient` or `/doctor`, return an inline error string on failure) and `signUpAction` (zod-validated, `auth.signUp` with `options.data.full_name`, redirect to `/patient`, return field errors).
  - _Requirements: 1.1, 1.3, 1.4_

  - [ ] 6.2 Write `/auth/sign-in` and `/auth/sign-up` pages (full name, email, password on sign-up), styled to the CureSync brand, mobile-first. Sign-up is for patients only; there is no doctor sign-up path anywhere. Show inline errors without redirecting on wrong credentials.
  - _Requirements: 1.1, 1.2, 1.3, 1.4_

- [ ] 7. Proxy and layouts
  - [ ] 7.1 Extend `src/proxy.ts` (Next.js 16 middleware convention, named `proxy` export, check `node_modules/next/dist/docs/` for the current API): keep the existing session refresh; after `getUser()`, redirect signed-out users on `/patient` or `/doctor` paths to `/auth/sign-in`, and signed-in users on `/auth` paths to `/patient`. No role logic in the proxy.
  - _Requirements: 1.6, 1.7_

  - [ ] 7.2 Write `src/app/patient/layout.tsx` (redirect to `/doctor` when the profile role is doctor) and `src/app/doctor/layout.tsx` (redirect to `/patient` when the role is patient). Both render the shared `AppHeader` from task 8.1.
  - _Requirements: 6.3_

- [ ] 8. Shared header and dashboard shells
  - [ ] 8.1 Write `src/components/app-header.tsx` (server component: reads the profile, renders the CureSync logo from `public/brand/logo-curesync.webp`, the user's name, and the sign-out button) and `src/components/sign-out-button.tsx` (client component: calls `signOut()` on the browser client, then `router.replace('/auth/sign-in')`).
  - _Requirements: 1.8, 6.3_

  - [ ] 8.2 Write `/patient` as an empty-state dashboard matching Figma 59193:61451: a prompt and a link to `/patient/doctors`.
  - _Requirements: 6.1_

  - [ ] 8.3 Write `/doctor` as a placeholder dashboard showing the doctor's full name from their profile.
  - _Requirements: 6.2_

- [ ] 9. Doctor directory page
  - [ ] 9.1 Write `src/components/specialty-chips.tsx` (links that set or clear the `specialty` search param) and the availability selector (three links: "Any time", "Today", "Next 7 days", setting the `availability` search param). No client JavaScript needed; filters work via search params.
  - _Requirements: 4.2, 4.3, 4.9_

  - [ ] 9.2 Write `src/components/doctor-card.tsx`: initials avatar on brand 200, full name, specialty, city, next slot in Africa/Lagos time or "No upcoming slots", fee via `formatNaira`, link to the profile.
  - _Requirements: 4.5, 4.6, 4.9_

  - [ ] 9.3 Write `/patient/doctors` as a server component: validate search params with `directorySearchSchema`, fetch verified doctors with their future slots joined to `profiles` for `full_name`, map to `DoctorInput[]`, call `filterAndSortDoctors`, render the chips, selector and cards. Single column on mobile, two-column grid from tablet up, matching Figma 59193:56871. Show an empty-state message when the filters return nothing.
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9_

- [ ] 10. Doctor profile page
  - [ ] 10.1 Write `/patient/doctors/[id]` as a server component matching Figma 59819:15458: fetch one doctor, verified only (`notFound()` for anything else, with a custom 404 page), render full name, specialty, bio, years of experience, languages, city, fee in NGN, upcoming slots in chronological order in Africa/Lagos time, and a disabled "Book" button labelled "Booking coming soon".
  - _Requirements: 5.1, 5.2, 5.3, 5.4_

- [ ] 11. Cron route for keep-alive and slot top-up
  - [ ] 11.1 Write `src/app/api/cron/keep-alive/route.ts`: verify `Authorization: Bearer ${CRON_SECRET}` (401 otherwise), run `select 1` with the admin client, then for each verified doctor use `missingSlotDays` over day offsets 0 to 6 and insert 08:00 to 17:00 Lagos slots with `on conflict (doctor_id, start_time) do nothing`. Single insert statement per doctor-day. Return 200 with `{ "ok": true }`.
  - Add `vercel.json` with the daily schedule `5 3 * * *` for the route.
  - _Requirements: 7.6_

- [ ] 12. RLS check script
  - [ ] 12.1 Write `scripts/check-rls.ts` and add `npm run test:rls`: signs in as the demo patient and doctor against the real project with `signInWithPassword`, plus a fresh anonymous client, and prints pass or fail for the four checks from the design: (1) the demo patient cannot see the unverified doctor or their slots, (2) the demo patient cannot change their own `role` on `profiles`, (3) the demo doctor cannot set `verified` on their own `doctors` row, (4) an anon client reads nothing from `profiles`, `doctors` and `availability_slots`. Exit non-zero on any failure.
  - _Requirements: 3.2, 3.5, 3.6, 3.9, 7.2_

- [ ] 13. Checkpoint - Ensure all tests pass
  - Run `vitest --run` for the unit and property tests, fix failures, and ask the user if questions arise.
  - Ensure the build compiles with no TypeScript errors.

- [ ] 14. Checkpoint - Seed and RLS verification
  - Run `npm run seed` twice to confirm idempotence, then `npm run test:rls` and confirm all four checks pass. Ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster build, though the property tests are strongly recommended because they cover requirements 8.2 and 7.6.
- Each task references the requirements it satisfies for traceability.
- The language is TypeScript in strict mode, set by the workspace tech rules; no language choice is needed.
- Commit messages are suggested by the agent; the user makes all commits.
- Do not run `next dev` or any watch-mode command; use `vitest --run` and one-off script runs.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1"] },
    { "id": 2, "tasks": ["2.2"] },
    { "id": 3, "tasks": ["2.3"] },
    { "id": 4, "tasks": ["2.4"] },
    { "id": 5, "tasks": ["3.1"] },
    { "id": 6, "tasks": ["3.2"] },
    { "id": 7, "tasks": ["3.3", "4.1", "5.1", "5.2"] },
    { "id": 8, "tasks": ["3.4", "4.2"] },
    { "id": 9, "tasks": ["4.3", "6.1", "7.1", "8.1"] },
    { "id": 10, "tasks": ["4.4", "6.2", "7.2", "8.2", "8.3"] },
    { "id": 11, "tasks": ["9.1", "9.2", "11.1"] },
    { "id": 12, "tasks": ["9.3", "10.1", "12.1"] },
    { "id": 13, "tasks": ["13"] },
    { "id": 14, "tasks": ["14"] }
  ]
}
```
