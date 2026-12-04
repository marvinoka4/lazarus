# Bugfix Requirements Document

## Introduction

After a patient books a slot on a doctor's page (`/patient/doctors/[id]`), the page stays on the confirmation screen and keeps showing the old slot list. A second booking with the same doctor only works after a manual page refresh. Other pages that depend on the same data also go stale: the doctor directory (`/patient/doctors`) does not reflect the new booking, and cancelling on `/patient/appointments` does not reliably update the list or free the slot on the doctor pages without a manual refresh.

Booking rules are not part of this bug. A slot can never be double-booked, and those rules stay as they are. The fix refreshes data after a Server Action using the approach in the Next.js docs shipped in `node_modules/next/dist/docs` (for example `revalidatePath` or `refresh`), and gives the confirmation screen a way back to the slot list.

## Bug Analysis

### Current Behavior (Defect)

1.1 WHEN a patient books a slot successfully on `/patient/doctors/[id]` THEN the system keeps the booked slot in the visible slot list until the page is refreshed manually.

1.2 WHEN a patient has booked a slot and the confirmation is showing THEN the system offers no way to return to the slot list, so the confirmation state stays in place until the page is refreshed manually.

1.3 WHEN a patient wants to book another slot with the same doctor straight after a booking THEN the system cannot show a fresh booking form until the patient refreshes the page manually.

1.4 WHEN a patient books a slot and then opens the doctor directory (`/patient/doctors`) THEN the system shows availability that does not reflect the new booking.

1.5 WHEN a patient cancels an appointment on `/patient/appointments` THEN the system does not reliably update the appointments list without a manual refresh.

1.6 WHEN a patient cancels an appointment THEN the freed slot does not reliably appear again on the doctor's page (`/patient/doctors/[id]`) or in the directory without a manual refresh.

### Expected Behavior (Correct)

2.1 WHEN a patient books a slot successfully THEN the system SHALL refresh the doctor's page data so the slot just booked is no longer in the slot list.

2.2 WHEN a booking succeeds THEN the system SHALL show the confirmation with a "Book another slot" action that returns the patient to the slot list.

2.3 WHEN a patient chooses "Book another slot" THEN the system SHALL show the booking form with the refreshed slot list, no slot selected and an empty symptom field, without a manual page refresh.

2.4 WHEN a patient books a slot successfully THEN the system SHALL refresh the doctor directory data so that `/patient/doctors` reflects the booking (for example, the doctor's availability).

2.5 WHEN a patient cancels an appointment successfully THEN the system SHALL update the list on `/patient/appointments` without a manual refresh.

2.6 WHEN a patient cancels an appointment successfully THEN the system SHALL free the slot so it appears again on the doctor's page and in the directory without a manual refresh.

2.7 WHEN data is refreshed after booking or cancelling THEN the system SHALL use the Next.js refresh approach documented in `node_modules/next/dist/docs`, and SHALL keep health data (including symptom text) out of logs, URLs and error messages.

### Unchanged Behavior (Regression Prevention)

3.1 WHEN two patients try to book the same slot, or a patient tries to book a slot that is already booked, in the past, or belongs to an unverified doctor THEN the system SHALL CONTINUE TO reject the booking with the existing error messages, and a slot SHALL CONTINUE TO never be double-booked.

3.2 WHEN a booking input fails validation (missing slot, empty symptoms, or symptoms over 1000 characters) THEN the system SHALL CONTINUE TO show the existing field errors and keep the entered text.

3.3 WHEN a patient describes emergency warning signs in the symptom text THEN the system SHALL CONTINUE TO show the 112 emergency message before the booking is submitted.

3.4 WHEN a booking succeeds THEN the system SHALL CONTINUE TO show the doctor's name, the Lagos start time and a "View my appointments" link, and SHALL CONTINUE TO leave the symptom text off the confirmation screen.

3.5 WHEN a booking or cancellation fails THEN the system SHALL CONTINUE TO show the existing error message, and SHALL CONTINUE TO leave the page and data as they were.

3.6 WHEN a patient cancels an appointment that has already started, is not booked, or does not exist THEN the system SHALL CONTINUE TO reject the cancellation with the existing error messages.

3.7 WHEN a doctor has no free slots THEN the system SHALL CONTINUE TO show "No upcoming slots right now. Check back soon."

3.8 WHEN a patient browses the directory with specialty and availability filters THEN the system SHALL CONTINUE TO filter and sort doctors as before.

3.9 WHEN a patient views records or appointments THEN the system SHALL CONTINUE TO show only that patient's own data, enforced by row level security.
