import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, MapPin, Languages, Stethoscope } from "lucide-react";

import { formatLagosDateTime } from "@/components/doctor-card";
import { formatNaira } from "@/lib/domain/money";
import { createClient } from "@/lib/supabase/server";

/** Fields for one verified doctor, joined with the profile name. */
interface DoctorProfile {
  id: string;
  specialty: string;
  bio: string;
  years_of_experience: number;
  consultation_fee_kobo: number;
  languages: string[];
  city: string;
  verified: boolean;
  profiles: { full_name: string } | null;
}

/** First letters of the first and last name, for the avatar. */
function initials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return (first + last).toUpperCase();
}

/**
 * Doctor profile page (Figma 59819:15458). A server component: the
 * layout above it guarantees a signed-in patient. Anything missing or
 * unverified renders the segment not-found page.
 */
export default async function DoctorProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  // Per-user content: wait for the real request before any session,
  // date or data work, so nothing here is prerendered.
  await connection();
  const { id } = await params;

  const supabase = await createClient();

  const { data: doctor } = await supabase
    .from("doctors")
    .select(
      "id, specialty, bio, years_of_experience, consultation_fee_kobo, languages, city, verified, profiles ( full_name )",
    )
    .eq("id", id)
    .eq("verified", true)
    .maybeSingle<DoctorProfile>();

  if (!doctor) {
    notFound();
  }

  const fullName = doctor.profiles?.full_name?.trim() || "Doctor";

  // Upcoming slots, chronological. Row level security already limits
  // patients to future slots of verified doctors, so the earliest
  // upcoming ones are simply the first rows in order.
  const { data: upcoming } = await supabase
    .from("availability_slots")
    .select("start_time, booked")
    .eq("doctor_id", doctor.id)
    .eq("booked", false)
    .gte("start_time", new Date().toISOString())
    .order("start_time", { ascending: true })
    .limit(6);

  const slotTimes: string[] = upcoming?.map((s) => s.start_time) ?? [];

  return (
    <div className="mx-auto max-w-2xl">
      <Link
        href="/patient/doctors"
        className="mb-4 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-brand-800 hover:underline"
      >
        <ArrowLeft aria-hidden="true" className="size-4" strokeWidth={1.5} />
        Back to doctors
      </Link>

      <section className="rounded-card border border-divider bg-surface p-4 shadow-xs sm:p-6">
        <div className="flex items-start gap-4">
          <span
            aria-hidden="true"
            className="flex size-16 shrink-0 items-center justify-center rounded-full bg-brand-200 text-lg font-semibold text-brand-800"
          >
            {initials(fullName)}
          </span>

          <div className="min-w-0 flex-1">
            <h1 className="text-[28px] font-semibold leading-[38px] text-ink">
              {fullName}
            </h1>
            <p className="flex items-center gap-1.5 text-sm leading-[22px] text-ink-muted">
              <Stethoscope
                aria-hidden="true"
                className="size-4 shrink-0"
                strokeWidth={1.5}
              />
              {doctor.specialty}
            </p>
            {doctor.city && (
              <p className="flex items-center gap-1.5 text-sm leading-[22px] text-ink-muted">
                <MapPin
                  aria-hidden="true"
                  className="size-4 shrink-0"
                  strokeWidth={1.5}
                />
                {doctor.city}
              </p>
            )}
            {doctor.languages.length > 0 && (
              <p className="flex items-center gap-1.5 text-sm leading-[22px] text-ink-muted">
                <Languages
                  aria-hidden="true"
                  className="size-4 shrink-0"
                  strokeWidth={1.5}
                />
                {doctor.languages.join(", ")}
              </p>
            )}
          </div>
        </div>

        {doctor.bio && (
          <p className="mt-4 text-base leading-7 text-ink">{doctor.bio}</p>
        )}

        <dl className="mt-4 grid grid-cols-1 gap-3 border-t border-divider pt-4 sm:grid-cols-2">
          <div>
            <dt className="text-body-xs leading-[19px] text-ink-muted">
              Years of experience
            </dt>
            <dd className="text-base leading-7 text-ink">
              {doctor.years_of_experience}
            </dd>
          </div>
          <div>
            <dt className="text-body-xs leading-[19px] text-ink-muted">
              Consultation fee
            </dt>
            <dd className="text-base leading-7 text-ink">
              {formatNaira(doctor.consultation_fee_kobo)}
            </dd>
          </div>
        </dl>

        <h2 className="mt-6 text-base font-semibold leading-[28px] text-ink">
          Upcoming slots
        </h2>
        {slotTimes.length === 0 ? (
          <p className="text-sm leading-[22px] text-ink-muted">
            No upcoming slots right now. Check back soon.
          </p>
        ) : (
          <ul className="mt-2 flex flex-wrap gap-2">
            {slotTimes.map((start) => (
              <li
                key={start}
                className="rounded-input border border-divider bg-surface-subtle px-3 py-2 text-sm leading-[22px] text-ink"
              >
                {formatLagosDateTime(new Date(start))}
              </li>
            ))}
          </ul>
        )}

        <span
          aria-disabled="true"
          role="button"
          className="mt-6 flex h-[50px] w-full cursor-not-allowed items-center justify-center rounded-full bg-surface-subtle text-base font-semibold text-ink-placeholder sm:w-44"
        >
          Booking coming soon
        </span>
      </section>
    </div>
  );
}
