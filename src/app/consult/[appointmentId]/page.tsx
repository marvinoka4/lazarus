import { connection } from "next/server";
import { notFound } from "next/navigation";

import { CallRoom } from "./call-room";
import { loadAuthorisedAppointment } from "./load";

/**
 * Consult page (Figma "Call / Green room" 59930:23433 and "Call"
 * 59930:23342). The access check runs here on the server. A bad id, a
 * missing appointment and a denied user all give the same not-found page.
 * The Daily token is only requested when the user presses Join call.
 */
export default async function ConsultPage({
  params,
}: {
  params: Promise<{ appointmentId: string }>;
}) {
  await connection();
  const { appointmentId } = await params;

  const appt = await loadAuthorisedAppointment(appointmentId);
  if (!appt) {
    notFound();
  }

  return (
    <CallRoom
      appointmentId={appt.appointmentId}
      otherName={appt.otherName}
      isDoctor={appt.isDoctor}
      startsAt={appt.startsAt}
      endsAt={appt.endsAt}
    />
  );
}
