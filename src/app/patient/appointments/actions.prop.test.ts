import { beforeEach, describe, expect, it, vi } from "vitest";
import fc from "fast-check";

const state = vi.hoisted(() => ({
  revalidatePath: vi.fn(),
  rpc: vi.fn(),
  user: { id: "user-1" } as { id: string } | null,
}));

vi.mock("next/cache", () => ({
  revalidatePath: (...args: unknown[]) => state.revalidatePath(...args),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: state.user } }) },
    rpc: (...args: unknown[]) => state.rpc(...args),
  }),
}));

import { cancelAppointmentAction } from "./actions";

const ID = "8f14e45f-ceea-4d67-a1b0-0a1b2c3d4e5f";
const GENERIC = "This appointment cannot be cancelled.";

const KNOWN_ERRORS: Record<string, string> = {
  appointment_already_started:
    "This appointment has already started, so it cannot be cancelled.",
  appointment_not_booked: "This appointment is no longer booked.",
  appointment_not_found: GENERIC,
};

const failWith = (message: string | undefined) =>
  state.rpc.mockResolvedValue({ data: null, error: { message } });

/**
 * Preservation tests (Property 2). They must pass on the unfixed code and
 * after the fix.
 * Validates: Requirements 3.5, 3.6
 */
describe("cancelAppointmentAction preservation", () => {
  beforeEach(() => {
    state.revalidatePath.mockClear();
    state.rpc.mockReset();
    state.user = { id: "user-1" };
  });

  it.each(Object.entries(KNOWN_ERRORS))(
    "maps RPC error %s to its existing message and refreshes nothing",
    async (code, message) => {
      failWith(code);
      const result = await cancelAppointmentAction(ID);
      expect(result).toEqual({ ok: false, error: message });
      expect(state.revalidatePath).not.toHaveBeenCalled();
    },
  );

  it("returns the sign-in message when there is no user", async () => {
    state.user = null;
    const result = await cancelAppointmentAction(ID);
    expect(result).toEqual({
      ok: false,
      error: "Please sign in to cancel an appointment.",
    });
    expect(state.rpc).not.toHaveBeenCalled();
    expect(state.revalidatePath).not.toHaveBeenCalled();
  });

  it("gives the generic error and refreshes nothing for any unknown RPC error code", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.string({ maxLength: 60 }).filter((s) => !(s.trim() in KNOWN_ERRORS)),
        async (code) => {
          state.revalidatePath.mockClear();
          failWith(code);
          const result = await cancelAppointmentAction(ID);
          expect(result).toEqual({ ok: false, error: GENERIC });
          expect(state.revalidatePath).not.toHaveBeenCalled();
        },
      ),
      { numRuns: 50 },
    );
  });

  it("rejects any non-UUID id without calling the database or refreshing", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.string({ maxLength: 60 }).filter((s) => !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)),
        async (id) => {
          state.revalidatePath.mockClear();
          state.rpc.mockClear();
          const result = await cancelAppointmentAction(id);
          expect(result).toEqual({ ok: false, error: GENERIC });
          expect(state.rpc).not.toHaveBeenCalled();
          expect(state.revalidatePath).not.toHaveBeenCalled();
        },
      ),
      { numRuns: 50 },
    );
  });
});
