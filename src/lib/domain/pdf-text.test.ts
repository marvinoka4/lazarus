import { describe, expect, it } from "vitest";
import { sanitiseForPdf } from "./pdf-text";

describe("sanitiseForPdf", () => {
  it("keeps plain text and Latin-1 letters", () => {
    expect(sanitiseForPdf("Paracetamol 500mg café")).toBe("Paracetamol 500mg café");
  });

  it("turns line breaks, tabs and no-break spaces into one space", () => {
    expect(sanitiseForPdf("a\r\nb\nc\td\u00a0e")).toBe("a b c d e");
  });

  it("replaces characters Helvetica cannot draw with a question mark", () => {
    expect(sanitiseForPdf("a💊b日c")).toBe("a?b?c");
  });

  it("does not throw on non-string input", () => {
    expect(sanitiseForPdf(undefined as unknown as string)).toBe("");
  });
});
