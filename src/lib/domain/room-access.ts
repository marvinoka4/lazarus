// Decides whether a user may join the video room of an appointment.
// Pure function. No framework imports.

export type AppointmentStatus = "booked" | "cancelled" | "completed";

export interface RoomAccessInput {
  userId: string;
  patientId: string;
  doctorId: string;
  appointmentStatus: AppointmentStatus;
}

// True only when the user is the patient or the doctor of the appointment
// and the appointment is still booked.
export function canJoinRoom(input: RoomAccessInput): boolean {
  const { userId, patientId, doctorId, appointmentStatus } = input;
  if (appointmentStatus !== "booked") return false;
  return userId === patientId || userId === doctorId;
}
