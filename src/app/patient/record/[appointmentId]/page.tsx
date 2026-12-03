import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Download } from "lucide-react";

import { createClient } from "@/lib/supabase/server";

interface PrescriptionItem {
  id: string;
  medicine: string;
  dose: string;
  frequency: string;
  duration: string;
  instructions: string;
}

interface AppointmentRow {
  id: string;
  patient_id: string;
  starts_at: string;
  doctors: {
    specialty: string;
    profiles: { full_name: string } | null;
  } | null;
}

interface PrescriptionRow {
  id: string;
  prescription_items: PrescriptionItem[];
}

/** For example "Tuesday 2 December 2025", in Africa/Lagos time. */
function formatLagosDate(date: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Lagos",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

const FIELDS: { key: keyof PrescriptionItem; label: string }[] = [
  { key: "dose", label: "Dose" },
  { key: "frequency", label: "Frequency" },
  { key: "duration", label: "Duration" },
  { key: "instructions", label: "Instructions" },
];

/**
 * Prescription detail (Figma 59193:60344). Uses the row level security
 * client only. If the appointment or prescription is not visible to the
 * signed-in patient, the segment not-found page is shown. No health data
 * goes into the URL: it holds only the appointment id.
 */
export default async function PrescriptionDetailPage({
  params,
}: {
  params: Promise<{ appointmentId: string }>;
}) {
  // Per-user content: wait for the real request first.
  await connection();
  const { appointmentId } = await params;

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) notFound();

  const { data: appointment } = await supabase
    .from("appointments")
    .select(
      "id, patient_id, starts_at, doctors ( specialty, profiles ( full_name ) )",
    )
    .eq("id", appointmentId)
    .eq("patient_id", user.id)
    .maybeSingle<AppointmentRow>();

  if (!appointment) notFound();

  const { data: prescription } = await supabase
    .from("prescriptions")
    .select(
      "id, prescription_items ( id, medicine, dose, frequency, duration, instructions )",
    )
    .eq("appointment_id", appointment.id)
    .maybeSingle<PrescriptionRow>();

  if (!prescription) notFound();

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", user.id)
    .maybeSingle<{ full_name: string }>();

  const patientName = profile?.full_name?.trim() || "Patient";
  const doctorName =
    appointment.doctors?.profiles?.full_name?.trim() || "Doctor";
  const specialty = appointment.doctors?.specialty ?? "";
  const items = prescription.prescription_items ?? [];

  return (
    <div className="mx-auto max-w-2xl">
      <Link
        href="/patient/record"
        className="mb-4 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-brand-800 hover:underline"
      >
        <ArrowLeft aria-hidden="true" className="size-4" strokeWidth={1.5} />
        Back to health record
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-[28px] font-semibold leading-[38px] text-ink">
          Prescription
        </h1>
        <a
          href={`/patient/record/${appointment.id}/pdf`}
          download
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-input border border-brand-800 px-4 text-sm font-semibold text-brand-800 hover:bg-brand-200"
        >
          <Download aria-hidden="true" className="size-4" strokeWidth={1.5} />
          Download PDF
        </a>
      </div>

      <section className="mt-4 rounded-card border border-divider bg-surface p-4 shadow-xs sm:p-6">
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <dt className="text-body-xs leading-[19px] text-ink-muted">
              Doctor
            </dt>
            <dd className="text-base leading-7 text-ink">{doctorName}</dd>
            {specialty && (
              <dd className="text-sm leading-[22px] text-ink-muted">
                {specialty}
              </dd>
            )}
          </div>
          <div>
            <dt className="text-body-xs leading-[19px] text-ink-muted">
              Patient
            </dt>
            <dd className="text-base leading-7 text-ink">{patientName}</dd>
          </div>
          <div>
            <dt className="text-body-xs leading-[19px] text-ink-muted">
              Date
            </dt>
            <dd className="text-base leading-7 text-ink">
              {formatLagosDate(new Date(appointment.starts_at))}
            </dd>
          </div>
        </dl>
      </section>

      <h2 className="mb-3 mt-6 text-xl font-semibold leading-8 text-ink">
        Medicines
      </h2>
      <ul className="flex flex-col gap-3">
        {items.map((item) => (
          <li
            key={item.id}
            className="rounded-card border border-divider bg-surface p-4 shadow-xs"
          >
            <h3 className="text-base font-semibold leading-7 text-ink">
              {item.medicine}
            </h3>
            <dl className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {FIELDS.map(({ key, label }) => (
                <div key={key}>
                  <dt className="text-body-xs leading-[19px] text-ink-muted">
                    {label}
                  </dt>
                  <dd className="whitespace-pre-line break-words text-sm leading-[22px] text-ink">
                    {item[key]}
                  </dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    </div>
  );
}
