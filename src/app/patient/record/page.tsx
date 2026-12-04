import { Suspense } from "react";
import { connection } from "next/server";
import Image from "next/image";
import Link from "next/link";
import {
  CalendarClock,
  CalendarDays,
  ChevronRight,
  FileText,
  Pill,
} from "lucide-react";
import {
  formatLagosDate,
  formatLagosDateTime,
} from "@/components/doctor-card";
import { initials } from "@/lib/domain/initials";
import { isAiConfigured } from "@/lib/ai";
import { createClient } from "@/lib/supabase/server";
import { NoteRecap } from "./note-recap";
/** A related row can come back as one object or a list, so accept both. */
type OneOrMany<T> = T | T[] | null;

interface RecordRow {
  id: string;
  starts_at: string;
  doctors: {
    specialty: string;
    profiles: { full_name: string } | null;
  } | null;
  consultation_notes: OneOrMany<{ note: string }>;
  prescriptions: OneOrMany<{ id: string }>;
}

function first<T>(value: OneOrMany<T>): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value;
}

/**
 * Soft grey summary card (Figma 59193:60856): teal icon tile, title,
 * subtitle and a chevron. It is a link when `href` is given.
 */
function SummaryCard({
  icon: Icon,
  title,
  badge,
  subtitle,
  href,
}: {
  icon: typeof CalendarDays;
  title: string;
  badge?: string;
  subtitle: string;
  href?: string;
}) {
  const body = (
    <>
      <span className="flex size-12 shrink-0 items-center justify-center rounded-input bg-surface text-brand-600">
        <Icon aria-hidden="true" className="size-6" strokeWidth={1.5} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="text-base font-medium leading-7 text-ink">
            {title}
          </span>
          {badge && (
            <span className="rounded-full bg-info-bg px-2 py-0.5 text-xs font-medium leading-[18px] text-info">
              {badge}
            </span>
          )}
        </span>
        <span className="block text-sm leading-[22px] text-ink-muted">
          {subtitle}
        </span>
      </span>
      {href && (
        <ChevronRight
          aria-hidden="true"
          className="size-5 shrink-0 self-start text-ink"
          strokeWidth={1.5}
        />
      )}
    </>
  );
  const shared =
    "flex min-h-[76px] items-center gap-3 rounded-sheet bg-surface-subtle p-4";
  return href ? (
    <Link href={href} className={`${shared} hover:bg-divider`}>
      {body}
    </Link>
  ) : (
    <div className={shared}>{body}</div>
  );
}

function RecordCard({ row, aiOn }: { row: RecordRow; aiOn: boolean }) {
  const name = row.doctors?.profiles?.full_name?.trim() || "Doctor";
  const specialty = row.doctors?.specialty ?? "";
  const note = first(row.consultation_notes)?.note ?? null;
  const hasPrescription = first(row.prescriptions) !== null;

  return (
    <li className="rounded-card border border-divider bg-surface p-4 shadow-xs">
      <h3 className="text-base font-semibold leading-7 text-ink">{name}</h3>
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

      <div className="mt-4">
        <h4 className="text-sm font-semibold leading-[22px] text-ink">
          Doctor&apos;s note
        </h4>
        {note ? (
          <p className="mt-1 whitespace-pre-line break-words text-base leading-7 text-ink">
            {note}
          </p>
        ) : (
          <p className="mt-1 text-sm leading-[22px] text-ink-muted">
            No note was saved for this visit.
          </p>
        )}
      </div>

      {note && aiOn && (
        <Suspense fallback={null}>
          <NoteRecap note={note} />
        </Suspense>
      )}

      {hasPrescription && (
        <Link
          href={`/patient/record/${row.id}`}
          className="mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-input border border-brand-800 px-4 text-sm font-semibold text-brand-800 hover:bg-brand-200"
        >
          <FileText aria-hidden="true" className="size-4" strokeWidth={1.5} />
          View prescription
        </Link>
      )}
    </li>
  );
}

/**
 * The patient's health record: completed consultations, newest first.
 * Times come from appointments.starts_at. The layout guarantees a signed-in
 * patient, and row level security limits every row to their own. The text
 * shown here is the doctor's note, never AI text.
 */
export default async function PatientRecordPage() {
  // Per-user content: wait for the real request before any session,
  // date or data work, so nothing here is prerendered.
  await connection();
  const supabase = await createClient();
  const nowIso = new Date().toISOString();
  const [
    {
      data: { user },
    },
    consultations,
    upcoming,
  ] = await Promise.all([
    supabase.auth.getUser(),
    supabase
      .from("appointments")
      .select(
        "id, starts_at, doctors ( specialty, profiles ( full_name ) ), consultation_notes ( note ), prescriptions ( id )",
      )
      .eq("status", "completed")
      .order("starts_at", { ascending: false })
      .returns<RecordRow[]>(),
    supabase
      .from("appointments")
      .select("starts_at")
      .eq("status", "booked")
      .gt("ends_at", nowIso)
      .order("starts_at", { ascending: true })
      .limit(1)
      .returns<{ starts_at: string }[]>(),
  ]);
  const { data, error } = consultations;
  const rows = data ?? [];

  const { data: profile } = user
    ? await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", user.id)
        .single()
    : { data: null };
  const patientName = profile?.full_name?.trim() || user?.email || "Patient";

  const nextStart = upcoming.data?.[0]?.starts_at ?? null;
  // Rows are newest first, so the first one with a prescription is the latest.
  const prescribed = rows.filter((row) => first(row.prescriptions) !== null);
  const lastPrescribed = prescribed[0]?.starts_at ?? null;

  // The text shown here is the doctor's note, never AI text. The emergency
  // check happens when a visit is booked, not on the record.
  const aiOn = isAiConfigured();
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-[28px] font-semibold leading-[38px] text-ink">
        Health record
      </h1>

      <div className="mt-6 flex items-center gap-4">
        <span
          aria-hidden="true"
          className="flex size-16 shrink-0 items-center justify-center rounded-full bg-brand-200 text-xl font-semibold text-brand-800"
        >
          {initials(patientName)}
        </span>
        <p className="min-w-0 break-words text-lg font-medium leading-7 text-ink">
          {patientName}
        </p>
      </div>

      <div className="mt-6 flex flex-col gap-3">
        <SummaryCard
          icon={CalendarDays}
          title="Appointments"
          subtitle={
            nextStart
              ? `Next: ${formatLagosDateTime(new Date(nextStart))}`
              : "None booked"
          }
          href="/patient/appointments"
        />
        <SummaryCard
          icon={Pill}
          title="Prescriptions"
          badge={prescribed.length > 0 ? String(prescribed.length) : undefined}
          subtitle={
            lastPrescribed
              ? `Last prescribed ${formatLagosDate(new Date(lastPrescribed))}`
              : "None yet"
          }
          href={prescribed.length > 0 ? "#consultations" : undefined}
        />
      </div>

      <h2
        id="consultations"
        className="mt-8 scroll-mt-32 text-xl font-semibold leading-8 text-ink"
      >
        Consultations
      </h2>
      {error && (
        <p role="alert" className="mt-4 text-sm text-error">
          We could not load your health record. Please try again.
        </p>
      )}
      {!error && rows.length === 0 && (
        <div className="mt-4 flex flex-col items-center gap-6 py-6 text-center">
          <Image
            src="/brand/illustration-records.webp"
            alt="A paper hospital folder that glows teal as it comes back to life"
            width={132}
            height={132}
            className="size-[132px]"
          />
          <div className="space-y-2">
            <h3 className="text-xl font-semibold leading-8 text-ink">
              Your record is empty
            </h3>
            <p className="mx-auto max-w-md text-base leading-7 text-ink-muted">
              After a video visit, your doctor&apos;s notes and any prescription
              will be saved here.
            </p>
          </div>
          <Link
            href="/patient/doctors"
            className="inline-flex h-[50px] min-w-44 items-center justify-center rounded-full bg-brand-700 px-6 text-base font-semibold text-ink-on-brand transition-colors hover:bg-brand-600"
          >
            Find a doctor
          </Link>
        </div>
      )}
      {rows.length > 0 && (
        <ul className="mt-4 flex flex-col gap-3">
          {rows.map((row) => (
            <RecordCard key={row.id} row={row} aiOn={aiOn} />
          ))}
        </ul>
      )}
    </div>
  );
}
