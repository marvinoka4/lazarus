import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

const DOCTOR_ID = "5b0c2f0e-3a53-4c3b-9d1e-1f2a3b4c5d6e";
const SLOT_ID = "8f14e45f-ceea-4d67-a1b0-0a1b2c3d4e5f";
const GENERIC = "We could not book this slot. Please try again.";
const INVALID = "Please check your details and try again.";

const KNOWN_ERRORS: Record<string, string> = {
  slot_already_booked: "This slot is no longer free.",
  slot_in_past: "This slot can no longer be booked.",
  doctor_not_verified: "This slot can no longer be booked.",
  slot_not_found: "This slot can no longer be booked.",
  not_a_patient: "Only patients can book a consultation.",
  no_patient: "Please sign in to book a consultation.",
  invalid_symptom_text: "Symptoms must be between 1 and 1000 characters.",
};

const failWith = (message: string | undefined) =>
  state.rpc.mockResolvedValue({ data: null, error: { message } });

/**
 * Preservation tests (Property 2). They must pass on the unfixed code and
 * after the fix.
 * Validates: Requirements 3.1, 3.2, 3.5
 */
describe("bookAppointmentAction preservation", () => {
  const spies: ReturnType<typeof vi.spyOn>[] = [];

  beforeEach(() => {
    state.revalidatePath.mockClear();
    state.rpc.mockReset();
    state.user = { id: "user-1" };
    for (const m of ["log", "info", "warn", "error", "debug"] as const) {
      spies.push(vi.spyOn(console, m).mockImplementation(() => {}));
    }
  });

  afterEach(() => {
    spies.forEach((s) => s.mockRestore());
    spies.length = 0;
  });

  it.each(Object.entries(KNOWN_ERRORS))(
    "maps RPC error %s to its existing message and refreshes nothing",
    async (code, message) => {
      failWith(code);
      const result = await bookAppointmentAction({
        slotId: SLOT_ID,
        symptomText: "Mild headache",
      });
      expect(result).toEqual({ ok: false, error: message });
      expect(state.revalidatePath).not.toHaveBeenCalled();
    },
  );

  it("returns the sign-in message when there is no user", async () => {
    state.user = null;
    const result = await bookAppointmentAction({
      slotId: SLOT_ID,
      symptomText: "Mild headache",
    });
    expect(result).toEqual({ ok: false, error: KNOWN_ERRORS.no_patient });
    expect(state.rpc).not.toHaveBeenCalled();
    expect(state.revalidatePath).not.toHaveBeenCalled();
  });

  it("returns the existing field errors for missing slot, empty and long symptoms", async () => {
    const missing = await bookAppointmentAction({
      slotId: "",
      symptomText: "Cough",
    });
    expect(missing).toEqual({
      ok: false,
      error: INVALID,
      fieldErrors: { slotId: "Please choose a valid slot.", symptomText: undefined },
    });

    const empty = await bookAppointmentAction({
      slotId: SLOT_ID,
      symptomText: "   ",
    });
    expect(empty).toEqual({
      ok: false,
      error: INVALID,
      fieldErrors: { slotId: undefined, symptomText: "Please describe your symptoms." },
    });

    const long = await bookAppointmentAction({
      slotId: SLOT_ID,
      symptomText: "a".repeat(1001),
    });
    expect(long).toEqual({
      ok: false,
      error: INVALID,
      fieldErrors: {
        slotId: undefined,
        symptomText: "Symptoms must be 1000 characters or fewer.",
      },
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
          const result = await bookAppointmentAction({
            slotId: SLOT_ID,
            symptomText: "Mild headache",
          });
          expect(result).toEqual({ ok: false, error: GENERIC });
          expect(state.revalidatePath).not.toHaveBeenCalled();
        },
      ),
      { numRuns: 50 },
    );
  });

  it("gives the generic error when the RPC returns no row and no error", async () => {
    state.rpc.mockResolvedValue({ data: null, error: null });
    const result = await bookAppointmentAction({
      slotId: SLOT_ID,
      symptomText: "Mild headache",
    });
    expect(result).toEqual({ ok: false, error: GENERIC });
    expect(state.revalidatePath).not.toHaveBeenCalled();
  });

  it("rejects any invalid booking input without calling the database or refreshing", async () => {
    const invalidInput = fc.oneof(
      // Slot id is not a UUID.
      fc.record({
        slotId: fc.string({ maxLength: 40 }).filter((s) => !/^[0-9a-f-]{36}$/i.test(s)),
        symptomText: fc.string({ minLength: 1, maxLength: 50 }),
      }),
      // Symptoms are blank.
      fc.record({
        slotId: fc.constant(SLOT_ID),
        symptomText: fc.stringMatching(/^[ \t\n]{0,10}$/),
      }),
      // Symptoms are over 1000 characters.
      fc.record({
        slotId: fc.constant(SLOT_ID),
        symptomText: fc
          .integer({ min: 1001, max: 1200 })
          .map((n) => "x".repeat(n)),
      }),
    );

    await fc.assert(
      fc.asyncProperty(invalidInput, async (input) => {
        state.revalidatePath.mockClear();
        state.rpc.mockClear();
        const result = await bookAppointmentAction(input);
        expect(result.ok).toBe(false);
        if (!result.ok) {
          expect(result.error).toBe(INVALID);
          expect(result.fieldErrors).toBeDefined();
        }
        expect(state.rpc).not.toHaveBeenCalled();
        expect(state.revalidatePath).not.toHaveBeenCalled();
      }),
      { numRuns: 50 },
    );
  });

  it("never exposes symptom text in the result or console, on success or failure", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.string({ minLength: 8, maxLength: 60 }).filter((s) => s.trim().length >= 8),
        fc.boolean(),
        async (text, succeeds) => {
          spies.forEach((s) => s.mockClear());
          if (succeeds) {
            state.rpc.mockResolvedValue({
              data: { doctor_id: DOCTOR_ID, starts_at: "2030-01-01T09:00:00.000Z" },
              error: null,
            });
          } else {
            failWith("slot_already_booked");
          }
          const result = await bookAppointmentAction({
            slotId: SLOT_ID,
            symptomText: text,
          });
          const trimmed = text.trim();
          expect(JSON.stringify(result)).not.toContain(trimmed);
          expect(JSON.stringify(state.revalidatePath.mock.calls)).not.toContain(trimmed);
          const logged = JSON.stringify(spies.flatMap((s) => s.mock.calls));
          expect(logged).not.toContain(trimmed);
        },
      ),
      { numRuns: 30 },
    );
  });
});
