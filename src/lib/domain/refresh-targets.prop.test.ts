import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { refreshTargetsFor } from "./refresh-targets";

// Feature: booking-refresh-fix, refresh targets

describe("refreshTargetsFor (properties)", () => {
  it("for any doctor id, a booking refreshes the doctor page, directory and appointments, with no duplicates", () => {
    // **Validates: Requirements 2.1, 2.4, 2.7**
    fc.assert(
      fc.property(fc.uuid(), (doctorId) => {
        const targets = refreshTargetsFor({ kind: "book", doctorId });
        const paths = targets.map((t) => t.path);
        expect(paths).toContain(`/patient/doctors/${doctorId}`);
        expect(paths).toContain("/patient/doctors");
        expect(paths).toContain("/patient/appointments");
        expect(new Set(paths).size).toBe(paths.length);
      }),
    );
  });

  it("is repeatable and returns a fresh array each call", () => {
    // **Validates: Requirements 2.1, 2.4**
    fc.assert(
      fc.property(fc.string(), (doctorId) => {
        const first = refreshTargetsFor({ kind: "book", doctorId });
        const second = refreshTargetsFor({ kind: "book", doctorId });
        expect(second).toEqual(first);
        expect(second).not.toBe(first);
      }),
    );
  });

  it("a cancellation always refreshes appointments, the doctor page pattern and the directory", () => {
    // **Validates: Requirements 2.5, 2.6, 2.7**
    fc.assert(
      fc.property(fc.constant({ kind: "cancel" as const }), (event) => {
        const targets = refreshTargetsFor(event);
        expect(targets).toContainEqual({ path: "/patient/appointments" });
        expect(targets).toContainEqual({ path: "/patient/doctors/[id]", type: "page" });
        expect(targets).toContainEqual({ path: "/patient/doctors" });
        const paths = targets.map((t) => t.path);
        expect(new Set(paths).size).toBe(paths.length);
      }),
    );
  });
});
