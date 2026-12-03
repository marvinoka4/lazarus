import { describe, expect, it } from "vitest";

import { formatLagosDateTime } from "./doctor-card";

describe("formatLagosDateTime", () => {
  it("formats an instant in Africa/Lagos time (UTC+1)", () => {
    // 2026-01-05T13:00:00Z is 14:00 in Lagos, a Monday.
    const date = new Date("2026-01-05T13:00:00Z");
    expect(formatLagosDateTime(date)).toBe("Mon 5 Jan, 14:00");
  });

  it("keeps the same wall clock regardless of the host time zone", () => {
    // A late-evening UTC instant that is still the same Lagos day.
    const date = new Date("2026-03-10T22:30:00Z");
    expect(formatLagosDateTime(date)).toBe("Tue 10 Mar, 23:30");
  });
});
