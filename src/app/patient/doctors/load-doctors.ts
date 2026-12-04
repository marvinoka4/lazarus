import { createClient } from "@/lib/supabase/server";
import type { DoctorInput } from "@/lib/domain/directory";

/** Rows returned by the doctors query, joined to profiles. */
interface DoctorRow {
  id: string;
  specialty: string;
  bio: string;
  years_of_experience: number;
  consultation_fee_kobo: number;
  languages: string[] | null;
  city: string;
  verified: boolean;
  profiles: { full_name: string } | null;
}

interface SlotRow {
  doctor_id: string;
  start_time: string;
  end_time: string;
  booked: boolean;
}

export type LoadDoctorsResult =
  | { ok: true; doctors: DoctorInput[] }
  | { ok: false };

/**
 * Loads verified doctors with their future slots, as DoctorInput[].
 * Both queries rely on the RLS read policies: patients can see
 * verified doctors and their future slots only.
 *
 * A failed query returns { ok: false }, so the page can tell a
 * failure from a genuinely empty directory. Only the error code and
 * message are logged, never details, hints, params or row data.
 */
export async function loadDoctors(now: Date): Promise<LoadDoctorsResult> {
  const supabase = await createClient();

  const [doctorResult, slotResult] = await Promise.all([
    supabase
      .from("doctors")
      .select(
        "id, specialty, bio, years_of_experience, consultation_fee_kobo, languages, city, verified, profiles(full_name)",
      )
      .eq("verified", true),
    supabase
      .from("availability_slots")
      .select("doctor_id, start_time, end_time, booked")
      .eq("booked", false)
      .gte("start_time", now.toISOString()),
  ]);

  if (doctorResult.error) {
    console.error("Directory doctors query failed", {
      code: doctorResult.error.code,
      message: doctorResult.error.message,
    });
  }
  if (slotResult.error) {
    console.error("Directory slots query failed", {
      code: slotResult.error.code,
      message: slotResult.error.message,
    });
  }
  if (doctorResult.error || slotResult.error) {
    return { ok: false };
  }

  const doctors = (doctorResult.data ?? []) as unknown as DoctorRow[];
  const slots = (slotResult.data ?? []) as unknown as SlotRow[];

  const slotsByDoctor = new Map<string, SlotRow[]>();
  for (const slot of slots) {
    const list = slotsByDoctor.get(slot.doctor_id);
    if (list) {
      list.push(slot);
    } else {
      slotsByDoctor.set(slot.doctor_id, [slot]);
    }
  }

  return {
    ok: true,
    doctors: doctors.map((doctor): DoctorInput => ({
      id: doctor.id,
      fullName: doctor.profiles?.full_name ?? "Doctor",
      specialty: doctor.specialty,
      city: doctor.city,
      bio: doctor.bio,
      yearsOfExperience: doctor.years_of_experience,
      consultationFeeKobo: doctor.consultation_fee_kobo,
      languages: doctor.languages ?? [],
      verified: doctor.verified,
      slots: (slotsByDoctor.get(doctor.id) ?? []).map((slot) => ({
        start: slot.start_time,
        end: slot.end_time,
        booked: slot.booked,
      })),
    })),
  };
}
