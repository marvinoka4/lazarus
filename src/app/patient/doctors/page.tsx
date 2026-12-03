import { connection } from "next/server";
import Link from "next/link";

import { AvailabilityFilter } from "@/components/availability-filter";
import DoctorCard from "@/components/doctor-card";
import { SpecialtyChips } from "@/components/specialty-chips";
import { createClient } from "@/lib/supabase/server";
import {
  type DoctorInput,
  filterAndSortDoctors,
} from "@/lib/domain/directory";
import { directorySearchSchema } from "@/lib/validators";

/**
 * Patient doctor directory (Figma 59193:56871).
 * Server component: filters are links, so the page works without
 * client JavaScript.
 */

/** Takes the first value of a search param, ignoring extras. */
function firstValue(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

/** The raw params shape Next 16 passes to a page. */
type SearchParams = Promise<{
  [key: string]: string | string[] | undefined;
}>;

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

/**
 * Loads verified doctors with their future slots, as DoctorInput[].
 * Both queries rely on the RLS read policies: patients can see
 * verified doctors and their future slots only.
 */
async function loadDoctors(now: Date): Promise<DoctorInput[]> {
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

  if (doctorResult.error || slotResult.error) {
    // A failed read just yields an empty directory; the page still
    // renders rather than crashing.
    return [];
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

  return doctors.map((doctor): DoctorInput => ({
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
  }));
}

export default async function DoctorDirectoryPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  // Per-user content: wait for the real request before any session,
  // date or data work, so nothing here is prerendered.
  await connection();
  const params = await searchParams;

  // Invalid values fall back to the defaults, never crash the page.
  const parsed = directorySearchSchema.safeParse({
    specialty: firstValue(params.specialty),
    availability: firstValue(params.availability) || "any",
  });
  const { specialty, availability } = parsed.success
    ? parsed.data
    : { specialty: "", availability: "any" as const };

  const now = new Date();
  const doctors = await loadDoctors(now);
  const entries = filterAndSortDoctors(doctors, {
    specialty,
    availability,
    now,
  });

  const hasFilters = specialty !== "" || availability !== "any";

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold leading-10 text-ink">
          Find a doctor
        </h1>
        <p className="text-sm leading-[22px] text-ink-muted">
          Browse verified doctors and pick a time for your video visit.
        </p>
      </header>

      <div className="flex flex-col gap-4">
        <SpecialtyChips
          active={specialty || null}
          availability={availability === "any" ? null : availability}
        />
        <AvailabilityFilter
          active={availability === "any" ? null : availability}
          specialty={specialty || null}
        />
      </div>

      {entries.length === 0 ? (
        <div className="rounded-card border border-divider bg-surface-subtle px-4 py-12 text-center">
          <p className="text-base leading-7 text-ink-muted">
            No doctors match these filters.
          </p>
          {hasFilters && (
            <Link
              href="/patient/doctors"
              className="mt-4 inline-flex min-h-11 items-center justify-center rounded-lg border border-brand-800 px-4 py-2 text-sm font-medium text-brand-800 transition-colors hover:bg-brand-200"
            >
              Clear filters
            </Link>
          )}
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {entries.map((entry) => (
            <li key={entry.id}>
              <DoctorCard doctor={entry} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
