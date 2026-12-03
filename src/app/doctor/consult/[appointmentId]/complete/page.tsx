import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { createClient } from "@/lib/supabase/server";
import { CompletionForm } from "./completion-form";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Completion page for the doctor. Loads the appointment with the user's
 * own session, so row level security applies. Anything that is not this
 * doctor's booked appointment renders not-found. The patient's symptom
 * text is not loaded here.
 */
export default async function CompleteConsultationPage({
  params,
}: {
  params: Promise<{ appointmentId: string }>;
}) {
  // Per-user content: wait for the real request before any session
  // or data work, so nothing here is prerendered.
  await connection();
  const { appointmentId } = await params;

  if (!UUID.test(appointmentId)) {
    notFound();
  }

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    notFound();
  }

  const { data: appointment } = await supabase
    .from("appointments")
    .select("id")
    .eq("id", appointmentId)
    .eq("doctor_id", user.id)
    .eq("status", "booked")
    .maybeSingle();

  if (!appointment) {
    notFound();
  }

  return (
    <div className="mx-auto w-full max-w-2xl">
      <Link
        href="/doctor"
        className="mb-4 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-brand-800 hover:underline"
      >
        <ArrowLeft aria-hidden="true" className="size-4" strokeWidth={1.5} />
        Back to dashboard
      </Link>

      <section className="rounded-card border border-divider bg-surface p-4 shadow-xs sm:p-6">
        <h1 className="text-2xl font-semibold leading-8 text-ink">
          Complete consultation
        </h1>
        <p className="mt-1 text-sm leading-[22px] text-ink-muted">
          Your note is saved to the patient&apos;s record. A prescription is
          optional.
        </p>
        <CompletionForm appointmentId={appointment.id} />
      </section>
    </div>
  );
}
