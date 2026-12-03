import { describe, expect, it } from "vitest";

import { filterAndSortDoctors, type DoctorInput } from "./directory";
import { isInsideWindow, lagosDayEnd, windowFor } from "./windows";

/** A `now` of 22:58 UTC, which is 23:58 Lagos, still inside today. */
const NOW_22_58 = new Date("2026-03-10T22:58:00.000Z");

/** Build a verified doctor with the given slots. */
function doctor(
  id: string,
  fullName: string,
  slots: { start: string; end: string; booked: boolean }[],
): DoctorInput {
  return {
    id,
    fullName,
    specialty: "General practice",
    city: "Lagos",
    bio: "A fictional doctor.",
    yearsOfExperience: 5,
    consultationFeeKobo: 150_000,
    languages: ["English"],
    verified: true,
    slots,
  };
}

describe("windowFor today near end of the Lagos day", () => {
  it("ends the today window at 22:59:59.999 UTC on the same day", () => {
    const window = windowFor("today", NOW_22_58);
    expect(window.start).toEqual(NOW_22_58);
    expect(window.end).toEqual(new Date("2026-03-10T22:59:59.999Z"));
  });

  it("keeps a slot at 22:59 UTC inside the today window", () => {
    const window = windowFor("today", NOW_22_58);
    expect(isInsideWindow(new Date("2026-03-10T22:59:00.000Z"), window)).toBe(
      true,
    );
  });

  it("drops a slot at or before now", () => {
    const window = windowFor("today", NOW_22_58);
    expect(isInsideWindow(NOW_22_58, window)).toBe(false);
    expect(
      isInsideWindow(new Date("2026-03-10T22:57:00.000Z"), window),
    ).toBe(false);
  });

  it("drops a slot after the end of the Lagos day", () => {
    const window = windowFor("today", NOW_22_58);
    expect(
      isInsideWindow(new Date("2026-03-11T00:00:00.000Z"), window),
    ).toBe(false);
  });
});

describe("a slot exactly at the window end", () => {
  it("counts as inside the window", () => {
    const window = windowFor("today", NOW_22_58);
    const slot = new Date("2026-03-10T22:59:59.999Z");
    expect(isInsideWindow(slot, window)).toBe(true);
  });
});

describe("the day 7 boundary", () => {
  it("ends next7 at 22:59:59.999 UTC six Lagos days later", () => {
    const end = lagosDayEnd(NOW_22_58, 6);
    expect(end).toEqual(new Date("2026-03-16T22:59:59.999Z"));
  });

  it("keeps a slot exactly at the next7 end inside", () => {
    const window = windowFor("next7", NOW_22_58);
    const slot = new Date("2026-03-16T22:59:59.999Z");
    expect(isInsideWindow(slot, window)).toBe(true);
  });

  it("drops a slot one instant past the next7 end", () => {
    const window = windowFor("next7", NOW_22_58);
    const slot = new Date("2026-03-16T23:00:00.000Z");
    expect(isInsideWindow(slot, window)).toBe(false);
  });
});

describe("the any time filter", () => {
  it("shows a doctor with no upcoming slots, after doctors with slots", () => {
    const withSlot = doctor("d1", "Ada Obi", [
      {
        start: "2026-03-10T23:10:00.000Z",
        end: "2026-03-11T00:10:00.000Z",
        booked: false,
      },
    ]);
    const withoutSlot = doctor("d2", "Bola Ude", []);
    const result = filterAndSortDoctors([withoutSlot, withSlot], {
      availability: "any",
      now: NOW_22_58,
    });

    expect(result).toHaveLength(2);
    expect(result[0].id).toBe("d1");
    expect(result[0].nextSlot).not.toBeNull();
    expect(result[1].id).toBe("d2");
    expect(result[1].nextSlot).toBeNull();
    expect(result[1].nextSlotLabel).toBe("none");
  });

  it("keeps nextSlot null when all slots are past or outside the window", () => {
    const past = doctor("d1", "Ada Obi", [
      {
        start: "2026-03-10T22:00:00.000Z",
        end: "2026-03-10T23:00:00.000Z",
        booked: false,
      },
    ]);
    const result = filterAndSortDoctors([past], {
      availability: "any",
      now: NOW_22_58,
    });
    expect(result[0].nextSlot).toBeNull();
  });

  it("ignores booked slots when choosing the next slot", () => {
    const d = doctor("d1", "Ada Obi", [
      {
        start: "2026-03-10T23:10:00.000Z",
        end: "2026-03-11T00:10:00.000Z",
        booked: true,
      },
      {
        start: "2026-03-11T09:00:00.000Z",
        end: "2026-03-11T10:00:00.000Z",
        booked: false,
      },
    ]);
    const result = filterAndSortDoctors([d], {
      availability: "any",
      now: NOW_22_58,
    });
    expect(result[0].nextSlot).toEqual(new Date("2026-03-11T09:00:00.000Z"));
  });

  it("drops a doctor whose only slot is booked under a date filter", () => {
    const d = doctor("d1", "Ada Obi", [
      {
        start: "2026-03-10T23:10:00.000Z",
        end: "2026-03-11T00:10:00.000Z",
        booked: true,
      },
    ]);
    const result = filterAndSortDoctors([d], {
      availability: "next7",
      now: NOW_22_58,
    });
    expect(result).toHaveLength(0);
  });
});

describe("lagosDayEnd across Lagos midnight", () => {
  it("uses the next UTC day when now is 23:30 UTC, 00:30 Lagos", () => {
    const now = new Date("2026-03-10T23:30:00.000Z");
    // In Lagos this is 00:30 on 11 March, so the Lagos day is the
    // UTC day plus one.
    const end = lagosDayEnd(now, 0);
    expect(end).toEqual(new Date("2026-03-11T22:59:59.999Z"));
  });

  it("keeps a slot after midnight UTC inside the Lagos day that follows midnight", () => {
    const now = new Date("2026-03-10T23:30:00.000Z");
    const window = windowFor("today", now);
    // A slot at 23:35 UTC, 00:05 Lagos on 11 March, is inside the
    // current Lagos day because the window spans midnight.
    expect(isInsideWindow(new Date("2026-03-10T23:35:00.000Z"), window)).toBe(
      true,
    );
  });

  it("keeps a slot before now outside the window even after midnight", () => {
    const now = new Date("2026-03-10T23:30:00.000Z");
    const window = windowFor("today", now);
    // 22:30 UTC on 10 March is 23:30 Lagos on 10 March, the previous
    // Lagos day, and also before now.
    expect(isInsideWindow(new Date("2026-03-10T22:30:00.000Z"), window)).toBe(
      false,
    );
  });
});
