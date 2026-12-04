# Requirements Document

## Introduction

House call is the core care flow of Lazarus by CureSync. A patient books a doctor, both join a video consultation, and the doctor's notes and prescription are saved to a health record that the patient owns and can download.

This spec builds on the finished foundation spec (`.kiro/specs/foundation`). It reuses the `profiles`, `doctors` and `availability_slots` tables, the Supabase clients in `src/lib/supabase`, the shared components, and the domain module in `src/lib/domain`.

Requirements 1 to 12 are the core scope. Requirement 13 (AI summaries) is optional and is built last, only after requirements 1 to 12 work.

Every database change is a new migration file under `supabase/migrations`. The project owner applies each migration in the Supabase SQL editor before any code runs against the database.

Out of scope: payments, in-person visits, lab tests, pharmacy, messaging, profile editing, and the landing page.

## Glossary

- **System**: the Lazarus web application, including its server code and its Supabase database.
- **Patient**: a signed-in user whose profile has `role = 'patient'`.
- **Doctor**: a signed-in user whose profile has `role = 'doctor'` and who has a row in `doctors`.
- **Slot**: a row in `availability_slots`.
- **Free_Slot**: a Slot whose `booked` flag is false and whose start time is in the future.
- **Appointment**: a row in `appointments` linking one Patient, one Doctor and one Slot, with a status of `booked`, `cancelled` or `completed`. It also holds `starts_at` and `ends_at` (copied from the Slot when the Appointment is created) and `daily_room_name` (empty until a Daily_Room is stored).
- **Admin_Client**: the Supabase client in `src/lib/supabase/admin.ts`, which uses the service role key and bypasses row level security.
- **App_Header**: the shared header component in `src/components/app-header.tsx`.
- **Active_Appointment**: an Appointment whose status is `booked` or `completed`.
- **Booking_Function**: the security definer database function that creates an Appointment and marks its Slot as booked.
- **Cancel_Function**: the security definer database function that cancels an Appointment and frees its Slot.
- **Complete_Function**: the security definer database function that saves the consultation notes and prescription and marks an Appointment completed.
- **Symptom_Text**: the short free-text description of symptoms that a Patient enters when booking.
- **Emergency_Check**: the pure function in `src/lib/domain` that tests Symptom_Text for emergency warning signs.
- **Warning_Phrase**: a phrase in the Emergency_Check list, for example chest pain, trouble breathing, heavy bleeding, signs of stroke, or thoughts of self-harm.
- **Emergency_Message**: the message telling the Patient to call 112 or go to the nearest emergency department.
- **Consult_Page**: the page at `/consult/[appointmentId]`.
- **Room_Access_Rule**: the pure function in `src/lib/domain` that decides whether a user may join the video room of an Appointment.
- **Daily_Room**: a private Daily video room created for one Appointment.
- **Meeting_Token**: a Daily token issued by the System to one participant of one Daily_Room.
- **Consultation_Note**: the notes a Doctor writes for a completed Appointment.
- **Prescription**: a record created by a Doctor for a completed Appointment, made up of one or more Prescription_Items.
- **Prescription_Item**: one line of a Prescription with medicine, dose, how often, how long, and instructions.
- **Health_Record**: the Patient's own list of completed consultations, Consultation_Notes and Prescriptions at `/patient/record`.
- **Booking_Model**: the pure function model in `src/lib/domain` that applies book and cancel attempts to a set of Slots and Appointments, used by the property-based tests.
- **RLS_Check**: the script `scripts/check-rls.ts`, run with `npm run test:rls`.
- **AI_Summary**: text produced through `src/lib/ai` that restates and organises what a Patient or Doctor wrote, always labelled as an AI summary.
- **Kobo**: one hundredth of a naira. Fees are stored in kobo.

## Requirements

### Requirement 1: Booking a consultation

**User Story:** As a patient, I want to pick a free slot on a doctor's profile, describe my symptoms and confirm, so that I have a consultation booked.

Figma frames: "Book appointment / Virtual" (59193:56998) and "Booking confirmed" (59707:14692).

#### Acceptance Criteria

1. WHEN a Patient opens a verified Doctor's profile, THE System SHALL list that Doctor's Free_Slots and SHALL omit every Slot whose `booked` flag is true.
2. WHEN a Patient selects a Free_Slot, THE System SHALL show a booking form with a Symptom_Text field, the Doctor's consultation fee in naira, and a note that no payment is taken in this demo.
3. WHEN a Patient confirms the booking form with a Free_Slot and a Symptom_Text of 1 to 1000 characters, THE System SHALL call the Booking_Function.
4. THE Booking_Function SHALL reject a caller whose profile role is not `patient`, and SHALL create one Appointment with status `booked` for the calling Patient and set the `booked` flag of the Slot to true in one transaction.
5. THE Booking_Function SHALL copy the start time and the end time of the Slot onto the Appointment as `starts_at` and `ends_at`.
6. THE System SHALL read every displayed or checked appointment time from the Appointment (`starts_at`, `ends_at`) and SHALL NOT read it from `availability_slots`, because row level security lets a Patient read only future Slots.
7. THE System SHALL enforce, with a partial unique index on `appointments (slot_id)` for Active_Appointments, that a Slot never has two Active_Appointments.
8. IF a Patient confirms a booking for a Slot that is already booked, THEN THE System SHALL reject the booking, keep the existing Appointment unchanged, and show the Patient a message that the slot is no longer free.
9. THE System SHALL allow only the Booking_Function and the Cancel_Function to change the `booked` flag of a Slot, so that no direct update by an authenticated user changes that column.
10. WHEN the Booking_Function succeeds, THE System SHALL show a booking confirmation with the Doctor's name, the Appointment's `starts_at` in Africa/Lagos time, and a link to `/patient/appointments`.
11. IF the Symptom_Text is empty or longer than 1000 characters, THEN THE System SHALL reject the booking at the server boundary with a validation message and create no Appointment.
12. THE Booking_Function SHALL reject a Slot that belongs to an unverified Doctor or that starts in the past.

### Requirement 2: Directory and filter use free slots only

**User Story:** As a patient, I want the doctor directory to show only slots I can actually book, so that I do not pick a slot that is gone.

#### Acceptance Criteria

1. WHEN the doctor directory is shown, THE System SHALL omit every Slot whose `booked` flag is true.
2. THE foundation filter function `filterAndSortDoctors` SHALL count only Free_Slots when it computes the next slot and when it applies an availability filter.
3. WHEN a Doctor has no Free_Slot inside the chosen availability window, THE System SHALL apply the same filter result that the foundation applies to a Doctor with no Slot.
4. WHEN a Slot becomes booked, THE System SHALL stop showing that Slot in the directory and on the profile on the next page load.
5. WHEN a Slot is freed by cancellation and its start time is still in the future, THE System SHALL show that Slot again in the directory and on the profile.

### Requirement 3: Cancelling a booking

**User Story:** As a patient, I want to cancel an appointment before it starts, so that the slot is free for someone else.

#### Acceptance Criteria

1. WHEN a Patient cancels an Appointment with status `booked` whose `starts_at` is in the future, THE Cancel_Function SHALL set the Appointment status to `cancelled` and set the `booked` flag of the Slot to false in one transaction.
2. IF a Patient tries to cancel an Appointment whose `starts_at` has passed, THEN THE Cancel_Function SHALL reject the request and leave the Appointment unchanged.
3. IF a Patient tries to cancel an Appointment that is not theirs, THEN THE Cancel_Function SHALL reject the request and leave the Appointment unchanged.
4. IF a Patient tries to cancel an Appointment whose status is `cancelled` or `completed`, THEN THE Cancel_Function SHALL reject the request and leave the Appointment unchanged.
5. WHEN an Appointment is cancelled, THE System SHALL allow a new Appointment to be created for the same Slot.

### Requirement 4: Emergency check before booking

**User Story:** As a patient, I want to be told straight away if my symptoms sound like an emergency, so that I get urgent help first.

#### Acceptance Criteria

1. THE Emergency_Check SHALL accept a Symptom_Text and return whether the text contains at least one Warning_Phrase, and which Warning_Phrases were found.
2. THE Emergency_Check SHALL match Warning_Phrases without regard to letter case and regardless of the text before or after the phrase.
3. THE Emergency_Check SHALL include Warning_Phrases for chest pain, trouble breathing, heavy bleeding, signs of stroke, and thoughts of self-harm, with common wordings for each.
4. WHEN a Patient confirms the booking form and the Emergency_Check finds a Warning_Phrase, THE System SHALL show the Emergency_Message before creating the Appointment.
5. THE Emergency_Message SHALL tell the Patient to call 112 or go to the nearest emergency department.
6. WHEN the Emergency_Message is shown, THE System SHALL offer a Continue booking action and a Cancel action.
7. WHEN the Patient chooses Continue booking after the Emergency_Message, THE System SHALL call the Booking_Function with the same Symptom_Text.
8. THE Emergency_Check SHALL contain no framework imports and no side effects.
9. THE System SHALL keep Symptom_Text out of logs, URLs, analytics and error messages.

### Requirement 5: Appointment lists

**User Story:** As a patient or doctor, I want to see my appointments, so that I know what is coming up and what has happened.

#### Acceptance Criteria

1. WHEN a Patient opens `/patient/appointments`, THE System SHALL always show an Upcoming section listing the Patient's Appointments with status `booked`, and SHALL show a Past section when there are past Appointments.
2. THE System SHALL show, for each Appointment in the Patient list, the Doctor's name, specialty, the Appointment's `starts_at` in Africa/Lagos time, and status.
3. WHILE an Appointment has status `booked`, THE System SHALL show a Join action on the Patient list, regardless of the Appointment's `starts_at`.
4. WHILE an Appointment has status `booked` AND its `starts_at` is in the future, THE System SHALL show a Cancel action on the Patient list.
5. WHEN a Patient has no upcoming Appointments, THE System SHALL show "No upcoming appointments" in the Upcoming section, with a Find a doctor link to the doctor directory.
6. WHEN a Doctor opens `/doctor`, THE System SHALL list the Doctor's consultations for today and the upcoming days, in order of the Appointment's `starts_at`, each with the Patient's full name and Symptom_Text.
7. WHILE an Appointment has status `booked`, THE System SHALL show a Join action on the Doctor list.
8. THE System SHALL allow a Doctor to read the full name of Patients who have an Appointment with that Doctor, and no other Patient's profile.
9. WHEN a Doctor has no upcoming consultations, THE System SHALL show an empty state.
10. THE System SHALL redirect a signed-out user who opens `/patient/appointments` to `/auth/sign-in`.

### Requirement 6: Video consultation

**User Story:** As a patient or doctor, I want to join a video consultation from the appointment, so that we can talk face to face.

Figma frames: "Call / Green room" (59930:23433) and "Call" (59930:23342).

#### Acceptance Criteria

1. THE Consult_Page SHALL embed Daily Prebuilt and SHALL contain no custom video code.
2. THE Room_Access_Rule SHALL allow a user to join only WHEN the user is the Patient or the Doctor of the Appointment AND the Appointment status is `booked`.
3. THE Room_Access_Rule SHALL deny every other user, and SHALL deny every user WHEN the Appointment status is `cancelled` or `completed`.
4. WHEN a user opens the Consult_Page, THE System SHALL check the Room_Access_Rule on the server before it creates any Daily_Room or Meeting_Token.
5. IF the Room_Access_Rule denies access, THEN THE System SHALL show a not-found page and SHALL NOT reveal whether the Appointment exists.
6. WHEN the Room_Access_Rule allows a user and the `daily_room_name` of the Appointment is empty, THE System SHALL store a room name on the Appointment on the server, using the Admin_Client, with a conditional update that applies only WHERE `daily_room_name` is still empty, and SHALL create a private Daily_Room with that name that expires at 2027-02-01T00:00:00Z (unix 1801440000), so that it lasts through 31 January 2027.
7. WHEN a permitted user opens the Consult_Page and the `daily_room_name` of the Appointment is not empty, THE System SHALL fetch that Daily_Room from the Daily API and reuse it, and IF the Daily API reports that the room does not exist, THEN THE System SHALL create it again with the same name.
8. IF the conditional update of `daily_room_name` changes no row because another user stored a room name first, THEN THE System SHALL read the stored room name and use that Daily_Room for the user, so that two users who join at the same moment end up with exactly one Daily_Room.
8a. THE System SHALL take the Daily_Room URL from the Daily API response and SHALL NOT build it from a fixed subdomain.
9. THE System SHALL issue each permitted user a separate Meeting_Token for that Daily_Room, with an expiry no later than 2 hours after issue, and SHALL mark the Doctor's token as owner.
10. THE System SHALL read `DAILY_API_KEY` only on the server and SHALL send only the room URL and the Meeting_Token to the browser.
11. THE System SHALL allow a permitted user to join at any time while the Appointment status is `booked`, regardless of the Appointment's `starts_at`, so that judges can try the call straight away.
12. THE Consult_Page SHALL show a green room step before the call, with the Doctor's name and a Join call action.
13. IF the Daily API request fails, THEN THE System SHALL show a message that the call could not start, with a Try again action, and SHALL NOT include health data in the message.
14. WHILE the user is the Doctor of the Appointment, THE Consult_Page SHALL show a link to the completion form from Requirement 7.

### Requirement 7: Completing a consultation

**User Story:** As a doctor, I want to write my notes and prescription after the call, so that they are saved to the patient's record.

#### Acceptance Criteria

1. WHEN a Doctor opens the completion form for an Appointment of that Doctor with status `booked`, THE System SHALL show a notes field and a list of Prescription_Items with an Add item action.
2. THE System SHALL require each Prescription_Item to have a medicine, a dose, a frequency, a duration and an instructions field, each 1 to 200 characters.
3. THE System SHALL require Consultation_Note text of 1 to 5000 characters.
4. THE System SHALL allow a Doctor to save a consultation with notes and zero or more Prescription_Items.
5. WHEN the Doctor saves the form, THE Complete_Function SHALL store the Consultation_Note, store the Prescription with its Prescription_Items when at least one item is given, and set the Appointment status to `completed`, all in one transaction.
6. IF the caller of the Complete_Function is not the Doctor of the Appointment, THEN THE Complete_Function SHALL reject the request and store nothing.
7. IF the Appointment status is not `booked`, THEN THE Complete_Function SHALL reject the request and store nothing.
8. THE System SHALL allow only a Doctor to create a Prescription, and SHALL reject a Prescription created by a Patient.
9. THE System SHALL validate the completion form input with zod at the server boundary before it calls the Complete_Function.
10. WHEN the Complete_Function succeeds, THE System SHALL redirect the Doctor to `/doctor` with a confirmation message.
11. THE System SHALL keep notes and Prescription_Items out of logs, URLs, analytics and error messages.

### Requirement 8: Patient health record

**User Story:** As a patient, I want my past consultations and prescriptions in one place that I own, so that I can read and keep them.

Figma frames: "Health Record / Overview" (59193:60856), empty state (59193:60753), "Prescription detail" (59193:60344).

#### Acceptance Criteria

1. WHEN a Patient opens `/patient/record`, THE System SHALL show a patient header with initials avatar and name, summary cards for Appointments (the next one, or "None booked") and Prescriptions (count and last prescribed date), and then list the Patient's completed consultations, newest first, each with the Doctor's name, the date from the Appointment's `starts_at`, and the Doctor's Consultation_Note.
2. WHEN the consultation has a Prescription, THE System SHALL show the Prescription in the list and link to a Prescription detail view.
3. THE Prescription detail view SHALL show the Doctor, the Patient, the date from the Appointment's `starts_at`, and every Prescription_Item with medicine, dose, frequency, duration and instructions.
4. WHEN a Patient has no completed consultations, THE System SHALL show the empty state.
5. WHEN a Patient activates Download PDF on a Prescription, THE System SHALL download a real `.pdf` file named `prescription-YYYY-MM-DD.pdf` (the date is the Appointment's `starts_at` in Africa/Lagos), containing the CureSync logo, the Patient's name, the Doctor's name, that date, and every Prescription_Item.
5a. THE System SHALL replace any character that the PDF font cannot draw with a `?`, so that unusual text never stops the download.
6. THE System SHALL allow a Patient to read only that Patient's own Consultation_Notes and Prescriptions, enforced by row level security.
7. THE System SHALL allow a Doctor to read only the Consultation_Notes and Prescriptions that the Doctor wrote.
8. THE System SHALL NOT allow any user to update or delete a Consultation_Note or Prescription after it is saved.
9. THE System SHALL show Consultation_Notes as the record of truth, and SHALL NOT merge AI_Summary text into them.
10. THE System SHALL redirect a signed-out user who opens `/patient/record` to `/auth/sign-in`.

### Requirement 9: Database access control and migrations

**User Story:** As the project owner, I want every new table locked down in the database, so that no patient or doctor can read data they should not see.

#### Acceptance Criteria

1. THE System SHALL add each database change as a new migration file under `supabase/migrations`, numbered after `0002_service_role_grants.sql`.
2. THE System SHALL enable row level security and define explicit policies on each new table: `appointments`, `consultation_notes`, `prescriptions` and `prescription_items`.
3. THE System SHALL grant `select`, `insert`, `update` and `delete` on each new table to `service_role`, grant `authenticated` only the privileges its policies need, and grant `anon` nothing.
4. THE System SHALL allow a Patient to read only Appointments where `patient_id` is that Patient.
5. THE System SHALL allow a Doctor to read only Appointments where `doctor_id` is that Doctor.
6. THE System SHALL deny direct insert, update and delete on `appointments` to authenticated users, so that changes happen only through the Booking_Function, the Cancel_Function and the Complete_Function.
7. THE System SHALL deny direct insert, update and delete on `consultation_notes`, `prescriptions` and `prescription_items` to authenticated users, so that changes happen only through the Complete_Function.
8. THE System SHALL restrict the Booking_Function, the Cancel_Function and the Complete_Function to the `authenticated` role, with `execute` revoked from `public` and `anon`.
9. THE System SHALL set `search_path` explicitly on each security definer function and derive the caller from `auth.uid()`, not from a function argument.
10. THE System SHALL remove the `booked` column from the update privileges of `authenticated` on `availability_slots`.
11. THE System SHALL prevent a Doctor from deleting a Slot that has an Active_Appointment.
12. THE RLS_Check SHALL confirm that a second demo Patient cannot see the first demo Patient's Appointments, Consultation_Notes or Prescriptions.
13. THE RLS_Check SHALL confirm that a Patient cannot insert or update a Consultation_Note or a Prescription.
14. THE RLS_Check SHALL confirm that a Doctor cannot read Appointments that belong to another Doctor.
15. THE RLS_Check SHALL confirm that a Doctor can read the full name only of Patients who booked that Doctor.
16. THE RLS_Check SHALL exit with a non-zero code and print a failure line for each failed check, as it does for the foundation checks.
17. THE System SHALL use the Admin_Client only in server code, and only to store `daily_room_name` on an Appointment after the Room_Access_Rule has allowed the user, apart from the existing seed and check scripts.
18. THE System SHALL keep the service role key out of any code that runs in the browser.

### Requirement 10: Seed data

**User Story:** As a judge, I want the demo accounts to have data already, so that the record is not empty when I sign in.

#### Acceptance Criteria

1. THE seed script SHALL create a second demo Patient with a fictional name, using the same demo password as the other demo accounts.
2. THE seed script SHALL create one completed past Appointment between the main demo Patient and the demo Doctor, on a past Slot whose `booked` flag is true, with `starts_at` and `ends_at` set on the Appointment.
3. THE seed script SHALL create a Consultation_Note and a Prescription with at least two Prescription_Items for that completed Appointment.
4. THE seed script SHALL contain only fictional data.
5. WHEN the seed script runs more than once, THE seed script SHALL leave one completed demo Appointment, one Consultation_Note and one Prescription for the main demo Patient.
6. THE seed script SHALL leave the existing future Slots of every Doctor free.

### Requirement 11: Property-based tests

**User Story:** As the project owner, I want property-based tests on the booking, emergency and access rules, so that the rules that matter most are checked on many inputs.

#### Acceptance Criteria

1. THE System SHALL include a fast-check property test for the Booking_Model, in `name.prop.test.ts` next to the code, covering any sequence of book and cancel attempts.
2. FOR ALL sequences of book and cancel attempts, THE Booking_Model SHALL leave no Slot with more than one Active_Appointment.
3. FOR ALL sequences of book and cancel attempts, THE Booking_Model SHALL leave a Slot free after the cancellation of the only Active_Appointment on that Slot.
4. THE System SHALL include a fast-check property test for the Emergency_Check.
5. FOR ALL texts that contain a listed Warning_Phrase in any letter case, surrounded by any other text, THE Emergency_Check SHALL flag the text.
6. THE System SHALL include a fast-check property test for the Room_Access_Rule.
7. FOR ALL combinations of user, Patient, Doctor and Appointment status, THE Room_Access_Rule SHALL allow access only WHEN the user is the Patient or the Doctor of the Appointment AND the status is `booked`.
8. THE System SHALL keep the Booking_Model, the Emergency_Check and the Room_Access_Rule as pure functions in `src/lib/domain` with no framework imports.

### Requirement 12: Navigation

**User Story:** As a patient or doctor, I want links to my main pages in the header, so that I can move around the app without typing addresses.

#### Acceptance Criteria

1. WHILE a Patient is signed in, THE App_Header SHALL show links to Find doctors (`/patient/doctors`), My appointments (`/patient/appointments`) and Health record (`/patient/record`).
2. WHILE a Doctor is signed in, THE App_Header SHALL show a link to Consultations (`/doctor`).
3. WHEN the current page is the target of a header link or is below that target's path, THE App_Header SHALL mark that link with `aria-current="page"` and show it highlighted.
4. THE App_Header SHALL show no more than one link with `aria-current="page"` at a time.
5. WHILE the viewport is 360 pixels wide or more, THE App_Header SHALL keep every link reachable without horizontal page scrolling.
6. WHILE the viewport is narrower than 768 pixels, THE System SHALL hide the header links and show a bottom tab bar instead, styled after Figma "Navigation" (3360:93715).
7. WHILE a Patient is signed in on a viewport narrower than 768 pixels, THE tab bar SHALL show Home (`/patient`), Find doctors (`/patient/doctors`), Appointments (`/patient/appointments`) and Record (`/patient/record`).
8. WHILE a Doctor is signed in on a viewport narrower than 768 pixels, THE tab bar SHALL show Home (`/doctor`).
9. THE tab bar SHALL mark the current tab with `aria-current="page"` and show it in brand teal, with no more than one current tab at a time. Home SHALL be current only on its own page.
10. WHILE the viewport is narrower than 768 pixels, THE App_Header SHALL show only the logo and an icon-only sign-out button that has the accessible name "Sign out".

### Requirement 13: AI summaries (optional, build last)

**Optional.** Build this requirement only after requirements 1 to 12 work. If time runs short, leave it out. Nothing in requirements 1 to 12 depends on it.

**User Story:** As a doctor, I want a structured summary of the patient's symptoms before the visit, and as a patient, I want a plain-language recap of the doctor's notes after the visit, so that both of us understand the consultation more easily.

#### Acceptance Criteria

1. THE System SHALL call the AI model only from the module `src/lib/ai`, using the Anthropic API through `@anthropic-ai/sdk` with the model named in the tech steering rules.
2. THE System SHALL read `ANTHROPIC_API_KEY` only on the server.
3. IF `ANTHROPIC_API_KEY` is not set, THEN THE System SHALL hide every AI_Summary feature and SHALL show no error.
4. WHERE AI credentials are configured, THE System SHALL show a Doctor a structured pre-visit AI_Summary of the Symptom_Text on the Doctor's consultation list or on the Consult_Page.
5. WHERE AI credentials are configured, THE System SHALL show a Patient a plain-language recap of the Doctor's Consultation_Note on the Patient's Prescription or consultation view.
6. THE System SHALL label every AI_Summary with the text "AI summary" next to the summary.
7. THE System SHALL instruct the AI model to restate and organise only what the Patient or Doctor wrote.
8. THE System SHALL NOT present any AI_Summary that diagnoses, names a likely condition, or suggests a medicine or dose, and SHALL discard and hide an AI_Summary that fails the output check.
9. THE System SHALL NOT allow the AI model to create or edit a Prescription or a Consultation_Note.
10. THE System SHALL NOT show the Emergency_Message on the health record. The emergency check happens at booking time (Requirement 4), and an urgent banner on a record opened days later would alarm the Patient. The recap on the health record restates the Doctor's note and never shows Symptom_Text.
11. IF the AI request fails or times out after 15 seconds, THEN THE System SHALL hide the AI_Summary and SHALL continue to show the original text.
12. THE System SHALL keep Symptom_Text, notes and AI_Summary text out of logs, URLs, analytics and error messages.
