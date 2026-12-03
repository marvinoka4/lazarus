"use client";

import { useState, useTransition } from "react";
import { cancelAppointmentAction } from "./actions";

/** Cancel button for one booked, future appointment. */
export function CancelButton({ appointmentId }: { appointmentId: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onClick() {
    setError(null);
    startTransition(async () => {
      const result = await cancelAppointmentAction(appointmentId);
      if (!result.ok) {
        setError(result.error);
      }
    });
  }

  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        onClick={onClick}
        disabled={pending}
        className="inline-flex min-h-11 items-center justify-center rounded-lg border border-border px-4 text-sm font-medium text-ink hover:bg-surface-subtle disabled:opacity-60"
      >
        {pending ? "Cancelling..." : "Cancel"}
      </button>
      {error && (
        <p role="alert" className="text-body-xs leading-[19px] text-error">
          {error}
        </p>
      )}
    </div>
  );
}
