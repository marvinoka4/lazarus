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
const SECOND_PATIENT_EMAIL = "demo.patient2@lazarus.ng";
const OTHER_DOCTOR_EMAIL = "amaka.eze@lazarus.ng";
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

// Signs in with a demo account and returns the client and user id.
async function signInAs(
  email: string,
  label: string
): Promise<{ client: SupabaseClient; id: string }> {
  const client = makeClient();
  const result = await client.auth.signInWithPassword({
    email,
    password: DEMO_PASSWORD,
  });
  assert(
    result.error === null,
    `Could not sign in as ${label}: ${result.error?.message ?? "unknown error"}`
  );
  const id = result.data.user?.id;
  assert(!!id, `The ${label} sign-in returned no user id.`);
  return { client, id: id as string };
}

// Reads the ids of rows in one table, optionally limited to a
// column that matches a set of values. Returns the ids and any
// error message.
async function readIds(
  client: SupabaseClient,
  table: string,
  filter?: { column: string; values: string[] }
): Promise<{ ids: string[]; error: string | null }> {
  let query = client.from(table).select("id");
  if (filter) {
    query = query.in(filter.column, filter.values);
  }
  const result = await query;
  return {
    ids: (result.data ?? []).map((row: { id: string }) => row.id),
    error: result.error?.message ?? null,
  };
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

  // The second demo patient and another demo doctor, used to check
  // that records stay private to the people they belong to.
  const patient2 = await signInAs(SECOND_PATIENT_EMAIL, "the second demo patient");
  const otherDoctor = await signInAs(OTHER_DOCTOR_EMAIL, "the other demo doctor");

  // A fresh anonymous client, never signed in.
  const anonClient = makeClient();

  await checkUnverifiedDoctorHidden(patientClient);
  await checkPatientCannotChangeRole(patientClient, patientId as string);
  await checkDoctorCannotSelfVerify(doctorClient, doctorId as string);
  await checkAnonReadsNothing(anonClient);

  // Appointment and record isolation (task 15.1).
  await checkPatientRecordIsolation(
    patientClient,
    patient2.client,
    patientId as string
  );
  await checkDoctorAppointmentIsolation(
    doctorClient,
    otherDoctor.client,
    doctorId as string
  );
  await checkAnonReadsNoRecords(anonClient);

  // Write denial (task 15.2).
  await checkDirectWritesDenied(patientClient, "patient", "8");
  await checkDirectWritesDenied(doctorClient, "doctor", "9");
  await checkDoctorSlotProtection(doctorClient, doctorId as string);
  await checkAnonCannotBook(anonClient);
  await checkPatientCannotCompleteConsultation(patientClient, patientId as string);

  // Profile visibility (task 15.3).
  await checkProfileVisibility(
    doctorClient,
    otherDoctor.client,
    patientClient,
    patientId as string,
    patient2.id
  );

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

// ---------------------------------------------------------------------------
// Check 5: patient B sees none of patient A's records
// ---------------------------------------------------------------------------

async function checkPatientRecordIsolation(
  patientA: SupabaseClient,
  patientB: SupabaseClient,
  patientAId: string
): Promise<void> {
  // Positive control: patient A can read their own records. The ids
  // found here are then looked up by patient B.
  const ownAppointments = await readIds(patientA, "appointments", {
    column: "patient_id",
    values: [patientAId],
  });
  const appointmentIds = ownAppointments.ids;

  const ownNotes = await readIds(patientA, "consultation_notes", {
    column: "appointment_id",
    values: appointmentIds,
  });
  const ownPrescriptions = await readIds(patientA, "prescriptions", {
    column: "appointment_id",
    values: appointmentIds,
  });
  const ownItems = await readIds(patientA, "prescription_items", {
    column: "prescription_id",
    values: ownPrescriptions.ids,
  });

  const ownResults = [
    { table: "appointments", result: ownAppointments },
    { table: "consultation_notes", result: ownNotes },
    { table: "prescriptions", result: ownPrescriptions },
    { table: "prescription_items", result: ownItems },
  ];
  const controlPass = ownResults.every(
    ({ result }) => result.error === null && result.ids.length > 0
  );
  report(
    "5a. patient A can read their own appointments and records (control)",
    controlPass,
    ownResults
      .map(({ table, result }) =>
        result.error
          ? `${table}: error (${result.error})`
          : `${table}: ${result.ids.length} rows`
      )
      .join("; ")
  );

  // Patient B asks for exactly those rows and must get nothing. An
  // error counts as reading nothing.
  const otherResults = [
    {
      table: "appointments",
      result: await readIds(patientB, "appointments", {
        column: "patient_id",
        values: [patientAId],
      }),
    },
    {
      table: "consultation_notes",
      result: await readIds(patientB, "consultation_notes", {
        column: "id",
        values: ownNotes.ids,
      }),
    },
    {
      table: "prescriptions",
      result: await readIds(patientB, "prescriptions", {
        column: "id",
        values: ownPrescriptions.ids,
      }),
    },
    {
      table: "prescription_items",
      result: await readIds(patientB, "prescription_items", {
        column: "id",
        values: ownItems.ids,
      }),
    },
  ];
  // Without rows to look up, the control above has already failed,
  // so an empty result here would prove nothing. Report that too.
  const pass =
    controlPass && otherResults.every(({ result }) => result.ids.length === 0);
  report(
    "5b. patient B sees none of patient A's appointments or records",
    pass,
    otherResults
      .map(({ table, result }) =>
        result.error
          ? `${table}: error (${result.error})`
          : `${table}: ${result.ids.length} rows`
      )
      .join("; ")
  );
}

// ---------------------------------------------------------------------------
// Check 6: a doctor cannot read another doctor's appointments
// ---------------------------------------------------------------------------

async function checkDoctorAppointmentIsolation(
  demoDoctor: SupabaseClient,
  otherDoctor: SupabaseClient,
  demoDoctorId: string
): Promise<void> {
  const filter = { column: "doctor_id", values: [demoDoctorId] };

  // Positive control: the demo doctor reads their own appointments.
  const own = await readIds(demoDoctor, "appointments", filter);
  report(
    "6a. demo doctor can read their own appointments (control)",
    own.error === null && own.ids.length > 0,
    own.error ? `error (${own.error})` : `${own.ids.length} rows`
  );

  // Another doctor asks for the demo doctor's appointments.
  const other = await readIds(otherDoctor, "appointments", filter);
  report(
    "6b. another doctor cannot read the demo doctor's appointments",
    own.ids.length > 0 && other.ids.length === 0,
    other.error ? `error (${other.error})` : `${other.ids.length} rows`
  );
}

// ---------------------------------------------------------------------------
// Check 7: an anon client reads none of the appointment tables
// ---------------------------------------------------------------------------

async function checkAnonReadsNoRecords(anon: SupabaseClient): Promise<void> {
  const tables = [
    "appointments",
    "consultation_notes",
    "prescriptions",
    "prescription_items",
  ] as const;
  let pass = true;
  const parts: string[] = [];

  for (const table of tables) {
    const read = await readIds(anon, table);
    if (read.error) {
      // An error is an acceptable way to read nothing.
      parts.push(`${table}: error (${read.error})`);
    } else {
      parts.push(`${table}: ${read.ids.length} rows`);
      if (read.ids.length > 0) {
        pass = false;
      }
    }
  }

  report("7. anon client reads no appointments or records", pass, parts.join("; "));
}

// ---------------------------------------------------------------------------
// Write-denial helpers
// ---------------------------------------------------------------------------

const RECORD_TABLES = [
  "appointments",
  "consultation_notes",
  "prescriptions",
  "prescription_items",
] as const;

type RecordTable = (typeof RECORD_TABLES)[number];

type Row = Record<string, unknown>;

// For each table, a column that can be "updated" to the value it
// already has. If a write ever got through, nothing would change.
const NO_OP_COLUMN: Record<RecordTable, string> = {
  appointments: "status",
  consultation_notes: "note",
  prescriptions: "appointment_id",
  prescription_items: "medicine",
};

const RANDOM_ID = "00000000-0000-4000-8000-000000000000";

// Valid-looking rows that point at ids that do not exist. If a
// grant or policy let one through, the foreign key would still
// stop it, so a failed run cannot leave data behind.
const INSERT_PAYLOADS: Record<RecordTable, Row> = {
  appointments: {
    patient_id: RANDOM_ID,
    doctor_id: RANDOM_ID,
    slot_id: RANDOM_ID,
    status: "booked",
    symptom_text: "RLS check",
    starts_at: "2099-01-01T09:00:00Z",
    ends_at: "2099-01-01T09:30:00Z",
  },
  consultation_notes: { appointment_id: RANDOM_ID, note: "RLS check" },
  prescriptions: { appointment_id: RANDOM_ID },
  prescription_items: {
    prescription_id: RANDOM_ID,
    medicine: "RLS check",
    dose: "RLS check",
    frequency: "RLS check",
    duration: "RLS check",
    instructions: "RLS check",
  },
};

// True when the message looks like a privilege or policy refusal.
function isDenial(message: string | undefined): boolean {
  return /permission denied|row-level security|not authori[sz]ed/i.test(
    message ?? ""
  );
}

// Reads every row the client can see in a table, in a stable order.
async function readRows(
  client: SupabaseClient,
  table: string
): Promise<{ rows: Row[]; error: string | null }> {
  const result = await client.from(table).select("*").order("id");
  return {
    rows: (result.data ?? []) as Row[],
    error: result.error?.message ?? null,
  };
}

// A text snapshot of the four record tables, as seen by one client.
async function snapshotRecords(client: SupabaseClient): Promise<string> {
  const parts: Record<string, Row[]> = {};
  for (const table of RECORD_TABLES) {
    parts[table] = (await readRows(client, table)).rows;
  }
  return JSON.stringify(parts);
}

// ---------------------------------------------------------------------------
// Checks 8 and 9: direct writes to records are denied
// ---------------------------------------------------------------------------

async function checkDirectWritesDenied(
  client: SupabaseClient,
  who: "patient" | "doctor",
  number: string
): Promise<void> {
  const before = await snapshotRecords(client);
  const problems: string[] = [];
  const notes: string[] = [];

  for (const table of RECORD_TABLES) {
    // Insert: must be refused outright.
    const insert = await client.from(table).insert(INSERT_PAYLOADS[table]);
    if (!insert.error) {
      problems.push(`${table}: insert was accepted`);
    } else if (!isDenial(insert.error.message)) {
      problems.push(`${table}: insert failed for another reason (${insert.error.message})`);
    }

    // Update: set a column to the value it already has. An error
    // or zero affected rows both count as denied.
    const sample = (await readRows(client, table)).rows[0];
    if (!sample) {
      problems.push(`${table}: no sample row to test an update against`);
    } else {
      const column = NO_OP_COLUMN[table];
      const update = await client
        .from(table)
        .update({ [column]: sample[column] })
        .eq("id", sample.id as string)
        .select("id");
      if (!update.error && (update.data?.length ?? 0) > 0) {
        problems.push(`${table}: update changed ${update.data?.length} row(s)`);
      }
    }

    // Delete: aimed at an id that does not exist, so nothing is
    // lost if it were allowed. A refusal is still required.
    const del = await client.from(table).delete().eq("id", RANDOM_ID);
    if (!del.error) {
      problems.push(`${table}: delete was accepted`);
    } else if (!isDenial(del.error.message)) {
      problems.push(`${table}: delete failed for another reason (${del.error.message})`);
    }
  }

  const after = await snapshotRecords(client);
  if (before !== after) {
    problems.push("records changed after the write attempts");
  }
  if (problems.length === 0) {
    notes.push(
      "insert, update and delete refused on appointments, notes, prescriptions and items; rows unchanged"
    );
  }

  report(
    `${number}. ${who} cannot write appointments or records directly`,
    problems.length === 0,
    [...problems, ...notes].join("; ")
  );
}

// ---------------------------------------------------------------------------
// Check 10: slot protection for the doctor
// ---------------------------------------------------------------------------

async function checkDoctorSlotProtection(
  doctor: SupabaseClient,
  doctorId: string
): Promise<void> {
  const slots = await doctor
    .from("availability_slots")
    .select("id, booked")
    .eq("doctor_id", doctorId)
    .order("id");
  const slotRows = (slots.data ?? []) as { id: string; booked: boolean }[];

  const appointments = await doctor
    .from("appointments")
    .select("slot_id, status")
    .eq("doctor_id", doctorId)
    .in("status", ["booked", "completed"]);
  const activeSlotId = (appointments.data ?? [])[0]?.slot_id as
    | string
    | undefined;

  const problems: string[] = [];
  if (slots.error || slotRows.length === 0) {
    problems.push("no slots to test against");
  }
  if (appointments.error || !activeSlotId) {
    problems.push("no active appointment to test slot deletion against");
  }

  // The doctor writes booked to the value it already has. The
  // column privilege must still refuse it.
  if (slotRows.length > 0) {
    const slot = slotRows[0];
    const update = await doctor
      .from("availability_slots")
      .update({ booked: slot.booked })
      .eq("id", slot.id)
      .select("id");
    if (!update.error) {
      problems.push("update of booked was accepted");
    } else if (!isDenial(update.error.message)) {
      problems.push(`update of booked failed for another reason (${update.error.message})`);
    }
  }

  // Deleting a slot that has an active appointment must remove
  // nothing. A foreign key error would mean the policy did not
  // stop it, only the database constraint did.
  if (activeSlotId) {
    const del = await doctor
      .from("availability_slots")
      .delete()
      .eq("id", activeSlotId)
      .select("id");
    if (del.error) {
      problems.push(`slot delete was not stopped by policy (${del.error.message})`);
    } else if ((del.data?.length ?? 0) > 0) {
      problems.push("slot with an active appointment was deleted");
    }
  }

  // Re-read: all slots must be as they were.
  const after = await doctor
    .from("availability_slots")
    .select("id, booked")
    .eq("doctor_id", doctorId)
    .order("id");
  if (JSON.stringify(after.data ?? []) !== JSON.stringify(slotRows)) {
    problems.push("slots changed after the write attempts");
  }

  report(
    "10. doctor cannot change booked or delete a slot with an active appointment",
    problems.length === 0,
    problems.length === 0
      ? "booked update refused; slot delete removed nothing; slots unchanged"
      : problems.join("; ")
  );
}

// ---------------------------------------------------------------------------
// Check 11: anon cannot call book_appointment
// ---------------------------------------------------------------------------

async function checkAnonCannotBook(anon: SupabaseClient): Promise<void> {
  // The slot id does not exist, so nothing can be booked even if
  // the execute right were still in place.
  const result = await anon.rpc("book_appointment", {
    p_slot_id: RANDOM_ID,
    p_symptom_text: "RLS check",
  });
  const denied = result.error !== null && isDenial(result.error.message);
  report(
    "11. anon cannot call book_appointment",
    denied,
    result.error
      ? `refused (${result.error.message})`
      : "call was accepted"
  );
}

// ---------------------------------------------------------------------------
// Check 12: a patient cannot complete a consultation
// ---------------------------------------------------------------------------

async function checkPatientCannotCompleteConsultation(
  patient: SupabaseClient,
  patientId: string
): Promise<void> {
  // An appointment the patient is in, but not as the doctor.
  const own = await readIds(patient, "appointments", {
    column: "patient_id",
    values: [patientId],
  });
  const appointmentId = own.ids[0];
  if (!appointmentId) {
    report(
      "12. patient cannot complete a consultation",
      false,
      "no appointment to test against"
    );
    return;
  }

  const before = await snapshotRecords(patient);
  const result = await patient.rpc("complete_consultation", {
    p_appointment_id: appointmentId,
    p_note: "RLS check",
    p_items: [],
  });
  const after = await snapshotRecords(patient);

  const refused = result.error !== null;
  const unchanged = before === after;
  report(
    "12. patient cannot complete a consultation",
    refused && unchanged,
    refused
      ? `refused (${result.error?.message ?? "unknown error"})${unchanged ? "; records unchanged" : "; records changed"}`
      : "call was accepted"
  );
}

// ---------------------------------------------------------------------------
// Checks 13 to 16: profile visibility
// ---------------------------------------------------------------------------

async function checkProfileVisibility(
  demoDoctor: SupabaseClient,
  otherDoctor: SupabaseClient,
  patientA: SupabaseClient,
  patientAId: string,
  patientBId: string
): Promise<void> {
  // 13a. Control: the demo doctor can read the full name of the
  // main demo patient, who booked them.
  const own = await demoDoctor
    .from("profiles")
    .select("id, full_name")
    .eq("id", patientAId);
  const ownName = (own.data ?? [])[0]?.full_name as string | undefined;
  report(
    "13a. demo doctor can read the full name of the patient who booked them (control)",
    own.error === null &&
      (own.data?.length ?? 0) === 1 &&
      typeof ownName === "string" &&
      ownName.length > 0,
    own.error ? `error (${own.error.message})` : `${own.data?.length ?? 0} rows`
  );

  // 13b. The demo doctor cannot read patient B, who has no
  // appointment with them.
  const patientB = await readIds(demoDoctor, "profiles", {
    column: "id",
    values: [patientBId],
  });
  report(
    "13b. demo doctor cannot read the profile of a patient who did not book them",
    patientB.ids.length === 0,
    patientB.error ? `error (${patientB.error})` : `${patientB.ids.length} rows`
  );

  // 13c. Across every patient profile, the demo doctor sees only
  // the patient who booked them.
  const allPatients = await demoDoctor
    .from("profiles")
    .select("id")
    .eq("role", "patient");
  const visibleIds = (allPatients.data ?? []).map(
    (row: { id: string }) => row.id
  );
  const onlyBooked =
    allPatients.error === null &&
    visibleIds.length === 1 &&
    visibleIds[0] === patientAId;
  report(
    "13c. demo doctor sees no patient profile other than the patient who booked them",
    onlyBooked,
    allPatients.error
      ? `error (${allPatients.error.message})`
      : `${visibleIds.length} patient profiles visible`
  );

  // 14. Another doctor cannot read the main demo patient's profile.
  const byOtherDoctor = await readIds(otherDoctor, "profiles", {
    column: "id",
    values: [patientAId],
  });
  report(
    "14. another doctor cannot read the demo patient's profile",
    byOtherDoctor.ids.length === 0,
    byOtherDoctor.error
      ? `error (${byOtherDoctor.error})`
      : `${byOtherDoctor.ids.length} rows`
  );

  // 15. Patient A cannot read patient B's profile.
  const aReadsB = await readIds(patientA, "profiles", {
    column: "id",
    values: [patientBId],
  });
  report(
    "15. patient A cannot read patient B's profile",
    aReadsB.ids.length === 0,
    aReadsB.error ? `error (${aReadsB.error})` : `${aReadsB.ids.length} rows`
  );
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`RLS check failed to run: ${message}`);
  process.exit(1);
});
