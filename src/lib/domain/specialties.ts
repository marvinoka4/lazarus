// The six seed specialties shown in the doctor directory filters.
// Pure data, no framework imports.

export const SPECIALTIES = [
  "General practice",
  "Paediatrics",
  "Obstetrics and gynaecology",
  "Dermatology",
  "Cardiology",
  "Mental health",
] as const;

export type Specialty = (typeof SPECIALTIES)[number];

/** Availability choices offered next to the specialty chips. */
export const AVAILABILITY_OPTIONS = [
  { value: "any", label: "Any time" },
  { value: "today", label: "Today" },
  { value: "next7", label: "Next 7 days" },
] as const;
