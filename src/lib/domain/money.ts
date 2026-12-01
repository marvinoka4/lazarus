/**
 * Formats a naira amount for display.
 *
 * Returns a string like "₦1,500.00".
 * Amount is in kobo (the smallest unit), so divide by 100 to get naira.
 */
export function formatNaira(kobo: number): string {
  if (!Number.isInteger(kobo) || kobo < 0) {
    throw new RangeError("Amount must be a non-negative integer (kobo).");
  }
  const naira = kobo / 100;
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    minimumFractionDigits: 2,
  }).format(naira);
}
