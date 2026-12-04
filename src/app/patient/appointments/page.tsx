import { connection } from "next/server";
import Link from "next/link";
import { CalendarClock } from "lucide-react";

import { formatLagosDateTime } from "@/components/doctor-card";
import { createClient } from "@/lib/supabase/server";
import { CancelButton } from "./cancel-button";

type Status = "booked" | "cancelled" | "completed";

/** One appointment row with its doctor. Symptom text is never selected. */
interface AppointmentRow {
  id: string;
  status: Status;
  starts_at: string;
  ends_at: string;
  doctors: {
    specialty: string;
    profiles: { full_name: string } | null;
  } | null;
}

const STATUS_LABELS: Record<Status, string> = {
  booked: "Booked",
  cancelled: "Cancelled",
  completed: "Completed",
};

const STATUS_STYLES: Record<Status, string> = {
  booked: "bg-info-bg text-info",
  cancelled: "bg-surface-subtle text-ink-muted",
  completed: "bg-success-bg text-success",
};

function AppointmentCard({
  appointment,
  now,
}: {
  appointment: AppointmentRow;
  now: number;
}) {
  const name = appointment.doctors?.profiles?.full_name?.trim() || "Doctor";
  const specialty = appointment.doctors?.specialty ?? "";
  const isBooked = appointment.status === "booked";
  const isFuture = new Date(appointment.starts_at).getTime() > now;

  return (
    <li className="rounded-card border border-divider bg-surface p-4 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-base font-semibold leading-7 text-ink">{name}</h3>
          {specialty && (
            <p className="text-sm leading-[22px] text-ink-muted">
              {specialty}
            </p>
          )}
        </div>
        <span
          className={`rounded-full px-3 py-0.5 text-xs font-medium leading-[18px] ${STATUS_STYLES[appointment.status]}`}
        >
          {STATUS_LABELS[appointment.status]}
        </span>
      </div>

      <p className="mt-2 flex items-center gap-1.5 text-sm leading-[22px] text-ink">
        <CalendarClock
          aria-hidden="true"
          className="size-4 shrink-0 text-ink-muted"
          strokeWidth={1.5}
        />
        {formatLagosDateTime(new Date(appointment.starts_at))}
      </p>

      {isBooked && (
        <div className="mt-4 flex flex-wrap items-start gap-3">
          <Link
            href={`/consult/${appointment.id}`}
            className="inline-flex min-h-11 items-center justify-center rounded-input bg-brand-700 px-4 text-sm font-semibold text-ink-on-brand hover:bg-brand-600"
          >
            Join
          </Link>
          {isFuture && <CancelButton appointmentId={appointment.id} />}
        </div>
      )}
    </li>
  );
}

function Section({
  title,
  items,
  now,
  empty,
}: {
  title: string;
  items: AppointmentRow[];
  now: number;
  /** Shown instead of the list when there are no items. Omit to hide the section. */
  empty?: React.ReactNode;
}) {
  if (items.length === 0 && !empty) return null;
  return (
    <section className="mt-6">
      <h2 className="mb-3 text-xl font-semibold leading-8 text-ink">{title}</h2>
      {items.length === 0 ? (
        empty
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((a) => (
            <AppointmentCard key={a.id} appointment={a} now={now} />
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * The patient's appointments. Times come from appointments.starts_at,
 * never from availability_slots. The layout above guarantees a
 * signed-in patient, and row level security limits rows to their own.
 */
export default async function PatientAppointmentsPage() {
  // Per-user content: wait for the real request before any session,
  // date or data work, so nothing here is prerendered.
  await connection();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("appointments")
    .select(
      "id, status, starts_at, ends_at, doctors ( specialty, profiles ( full_name ) )",
    )
    .order("starts_at", { ascending: true })
    .returns<AppointmentRow[]>();

  const rows = data ?? [];
  const now = new Date().getTime();

  // Upcoming: still booked and not yet finished. Everything else is past.
  const upcoming = rows.filter(
    (a) => a.status === "booked" && new Date(a.ends_at).getTime() > now,
  );
  const past = rows
    .filter((a) => !upcoming.includes(a))
    .sort((a, b) => b.starts_at.localeCompare(a.starts_at));

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-[28px] font-semibold leading-[38px] text-ink">
        My appointments
      </h1>

      {error && (
        <p role="alert" className="mt-4 text-sm text-error">
          We could not load your appointments. Please try again.
        </p>
      )}

      {!error && (
        <Section
          title="Upcoming"
          items={upcoming}
          now={now}
          empty={
            <div className="flex flex-col items-center gap-3 rounded-card border border-divider bg-surface p-6 text-center">
              <p className="text-base leading-7 text-ink">
                No upcoming appointments
              </p>
              <Link
                href="/patient/doctors"
                className="inline-flex min-h-11 items-center justify-center rounded-input bg-brand-700 px-4 text-sm font-semibold text-ink-on-brand hover:bg-brand-600"
              >
                Find a doctor
              </Link>
            </div>
          }
        />
      )}
      <Section title="Past" items={past} now={now} />
    </div>
  );
}
