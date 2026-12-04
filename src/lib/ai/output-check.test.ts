import { describe, expect, it } from "vitest";
import { MAX_OUTPUT_LENGTH, passesOutputCheck } from "./output-check";

const SYMPTOMS = "I have had a headache and a sore throat since Monday.";

describe("passesOutputCheck", () => {
  it("passes a clean restatement", () => {
    const output =
      "Main concern: headache and sore throat\nSince when: Monday\nOther details mentioned: Not stated";
    expect(passesOutputCheck(output, SYMPTOMS)).toBe(true);
  });

  it.each([
    "You have a throat infection.",
    "This is likely a cold.",
    "It could be tonsillitis.",
    "The symptoms are consistent with flu.",
    "The diagnosis is unclear.",
  ])("fails diagnosis phrase: %s", (output) => {
    expect(passesOutputCheck(output, SYMPTOMS)).toBe(false);
  });

  it("fails medicine and dose advice that is not in the input", () => {
    expect(passesOutputCheck("Paracetamol 500 mg twice a day.", SYMPTOMS)).toBe(false);
    expect(passesOutputCheck("Take two tablets.", SYMPTOMS)).toBe(false);
  });

  it("passes the same medicine and dose when the doctor's note contains it", () => {
    const note = "Paracetamol 500 mg, take twice a day for three days.";
    const recap = "Take paracetamol 500 mg twice a day for three days.";
    expect(passesOutputCheck(recap, note)).toBe(true);
  });

  it("still fails a dose the note does not contain", () => {
    const note = "Rest and drink water.";
    expect(passesOutputCheck("Take 500 mg of paracetamol.", note)).toBe(false);
  });

  it("fails empty and whitespace-only output", () => {
    expect(passesOutputCheck("", SYMPTOMS)).toBe(false);
    expect(passesOutputCheck("   \n ", SYMPTOMS)).toBe(false);
  });

  it("fails over-long output and passes output at the limit", () => {
    expect(passesOutputCheck("a".repeat(MAX_OUTPUT_LENGTH + 1), SYMPTOMS)).toBe(false);
    expect(passesOutputCheck("a".repeat(MAX_OUTPUT_LENGTH), SYMPTOMS)).toBe(true);
  });

  it("matches whole words only, so 'mg' inside words does not fail", () => {
    expect(passesOutputCheck("The image shows smugness and a gimgam.", SYMPTOMS)).toBe(true);
    expect(passesOutputCheck("Dose is 5 mg.", SYMPTOMS)).toBe(false);
  });

  it("is case-insensitive", () => {
    expect(passesOutputCheck("YOU HAVE a cold.", SYMPTOMS)).toBe(false);
  });
});
