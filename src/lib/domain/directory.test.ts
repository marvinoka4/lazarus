// Unit tests for the doctor directory filter.
// Bug condition exploration: a blank specialty must mean "no filter".
// Demo data is fictional.

import { describe, expect, it } from "vitest";
import { filterAndSortDoctors, type DoctorInput } from "./directory";

const NOW = new Date("2030-03-04T10:00:00.000Z");

function minutesFromNow(minutes: number): Date {
  return new Date(NOW.getTime() + minutes * 60_000);
}

function doctor(
  id: string,
  fullName: string,
  specialty: string,
  slotOffsetsMinutes: number[],
  verified = true,
): DoctorInput {
  return {
    id,
    fullName,
    specialty,
    city: "Lagos",
    bio: "A careful, fictional demo doctor.",
    yearsOfExperience: 10,
    consultationFeeKobo: 1_000_000,
    languages: ["English"],
    verified,
    slots: slotOffsetsMinutes.map((m) => ({
      start: minutesFromNow(m),
      end: minutesFromNow(m + 30),
      booked: false,
    })),
  };
}

// Dr Ada has a slot in 2 days, Dr Bisi in 10 days (outside next7), Dr Chidi has none.
const ada = doctor("d1", "Ada Eze", "Paediatrics", [2 * 1440]);
const bisi = doctor("d2", "Bisi Ojo", "Dermatology", [10 * 1440]);
const chidi = doctor("d3", "Chidi Nwa", "Cardiology", []);
const doctors = [ada, bisi, chidi];

const ids = (entries: { id: string }[]) => entries.map((e) => e.id);

describe("filterAndSortDoctors with a blank specialty", () => {
  it.each([
    ["empty string", ""],
    ["spaces only", "   "],
    ["tab and newline", "\t\n"],
  ])("lists every verified doctor for %s with availability any", (_label, specialty) => {
    const result = filterAndSortDoctors(doctors, {
      specialty,
      availability: "any",
      now: NOW,
    });
    expect(ids(result).sort()).toEqual(["d1", "d2", "d3"]);
  });

  it("lists only doctors with a free slot in the window for next7", () => {
    const result = filterAndSortDoctors(doctors, {
      specialty: "",
      availability: "next7",
      now: NOW,
    });
    expect(ids(result)).toEqual(["d1"]);
  });
});

describe("filterAndSortDoctors tie-break", () => {
  it("orders two same-name doctors by id for either input order", () => {
    const first = doctor("a-1", "Ngozi Bello", "Paediatrics", []);
    const second = doctor("b-2", "Ngozi Bello", "Paediatrics", []);
    const options = { specialty: "", availability: "any" as const, now: NOW };
    const forward = filterAndSortDoctors([first, second], options);
    const backward = filterAndSortDoctors([second, first], options);
    expect(ids(forward)).toEqual(["a-1", "b-2"]);
    expect(ids(backward)).toEqual(["a-1", "b-2"]);
  });
});

describe("filterAndSortDoctors with a non-blank specialty (preservation)", () => {
  it("still matches a padded, mixed-case specialty exactly", () => {
    const result = filterAndSortDoctors(doctors, {
      specialty: "  paediatrics ",
      availability: "any",
      now: NOW,
    });
    expect(ids(result)).toEqual(["d1"]);
  });

  it("never lists unverified doctors", () => {
    const unverified = doctor("d4", "Dara Ade", "Paediatrics", [60], false);
    const result = filterAndSortDoctors([...doctors, unverified], {
      specialty: "Paediatrics",
      availability: "any",
      now: NOW,
    });
    expect(ids(result)).toEqual(["d1"]);
  });

  it("does not list a doctor with a blank specialty for a non-blank filter", () => {
    const blankSpecialty = doctor("d5", "Emeka Oka", "  ", [60]);
    const result = filterAndSortDoctors([...doctors, blankSpecialty], {
      specialty: "Paediatrics",
      availability: "any",
      now: NOW,
    });
    expect(ids(result)).toEqual(["d1"]);
  });

  it("returns an empty list for an unknown specialty", () => {
    const result = filterAndSortDoctors(doctors, {
      specialty: "Astrology",
      availability: "any",
      now: NOW,
    });
    expect(result).toEqual([]);
  });
});
