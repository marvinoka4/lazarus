import { beforeEach, describe, expect, it, vi } from "vitest";
import fc from "fast-check";

const revalidatePath = vi.fn();

vi.mock("next/cache", () => ({
  revalidatePath: (...args: unknown[]) => revalidatePath(...args),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "user-1" } } }) },
    rpc: async () => ({ data: null, error: null }),
  }),
}));

import { cancelAppointmentAction } from "./actions";

/**
 * Bug condition exploration test (Property 1).
 * Expected to FAIL on unfixed code. Validates: Requirements 2.5, 2.6, 2.7
 */
describe("cancelAppointmentAction refresh targets", () => {
  beforeEach(() => {
    revalidatePath.mockClear();
  });

  it("refreshes the appointments list, the doctor page pattern and the directory", async () => {
    const result = await cancelAppointmentAction(
      "8f14e45f-ceea-4d67-a1b0-0a1b2c3d4e5f",
    );
    expect(result).toEqual({ ok: true });

    const calls = revalidatePath.mock.calls;
    expect(calls).toContainEqual(["/patient/appointments"]);
    expect(calls).toContainEqual(["/patient/doctors/[id]", "page"]);
    expect(calls).toContainEqual(["/patient/doctors"]);
  });

  it("refreshes every target for any appointment id", async () => {
    await fc.assert(
      fc.asyncProperty(fc.uuid({ version: 4 }), async (id) => {
        revalidatePath.mockClear();
        const result = await cancelAppointmentAction(id);
        expect(result.ok).toBe(true);
        const paths = revalidatePath.mock.calls.map((c) => c[0]);
        expect(paths).toContain("/patient/appointments");
        expect(paths).toContain("/patient/doctors/[id]");
        expect(paths).toContain("/patient/doctors");
      }),
      { numRuns: 20 },
    );
  });
});
