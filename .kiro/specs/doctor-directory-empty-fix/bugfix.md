# Bugfix Requirements Document

## Introduction

Signed in as the demo patient, `/patient/doctors` shows "No doctors match these filters." with "All" and "Any time" selected, so no doctors are listed. Other patient pages work, so sign-in and the database are fine.

Investigation found that the database and both directory queries are not the cause. Run as the demo patient against the live project, the queries return 8 verified doctors and 494 free future slots with no error. The page receives that data and still renders no doctors. With no specialty chosen, the page passes an empty string as the specialty filter. The directory filter treats an empty string as a real filter and drops every doctor, because no specialty equals an empty string.

Two further problems sit beside the main defect. When either directory query fails, the page quietly returns no doctors and shows the same "No doctors match these filters." text, which hides the real cause. The doctor profile page (`/patient/doctors/[id]`) uses a similar query. It was checked and is not affected by the empty-string filter, but it should be confirmed as part of the fix.

## Bug Analysis

### Current Behavior (Defect)

1.1 WHEN a patient opens the doctor directory with no specialty selected (All) and any availability THEN the system shows "No doctors match these filters." and lists no doctors, although verified doctors exist and the queries succeed

1.2 WHEN the directory filter receives an empty or whitespace-only specialty THEN the system treats it as a specialty to match exactly and removes every doctor

1.3 WHEN either directory query (doctors or availability slots) returns an error THEN the system returns an empty list without recording the error and shows "No doctors match these filters."

### Expected Behavior (Correct)

2.1 WHEN a patient opens the doctor directory with no specialty selected (All) and any availability THEN the system SHALL list every verified doctor, ordered by next free slot and then name

2.2 WHEN the directory filter receives an empty or whitespace-only specialty THEN the system SHALL treat it as no specialty filter

2.3 WHEN either directory query returns an error THEN the system SHALL log only the error code and message (never health data) and SHALL show "Could not load doctors. Try again." instead of the empty-result message

### Unchanged Behavior (Regression Prevention)

3.1 WHEN a patient selects a specialty that has matching doctors THEN the system SHALL CONTINUE TO list only verified doctors whose specialty matches, ignoring case and surrounding spaces

3.2 WHEN a patient selects "Today" or "Next 7 days" THEN the system SHALL CONTINUE TO list only doctors with an unbooked slot inside that window in Africa/Lagos time

3.3 WHEN the queries succeed and no doctor matches the chosen filters THEN the system SHALL CONTINUE TO show "No doctors match these filters." with a "Clear filters" link when filters are active

3.4 WHEN a patient opens a verified doctor's profile at `/patient/doctors/[id]` THEN the system SHALL CONTINUE TO show the doctor's details and their free future slots, and SHALL CONTINUE TO show the not-found page for a missing or unverified doctor

3.5 WHEN a patient books or cancels a slot THEN the system SHALL CONTINUE TO apply the existing booking rules, including that a slot can never be double-booked

3.6 WHEN a signed-in user reads doctors, profiles or availability slots THEN the system SHALL CONTINUE TO enforce the existing row level security policies and table grants, with no change to the database schema or migrations
