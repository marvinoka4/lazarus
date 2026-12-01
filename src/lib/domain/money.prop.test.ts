import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { formatNaira } from "./money";

describe("formatNaira", () => {
  it("always returns a string starting with the NGN symbol or code", () => {
    fc.assert(
      fc.property(
        // Any non-negative safe integer (kobo)
        fc.integer({ min: 0, max: Number.MAX_SAFE_INTEGER }),
        (kobo) => {
          const result = formatNaira(kobo);
          expect(typeof result).toBe("string");
          // en-NG locale renders NGN as "₦" or "NGN" depending on the platform
          expect(result).toMatch(/NGN|₦/);
        }
      )
    );
  });

  it("scales correctly: 100 kobo equals 1 naira", () => {
    const result = formatNaira(100);
    // The numeric value should include "1.00"
    expect(result).toMatch(/1[.,]00/);
  });

  it("throws for negative amounts", () => {
    expect(() => formatNaira(-1)).toThrow(RangeError);
  });

  it("throws for non-integer amounts", () => {
    expect(() => formatNaira(1.5)).toThrow(RangeError);
  });
});
