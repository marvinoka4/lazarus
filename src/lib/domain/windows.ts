// Window boundary helpers for the doctor directory.
// Africa/Lagos is UTC+1 all year, so we shift UTC by 60 minutes
// to get the local calendar day, with no date library.

/** The Lagos offset from UTC, in minutes. Fixed all year. */
const LAGOS_OFFSET_MINUTES = 60;

/** Availability filter values used by the directory. */
export type AvailabilityFilter = "today" | "next7" | "any";

/** A window from start to end. `end` is null when there is no upper bound. */
export interface TimeWindow {
  start: Date;
  end: Date | null;
}

/** Shift an instant into "Lagos time" as a plain number of ms since epoch. */
function toLagosMs(now: Date): number {
  return now.getTime() + LAGOS_OFFSET_MINUTES * 60_000;
}

/** Shift Lagos ms back to a UTC Date. */
function fromLagosMs(ms: number): Date {
  return new Date(ms - LAGOS_OFFSET_MINUTES * 60_000);
}

/**
 * 23:59:59.999 Africa/Lagos on the day that is `dayOffset` days after
 * `now`'s Lagos day, returned as a UTC Date (22:59:59.999 UTC).
 */
export function lagosDayEnd(now: Date, dayOffset: number): Date {
  const lagosMs = toLagosMs(now);
  const day = new Date(lagosMs);
  // Zero out the Lagos time-of-day, then add the offset in days and
  // set the end-of-day time.
  const startOfLagosDay = Date.UTC(
    day.getUTCFullYear(),
    day.getUTCMonth(),
    day.getUTCDate(),
  );
  const endOfLagosDay =
    startOfLagosDay +
    dayOffset * 86_400_000 +
    (23 * 3_600_000 + 59 * 60_000 + 59_000 + 999);
  return fromLagosMs(endOfLagosDay);
}

/**
 * The {start, end} window for an availability filter, in Lagos time.
 * "today": now until 23:59:59.999 Lagos on the current day.
 * "next7": now until 23:59:59.999 Lagos on the 7th day, today counting
 * as day 1 (so dayOffset 6).
 * "any": no end bound.
 */
export function windowFor(filter: AvailabilityFilter, now: Date): TimeWindow {
  switch (filter) {
    case "today":
      return { start: now, end: lagosDayEnd(now, 0) };
    case "next7":
      return { start: now, end: lagosDayEnd(now, 6) };
    case "any":
      return { start: now, end: null };
  }
}

/** True when a slot start is strictly after `now` and inside the window. */
export function isInsideWindow(slotStart: Date, window: TimeWindow): boolean {
  if (slotStart.getTime() <= window.start.getTime()) return false;
  if (window.end === null) return true;
  // A slot exactly at the end (23:59:59.999) counts as inside, but a
  // slot at or past the end of the day boundary does not.
  return slotStart.getTime() <= window.end.getTime();
}
