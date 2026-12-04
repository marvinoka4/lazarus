/**
 * Pure state helpers for the booking form. No framework imports.
 * The shapes match the state held in BookingForm
 * (src/app/patient/doctors/[id]/booking-form.tsx).
 */

/** Details shown on the confirmation screen. Never holds symptom text. */
export interface BookedDetails {
  /** ISO start time of the booked slot. */
  startsAt: string;
  doctorName: string;
}

export interface BookingFieldErrors {
  slotId?: string;
  symptomText?: string;
}

export interface BookingFormState {
  slotId: string;
  symptomText: string;
  showEmergency: boolean;
  error: string | null;
  fieldErrors: BookingFieldErrors;
  booked: BookedDetails | null;
}

/** A blank booking form: nothing chosen, nothing typed, no errors. */
export function initialFormState(): BookingFormState {
  return {
    slotId: "",
    symptomText: "",
    showEmergency: false,
    error: null,
    fieldErrors: {},
    booked: null,
  };
}

/** Returns the blank form. Used by "Book another slot". */
export function resetForm(): BookingFormState {
  return initialFormState();
}
