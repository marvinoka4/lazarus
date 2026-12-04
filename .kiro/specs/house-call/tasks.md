# Implementation Plan: House Call

## Overview

This plan builds the house call flow in demo order: migration, booking, appointment lists, video consult, completion form, health record and PDF, seed data, RLS checks, then optional AI summaries. The language is TypeScript (Next.js App Router, Supabase, Vitest, fast-check), as set by the design.

Rules for the executor:
- Read the relevant guide in `node_modules/next/dist/docs/` before writing Next.js code.
- Never run `git commit` or `git push`. Suggest a commit message in the final report instead.
- No code may run against the database until the user confirms that `0003_house_call.sql` is applied (task 1.7).
- Keep health data (symptom text, notes, prescriptions) out of logs, URLs and error messages.
- Write in British English. Do not use em dashes.

## Tasks

- [x] 1. Migration, dependency and foundation changes
  - [x] 1.1 Install the pdf-lib dependency
    - Run `npm install pdf-lib` (approved by the user). Add no other dependency.
    - _Requirements: 8.5_

  - [x] 1.2 Update `.env.example`
    - Add `DAILY_API_KEY` and `ANTHROPIC_API_KEY` with empty values and a short comment that both are server-only.
    - _Requirements: 6.10, 13.2_

  - [x] 1.3 Write the tables part of `supabase/migrations/0003_house_call.sql`
    - Create `appointments`, `consultation_notes`, `prescriptions` and `prescription_items` with the columns, checks and foreign keys from the design.
    - Add the partial unique index `appointments_active_slot_key` on `(slot_id)` where status is `booked` or `completed`, plus the patient and doctor indexes and the `prescription_items` index.
    - Add the `booked` column (`boolean not null default false`) to `availability_slots`.
    - _Requirements: 1.5, 1.7, 7.2, 7.3, 9.1_

  - [x] 1.4 Add the three security definer functions to the migration
    - Write `book_appointment`, `cancel_appointment` and `complete_consultation` with `set search_path = public, pg_temp`, caller taken from `auth.uid()`, and the guards and error codes listed in the design.
    - `book_appointment` must reject non-patients, past slots, unverified doctors and booked slots, copy `starts_at` and `ends_at`, and set `booked = true` in one transaction.
    - _Requirements: 1.3, 1.4, 1.5, 1.8, 1.12, 3.1, 3.2, 3.3, 3.4, 3.5, 7.5, 7.6, 7.7, 9.9_

  - [x] 1.5 Add RLS, policies and grants to the migration
    - Enable RLS on the four new tables and add the select-only policies (patient and doctor) from the design.
    - Replace the `profiles` select policy so a doctor can read the names of patients who booked them.
    - Replace `slots_write_own` with the insert, update and guarded delete policies, and change the `availability_slots` update grant so `booked` cannot be updated by `authenticated`.
    - Grant `service_role` full access and `authenticated` select only on the new tables, grant `anon` nothing, and set `execute` on the three functions (revoke from `public` and `anon`, grant to `authenticated`).
    - _Requirements: 1.9, 5.8, 8.6, 8.7, 8.8, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 9.10, 9.11_

  - [x] 1.6 Make the foundation filter count only free slots
    - Add a `booked: boolean` field to the slot input type in `src/lib/domain/directory.ts` and skip booked slots in `filterAndSortDoctors` before the window check.
    - Update the existing callers (`src/app/patient/doctors/page.tsx`, `src/app/patient/doctors/[id]/page.tsx`, and any other caller found by the type checker) to select `booked` and omit booked slots.
    - Update the existing directory tests and property tests for the new field. Do not run the app against the database.
    - _Requirements: 1.1, 2.1, 2.2, 2.3, 2.4, 2.5_

  - [x] 1.7 STOP and ask the user to apply the migration
    - STOP after writing `supabase/migrations/0003_house_call.sql` and ask the user to apply it in the Supabase SQL editor.
    - Do not run, seed, test or query anything against the database until the user confirms that the migration is applied.
    - Tasks that touch the database (13.3, 15.4) run only after that confirmation.
    - _Requirements: 9.1_

- [x] 2. Checkpoint - Foundation changes
  - Run `npm run lint`, `npx tsc --noEmit` and `npm test`. Fix any failures. Ask the user if questions arise.

- [x] 3. Booking
  - [x] 3.1 Implement the Emergency_Check
    - Create `src/lib/domain/emergency.ts` exporting `checkForEmergency(symptomText)` that returns `{ flagged, matchedPhrases }`.
    - Match case-insensitively on a fixed list covering chest pain, trouble breathing, heavy bleeding, signs of stroke and thoughts of self-harm, with 3 to 5 wordings each. No framework imports.
    - _Requirements: 4.1, 4.2, 4.3, 4.8, 11.8_

  - [x] 3.2 Write property test for the Emergency_Check
    - Create `src/lib/domain/emergency.prop.test.ts`.
    - **Property 3: Emergency check flags any text containing a warning phrase**
    - **Validates: Requirements 4.1, 4.2, 4.3, 11.4, 11.5**

  - [ ]* 3.3 Write unit tests for the Emergency_Check
    - Create `src/lib/domain/emergency.test.ts` with one example per warning category and one plain, unflagged description.
    - _Requirements: 4.1, 4.3_

  - [x] 3.4 Implement the Booking_Model
    - Create `src/lib/domain/booking-model.ts` with the types, `applyAttempt` and `applySequence` from the design. Apply the same guards as the SQL functions and return the same state when a guard fails. No framework imports.
    - _Requirements: 1.4, 1.7, 1.8, 3.1, 3.2, 3.3, 3.4, 3.5, 11.8_

  - [x] 3.5 Write property test for slots with two active appointments
    - Create `src/lib/domain/booking-model.prop.test.ts` with random sequences of book and cancel attempts.
    - **Property 1: No slot ever has two active appointments**
    - **Validates: Requirements 1.4, 1.7, 1.8, 11.1, 11.2**

  - [x] 3.6 Write property test for freeing a slot on cancellation
    - Add to `src/lib/domain/booking-model.prop.test.ts`.
    - **Property 2: Cancelling the only active appointment frees the slot**
    - **Validates: Requirements 3.1, 3.5, 11.1, 11.3**

  - [x] 3.7 Add the booking validator
    - Add `bookingSchema` to `src/lib/validators.ts` (uuid slot id, trimmed symptom text of 1 to 1000 characters).
    - _Requirements: 1.3, 1.11_

  - [ ]* 3.8 Write unit tests for the booking validator
    - Extend `src/lib/validators.test.ts` with symptom text lengths 0, 1, 1000 and 1001.
    - _Requirements: 1.11_

  - [x] 3.9 Implement the booking Server Function
    - Create `src/app/patient/doctors/[id]/actions.ts` with `bookAppointmentAction`. Re-check the signed-in user, validate with `bookingSchema`, call `book_appointment` and map error codes to the messages in the design (including "This slot is no longer free.").
    - Return the Appointment's `starts_at` and the doctor's name on success. Never log or echo the symptom text.
    - _Requirements: 1.3, 1.4, 1.8, 1.11, 1.12, 4.9_

  - [x] 3.10 Build the booking form on the doctor profile
    - On `src/app/patient/doctors/[id]/page.tsx`, list only free slots and add a client form with the slot choice, Symptom_Text field, the fee in naira and a note that no payment is taken in this demo.
    - On confirm, run `checkForEmergency`. When flagged, show the Emergency_Message (call 112 or go to the nearest emergency department) with Continue booking and Cancel actions. Continue calls the action with the same text.
    - Match Figma frame "Book appointment / Virtual" (59193:56998).
    - _Requirements: 1.1, 1.2, 4.4, 4.5, 4.6, 4.7, 4.9_

  - [x] 3.11 Build the booking confirmation
    - Show the doctor's name, `starts_at` in Africa/Lagos time and a link to `/patient/appointments`, using the Appointment's times, not the slot's.
    - Match Figma frame "Booking confirmed" (59707:14692).
    - _Requirements: 1.6, 1.10_

- [x] 4. Checkpoint - Booking
  - Run `npm run lint`, `npx tsc --noEmit`, `npm test` and `npm run build`. Fix any failures. Ask the user if questions arise.

- [x] 5. Appointment lists and navigation
  - [x] 5.1 Add role-based navigation to the App_Header
    - Update `src/components/app-header.tsx` to show Find doctors, My appointments and Health record for patients, and Consultations for doctors.
    - Mark the current link with `aria-current="page"` and a highlight when the path equals the target or sits below it. Keep the links in a non-wrapping, horizontally scrollable row that works at 360 pixels.
    - Pass the role from the patient and doctor layouts.
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5_

  - [ ]* 5.2 Write unit tests for the header link logic
    - Extract the active-link check into a small pure helper and test it: exact match, nested path, no match, at most one active link.
    - _Requirements: 12.3, 12.4_

  - [x] 5.3 Build the patient appointments page
    - Create `src/app/patient/appointments/page.tsx` with upcoming and past sections, showing doctor name, specialty, `starts_at` in Africa/Lagos and status.
    - Show Join for every `booked` appointment, Cancel for `booked` appointments in the future, and an empty state linking to the directory.
    - Add `cancelAppointmentAction` that calls `cancel_appointment` and shows "This appointment cannot be cancelled." on failure.
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 5.1, 5.2, 5.3, 5.4, 5.5, 5.10_

  - [x] 5.4 Extend the doctor consultations page
    - Update `src/app/doctor/page.tsx` to list the doctor's appointments from today onward by `starts_at`, with the patient's full name and Symptom_Text, a Join action for `booked` appointments, and an empty state.
    - _Requirements: 5.6, 5.7, 5.8, 5.9_

- [x] 6. Checkpoint - Appointment lists
  - Run `npm run lint`, `npx tsc --noEmit`, `npm test` and `npm run build`. Fix any failures. Ask the user if questions arise.

- [x] 7. Video consultation
  - [x] 7.1 Implement the Room_Access_Rule
    - Create `src/lib/domain/room-access.ts` exporting `canJoinRoom(input)`, true only when the user is the patient or the doctor and the status is `booked`. No framework imports.
    - _Requirements: 6.2, 6.3, 11.8_

  - [x] 7.2 Write property test for the Room_Access_Rule
    - Create `src/lib/domain/room-access.prop.test.ts`.
    - **Property 4: Room access is granted only to the patient or doctor of a booked appointment**
    - **Validates: Requirements 6.2, 6.3, 11.6, 11.7**

  - [x] 7.3 Implement the server-only Daily module
    - Create a server-only module (for example `src/lib/daily.ts`) that reads `DAILY_API_KEY` on the server only.
    - Use room name `appt-<appointmentId>`, `ROOM_EXPIRY_UNIX = 1801440000` and a private room. Store the name with an Admin_Client conditional update (`where daily_room_name = ''`) and re-read the stored name if no row changed.
    - Get the room first, create it on 404, get it again if creation reports it already exists. Take the room URL from the API response. Mint a per-user token that expires within 2 hours, with `is_owner` true for the doctor.
    - Return only `{ roomUrl, token }`. Use the Admin_Client for nothing else.
    - _Requirements: 6.4, 6.6, 6.7, 6.8, 6.8a, 6.9, 6.10, 9.17, 9.18_

  - [ ]* 7.4 Write unit tests for the Daily module
    - Stub `fetch` and the admin client. Cover room reuse, recreation after 404, the lost-race re-read, token expiry and owner flag.
    - _Requirements: 6.6, 6.7, 6.8, 6.9_

  - [x] 7.5 Add the consult layout guard
    - Create `src/app/consult/layout.tsx` following the pattern of `src/app/patient/layout.tsx`: an async guard that calls `await connection()` first, then checks `auth.getUser()` and redirects to `/auth/sign-in` when signed out, reads role and full name, and renders `AppHeader` and `<main>`.
    - Wrap the guard in `<Suspense>` with a plain fallback so the route is not blocking.
    - _Requirements: 6.4, 12.1, 12.2_

  - [x] 7.6 Extend the proxy for the consult path
    - In `src/proxy.ts`, redirect signed-out visitors to `/auth/sign-in` when the path starts with `/consult`, alongside `/patient` and `/doctor`.
    - _Requirements: 5.10, 6.4_

  - [x] 7.7 Build the Consult_Page
    - Create `src/app/consult/[appointmentId]/page.tsx` (with `params` awaited) that reads the appointment with the RLS-scoped client and runs `canJoinRoom` on the server before any Daily call. Call `notFound()` on denial.
    - Show the green room step (doctor's name, Join call action), then the Daily Prebuilt `<iframe>` at `<roomUrl>?t=<token>` with `allow="camera; microphone; fullscreen; display-capture; autoplay"`. No custom video code and no new package.
    - On Daily failure show "The call could not start." with Try again and no health data. For doctors, show a link to the completion form.
    - Match Figma frames "Call / Green room" (59930:23433) and "Call" (59930:23342).
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.11, 6.12, 6.13, 6.14_

- [x] 8. Checkpoint - Video consultation
  - Run `npm run lint`, `npx tsc --noEmit`, `npm test` and `npm run build`. Fix any failures. Ask the user if questions arise.

- [x] 9. Completion form
  - [x] 9.1 Add the completion validators
    - Add `prescriptionItemSchema` and `completionSchema` to `src/lib/validators.ts` (note 1 to 5000 characters, items with five fields of 1 to 200 characters, items default to an empty list).
    - _Requirements: 7.2, 7.3, 7.4, 7.9_

  - [ ]* 9.2 Write unit tests for the completion validators
    - Extend `src/lib/validators.test.ts` with boundary lengths (0, 1, 200, 201 for items; 0, 1, 5000, 5001 for notes) and the zero-item case.
    - _Requirements: 7.2, 7.3, 7.4_

  - [x] 9.3 Build the completion form and Server Function
    - Create `src/app/doctor/consult/[appointmentId]/complete/page.tsx` with a notes field and dynamic prescription item rows (Add item, remove).
    - Add `completeConsultationAction` that re-checks the user, validates with `completionSchema`, calls `complete_consultation`, shows "This consultation cannot be completed." on failure and redirects to `/doctor` with a confirmation message on success. Never echo notes or items in errors.
    - _Requirements: 7.1, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 7.10, 7.11_

- [x] 10. Checkpoint - Completion form
  - Run `npm run lint`, `npx tsc --noEmit`, `npm test` and `npm run build`. Fix any failures. Ask the user if questions arise.

- [x] 11. Health record and PDF
  - [x] 11.1 Implement `sanitiseForPdf`
    - Create `src/lib/domain/pdf-text.ts`. Keep characters that Helvetica (WinAnsi) can draw, replace all others with `?`, and replace line breaks and tabs with a space. No framework imports.
    - _Requirements: 8.5a_

  - [ ]* 11.2 Write unit tests for `sanitiseForPdf`
    - Create `src/lib/domain/pdf-text.test.ts`: plain ASCII and accented letters unchanged, emoji replaced, line breaks and tabs replaced, and the sanitised text passes `StandardFonts.Helvetica` `encodeText` without error.
    - _Requirements: 8.5a_

  - [x] 11.3 Build the health record page
    - Create `src/app/patient/record/page.tsx` listing completed consultations newest first, with doctor name, date from `starts_at`, the doctor's note and a link to the prescription when one exists. Add the empty state. Show notes as the record of truth.
    - Match Figma frames 59193:60856 and 59193:60753.
    - _Requirements: 8.1, 8.2, 8.4, 8.6, 8.9, 8.10_

  - [x] 11.4 Build the prescription detail page
    - Create `src/app/patient/record/[appointmentId]/page.tsx` showing doctor, patient, date and every item (medicine, dose, frequency, duration, instructions), with a Download PDF link. Return `notFound()` when the prescription is not the patient's own.
    - Match Figma frame "Prescription detail" (59193:60344).
    - _Requirements: 8.2, 8.3, 8.6_

  - [x] 11.5 Build the PDF route handler
    - Create `src/app/patient/record/[appointmentId]/pdf/route.ts` with a `GET` that checks the session, reads data with the RLS-scoped client, returns 404 when not found, and builds the PDF with `pdf-lib`.
    - Embed `public/brand/logo-curesync.png` with `embedPng`, use Helvetica, pass every string through `sanitiseForPdf`, and include the patient name, doctor name, date and all items.
    - Respond with `application/pdf` and `Content-Disposition: attachment; filename="prescription-YYYY-MM-DD.pdf"` using the Africa/Lagos date.
    - _Requirements: 8.5, 8.5a, 8.6_

  - [ ]* 11.6 Write tests for the PDF route
    - Mock the Supabase client. Check the content type, the filename pattern, the `%PDF` header and a 404 for a prescription that is not the caller's.
    - _Requirements: 8.5, 8.6_

- [x] 12. Checkpoint - Health record and PDF
  - Run `npm run lint`, `npx tsc --noEmit`, `npm test` and `npm run build`. Fix any failures. Ask the user if questions arise.

- [x] 13. Seed data
  - [x] 13.1 Add the second demo patient to `scripts/seed.ts`
    - Create a second patient with a fictional name and the same demo password, idempotently.
    - _Requirements: 10.1, 10.4_

  - [x] 13.2 Add the completed demo consultation to `scripts/seed.ts`
    - Upsert one past booked slot for the demo doctor and one completed appointment for the main demo patient with `starts_at` and `ends_at`, plus one consultation note and one prescription with at least two fictional items. Use stable natural keys so repeat runs leave one record of each.
    - Leave the future slots of every doctor free. Use fictional data only.
    - _Requirements: 10.2, 10.3, 10.4, 10.5, 10.6_

  - [x] 13.3 Run the seed script
    - Run `npm run seed` twice only after the user has confirmed that `0003_house_call.sql` is applied. Confirm the second run adds no duplicates. If the user has not confirmed, skip this task and say so.
    - _Requirements: 10.5_

- [x] 14. Checkpoint - Seed data
  - Run `npm run lint`, `npx tsc --noEmit` and `npm test`. Fix any failures. Ask the user if questions arise.

- [x] 15. RLS checks
  - [x] 15.1 Add appointment and record isolation checks to `scripts/check-rls.ts`
    - Check that the second demo patient cannot see the first patient's appointments, consultation notes or prescriptions.
    - Check that a doctor cannot read another doctor's appointments.
    - _Requirements: 9.12, 9.14_

  - [x] 15.2 Add write-denial checks to `scripts/check-rls.ts`
    - Check that a patient cannot insert or update a consultation note or a prescription.
    - _Requirements: 9.13_

  - [x] 15.3 Add profile visibility checks to `scripts/check-rls.ts`
    - Check that a doctor can read the full name only of patients who booked that doctor.
    - Keep the non-zero exit code and one failure line per failed check.
    - _Requirements: 9.15, 9.16_

  - [x] 15.4 Run the RLS checks
    - Run `npm run test:rls` only after the user has confirmed that the migration is applied and the seed has run. If not confirmed, skip this task and say so.
    - _Requirements: 9.12, 9.13, 9.14, 9.15, 9.16_

- [x] 16. Checkpoint - RLS checks
  - Run `npm run lint`, `npx tsc --noEmit`, `npm test` and `npm run build`. Fix any failures. Ask the user if questions arise.

- [x] 17. AI summaries (optional, build last, only after groups 1 to 16 work)
  - [x]* 17.1 Implement the AI module
    - Create `src/lib/ai/index.ts`, the only module that imports `@anthropic-ai/sdk` (install it only if it is not already a dependency, as it is named in the tech rules). Use model `claude-haiku-5-5`.
    - Export `summariseSymptoms` and `summariseNote`. Return `null` when `ANTHROPIC_API_KEY` is unset, on error, or after a 15 second timeout.
    - The prompt must restate and organise only the given text and never diagnose, name a condition, or suggest a medicine or dose. Run an output check and return `null` when it fails. Keep inputs and outputs out of logs.
    - _Requirements: 13.1, 13.2, 13.3, 13.7, 13.8, 13.9, 13.11, 13.12_

  - [x]* 17.2 Write unit tests for the AI module
    - Mock the SDK. Cover the unset key, timeout, failed output check and a clean summary.
    - _Requirements: 13.3, 13.8, 13.11_

  - [x]* 17.3 Show the pre-visit AI summary to doctors
    - On the Consult_Page or the doctor consultations list, show the summary labelled "AI summary" next to the original Symptom_Text. Hide it when the function returns `null`.
    - _Requirements: 13.4, 13.6, 13.11_

  - [x]* 17.4 Show the plain-language recap to patients
    - On the prescription or consultation view, show the recap labelled "AI summary" next to the doctor's note. When the Symptom_Text contains a Warning_Phrase, show the Emergency_Message before any AI summary.
    - _Requirements: 13.5, 13.6, 13.9, 13.10, 13.11_

- [x] 18. Final checkpoint - Ensure all tests pass
  - Run `npm run lint`, `npx tsc --noEmit`, `npm test` and `npm run build`. Ensure all tests pass, ask the user if questions arise. Suggest a commit message in the final report. Do not commit or push.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster demo build.
- The three property-based tests (3.2, 3.5 and 3.6, 7.2) are required and are not marked optional.
- Group 17 is optional as a whole.
- Each task references specific requirements for traceability.
- Property tests validate the universal properties in the design. Unit tests cover examples and edge cases.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3", "1.6"] },
    { "id": 1, "tasks": ["1.4"] },
    { "id": 2, "tasks": ["1.5"] },
    { "id": 3, "tasks": ["1.7"] },
    { "id": 4, "tasks": ["2"] },
    { "id": 5, "tasks": ["3.1", "3.4", "3.7"] },
    { "id": 6, "tasks": ["3.2", "3.3", "3.5", "3.8", "3.9"] },
    { "id": 7, "tasks": ["3.6", "3.10"] },
    { "id": 8, "tasks": ["3.11"] },
    { "id": 9, "tasks": ["4"] },
    { "id": 10, "tasks": ["5.1", "5.3", "5.4"] },
    { "id": 11, "tasks": ["5.2"] },
    { "id": 12, "tasks": ["6"] },
    { "id": 13, "tasks": ["7.1", "7.3", "7.5", "7.6"] },
    { "id": 14, "tasks": ["7.2", "7.4", "7.7"] },
    { "id": 15, "tasks": ["8"] },
    { "id": 16, "tasks": ["9.1"] },
    { "id": 17, "tasks": ["9.2", "9.3"] },
    { "id": 18, "tasks": ["10"] },
    { "id": 19, "tasks": ["11.1", "11.3", "11.4"] },
    { "id": 20, "tasks": ["11.2", "11.5"] },
    { "id": 21, "tasks": ["11.6"] },
    { "id": 22, "tasks": ["12"] },
    { "id": 23, "tasks": ["13.1"] },
    { "id": 24, "tasks": ["13.2"] },
    { "id": 25, "tasks": ["13.3"] },
    { "id": 26, "tasks": ["14"] },
    { "id": 27, "tasks": ["15.1"] },
    { "id": 28, "tasks": ["15.2"] },
    { "id": 29, "tasks": ["15.3"] },
    { "id": 30, "tasks": ["15.4"] },
    { "id": 31, "tasks": ["16"] },
    { "id": 32, "tasks": ["17.1"] },
    { "id": 33, "tasks": ["17.2", "17.3", "17.4"] },
    { "id": 34, "tasks": ["18"] }
  ]
}
```
