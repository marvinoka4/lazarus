# Implementation Plan

- [x] 1. Write bug condition exploration test
  - **Property 1: Bug Condition** - Successful bookings and cancellations refresh every affected page
  - **CRITICAL**: This test MUST FAIL on unfixed code. Failure confirms the bug exists.
  - **DO NOT attempt to fix the test or the code when it fails**
  - **NOTE**: This test encodes the expected behaviour. It will validate the fix when it passes after implementation.
  - **GOAL**: Surface counterexamples that show the bug exists
  - **Scoped PBT Approach**: The bug is deterministic, so scope the property to the concrete failing cases: a successful booking (any doctor id) and a successful cancellation (any appointment id)
  - Put the tests next to the actions: `src/app/patient/doctors/[id]/actions.test.ts` and `src/app/patient/appointments/actions.test.ts`. Use `vi.mock` for `next/cache` and `@/lib/supabase/server`, with a successful RPC result. Record the `revalidatePath` calls. Vitest runs in the `node` environment.
  - Add `src/lib/domain/booking-form-state.test.ts`, asserting that `resetForm()` returns a blank form with `booked: null`, `slotId: ""` and `symptomText: ""`
  - Bug condition (from design): `isBugCondition(input)` where `input.succeeded` and either (`kind = "book"` and `/patient/doctors` is not refreshed, or the confirmation has no way back) or (`kind = "cancel"` and `/patient/doctors/[id]` or `/patient/doctors` is not refreshed)
  - Assert the expected behaviour (from design): after a booking, `revalidatePath` is called for `/patient/doctors/<id>`, `/patient/doctors` and `/patient/appointments`. After a cancellation, it is called for `/patient/appointments`, `/patient/doctors/[id]` with type `"page"`, and `/patient/doctors`.
  - Assert that no symptom text appears in the returned value, any `revalidatePath` argument or `console` output
  - Run the tests on UNFIXED code
  - **EXPECTED OUTCOME**: Tests FAIL. This is correct and proves the bug exists.
  - Document the counterexamples found. For example: only `/patient/doctors/<id>` is recorded after a booking, only `/patient/appointments` after a cancellation, and `resetForm` does not exist.
  - Mark the task complete when the tests are written, run, and the failure is documented
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7_

- [x] 2. Write preservation property tests (BEFORE implementing fix)
  - **Property 2: Preservation** - Booking rules and unaffected behaviour are unchanged
  - **IMPORTANT**: Follow the observation-first methodology
  - Observe on UNFIXED code: a booking that fails with each known RPC error code returns its existing message and `revalidatePath` is not called
  - Observe on UNFIXED code: a cancellation that fails with each known error code returns its existing message and `revalidatePath` is not called
  - Observe on UNFIXED code: invalid booking input (missing slot, empty symptoms, symptoms over 1000 characters) returns the existing field errors and nothing is refreshed. A non-UUID appointment id is rejected the same way.
  - Write property-based tests with fast-check (in the same action test files, or `*.prop.test.ts` beside them):
    - For any random unknown RPC error code string, the action returns `ok: false` and calls `revalidatePath` zero times
    - For any random invalid booking input, the result is the same as observed and nothing is refreshed
    - For any random non-UUID id, the cancel action rejects it and nothing is refreshed
    - For any symptom text, the text does not appear in the returned value or in `console` output
  - Confirm the existing `src/lib/domain/booking-model.prop.test.ts` passes unchanged. This shows the booking rules were not touched.
  - Non-bug condition (from design): any input where no booking or cancellation succeeded
  - Run the tests on UNFIXED code
  - **EXPECTED OUTCOME**: Tests PASS. This confirms the baseline behaviour to preserve.
  - Mark the task complete when the tests are written, run, and passing on unfixed code
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9_

- [x] 3. Fix for stale data after booking and cancelling, and the confirmation screen with no way back

  - [x] 3.1 Add the pure refresh targets function
    - Create `src/lib/domain/refresh-targets.ts` with no framework imports
    - Export `RefreshTarget = { path: string; type?: "page" | "layout" }` and `MutationEvent = { kind: "book"; doctorId: string } | { kind: "cancel" }`
    - `refreshTargetsFor({ kind: "book", doctorId })` returns `/patient/doctors/<doctorId>`, `/patient/doctors` and `/patient/appointments`
    - `refreshTargetsFor({ kind: "cancel" })` returns `/patient/appointments`, `/patient/doctors/[id]` with type `"page"`, and `/patient/doctors`
    - Return a fresh array with no duplicates on each call
    - Add `refresh-targets.test.ts` (exact lists) and `refresh-targets.prop.test.ts` (any doctor id: contains all three paths, no duplicates, repeatable)
    - _Bug_Condition: isBugCondition(input) where a successful book or cancel does not refresh every affected path_
    - _Expected_Behavior: expectedBehavior(result) from design_
    - _Preservation: Preservation Requirements from design_
    - _Requirements: 2.1, 2.4, 2.5, 2.6, 2.7_

  - [x] 3.2 Refresh every target in the two Server Actions
    - In `src/app/patient/doctors/[id]/actions.ts`, replace the single `revalidatePath` call in `bookAppointmentAction` with a loop over `refreshTargetsFor({ kind: "book", doctorId: booked.doctor_id })`
    - In `src/app/patient/appointments/actions.ts`, replace the single `revalidatePath` call in `cancelAppointmentAction` with a loop over `refreshTargetsFor({ kind: "cancel" })`
    - Before editing, read the revalidation guide in `node_modules/next/dist/docs` and follow it. Pass the `type` argument for the dynamic route pattern. Do not use `refresh()`.
    - Call `revalidatePath` only after the RPC succeeds, so failures refresh nothing
    - Leave validation, error mapping, return shapes and symptom handling as they are. Do not log or return symptom text.
    - _Bug_Condition: isBugCondition(input) where input.kind is "book" or "cancel" and input.succeeded_
    - _Expected_Behavior: expectedBehavior(result) from design_
    - _Preservation: Preservation Requirements from design_
    - _Requirements: 2.1, 2.4, 2.5, 2.6, 2.7, 3.1, 3.5, 3.6_

  - [x] 3.3 Add the pure form reset helpers
    - Create `src/lib/domain/booking-form-state.ts` with no framework imports
    - Define `BookingFormState` with `slotId`, `symptomText`, `showEmergency`, `error`, `fieldErrors` and `booked`
    - `initialFormState()` returns `slotId: ""`, `symptomText: ""`, `showEmergency: false`, `error: null`, `fieldErrors: {}` and `booked: null`
    - `resetForm()` returns the same blank value
    - Add `booking-form-state.test.ts` and `booking-form-state.prop.test.ts` (for any form state, `resetForm()` is blank and never carries over symptom text)
    - _Bug_Condition: isBugCondition(input) where the confirmation has no way back to the form_
    - _Expected_Behavior: expectedBehavior(result) from design_
    - _Preservation: Preservation Requirements from design_
    - _Requirements: 2.2, 2.3_

  - [x] 3.4 Add "Book another slot" to the confirmation screen
    - In `src/app/patient/doctors/[id]/booking-form.tsx`, give `BookingConfirmation` an `onBookAnother` prop and a "Book another slot" button above "View my appointments"
    - Use the outline style, 50px height and a touch target of at least 44px, matching the existing UI primitives
    - In `BookingForm`, pass a handler that applies `resetForm()` to all form state (slot, symptom text, emergency flag, errors, `booked`)
    - Move focus to the "Choose a time" legend when the form returns
    - Keep the confirmation contents (doctor name, Lagos start time, "View my appointments" link), keep symptom text off the confirmation, keep the emergency message and keep "No upcoming slots right now. Check back soon."
    - Use British English and no em dashes in any UI text
    - _Bug_Condition: isBugCondition(input) where confirmationHasNoWayBack(input)_
    - _Expected_Behavior: expectedBehavior(result) from design_
    - _Preservation: Preservation Requirements from design_
    - _Requirements: 2.2, 2.3, 3.2, 3.3, 3.4, 3.7_

  - [x] 3.5 Verify bug condition exploration test now passes
    - **Property 1: Expected Behavior** - Successful bookings and cancellations refresh every affected page
    - **IMPORTANT**: Re-run the SAME tests from task 1. Do NOT write new tests.
    - The tests from task 1 encode the expected behaviour. When they pass, the expected behaviour is satisfied.
    - Run the bug condition exploration tests from task 1
    - **EXPECTED OUTCOME**: Tests PASS (confirms the bug is fixed)
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7_

  - [x] 3.6 Verify preservation tests still pass
    - **Property 2: Preservation** - Booking rules and unaffected behaviour are unchanged
    - **IMPORTANT**: Re-run the SAME tests from task 2. Do NOT write new tests.
    - Run the preservation property tests from task 2, and `booking-model.prop.test.ts`
    - **EXPECTED OUTCOME**: Tests PASS (confirms no regressions)
    - Confirm all tests still pass after the fix
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9_

- [x] 4. Final checks
  - [x] 4.1 Run the test suite
    - Run `npm test` and confirm every test passes
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9_

  - [x] 4.2 Run the linter
    - Run `npm run lint` and fix any errors in the changed files
    - _Requirements: 2.7_

  - [x] 4.3 Run the production build
    - Run `npm run build` and confirm it completes with no type errors (TypeScript strict mode)
    - _Requirements: 2.7_

  - [x] 4.4 Manual check and wrap-up
    - If a database is available, run `npm run test:rls` to confirm RLS is unchanged
    - On the running app, check: book a slot, then "Book another slot" shows a blank form without the booked slot. The directory shows the new availability. Cancelling updates the list and the slot reappears on the doctor page and in the directory. Booking the last free slot shows "No upcoming slots right now. Check back soon." Two sessions booking the same slot still give "This slot is no longer free."
    - Do not run `git commit` or `git push`. Suggest a commit message to the user instead.
    - Ask the user if questions arise.
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 3.1_
