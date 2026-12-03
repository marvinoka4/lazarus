import { describe, expect, it } from "vitest";
import { buildDirectoryHref } from "./specialty-chips";

describe("buildDirectoryHref", () => {
  it("sets the specialty param and keeps availability", () => {
    expect(
      buildDirectoryHref("specialty", "Cardiology", {
        param: "availability",
        value: "today",
      }),
    ).toBe("/patient/doctors?specialty=Cardiology&availability=today");
  });

  it("encodes values with spaces", () => {
    expect(
      buildDirectoryHref("specialty", "General practice", {
        param: "availability",
        value: null,
      }),
    ).toBe("/patient/doctors?specialty=General+practice");
  });

  it("clears the param when the value is null (All chip)", () => {
    expect(
      buildDirectoryHref("specialty", null, {
        param: "availability",
        value: "next7",
      }),
    ).toBe("/patient/doctors?availability=next7");
  });

  it("returns the bare path when both params are null", () => {
    expect(
      buildDirectoryHref("availability", null, {
        param: "specialty",
        value: null,
      }),
    ).toBe("/patient/doctors");
  });

  it("sets availability while keeping specialty", () => {
    expect(
      buildDirectoryHref("availability", "today", {
        param: "specialty",
        value: "Dermatology",
      }),
    ).toBe("/patient/doctors?availability=today&specialty=Dermatology");
  });
});
