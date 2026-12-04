"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { refreshTargetsFor } from "@/lib/domain/refresh-targets";
import { createClient } from "@/lib/supabase/server";

/** Result of a cancel attempt. Never contains health data. */
export type CancelAppointmentResult =
  | { ok: true }
  | { ok: false; error: string };

const GENERIC_ERROR = "This appointment cannot be cancelled.";

const ERROR_MESSAGES: Record<string, string> = {
  appointment_already_started:
    "This appointment has already started, so it cannot be cancelled.",
  appointment_not_booked: "This appointment is no longer booked.",
  appointment_not_found: GENERIC_ERROR,
};

const idSchema = z.string().uuid();

function messageForCode(message: string | undefined): string {
  const code = (message ?? "").trim();
  return ERROR_MESSAGES[code] ?? GENERIC_ERROR;
}

export async function cancelAppointmentAction(
  appointmentId: string,
): Promise<CancelAppointmentResult> {
  const parsed = idSchema.safeParse(appointmentId);
  if (!parsed.success) {
    return { ok: false, error: GENERIC_ERROR };
  }

  const supabase = await createClient();

  // Re-check the signed-in user on the server.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "Please sign in to cancel an appointment." };
  }

  const { error } = await supabase.rpc("cancel_appointment", {
    p_appointment_id: parsed.data,
  });

  // Only the short error code is read. The database error is never logged.
  if (error) {
    return { ok: false, error: messageForCode(error.message) };
  }

  // Refresh the appointments list, every doctor page and the directory.
  for (const target of refreshTargetsFor({ kind: "cancel" })) {
    if (target.type) {
      revalidatePath(target.path, target.type);
    } else {
      revalidatePath(target.path);
    }
  }
  return { ok: true };
}
