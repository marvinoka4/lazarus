# Requirements Document

## Introduction

Lazarus by CureSync, Kiroween 2026, Resurrection category.

This spec covers the foundation layer: sign-in, the core data model, row-level security, the doctor directory and profile, patient and doctor dashboard shells, and seed data.

Out of scope: booking, video calls, records, prescriptions, AI features, and the landing page.

## Glossary

- **Profile**: a row in the `profiles` table, linked one-to-one to an `auth.users` row, holding the user's role and full name.
- **Doctor**: a user with `role = 'doctor'` who has a matching row in the `doctors` table.
- **Verified doctor**: a doctor whose `doctors.verified` flag is true.
- **Slot**: a row in `availability_slots` giving a start and end time a doctor is available for a consultation.
- **Window**: the time range an availability filter uses, computed in Africa/Lagos time.
- **Seed**: the SQL script that inserts demo data into the database.
- **Judging period**: 16 December to 29 January, when hackathon judges can use the demo accounts.
- **Kobo**: one hundredth of a naira; consultation fees are stored in kobo as integers.

## Requirements

### 1. Authentication

#### 1.1 Patient sign-up

WHEN a visitor submits the sign-up form with a valid full name, email and password,
the system SHALL create a Supabase Auth user and SHALL NOT create the profile row in application code; a database trigger on `auth.users` creation SHALL insert the matching `profiles` row with `role = 'patient'`, and the system SHALL redirect the user to `/patient`.

#### 1.2 Doctor sign-in only

WHEN a visitor attempts to reach a sign-up path,
the system SHALL allow sign-up only for patients; doctor accounts SHALL only be created by the seed script and cannot be created through the sign-up form.

#### 1.3 Shared sign-in

WHEN a registered user submits the sign-in form with correct credentials,
the system SHALL authenticate them and redirect patients to `/patient` and doctors to `/doctor`.

#### 1.4 Wrong credentials

WHEN a user submits the sign-in form with an incorrect email or password,
the system SHALL display an inline error message and SHALL NOT redirect.

#### 1.5 No email confirmation

WHERE the Supabase Auth settings are configured as a documented setup step in the README,
the system SHALL have email confirmation switched off, so that WHEN a new patient completes sign-up, THE system SHALL activate the account immediately without requiring email confirmation.

#### 1.6 Protected patient routes

WHEN a signed-out user navigates to any path under `/patient`,
the system SHALL redirect them to `/auth/sign-in`.

#### 1.7 Protected doctor routes

WHEN a signed-out user navigates to any path under `/doctor`,
the system SHALL redirect them to `/auth/sign-in`.

#### 1.8 Sign-out

WHEN a signed-in user activates the sign-out control in the app header,
the system SHALL end the Supabase session and redirect to `/auth/sign-in`.

---

### 2. Data model

#### 2.1 Profiles table

WHEN any authenticated operation requires user metadata,
the system SHALL use a `profiles` table with columns: `id` (UUID, references `auth.users`), `role` (`patient` | `doctor`), `full_name` (text), `created_at`.

#### 2.2 Doctors table

WHEN doctor information is displayed or filtered,
the system SHALL read from a `doctors` table with columns: `id` (UUID, references `profiles.id`), `specialty` (text), `bio` (text), `years_of_experience` (integer), `consultation_fee_kobo` (integer, NGN stored as kobo), `languages` (text array), `city` (text), `verified` (boolean, default false).

#### 2.3 Availability slots table

WHEN available appointment times are displayed,
the system SHALL read from an `availability_slots` table with columns: `id` (UUID), `doctor_id` (UUID, references `doctors.id`), `start_time` (timestamptz, UTC), `end_time` (timestamptz, UTC). No booking fields are present in this spec.

#### 2.4 Migrations

WHERE schema changes are required,
the system SHALL store them in SQL migration files under `supabase/migrations`.

---

### 3. Row-level security

#### 3.1 Profiles: own row only

WHEN an authenticated user reads or writes the `profiles` table,
the system SHALL permit read and update of only the row where `profiles.id = auth.uid()`; no other rows SHALL be accessible.

#### 3.2 Profiles: no direct inserts or role changes

WHEN an authenticated user attempts to insert into the `profiles` table or to update any column other than `full_name` on their own row,
the system SHALL deny the operation; profiles are created only by the database trigger on `auth.users` creation, always with `role = 'patient'`, and users can update only their own `full_name`.

#### 3.3 Profiles: read verified doctors

WHEN an authenticated user reads the `profiles` table,
the system SHALL return the user's own row and the rows of doctors whose `doctors.verified = true`, so that doctor names can be shown in the directory and profile; no other rows SHALL be returned.

#### 3.4 Doctors: read own row

WHEN an authenticated user with `role = 'doctor'` reads the `doctors` table,
the system SHALL return the doctor's own row regardless of the `verified` flag, so that an unverified doctor can view their own details.

#### 3.5 Doctors: read verified rows for authenticated users

WHEN an authenticated user reads the `doctors` table,
the system SHALL return only rows where `doctors.verified = true` or `doctors.id = auth.uid()`; unverified doctors SHALL never be returned to other users.

#### 3.6 Doctors: doctor updates own row

WHEN an authenticated user with `role = 'doctor'` updates the `doctors` table,
the system SHALL permit the update only if `doctors.id = auth.uid()` and only for the `bio`, `languages`, `city` and `consultation_fee_kobo` columns; the `verified` flag and `id` SHALL never be updatable by a doctor. This SHALL be enforced by database constraints and policies, not only in the UI.

#### 3.7 Availability slots: authenticated read of future slots for verified doctors

WHEN an authenticated user reads `availability_slots`,
the system SHALL return only slots whose `doctor_id` belongs to a verified doctor and whose `start_time` is in the future.

#### 3.8 Availability slots: doctor manages own slots

WHEN an authenticated user with `role = 'doctor'` inserts, updates or deletes in `availability_slots`,
the system SHALL permit the operation only if `availability_slots.doctor_id = auth.uid()`.

#### 3.9 No public access

WHERE a user is not authenticated,
the system SHALL deny all reads and writes on `profiles`, `doctors` and `availability_slots`.

---

### 4. Doctor directory

#### 4.1 Verified doctors list

WHEN a signed-in patient navigates to `/patient/doctors`,
the system SHALL display a list of verified doctors fetched from the database.

#### 4.2 Specialty filter

WHEN a patient selects a specialty chip on the directory page,
the system SHALL show only doctors whose `specialty` matches the selection; selecting the active chip again SHALL clear the filter.

#### 4.3 Availability filter

WHEN a patient selects an availability option,
the system SHALL show only doctors who have at least one slot in the selected window, where only slots whose `start_time` is after the current moment count:
- "Any time": no time restriction; doctors with no upcoming slots still appear, after all doctors who have upcoming slots, labelled "No upcoming slots";
- "Today": the window runs from the current moment until 23:59 Africa/Lagos time on the current day;
- "Next 7 days": the window runs from the current moment until 23:59 Africa/Lagos time on the 7th day, counting today as day 1.

#### 4.4 Combined filters

WHEN both a specialty and an availability filter are active,
the system SHALL apply both simultaneously; a doctor must match both conditions to appear.

#### 4.5 Result sorting

WHEN the directory results are displayed,
the system SHALL sort them by the doctor's next free slot within the chosen window, earliest first, with ties broken by the doctor's full name; under "Any time", doctors with no upcoming slots appear after all doctors who have upcoming slots.

#### 4.6 Next free slot display

WHEN a doctor card is rendered in the directory,
the system SHALL display the doctor's earliest upcoming slot in Africa/Lagos time.

#### 4.7 No results state

WHEN the applied filters produce no matching doctors,
the system SHALL display an empty-state message.

#### 4.8 Unverified doctors never shown

WHEN the directory renders,
the system SHALL never display a doctor whose `verified` flag is false, regardless of filter state.

#### 4.9 Layout and style

WHEN the directory page renders,
the system SHALL use a responsive layout with specialty filter chips and an availability selector above the results, single-column on mobile and two-column grid on tablet and above, styled to the CureSync design.

---

### 5. Doctor profile

#### 5.1 Profile page

WHEN a signed-in patient navigates to `/patient/doctors/[id]`,
the system SHALL display the doctor's full name, specialty, bio, years of experience, languages, city, and consultation fee formatted in NGN.

#### 5.2 Upcoming slots

WHEN the doctor profile page renders,
the system SHALL display the doctor's upcoming availability slots in chronological order, shown in Africa/Lagos time.

#### 5.3 Book button

WHEN the doctor profile page renders,
the system SHALL show a "Book" button that is visually present but disabled, with a label indicating that booking is coming soon.

#### 5.4 Unknown doctor

WHEN a patient navigates to `/patient/doctors/[id]` for an ID that does not exist or is not verified,
the system SHALL return a 404 page.

---

### 6. Dashboard shells

#### 6.1 Patient dashboard

WHEN a signed-in patient navigates to `/patient`,
the system SHALL display an empty-state dashboard with a prompt and a link to the doctor directory, matching the CureSync empty-state design (Figma 59193:61451).

#### 6.2 Doctor dashboard

WHEN a signed-in doctor navigates to `/doctor`,
the system SHALL display a placeholder dashboard that shows the doctor's full name from their profile.

#### 6.3 App header

WHEN any page under `/patient` or `/doctor` renders,
the system SHALL show a shared app header with the CureSync logo and a sign-out button.

---

### 7. Seed data

#### 7.1 Verified doctors

WHERE the database is seeded,
the system SHALL insert 8 verified doctors spanning: General practice, Paediatrics, Obstetrics and gynaecology, Dermatology, Cardiology, and Mental health.

#### 7.2 Unverified doctor

WHERE the database is seeded,
the system SHALL insert 1 unverified doctor to verify that RLS and UI filtering exclude them.

#### 7.3 Availability slots

WHERE the database is seeded,
the system SHALL insert slots for verified doctors spread across the next 7 days in working hours (08:00 to 17:00 Africa/Lagos), with dates computed relative to seed execution time so filters always have data.

#### 7.4 Demo accounts

WHERE the database is seeded,
the system SHALL create one demo patient account and one demo doctor account with known credentials documented in the README.

#### 7.5 Fictional data only

WHERE seed data contains any personal or medical information,
all names, bios, and other details SHALL be entirely fictional.

#### 7.6 Slot top-up during judging

WHILE the judging period runs from 16 December to 29 January,
the system SHALL run a daily scheduled job, sharing the keep-alive cron from tech.md, that tops up the seeded doctors so each always has slots over the next 7 days, without creating duplicate slots.

---

### 8. Directory filtering as a pure function

#### 8.1 Pure implementation

WHERE the directory needs to filter and sort doctors,
the system SHALL implement the filtering logic as a pure function in `src/lib/domain` with no framework imports.

#### 8.2 Property-based tests

WHEN the property-based test suite runs with fast-check,
the system SHALL verify the following properties of the filtering function:
1. Every result matches the chosen specialty.
2. Every result has at least one slot in the selected window, except under "Any time".
3. No unverified doctor ever appears in the results.
4. Results are sorted by next free slot within the chosen window, earliest first, with ties broken by full name.
5. No matching verified doctor is ever left out of the results.
