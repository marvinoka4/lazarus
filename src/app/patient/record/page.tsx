import { Suspense } from "react";
import { connection } from "next/server";
import Image from "next/image";
import Link from "next/link";
import { CalendarClock, FileText } from "lucide-react";

import { formatLagosDateTime } from "@/components/doctor-card";
import { isAiConfigured } from "@/lib/ai";
import { checkForEmergency } from "@/lib/domain/emergency";
import { createClient } from "@/lib/supabase/server";
import { EmergencyMessage, NoteRecap } from "./note-recap";

/** A related row can come back as one object or a list, so accept both. */
type OneOrMany<T> = T | T[] | null;

interface RecordRow {
  id: string;
  starts_at: string;
  symptom_text: string;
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

  const { data, error } = await supabase
    .from("appointments")
    .select(
      "id, starts_at, symptom_text, doctors ( specialty, profiles ( full_name ) ), consultation_notes ( note ), prescriptions ( id )",
    )
    .eq("status", "completed")
    .order("starts_at", { ascending: false })
    .returns<RecordRow[]>();

  const rows = data ?? [];

  // The emergency message goes above the whole list, so it always comes
  // before any AI summary on the page. It is only needed when a recap can
  // appear. The symptom text itself is never shown here.
  const aiOn = isAiConfigured();
  const showEmergency =
    aiOn &&
    rows.some(
      (row) =>
        first(row.consultation_notes)?.note &&
        checkForEmergency(row.symptom_text ?? "").flagged,
    );

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-[28px] font-semibold leading-[38px] text-ink">
        Health record
      </h1>

      {showEmergency && <EmergencyMessage />}

      {error && (
        <p role="alert" className="mt-4 text-sm text-error">
          We could not load your health record. Please try again.
        </p>
      )}

      {!error && rows.length === 0 && (
        <div className="mt-6 flex flex-col items-center gap-6 py-10 text-center">
          <Image
            src="/brand/illustration-records.webp"
            alt="A paper hospital folder that glows teal as it comes back to life"
            width={280}
            height={280}
            className="h-48 w-auto sm:h-56"
          />
          <div className="space-y-2">
            <h2 className="text-xl font-semibold leading-8 text-ink">
              Your record is empty
            </h2>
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
        <ul className="mt-6 flex flex-col gap-3">
          {rows.map((row) => (
            <RecordCard key={row.id} row={row} aiOn={aiOn} />
          ))}
        </ul>
      )}
    </div>
  );
}
