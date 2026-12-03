// Seed script for Lazarus demo data. Run with: npm run seed
//
// This script never touches auth.users directly and never inserts
// into it. Users are created through the admin API, and the
// handle_new_user trigger makes their profiles. The script is safe
// to run twice: existing users and rows are skipped.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// ---------------------------------------------------------------------------
// Environment
// ---------------------------------------------------------------------------

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL. Add it to .env.local.");
  process.exit(1);
}

if (!SERVICE_ROLE_KEY) {
  console.error(
    "Missing SUPABASE_SERVICE_ROLE_KEY. Add it to .env.local."
  );
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Client
// ---------------------------------------------------------------------------

// The script builds its own client with the service role key. It is
// separate from the app's browser and server clients, which never
// hold this key. The service role bypasses row level security, so
// every write here is deliberate.
const supabase: SupabaseClient = createClient(
  SUPABASE_URL,
  SERVICE_ROLE_KEY,
  {
    auth: {
      // The script manages users through the admin API. There is no
      // session to persist or refresh.
      persistSession: false,
      autoRefreshToken: false,
    },
  }
);

// ---------------------------------------------------------------------------
// Accounts
// ---------------------------------------------------------------------------

interface SeedAccount {
  email: string;
  password: string;
  fullName: string;
}

// Doctor details written to public.doctors. Fees are in kobo, so
// 750000 is 7,500 naira. All details are fictional.
interface SeedDoctor {
  account: SeedAccount;
  specialty: string;
  bio: string;
  yearsOfExperience: number;
  consultationFeeKobo: number;
  languages: string[];
  city: string;
  verified: boolean;
}

// One password for every demo account, so judges only need to
// remember the emails.
const DEMO_PASSWORD = "lazarus-demo";

// The demo patient and doctor accounts that judges use, plus the
// remaining doctors. All names, bios, languages and cities are
// fictional.
const DEMO_PATIENT: SeedAccount = {
  email: "demo.patient@lazarus.ng",
  password: DEMO_PASSWORD,
  fullName: "Adaeze Nwosu",
};

// A second fictional patient. It lets the RLS checks prove that one
// patient cannot see another patient's records.
const SECOND_DEMO_PATIENT: SeedAccount = {
  email: "demo.patient2@lazarus.ng",
  password: DEMO_PASSWORD,
  fullName: "Emeka Okonkwo",
};

const DOCTORS: SeedDoctor[] = [
  {
    // The demo doctor login, always verified and always holding
    // slots today.
    account: {
      email: "demo.doctor@lazarus.ng",
      password: DEMO_PASSWORD,
      fullName: "Dr Tunde Bakare",
    },
    specialty: "General practice",
    bio: "Family doctor with a calm manner and a habit of explaining things twice. Happy to see anything from fevers to follow-ups.",
    yearsOfExperience: 12,
    consultationFeeKobo: 750000,
    languages: ["English", "Yoruba"],
    city: "Lagos",
    verified: true,
  },
  {
    account: {
      email: "amaka.eze@lazarus.ng",
      password: DEMO_PASSWORD,
      fullName: "Dr Amaka Eze",
    },
    specialty: "General practice",
    bio: "General practitioner focused on everyday family care, from childhood sniffles to blood pressure checks.",
    yearsOfExperience: 8,
    consultationFeeKobo: 600000,
    languages: ["English", "Igbo"],
    city: "Abuja",
    verified: true,
  },
  {
    account: {
      email: "funmi.adeyemi@lazarus.ng",
      password: DEMO_PASSWORD,
      fullName: "Dr Funmi Adeyemi",
    },
    specialty: "Paediatrics",
    bio: "Paediatrician who puts worried parents at ease. Special interest in childhood nutrition and immunisation questions.",
    yearsOfExperience: 15,
    consultationFeeKobo: 900000,
    languages: ["English", "Yoruba"],
    city: "Lagos",
    verified: true,
  },
  {
    account: {
      email: "ngozi.obiora@lazarus.ng",
      password: DEMO_PASSWORD,
      fullName: "Dr Ngozi Obiora",
    },
    specialty: "Obstetrics and gynaecology",
    bio: "Obstetrician and gynaecologist supporting women through pregnancy, antenatal questions and routine care.",
    yearsOfExperience: 18,
    consultationFeeKobo: 1000000,
    languages: ["English", "Igbo"],
    city: "Abuja",
    verified: true,
  },
  {
    account: {
      email: "yakubu.sani@lazarus.ng",
      password: DEMO_PASSWORD,
      fullName: "Dr Yakubu Sani",
    },
    specialty: "Dermatology",
    bio: "Skin doctor dealing with rashes, acne, eczema and the effects of the harmattan. Clear advice, no guessing.",
    yearsOfExperience: 10,
    consultationFeeKobo: 850000,
    languages: ["English", "Hausa"],
    city: "Abuja",
    verified: true,
  },
  {
    account: {
      email: "chike.okafor@lazarus.ng",
      password: DEMO_PASSWORD,
      fullName: "Dr Chike Okafor",
    },
    specialty: "Cardiology",
    bio: "Cardiologist for blood pressure, palpitations and heart health reviews. Believes in plain answers about risk.",
    yearsOfExperience: 20,
    consultationFeeKobo: 1200000,
    languages: ["English", "Igbo"],
    city: "Lagos",
    verified: true,
  },
  {
    account: {
      email: "halima.bello@lazarus.ng",
      password: DEMO_PASSWORD,
      fullName: "Dr Halima Bello",
    },
    specialty: "Cardiology",
    bio: "Cardiologist with a focus on heart health after forty. Walks patients through readings and next steps calmly.",
    yearsOfExperience: 14,
    consultationFeeKobo: 1100000,
    languages: ["English", "Hausa"],
    city: "Abuja",
    verified: true,
  },
  {
    account: {
      email: "seyi.aluko@lazarus.ng",
      password: DEMO_PASSWORD,
      fullName: "Dr Seyi Aluko",
    },
    specialty: "Mental health",
    bio: "Mental health practitioner offering a private, unhurried conversation. Works with stress, sleep and low mood.",
    yearsOfExperience: 11,
    consultationFeeKobo: 950000,
    languages: ["English", "Yoruba"],
    city: "Lagos",
    verified: true,
  },
  {
    // Unverified on purpose, so the directory proves it filters
    // unverified doctors out.
    account: {
      email: "gbenga.adesina@lazarus.ng",
      password: DEMO_PASSWORD,
      fullName: "Dr Gbenga Adesina",
    },
    specialty: "General practice",
    bio: "General practitioner awaiting platform verification. Not shown in the directory.",
    yearsOfExperience: 5,
    consultationFeeKobo: 500000,
    languages: ["English", "Yoruba"],
    city: "Lagos",
    verified: false,
  },
];

const ACCOUNTS: SeedAccount[] = [
  DEMO_PATIENT,
  SECOND_DEMO_PATIENT,
  ...DOCTORS.map((doctor) => doctor.account),
];

// ---------------------------------------------------------------------------
// Idempotent helpers
// ---------------------------------------------------------------------------

// Find an existing auth user by email, or null. The admin listUsers
// endpoint is paginated, so this walks the pages. The project holds
// a handful of demo users, so one page is the normal case.
async function getUserByEmail(
  client: SupabaseClient,
  email: string
): Promise<string | null> {
  let page = 1;
  for (;;) {
    const { data, error } = await client.auth.admin.listUsers({
      page,
      perPage: 200,
    });
    if (error) {
      throw new Error(`Could not list users: ${error.message}`);
    }
    const match = data.users.find(
      (user) => user.email?.toLowerCase() === email.toLowerCase()
    );
    if (match) {
      return match.id;
    }
    if (data.users.length < 200) {
      return null;
    }
    page += 1;
  }
}

// Create the user if missing, confirm the email, and return the
// user id. The handle_new_user trigger inserts the profile with
// role = 'patient'. Returns the id whether the user existed or was
// just created, so the caller can upsert around it.
async function ensureUser(
  client: SupabaseClient,
  account: SeedAccount
): Promise<string> {
  const existingId = await getUserByEmail(client, account.email);
  if (existingId) {
    console.log(`User exists, skipping: ${account.email}`);
    return existingId;
  }

  const { data, error } = await client.auth.admin.createUser({
    email: account.email,
    password: account.password,
    email_confirm: true,
    user_metadata: { full_name: account.fullName },
  });
  if (error) {
    throw new Error(`Could not create user ${account.email}: ${error.message}`);
  }

  console.log(`Created user: ${account.email}`);
  return data.user.id;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  console.log("Seeding demo data.");

  // Step 1: create the auth users (and their profiles) idempotently.
  const userIds = new Map<string, string>();
  for (const account of ACCOUNTS) {
    const id = await ensureUser(supabase, account);
    userIds.set(account.email, id);
  }

  // Step 2: set role = 'doctor' on the doctor profiles, then upsert
  // their doctors rows.
  for (const doctor of DOCTORS) {
    const id = userIds.get(doctor.account.email);
    if (!id) {
      throw new Error(`No user id for ${doctor.account.email}`);
    }

    // The service role passes the profiles_guard trigger, so this
    // update is allowed. Running it every time keeps the script
    // idempotent: it is the same value on a second run.
    const { error: roleError } = await supabase
      .from("profiles")
      .update({ role: "doctor" })
      .eq("id", id);
    if (roleError) {
      throw new Error(
        `Could not set doctor role for ${doctor.account.email}: ${roleError.message}`
      );
    }

    // Upsert on the primary key so a second run refreshes the
    // editable columns instead of failing.
    const { error: upsertError } = await supabase
      .from("doctors")
      .upsert(
        {
          id,
          specialty: doctor.specialty,
          bio: doctor.bio,
          years_of_experience: doctor.yearsOfExperience,
          consultation_fee_kobo: doctor.consultationFeeKobo,
          languages: doctor.languages,
          city: doctor.city,
          verified: doctor.verified,
        },
        { onConflict: "id" }
      );
    if (upsertError) {
      throw new Error(
        `Could not upsert doctors row for ${doctor.account.email}: ${upsertError.message}`
      );
    }

    console.log(
      `Seeded doctor: ${doctor.account.fullName} (${doctor.specialty}${doctor.verified ? "" : ", unverified"})`
    );
  }

  // Step 3: insert availability slots for every verified doctor,
  // day offsets 0 to 6, one hour slots from 08:00 to 17:00 Lagos
  // time, with on conflict do nothing.
  await seedSlots(userIds, new Date());

  // Step 4: one completed demo consultation in the past, so the
  // patient record and PDF have something to show.
  await seedCompletedConsultation(userIds);

  console.log("Seed finished.");
}

// ---------------------------------------------------------------------------
// Completed demo consultation
// ---------------------------------------------------------------------------

// A fixed past slot (15 September 2025, 10:00 to 11:00 Lagos time).
// It is always in the past, and it marks the demo consultation.
// Built inside the function, because the Lagos offset constant is
// declared further down the file.
function pastSlotTimes(): { start: Date; end: Date } {
  const start = slotStartUtc(2025, 8, 15, 10);
  return { start, end: new Date(start.getTime() + 3_600_000) };
}

// Fixed ids make every upsert below land on the same rows, so a
// second run changes nothing. These are fictional demo ids.
const DEMO_APPOINTMENT_ID = "5eed0000-0000-4000-8000-000000000001";
const DEMO_NOTE_ID = "5eed0000-0000-4000-8000-000000000002";
const DEMO_PRESCRIPTION_ID = "5eed0000-0000-4000-8000-000000000003";

const DEMO_PRESCRIPTION_ITEMS = [
  {
    id: "5eed0000-0000-4000-8000-000000000011",
    medicine: "Paracetamol 500 mg tablets",
    dose: "1 tablet",
    frequency: "Every 6 hours if needed",
    duration: "3 days",
    instructions: "Take after food. Do not take more than 4 tablets a day.",
  },
  {
    id: "5eed0000-0000-4000-8000-000000000012",
    medicine: "Oral rehydration salts",
    dose: "1 sachet in 1 litre of clean water",
    frequency: "Sip through the day",
    duration: "2 days",
    instructions: "Make a fresh jug each day.",
  },
];

// Insert the past slot (booked), the completed appointment, the
// doctor's note and the prescription with its items. Everything is
// upserted on a fixed key. The slot is the only row that sets
// booked, and it only touches its own fixed past slot, so the
// future slots are left alone.
async function seedCompletedConsultation(
  userIds: Map<string, string>
): Promise<void> {
  const patientId = userIds.get(DEMO_PATIENT.email);
  const doctorId = userIds.get(DOCTORS[0].account.email);
  if (!patientId || !doctorId) {
    throw new Error("Missing demo patient or demo doctor id.");
  }

  const { start: PAST_SLOT_START, end: PAST_SLOT_END } = pastSlotTimes();

  const { data: slot, error: slotError } = await supabase
    .from("availability_slots")
    .upsert(
      {
        doctor_id: doctorId,
        start_time: PAST_SLOT_START.toISOString(),
        end_time: PAST_SLOT_END.toISOString(),
        booked: true,
      },
      { onConflict: "doctor_id,start_time" }
    )
    .select("id")
    .single();
  if (slotError || !slot) {
    throw new Error(
      `Could not upsert the past demo slot: ${slotError?.message ?? "no row"}`
    );
  }

  const { error: appointmentError } = await supabase
    .from("appointments")
    .upsert(
      {
        id: DEMO_APPOINTMENT_ID,
        patient_id: patientId,
        doctor_id: doctorId,
        slot_id: slot.id,
        status: "completed",
        symptom_text:
          "Mild fever and a sore throat for two days, with a dry cough and feeling tired.",
        starts_at: PAST_SLOT_START.toISOString(),
        ends_at: PAST_SLOT_END.toISOString(),
      },
      { onConflict: "id" }
    );
  if (appointmentError) {
    throw new Error(
      `Could not upsert the demo appointment: ${appointmentError.message}`
    );
  }

  const { error: noteError } = await supabase.from("consultation_notes").upsert(
    {
      id: DEMO_NOTE_ID,
      appointment_id: DEMO_APPOINTMENT_ID,
      note: "Two days of sore throat, mild fever and dry cough. Temperature normal today. Advised rest, plenty of fluids and the medicines listed. Return for review if symptoms last more than five days or get worse.",
    },
    { onConflict: "appointment_id" }
  );
  if (noteError) {
    throw new Error(`Could not upsert the demo note: ${noteError.message}`);
  }

  const { error: prescriptionError } = await supabase
    .from("prescriptions")
    .upsert(
      { id: DEMO_PRESCRIPTION_ID, appointment_id: DEMO_APPOINTMENT_ID },
      { onConflict: "appointment_id" }
    );
  if (prescriptionError) {
    throw new Error(
      `Could not upsert the demo prescription: ${prescriptionError.message}`
    );
  }

  const { error: itemsError } = await supabase
    .from("prescription_items")
    .upsert(
      DEMO_PRESCRIPTION_ITEMS.map((item) => ({
        ...item,
        prescription_id: DEMO_PRESCRIPTION_ID,
      })),
      { onConflict: "id" }
    );
  if (itemsError) {
    throw new Error(
      `Could not upsert the demo prescription items: ${itemsError.message}`
    );
  }

  console.log("Seeded the completed demo consultation.");
}

// ---------------------------------------------------------------------------
// Slots
// ---------------------------------------------------------------------------

// Lagos is UTC+1 all year, with no daylight saving, so a fixed
// 60 minute shift converts between the wall clock and UTC.
const LAGOS_OFFSET_MINUTES = 60;

// Slot hours on the Lagos wall clock. Each slot is one hour, so
// the last one starts at 16:00 and ends at 17:00.
const SLOT_HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16];

// Evening hours used only for the demo doctor when the normal
// window has fully passed today, so the Today filter always has
// at least one result.
const EVENING_SLOT_HOURS = [18, 19];

// Return the UTC instant of a slot start. Takes the Lagos calendar
// day (year, month, day), the Lagos wall clock hour, and builds
// the UTC instant by subtracting the Lagos offset.
function slotStartUtc(
  year: number,
  month: number,
  day: number,
  lagosHour: number
): Date {
  return new Date(
    Date.UTC(year, month, day, lagosHour, 0, 0) -
      LAGOS_OFFSET_MINUTES * 60_000
  );
}

// The Lagos calendar day for a day offset from the run time.
// Shifting the instant by the offset first gives the wall clock
// date, and Date.UTC handles the day arithmetic.
function lagosCalendarDay(now: Date, dayOffset: number): {
  year: number;
  month: number;
  day: number;
} {
  const wallClock = new Date(now.getTime() + LAGOS_OFFSET_MINUTES * 60_000);
  const shifted = new Date(
    Date.UTC(
      wallClock.getUTCFullYear(),
      wallClock.getUTCMonth(),
      wallClock.getUTCDate() + dayOffset
    )
  );
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
  };
}

interface SlotRow {
  doctor_id: string;
  start_time: string;
  end_time: string;
}

// Insert slots for every verified doctor. Slots are inserted one
// doctor-day at a time with on conflict do nothing, so running the
// script twice is safe.
async function seedSlots(
  userIds: Map<string, string>,
  now: Date
): Promise<void> {
  const verified = DOCTORS.filter((doctor) => doctor.verified);
  const demoDoctorEmail = verified[0]?.account.email;

  for (const doctor of verified) {
    const doctorId = userIds.get(doctor.account.email);
    if (!doctorId) {
      throw new Error(`No user id for ${doctor.account.email}`);
    }

    let demoDoctorHasSlotToday = false;

    for (let dayOffset = 0; dayOffset <= 6; dayOffset += 1) {
      const { year, month, day } = lagosCalendarDay(now, dayOffset);

      const rows: SlotRow[] = [];
      for (const hour of SLOT_HOURS) {
        const start = slotStartUtc(year, month, day, hour);
        // Today: skip slots that have already passed.
        if (dayOffset === 0 && start.getTime() <= now.getTime()) {
          continue;
        }
        rows.push({
          doctor_id: doctorId,
          start_time: start.toISOString(),
          end_time: new Date(start.getTime() + 3_600_000).toISOString(),
        });
      }

      if (rows.length > 0) {
        await insertSlots(doctor.account.fullName, rows);
        if (dayOffset === 0) {
          demoDoctorHasSlotToday = true;
        }
      }
    }

    // The demo doctor always keeps at least one slot today, even
    // when the run happens late in the evening.
    if (doctor.account.email === demoDoctorEmail && !demoDoctorHasSlotToday) {
      const { year, month, day } = lagosCalendarDay(now, 0);
      const rows: SlotRow[] = EVENING_SLOT_HOURS.map((hour) => {
        const start = slotStartUtc(year, month, day, hour);
        return {
          doctor_id: doctorId,
          start_time: start.toISOString(),
          end_time: new Date(start.getTime() + 3_600_000).toISOString(),
        };
      });
      await insertSlots(doctor.account.fullName, rows);
      console.log(`Added evening slots today for ${doctor.account.fullName}.`);
    }
  }
}

// One batched insert per call. Duplicates are ignored through the
// unique constraint on (doctor_id, start_time).
async function insertSlots(
  doctorName: string,
  rows: SlotRow[]
): Promise<void> {
  const { error } = await supabase
    .from("availability_slots")
    .upsert(rows, {
      onConflict: "doctor_id,start_time",
      ignoreDuplicates: true,
    });
  if (error) {
    throw new Error(
      `Could not insert slots for ${doctorName}: ${error.message}`
    );
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Seed failed: ${message}`);
  process.exit(1);
});
