// Decides which pages must be refreshed after a booking or a cancellation.
// Pure: no framework imports. The Server Actions pass each target to revalidatePath.

export type RefreshTarget = { path: string; type?: "page" | "layout" };

export type MutationEvent = { kind: "book"; doctorId: string } | { kind: "cancel" };

export function refreshTargetsFor(event: MutationEvent): RefreshTarget[] {
  if (event.kind === "book") {
    return [
      { path: `/patient/doctors/${event.doctorId}` },
      { path: "/patient/doctors" },
      { path: "/patient/appointments" },
    ];
  }
  // A cancellation does not know the doctor, so the route pattern is used.
  return [
    { path: "/patient/appointments" },
    { path: "/patient/doctors/[id]", type: "page" },
    { path: "/patient/doctors" },
  ];
}
