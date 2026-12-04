/** Titles that are not part of a person's name, matched without regard to case. */
const TITLES = new Set([
  "dr",
  "prof",
  "professor",
  "mr",
  "mrs",
  "ms",
  "miss",
  "mx",
]);

/** Splits a name into words and drops leading titles such as "Dr" or "Mrs.". */
function nameWords(fullName: string): string[] {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  let start = 0;
  while (
    start < words.length - 1 &&
    TITLES.has(words[start].replace(/\.$/, "").toLowerCase())
  ) {
    start += 1;
  }
  return words.slice(start);
}

/**
 * Avatar initials: the first letter of the first and last name, in capitals.
 * Leading titles are ignored, so "Dr Amaka Eze" gives "AE". A single name
 * gives one letter, and a blank name gives an empty string.
 */
export function initials(fullName: string): string {
  const words = nameWords(fullName);
  const first = words[0]?.[0] ?? "";
  const last = words.length > 1 ? (words[words.length - 1]?.[0] ?? "") : "";
  return (first + last).toUpperCase();
}
