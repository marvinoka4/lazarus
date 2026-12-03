// Specialty filter chips for the doctor directory.
// Server component: filters are plain links with search params, so they
// work without client JavaScript and are linkable.

import Link from "next/link";
import { SPECIALTIES } from "@/lib/domain/specialties";

/** Base path of the directory page. */
const DIRECTORY_PATH = "/patient/doctors";

/**
 * Builds a directory URL that keeps the other filter intact.
 * A null or empty value clears the param.
 */
export function buildDirectoryHref(
  param: "specialty" | "availability",
  value: string | null,
  other: { param: "specialty" | "availability"; value: string | null },
): string {
  const search = new URLSearchParams();
  const chosen: Array<["specialty" | "availability", string | null]> = [
    [param, value],
    [other.param, other.value],
  ];
  for (const [key, val] of chosen) {
    if (val) search.set(key, val);
  }
  const query = search.toString();
  return query ? `${DIRECTORY_PATH}?${query}` : DIRECTORY_PATH;
}

export interface SpecialtyChipsProps {
  /** The chosen specialty, or null for "All". */
  active: string | null;
  /** The chosen availability value, or null for the default ("any"). */
  availability: string | null;
}

const chipBase =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition-colors";
const chipActive =
  "border-transparent bg-brand-700 text-ink-on-brand hover:bg-brand-600";
const chipInactive =
  "border-border bg-surface text-ink hover:bg-surface-subtle";

export function SpecialtyChips({ active, availability }: SpecialtyChipsProps) {
  const chips: Array<{ label: string; value: string | null }> = [
    { label: "All", value: null },
    ...SPECIALTIES.map((s) => ({ label: s, value: s })),
  ];

  return (
    <nav aria-label="Filter by specialty" className="flex flex-wrap gap-2">
      {chips.map((chip) => {
        const isActive = chip.value === null ? active === null : active === chip.value;
        return (
          <Link
            key={chip.label}
            href={buildDirectoryHref("specialty", chip.value, {
              param: "availability",
              value: availability,
            })}
            aria-current={isActive ? "true" : undefined}
            className={`${chipBase} ${isActive ? chipActive : chipInactive}`}
          >
            {chip.label}
          </Link>
        );
      })}
    </nav>
  );
}
