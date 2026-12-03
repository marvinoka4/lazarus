"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { completionSchema, type CompletionInput } from "@/lib/validators";

/**
 * Result of a completion attempt. On success the action redirects, so only
 * the failure shape is ever returned. It never contains notes or items.
 */
export type CompleteConsultationResult = {
  ok: false;
  error: string;
  fieldErrors?: { noteText?: string; items?: string };
};

const GENERIC_ERROR = "This consultation cannot be completed.";

const ERROR_MESSAGES: Record<string, string> = {
  appointment_not_found: GENERIC_ERROR,
  appointment_not_booked: "This consultation has already been completed.",
  invalid_note: "The note must be between 1 and 5000 characters.",
  invalid_items: "Please check the prescription items and try again.",
};

function messageForCode(message: string | undefined): string {
  const code = (message ?? "").trim();
  return ERROR_MESSAGES[code] ?? GENERIC_ERROR;
}

export async function completeConsultationAction(
  input: CompletionInput
): Promise<CompleteConsultationResult> {
  const parsed = completionSchema.safeParse(input);

  if (!parsed.success) {
    const errors = parsed.error.flatten().fieldErrors;
    return {
      ok: false,
      error: "Please check the form and try again.",
      fieldErrors: {
        noteText: errors.noteText?.[0],
        items: errors.items?.[0],
      },
    };
  }

  const supabase = await createClient();

  // Re-check the signed-in user on the server.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "Please sign in to complete a consultation." };
  }

  // The function checks that the appointment belongs to this doctor.
  const { error } = await supabase.rpc("complete_consultation", {
    p_appointment_id: parsed.data.appointmentId,
    p_note: parsed.data.noteText,
    p_items: parsed.data.items,
  });

  // Only the short error code is read. The database error is never logged.
  if (error) {
    return { ok: false, error: messageForCode(error.message) };
  }

  // redirect() throws, so it stays outside any try/catch.
  redirect("/doctor?completed=1");
}
