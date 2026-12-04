import { connection } from "next/server";
import Link from "next/link";
import { Suspense } from "react";
import { AiSymptomSummary } from "./ai-symptom-summary";
import { createClient } from "@/lib/supabase/server";
import { lagosDayEnd } from "@/lib/domain/windows";

/**
 * Doctor dashboard. The layout guards access and renders the shared header.
 * This page greets the doctor and lists booked consultations from the start
 * of today (Africa/Lagos) onward.
 */

/** The raw params shape Next 16 passes to a page. */
type SearchParams = Promise<{
  [key: string]: string | string[] | undefined;
}>;

/** A booked appointment with the patient's name joined from profiles. */
interface ConsultationRow {
  id: string;
  starts_at: string;
  symptom_text: string;
  profiles: { full_name: string } | null;
}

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

/** Formats a timestamp as, for example, "Mon 5 Jan, 14:30" in Lagos time. */
function formatLagos(iso: string): string {
  const date = new Date(iso);
  return `${lagosDay.format(date)}, ${lagosTime.format(date)}`;
}

export default async function DoctorDashboardPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  // Per-user content: wait for the real request before any session,
  // date or data work, so nothing here is prerendered.
  await connection();
  const params = await searchParams;
  // Only a flag is passed after completion. No health data goes in the URL.
  const completedParam = params.completed;
  const justCompleted =
    (Array.isArray(completedParam) ? completedParam[0] : completedParam) ===
    "1";

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: profile } = user
    ? await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", user.id)
        .single()
    : { data: null };

  const fullName = profile?.full_name ?? "Doctor";

  // Start of today in Lagos: the end of yesterday, plus one millisecond.
  const startOfToday = new Date(lagosDayEnd(new Date(), -1).getTime() + 1);

  // RLS limits rows to this doctor's own appointments, and lets the doctor
  // read the names of patients who booked them.
  const { data, error } = user
    ? await supabase
        .from("appointments")
        .select("id, starts_at, symptom_text, profiles!patient_id(full_name)")
        .eq("doctor_id", user.id)
        .eq("status", "booked")
        .gte("starts_at", startOfToday.toISOString())
        .order("starts_at", { ascending: true })
    : { data: null, error: null };

  const consultations = (data ?? []) as unknown as ConsultationRow[];

  return (
    <div className="mx-auto w-full max-w-[800px] py-2">
      <h1 className="text-2xl font-semibold leading-8 text-ink">
        Welcome back, {fullName}
      </h1>

      {justCompleted && (
        <p
          role="status"
          className="mt-4 rounded-lg bg-[#ECFDF3] px-4 py-3 text-sm leading-[22px] text-[#027A48]"
        >
          Consultation completed. The notes are saved to the patient&apos;s
          record.
        </p>
      )}

      <h2 className="mt-8 text-xl font-semibold leading-8 text-ink">
        Today and upcoming
      </h2>

      {error ? (
        <p role="alert" className="mt-4 text-sm leading-[22px] text-[#F04438]">
          Your consultations could not be loaded. Please try again.
        </p>
      ) : consultations.length === 0 ? (
        <div className="mt-4 rounded-card border border-divider bg-surface-subtle px-4 py-12 text-center">
          <p className="text-base leading-7 text-ink-muted">
            You have no upcoming consultations.
          </p>
        </div>
      ) : (
        <ul className="mt-4 flex flex-col gap-4">
          {consultations.map((item) => (
            <li
              key={item.id}
              className="rounded-card border border-divider bg-surface p-4"
            >
              <p className="text-sm leading-[22px] text-ink-muted">
                {formatLagos(item.starts_at)}
              </p>
              <p className="mt-1 text-base font-medium leading-7 text-ink">
                {item.profiles?.full_name ?? "Patient"}
              </p>
              <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-[22px] text-ink">
                <span className="font-medium">Patient&apos;s words: </span>
                {item.symptom_text}
              </p>
              <Suspense fallback={null}>
                <AiSymptomSummary symptomText={item.symptom_text} />
              </Suspense>
              <div className="mt-4 flex flex-wrap gap-3">
                <Link
                  href={`/consult/${item.id}`}
                  className="inline-flex min-h-11 items-center justify-center rounded-lg bg-brand-700 px-4 py-2 text-sm font-medium text-ink-on-brand transition-colors hover:bg-brand-600"
                >
                  Join
                </Link>
                <Link
                  href={`/doctor/consult/${item.id}/complete`}
                  className="inline-flex min-h-11 items-center justify-center rounded-lg border border-brand-800 px-4 py-2 text-sm font-medium text-brand-800 transition-colors hover:bg-brand-200"
                >
                  Write notes
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
