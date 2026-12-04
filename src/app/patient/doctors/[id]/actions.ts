"use server";

import { revalidatePath } from "next/cache";
import { refreshTargetsFor } from "@/lib/domain/refresh-targets";
import { createClient } from "@/lib/supabase/server";
import { bookingSchema, type BookingInput } from "@/lib/validators";

/**
 * Result of a booking attempt. Never contains the symptom text.
 */
export type BookAppointmentResult =
  | { ok: true; startsAt: string; doctorName: string }
  | {
      ok: false;
      error: string;
      fieldErrors?: { slotId?: string; symptomText?: string };
    };

const GENERIC_ERROR = "We could not book this slot. Please try again.";

const ERROR_MESSAGES: Record<string, string> = {
  slot_already_booked: "This slot is no longer free.",
  slot_in_past: "This slot can no longer be booked.",
  doctor_not_verified: "This slot can no longer be booked.",
  slot_not_found: "This slot can no longer be booked.",
  not_a_patient: "Only patients can book a consultation.",
  no_patient: "Please sign in to book a consultation.",
  invalid_symptom_text: "Symptoms must be between 1 and 1000 characters.",
};

function messageForCode(message: string | undefined): string {
  const code = (message ?? "").trim();
  return ERROR_MESSAGES[code] ?? GENERIC_ERROR;
}

export async function bookAppointmentAction(
  input: BookingInput
): Promise<BookAppointmentResult> {
  const parsed = bookingSchema.safeParse(input);

  if (!parsed.success) {
    const errors = parsed.error.flatten().fieldErrors;
    return {
      ok: false,
      error: "Please check your details and try again.",
      fieldErrors: {
        slotId: errors.slotId?.[0],
        symptomText: errors.symptomText?.[0],
      },
    };
  }

  const supabase = await createClient();

  // Re-check the signed-in user on the server.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: ERROR_MESSAGES.no_patient };
  }

  const { data: appointment, error } = await supabase.rpc("book_appointment", {
    p_slot_id: parsed.data.slotId,
    p_symptom_text: parsed.data.symptomText,
  });

  // Only the short error code is read. The database error is never logged.
  if (error || !appointment) {
    return { ok: false, error: messageForCode(error?.message) };
  }

  const booked = appointment as {
    doctor_id: string;
    starts_at: string;
  };

  const { data: doctorProfile } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", booked.doctor_id)
    .single();

  // Refresh the doctor page, the directory and the appointments list.
  for (const target of refreshTargetsFor({
    kind: "book",
    doctorId: booked.doctor_id,
  })) {
    if (target.type) {
      revalidatePath(target.path, target.type);
    } else {
      revalidatePath(target.path);
    }
  }

  return {
    ok: true,
    startsAt: booked.starts_at,
    doctorName: doctorProfile?.full_name?.trim() || "your doctor",
  };
}
