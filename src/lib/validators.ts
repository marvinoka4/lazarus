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

export const bookingSchema = z.object({
  slotId: z.uuid("Please choose a valid slot."),
  symptomText: z
    .string()
    .trim()
    .min(1, "Please describe your symptoms.")
    .max(1000, "Symptoms must be 1000 characters or fewer."),
});

const prescriptionField = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `Please enter the ${label}.`)
    .max(200, `The ${label} must be 200 characters or fewer.`);

export const prescriptionItemSchema = z.object({
  medicine: prescriptionField("medicine"),
  dose: prescriptionField("dose"),
  frequency: prescriptionField("frequency"),
  duration: prescriptionField("duration"),
  instructions: prescriptionField("instructions"),
});

export const completionSchema = z.object({
  appointmentId: z.uuid("Please choose a valid appointment."),
  noteText: z
    .string()
    .trim()
    .min(1, "Please write a consultation note.")
    .max(5000, "The note must be 5000 characters or fewer."),
  items: z.array(prescriptionItemSchema).default([]),
});

export type PrescriptionItemInput = z.input<typeof prescriptionItemSchema>;
export type PrescriptionItemOutput = z.output<typeof prescriptionItemSchema>;

export type CompletionInput = z.input<typeof completionSchema>;
export type CompletionOutput = z.output<typeof completionSchema>;

export type BookingInput = z.input<typeof bookingSchema>;
export type BookingOutput = z.output<typeof bookingSchema>;

export type SignUpInput = z.input<typeof signUpSchema>;
export type SignUpOutput = z.output<typeof signUpSchema>;

export type SignInInput = z.input<typeof signInSchema>;
export type SignInOutput = z.output<typeof signInSchema>;

export type DirectorySearchInput = z.input<typeof directorySearchSchema>;
export type DirectorySearchOutput = z.output<typeof directorySearchSchema>;
