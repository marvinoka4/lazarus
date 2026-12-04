// Property-based tests for the doctor directory.
// Each test below maps to a Correctness Property in
// .kiro/specs/foundation/design.md and runs at least 100 iterations.

import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { filterAndSortDoctors, missingSlotDays } from "./directory";
import { windowFor, type AvailabilityFilter } from "./windows";
import type { DoctorInput } from "./directory";

/** The six seeded specialties (from the design's seed plan). */
const SPECIALTIES = [
  "General practice",
  "Paediatrics",
  "Obstetrics and gynaecology",
  "Dermatology",
  "Cardiology",
  "Mental health",
] as const;

/** Small name pool so ties on full name occur naturally. */
const NAME_POOL = [
  "Ada Eze",
  "Bisi Ojo",
  "Chidi Nwa",
  "Dara Ade",
  "Emeka Oka",
  "Fatima Bello",
  "Grace Iyi",
  "Hauwa Sani",
  "Ife Ade",
  "Jide Ola",
  "Kemi Oye",
  "Lami Musa",
] as const;

const MIN_RUNS = 100;

/** Slot start offsets (minutes from now), spread across the key buckets. */
const arbSlotOffset = fc.oneof(
  fc.integer({ min: -720, max: 0 }), // before now
  fc.integer({ min: 1, max: 120 }), // soon, likely today
  fc.integer({ min: 1, max: 6 * 1440 }), // within 7 days
  fc.integer({ min: 8 * 1440, max: 14 * 1440 }), // beyond 7 days
);

/** A chosen specialty, with random casing so matches must be case-insensitive. */
const arbSpecialtyInput = fc
  .constantFrom(...SPECIALTIES)
  .chain((s) =>
    fc.integer({ min: 0, max: 2 }).map((k) =>
      k === 0 ? s : k === 1 ? s.toUpperCase() : s.toLowerCase(),
    ),
  );

const arbAvailability: fc.Arbitrary<AvailabilityFilter> = fc.constantFrom(
  "today",
  "next7",
  "any",
);

function doctorsArb(now: Date): fc.Arbitrary<DoctorInput[]> {
  const one = fc
    .record({
      id: fc.uuid(),
      fullName: fc.constantFrom(...NAME_POOL),
      specialty: fc.constantFrom(...SPECIALTIES),
      city: fc.constantFrom("Lagos", "Abuja"),
      bio: fc.constant("A careful, fictional demo doctor."),
      yearsOfExperience: fc.integer({ min: 0, max: 40 }),
      consultationFeeKobo: fc.integer({ min: 0, max: 50_000_000 }),
      languages: fc.uniqueArray(
        fc.constantFrom("English", "Yoruba", "Hausa", "Igbo"),
      ),
      verified: fc.boolean(),
      slotOffsets: fc.array(
        fc.record({ offset: arbSlotOffset, booked: fc.boolean() }),
        { maxLength: 8 },
      ),
    })
    .map((r) => {
      const slots = r.slotOffsets.map(({ offset, booked }) => {
        const start = new Date(now.getTime() + offset * 60_000);
        return {
          start,
          end: new Date(start.getTime() + 30 * 60_000),
          booked,
        };
      });
      return {
        id: r.id,
        fullName: r.fullName,
        specialty: r.specialty,
        city: r.city,
        bio: r.bio,
        yearsOfExperience: r.yearsOfExperience,
        consultationFeeKobo: r.consultationFeeKobo,
        languages: r.languages,
        verified: r.verified,
        slots,
      } satisfies DoctorInput;
    });

  return fc.array(one, { maxLength: 8 });
}

/** Deterministic shuffle (seeded Fisher-Yates) for permutation checks. */
function shuffled<T>(items: T[], seed: number): T[] {
  const arr = [...items];
  let s = seed >>> 0;
  const rnd = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const norm = (s: string) => s.trim().toLowerCase();

/** Independent oracle: does this doctor have a qualifying slot for the filter? */
function hasQualifyingSlot(
  doctor: DoctorInput,
  availability: AvailabilityFilter,
  now: Date,
): boolean {
  if (availability === "any") return true;
  const w = windowFor(availability, now);
  return doctor.slots.some((slot) => {
    if (slot.booked) return false;
    const t = slot.start instanceof Date ? slot.start : new Date(slot.start);
    return t.getTime() > now.getTime() && t.getTime() <= w.end!.getTime();
  });
}

/** Everything the directory properties need, generated together. */
interface Bundle {
  now: Date;
  doctors: DoctorInput[];
  specialty: string | undefined;
  availability: AvailabilityFilter;
  seed: number;
}

const arbNow = fc.date({
  noInvalidDate: true,
  min: new Date("2024-01-01T00:00:00.000Z"),
  max: new Date("2034-12-31T23:59:59.999Z"),
});

const arbBundle: fc.Arbitrary<Bundle> = arbNow.chain((now) =>
    fc
      .tuple(
        doctorsArb(now),
        fc.option(arbSpecialtyInput, { nil: undefined }),
        arbAvailability,
        fc.integer(),
      )
      .map(([doctors, specialty, availability, seed]) => ({
        now,
        doctors,
        specialty,
        availability,
        seed,
      })),
  );

describe("filterAndSortDoctors (properties)", () => {
  it("[foundation][P1] Specialty match", () => {
    // Validates: Requirements 4.2, 4.4, 8.2
    fc.assert(
      fc.property(arbBundle, (b) => {
        const results = filterAndSortDoctors(b.doctors, {
          specialty: b.specialty,
          availability: b.availability,
          now: b.now,
        });

        if (b.specialty !== undefined) {
          for (const r of results) {
            expect(norm(r.specialty)).toBe(norm(b.specialty));
          }
        }

        // Every result is a verified doctor from the input.
        const byId = new Map(b.doctors.map((d) => [d.id, d]));
        for (const r of results) {
          expect(byId.get(r.id)?.verified).toBe(true);
        }

        // With no specialty and "any" availability, every verified doctor
        // is a candidate and appears.
        if (b.specialty === undefined && b.availability === "any") {
          const verifiedIds = b.doctors
            .filter((d) => d.verified)
            .map((d) => d.id);
          const resultIds = results.map((r) => r.id);
          for (const id of verifiedIds) {
            expect(resultIds).toContain(id);
          }
        }
      }),
      { numRuns: MIN_RUNS },
    );
  });

  it("[foundation][P2] Window membership", () => {
    // Validates: Requirements 4.3, 4.4, 8.2
    fc.assert(
      fc.property(arbBundle, (b) => {
        const results = filterAndSortDoctors(b.doctors, {
          specialty: b.specialty,
          availability: b.availability,
          now: b.now,
        });

        if (b.availability === "any") {
          // Under "any" every verified, specialty-matching doctor appears.
          const expected = b.doctors
            .filter(
              (d) =>
                d.verified &&
                (b.specialty === undefined ||
                  norm(d.specialty) === norm(b.specialty)),
            )
            .map((d) => d.id);
          const got = results.map((r) => r.id);
          for (const id of expected) expect(got).toContain(id);
          return;
        }

        const byId = new Map(b.doctors.map((d) => [d.id, d]));
        const w = windowFor(b.availability, b.now);
        for (const r of results) {
          // Under "today"/"next7" a doctor only appears with a next slot,
          // and that slot starts strictly after now and inside the window.
          expect(r.nextSlot).not.toBeNull();
          if (r.nextSlot !== null) {
            expect(r.nextSlot.getTime()).toBeGreaterThan(b.now.getTime());
            expect(r.nextSlot.getTime()).toBeLessThanOrEqual(w.end!.getTime());
            // The next slot always comes from a free (not booked) slot.
            const source = byId.get(r.id)!;
            const nextMs = r.nextSlot.getTime();
            expect(
              source.slots.some(
                (s) => !s.booked && new Date(s.start).getTime() === nextMs,
              ),
            ).toBe(true);
          }
        }
      }),
      { numRuns: MIN_RUNS },
    );
  });

  it("[foundation][P3] Verified only", () => {
    // Validates: Requirements 4.8, 8.2
    fc.assert(
      fc.property(arbBundle, (b) => {
        const unverified = new Set(
          b.doctors.filter((d) => !d.verified).map((d) => d.id),
        );
        for (const availability of ["today", "next7", "any"] as const) {
          for (const specialty of [undefined, b.specialty]) {
            const results = filterAndSortDoctors(b.doctors, {
              specialty,
              availability,
              now: b.now,
            });
            for (const r of results) {
              expect(unverified.has(r.id)).toBe(false);
            }
          }
        }
      }),
      { numRuns: MIN_RUNS },
    );
  });

  it("[foundation][P4] Deterministic sorting", () => {
    // Validates: Requirements 4.5, 4.6, 8.2
    fc.assert(
      fc.property(arbBundle, (b) => {
        const run = (doctors: DoctorInput[]) =>
          filterAndSortDoctors(doctors, {
            specialty: b.specialty,
            availability: b.availability,
            now: b.now,
          });

        const first = run(b.doctors);
        const second = run(shuffled(b.doctors, b.seed));
        // Permutation of the input does not change the output order.
        expect(second.map((r) => r.id)).toEqual(first.map((r) => r.id));

        // Ordering: next slot ascending, nulls last, ties by name (case-insensitive).
        for (let i = 0; i + 1 < first.length; i++) {
          const a = first[i];
          const c = first[i + 1];
          if (a.nextSlot === null) {
            expect(c.nextSlot).toBeNull();
            expect(norm(a.fullName) <= norm(c.fullName)).toBe(true);
          } else if (c.nextSlot === null) {
            // fine: nulls sort last
          } else if (a.nextSlot.getTime() !== c.nextSlot.getTime()) {
            expect(a.nextSlot.getTime()).toBeLessThan(c.nextSlot.getTime());
          } else {
            expect(norm(a.fullName) <= norm(c.fullName)).toBe(true);
          }
        }
      }),
      { numRuns: MIN_RUNS },
    );
  });

  it("[foundation][P5] Completeness", () => {
    // Validates: Requirements 4.1, 4.4, 8.2
    fc.assert(
      fc.property(arbBundle, (b) => {
        const results = filterAndSortDoctors(b.doctors, {
          specialty: b.specialty,
          availability: b.availability,
          now: b.now,
        });
        const got = new Set(results.map((r) => r.id));

        const expected = b.doctors.filter(
          (d) =>
            d.verified &&
            (b.specialty === undefined ||
              norm(d.specialty) === norm(b.specialty)) &&
            hasQualifyingSlot(d, b.availability, b.now),
        );

        for (const d of expected) {
          expect(got.has(d.id)).toBe(true);
        }

        // Under "any" the result set is exactly the expected set.
        if (b.availability === "any") {
          expect(got.size).toBe(expected.length);
        }
      }),
      { numRuns: MIN_RUNS },
    );
  });
});

/** Blank specialties: empty, or any mix of spaces, tabs and newlines. */
const arbBlankSpecialty = fc
  .array(fc.constantFrom(" ", "\t", "\n", "\r"), { maxLength: 6 })
  .map((chars) => chars.join(""));

describe("filterAndSortDoctors with a blank specialty (properties)", () => {
  it("[doctor-directory-empty-fix][P1] Blank specialty equals no filter", () => {
    // Validates: Requirements 1.1, 1.2, 2.1, 2.2
    fc.assert(
      fc.property(
        arbNow.chain((now) =>
          fc.tuple(
            fc.constant(now),
            doctorsArb(now),
            arbAvailability,
            arbBlankSpecialty,
          ),
        ),
        ([now, doctors, availability, blank]) => {
          const withBlank = filterAndSortDoctors(doctors, {
            specialty: blank,
            availability,
            now,
          });
          const withNone = filterAndSortDoctors(doctors, {
            specialty: undefined,
            availability,
            now,
          });
          expect(withBlank).toEqual(withNone);
        },
      ),
      { numRuns: MIN_RUNS },
    );
  });
});

/** Whitespace padding that is never empty on its own side by design. */
const arbPadding = arbBlankSpecialty;

describe("filterAndSortDoctors with a non-blank specialty (preservation properties)", () => {
  it("[doctor-directory-empty-fix][P2] Padding and casing are ignored", () => {
    // Validates: Requirements 3.1
    fc.assert(
      fc.property(
        arbNow.chain((now) =>
          fc.tuple(
            fc.constant(now),
            doctorsArb(now),
            arbAvailability,
            fc.constantFrom(...SPECIALTIES),
            fc.constantFrom("same", "upper", "lower"),
            arbPadding,
            arbPadding,
          ),
        ),
        ([now, doctors, availability, plain, casing, left, right]) => {
          const variant =
            casing === "upper"
              ? plain.toUpperCase()
              : casing === "lower"
                ? plain.toLowerCase()
                : plain;
          const padded = `${left}${variant}${right}`;
          const a = filterAndSortDoctors(doctors, {
            specialty: padded,
            availability,
            now,
          });
          const b = filterAndSortDoctors(doctors, {
            specialty: plain,
            availability,
            now,
          });
          expect(a).toEqual(b);
        },
      ),
      { numRuns: MIN_RUNS },
    );
  });

  it("[doctor-directory-empty-fix][P2] Every entry matches the trimmed, lower-cased specialty", () => {
    // Validates: Requirements 3.1
    fc.assert(
      fc.property(
        arbNow.chain((now) =>
          fc.tuple(
            fc.constant(now),
            doctorsArb(now),
            arbAvailability,
            arbSpecialtyInput,
            arbPadding,
            arbPadding,
          ),
        ),
        ([now, doctors, availability, specialty, left, right]) => {
          const results = filterAndSortDoctors(doctors, {
            specialty: `${left}${specialty}${right}`,
            availability,
            now,
          });
          for (const r of results) {
            expect(norm(r.specialty)).toBe(norm(specialty));
          }
        },
      ),
      { numRuns: MIN_RUNS },
    );
  });

  it("[doctor-directory-empty-fix][P2] An unknown specialty returns no doctors", () => {
    // Validates: Requirements 3.3
    fc.assert(
      fc.property(
        arbNow.chain((now) =>
          fc.tuple(
            fc.constant(now),
            doctorsArb(now),
            arbAvailability,
            fc.constantFrom("Astrology", "Podiatry", "Zoology", "Sleep clinic"),
            arbPadding,
          ),
        ),
        ([now, doctors, availability, unknown, pad]) => {
          const results = filterAndSortDoctors(doctors, {
            specialty: `${pad}${unknown}${pad}`,
            availability,
            now,
          });
          expect(results).toEqual([]);
        },
      ),
      { numRuns: MIN_RUNS },
    );
  });
});

describe("missingSlotDays (properties)", () => {
  it("[foundation][P6] Top-up idempotence", () => {
    // Validates: Requirements 7.6
    fc.assert(
      fc.property(
        arbNow,
        fc.array(fc.integer({ min: -1440, max: 14 * 1440 }), {
          maxLength: 20,
        }),
        (now, offsets) => {
          // Distinct offsets so the starting set has no duplicate starts.
          const unique = [...new Set(offsets)];
          const starts = unique.map((m) => new Date(now.getTime() + m * 60_000));

          const missing = missingSlotDays(starts, now);
          // Only offsets 0..6 can be missing.
          for (const d of missing) {
            expect(d).toBeGreaterThanOrEqual(0);
            expect(d).toBeLessThanOrEqual(6);
          }

          // Model the insert: a slot at 09:00 Africa/Lagos on each missing day.
          const lagos = new Date(now.getTime() + 60 * 60_000);
          const dayStart = Date.UTC(
            lagos.getUTCFullYear(),
            lagos.getUTCMonth(),
            lagos.getUTCDate(),
          );
          const inserted = missing.map(
            (d) => new Date(dayStart + d * 86_400_000 + 9 * 3_600_000 - 60 * 60_000),
          );

          const all = [...starts, ...inserted];

          // A second pass finds nothing missing.
          expect(missingSlotDays(all, now)).toEqual([]);

          // No duplicate (doctor_id, start_time): starts are unique per doctor.
          const keys = new Set(all.map((d) => d.getTime()));
          expect(keys.size).toBe(all.length);
        },
      ),
      { numRuns: MIN_RUNS },
    );
  });
});
