---
inclusion: always
---

# Product: Lazarus by CureSync

Kiroween 2026 entry, Resurrection category. It brings back two things healthcare lost: the family doctor's house call (as video consultations) and the paper hospital card (as a health record the patient owns). Built new during the hackathon, with no code from the main CureSync product. Look and feel follow CureSync (see brand.md).

Users

- Patients in Nigeria (Lagos, Abuja), mostly on phones, often on slow or patchy networks.

- Doctors who have been verified on the platform.

In scope

1. Email sign-in for patients and doctors, with seeded demo doctors marked as verified.

2. Doctor directory, filterable by specialty and availability.

3. Booking a consultation slot. A slot can never be double-booked.

4. Video consultation through an embedded third-party service. No custom video code.

5. After the consult, the doctor writes notes and a prescription, saved to the patient's record and downloadable as a PDF.

6. AI summaries: before the visit, the patient describes symptoms and the doctor sees a structured summary; after the visit, the patient gets a plain-language recap.

Out of scope: lab tests, pharmacy, insurance (HMO), in-person visits, messaging, real payments, real doctor verification, native mobile apps.

Defaults: currency NGN, time zone Africa/Lagos, British English. Judges must be able to log in with seeded demo patient and doctor accounts.
