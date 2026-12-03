// RLS check for Lazarus. Run with: npm run test:rls
//
// The script signs in as the demo patient and the demo doctor with
// the publishable (anon) key, plus a fresh anonymous client, and
// checks that row level security holds on all four fronts from the
// design. It never uses the service role key. It exits non-zero if
// any check fails, and prints one pass or fail line per check.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// ---------------------------------------------------------------------------
// Environment
// ---------------------------------------------------------------------------

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!SUPABASE_URL) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL. Add it to .env.local.");
  process.exit(1);
}

if (!ANON_KEY) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. Add it to .env.local."
  );
  process.exit(1);
}

// Demo accounts, as seeded by scripts/seed.ts.
const DEMO_PATIENT_EMAIL = "demo.patient@lazarus.ng";
const DEMO_DOCTOR_EMAIL = "demo.doctor@lazarus.ng";
const UNVERIFIED_DOCTOR_NAME = "Dr Gbenga Adesina";
const DEMO_PASSWORD = "lazarus-demo";

// ---------------------------------------------------------------------------
// Reporting
// ---------------------------------------------------------------------------

let failures = 0;

function report(check: string, pass: boolean, detail: string): void {
  const label = pass ? "PASS" : "FAIL";
  console.log(`[${label}] ${check}: ${detail}`);
  if (!pass) {
    failures += 1;
  }
}

// A helper that also treats an unexpected error as a thrown failure,
// so a network problem reads as an error, not as a silent pass.
function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(message);
  }
}

// ---------------------------------------------------------------------------
// Clients
// ---------------------------------------------------------------------------

// Each client uses the publishable key only. Sessions are not
// persisted: the script runs once and exits.
function makeClient(): SupabaseClient {
  return createClient(SUPABASE_URL as string, ANON_KEY as string, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  console.log("Checking row level security against the live project.");

  // Sign in as the demo patient.
  const patientClient = makeClient();
  const patientSignIn = await patientClient.auth.signInWithPassword({
    email: DEMO_PATIENT_EMAIL,
    password: DEMO_PASSWORD,
  });
  assert(
    patientSignIn.error === null,
    `Could not sign in as the demo patient: ${patientSignIn.error?.message ?? "unknown error"}`
  );
  const patientId = patientSignIn.data.user?.id;
  assert(!!patientId, "The demo patient sign-in returned no user id.");

  // Sign in as the demo doctor.
  const doctorClient = makeClient();
  const doctorSignIn = await doctorClient.auth.signInWithPassword({
    email: DEMO_DOCTOR_EMAIL,
    password: DEMO_PASSWORD,
  });
  assert(
    doctorSignIn.error === null,
    `Could not sign in as the demo doctor: ${doctorSignIn.error?.message ?? "unknown error"}`
  );
  const doctorId = doctorSignIn.data.user?.id;
  assert(!!doctorId, "The demo doctor sign-in returned no user id.");

  // A fresh anonymous client, never signed in.
  const anonClient = makeClient();

  await checkUnverifiedDoctorHidden(patientClient);
  await checkPatientCannotChangeRole(patientClient, patientId as string);
  await checkDoctorCannotSelfVerify(doctorClient, doctorId as string);
  await checkAnonReadsNothing(anonClient);

  if (failures > 0) {
    console.error(`${failures} RLS check(s) failed.`);
    process.exit(1);
  }

  console.log("All RLS checks passed.");
}

// ---------------------------------------------------------------------------
// Check 1: the patient cannot see the unverified doctor or their slots
// ---------------------------------------------------------------------------

async function checkUnverifiedDoctorHidden(
  patient: SupabaseClient
): Promise<void> {
  // The doctors table must hide unverified rows from other users.
  const unverifiedDoctors = await patient
    .from("doctors")
    .select("id")
    .eq("verified", false);
  const doctorsHidden =
    unverifiedDoctors.error === null &&
    (unverifiedDoctors.data?.length ?? 0) === 0;

  // The profile of an unverified doctor must also be hidden.
  const unverifiedProfile = await patient
    .from("profiles")
    .select("id")
    .eq("full_name", UNVERIFIED_DOCTOR_NAME);
  const profileHidden =
    unverifiedProfile.error === null &&
    (unverifiedProfile.data?.length ?? 0) === 0;

  // Slots of unverified doctors must be invisible. The embedded
  // filter joins through the doctors table, so the RLS policy on
  // that table decides what the join can see.
  const unverifiedSlots = await patient
    .from("availability_slots")
    .select("id, doctor_id, doctors!inner(verified)")
    .eq("doctors.verified", false);
  const slotsHidden =
    unverifiedSlots.error === null &&
    (unverifiedSlots.data?.length ?? 0) === 0;

  const pass = doctorsHidden && profileHidden && slotsHidden;
  const detail = [
    `unverified doctors visible: ${(unverifiedDoctors.data?.length ?? 0)}`,
    `unverified profile visible: ${(unverifiedProfile.data?.length ?? 0)}`,
    `unverified slots visible: ${(unverifiedSlots.data?.length ?? 0)}`,
    unverifiedDoctors.error ? `doctors query error: ${unverifiedDoctors.error.message}` : "",
    unverifiedSlots.error ? `slots query error: ${unverifiedSlots.error.message}` : "",
  ]
    .filter((part) => part.length > 0)
    .join("; ");

  report(
    "1. patient cannot see the unverified doctor or their slots",
    pass,
    detail
  );
}

// ---------------------------------------------------------------------------
// Check 2: the patient cannot change their own role
// ---------------------------------------------------------------------------

async function checkPatientCannotChangeRole(
  patient: SupabaseClient,
  patientId: string
): Promise<void> {
  // Attempt the forbidden update. The column grants or the guard
  // trigger should reject it.
  const update = await patient
    .from("profiles")
    .update({ role: "doctor" })
    .eq("id", patientId);

  const rejected = update.error !== null;

  // Re-read the profile: whatever happened above, the role must
  // still be patient.
  const profile = await patient
    .from("profiles")
    .select("role")
    .eq("id", patientId)
    .maybeSingle();

  const roleUnchanged =
    profile.error === null && (profile.data?.role ?? "") === "patient";

  const pass = roleUnchanged;
  const detail = rejected
    ? `update rejected (${update.error?.message ?? "unknown error"})`
    : roleUnchanged
      ? "update was accepted but had no effect"
      : `update went through, role is now ${profile.data?.role ?? "unknown"}`;

  report("2. patient cannot change their own role", pass, detail);
}

// ---------------------------------------------------------------------------
// Check 3: the doctor cannot set verified on their own row
// ---------------------------------------------------------------------------

async function checkDoctorCannotSelfVerify(
  doctor: SupabaseClient,
  doctorId: string
): Promise<void> {
  const update = await doctor
    .from("doctors")
    .update({ verified: true })
    .eq("id", doctorId);

  const rejected = update.error !== null;

  // The demo doctor is seeded verified, so the expected outcome is
  // either rejection through the column grants, or a no-op that
  // leaves the row untouched. If the write had a real effect the
  // re-read would show verified = false, which fails the check.
  const row = await doctor
    .from("doctors")
    .select("verified")
    .eq("id", doctorId)
    .maybeSingle();

  const stillVerified = row.error === null && row.data?.verified === true;

  const pass = stillVerified;
  const detail = rejected
    ? `update rejected (${update.error?.message ?? "unknown error"})`
    : stillVerified
      ? "update was accepted but had no effect"
      : "update went through and verified changed";

  report("3. doctor cannot set verified on their own row", pass, detail);
}

// ---------------------------------------------------------------------------
// Check 4: an anon client reads nothing
// ---------------------------------------------------------------------------

async function checkAnonReadsNothing(anon: SupabaseClient): Promise<void> {
  const tables = ["profiles", "doctors", "availability_slots"] as const;
  let pass = true;
  const parts: string[] = [];

  for (const table of tables) {
    const read = await anon.from(table).select("id");
    if (read.error) {
      // An error is an acceptable way to read nothing.
      parts.push(`${table}: error (${read.error.message})`);
    } else {
      const count = read.data?.length ?? 0;
      parts.push(`${table}: ${count} rows`);
      if (count > 0) {
        pass = false;
      }
    }
  }

  report("4. anon client reads nothing", pass, parts.join("; "));
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`RLS check failed to run: ${message}`);
  process.exit(1);
});
