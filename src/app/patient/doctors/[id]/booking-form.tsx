"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { AlertTriangle, CalendarClock, Check } from "lucide-react";

import { formatLagosDateTime } from "@/components/doctor-card";
import { resetForm } from "@/lib/domain/booking-form-state";
import { checkForEmergency } from "@/lib/domain/emergency";
import { formatNaira } from "@/lib/domain/money";
import { bookAppointmentAction } from "./actions";

export interface FreeSlot {
  id: string;
  /** ISO start time of the slot. */
  startsAt: string;
}

/** What the confirmation screen (task 3.11) needs after a booking. */
export interface BookedDetails {
  startsAt: string;
  doctorName: string;
}

const MAX_LENGTH = 1000;

const lagosDay = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Africa/Lagos",
  weekday: "short",
  day: "numeric",
  month: "short",
});

const lagosTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Africa/Lagos",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/** Groups slots (already in time order) by their Lagos calendar day. */
function groupByDay(slots: FreeSlot[]) {
  const groups: { label: string; slots: FreeSlot[] }[] = [];
  for (const slot of slots) {
    const label = lagosDay.format(new Date(slot.startsAt));
    const last = groups[groups.length - 1];
    if (last && last.label === label) {
      last.slots.push(slot);
    } else {
      groups.push({ label, slots: [slot] });
    }
  }
  return groups;
}

/** Up to two initials from a name, ignoring a leading "Dr". */
function initialsOf(name: string): string {
  const parts = name
    .replace(/^dr\.?\s+/i, "")
    .split(/\s+/)
    .filter(Boolean);
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

/**
 * Shown after a successful booking. Uses only the doctor's name and the
 * Appointment's start time. The symptom text is never shown here.
 */
function BookingConfirmation({
  booked,
  onBookAnother,
}: {
  booked: BookedDetails;
  onBookAnother: () => void;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <div role="status" className="mt-6 flex flex-col items-center gap-6">
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="flex size-16 items-center justify-center rounded-full bg-brand-700 text-brand-900">
          <Check aria-hidden="true" className="size-8" strokeWidth={2} />
        </span>
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="text-2xl font-medium leading-8 text-ink outline-none"
        >
          Booking confirmed
        </h2>
        <p className="text-sm leading-[22px] text-ink-muted">
          Your appointment is set. No payment was taken.
        </p>
      </div>

      <div className="w-full rounded-sheet border border-border bg-surface-subtle p-4">
        <div className="flex items-center gap-2.5 border-b border-border pb-4">
          <span
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-200 text-sm font-medium text-brand-900"
          >
            {initialsOf(booked.doctorName)}
          </span>
          <div>
            <p className="text-sm font-medium leading-[22px] text-ink">
              {booked.doctorName}
            </p>
            <p className="text-body-xs leading-[19px] text-ink-muted">
              Video consultation
            </p>
          </div>
        </div>
        <p className="mt-4 text-sm font-medium leading-[22px] text-ink-muted">
          Appointment details
        </p>
        <div className="mt-2 flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-card bg-surface"
          >
            <CalendarClock className="size-6 text-brand-800" strokeWidth={1.5} />
          </span>
          <div>
            <p className="text-sm font-medium leading-[22px] text-ink">
              {formatLagosDateTime(new Date(booked.startsAt))}
            </p>
            <p className="text-body-xs leading-[19px] text-ink-muted">
              Lagos time
            </p>
          </div>
        </div>
      </div>

      <div className="flex w-full flex-col gap-3">
        <button
          type="button"
          onClick={onBookAnother}
          className="flex h-[50px] min-h-11 w-full items-center justify-center rounded-full border border-brand-800 bg-surface text-base font-semibold text-brand-800 transition-colors hover:bg-brand-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-800"
        >
          Book another slot
        </button>
        <Link
          href="/patient/appointments"
          className="flex h-[50px] w-full items-center justify-center rounded-full bg-brand-700 text-base font-semibold text-ink-on-brand shadow-xs transition-colors hover:bg-brand-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-800"
        >
          View my appointments
        </Link>
      </div>
    </div>
  );
}

/**
 * Booking form for one doctor. Holds the symptom text in component
 * state only: it is never put in a URL, a log or the console.
 */
export function BookingForm({
  slots,
  feeKobo,
}: {
  slots: FreeSlot[];
  feeKobo: number;
}) {
  const [slotId, setSlotId] = useState<string>("");
  const [symptomText, setSymptomText] = useState("");
  const [showEmergency, setShowEmergency] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    slotId?: string;
    symptomText?: string;
  }>({});
  const [booked, setBooked] = useState<BookedDetails | null>(null);
  const [pending, startTransition] = useTransition();
  const emergencyRef = useRef<HTMLDivElement>(null);
  const legendRef = useRef<HTMLLegendElement>(null);
  const focusLegendNext = useRef(false);

  // Slots come only from the `slots` prop, which the server page
  // supplies afresh after revalidatePath. The form keeps no copy.
  const groups = useMemo(() => groupByDay(slots), [slots]);

  useEffect(() => {
    if (showEmergency) emergencyRef.current?.focus();
  }, [showEmergency]);

  // After "Book another slot", move focus to the start of the form.
  useEffect(() => {
    if (!booked && focusLegendNext.current) {
      focusLegendNext.current = false;
      legendRef.current?.focus();
    }
  }, [booked]);

  function bookAnother() {
    const blank = resetForm();
    setSlotId(blank.slotId);
    setSymptomText(blank.symptomText);
    setShowEmergency(blank.showEmergency);
    setError(blank.error);
    setFieldErrors(blank.fieldErrors);
    setBooked(blank.booked);
    focusLegendNext.current = true;
  }

  if (booked) {
    return <BookingConfirmation booked={booked} onBookAnother={bookAnother} />;
  }

  function submitBooking() {
    setError(null);
    setFieldErrors({});
    startTransition(async () => {
      const result = await bookAppointmentAction({ slotId, symptomText });
      if (result.ok) {
        setBooked({ startsAt: result.startsAt, doctorName: result.doctorName });
        return;
      }
      setShowEmergency(false);
      setError(result.error);
      setFieldErrors(result.fieldErrors ?? {});
    });
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: { slotId?: string; symptomText?: string } = {};
    if (!slotId) nextErrors.slotId = "Please choose a time.";
    const trimmed = symptomText.trim();
    if (trimmed.length === 0) {
      nextErrors.symptomText = "Please describe your symptoms.";
    } else if (trimmed.length > MAX_LENGTH) {
      nextErrors.symptomText = "Symptoms must be 1000 characters or fewer.";
    }
    setFieldErrors(nextErrors);
    setError(null);
    if (nextErrors.slotId || nextErrors.symptomText) return;

    if (checkForEmergency(symptomText).flagged) {
      setShowEmergency(true);
      return;
    }
    submitBooking();
  }

  if (slots.length === 0) {
    return (
      <p className="mt-2 text-sm leading-[22px] text-ink-muted">
        No upcoming slots right now. Check back soon.
      </p>
    );
  }

  const locked = pending || showEmergency;

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-2 flex flex-col gap-6">
      <fieldset disabled={locked} className="min-w-0">
        <legend
          ref={legendRef}
          tabIndex={-1}
          className="text-sm font-medium leading-[22px] text-ink outline-none"
        >
          Choose a time (Lagos time)
        </legend>
        <div className="mt-2 flex flex-col gap-4">
          {groups.map((group) => (
            <div key={group.label}>
              <p className="flex items-center gap-1.5 text-sm leading-[22px] text-ink-muted">
                <CalendarClock
                  aria-hidden="true"
                  className="size-4"
                  strokeWidth={1.5}
                />
                {group.label}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {group.slots.map((slot) => (
                  <label key={slot.id} className="relative">
                    <input
                      type="radio"
                      name="slot"
                      value={slot.id}
                      checked={slotId === slot.id}
                      onChange={() => setSlotId(slot.id)}
                      aria-describedby={
                        fieldErrors.slotId ? "slot-error" : undefined
                      }
                      className="peer sr-only"
                    />
                    <span className="flex min-h-11 min-w-20 cursor-pointer items-center justify-center rounded-full border border-divider bg-surface px-4 text-sm leading-[22px] text-ink-muted transition-colors peer-checked:border-brand-700 peer-checked:bg-brand-200 peer-checked:text-brand-900 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-800 peer-disabled:cursor-not-allowed peer-disabled:opacity-60">
                      {lagosTime.format(new Date(slot.startsAt))}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
        {fieldErrors.slotId && (
          <p id="slot-error" className="mt-2 text-sm text-error">
            {fieldErrors.slotId}
          </p>
        )}
      </fieldset>

      <div className="flex flex-col gap-2">
        <label htmlFor="symptom-text" className="text-sm font-medium text-ink">
          Describe your symptoms
        </label>
        <textarea
          id="symptom-text"
          name="symptomText"
          rows={5}
          maxLength={MAX_LENGTH}
          value={symptomText}
          onChange={(e) => setSymptomText(e.target.value)}
          disabled={locked}
          aria-invalid={fieldErrors.symptomText ? true : undefined}
          aria-describedby={
            fieldErrors.symptomText
              ? "symptom-hint symptom-error"
              : "symptom-hint"
          }
          placeholder="For example: a cough for three days and a sore throat."
          className="rounded-input border border-border px-3 py-2 text-base leading-7 text-ink outline-none placeholder:text-ink-placeholder focus:border-brand-700 disabled:opacity-60"
        />
        <p id="symptom-hint" className="text-body-xs leading-[19px] text-ink-muted">
          {symptomText.length} of {MAX_LENGTH} characters. Your doctor reads
          this before the visit.
        </p>
        {fieldErrors.symptomText && (
          <p id="symptom-error" className="text-sm text-error">
            {fieldErrors.symptomText}
          </p>
        )}
      </div>

      <div className="rounded-card border border-divider bg-surface-subtle p-4">
        <p className="flex items-baseline justify-between gap-2 text-base leading-7 text-ink">
          <span>Consultation fee</span>
          <span className="font-semibold">{formatNaira(feeKobo)}</span>
        </p>
        <p className="mt-1 text-sm leading-[22px] text-ink-muted">
          No payment is taken in this demo.
        </p>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-input border border-error bg-surface px-3 py-2 text-sm leading-[22px] text-error"
        >
          {error}
        </p>
      )}

      {showEmergency && (
        <div
          ref={emergencyRef}
          tabIndex={-1}
          role="alertdialog"
          aria-labelledby="emergency-title"
          aria-describedby="emergency-body"
          className="rounded-card border border-error bg-surface p-4 shadow-lg outline-none"
        >
          <h3
            id="emergency-title"
            className="flex items-center gap-2 text-base font-semibold leading-7 text-error"
          >
            <AlertTriangle aria-hidden="true" className="size-5" strokeWidth={1.5} />
            This may be an emergency
          </h3>
          <p id="emergency-body" className="mt-2 text-base leading-7 text-ink">
            Call 112 or go to the nearest emergency department now. A video
            booking is not the right way to get urgent help.
          </p>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => setShowEmergency(false)}
              disabled={pending}
              className="h-[50px] rounded-full bg-brand-700 px-6 text-base font-semibold text-ink-on-brand transition-colors hover:bg-brand-600 disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={submitBooking}
              disabled={pending}
              className="h-[50px] rounded-full border border-brand-800 px-6 text-base font-semibold text-brand-800 transition-colors hover:bg-brand-200 disabled:opacity-60"
            >
              {pending ? "Booking..." : "Continue booking"}
            </button>
          </div>
        </div>
      )}

      {!showEmergency && (
        <button
          type="submit"
          disabled={pending}
          className="h-[50px] w-full rounded-full bg-brand-700 text-base font-semibold text-ink-on-brand transition-colors hover:bg-brand-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-800 disabled:opacity-60 sm:w-56"
        >
          {pending ? "Booking..." : "Confirm booking"}
        </button>
      )}
    </form>
  );
}
