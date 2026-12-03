import "server-only";

import { z } from "zod";

import { canJoinRoom, type AppointmentStatus } from "@/lib/domain/room-access";
import { createClient } from "@/lib/supabase/server";

const idSchema = z.uuid();

export interface AuthorisedAppointment {
  appointmentId: string;
  userId: string;
  isDoctor: boolean;
  userName: string;
  /** Name of the other person on the call. */
  otherName: string;
  startsAt: string;
  endsAt: string;
  storedRoomName: string;
}

/**
 * Loads an appointment with the signed-in user's own (RLS-scoped) client
 * and checks that the user may join. Returns null for a bad id, a missing
 * appointment or a denied user, so callers cannot tell the cases apart.
 */
export async function loadAuthorisedAppointment(
  rawId: string,
): Promise<AuthorisedAppointment | null> {
  const parsed = idSchema.safeParse(rawId);
  if (!parsed.success) return null;
  const appointmentId = parsed.data;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: appt } = await supabase
    .from("appointments")
    .select(
      "id, patient_id, doctor_id, status, starts_at, ends_at, daily_room_name",
    )
    .eq("id", appointmentId)
    .maybeSingle();
  if (!appt) return null;

  const allowed = canJoinRoom({
    userId: user.id,
    patientId: appt.patient_id,
    doctorId: appt.doctor_id,
    appointmentStatus: appt.status as AppointmentStatus,
  });
  if (!allowed) return null;

  const isDoctor = user.id === appt.doctor_id;
  const otherId = isDoctor ? appt.patient_id : appt.doctor_id;

  const { data: names } = await supabase
    .from("profiles")
    .select("id, full_name")
    .in("id", [user.id, otherId]);

  const nameOf = (id: string) =>
    names?.find((p) => p.id === id)?.full_name?.trim() ?? "";

  return {
    appointmentId,
    userId: user.id,
    isDoctor,
    userName: nameOf(user.id) || (isDoctor ? "Doctor" : "Patient"),
    otherName: nameOf(otherId) || (isDoctor ? "Patient" : "Doctor"),
    startsAt: appt.starts_at,
    endsAt: appt.ends_at,
    storedRoomName: appt.daily_room_name ?? "",
  };
}
