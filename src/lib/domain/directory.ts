// Pure directory logic: filtering, sorting and slot top-up helpers.
// No framework imports, no side effects.

import {
  type AvailabilityFilter,
  isInsideWindow,
  windowFor,
} from "./windows";

/** A slot as supplied by callers. ISO strings or Dates. */
export interface SlotInput {
  start: string | Date;
  end: string | Date;
  /** True when an active appointment holds this slot. */
  booked: boolean;
}

/** A doctor as supplied by callers. */
export interface DoctorInput {
  id: string;
  fullName: string;
  specialty: string;
  city: string;
  bio: string;
  yearsOfExperience: number;
  consultationFeeKobo: number;
  languages: string[];
  verified: boolean;
  slots: SlotInput[];
}

/** A directory result: the doctor fields plus its next slot. */
export interface DirectoryEntry {
  id: string;
  fullName: string;
  specialty: string;
  city: string;
  bio: string;
  yearsOfExperience: number;
  consultationFeeKobo: number;
  languages: string[];
  verified: boolean;
  nextSlot: Date | null;
  /** "none" when nextSlot is null; otherwise an ISO string key. */
  nextSlotLabel: "none" | string;
}

export interface FilterOptions {
  specialty?: string;
  availability: AvailabilityFilter;
  now: Date;
}

/** Convert a slot start to a Date, without depending on Date parsing quirks. */
function toDate(value: string | Date): Date {
  return value instanceof Date ? value : new Date(value);
}

/**
 * Filters and sorts doctors for the directory.
 *
 * Unverified doctors are always dropped. An empty or whitespace-only
 * specialty is the same as no specialty, so it does not filter. When a
 * specialty is chosen only exact, case-insensitive, trimmed matches are
 * kept. Slots must start
 * strictly after `now`, inside the availability window and not booked. Under "any"
 * a doctor with no upcoming slot still appears, after doctors that have
 * one. Results are sorted by nextSlot ascending, then full name.
 */
export function filterAndSortDoctors(
  doctors: DoctorInput[],
  options: FilterOptions,
): DirectoryEntry[] {
  const { specialty, availability, now } = options;
  const window = windowFor(availability, now);
  const trimmed = specialty?.trim().toLowerCase();
  const wanted = trimmed ? trimmed : undefined;

  const entries: DirectoryEntry[] = [];

  for (const doctor of doctors) {
    if (!doctor.verified) continue;

    if (wanted !== undefined && doctor.specialty.trim().toLowerCase() !== wanted) {
      continue;
    }

    // Earliest slot that starts strictly after now and is inside the window.
    let nextSlot: Date | null = null;
    for (const slot of doctor.slots) {
      if (slot.booked) continue;
      const start = toDate(slot.start);
      if (!isInsideWindow(start, window)) continue;
      if (nextSlot === null || start.getTime() < nextSlot.getTime()) {
        nextSlot = start;
      }
    }

    if (nextSlot === null && availability !== "any") continue;

    entries.push({
      id: doctor.id,
      fullName: doctor.fullName,
      specialty: doctor.specialty,
      city: doctor.city,
      bio: doctor.bio,
      yearsOfExperience: doctor.yearsOfExperience,
      consultationFeeKobo: doctor.consultationFeeKobo,
      languages: doctor.languages,
      verified: doctor.verified,
      nextSlot,
      nextSlotLabel: nextSlot === null ? "none" : nextSlot.toISOString(),
    });
  }

  entries.sort((a, b) => {
    if (a.nextSlot === null && b.nextSlot !== null) return 1;
    if (a.nextSlot !== null && b.nextSlot === null) return -1;
    if (a.nextSlot !== null && b.nextSlot !== null) {
      const diff = a.nextSlot.getTime() - b.nextSlot.getTime();
      if (diff !== 0) return diff;
    }
    const byName = a.fullName.localeCompare(b.fullName, undefined, {
      sensitivity: "base",
    });
    if (byName !== 0) return byName;
    // Final tie-break on id so the order never depends on input order.
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });

  return entries;
}

/** Africa/Lagos is UTC+1 all year. */
const LAGOS_OFFSET_MINUTES = 60;

/**
 * Returns the day offsets 0 to 6 (today plus the next 6 days, Lagos time)
 * on which there is no slot starting that day. Backs the cron top-up:
 * after slots have been inserted for the missing days, a second run
 * finds nothing missing, so the job is idempotent.
 */
export function missingSlotDays(
  existingSlotStarts: (string | Date)[],
  now: Date,
): number[] {
  const seen = new Set<number>();

  for (const value of existingSlotStarts) {
    const start = toDate(value);
    // Shift into Lagos time to find the local calendar day, then anchor
    // that day to a UTC midnight to build a stable day key.
    const lagos = new Date(start.getTime() + LAGOS_OFFSET_MINUTES * 60_000);
    const key = Date.UTC(
      lagos.getUTCFullYear(),
      lagos.getUTCMonth(),
      lagos.getUTCDate(),
    );
    seen.add(key);
  }

  const lagosNow = new Date(now.getTime() + LAGOS_OFFSET_MINUTES * 60_000);
  const todayKey = Date.UTC(
    lagosNow.getUTCFullYear(),
    lagosNow.getUTCMonth(),
    lagosNow.getUTCDate(),
  );

  const missing: number[] = [];
  for (let offset = 0; offset <= 6; offset++) {
    const dayKey = todayKey + offset * 86_400_000;
    if (!seen.has(dayKey)) missing.push(offset);
  }
  return missing;
}
