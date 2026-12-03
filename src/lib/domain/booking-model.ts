// Pure model of the booking rules. It mirrors book_appointment and
// cancel_appointment in supabase/migrations/0003_house_call.sql
// without touching the database. No framework imports.

export type ModelAppointmentStatus = "booked" | "cancelled" | "completed";

export interface ModelSlot {
  id: string;
  booked: boolean;
  startsInFuture: boolean;
  doctorVerified: boolean;
}

export interface ModelAppointment {
  id: string;
  slotId: string;
  patientId: string;
  status: ModelAppointmentStatus;
}

export type BookAttempt = {
  type: "book";
  slotId: string;
  patientId: string;
};

export type CancelAttempt = {
  type: "cancel";
  appointmentId: string;
  patientId: string;
  appointmentIsPast: boolean;
};

export type Attempt = BookAttempt | CancelAttempt;

export interface ModelState {
  slots: ModelSlot[];
  appointments: ModelAppointment[];
}

function isActive(appointment: ModelAppointment): boolean {
  return appointment.status === "booked" || appointment.status === "completed";
}

function applyBook(state: ModelState, attempt: BookAttempt): ModelState {
  const slot = state.slots.find((s) => s.id === attempt.slotId);
  if (!slot) return state;
  if (!slot.startsInFuture) return state;
  if (!slot.doctorVerified) return state;
  if (slot.booked) return state;
  // Mirrors the partial unique index on active appointments.
  if (state.appointments.some((a) => a.slotId === slot.id && isActive(a))) {
    return state;
  }

  const appointment: ModelAppointment = {
    id: `appointment-${state.appointments.length + 1}`,
    slotId: slot.id,
    patientId: attempt.patientId,
    status: "booked",
  };

  return {
    slots: state.slots.map((s) =>
      s.id === slot.id ? { ...s, booked: true } : s,
    ),
    appointments: [...state.appointments, appointment],
  };
}

function applyCancel(state: ModelState, attempt: CancelAttempt): ModelState {
  const appointment = state.appointments.find(
    (a) => a.id === attempt.appointmentId,
  );
  if (!appointment || appointment.patientId !== attempt.patientId) {
    return state;
  }
  if (appointment.status !== "booked") return state;
  if (attempt.appointmentIsPast) return state;

  return {
    slots: state.slots.map((s) =>
      s.id === appointment.slotId ? { ...s, booked: false } : s,
    ),
    appointments: state.appointments.map((a) =>
      a.id === appointment.id ? { ...a, status: "cancelled" } : a,
    ),
  };
}

/** Applies one attempt. Returns the same state object if a guard fails. */
export function applyAttempt(state: ModelState, attempt: Attempt): ModelState {
  return attempt.type === "book"
    ? applyBook(state, attempt)
    : applyCancel(state, attempt);
}

/** Applies attempts in order. */
export function applySequence(
  state: ModelState,
  attempts: Attempt[],
): ModelState {
  return attempts.reduce(applyAttempt, state);
}
