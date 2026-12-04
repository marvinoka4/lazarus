# Booking Refresh Fix Bugfix Design

## Overview

After a patient books or cancels, the data shown on screen is out of date until the page is refreshed by hand. There are two separate causes.

1. **Too few pages are refreshed.** `bookAppointmentAction` refreshes only the doctor's page. It does not refresh the directory (`/patient/doctors`). `cancelAppointmentAction` refreshes only `/patient/appointments`. It does not refresh the doctor's page or the directory, so the freed slot does not reappear.
2. **The confirmation screen cannot be left.** `BookingForm` keeps the `booked` value in client state. Once it is set, the form returns `BookingConfirmation` and nothing ever clears it. The server refresh may deliver a new slot list, but the patient never sees it.

The fix has two parts:

- A small pure function in `src/lib/domain` decides which paths each mutation must refresh. The two Server Actions call `revalidatePath` for each path it returns.
- `BookingConfirmation` gets a "Book another slot" button. It clears the confirmation and resets the form (no slot selected, empty symptom text, no errors).

The approach follows the Next.js docs in `node_modules/next/dist/docs`:

- `revalidatePath` can be called from a Server Function. The docs say it updates the UI straight away if the affected path is on screen. It also marks other previously visited pages as needing a fresh load.
- `refresh()` only refreshes the client router. It does not touch the cache of other pages, so it cannot fix the directory or the doctor page after a cancellation. It is not used.
- A dynamic route needs the `type` argument when the path is a pattern, for example `revalidatePath("/patient/doctors/[id]", "page")`.

Booking rules are not changed. The `book_appointment` and `cancel_appointment` database functions, the zod schemas, the error messages and the RLS policies stay as they are.

## Glossary

- **Bug_Condition (C)**: A booking or cancellation succeeds, and a page that shows the affected slot data is not refreshed, or the confirmation screen has no way back to the form.
- **Property (P)**: After a successful booking or cancellation, every affected page shows current data, and the patient can start a new booking from the confirmation screen without a manual refresh.
- **Preservation**: Booking rules, validation, error messages, the emergency message, the confirmation contents and the directory filters. All of these must behave exactly as before.
- **bookAppointmentAction**: Server Action in `src/app/patient/doctors/[id]/actions.ts`. Validates input, calls the `book_appointment` RPC and returns the result.
- **cancelAppointmentAction**: Server Action in `src/app/patient/appointments/actions.ts`. Validates the id, calls the `cancel_appointment` RPC and returns the result.
- **BookingForm / BookingConfirmation**: Client components in `src/app/patient/doctors/[id]/booking-form.tsx`. `BookingForm` holds the form state and the `booked` value.
- **RefreshTarget**: A route to refresh, as `{ path, type? }`. This is the argument pair for `revalidatePath`.
- **refreshTargetsFor**: New pure function in `src/lib/domain/refresh-targets.ts`. Takes a mutation event and returns the list of RefreshTargets.
- **initialFormState / resetForm**: New pure helpers in `src/lib/domain/booking-form-state.ts` that define a blank booking form.

## Bug Details

### Bug Condition

The bug shows up in two places.

- **Server side.** A booking succeeds but `/patient/doctors` is not refreshed. A cancellation succeeds but `/patient/doctors/[id]` and `/patient/doctors` are not refreshed. The cancel action also does not give the doctor page a way to be matched, because it does not know the doctor's id.
- **Client side.** A booking succeeds, `booked` is set, and there is no control that sets it back to `null`.

**Formal Specification:**

```
FUNCTION isBugCondition(input)
  INPUT: input of type MutationEvent
         { kind: "book" | "cancel", succeeded: boolean, doctorId: string }
  OUTPUT: boolean

  IF NOT input.succeeded THEN RETURN false

  RETURN
    ( input.kind = "book"
      AND ( "/patient/doctors" NOT IN refreshedPaths(input)
            OR confirmationHasNoWayBack(input) ) )
    OR
    ( input.kind = "cancel"
      AND ( "/patient/doctors/[id]" NOT IN refreshedPaths(input)
            OR "/patient/doctors" NOT IN refreshedPaths(input) ) )
END FUNCTION
```

Here `refreshedPaths(input)` is the set of paths the current action passes to `revalidatePath`. For the unfixed code it is `{ "/patient/doctors/<id>" }` after a booking and `{ "/patient/appointments" }` after a cancellation. `confirmationHasNoWayBack` is true when the confirmation screen has no control that clears `booked`.

### Examples

- A patient books the 10:00 slot with Dr A. The confirmation shows. The patient taps "View my appointments", then goes back to the doctor's page. The 10:00 slot still appears in the list (1.1, 1.3).
- The same patient is on the confirmation screen and wants a second slot. There is no button, so the only way is a manual refresh (1.2, 1.3).
- After the booking, the patient opens `/patient/doctors`. The doctor card still shows the old availability (1.4).
- The patient cancels the 10:00 booking on `/patient/appointments`. Whether the list updates depends on the cache. The doctor page and directory still hide the freed slot (1.5, 1.6).
- Edge case: a booking fails because the slot is already taken. No page is refreshed, the error is shown and the form keeps what the patient typed (3.5).
- Edge case: a cancellation fails because the appointment has started. Nothing is refreshed and the existing message is shown (3.6).

## Expected Behavior

### Preservation Requirements

**Unchanged Behaviors:**

- A slot is never double-booked. Already booked, past and unverified-doctor slots are rejected with the existing messages (3.1).
- Field errors for a missing slot, empty symptoms and symptoms over 1000 characters are shown as before, and the typed text is kept (3.2).
- The 112 emergency message appears before a booking is submitted when the symptom text has warning signs (3.3).
- The confirmation still shows the doctor's name, the Lagos start time and a "View my appointments" link. It still leaves the symptom text off the screen (3.4).
- A failed booking or cancellation shows the existing message and changes nothing on the page or in the data (3.5, 3.6).
- "No upcoming slots right now. Check back soon." still shows when there are no free slots (3.7).
- Directory filtering and sorting are unchanged (3.8).
- Patients still see only their own data, enforced by RLS (3.9).

**Scope:**

All inputs where no booking or cancellation has succeeded are unaffected. This includes:

- Failed or rejected bookings and cancellations.
- Form edits, validation and the emergency check before submission.
- Page loads and directory filter changes.
- Doctor-side pages and actions.

## Hypothesized Root Cause

1. **Incomplete refresh list in `bookAppointmentAction`.** It calls `revalidatePath` for the doctor page only. The directory also reads `availability_slots` where `booked = false`, so it needs refreshing too. (Confirmed by reading the file.)

2. **Incomplete refresh list in `cancelAppointmentAction`.** It refreshes `/patient/appointments` only. A cancelled appointment frees a slot, which both the doctor page and the directory read. (Confirmed by reading the file.)

3. **No exit from the confirmation state.** `BookingForm` sets `booked` on success and returns `BookingConfirmation` while it is set. No code path clears it. A server refresh passes new `slots` props, but React keeps the `booked` state, so the screen does not change. (Confirmed by reading the file.)

4. **Stale form state if the form is reused.** If the fix cleared only `booked`, the old `slotId` could still point at the slot just booked, and the old symptom text would still be in the field. The reset must clear all form state, not only `booked`. (Likely, to be checked by the unit tests.)

5. **Cancel action has no doctor id.** `cancel_appointment` takes only the appointment id, and the action does not read the doctor. The fix therefore uses the route pattern `/patient/doctors/[id]` with type `"page"`, so no extra database read is needed. (Design choice, not a defect in itself.)

## Correctness Properties

Property 1: Bug Condition - Successful bookings and cancellations refresh every affected page

_For any_ mutation event where the bug condition holds (isBugCondition returns true), the fixed code SHALL refresh the doctor page, the directory and, after a cancellation, the appointments list. After a booking, `BookingConfirmation` SHALL offer "Book another slot". Choosing it SHALL show the form with no slot selected, an empty symptom field, no errors and the refreshed slot list.

**Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7**

Property 2: Preservation - Booking rules and unaffected behaviour are unchanged

_For any_ input where the bug condition does NOT hold (isBugCondition returns false), the fixed code SHALL produce the same result as the original code. A failed booking or cancellation SHALL refresh nothing and return the same error as before. Validation, the emergency message, the confirmation contents, the empty-slots message and directory filtering SHALL be unchanged. No booking SHALL ever double-book a slot.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9**

## Fix Implementation

### Changes Required

Assuming the root cause analysis is correct:

**File**: `src/lib/domain/refresh-targets.ts` (new, pure, no framework imports)

**Function**: `refreshTargetsFor(event)`

**Specific Changes**:

1. **Define the targets.** Export `RefreshTarget = { path: string; type?: "page" | "layout" }` and `MutationEvent = { kind: "book"; doctorId: string } | { kind: "cancel" }`.
2. **Booking targets.** For `book`, return `{ path: "/patient/doctors/<doctorId>" }`, `{ path: "/patient/doctors" }` and `{ path: "/patient/appointments" }`. The last one keeps the list correct if the patient returns to it.
3. **Cancellation targets.** For `cancel`, return `{ path: "/patient/appointments" }`, `{ path: "/patient/doctors/[id]", type: "page" }` and `{ path: "/patient/doctors" }`.
4. **Return a fresh array** with no duplicates each time, so callers cannot change shared state.

**File**: `src/app/patient/doctors/[id]/actions.ts`

**Function**: `bookAppointmentAction`

**Specific Changes**:

1. Replace the single `revalidatePath` call with a loop over `refreshTargetsFor({ kind: "book", doctorId: booked.doctor_id })`.
2. Keep the call after the RPC succeeds and nowhere else, so failures refresh nothing.
3. Leave the validation, error mapping, return shape and the symptom-text handling as they are. The symptom text is not logged or returned.

**File**: `src/app/patient/appointments/actions.ts`

**Function**: `cancelAppointmentAction`

**Specific Changes**:

1. Replace the single `revalidatePath` call with a loop over `refreshTargetsFor({ kind: "cancel" })`.
2. Keep the call after the RPC succeeds only.
3. `refresh()` is not added. The docs describe it as a client router refresh only, and it does not invalidate other pages.

**File**: `src/lib/domain/booking-form-state.ts` (new, pure)

**Functions**: `initialFormState()`, `resetForm()`

**Specific Changes**:

1. Define `BookingFormState` with `slotId`, `symptomText`, `showEmergency`, `error`, `fieldErrors` and `booked`.
2. `initialFormState()` returns `slotId: ""`, `symptomText: ""`, `showEmergency: false`, `error: null`, `fieldErrors: {}` and `booked: null`.
3. `resetForm()` returns the same value, so the "Book another slot" handler has one place to call.

**File**: `src/app/patient/doctors/[id]/booking-form.tsx`

**Components**: `BookingConfirmation`, `BookingForm`

**Specific Changes**:

1. `BookingConfirmation` takes an `onBookAnother` prop and shows a "Book another slot" button above "View my appointments". It uses a secondary (outline) style, is 50px tall and keeps a touch target of at least 44px.
2. `BookingForm` passes a handler that applies `resetForm()` to all its state values. The new slot list arrives through the `slots` prop after the server refresh.
3. If the new `slots` prop is empty, the form already shows "No upcoming slots right now. Check back soon." No change is needed there.
4. The confirmation contents, the focus on the heading and the symptom-text rule stay the same. Focus moves to the "Choose a time" legend when the form returns, so keyboard and screen reader users are not left behind.

**Files not changed**: the SQL migrations, `src/lib/validators.ts`, `src/lib/domain/booking-model.ts`, RLS policies and the directory filter code.

## Testing Strategy

### Validation Approach

The strategy has two phases. First, write tests that fail on the unfixed code and show the bug. Then check that they pass after the fix and that preserved behaviour has not moved. Tests use Vitest. fast-check is used where inputs can vary. The test environment is `node`, so browser interaction is covered by pure state helpers and a manual check, not by DOM tests. No new dependency is added.

### Exploratory Bug Condition Checking

**Goal**: Show the bug before the fix, and confirm or refute the root cause.

**Test Plan**: Mock `next/cache` and `@/lib/supabase/server` with `vi.mock`, call each Server Action with a successful RPC result, and record the `revalidatePath` calls. Run these on the unfixed code.

**Test Cases**:

1. **Booking refreshes the directory**: after a successful booking, expect `revalidatePath("/patient/doctors")` (will fail on unfixed code).
2. **Cancel refreshes the doctor page**: after a successful cancellation, expect `revalidatePath("/patient/doctors/[id]", "page")` (will fail on unfixed code).
3. **Cancel refreshes the directory**: expect `revalidatePath("/patient/doctors")` (will fail on unfixed code).
4. **Reset helper exists**: `resetForm()` returns a blank form with `booked: null` (will fail on unfixed code, as it does not exist).

**Expected Counterexamples**:

- Only `/patient/doctors/<id>` is recorded after a booking, and only `/patient/appointments` after a cancellation.
- Possible causes: incomplete refresh list, no exit from the confirmation state, state reset only partly applied.

### Fix Checking

**Goal**: For all inputs where the bug condition holds, the fixed code gives the expected behaviour.

**Pseudocode:**

```
FOR ALL input WHERE isBugCondition(input) DO
  result := fixedAction(input)
  ASSERT expectedBehavior(result)
END FOR

FUNCTION expectedBehavior(result)
  RETURN "/patient/doctors" IN result.refreshed
     AND ( result.kind = "book"
             => ("/patient/doctors/" + result.doctorId) IN result.refreshed )
     AND ( result.kind = "cancel"
             => "/patient/appointments" IN result.refreshed
                AND ("/patient/doctors/[id]", "page") IN result.refreshed )
     AND NO symptom text IN result.logs, result.urls, result.errors
END FUNCTION
```

### Preservation Checking

**Goal**: For all inputs where the bug condition does NOT hold, the fixed code gives the same result as the original.

**Pseudocode:**

```
FOR ALL input WHERE NOT isBugCondition(input) DO
  ASSERT originalAction(input) = fixedAction(input)
END FOR
```

**Testing Approach**: Property-based testing suits preservation checking. It generates many inputs, finds edge cases that hand-written examples miss and gives a strong guarantee that failures still refresh nothing.

**Test Plan**: Observe the unfixed actions with failing RPC results and invalid input. Record the returned values. Write tests that assert the same values after the fix, and that `revalidatePath` is never called.

**Test Cases**:

1. **Failed booking**: for each known error code and for random unknown codes, the message is the same as before and `revalidatePath` is not called.
2. **Failed cancellation**: same check for the cancel action.
3. **Invalid input**: for random invalid booking input (missing slot, empty or over-long symptoms) and random non-UUID ids, the result is the same and nothing is refreshed.
4. **Booking rules model**: the existing `booking-model.prop.test.ts` still passes unchanged, which shows the rules were not touched.

### Unit Tests

- `refresh-targets.test.ts`: the exact list for `book` and for `cancel`, with a sample doctor id.
- `booking-form-state.test.ts`: `initialFormState()` and `resetForm()` give a blank form.
- `actions` tests with mocked Supabase: a successful booking returns the same `{ ok, startsAt, doctorName }` shape and calls `revalidatePath` for each target. A successful cancellation does the same.
- Failure tests: each known error code gives its existing message and no refresh.

### Property-Based Tests

- `refresh-targets.prop.test.ts`: for any doctor id string, `refreshTargetsFor({ kind: "book", doctorId })` contains the doctor page, the directory and the appointments page, has no duplicates, and is the same on repeated calls.
- For `cancel`, the result always contains the appointments page, the doctor page pattern with type `"page"` and the directory.
- `booking-form-state.prop.test.ts`: for any form state, `resetForm()` returns the same blank state and has `booked: null`, `slotId: ""` and `symptomText: ""`. The symptom text is never carried over.
- Action preservation: for any random error code string from the RPC, the action returns `ok: false` and calls `revalidatePath` zero times. For any booking input that fails the zod schema, the same holds.
- Privacy: for any symptom text, the text does not appear in the returned value, in any `revalidatePath` argument or in `console` output (spied on).

### Integration Tests

- Manual check on the running app, since DOM tests are not set up: book a slot, confirm that the slot is gone after "Book another slot", that the form is blank, and that the directory shows the new availability.
- Manual check: cancel the booking, confirm that the list updates and that the slot reappears on the doctor page and in the directory.
- Manual check: book the last free slot and confirm "No upcoming slots right now. Check back soon." appears after "Book another slot".
- Manual check: use two browser sessions to book the same slot. The second patient still sees "This slot is no longer free." and no double booking is created.
- Existing checks: run `npm test` and `npm run test:rls` to confirm the booking model and RLS are unchanged.
