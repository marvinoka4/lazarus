// Availability filter for the doctor directory: a segmented control of
// links setting the `availability` search param, preserving `specialty`.

import Link from "next/link";
import { AVAILABILITY_OPTIONS } from "@/lib/domain/specialties";
import { buildDirectoryHref } from "./specialty-chips";

export interface AvailabilityFilterProps {
  /** The chosen availability, or null for the default ("any"). */
  active: string | null;
  /** The chosen specialty, or null when not filtered. */
  specialty: string | null;
}

const segmentBase =
  "inline-flex min-h-11 flex-1 items-center justify-center px-4 py-2 text-sm font-medium transition-colors";
const segmentActive = "rounded-full bg-brand-700 text-ink-on-brand";
const segmentInactive = "rounded-full text-ink-muted hover:text-ink";

export function AvailabilityFilter({
  active,
  specialty,
}: AvailabilityFilterProps) {
  const resolved = active ?? "any";

  return (
    <div
      role="group"
      aria-label="Filter by availability"
      className="flex items-center gap-1 rounded-full bg-surface-subtle p-1"
    >
      {AVAILABILITY_OPTIONS.map((option) => {
        const isActive = option.value === resolved;
        // "any" is the default: the link clears the param so the base
        // state has a clean URL.
        const value =
          option.value === "any" ? null : option.value;
        return (
          <Link
            key={option.value}
            href={buildDirectoryHref("availability", value, {
              param: "specialty",
              value: specialty,
            })}
            aria-current={isActive ? "true" : undefined}
            className={`${segmentBase} ${isActive ? segmentActive : segmentInactive}`}
          >
            {option.label}
          </Link>
        );
      })}
    </div>
  );
}
