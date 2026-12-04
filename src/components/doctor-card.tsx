import Link from "next/link";

import type { DirectoryEntry } from "@/lib/domain/directory";
import { formatNaira } from "@/lib/domain/money";

/**
 * Formats an instant in Africa/Lagos time, for example
 * "Tue 2 Dec, 14:00". Africa/Lagos is UTC+1 all year, but we let
 * Intl handle the time zone so the label is always right.
 */
export function formatLagosDateTime(date: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Lagos",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
    .format(date);
}

/** A date only, in Africa/Lagos time, for example "27 Apr 2026". */
export function formatLagosDate(date: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Lagos",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

/** First letters of the first and last name, for the avatar. */
export function initials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return (first + last).toUpperCase();
}

type DoctorCardProps = {
  /** One directory entry, as returned by filterAndSortDoctors. */
  doctor: DirectoryEntry;
};

/**
 * Card for one doctor in the patient directory. A server component:
 * no client JavaScript. The whole card links to the doctor's page.
 */
export default function DoctorCard({ doctor }: DoctorCardProps) {
  const { id, fullName, specialty, city, languages, nextSlot } = doctor;

  return (
    <Link
      href={`/patient/doctors/${id}`}
      className="block rounded-card border border-divider bg-surface p-4 shadow-xs transition-shadow hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-800"
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="flex size-12 shrink-0 items-center justify-center rounded-full bg-brand-200 text-base font-semibold text-brand-800"
        >
          {initials(fullName)}
        </span>

        <div className="min-w-0 flex-1">
          <h3 className="text-base font-semibold leading-[28px] text-ink">
            {fullName}
          </h3>
          <p className="text-sm leading-[22px] text-ink-muted">
            {specialty}
            {city ? ` · ${city}` : ""}
          </p>
          {languages.length > 0 && (
            <p className="text-xs leading-[19px] text-ink-muted">
              {languages.join(", ")}
            </p>
          )}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-divider pt-3">
        <p className="text-sm leading-[22px] text-ink">
          {nextSlot === null ? (
            <span className="text-ink-muted">No upcoming slots</span>
          ) : (
            <>
              <span className="text-ink-muted">Next free: </span>
              {formatLagosDateTime(nextSlot)}
            </>
          )}
        </p>
        <p className="text-sm font-medium leading-[22px] text-ink">
          {formatNaira(doctor.consultationFeeKobo)}
        </p>
      </div>
    </Link>
  );
}
