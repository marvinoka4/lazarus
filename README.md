# Lazarus by CureSync

Lazarus is a Kiroween 2026 entry in the Resurrection category. It brings back two things healthcare lost: the family doctor's house call, as a video consultation, and the paper hospital card, as a health record the patient owns and can download.

Built from scratch during the hackathon. No code from the main CureSync product.

**Live demo:** https://curesync-lazarus.vercel.app (demo logins below)

## Running locally

You need a free Supabase project. The free tier is enough.

1. Create a Supabase project at [supabase.com](https://supabase.com) and note the project URL and keys from Project Settings > API.
2. Run the database migration. Open the Supabase SQL editor, paste the contents of `supabase/migrations/0001_foundation.sql`, and run it. You can also run it with the Supabase CLI if you prefer.
3. Turn off email confirmation. In the Supabase dashboard, go to Authentication, then Providers, then Email, and switch off "Confirm email". Without this, the seeded demo accounts cannot sign in.
4. Copy `.env.example` to `.env.local` and fill in these values:

   - `NEXT_PUBLIC_SUPABASE_URL`: your project URL.
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: the publishable (anon) key.
   - `SUPABASE_SERVICE_ROLE_KEY`: the service role key. The server and the seed script use it. Never ship it to the browser.
   - `CRON_SECRET`: any long random string. The keep-alive cron route checks it.

5. Install dependencies:

   ```bash
   npm install
   ```

6. Seed the demo data:

   ```bash
   npm run seed
   ```

   The script is safe to run more than once. It skips what already exists.

7. Start the dev app:

   ```bash
   npm run dev
   ```

8. Run the tests:

   ```bash
   npm test
   ```

## Demo accounts

Every demo account uses the same password: `lazarus-demo`.

For judges, start with these two:

- Patient: `demo.patient@lazarus.ng`
- Doctor: `demo.doctor@lazarus.ng`

A second patient, `demo.patient2@lazarus.ng`, is also seeded. It is used to check that one patient cannot see another patient's records.

The directory also has seven more seeded doctors, all verified, across several specialties. One further doctor, `gbenga.adesina@lazarus.ng`, is unverified on purpose. The directory filters him out, which proves the filtering works.

## Licence and pre-existing work

The code in this repository is released under the MIT Licence. It was written during Kiroween 2026.

The CureSync name, logo, brand images and visual design are the property of CureSync and are not covered by the MIT Licence. See `public/brand/NOTICE.md`.
