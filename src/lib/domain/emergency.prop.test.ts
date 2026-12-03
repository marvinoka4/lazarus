import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { checkForEmergency, EMERGENCY_PHRASES } from "./emergency";

// Property 3: Emergency check flags any text containing a warning phrase.
// Feature: house-call, Property 3

const phraseArb = fc.constantFrom(...EMERGENCY_PHRASES);

// Random upper or lower case for each letter of a phrase.
function casedArb(phrase: string): fc.Arbitrary<string> {
  return fc
    .array(fc.boolean(), { minLength: phrase.length, maxLength: phrase.length })
    .map((flags) =>
      [...phrase].map((ch, i) => (flags[i] ? ch.toUpperCase() : ch.toLowerCase())).join(""),
    );
}

describe("checkForEmergency (Property 3)", () => {
  it("flags any phrase in any letter case with any prefix and suffix", () => {
    // **Validates: Requirements 3.1, 3.5**
    fc.assert(
      fc.property(
        phraseArb.chain((phrase) =>
          fc.tuple(
            fc.constant(phrase),
            casedArb(phrase),
            fc.string({ maxLength: 40 }),
            fc.string({ maxLength: 40 }),
          ),
        ),
        ([phrase, cased, prefix, suffix]) => {
          const result = checkForEmergency(`${prefix}${cased}${suffix}`);
          expect(result.flagged).toBe(true);
          expect(result.matchedPhrases).toContain(phrase);
        },
      ),
      { numRuns: 200 },
    );
  });

  it("does not flag text built only from digits, spaces and punctuation", () => {
    // **Validates: Requirements 3.1, 3.5**
    const safeChars = "0123456789 .,;:!?-_()";
    fc.assert(
      fc.property(
        fc.array(fc.constantFrom(...safeChars), { maxLength: 80 }).map((c) => c.join("")),
        (text) => {
          const result = checkForEmergency(text);
          expect(result.flagged).toBe(false);
          expect(result.matchedPhrases).toEqual([]);
        },
      ),
      { numRuns: 100 },
    );
  });
});
