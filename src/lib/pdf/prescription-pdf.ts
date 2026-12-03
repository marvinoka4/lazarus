import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import { sanitiseForPdf } from "@/lib/domain/pdf-text";

export interface PrescriptionPdfItem {
  medicine: string;
  dose: string;
  frequency: string;
  duration: string;
  instructions: string;
}

export interface PrescriptionPdfData {
  patientName: string;
  doctorName: string;
  specialty?: string;
  /** Already formatted for display, for example "Tuesday 2 December 2025". */
  dateText: string;
  items: PrescriptionPdfItem[];
  /** PNG bytes. If missing or unreadable, the logo is left out. */
  logoPng?: Uint8Array | null;
}

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 50;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const INK = rgb(0.1, 0.12, 0.14);
const MUTED = rgb(0.4, 0.43, 0.46);
const LINE = rgb(0.85, 0.87, 0.89);

/** Splits text into lines that fit `maxWidth`. Breaks very long words by character. */
export function wrapText(
  text: string,
  font: PDFFont,
  size: number,
  maxWidth: number,
): string[] {
  const lines: string[] = [];
  let current = "";
  const fits = (s: string) => font.widthOfTextAtSize(s, size) <= maxWidth;

  for (const word of text.split(" ").filter((w) => w.length > 0)) {
    const candidate = current ? `${current} ${word}` : word;
    if (fits(candidate)) {
      current = candidate;
      continue;
    }
    if (current) {
      lines.push(current);
      current = "";
    }
    if (fits(word)) {
      current = word;
      continue;
    }
    // Break a long word character by character.
    let piece = "";
    for (const char of word) {
      if (fits(piece + char)) {
        piece += char;
      } else {
        if (piece) lines.push(piece);
        piece = char;
      }
    }
    current = piece;
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [""];
}

/** Builds the prescription PDF from plain data. Never throws on odd text. */
export async function buildPrescriptionPdf(
  data: PrescriptionPdfData,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle("Prescription");
  doc.setProducer("Lazarus by CureSync");
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  let page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - MARGIN;

  const newPage = () => {
    page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    y = PAGE_HEIGHT - MARGIN;
  };
  const ensure = (height: number) => {
    if (y - height < MARGIN) newPage();
  };

  const drawLines = (
    text: string,
    font: PDFFont,
    size: number,
    x: number,
    width: number,
    color = INK,
  ) => {
    const lineHeight = size * 1.4;
    for (const line of wrapText(sanitiseForPdf(text), font, size, width)) {
      ensure(lineHeight);
      y -= lineHeight;
      page.drawText(line, { x, y, size, font, color });
    }
  };

  // Logo
  if (data.logoPng) {
    try {
      const logo = await doc.embedPng(data.logoPng);
      const height = 36;
      const width = Math.min((logo.width / logo.height) * height, 180);
      page.drawImage(logo, {
        x: MARGIN,
        y: y - height,
        width,
        height: (width / logo.width) * logo.height,
      });
      y -= height + 12;
    } catch {
      // Leave the logo out rather than fail the download.
    }
  }

  drawLines("Prescription", bold, 22, MARGIN, CONTENT_WIDTH);
  y -= 8;

  // Details
  const detail = (label: string, value: string) => {
    drawLines(label, regular, 9, MARGIN, CONTENT_WIDTH, MUTED);
    drawLines(value, regular, 12, MARGIN, CONTENT_WIDTH);
    y -= 6;
  };
  detail("Patient", data.patientName);
  detail(
    "Doctor",
    data.specialty ? `${data.doctorName}, ${data.specialty}` : data.doctorName,
  );
  detail("Date", data.dateText);

  ensure(30);
  y -= 6;
  page.drawLine({
    start: { x: MARGIN, y },
    end: { x: PAGE_WIDTH - MARGIN, y },
    thickness: 0.75,
    color: LINE,
  });
  y -= 10;
  drawLines("Medicines", bold, 14, MARGIN, CONTENT_WIDTH);
  y -= 6;

  const fields: [keyof PrescriptionPdfItem, string][] = [
    ["dose", "Dose"],
    ["frequency", "Frequency"],
    ["duration", "Duration"],
    ["instructions", "Instructions"],
  ];

  data.items.forEach((item, index) => {
    ensure(60);
    drawLines(
      `${index + 1}. ${item.medicine}`,
      bold,
      12,
      MARGIN,
      CONTENT_WIDTH,
    );
    for (const [key, label] of fields) {
      const labelText = `${label}: `;
      const labelWidth = regular.widthOfTextAtSize(labelText, 10);
      const lines = wrapText(
        sanitiseForPdf(item[key]),
        regular,
        10,
        CONTENT_WIDTH - 16 - labelWidth,
      );
      lines.forEach((line, i) => {
        ensure(14);
        y -= 14;
        if (i === 0) {
          page.drawText(labelText, {
            x: MARGIN + 16,
            y,
            size: 10,
            font: regular,
            color: MUTED,
          });
        }
        page.drawText(line, {
          x: MARGIN + 16 + labelWidth,
          y,
          size: 10,
          font: regular,
          color: INK,
        });
      });
    }
    y -= 10;
  });

  return doc.save();
}
