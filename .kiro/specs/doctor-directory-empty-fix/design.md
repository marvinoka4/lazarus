# Doctor Directory Empty Fix Bugfix Design

## Overview

The doctor directory at `/patient/doctors` lists no doctors when no specialty is chosen. The page parses its search params with `directorySearchSchema`, which defaults `specialty` to `""`. It passes that value to `filterAndSortDoctors`, which only skips the specialty filter when `specialty` is `undefined`. An empty string is therefore compared with each doctor's specialty, nothing matches, and every doctor is dropped. The database queries are healthy (8 verified doctors, 494 free future slots).

A second defect sits beside it. `loadDoctors` returns `[]` when either query fails, so a real failure shows the same "No doctors match these filters." message as a genuine empty result, and nothing is logged.

The fix has two small parts:

1. In the domain function, treat an empty or whitespace-only specialty as no filter.
2. In the page, make `loadDoctors` return a result that says whether it succeeded, log only the error code and message on failure, and show "Could not load doctors. Try again." for the failed state.

No schema, migration, RLS or grant changes are needed. `/patient/doctors/[id]` is reviewed and left unchanged.

## Glossary

- **Bug_Condition (C)**: The directory filter receives a specialty that is an empty or whitespace-only string, or a directory query fails and the page reports an empty result.
- **Property (P)**: An empty or whitespace-only specialty means no specialty filter. A failed load is shown as a failure, not as an empty result.
- **Preservation**: Behaviour that must not change: non-empty specialty matching, availability windows, the genuine empty state, the doctor profile page, booking rules and RLS.
- **filterAndSortDoctors**: The pure function in `src/lib/domain/directory.ts` that drops unverified doctors, applies the specialty and availability filters, and sorts by next slot then name.
- **directorySearchSchema**: The zod schema in `src/lib/validators.ts` that parses the directory search params. It trims `specialty` and defaults it to `""`.
- **loadDoctors**: The function in `src/app/patient/doctors/page.tsx` that reads verified doctors and free future slots from Supabase and maps them to `DoctorInput[]`.
- **Failed state**: The result of `loadDoctors` when either query returns an error. It is distinct from an empty list.

## Bug Details

### Bug Condition

The bug shows in two places.

In the domain, `filterAndSortDoctors` computes `wanted = specialty?.trim().toLowerCase()`. For `""` or `"   "` this gives `""`, which is not `undefined`, so the check `wanted !== undefined && doctor.specialty.trim().toLowerCase() !== wanted` removes every doctor whose specialty is not blank.

In the page, `loadDoctors` collapses a query error into `[]`. The page cannot tell a failure from a legitimate empty list.

**Formal Specification:**
```
FUNCTION isBugCondition(input)
  INPUT: input of type { specialty: string | undefined, queryFailed: boolean }
  OUTPUT: boolean

  RETURN (input.specialty IS NOT undefined
          AND trim(input.specialty) = ""
          AND some verified doctor exists)
         OR input.queryFailed = true
END FUNCTION
```

### Examples

- Patient opens `/patient/doctors` with "All" and "Any time". `specialty` is `""`. Expected: all 8 verified doctors. Actual: "No doctors match these filters."
- `filterAndSortDoctors(doctors, { specialty: "   ", availability: "any", now })`. Expected: every verified doctor. Actual: an empty array.
- `filterAndSortDoctors(doctors, { specialty: "", availability: "next7", now })`. Expected: every verified doctor with a free slot in the next 7 days. Actual: an empty array.
- The slots query returns an error. Expected: "Could not load doctors. Try again." and one log line with the error code and message. Actual: "No doctors match these filters." and no log.
- Edge case, not a bug: `specialty: "Paediatrics"` with a matching doctor. Expected and actual: only paediatricians are listed.

## Expected Behavior

### Preservation Requirements

**Unchanged Behaviors:**
- A non-empty specialty keeps only verified doctors whose trimmed, lower-cased specialty matches exactly (3.1).
- "Today" and "Next 7 days" keep only doctors with an unbooked slot inside the Lagos-time window (3.2).
- When the queries succeed and nothing matches, the page shows "No doctors match these filters." and a "Clear filters" link if filters are active (3.3).
- `/patient/doctors/[id]` shows the doctor and free future slots, and shows the not-found page for a missing or unverified doctor (3.4).
- Booking and cancelling use the existing rules, including no double-booking (3.5).
- RLS policies, table grants, schema and migrations are untouched (3.6).

**Scope:**
All inputs that do NOT involve an empty or whitespace-only specialty, and all successful loads, are unaffected. This includes:
- Any specialty with at least one non-whitespace character.
- Any availability value.
- Any load where both queries succeed.

### Other empty-string filters

`availability` does not have the same flaw, so it is left alone.

- The domain type `AvailabilityFilter` is the union `"today" | "next7" | "any"`. An empty string cannot be passed to `filterAndSortDoctors` or `windowFor` without a type error.
- The page turns an empty `availability` param into `"any"` with `firstValue(params.availability) || "any"`. The schema then accepts only the three allowed values.
- If parsing fails, the page falls back to `{ specialty: "", availability: "any" }`. That fallback is the same empty specialty that triggers this bug, and the domain fix covers it.
- `windowFor` has no default branch, so an unexpected value would return `undefined`. That is unreachable through the typed API and the schema, so no extra guard is added (YAGNI).

`specialty` is the only filter field that is a free string, so it is the only one with this flaw.

## Hypothesized Root Cause

The root cause is confirmed by investigation, and the evidence rules out the alternatives.

1. **Empty string treated as a filter (confirmed)**: `directorySearchSchema` defaults `specialty` to `""`. `filterAndSortDoctors` only skips the filter for `undefined`. The two sides disagree about what "no filter" looks like.
   - The page already shows "All" as active when `specialty` is `""` (`active={specialty || null}`), so the page treats `""` as no filter. The domain function does not.
   - Existing domain tests pass `undefined` for no filter, so they never exercised `""`.

2. **Errors flattened into an empty list (confirmed)**: `loadDoctors` returns `[]` on error with only a comment, so the failure is invisible to the user and to the logs.

3. **Not the cause**: the database, RLS policies and both queries. Run as the demo patient they return 8 doctors and 494 free slots without error.

## Correctness Properties

Property 1: Bug Condition - Empty specialty means no filter, and failures are shown as failures

_For any_ input where the bug condition holds (isBugCondition returns true), the fixed code SHALL list every verified doctor that satisfies the availability filter when the specialty is empty or whitespace-only, and SHALL show "Could not load doctors. Try again." (and log only the error code and message) when a directory query fails, rather than the empty-result message.

**Validates: Requirements 2.1, 2.2, 2.3**

Property 2: Preservation - Non-empty specialty, availability and genuine empty results

_For any_ input where the bug condition does NOT hold (isBugCondition returns false), the fixed code SHALL produce the same result as the original code, preserving specialty matching (ignoring case and surrounding spaces), availability windows in Africa/Lagos time, the "No doctors match these filters." state with its "Clear filters" link, the doctor profile page, booking rules and RLS.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6**

## Fix Implementation

### Changes Required

Assuming our root cause analysis is correct:

**File**: `src/lib/domain/directory.ts`

**Function**: `filterAndSortDoctors`

**Specific Changes**:
1. **Normalise the specialty once**: compute `wanted` as the trimmed, lower-cased specialty, or `undefined` when it is `undefined` or empty after trimming.
   ```
   const trimmed = specialty?.trim().toLowerCase();
   const wanted = trimmed ? trimmed : undefined;
   ```
2. **Keep the rest as is**: the comparison `wanted !== undefined && doctor.specialty.trim().toLowerCase() !== wanted` stays. Verification, slot, window and sort logic do not change.
3. **Update the doc comment**: say that an empty or whitespace-only specialty is the same as no specialty.

**File**: `src/app/patient/doctors/load-doctors.ts` (new, moved out of `page.tsx`)

A Next.js page file should not export extra helpers, and the function needs to be importable by a test. The consult route already keeps its loader in a sibling `load.ts`, so this follows the existing pattern.

**Function**: `loadDoctors`

**Specific Changes**:
4. **Return a discriminated result**: `Promise<{ ok: true; doctors: DoctorInput[] } | { ok: false }>`. The `DoctorRow`, `SlotRow` types and the row mapping move with it, unchanged.
5. **Log only code and message**: when `doctorResult.error` or `slotResult.error` is set, call `console.error` once per failing query with a fixed label, `error.code` and `error.message`. Do not log `details`, `hint`, the query text, params, user id or any row data.
   ```
   console.error("Directory doctors query failed", { code, message });
   ```
   Then return `{ ok: false }`.

**File**: `src/app/patient/doctors/page.tsx`

**Specific Changes**:
6. **Import and branch on the result**: call `loadDoctors(now)`. When `ok` is false, skip filtering and render the failed state.
7. **Failed-state UI**: reuse the existing empty-state card styling, with the text "Could not load doctors. Try again." and `role="alert"`. Do not show the "Clear filters" link, since changing filters will not fix a failed read. Keep the specialty and availability controls visible so the patient can reload. Plain text, British English, no spooky elements (this screen is used during care).
8. **Keep the genuine empty state**: when `ok` is true and `entries.length === 0`, render the existing "No doctors match these filters." block and conditional "Clear filters" link exactly as before.

**Files not changed**:
- `src/lib/validators.ts`: the schema default of `""` stays. Its existing test pins that behaviour, and the page relies on it. The domain function is the right place to define what "no filter" means, because it is the pure, tested rule.
- `src/app/patient/doctors/[id]/page.tsx`: reviewed, see below.
- Migrations, RLS policies and grants.

### Confirming `/patient/doctors/[id]` is unaffected

The profile page does not use `directorySearchSchema` or `filterAndSortDoctors`. It reads one doctor with `.eq("id", id).eq("verified", true).maybeSingle()` and the free future slots with `.eq("doctor_id", doctor.id)`, `.eq("booked", false)` and `.gte("start_time", ...)`. There is no string filter that can be empty, so the bug condition cannot occur there. It has a related weakness: it ignores query errors, so a failed doctor read shows the not-found page, and a failed slots read shows no slots. That is outside this bugfix (requirement 3.4 says to keep the not-found behaviour), so it is noted here and not changed.

## Testing Strategy

### Validation Approach

First, write tests that fail on the unfixed code to confirm the root cause. Then apply the fix and check that those tests pass and that the preservation tests still pass. Tests sit next to the code: `name.test.ts` for unit tests, `name.prop.test.ts` for fast-check tests. Demo data in tests is fictional.

### Exploratory Bug Condition Checking

**Goal**: Surface counterexamples that demonstrate the bug BEFORE implementing the fix. Confirm or refute the root cause analysis. If we refute, we will need to re-hypothesize.

**Test Plan**: Call `filterAndSortDoctors` with empty and whitespace-only specialties and assert that verified doctors are returned. Mock `createClient` to return an error and assert that the result is the failed state. Run these on the UNFIXED code to observe failures.

**Test Cases**:
1. **Empty specialty**: `specialty: ""`, `availability: "any"`, three verified doctors. Expect three entries (will fail on unfixed code).
2. **Whitespace specialty**: `specialty: "   "` and `"\t\n"`. Expect all verified doctors (will fail on unfixed code).
3. **Empty specialty with a window**: `specialty: ""`, `availability: "next7"`. Expect only doctors with a free slot in the window (will fail on unfixed code).
4. **Query failure**: the doctors query returns `{ error: { code: "42501", message: "..." } }`. Expect `{ ok: false }` (will fail on unfixed code, which returns `[]`).

**Expected Counterexamples**:
- `filterAndSortDoctors` returns `[]` for `specialty: ""` and `"   "`.
- `loadDoctors` returns `[]` for a failed query, which cannot be told apart from an empty directory.
- Possible causes: the `undefined`-only check on `wanted`, and the error branch returning `[]`. Both match the hypothesis.

### Fix Checking

**Goal**: Verify that for all inputs where the bug condition holds, the fixed function produces the expected behavior.

**Pseudocode:**
```
FOR ALL input WHERE isBugCondition(input) DO
  result := fixedFunction(input)
  ASSERT expectedBehavior(result)
END FOR
```

where `expectedBehavior` for a blank specialty is: the result equals the result of the same call with `specialty: undefined`. For a failed query it is: the result is `{ ok: false }` and nothing but the code and message was logged.

### Preservation Checking

**Goal**: Verify that for all inputs where the bug condition does NOT hold, the fixed function produces the same result as the original function.

**Pseudocode:**
```
FOR ALL input WHERE NOT isBugCondition(input) DO
  ASSERT originalFunction(input) = fixedFunction(input)
END FOR
```

**Testing Approach**: Property-based testing is recommended for preservation checking because:
- It generates many test cases automatically across the input domain
- It catches edge cases that manual unit tests might miss
- It provides strong guarantees that behavior is unchanged for all non-buggy inputs

**Test Plan**: The existing properties in `src/lib/domain/directory.prop.test.ts` already cover non-empty specialty matching with random casing, the availability windows and the sort order. Run them unchanged on the fixed code as the preservation check. Observe on the unfixed code that they pass first.

**Test Cases**:
1. **Specialty matching**: a chosen specialty in any casing, with padding spaces, keeps exactly the matching verified doctors, as before.
2. **Availability windows**: "today" and "next7" keep only doctors with an unbooked slot in the window, as before.
3. **Genuine empty result**: a specialty that no doctor has returns `[]` from the domain function, and a successful load with an empty list renders "No doctors match these filters.".

### Unit Tests

In `src/lib/domain/directory.test.ts` (new file, as `directory.prop.test.ts` is the only test there today):
- Empty string, whitespace-only string (spaces, tabs, newlines) and `undefined` specialty all return the same entries.
- A padded, mixed-case specialty such as `"  paediatrics "` still matches exactly.
- An unknown specialty returns `[]`.
- Unverified doctors are excluded with a blank specialty.
- A doctor whose own specialty is blank is listed with a blank filter and not listed for a non-empty filter.

In `src/app/patient/doctors/load-doctors.test.ts` (new), with `@/lib/supabase/server` mocked via `vi.mock` as the existing action tests do:
- Both queries succeed: returns `{ ok: true, doctors }` with the slots grouped under the right doctor.
- The doctors query fails: returns `{ ok: false }`.
- The slots query fails: returns `{ ok: false }`.
- On failure, a spy on `console.error` is called with only the error code and message. The test passes an error object that also carries `details` and `hint` strings and asserts that neither appears in any logged argument.
- Both queries succeed with no rows: returns `{ ok: true, doctors: [] }`, which is the genuine empty case and is not the failed state.

Rendering the async server page in Vitest is not practical in this setup (it needs a Supabase session and `connection()`). The distinction between the two messages is covered through the loader result: `ok: false` and `ok: true` with an empty list are different values, and the page branches on `ok` only. The two messages are checked manually, see Integration Tests.

### Property-Based Tests

Add to `src/lib/domain/directory.prop.test.ts` (reusing its existing arbitraries and the 100-run minimum):
- **Blank specialty equals no filter**: for random doctors, random availability and a specialty drawn from a blank-string arbitrary (`fc.stringMatching(/^\s*$/)`, plus spaces, tabs and newlines), the result equals the result with `specialty: undefined`. Validates Property 1.
- **Blank specialty keeps every verified doctor under "any"**: the ids returned are exactly the ids of the verified doctors. Validates Property 1.
- **Padding is ignored**: for a chosen specialty with random padding whitespace and casing, the result equals the result for the plain specialty. Validates Property 2.
- **Non-blank specialty never lists a non-matching doctor**: every returned entry matches the trimmed, lower-cased specialty. Validates Property 2.
- **Loader result**: for random combinations of (doctors error, slots error) where at least one is set, `loadDoctors` returns `{ ok: false }`, and where neither is set it returns `{ ok: true }`. This uses `fc.record` of optional error objects with random code and message strings. Validates Property 1.

### Integration Tests

Manual checks against the local app (the dev server is run by the user, `npm run dev`):
- Sign in as the demo patient and open `/patient/doctors`. All 8 verified doctors are listed, ordered by next slot then name.
- Choose a specialty chip. Only matching doctors are listed. Choose "Today" and "Next 7 days". Only doctors with a slot in the window are listed.
- Pick a specialty and window with no match. "No doctors match these filters." and "Clear filters" appear.
- Temporarily make a query fail (for example with an invalid column in a local copy, then revert). "Could not load doctors. Try again." appears, "Clear filters" does not, and the server log shows only a code and a message.
- Open `/patient/doctors/[id]` for a verified doctor (details and slots show), then for a made-up id (not-found page).
- Book a slot and confirm it cannot be booked twice.
