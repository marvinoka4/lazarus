import { connection } from "next/server";
import Link from "next/link";

import { AvailabilityFilter } from "@/components/availability-filter";
import DoctorCard from "@/components/doctor-card";
import { SpecialtyChips } from "@/components/specialty-chips";
import { filterAndSortDoctors } from "@/lib/domain/directory";
import { directorySearchSchema } from "@/lib/validators";

import { loadDoctors } from "./load-doctors";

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
  const loaded = await loadDoctors(now);
  // A failed load is shown as a failure, not as an empty result.
  const entries = loaded.ok
    ? filterAndSortDoctors(loaded.doctors, { specialty, availability, now })
    : [];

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

      {!loaded.ok ? (
        <div
          role="alert"
          className="rounded-card border border-divider bg-surface-subtle px-4 py-12 text-center"
        >
          <p className="text-base leading-7 text-ink-muted">
            Could not load doctors. Try again.
          </p>
        </div>
      ) : entries.length === 0 ? (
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
