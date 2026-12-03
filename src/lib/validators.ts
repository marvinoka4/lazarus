import { z } from "zod";

/**
 * Validation schemas for the server boundary.
 * Framework-free, validated with the installed zod v4 API.
 */

export const signUpSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(1, "Please enter your full name.")
    .max(100, "Full name must be 100 characters or fewer."),
  email: z.email("Please enter a valid email address."),
  password: z.string().min(8, "Password must be at least 8 characters."),
});

export const signInSchema = z.object({
  email: z.email("Please enter a valid email address."),
  password: z.string().min(1, "Please enter your password."),
});

export const directorySearchSchema = z.object({
  specialty: z.string().trim().default(""),
  availability: z.enum(["any", "today", "next7"]).default("any"),
});

export type SignUpInput = z.input<typeof signUpSchema>;
export type SignUpOutput = z.output<typeof signUpSchema>;

export type SignInInput = z.input<typeof signInSchema>;
export type SignInOutput = z.output<typeof signInSchema>;

export type DirectorySearchInput = z.input<typeof directorySearchSchema>;
export type DirectorySearchOutput = z.output<typeof directorySearchSchema>;
