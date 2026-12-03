import { describe, expect, it } from "vitest";
import {
  directorySearchSchema,
  signInSchema,
  signUpSchema,
} from "./validators";

describe("signUpSchema", () => {
  it("accepts a valid sign-up and trims the full name", () => {
    const result = signUpSchema.parse({
      fullName: "  Ada Obi  ",
      email: "ada@example.ng",
      password: "lazarus-demo",
    });
    expect(result.fullName).toBe("Ada Obi");
  });

  it("rejects an empty full name", () => {
    expect(
      signUpSchema.safeParse({
        fullName: "   ",
        email: "ada@example.ng",
        password: "lazarus-demo",
      }).success,
    ).toBe(false);
  });

  it("rejects a full name longer than 100 characters", () => {
    expect(
      signUpSchema.safeParse({
        fullName: "a".repeat(101),
        email: "ada@example.ng",
        password: "lazarus-demo",
      }).success,
    ).toBe(false);
  });

  it("rejects an invalid email", () => {
    expect(
      signUpSchema.safeParse({
        fullName: "Ada Obi",
        email: "not-an-email",
        password: "lazarus-demo",
      }).success,
    ).toBe(false);
  });

  it("rejects a password shorter than 8 characters", () => {
    expect(
      signUpSchema.safeParse({
        fullName: "Ada Obi",
        email: "ada@example.ng",
        password: "short",
      }).success,
    ).toBe(false);
  });
});

describe("signInSchema", () => {
  it("accepts valid credentials", () => {
    expect(
      signInSchema.parse({
        email: "demo.patient@lazarus.ng",
        password: "lazarus-demo",
      }).email,
    ).toBe("demo.patient@lazarus.ng");
  });

  it("rejects an empty password", () => {
    expect(
      signInSchema.safeParse({
        email: "demo.patient@lazarus.ng",
        password: "",
      }).success,
    ).toBe(false);
  });

  it("rejects an invalid email", () => {
    expect(
      signInSchema.safeParse({ email: "nope", password: "lazarus-demo" })
        .success,
    ).toBe(false);
  });
});

describe("directorySearchSchema", () => {
  it("defaults specialty to an empty string and availability to any", () => {
    expect(directorySearchSchema.parse({})).toEqual({
      specialty: "",
      availability: "any",
    });
  });

  it("trims the specialty", () => {
    expect(
      directorySearchSchema.parse({
        specialty: "  Paediatrics  ",
        availability: "today",
      }).specialty,
    ).toBe("Paediatrics");
  });

  it("rejects an unknown availability value", () => {
    expect(
      directorySearchSchema.safeParse({ availability: "tomorrow" }).success,
    ).toBe(false);
  });
});
