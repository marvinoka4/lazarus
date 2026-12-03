// Characters in the 0x80 to 0x9F range that WinAnsi (used by Helvetica) can draw.
const WIN_ANSI_EXTRAS = new Set<number>([
  0x20ac, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030,
  0x0160, 0x2039, 0x0152, 0x017d, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022,
  0x2013, 0x2014, 0x02dc, 0x2122, 0x0161, 0x203a, 0x0153, 0x017e, 0x0178,
]);

function isDrawable(code: number): boolean {
  if (code >= 0x20 && code <= 0x7e) return true;
  // Latin-1 letters and symbols. 0xA0 (no-break space) and 0xAD (soft hyphen) are handled separately.
  if (code >= 0xa1 && code <= 0xff) return code !== 0xad;
  return WIN_ANSI_EXTRAS.has(code);
}

/**
 * Makes text safe to draw with the Helvetica standard font.
 * Line breaks and tabs become one space (CRLF counts as one break).
 * No-break spaces become normal spaces.
 * Any other character Helvetica cannot draw becomes "?" (one per character, emoji included).
 * Never throws.
 */
export function sanitiseForPdf(text: string): string {
  if (typeof text !== "string") return "";
  let out = "";
  const input = text.replace(/\r\n/g, " ");
  for (const char of input) {
    const code = char.codePointAt(0) ?? 0;
    if (code === 0x0a || code === 0x0d || code === 0x09 || code === 0xa0) {
      out += " ";
    } else {
      out += isDrawable(code) ? char : "?";
    }
  }
  return out;
}
