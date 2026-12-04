import { describe, expect, it } from "vitest";
import * as formState from "./booking-form-state";

/**
 * Bug condition exploration test (Property 1).
 * Expected to FAIL on unfixed code, because the module does not exist yet.
 * Validates: Requirements 2.2, 2.3
 */
describe("resetForm", () => {
  it("returns a blank form with no booking, slot or symptom text", () => {
    expect(typeof formState.resetForm).toBe("function");
    const form = formState.resetForm();
    expect(form.booked).toBeNull();
    expect(form.slotId).toBe("");
    expect(form.symptomText).toBe("");
  });
});
