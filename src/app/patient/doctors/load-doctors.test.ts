import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

interface QueryError {
  code: string;
  message: string;
  details?: string;
  hint?: string;
}

const state = vi.hoisted(() => ({
  doctors: { data: [] as unknown[], error: null as unknown },
  slots: { data: [] as unknown[], error: null as unknown },
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: (table: string) => {
      const result = table === "doctors" ? state.doctors : state.slots;
      const chain = {
        select: () => chain,
        eq: () => (table === "doctors" ? Promise.resolve(result) : chain),
        gte: () => Promise.resolve(result),
      };
      return chain;
    },
  }),
}));

import { loadDoctors } from "./load-doctors";

const now = new Date("2030-01-01T09:00:00Z");

const doctorRow = (id: string, name: string) => ({
  id,
  specialty: "Paediatrics",
  bio: "Fictional demo doctor.",
  years_of_experience: 8,
  consultation_fee_kobo: 500000,
  languages: ["English"],
  city: "Lagos",
  verified: true,
  profiles: { full_name: name },
});

const slotRow = (doctorId: string, start: string, end: string) => ({
  doctor_id: doctorId,
  start_time: start,
  end_time: end,
  booked: false,
});

describe("loadDoctors", () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    state.doctors = { data: [], error: null };
    state.slots = { data: [], error: null };
    errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    errorSpy.mockRestore();
  });

  it("groups slots under the right doctor", async () => {
    state.doctors.data = [
      doctorRow("d1", "Dr Demo One"),
      doctorRow("d2", "Dr Demo Two"),
    ];
    state.slots.data = [
      slotRow("d2", "2030-01-02T09:00:00Z", "2030-01-02T09:30:00Z"),
      slotRow("d1", "2030-01-03T09:00:00Z", "2030-01-03T09:30:00Z"),
      slotRow("d1", "2030-01-04T09:00:00Z", "2030-01-04T09:30:00Z"),
    ];

    const result = await loadDoctors(now);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const one = result.doctors.find((d) => d.id === "d1");
    const two = result.doctors.find((d) => d.id === "d2");
    expect(one?.fullName).toBe("Dr Demo One");
    expect(one?.slots.map((s) => s.start)).toEqual([
      "2030-01-03T09:00:00Z",
      "2030-01-04T09:00:00Z",
    ]);
    expect(two?.slots).toHaveLength(1);
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("returns an empty list, not a failure, when there are no rows", async () => {
    expect(await loadDoctors(now)).toEqual({ ok: true, doctors: [] });
  });

  it("fails when the doctors query fails", async () => {
    state.doctors.error = { code: "42501", message: "permission denied" };
    expect(await loadDoctors(now)).toEqual({ ok: false });
  });

  it("fails when the slots query fails", async () => {
    state.slots.error = { code: "42501", message: "permission denied" };
    expect(await loadDoctors(now)).toEqual({ ok: false });
  });

  it("logs only the code and message", async () => {
    const error: QueryError = {
      code: "XX000",
      message: "something broke",
      details: "SECRET-DETAILS",
      hint: "SECRET-HINT",
    };
    state.doctors.error = error;
    state.slots.error = error;

    await loadDoctors(now);

    expect(errorSpy).toHaveBeenCalledTimes(2);
    for (const call of errorSpy.mock.calls) {
      const logged = JSON.stringify(call);
      expect(logged).toContain("XX000");
      expect(logged).toContain("something broke");
      expect(logged).not.toContain("SECRET-DETAILS");
      expect(logged).not.toContain("SECRET-HINT");
    }
  });
});
