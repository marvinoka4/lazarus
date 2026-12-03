"use server";

import { prepareCall } from "@/lib/daily";
import { loadAuthorisedAppointment } from "./load";

export type StartCallResult =
  | { ok: true; roomUrl: string; token: string }
  | { ok: false };

/**
 * Called when the user presses Join call. Repeats the access check, then
 * asks Daily for the room and a meeting token. Only the room URL and the
 * token go back to the browser. Any failure, including a missing
 * DAILY_API_KEY, becomes a plain { ok: false } with no detail.
 */
export async function startCall(appointmentId: string): Promise<StartCallResult> {
  try {
    const appt = await loadAuthorisedAppointment(appointmentId);
    if (!appt) return { ok: false };
    const { roomUrl, token } = await prepareCall({
      appointmentId: appt.appointmentId,
      userName: appt.userName,
      isDoctor: appt.isDoctor,
      storedRoomName: appt.storedRoomName,
    });
    return { ok: true, roomUrl, token };
  } catch {
    // Deliberately no logging of the error: keep the response and logs free
    // of appointment details.
    return { ok: false };
  }
}
