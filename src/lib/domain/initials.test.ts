import { describe, expect, it } from "vitest";
import { initials } from "./initials";

describe("initials", () => {
  it("uses the first and last name", () => {
    expect(initials("Amaka Eze")).toBe("AE");
    expect(initials("Chidi Obi Okonkwo")).toBe("CO");
  });

  it("ignores titles, with or without a full stop and in any case", () => {
    expect(initials("Dr Amaka Eze")).toBe("AE");
    expect(initials("Dr. Amaka Eze")).toBe("AE");
    expect(initials("dr amaka eze")).toBe("AE");
    expect(initials("Prof Ngozi Bello")).toBe("NB");
    expect(initials("Mr Tunde Ade")).toBe("TA");
    expect(initials("Mrs Funke Ade")).toBe("FA");
    expect(initials("Ms Zainab Musa")).toBe("ZM");
    expect(initials("Prof Dr Ngozi Bello")).toBe("NB");
  });

  it("handles one-word and blank names", () => {
    expect(initials("Amaka")).toBe("A");
    expect(initials("Dr Eze")).toBe("E");
    expect(initials("Dr")).toBe("D");
    expect(initials("   ")).toBe("");
  });

  it("does not strip a name that only starts like a title", () => {
    expect(initials("Drew Mrs")).toBe("DM");
    expect(initials("Doris Eze")).toBe("DE");
  });
});
