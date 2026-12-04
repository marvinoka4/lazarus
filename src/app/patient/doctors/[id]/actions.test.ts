import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fc from "fast-check";

const revalidatePath = vi.fn();

vi.mock("next/cache", () => ({
  revalidatePath: (...args: unknown[]) => revalidatePath(...args),
}));

const DOCTOR_ID = "5b0c2f0e-3a53-4c3b-9d1e-1f2a3b4c5d6e";
const SLOT_ID = "8f14e45f-ceea-4d67-a1b0-0a1b2c3d4e5f";

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "user-1" } } }) },
    rpc: async () => ({
      data: {
        doctor_id: DOCTOR_ID,
        starts_at: "2030-01-01T09:00:00.000Z",
      },
      error: null,
    }),
    from: () => ({
      select: () => ({
        eq: () => ({
          single: async () => ({ data: { full_name: "Dr Test" } }),
        }),
      }),
    }),
  }),
}));

import { bookAppointmentAction } from "./actions";

/**
 * Bug condition exploration test (Property 1).
 * Expected to FAIL on unfixed code. Validates: Requirements 2.1, 2.4, 2.7
 */
describe("bookAppointmentAction refresh targets", () => {
  const spies: ReturnType<typeof vi.spyOn>[] = [];

  beforeEach(() => {
    revalidatePath.mockClear();
    for (const m of ["log", "info", "warn", "error", "debug"] as const) {
      spies.push(vi.spyOn(console, m).mockImplementation(() => {}));
    }
  });

  afterEach(() => {
    spies.forEach((s) => s.mockRestore());
    spies.length = 0;
  });

  it("refreshes the doctor page, the directory and the appointments list", async () => {
    const result = await bookAppointmentAction({
      slotId: SLOT_ID,
      symptomText: "Mild headache for two days",
    });
    expect(result.ok).toBe(true);

    const paths = revalidatePath.mock.calls.map((c) => c[0]);
    expect(paths).toContain(`/patient/doctors/${DOCTOR_ID}`);
    expect(paths).toContain("/patient/doctors");
    expect(paths).toContain("/patient/appointments");
  });

  it("never exposes symptom text in the result, refresh arguments or console", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.string({ minLength: 8, maxLength: 60 }).filter((s) => s.trim().length >= 8),
        async (text) => {
          revalidatePath.mockClear();
          const result = await bookAppointmentAction({
            slotId: SLOT_ID,
            symptomText: text,
          });
          const trimmed = text.trim();
          expect(JSON.stringify(result)).not.toContain(trimmed);
          expect(JSON.stringify(revalidatePath.mock.calls)).not.toContain(trimmed);
          const logged = JSON.stringify(spies.flatMap((s) => s.mock.calls));
          expect(logged).not.toContain(trimmed);

          // The refresh list must also be complete for any symptom text.
          const paths = revalidatePath.mock.calls.map((c) => c[0]);
          expect(paths).toContain("/patient/doctors");
        },
      ),
      { numRuns: 20 },
    );
  });
});
