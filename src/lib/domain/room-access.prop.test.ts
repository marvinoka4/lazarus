import fc from "fast-check";
import { describe, it } from "vitest";
import { canJoinRoom, type AppointmentStatus } from "./room-access";

// Feature: house-call, Property 4: Room access is granted only to the patient
// or doctor of a booked appointment.
// **Validates: Requirements 6.2, 6.3, 11.6, 11.7**

// A small id pool makes equal ids (user = patient, user = doctor,
// patient = doctor) common, so those cases are covered often.
const idArb = fc.constantFrom("a", "b", "c", "d");
const statusArb = fc.constantFrom<AppointmentStatus>(
  "booked",
  "cancelled",
  "completed",
);

describe("canJoinRoom (property)", () => {
  it("allows only the patient or doctor of a booked appointment", () => {
    fc.assert(
      fc.property(
        idArb,
        idArb,
        idArb,
        statusArb,
        (userId, patientId, doctorId, appointmentStatus) => {
          const expected =
            appointmentStatus === "booked" &&
            (userId === patientId || userId === doctorId);
          return (
            canJoinRoom({ userId, patientId, doctorId, appointmentStatus }) ===
            expected
          );
        },
      ),
      { numRuns: 200 },
    );
  });

  it("works for arbitrary string ids", () => {
    fc.assert(
      fc.property(
        fc.string(),
        fc.string(),
        fc.string(),
        statusArb,
        (userId, patientId, doctorId, appointmentStatus) => {
          const expected =
            appointmentStatus === "booked" &&
            (userId === patientId || userId === doctorId);
          return (
            canJoinRoom({ userId, patientId, doctorId, appointmentStatus }) ===
            expected
          );
        },
      ),
      { numRuns: 200 },
    );
  });
});
