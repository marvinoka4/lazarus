import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { isActivePath, navLinksForRole } from "./nav-links";

describe("navLinksForRole", () => {
  it("gives patients three links", () => {
    expect(navLinksForRole("patient").map((l) => l.href)).toEqual([
      "/patient/doctors",
      "/patient/appointments",
      "/patient/record",
    ]);
  });

  it("gives doctors one link", () => {
    expect(navLinksForRole("doctor").map((l) => l.href)).toEqual(["/doctor"]);
  });
});

describe("isActivePath", () => {
  it("matches the exact path and nested paths", () => {
    expect(isActivePath("/patient/doctors", "/patient/doctors")).toBe(true);
    expect(isActivePath("/patient/doctors/abc", "/patient/doctors")).toBe(true);
    expect(isActivePath("/patient/doctors/", "/patient/doctors")).toBe(true);
  });

  it("does not match look-alike or unrelated paths", () => {
    expect(isActivePath("/patient/doctors-x", "/patient/doctors")).toBe(false);
    expect(isActivePath("/patient", "/patient/doctors")).toBe(false);
    expect(isActivePath("/doctor-x", "/doctor")).toBe(false);
  });

  it("marks at most one patient link as current", () => {
    const links = navLinksForRole("patient");
    const segment = fc.stringMatching(/^[a-z0-9-]{1,8}$/);
    fc.assert(
      fc.property(fc.array(segment, { maxLength: 4 }), (parts) => {
        const path = ["/patient", ...parts].join("/");
        const active = links.filter((l) => isActivePath(path, l.href));
        expect(active.length).toBeLessThanOrEqual(1);
      }),
    );
  });
});
