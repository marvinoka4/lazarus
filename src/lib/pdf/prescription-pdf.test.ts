import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { buildPrescriptionPdf, type PrescriptionPdfItem } from "./prescription-pdf";

const item: PrescriptionPdfItem = {
  medicine: "Test medicine",
  dose: "1 tablet",
  frequency: "Twice a day",
  duration: "5 days",
  instructions: "Take with food.",
};

const base = {
  patientName: "Ada Demo",
  doctorName: "Dr Demo",
  specialty: "General practice",
  dateText: "Tuesday 2 December 2025",
};

function startsWithPdf(bytes: Uint8Array): boolean {
  return new TextDecoder().decode(bytes.slice(0, 4)) === "%PDF";
}

describe("buildPrescriptionPdf", () => {
  it("returns PDF bytes", async () => {
    const bytes = await buildPrescriptionPdf({ ...base, items: [item] });
    expect(startsWithPdf(bytes)).toBe(true);
  });

  it("handles emoji and unusual characters", async () => {
    const odd = "💊 Ọlá\u0000 ❤ 日本語\nline\ttab";
    const bytes = await buildPrescriptionPdf({
      ...base,
      patientName: odd,
      items: [{ medicine: odd, dose: odd, frequency: odd, duration: odd, instructions: odd }],
    });
    expect(startsWithPdf(bytes)).toBe(true);
  });

  it("spreads 40 long items over several pages", async () => {
    const long = "word ".repeat(60) + "x".repeat(300);
    const items = Array.from({ length: 40 }, () => ({ ...item, instructions: long }));
    const bytes = await buildPrescriptionPdf({ ...base, items });
    expect(startsWithPdf(bytes)).toBe(true);
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThan(1);
  });

  it("ignores an unreadable logo", async () => {
    const bytes = await buildPrescriptionPdf({
      ...base,
      items: [item],
      logoPng: new Uint8Array([1, 2, 3]),
    });
    expect(startsWithPdf(bytes)).toBe(true);
  });
});
