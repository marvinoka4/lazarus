import { describe, expect, it, vi } from "vitest";
import fc from "fast-check";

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

const optionalError = fc.option(
  fc.record({
    code: fc.string({ minLength: 1, maxLength: 8 }),
    message: fc.string({ minLength: 1, maxLength: 40 }),
    details: fc.string(),
    hint: fc.string(),
  }),
  { nil: null },
);

describe("loadDoctors result", () => {
  /**
   * Failed state follows the query errors.
   * **Validates: Requirements 1.3, 2.3**
   */
  it("is ok: false when at least one query errors, ok: true otherwise", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await fc.assert(
        fc.asyncProperty(optionalError, optionalError, async (de, se) => {
          state.doctors = { data: [], error: de };
          state.slots = { data: [], error: se };
          const result = await loadDoctors(new Date("2030-01-01T09:00:00Z"));
          expect(result.ok).toBe(de === null && se === null);
        }),
        { numRuns: 100 },
      );
    } finally {
      spy.mockRestore();
    }
  });
});
