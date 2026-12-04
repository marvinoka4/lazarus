import { connection } from "next/server";
import Image from "next/image";
import Link from "next/link";
import { CalendarClock, ChevronRight } from "lucide-react";
import { formatLagosDateTime } from "@/components/doctor-card";
import { createClient } from "@/lib/supabase/server";

/** A related row can come back as one object or a list, so accept both. */
type OneOrMany<T> = T | T[] | null;

interface DashboardRow {
  id: string;
  status: "booked" | "cancelled" | "completed";
  starts_at: string;
  ends_at: string;
  doctors: {
    specialty: string;
    profiles: { full_name: string } | null;
  } | null;
  prescriptions: OneOrMany<{ id: string }>;
}

const buttonClass =
  "inline-flex h-[50px] min-w-44 items-center justify-center rounded-full bg-brand-700 px-6 text-base font-semibold text-ink-on-brand transition-colors hover:bg-brand-600";

function hasOne<T>(value: OneOrMany<T>): boolean {
  return Array.isArray(value) ? value.length > 0 : value !== null;
}

function doctorLine(row: DashboardRow) {
  const name = row.doctors?.profiles?.full_name?.trim() || "Doctor";
  const specialty = row.doctors?.specialty ?? "";
  return { name, specialty };
}

function VisitCard({
  heading,
  row,
  children,
}: {
  heading: string;
  row: DashboardRow;
  children: React.ReactNode;
}) {
  const { name, specialty } = doctorLine(row);
  return (
    <section
      aria-label={heading}
      className="rounded-card border border-divider bg-surface p-4 shadow-xs"
    >
      <h2 className="text-sm font-medium leading-[22px] text-ink-muted">
        {heading}
      </h2>
      <p className="mt-2 text-base font-semibold leading-7 text-ink">{name}</p>
      {specialty && (
        <p className="text-sm leading-[22px] text-ink-muted">{specialty}</p>
      )}
      <p className="mt-2 flex items-center gap-1.5 text-sm leading-[22px] text-ink">
        <CalendarClock
          aria-hidden="true"
          className="size-4 shrink-0 text-ink-muted"
          strokeWidth={1.5}
        />
        {formatLagosDateTime(new Date(row.starts_at))}
      </p>
      <div className="mt-4">{children}</div>
    </section>
  );
}

/**
 * Patient dashboard (Figma 59193:61451 for the empty state). It shows the
 * next upcoming appointment and the latest completed consultation. The empty
 * state appears only when the patient has no appointments at all. The layout
 * guarantees a signed-in patient, and row level security limits every row to
 * their own.
 */
export default async function PatientDashboardPage() {
  // Per-user content: wait for the real request before any session,
  // date or data work, so nothing here is prerendered.
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("appointments")
    .select(
      "id, status, starts_at, ends_at, doctors ( specialty, profiles ( full_name ) ), prescriptions ( id )",
    )
    .order("starts_at", { ascending: true })
    .returns<DashboardRow[]>();
  const rows = data ?? [];
  const now = new Date().getTime();

  // Same rule as My appointments: booked and not yet finished.
  const next =
    rows.find(
      (r) => r.status === "booked" && new Date(r.ends_at).getTime() > now,
    ) ?? null;
  const latest =
    rows
      .filter((r) => r.status === "completed")
      .sort((a, b) => b.starts_at.localeCompare(a.starts_at))[0] ?? null;

  if (error) {
    return (
      <div className="mx-auto max-w-2xl">
        <h1 className="text-[28px] font-semibold leading-[38px] text-ink">
          Home
        </h1>
        <p role="alert" className="mt-4 text-sm text-error">
          We could not load your appointments. Please try again.
        </p>
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="mx-auto flex min-h-[calc(100svh-12rem)] max-w-5xl flex-col items-center justify-center gap-6 py-10 text-center">
        <Image
          src="/brand/illustration-records.webp"
          alt="A paper hospital folder that glows teal as it comes back to life"
          width={132}
          height={132}
          className="size-[132px]"
          priority
        />
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold leading-8 text-ink">
            Welcome to Lazarus
          </h1>
          <p className="mx-auto max-w-md text-base leading-7 text-ink-muted">
            You have no consultations yet. Find a doctor, book a video visit,
            and your health record will start filling up here.
          </p>
        </div>
        <Link href="/patient/doctors" className={buttonClass}>
          Find a doctor
        </Link>
      </div>
    );
  }

  const latestPrescription = latest ? hasOne(latest.prescriptions) : false;

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-[28px] font-semibold leading-[38px] text-ink">
        Home
      </h1>
      <div className="mt-6 flex flex-col gap-4">
        {next ? (
          <VisitCard heading="Next appointment" row={next}>
            <Link
              href={`/consult/${next.id}`}
              className="inline-flex min-h-11 items-center justify-center rounded-input bg-brand-700 px-5 text-sm font-semibold text-ink-on-brand hover:bg-brand-600"
            >
              Join
            </Link>
          </VisitCard>
        ) : (
          <section
            aria-label="Next appointment"
            className="rounded-card border border-divider bg-surface-subtle p-4"
          >
            <h2 className="text-sm font-medium leading-[22px] text-ink-muted">
              Next appointment
            </h2>
            <p className="mt-2 text-base leading-7 text-ink">
              No upcoming appointments.
            </p>
          </section>
        )}
        {latest && (
          <VisitCard heading="Latest consultation" row={latest}>
            <Link
              href={
                latestPrescription
                  ? `/patient/record/${latest.id}`
                  : "/patient/record"
              }
              className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-brand-800 hover:underline"
            >
              {latestPrescription ? "View the prescription" : "View in my record"}
              <ChevronRight
                aria-hidden="true"
                className="size-4"
                strokeWidth={1.5}
              />
            </Link>
          </VisitCard>
        )}
      </div>
      <div className="mt-6">
        <Link href="/patient/doctors" className={buttonClass}>
          Find a doctor
        </Link>
      </div>
    </div>
  );
}
