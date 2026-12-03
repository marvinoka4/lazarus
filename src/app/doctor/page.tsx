import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Doctor dashboard. The layout guards access and renders the shared header,
 * so this page only fetches the profile and greets the doctor.
 */
export default async function DoctorDashboardPage() {
  // Per-user content: wait for the real request before any session,
  // date or data work, so nothing here is prerendered.
  await connection();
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

  return (
    <main className="mx-auto w-full max-w-[800px] px-4 py-8">
      <h1 className="text-2xl font-semibold leading-8 text-ink">
        Welcome back, {fullName}
      </h1>
      <p className="mt-2 text-base leading-7 text-ink-muted">
        This is your doctor dashboard. Your upcoming consultations will appear
        here.
      </p>
    </main>
  );
}
