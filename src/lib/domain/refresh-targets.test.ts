import { describe, expect, it } from "vitest";
import { refreshTargetsFor } from "./refresh-targets";

describe("refreshTargetsFor", () => {
  it("lists the doctor page, directory and appointments after a booking", () => {
    expect(refreshTargetsFor({ kind: "book", doctorId: "doc-1" })).toEqual([
      { path: "/patient/doctors/doc-1" },
      { path: "/patient/doctors" },
      { path: "/patient/appointments" },
    ]);
  });

  it("lists appointments, the doctor page pattern and the directory after a cancellation", () => {
    expect(refreshTargetsFor({ kind: "cancel" })).toEqual([
      { path: "/patient/appointments" },
      { path: "/patient/doctors/[id]", type: "page" },
      { path: "/patient/doctors" },
    ]);
  });

  it("returns a fresh array on each call", () => {
    const a = refreshTargetsFor({ kind: "cancel" });
    a.pop();
    expect(refreshTargetsFor({ kind: "cancel" })).toHaveLength(3);
  });
});
