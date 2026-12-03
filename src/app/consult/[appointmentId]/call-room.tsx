"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { AlertCircle, ClipboardList, Phone } from "lucide-react";

import { startCall } from "./actions";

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
});

function initials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return (first + last).toUpperCase();
}

type Step =
  | { name: "green-room" }
  | { name: "failed" }
  | { name: "in-call"; roomUrl: string; token: string };

export function CallRoom({
  appointmentId,
  otherName,
  isDoctor,
  startsAt,
  endsAt,
}: {
  appointmentId: string;
  otherName: string;
  isDoctor: boolean;
  startsAt: string;
  endsAt: string;
}) {
  const [step, setStep] = useState<Step>({ name: "green-room" });
  const [pending, startTransition] = useTransition();

  const start = new Date(startsAt);
  const end = new Date(endsAt);
  const when = `${lagosDay.format(start)} \u2022 ${lagosTime.format(start)} to ${lagosTime.format(end)}`;

  function join() {
    startTransition(async () => {
      const result = await startCall(appointmentId);
      setStep(
        result.ok
          ? { name: "in-call", roomUrl: result.roomUrl, token: result.token }
          : { name: "failed" },
      );
    });
  }

  const completeLink = isDoctor ? (
    <Link
      href={`/doctor/consult/${appointmentId}/complete`}
      className="inline-flex min-h-11 items-center gap-2 rounded-full border border-brand-800 px-5 text-sm font-medium text-brand-800 hover:bg-brand-200"
    >
      <ClipboardList aria-hidden="true" className="size-4" strokeWidth={1.5} />
      Write notes and prescription
    </Link>
  ) : null;

  if (step.name === "in-call") {
    return (
      <div className="mx-auto max-w-3xl">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-medium leading-7 text-ink">
              Appointment with {otherName}
            </h1>
            <p className="text-sm leading-[22px] text-ink-muted">{when}</p>
          </div>
          {completeLink}
        </div>
        <iframe
          title={`Video call with ${otherName}`}
          src={`${step.roomUrl}?t=${step.token}`}
          allow="camera; microphone; fullscreen; display-capture; autoplay"
          className="h-[70vh] min-h-[420px] w-full rounded-card border border-divider bg-surface-dark shadow-lg"
        />
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-sm flex-col items-center text-center">
      <h1 className="mt-4 text-lg font-medium leading-7 text-ink">
        Appointment with {otherName}
      </h1>
      <p className="text-sm leading-[22px] text-ink-muted">{when}</p>

      <div className="mt-10 flex h-56 w-56 items-center justify-center rounded-[32px] bg-surface-subtle shadow-lg">
        <span
          aria-hidden="true"
          className="flex size-24 items-center justify-center rounded-full bg-brand-200 text-3xl font-semibold text-brand-800"
        >
          {initials(otherName)}
        </span>
      </div>

      <p className="mt-8 text-sm leading-[22px] text-ink-muted">
        Your browser will ask to use your camera and microphone when the call
        opens.
      </p>

      {step.name === "failed" && (
        <div
          role="alert"
          className="mt-6 flex w-full items-start gap-2 rounded-input border border-error bg-surface p-3 text-left text-sm leading-[22px] text-ink"
        >
          <AlertCircle
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0 text-error"
            strokeWidth={1.5}
          />
          <p>The call could not start. Please try again.</p>
        </div>
      )}

      <button
        type="button"
        onClick={join}
        disabled={pending}
        className="mt-6 inline-flex h-[50px] w-full items-center justify-center gap-3 rounded-full bg-brand-700 px-7 text-sm font-medium text-ink-on-brand shadow-xs hover:bg-brand-600 disabled:opacity-60"
      >
        <Phone aria-hidden="true" className="size-4" strokeWidth={1.5} />
        {pending
          ? "Starting call"
          : step.name === "failed"
            ? "Try again"
            : "Join call"}
      </button>

      {completeLink && <div className="mt-4">{completeLink}</div>}
    </div>
  );
}
