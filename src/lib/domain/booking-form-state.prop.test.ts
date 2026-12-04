import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  initialFormState,
  resetForm,
  type BookingFormState,
} from "./booking-form-state";

const formStateArb: fc.Arbitrary<BookingFormState> = fc.record({
  slotId: fc.string(),
  symptomText: fc.string({ minLength: 1 }),
  showEmergency: fc.boolean(),
  error: fc.option(fc.string(), { nil: null }),
  fieldErrors: fc.record(
    { slotId: fc.string(), symptomText: fc.string() },
    { requiredKeys: [] },
  ),
  booked: fc.option(
    fc.record({
      startsAt: fc.date().map((d) => (Number.isNaN(d.getTime()) ? "" : d.toISOString())),
      doctorName: fc.string(),
    }),
    { nil: null },
  ),
});

describe("booking form state (properties)", () => {
  /** **Validates: Requirements 2.2, 2.3** */
  it("resetForm is blank whatever the previous form state was", () => {
    fc.assert(
      fc.property(formStateArb, (previous) => {
        const next = resetForm();
        expect(next).toEqual(initialFormState());
        expect(next.booked).toBeNull();
        expect(next.slotId).toBe("");
        expect(next.symptomText).toBe("");
        expect(next.showEmergency).toBe(false);
        expect(next.error).toBeNull();
        expect(next.fieldErrors).toEqual({});
        // Symptom text from the previous form is never carried over.
        expect(next.symptomText).not.toBe(previous.symptomText);
      }),
    );
  });

  /** **Validates: Requirements 2.3** */
  it("returns a new object each time, so callers cannot share state", () => {
    const a = resetForm();
    const b = resetForm();
    expect(a).not.toBe(b);
    expect(a.fieldErrors).not.toBe(b.fieldErrors);
  });
});
