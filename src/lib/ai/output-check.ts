/**
 * Output check for AI summaries. Pure: no SDK, no env, no logging.
 *
 * The check is deliberately strict. When in doubt it fails, and the page then
 * hides the AI summary and shows the original text instead.
 *
 * Logic:
 * 1. Empty or whitespace-only output fails.
 * 2. Output longer than MAX_OUTPUT_LENGTH fails (summaries must be short).
 * 3. Output fails if it contains a flagged phrase that looks like a diagnosis,
 *    a likely condition or medicine advice (see FLAGGED below).
 *
 * A flagged phrase is only a violation when the same phrase does not appear in
 * the input text. This lets a doctor's note restate a medicine or dose the
 * doctor wrote (for example "paracetamol 500 mg"), and lets a patient's own
 * words be repeated, while still catching anything the model added itself.
 * The comparison is case-insensitive.
 */

export const MAX_OUTPUT_LENGTH = 1500;

interface Flagged {
  /** Matches the phrase in lower-case text. */
  pattern: RegExp;
}

const FLAGGED: readonly Flagged[] = [
  { pattern: /\byou have\b/g },
  { pattern: /diagnos/g },
  { pattern: /\blikely\b/g },
  { pattern: /\bprobabl(?:y|e)\b/g },
  { pattern: /\bcould be\b/g },
  { pattern: /\bmight be\b/g },
  { pattern: /\bmay be suffering\b/g },
  { pattern: /\bsuffering from\b/g },
  { pattern: /\bconsistent with\b/g },
  { pattern: /\bsuggests?\b/g },
  { pattern: /\bindicat(?:es|ive)\b/g },
  { pattern: /\btake\b/g },
  { pattern: /\bdoses?\b/g },
  { pattern: /\bdosage\b/g },
  { pattern: /\bmgs?\b/g },
  { pattern: /\btablets?\b/g },
  { pattern: /\bprescri(?:be|bed|bes|ption)\b/g },
  { pattern: /\brecommend/g },
  { pattern: /\btreatment\b/g },
  { pattern: /\bshould (?:take|use|try)\b/g },
];

/** True when the output is safe to show. False means discard and hide it. */
export function passesOutputCheck(output: string, input: string): boolean {
  if (typeof output !== "string" || typeof input !== "string") return false;
  const trimmed = output.trim();
  if (trimmed.length === 0) return false;
  if (trimmed.length > MAX_OUTPUT_LENGTH) return false;

  const lowerOutput = trimmed.toLowerCase();
  const lowerInput = input.toLowerCase();

  for (const { pattern } of FLAGGED) {
    // Fresh regex per test: the shared patterns use the global flag.
    const inOutput = new RegExp(pattern.source, "").test(lowerOutput);
    if (!inOutput) continue;
    const inInput = new RegExp(pattern.source, "").test(lowerInput);
    if (!inInput) return false;
  }
  return true;
}
